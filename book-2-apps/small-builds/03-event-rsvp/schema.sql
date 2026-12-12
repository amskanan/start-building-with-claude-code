-- Event RSVP. Paste into Supabase > SQL Editor and click Run.
-- Guests can send a reply, but nobody can read the list from the website.
create table if not exists public.rsvps (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 60),
  coming boolean not null,
  guests int not null default 0 check (guests between 0 and 2),
  created_at timestamptz not null default now()
);
alter table public.rsvps enable row level security;
create policy "guests can reply" on public.rsvps for insert to anon, authenticated with check (true);
-- No select policy: the list stays private. Read it in Supabase > Table Editor.

-- A safe headcount for the page: only a number, never names
create or replace function public.rsvp_count() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(1 + guests), 0)::int from rsvps where coming;
$$;
grant execute on function public.rsvp_count() to anon, authenticated;
