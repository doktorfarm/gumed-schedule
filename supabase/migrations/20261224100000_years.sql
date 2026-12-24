-- Year coordinators. An account is always a lecturer; the right to arrange a
-- year of studies is a separate row, for one academic year, and ends with it.
-- profiles.planner stays as the right to the whole timetable, but it is given
-- by an administrator, no longer by a code. Run once, after
-- 20261222220000_security.sql. It changes no timetable data.

do $$ begin
  if to_regprocedure('private.settings(jsonb)') is null then
    raise exception 'Run 20261222220000_security.sql first';
  end if;
end $$;

create table private.coordinators (
  person uuid not null references public.profiles (id) on delete cascade,
  program text not null check (program in ('PL', 'EN')),
  study smallint not null check (study between 1 and 6),
  -- The year in which the academic year starts: 2026 is 2026/27.
  academic smallint not null check (academic between 2026 and 2100),
  confirmed timestamptz not null default now(),
  confirmed_by uuid references auth.users (id) on delete set null,
  primary key (academic, program, study, person)
);
create index on private.coordinators (person);
create index on private.coordinators (confirmed_by);
alter table private.coordinators enable row level security;

-- Coordinators who agreed to a change that also concerns another year.
alter table public.requests add column agreed uuid[] not null default '{}';

-- The same rules as in years.ts. The groups decide, not the labels "year" and
-- "program" of a class. A group outside M1–M6 belongs to nobody (null).
create function private.tracks(e jsonb)
returns table (program text, study smallint, academic smallint)
language sql immutable set search_path = '' as $$
  select distinct
    case when g ~ '^M[1-6]/EN(/|$)' then 'EN' else 'PL' end,
    substring(g from '^M([1-6])(?:/|$)')::smallint,
    (left(e ->> 'date', 4)::integer
      - (substr(e ->> 'date', 6, 2) < '10')::integer)::smallint
  from private.groups(e) g
  where jsonb_typeof(e) = 'object';
$$;
create function private.holds(
  who uuid, program text, study smallint, academic smallint
) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from private.coordinators c
    join public.profiles p on p.id = c.person
    where c.person = $1 and c.program = $2 and c.study = $3
      and c.academic = $4 and p.role = 1 and p.verified
      and make_date(c.academic + 1, 9, 30)
        >= (now() at time zone 'Europe/Warsaw')::date
  );
$$;
/* The years of a class before and after each change. */
create function private.parts(items jsonb)
returns table (n bigint, program text, study smallint, academic smallint)
language sql immutable set search_path = '' as $$
  select x.n, t.program, t.study, t.academic
  from jsonb_array_elements(items) with ordinality as x (item, n),
    unnest(array[x.item -> 'before', x.item -> 'after']) e,
    private.tracks(e) t;
$$;
/* Whether any class of the changes is in a year of this person. */
create function private.concerns(items jsonb, who uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from private.coordinators where person = who)
    and exists (
      select from private.parts(items) t
      where private.holds(who, t.program, t.study, t.academic)
    );
$$;
/* Whether every class is, at least with one of its groups. */
create function private.touches(items jsonb, who uuid) returns boolean
language sql stable set search_path = '' as $$
  select not exists (
    select from private.parts(items) t group by t.n
    having not bool_or(private.holds(who, t.program, t.study, t.academic))
  );
$$;
/* Whether these people together arrange all years of the changes. */
create function private.covers(items jsonb, who uuid[]) returns boolean
language sql stable set search_path = '' as $$
  select not exists (
    select from private.parts(items) t
    where not exists (
      select from unnest(who) p
      where private.holds(p, t.program, t.study, t.academic)
    )
  );
$$;

create function private.my_concern(items jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.concerns(items, (select auth.uid()));
$$;
drop policy "Own requests, or all for a planner" on public.requests;
create policy "Own requests, of own years, or all for a planner"
  on public.requests for select to authenticated
  using (
    sent_by = (select auth.uid()) or (select private.is_planner())
    or private.my_concern(items)
  );

/* Who arranges which year; only confirmed staff see it. */
create function private.years() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'person', c.person, 'name', coalesce(nullif(p.teacher, ''), p.name),
    'program', c.program, 'year', c.study, 'academic', c.academic
  ) order by c.academic, c.study, c.program desc, c.confirmed), '[]')
  from private.coordinators c join public.profiles p on p.id = c.person
  where p.role = 1 and p.verified and exists (
    select from public.profiles me where me.id = (select auth.uid())
      and (me.role = 2 or me.role = 1 and me.verified)
  );
$$;

create or replace function public.campus(known bigint default null)
returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when p.version = known then null else jsonb_build_object(
    'version', p.version,
    'settings', p.settings,
    'years', private.years(),
    'whole', private.is_planner(),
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
          'author', r.author, 'by', r.sent_by, 'who', r.who,
          'agreed', r.agreed, 'version', r.version,
          'published', floor(extract(epoch from r.published) * 1000)
        ) order by r.id desc) from public.requests r), '[]'),
    'choices', (
      select jsonb_build_object(
        'joined', c.joined, 'read', c.read, 'seen', c.seen, 'muted', c.muted)
      from public.choices c where c.id = (select auth.uid()))
  ) end
  from public.plan p;
$$;

-- The code of the whole timetable is gone; an account gets this right by name.
delete from private.staff_code where kind = 'planner';
alter table private.staff_code drop constraint staff_code_kind_check;
alter table private.staff_code
  add constraint staff_code_kind_check check (kind = 'staff');

-- The lecturer stays settled also for a person with the whole timetable, who
-- would otherwise keep another lecturer's classes after losing that right.
create or replace function private.keep_lecturer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
    and new.teacher is distinct from old.teacher
    and old.verified and old.role = 1 then
    raise exception 'Lecturer settled';
  end if;
  return new;
end $$;

create or replace function public.confirm_staff(code text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles;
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
  if not exists (
    select from private.staff_code
    where hash = sha256(convert_to(upper(trim(code)), 'UTF8'))
  ) then
    insert into private.wrong_codes (person) values (me.id);
    return 'Wrong staff code';
  end if;
  if me.role <> 1 or me.verified then
    return null;
  end if;
  -- One account for each lecturer. Empty: a person who teaches nothing.
  if me.teacher <> '' then
    perform pg_advisory_xact_lock(hashtext('lecturer ' || me.teacher));
    if exists (
      select from public.profiles p
      where p.teacher = me.teacher and p.id <> me.id
        and p.role = 1 and p.verified
    ) then
      return 'Lecturer taken';
    end if;
  end if;
  update public.profiles set verified = true where id = me.id;
  return null;
end $$;

/* Staff change their own classes at once unless something overlaps. A person
   who arranges the whole timetable, or the years of all these classes, saves
   drafts. */
create or replace function public.propose(given jsonb, draft boolean default false)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  clean jsonb;
  request bigint;
begin
  if draft then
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
  -- After this the given "before" is what the timetable really holds.
  perform private.check_items(clean, me);
  if draft and not private.is_planner()
    and not private.touches(clean, me.id) then
    raise exception 'Not your year';
  end if;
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

/* publish, reject, withdraw or undo. A change of several years is published
   when somebody who arranges each of them has agreed. */
create or replace function public.decide(request bigint, step text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  r public.requests;
  back jsonb;
  everything boolean;
  concerned boolean;
begin
  perform from public.plan for update;
  everything := private.is_planner();
  select * into r from public.requests where id = request;
  concerned := everything or private.concerns(r.items, me.id);
  if r.id is null or not (r.sent_by = me.id or concerned) then
    raise exception 'Outdated';
  end if;
  if step = 'publish' and r.status in ('Pending', 'Draft') then
    -- Own classes go in without anybody's consent, like in propose().
    if everything or concerned and not (
      r.sent_by = me.id and r.status = 'Pending'
    ) then
      me.role := 2;
    end if;
    perform private.check_items(r.items, me);
    if private.clashes(r.items) then
      raise exception 'Has conflict';
    end if;
    if me.role = 2 and not everything then
      update public.requests
      set agreed = array_append(array_remove(agreed, me.id), me.id)
      where id = request returning * into r;
    end if;
    if me.role = 1 or everything or private.covers(r.items, r.agreed) then
      perform private.publish(request, me);
    end if;
  elsif step = 'reject' and concerned and r.status in ('Pending', 'Draft')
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
    if everything or private.covers(r.items, array[me.id]) then
      me.role := 2;
    end if;
    -- Others take back only changes of their own classes.
    perform private.check_items(back, me);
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

create or replace function public.merge_drafts(requests bigint[])
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  joined jsonb;
  request bigint;
begin
  perform from public.plan for update;
  select jsonb_agg(x order by r.id desc, n) into joined
  from public.requests r,
    jsonb_array_elements(r.items) with ordinality as t (x, n)
  where r.id = any (requests) and r.status = 'Draft';
  if joined is null then raise exception 'Outdated'; end if;
  if not private.is_planner() and not private.touches(joined, me.id) then
    raise exception 'Not your year';
  end if;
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

create or replace function public.complete_class(lesson bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
begin
  perform from public.plan for update;
  if not private.is_planner() and not coalesce((
    select private.covers(
      jsonb_build_array(jsonb_build_object('after', l.data)), array[me.id])
    from public.lessons l where l.id = lesson
  ), false) then
    raise exception 'Not your year';
  end if;
  update public.lessons set data = data || '{"done": true}' where id = lesson;
  update public.plan set version = version + 1 where id;
end $$;

/* Whether this person arranges the year of a group, in one academic year or,
   without it, in any that has not ended. */
create function private.holds_group(who uuid, name text, academic integer)
returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select from private.coordinators c, private.tracks(jsonb_build_object(
      'group', name, 'date', c.academic || '-10-01')) t
    where c.person = who and c.academic = coalesce($3, c.academic)
      and private.holds(who, t.program, t.study, t.academic)
  );
$$;
/* A course from before the academic years belongs to the first one. */
create function private.holds_course(who uuid, course jsonb) returns boolean
language sql stable set search_path = '' as $$
  select private.holds_group(who, course ->> 'group',
    coalesce((course ->> 'academic')::integer, 2026));
$$;
/* A coordinator changes only courses and groups of own years. The rest stays
   as the server has it, whatever the browser sent. */
create or replace function public.save_settings(given jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.staff();
  old jsonb;
  needs jsonb;
begin
  if jsonb_typeof(given) is distinct from 'object'
    or length(given::text) > 200000 then
    raise exception 'Invalid change';
  end if;
  select settings into old from public.plan for update;
  given := private.settings(given);
  if exists (
    select from jsonb_array_elements(
      coalesce(given -> 'needs' -> 'courses', '[]')) c
    where c ->> 'academic' !~ '^20(2[6-9]|[3-9][0-9])$'
  ) then
    raise exception 'Invalid change';
  end if;
  if not private.is_planner() then
    if not exists (
      select from private.coordinators c where c.person = me.id
        and private.holds(me.id, c.program, c.study, c.academic)
    ) then
      raise exception 'Whole plan needed';
    end if;
    needs := coalesce(old -> 'needs',
      '{"unit": 45, "meal": null, "courses": [], "groups": {}, "seats": {}}');
    needs := needs || jsonb_build_object(
      'courses', (
        select coalesce(jsonb_agg(c), '[]') from (
          select c from jsonb_array_elements(needs -> 'courses') c
          where not private.holds_course(me.id, c)
          union all
          select c from jsonb_array_elements(
            coalesce(given -> 'needs' -> 'courses', '[]')) c
          where private.holds_course(me.id, c)
        ) x),
      'groups', (
        select coalesce(jsonb_object_agg(key, value), '{}') from (
          select * from jsonb_each(needs -> 'groups') g
          where not private.holds_group(me.id, g.key, null)
          union all
          select * from jsonb_each(
            coalesce(given -> 'needs' -> 'groups', '{}')) g
          where private.holds_group(me.id, g.key, null)
        ) x)
    );
    -- Two people numbered a new course at the same moment.
    if (
      select count(distinct c -> 'id') <> count(*)
      from jsonb_array_elements(needs -> 'courses') c
    ) then
      raise exception 'Outdated';
    end if;
    given := private.settings(old || jsonb_build_object('needs', needs));
  end if;
  update public.plan set version = version + 1, settings = given where id;
end $$;

/* Accounts that may arrange something, for those who confirm it. */
create function public.staff_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_planner() then raise exception 'Whole plan needed'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'teacher', teacher, 'whole', planner
    ) order by name, id), '[]')
    from public.profiles where role = 1 and verified
  );
end $$;

/* Confirms coordinators and deputies, or takes the right back:
   [{"person", "program", "year", "on"}]. This academic year or the next. */
create function public.set_years(academic integer, given jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Warsaw')::date;
  this integer := extract(year from today)::integer
    - (extract(month from today) < 10)::integer;
  x jsonb;
begin
  if not private.is_planner() then raise exception 'Whole plan needed'; end if;
  if academic is null or academic not in (this, this + 1)
    or jsonb_typeof(given) is distinct from 'array'
    or jsonb_array_length(given) not between 1 and 200
    or exists (
      select from jsonb_array_elements(given) g
      where jsonb_typeof(g) <> 'object'
        or coalesce(jsonb_typeof(g -> 'on') <> 'boolean', true)
        or coalesce(g ->> 'program' not in ('PL', 'EN'), true)
        or not private.within(g -> 'year', 1, 6)
        or coalesce(g ->> 'year' !~ '^[1-6]$', true)
        or coalesce(g ->> 'person' !~ '^[0-9a-f-]{36}$', true)
    ) then
    raise exception 'Invalid change';
  end if;
  perform from public.plan for update;
  for x in select jsonb_array_elements(given) loop
    if (x ->> 'on')::boolean then
      if not exists (
        select from public.profiles
        where id = (x ->> 'person')::uuid and role = 1 and verified
      ) then
        raise exception 'Staff code needed';
      end if;
      insert into private.coordinators
        (person, program, study, academic, confirmed_by)
      values ((x ->> 'person')::uuid, x ->> 'program',
        (x ->> 'year')::smallint, set_years.academic, (select auth.uid()))
      on conflict do nothing;
    else
      delete from private.coordinators c
      where c.person = (x ->> 'person')::uuid
        and c.program = x ->> 'program'
        and c.study = (x ->> 'year')::smallint
        and c.academic = set_years.academic;
    end if;
  end loop;
  update public.plan set version = version + 1 where id;
end $$;

/* Only an administrator gives the whole timetable, and takes it back. */
create function public.set_whole(person uuid, given boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select from public.profiles where id = (select auth.uid()) and role = 2
  ) then
    raise exception 'Whole plan needed';
  end if;
  update public.profiles set planner = coalesce(given, false)
  where id = person and role = 1 and verified;
  if not found then raise exception 'Staff code needed'; end if;
  update public.plan set version = version + 1 where id;
end $$;

revoke execute on all functions in schema private from public;
grant execute on function private.is_planner(), private.years(),
  private.my_concern(jsonb) to authenticated;
revoke execute on function public.staff_list(),
  public.set_years(integer, jsonb), public.set_whole(uuid, boolean)
  from public, anon;
grant execute on function public.staff_list(),
  public.set_years(integer, jsonb), public.set_whole(uuid, boolean)
  to authenticated;
