-- BookFlow: booking software for yoga studios (multi-studio SaaS)
-- Paste into Supabase > SQL Editor and click Run. Safe to run again.
-- Every studio's data is kept apart by Row Level Security.

-- ========== TABLES ==========
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.studios (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  -- Billing: only the Stripe webhook (with the secret key) changes these
  plan text not null default 'trial' check (plan in ('trial', 'starter', 'pro')),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'canceled')),
  trial_ends_at timestamptz not null default now() + interval '14 days',
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  studio_id uuid not null references public.studios (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'staff', 'member')),
  created_at timestamptz not null default now(),
  primary key (studio_id, user_id)
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  teacher text not null default '',
  level text not null default 'All levels',
  starts_at timestamptz not null,
  duration_min int not null default 60 check (duration_min between 15 and 240),
  capacity int not null default 12 check (capacity between 1 and 200),
  created_at timestamptz not null default now()
);
create index if not exists classes_studio_time on public.classes (studio_id, starts_at);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references public.studios (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (class_id, user_id)
);

-- ========== HELPERS ==========
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Does the signed-in person have one of these roles in this studio?
create or replace function public.has_role(p_studio uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships where studio_id = p_studio and user_id = auth.uid() and role = any (p_roles));
$$;

-- Is this studio allowed to take bookings? (paying, or still in its free trial)
create or replace function public.studio_is_active(p_studio uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from studios where id = p_studio
    and (status = 'active' or (status = 'trialing' and trial_ends_at > now())));
$$;

-- Plan limits: how many members each plan allows
create or replace function public.member_limit(p_plan text)
returns int language sql immutable as $$
  select case p_plan when 'pro' then 100000 when 'starter' then 150 else 150 end;
$$;

-- ========== ROW LEVEL SECURITY ==========
alter table public.profiles enable row level security;
alter table public.studios enable row level security;
alter table public.memberships enable row level security;
alter table public.classes enable row level security;
alter table public.bookings enable row level security;

-- Profiles: your own, plus the people in studios where you're owner or staff
drop policy if exists "read profiles" on public.profiles;
create policy "read profiles" on public.profiles for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from memberships m where m.user_id = profiles.id and public.has_role(m.studio_id, array['owner', 'staff'])));
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- Studios: members see their studios; only the owner may rename. Billing columns can't be changed from the app.
drop policy if exists "read my studios" on public.studios;
create policy "read my studios" on public.studios for select to authenticated
  using (public.has_role(id, array['owner', 'staff', 'member']));
drop policy if exists "owner renames studio" on public.studios;
create policy "owner renames studio" on public.studios for update to authenticated
  using (public.has_role(id, array['owner'])) with check (public.has_role(id, array['owner']));
revoke insert, update, delete on public.studios from authenticated, anon;
grant update (name) on public.studios to authenticated;

-- Memberships: you see your own; owner and staff see their studio's. Owner may change roles (not their own) and remove people.
drop policy if exists "read memberships" on public.memberships;
create policy "read memberships" on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.has_role(studio_id, array['owner', 'staff']));
drop policy if exists "owner changes roles" on public.memberships;
create policy "owner changes roles" on public.memberships for update to authenticated
  using (public.has_role(studio_id, array['owner']) and user_id <> auth.uid())
  with check (role = 'member' or (role = 'staff' and exists (
    select 1 from public.studios s where s.id = studio_id and s.plan = 'pro' and s.status = 'active')));
drop policy if exists "owner removes people or you leave" on public.memberships;
create policy "owner removes people or you leave" on public.memberships for delete to authenticated
  using ((public.has_role(studio_id, array['owner']) and user_id <> auth.uid()) or (user_id = auth.uid() and role <> 'owner'));
revoke insert on public.memberships from authenticated, anon;
revoke update on public.memberships from authenticated;
grant update (role) on public.memberships to authenticated;

-- Classes: studio members read; owner and staff manage
drop policy if exists "members read classes" on public.classes;
create policy "members read classes" on public.classes for select to authenticated
  using (public.has_role(studio_id, array['owner', 'staff', 'member']));
drop policy if exists "staff add classes" on public.classes;
create policy "staff add classes" on public.classes for insert to authenticated
  with check (public.has_role(studio_id, array['owner', 'staff']));
drop policy if exists "staff edit classes" on public.classes;
create policy "staff edit classes" on public.classes for update to authenticated
  using (public.has_role(studio_id, array['owner', 'staff'])) with check (public.has_role(studio_id, array['owner', 'staff']));
drop policy if exists "staff delete classes" on public.classes;
create policy "staff delete classes" on public.classes for delete to authenticated
  using (public.has_role(studio_id, array['owner', 'staff']));

-- Bookings: your own; owner and staff see their studio's. New bookings only through book_class().
drop policy if exists "read bookings" on public.bookings;
create policy "read bookings" on public.bookings for select to authenticated
  using (user_id = auth.uid() or public.has_role(studio_id, array['owner', 'staff']));
drop policy if exists "cancel bookings" on public.bookings;
create policy "cancel bookings" on public.bookings for delete to authenticated
  using (user_id = auth.uid() or public.has_role(studio_id, array['owner', 'staff']));
revoke insert, update on public.bookings from authenticated, anon;

-- ========== ACTIONS (database functions) ==========
-- Create a studio: the creator becomes its owner. Free 14-day trial.
create or replace function public.create_studio(p_name text, p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  if (select count(*) from memberships where user_id = auth.uid() and role = 'owner') >= 3 then
    raise exception 'You can own up to 3 studios';
  end if;
  insert into studios (name, slug) values (trim(p_name), lower(trim(p_slug))) returning id into v_id;
  insert into memberships (studio_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
exception when unique_violation then
  raise exception 'That web address is taken. Try another one.';
end;
$$;

-- Join a studio as a member, from its public booking page
create or replace function public.join_studio(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_studio studios;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  select * into v_studio from studios where slug = p_slug;
  if not found then raise exception 'Studio not found'; end if;
  if exists (select 1 from memberships where studio_id = v_studio.id and user_id = auth.uid()) then return v_studio.id; end if;
  if (select count(*) from memberships where studio_id = v_studio.id) >= public.member_limit(v_studio.plan) then
    raise exception 'This studio is full. Please contact the studio.';
  end if;
  insert into memberships (studio_id, user_id, role) values (v_studio.id, auth.uid(), 'member');
  return v_studio.id;
end;
$$;

-- Book a class safely: member of the studio, studio active, class not started, spots left
create or replace function public.book_class(p_class_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_class classes; v_taken int; v_id uuid;
begin
  if auth.uid() is null then raise exception 'Please log in first'; end if;
  select * into v_class from classes where id = p_class_id for update;
  if not found then raise exception 'Class not found'; end if;
  if not public.has_role(v_class.studio_id, array['owner', 'staff', 'member']) then raise exception 'Join this studio first'; end if;
  if not public.studio_is_active(v_class.studio_id) then raise exception 'Online booking is paused for this studio. Please contact the studio.'; end if;
  if v_class.starts_at < now() then raise exception 'This class has already started'; end if;
  select count(*) into v_taken from bookings where class_id = p_class_id;
  if v_taken >= v_class.capacity then raise exception 'Sorry, this class is full'; end if;
  insert into bookings (studio_id, class_id, user_id) values (v_class.studio_id, p_class_id, auth.uid())
    on conflict (class_id, user_id) do nothing returning id into v_id;
  if v_id is null then raise exception 'You have already booked this class'; end if;
  return v_id;
end;
$$;

-- Public timetable for a studio's booking page: classes and spots, never names. Works when logged out.
create or replace function public.public_timetable(p_slug text, p_from timestamptz, p_to timestamptz)
returns table (studio_name text, class_id uuid, title text, teacher text, level text,
               starts_at timestamptz, duration_min int, spots_left int)
language sql stable security definer set search_path = public as $$
  select s.name, c.id, c.title, c.teacher, c.level, c.starts_at, c.duration_min,
         (c.capacity - (select count(*) from bookings b where b.class_id = c.id))::int
  from studios s join classes c on c.studio_id = s.id
  where s.slug = p_slug and c.starts_at >= p_from and c.starts_at < p_to
    and p_to - p_from <= interval '31 days'
  order by c.starts_at;
$$;

-- Dashboard numbers for owner and staff
create or replace function public.studio_stats(p_studio uuid)
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_role(p_studio, array['owner', 'staff']) then raise exception 'Not allowed'; end if;
  return json_build_object(
    'members', (select count(*) from memberships where studio_id = p_studio and role = 'member'),
    'bookings_7d', (select count(*) from bookings b join classes c on c.id = b.class_id
                    where b.studio_id = p_studio and c.starts_at between now() and now() + interval '7 days'),
    'classes_7d', (select count(*) from classes where studio_id = p_studio and starts_at between now() and now() + interval '7 days'),
    'fill_rate', coalesce(round(100.0
       * (select count(*) from bookings b join classes c on c.id = b.class_id
          where b.studio_id = p_studio and c.starts_at between now() and now() + interval '7 days')
       / nullif((select sum(capacity) from classes
          where studio_id = p_studio and starts_at between now() and now() + interval '7 days'), 0)), 0)
  );
end;
$$;

revoke all on function public.create_studio(text, text), public.join_studio(text), public.book_class(uuid),
  public.studio_stats(uuid) from anon;
grant execute on function public.create_studio(text, text), public.join_studio(text), public.book_class(uuid),
  public.studio_stats(uuid) to authenticated;
grant execute on function public.public_timetable(text, timestamptz, timestamptz) to anon, authenticated;
