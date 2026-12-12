-- Luna Yoga booking app: database setup
-- Paste this whole file into Supabase > SQL Editor and click Run.
-- Safe to run again after changes: it skips or replaces what already exists.
-- It creates the tables, the security rules and the booking function.

-- 1. PROFILES: one row per person who signs up
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

-- Create a profile automatically when someone signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Helper: is the signed-in person a studio admin?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- 2. CLASSES: the timetable
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  teacher text not null,
  level text not null default 'All levels',
  starts_at timestamptz not null,
  duration_min int not null default 60 check (duration_min between 15 and 240),
  capacity int not null default 12 check (capacity between 1 and 100),
  created_at timestamptz not null default now()
);

-- 3. BOOKINGS: who booked which class
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (class_id, user_id)
);

-- How many spots are left in each class (everyone may see the numbers, not the names)
create or replace view public.class_spots with (security_invoker = false) as
  select c.id as class_id, c.capacity - count(b.id) as spots_left
  from public.classes c left join public.bookings b on b.class_id = c.id
  group by c.id;
revoke all on public.class_spots from anon;
grant select on public.class_spots to authenticated;

-- 4. ROW LEVEL SECURITY: who can see and change what
alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.bookings enable row level security;

-- Profiles: you see and edit your own; admins see everyone
drop policy if exists "read own profile or admin" on public.profiles;
create policy "read own profile or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
drop policy if exists "update own name" on public.profiles;
create policy "update own name" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- Members may change their name only, never their role
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Classes: every signed-in member can see them; only admins can change them
drop policy if exists "members read classes" on public.classes;
create policy "members read classes" on public.classes
  for select to authenticated using (true);
drop policy if exists "admins add classes" on public.classes;
create policy "admins add classes" on public.classes
  for insert to authenticated with check (public.is_admin());
drop policy if exists "admins edit classes" on public.classes;
create policy "admins edit classes" on public.classes
  for update to authenticated using (public.is_admin());
drop policy if exists "admins delete classes" on public.classes;
create policy "admins delete classes" on public.classes
  for delete to authenticated using (public.is_admin());

-- Bookings: you see your own; admins see all. You cancel your own.
-- New bookings go through book_class() below, so nobody can overbook.
drop policy if exists "read own bookings or admin" on public.bookings;
create policy "read own bookings or admin" on public.bookings
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "cancel own booking or admin" on public.bookings;
create policy "cancel own booking or admin" on public.bookings
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());

-- 5. BOOK A CLASS safely: checks spots and time in one step
create or replace function public.book_class(p_class_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_capacity int;
  v_starts timestamptz;
  v_taken int;
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  select capacity, starts_at into v_capacity, v_starts from classes where id = p_class_id for update;
  if not found then raise exception 'Class not found'; end if;
  if v_starts < now() then raise exception 'This class has already started'; end if;
  select count(*) into v_taken from bookings where class_id = p_class_id;
  if v_taken >= v_capacity then raise exception 'Sorry, this class is full'; end if;
  insert into bookings (class_id, user_id) values (p_class_id, auth.uid())
    on conflict (class_id, user_id) do nothing returning id into v_id;
  if v_id is null then raise exception 'You have already booked this class'; end if;
  return v_id;
end;
$$;
revoke all on function public.book_class(uuid) from anon;
grant execute on function public.book_class(uuid) to authenticated;

-- 6. MAKE YOURSELF ADMIN (run once, with your own email, after you sign up)
-- update public.profiles set role = 'admin'
--   where id = (select id from auth.users where email = 'you@example.com');
