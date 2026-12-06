-- Run this once inside your Supabase Dashboard -> SQL Editor -> New Query -> Run

create table if not exists public.jarvis_states (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.jarvis_states enable row level security;

drop policy if exists "Users manage own JARVIS state" on public.jarvis_states;
create policy "Users manage own JARVIS state"
  on public.jarvis_states
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'jarvis_states'
  ) then
    alter publication supabase_realtime add table public.jarvis_states;
  end if;
end
$$;
