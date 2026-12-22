-- Pegar completo en Supabase: SQL Editor > New query > Run.
create table if not exists public.tracker (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null check (pg_column_size(data) < 500000),
  rev int not null default 1
);
create table if not exists public.push_subs (
  endpoint text primary key check (endpoint like 'https://%' and length(endpoint) < 1000),
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null, auth text not null, last_sent text
);
alter table public.tracker enable row level security;
alter table public.push_subs enable row level security;
revoke all on public.tracker, public.push_subs from anon;
grant select, insert, update, delete on public.tracker, public.push_subs to authenticated;
grant all on public.tracker, public.push_subs to service_role;
-- Cada persona ve y cambia solo lo suyo.
drop policy if exists propio on public.tracker;
create policy propio on public.tracker for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists propio on public.push_subs;
create policy propio on public.push_subs for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
