-- One row for each account. The e-mail address and password stay in auth.users.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  -- 0 student, 1 employee. It only picks a view, never permissions.
  role smallint not null default 0 check (role in (0, 1)),
  "group" text not null default 'M2/A/1' check (length("group") <= 40),
  teacher text not null default '' check (length(teacher) <= 120),
  photo text check (length(photo) <= 100000 and photo like 'data:image/%'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

create policy "Own profile is readable" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Own profile is editable" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Rows appear with the account and go with it, so there is no insert or delete.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, "group", teacher, photo)
  on public.profiles to authenticated;

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  given jsonb := coalesce(new.raw_user_meta_data, '{}');
begin
  insert into public.profiles (id, name, role, "group", teacher)
  values (
    new.id,
    coalesce(nullif(left(trim(given ->> 'name'), 80), ''), 'GUMed'),
    case when given ->> 'role' = '1' then 1 else 0 end,
    coalesce(nullif(left(given ->> 'group', 40), ''), 'M2/A/1'),
    coalesce(left(given ->> 'teacher', 120), '')
  );
  return new;
end $$;
revoke execute on function public.create_profile() from public, anon, authenticated;
create trigger create_profile after insert on auth.users
  for each row execute function public.create_profile();

-- People remove their own account; nobody can name another one.
create function public.delete_own_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;
revoke execute on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
