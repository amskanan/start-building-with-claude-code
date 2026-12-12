-- Shared shopping list. Paste into Supabase > SQL Editor and click Run.
-- Anyone with the link can use the list: fine for a family list, NOT for private data.
create table if not exists public.shopping_items (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 60),
  added_by text check (char_length(added_by) <= 20),
  done boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.shopping_items enable row level security;
create policy "anyone with the link can read" on public.shopping_items for select to anon, authenticated using (true);
create policy "anyone with the link can add" on public.shopping_items for insert to anon, authenticated with check (true);
create policy "anyone with the link can tick" on public.shopping_items for update to anon, authenticated using (true) with check (true);
create policy "anyone with the link can remove" on public.shopping_items for delete to anon, authenticated using (true);
-- Send changes to every open phone instantly
alter publication supabase_realtime add table public.shopping_items;
