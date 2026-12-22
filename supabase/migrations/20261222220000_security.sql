-- Tightens who may act as which lecturer, limits guessing of codes and checks
-- the shape of shared settings. Safe to run once on a database in use: it
-- changes no timetable data.

-- 1. The lecturer decides whose classes an employee may change, so it is
-- settled when the code is given. Later only the database changes it:
-- update public.profiles set teacher = '…' where id = '…';
create function private.keep_lecturer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
    and new.teacher is distinct from old.teacher
    and old.verified and old.role = 1 and not old.planner then
    raise exception 'Lecturer settled';
  end if;
  return new;
end $$;
revoke execute on function private.keep_lecturer() from public;
create trigger keep_lecturer before update on public.profiles
  for each row execute function private.keep_lecturer();

-- 2. Wrong codes are counted. The function answers instead of raising, because
-- an exception would also take back the count.
create table private.wrong_codes (
  person uuid not null references auth.users (id) on delete cascade,
  stamp timestamptz not null default now()
);
create index on private.wrong_codes (person, stamp);
alter table private.wrong_codes enable row level security;

drop function public.confirm_staff(text);
-- Null when the code is right, else a key of the texts in the app.
create function public.confirm_staff(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
  given text;
begin
  -- The lock makes attempts sent at the same moment wait for each other.
  select * into me from public.profiles
  where id = (select auth.uid()) for update;
  if me.id is null then
    return 'Session ended';
  end if;
  delete from private.wrong_codes
  where person = me.id and stamp < now() - interval '1 hour';
  if (select count(*) from private.wrong_codes where person = me.id) >= 5 then
    return 'Too many codes';
  end if;
  select kind into given from private.staff_code
  where hash = sha256(convert_to(upper(trim(code)), 'UTF8'));
  if given is null then
    insert into private.wrong_codes (person) values (me.id);
    return 'Wrong staff code';
  end if;
  if me.role <> 1 then
    return null;
  end if;
  -- One account for each lecturer. A planner changes all classes anyway.
  if given = 'staff' and not me.verified then
    perform pg_advisory_xact_lock(hashtext('lecturer ' || me.teacher));
    if exists (
      select from public.profiles p
      where p.teacher = me.teacher and p.id <> me.id
        and p.role = 1 and p.verified and not p.planner
    ) then
      return 'Lecturer taken';
    end if;
  end if;
  update public.profiles
  set verified = true, planner = planner or given = 'planner'
  where id = me.id;
  return null;
end $$;
revoke execute on function public.confirm_staff(text) from public, anon;
grant execute on function public.confirm_staff(text) to authenticated;

-- 3. An employee cannot hand a class over to another lecturer either.
create or replace function private.check_items(items jsonb, me public.profiles)
returns void
language plpgsql stable set search_path = '' as $$
declare
  x jsonb;
  now_there jsonb;
begin
  for x in select jsonb_array_elements(items) loop
    now_there := (
      select data from public.lessons
      where id = (x -> 'after' ->> 'id')::bigint
    );
    if coalesce(now_there, 'null') <> coalesce(x -> 'before', 'null') then
      raise exception 'Outdated';
    end if;
    if me.role = 1 and (
      coalesce(now_there, x -> 'after') ->> 'teacher' <> me.teacher
      or x -> 'after' ->> 'teacher' <> me.teacher
    ) then
      raise exception 'Series problem';
    end if;
  end loop;
end $$;

-- 4. Everybody loads the shared settings, so a wrong shape could stop the app
-- for all. Keeps the known parts only.
create function private.settings(given jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  part text;
  needs jsonb := given -> 'needs';
begin
  foreach part in array array['catalogs', 'locations', 'needs'] loop
    if coalesce(jsonb_typeof(given -> part), 'object') <> 'object' then
      raise exception 'Invalid change';
    end if;
  end loop;
  if coalesce(jsonb_typeof(given -> 'terms'), 'array') <> 'array'
    -- Lists of names.
    or jsonb_path_exists(given, 'strict $.catalogs.* ? (@.type() != "array")', silent => true)
    or jsonb_path_exists(given, 'strict $.catalogs.*[*] ? (@.type() != "string")', silent => true)
    -- Semesters.
    or exists (
      select from jsonb_array_elements(coalesce(given -> 'terms', '[]')) x
      where coalesce(jsonb_typeof(x -> 'name') <> 'string', true)
        or coalesce(x ->> 'from' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$', true)
        or coalesce(x ->> 'to' !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$', true)
    )
    -- Addresses of rooms: texts and one yes or no.
    or exists (
      select from jsonb_each(coalesce(given -> 'locations', '{}')) l
      where l.key !~ '^[0-9]{1,4}$' or jsonb_typeof(l.value) <> 'object'
    )
    or exists (
      select from jsonb_each(coalesce(given -> 'locations', '{}')) l,
        jsonb_each(l.value) f
      where jsonb_typeof(f.value)
        <> case f.key when 'verified' then 'boolean' else 'string' end
    )
  then
    raise exception 'Invalid change';
  end if;
  if needs is not null and (
    not private.within(needs -> 'unit', 1, 120)
    or (coalesce(jsonb_typeof(needs -> 'meal'), 'null') <> 'null'
      and not private.within(needs -> 'meal', 1, 120))
    or jsonb_typeof(needs -> 'courses') is distinct from 'array'
    or jsonb_typeof(needs -> 'groups') is distinct from 'object'
    or jsonb_typeof(needs -> 'seats') is distinct from 'object'
  ) then
    raise exception 'Invalid change';
  end if;
  if needs is not null and (
    exists (
      select from jsonb_array_elements(needs -> 'courses') c
      where not private.within(c -> 'id', 1, 1000000000)
        or not private.within(c -> 'length', 1, 600)
        or not private.within(c -> 'hours', 1, 2000)
        or exists (
          select from unnest(array['name', 'type', 'group', 'teacher']) f
          where jsonb_typeof(c -> f) is distinct from 'string'
        )
    )
    or exists (
      select from jsonb_each(needs -> 'groups') g
      where not private.within(g.value, 0, 100000)
    )
    or exists (
      select from jsonb_each(needs -> 'seats') s
      where jsonb_typeof(s.value) <> 'object'
        or (s.value -> 'seats' is not null
          and not private.within(s.value -> 'seats', 0, 100000))
        or coalesce(jsonb_typeof(s.value -> 'type'), 'string') <> 'string'
    )
  ) then
    raise exception 'Invalid change';
  end if;
  return (
    select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(given)
    where key in ('catalogs', 'terms', 'locations', 'needs')
  );
end $$;
create function private.within(x jsonb, low numeric, high numeric)
returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(x) = 'number'
    then (x #>> '{}')::numeric between low and high else false end;
$$;
revoke execute on function private.settings(jsonb),
  private.within(jsonb, numeric, numeric) from public;

create or replace function public.save_settings(given jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_planner() then raise exception 'Planner code needed'; end if;
  if jsonb_typeof(given) is distinct from 'object'
    or length(given::text) > 200000 then
    raise exception 'Invalid change';
  end if;
  given := private.settings(given);
  update public.plan set version = version + 1, settings = given where id;
end $$;

-- 5. Pictures are small bitmaps made by the app; an SVG could carry a script.
alter table public.profiles add constraint profiles_photo_bitmap check (
  photo ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'
);

-- 6. A table added later stays closed until somebody opens it on purpose.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
