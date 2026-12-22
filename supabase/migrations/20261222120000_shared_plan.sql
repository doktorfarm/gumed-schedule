-- One timetable for everybody. People read it directly; every change goes
-- through a function below, so the rules hold for each device and for two
-- people saving at the same moment.

-- An administrator is set by hand in the database, never by the app.
alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in (0, 1, 2)),
  -- True once the person has given the staff code.
  add column verified boolean not null default false,
  -- True once an employee has given the planner code: this person arranges the
  -- whole timetable and publishes it without anybody else.
  add column planner boolean not null default false;

create table public.lessons (
  id bigint primary key,
  data jsonb not null
);
create index on public.lessons ((data ->> 'date'));
create table public.changes (
  id bigint generated always as identity primary key,
  before jsonb,
  after jsonb not null,
  reason text not null,
  actor smallint not null,
  -- Who did it; kept for the administrator of the database, not shown.
  author uuid references auth.users (id) on delete set null,
  stamp timestamptz not null default now()
);
create table public.requests (
  id bigint generated always as identity primary key,
  items jsonb not null,
  status text not null check (
    status in
      ('Pending', 'Draft', 'Approved', 'Rejected', 'Withdrawn', 'Undone')
  ),
  author smallint not null,
  sent_by uuid not null references auth.users (id) on delete cascade,
  who text not null,
  version bigint,
  published timestamptz
);
create index on public.requests (sent_by);
create index on public.changes (author);
-- What a person chose for themselves.
create table public.choices (
  id uuid primary key references auth.users (id) on delete cascade,
  joined jsonb not null default '[]'
    check (jsonb_typeof(joined) = 'array' and length(joined::text) <= 20000),
  read integer not null default 0,
  seen jsonb not null default '[]'
    check (jsonb_typeof(seen) = 'array' and length(seen::text) <= 100000),
  muted boolean not null default false
);
-- One row: a number that grows with every change, and shared settings.
create table public.plan (
  id boolean primary key default true check (id),
  version bigint not null default 0,
  settings jsonb not null default '{}'
);
insert into public.plan default values;

-- Not reachable through the API.
create schema private;
create table private.staff_code (
  kind text primary key check (kind in ('staff', 'planner')),
  hash bytea not null unique
);

create function private.is_planner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.profiles
    where id = (select auth.uid()) and (role = 2 or role = 1 and planner)
  );
$$;
revoke all on schema private from public;
revoke execute on function private.is_planner() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_planner() to authenticated;

alter table public.lessons enable row level security;
alter table public.changes enable row level security;
alter table public.requests enable row level security;
alter table public.choices enable row level security;
alter table public.plan enable row level security;
alter table private.staff_code enable row level security;
create policy "Signed-in people read the timetable" on public.lessons
  for select to authenticated using (true);
create policy "Signed-in people read the changes" on public.changes
  for select to authenticated using (true);
create policy "Signed-in people read the settings" on public.plan
  for select to authenticated using (true);
create policy "Own requests, or all for a planner" on public.requests
  for select to authenticated
  using (sent_by = (select auth.uid()) or (select private.is_planner()));
create policy "Own choices are readable" on public.choices
  for select to authenticated using (id = (select auth.uid()));
create policy "Own choices are created" on public.choices
  for insert to authenticated with check (id = (select auth.uid()));
create policy "Own choices are changed" on public.choices
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

revoke all on public.lessons, public.changes, public.requests,
  public.choices, public.plan from anon, authenticated;
grant select on public.lessons, public.requests, public.plan to authenticated;
grant select (id, before, after, reason, actor, stamp)
  on public.changes to authenticated;
grant select, insert, update on public.choices to authenticated;

-- Everything the app shows, in one answer. Null when nothing is newer.
create function public.campus(known bigint default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when p.version = known then null else jsonb_build_object(
    'version', p.version,
    'settings', p.settings,
    'events', coalesce(
      (select jsonb_agg(l.data order by l.id) from public.lessons l), '[]'),
    'changes', coalesce(
      (select jsonb_agg(
        jsonb_build_object(
          'before', c.before, 'after', c.after, 'reason', c.reason,
          'actor', c.actor,
          'stamp', floor(extract(epoch from c.stamp) * 1000)
        ) order by c.id desc) from public.changes c), '[]'),
    'jobs', coalesce(
      (select jsonb_agg(
        jsonb_build_object(
          'id', r.id, 'items', r.items, 'status', r.status,
          'author', r.author, 'by', r.sent_by, 'who', r.who, 'version', r.version,
          'published', floor(extract(epoch from r.published) * 1000)
        ) order by r.id desc) from public.requests r), '[]'),
    'choices', (
      select jsonb_build_object(
        'joined', c.joined, 'read', c.read, 'seen', c.seen, 'muted', c.muted)
      from public.choices c where c.id = (select auth.uid()))
  ) end
  from public.plan p;
$$;

create function public.save_choices(
  joined jsonb, read integer, seen jsonb, muted boolean
) returns void
language sql security invoker set search_path = '' as $$
  insert into public.choices (id, joined, read, seen, muted)
  values ((select auth.uid()), $1, $2, $3, $4)
  on conflict (id) do update set
    joined = excluded.joined, read = excluded.read,
    seen = excluded.seen, muted = excluded.muted;
$$;

-- The messages of these errors are keys of the texts in the app.
create function private.staff() returns public.profiles
language plpgsql stable security definer set search_path = '' as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = (select auth.uid());
  if me.role = 2 or (me.role = 1 and me.verified) then
    return me;
  end if;
  raise exception 'Staff code needed';
end $$;

create function public.confirm_staff(code text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  given text := (
    select kind from private.staff_code
    where hash = sha256(convert_to(upper(trim(code)), 'UTF8'))
  );
begin
  if given is null then
    raise exception 'Wrong staff code';
  end if;
  update public.profiles
  set verified = true, planner = planner or given = 'planner'
  where id = (select auth.uid()) and role = 1;
end $$;

-- The same rules as in conflicts.ts.
create function private.groups(e jsonb) returns setof text
language sql immutable set search_path = '' as $$
  select e ->> 'group'
  union
  select jsonb_array_elements_text(coalesce(e -> 'extra', '[]'));
$$;
create function private.conflict(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select a ->> 'id' <> b ->> 'id'
    and a ->> 'date' = b ->> 'date'
    and a ->> 'end' > b ->> 'start'
    and b ->> 'end' > a ->> 'start'
    and not coalesce((a ->> 'cancelled')::boolean, false)
    and not coalesce((b ->> 'cancelled')::boolean, false)
    and not coalesce((a ->> 'async')::boolean, false)
    and not coalesce((b ->> 'async')::boolean, false)
    and (
      a ->> 'place' = b ->> 'place'
      or a ->> 'teacher' = b ->> 'teacher'
      or (
        a ->> 'type' <> 'Elective' and b ->> 'type' <> 'Elective'
        and exists (
          select from private.groups(a) x, private.groups(b) y
          where x = y or starts_with(x, y || '/') or starts_with(y, x || '/')
        )
      )
    );
$$;
create function private.clashes(items jsonb) returns boolean
language sql stable set search_path = '' as $$
  with after as (
    select x -> 'after' as e, n
    from jsonb_array_elements(items) with ordinality as t (x, n)
  )
  select exists (
    select from after a join after b on a.n < b.n
    where private.conflict(a.e, b.e)
  ) or exists (
    select from after a join public.lessons l
      on l.data ->> 'date' = a.e ->> 'date'
    where private.conflict(a.e, l.data)
      and not exists (select from after x where (x.e ->> 'id')::bigint = l.id)
  );
$$;

-- Keeps the known fields only and refuses values the app would never send.
create function private.lesson(e jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  field text;
begin
  foreach field in array
    array['name', 'date', 'start', 'end', 'teacher', 'group', 'type', 'place']
  loop
    if jsonb_typeof(e -> field) is distinct from 'string'
      or length(e ->> field) not between 1 and 200 then
      raise exception 'Invalid change';
    end if;
  end loop;
  foreach field in array array[
    'rotation', 'registration', 'program', 'year', 'unit', 'notes', 'url'
  ] loop
    if coalesce(jsonb_typeof(e -> field), 'null') not in ('string', 'null')
      or length(e ->> field) > 2000 then
      raise exception 'Invalid change';
    end if;
  end loop;
  foreach field in array array['async', 'done', 'cancelled'] loop
    if coalesce(jsonb_typeof(e -> field), 'null') not in ('boolean', 'null')
    then
      raise exception 'Invalid change';
    end if;
  end loop;
  -- Links are opened by others, so only web addresses are allowed.
  if coalesce(e ->> 'url', '') !~ '^(https?://.+)?$'
    or coalesce(e ->> 'registration', '') !~ '^(https?://.+)?$'
    or jsonb_typeof(e -> 'id') is distinct from 'number'
    or (e ->> 'id') !~ '^[1-9][0-9]{0,15}$'
    or coalesce(jsonb_typeof(e -> 'series'), 'null') not in ('number', 'null')
    or (e -> 'extra' is not null and (
      jsonb_typeof(e -> 'extra') <> 'array'
      or length((e -> 'extra')::text) > 4000
      or jsonb_path_exists(e -> 'extra', '$[*] ? (@.type() != "string")')
    ))
    or (e ->> 'date') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$'
    or (e ->> 'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or (e ->> 'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or (e ->> 'start' >= e ->> 'end'
      and not coalesce((e ->> 'async')::boolean, false))
  then
    raise exception 'Invalid change';
  end if;
  perform (e ->> 'date')::date;
  return (
    select jsonb_object_agg(key, value) from jsonb_each(e)
    where key in (
      'id', 'name', 'date', 'start', 'end', 'teacher', 'group', 'extra',
      'rotation', 'type', 'place', 'async', 'done', 'cancelled', 'notes',
      'url', 'registration', 'series', 'year', 'program', 'unit', 'revision',
      'updated'
    )
  );
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Invalid change';
end $$;

/* Refuses changes based on an older timetable and classes of other lecturers. */
create function private.check_items(items jsonb, me public.profiles)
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
    if me.role = 1
      and coalesce(now_there, x -> 'after') ->> 'teacher' <> me.teacher then
      raise exception 'Series problem';
    end if;
  end loop;
end $$;

-- Puts the changes into the timetable and into the notifications.
create function private.apply(items jsonb, me public.profiles) returns jsonb
language plpgsql set search_path = '' as $$
declare
  x jsonb;
  new_data jsonb;
  result jsonb := '[]';
begin
  for x in select jsonb_array_elements(items) loop
    if x -> 'before' <> x -> 'after' then
      new_data := (x -> 'after') || jsonb_build_object(
        'revision',
        coalesce((x -> 'before' ->> 'revision')::integer, 0) + 1,
        'updated', floor(extract(epoch from now()) * 1000)
      );
      insert into public.lessons (id, data)
      values ((new_data ->> 'id')::bigint, new_data)
      on conflict (id) do update set data = excluded.data;
      insert into public.changes (before, after, reason, actor, author)
      values (
        nullif(x -> 'before', 'null'), new_data, x ->> 'reason', me.role, me.id
      );
      x := x || jsonb_build_object('after', new_data);
    end if;
    result := result || jsonb_build_array(x);
  end loop;
  return result;
end $$;

create function private.publish(request bigint, me public.profiles)
returns void
language plpgsql set search_path = '' as $$
declare
  given jsonb := (select items from public.requests where id = request);
begin
  update public.requests set
    items = private.apply(given, me),
    status = 'Approved',
    published = now(),
    version = (select version + 1 from public.plan)
  where id = request;
end $$;

/* Sends changes. Staff change their own classes at once unless something
   overlaps. A planner does the same with own classes, and saves drafts when
   arranging the whole timetable. */
create function public.propose(given jsonb, draft boolean default false)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  clean jsonb;
  request bigint;
begin
  if draft then
    if not private.is_planner() then
      raise exception 'Planner code needed';
    end if;
    me.role := 2;
  end if;
  if jsonb_typeof(given) is distinct from 'array'
    or jsonb_array_length(given) not between 1 and 400 then
    raise exception 'Invalid change';
  end if;
  -- One at a time: the next person already sees this change.
  perform from public.plan for update;
  select jsonb_agg(jsonb_build_object(
    'before', coalesce(x -> 'before', 'null'),
    'after', private.lesson(x -> 'after'),
    'reason', left(trim(coalesce(x ->> 'reason', '')), 500)
  ) order by n) into clean
  from jsonb_array_elements(given) with ordinality as t (x, n);
  if (
    select count(distinct x -> 'after' -> 'id') <> count(*)
      or bool_or(x ->> 'reason' = '')
    from jsonb_array_elements(clean) x
  ) then
    raise exception 'Invalid change';
  end if;
  perform private.check_items(clean, me);
  insert into public.requests (items, status, author, sent_by, who)
  values (
    clean, case me.role when 2 then 'Draft' else 'Pending' end,
    me.role, me.id, me.name
  ) returning id into request;
  if me.role = 1 and not private.clashes(clean) then
    perform private.publish(request, me);
  end if;
  update public.plan set version = version + 1 where id;
  return request;
end $$;

/* publish, reject, withdraw or undo. */
create function public.decide(request bigint, step text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  r public.requests;
  back jsonb;
begin
  if private.is_planner() then me.role := 2; end if;
  perform from public.plan for update;
  select * into r from public.requests
  where id = request and (sent_by = me.id or me.role = 2);
  if r.id is null then
    raise exception 'Outdated';
  end if;
  if step = 'publish' and r.status in ('Pending', 'Draft') then
    perform private.check_items(r.items, me);
    if private.clashes(r.items) then
      raise exception 'Has conflict';
    end if;
    perform private.publish(request, me);
  elsif step = 'reject' and me.role = 2 and r.status in ('Pending', 'Draft')
  then
    update public.requests set status = 'Rejected' where id = request;
  elsif step = 'withdraw' and r.sent_by = me.id and r.status = 'Pending' then
    update public.requests set status = 'Withdrawn' where id = request;
  elsif step = 'undo' and r.status = 'Approved' then
    -- A class that did not exist before is cancelled, not erased.
    select jsonb_agg(jsonb_build_object(
      'before', x -> 'after',
      'after', case when x -> 'before' = 'null'
        then (x -> 'after') || '{"cancelled": true}' else x -> 'before' end,
      'reason', 'Change undone'
    )) into back from jsonb_array_elements(r.items) x;
    if exists (
      select from jsonb_array_elements(r.items) x
      left join public.lessons l on l.id = (x -> 'after' ->> 'id')::bigint
      where l.data is distinct from x -> 'after'
    ) or not exists (
      select from jsonb_array_elements(r.items) x
      where (x -> 'after' ->> 'date') || 'T' || (x -> 'after' ->> 'end')
        > to_char(now() at time zone 'Europe/Warsaw', 'YYYY-MM-DD"T"HH24:MI')
    ) then
      raise exception 'Outdated';
    end if;
    if private.clashes(back) then
      raise exception 'Has conflict';
    end if;
    perform private.apply(back, me);
    update public.requests set status = 'Undone' where id = request;
  else
    raise exception 'Outdated';
  end if;
  update public.plan set version = version + 1 where id;
  return request;
end $$;

-- Only a planner or an administrator: joining drafts, held classes and shared settings.
create function public.merge_drafts(requests bigint[]) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  joined jsonb;
  request bigint;
begin
  if not private.is_planner() then raise exception 'Planner code needed'; end if;
  perform from public.plan for update;
  select jsonb_agg(x order by r.id desc, n) into joined
  from public.requests r,
    jsonb_array_elements(r.items) with ordinality as t (x, n)
  where r.id = any (requests) and r.status = 'Draft';
  if joined is null then raise exception 'Outdated'; end if;
  if (
    select count(distinct x -> 'after' -> 'id') <> count(*)
    from jsonb_array_elements(joined) x
  ) then
    raise exception 'Same class twice';
  end if;
  delete from public.requests r
  where r.id = any (requests) and r.status = 'Draft';
  insert into public.requests (items, status, author, sent_by, who)
  values (joined, 'Draft', 2, me.id, me.name) returning id into request;
  update public.plan set version = version + 1 where id;
  return request;
end $$;

create function public.complete_class(lesson bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_planner() then raise exception 'Planner code needed'; end if;
  perform from public.plan for update;
  update public.lessons set data = data || '{"done": true}' where id = lesson;
  update public.plan set version = version + 1 where id;
end $$;

create function public.save_settings(given jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_planner() then raise exception 'Planner code needed'; end if;
  if jsonb_typeof(given) is distinct from 'object'
    or length(given::text) > 200000 then
    raise exception 'Invalid change';
  end if;
  update public.plan set version = version + 1, settings = given where id;
end $$;

-- Functions are open to everybody by default, so close them first.
revoke execute on all functions in schema private from public;
grant execute on function private.is_planner() to authenticated;
revoke execute on function public.campus(bigint),
  public.save_choices(jsonb, integer, jsonb, boolean),
  public.confirm_staff(text), public.propose(jsonb, boolean),
  public.decide(bigint, text), public.merge_drafts(bigint[]),
  public.complete_class(bigint), public.save_settings(jsonb)
  from public, anon;
grant execute on function public.campus(bigint),
  public.save_choices(jsonb, integer, jsonb, boolean),
  public.confirm_staff(text), public.propose(jsonb, boolean),
  public.decide(bigint, text), public.merge_drafts(bigint[]),
  public.complete_class(bigint), public.save_settings(jsonb)
  to authenticated;
