-- Run this inside your Supabase Dashboard -> SQL Editor -> New Query -> Run

create extension if not exists pgcrypto;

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

-- Private per-user token for receiving Gmail-filtered utility emails via /api/inbound-bill
create table if not exists public.bill_ingest_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text unique not null,
  created_at timestamptz not null default now()
);

alter table public.bill_ingest_keys enable row level security;

drop policy if exists "Users manage own bill ingest token" on public.bill_ingest_keys;
create policy "Users manage own bill ingest token"
  on public.bill_ingest_keys
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Incoming parsed utility bill emails queued cleanly for review or auto-linking
create table if not exists public.bill_inbox_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  sender text,
  subject text,
  bill_name text not null,
  category text not null default 'Utility',
  amount numeric(10, 2),
  past_due_amount numeric(10, 2),
  minimum_due numeric(10, 2),
  due_date text,
  snippet text,
  status text not null default 'pending',
  received_at timestamptz not null default now()
);

alter table public.bill_inbox_events enable row level security;

drop policy if exists "Users manage own bill inbox events" on public.bill_inbox_events;
create policy "Users manage own bill inbox events"
  on public.bill_inbox_events
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.ingest_bill_email(
  p_token text,
  p_sender text default '',
  p_subject text default '',
  p_bill_name text default 'Utility Bill',
  p_category text default 'Utility',
  p_amount numeric default null,
  p_past_due_amount numeric default null,
  p_minimum_due numeric default null,
  p_due_date text default null,
  p_snippet text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_event_id uuid;
begin
  select user_id into v_user_id
  from public.bill_ingest_keys
  where token = trim(p_token)
  limit 1;

  if v_user_id is null then
    return jsonb_build_object('ok', false, 'error', 'Invalid token');
  end if;

  insert into public.bill_inbox_events (
    user_id, sender, subject, bill_name, category, amount, past_due_amount, minimum_due, due_date, snippet
  )
  values (
    v_user_id, p_sender, p_subject, coalesce(nullif(trim(p_bill_name), ''), 'Utility Bill'),
    coalesce(nullif(trim(p_category), ''), 'Utility'), p_amount, p_past_due_amount, p_minimum_due, p_due_date, p_snippet
  )
  returning id into v_event_id;

  return jsonb_build_object('ok', true, 'id', v_event_id);
end;
$$;

revoke all on function public.ingest_bill_email(text, text, text, text, text, numeric, numeric, numeric, text, text) from public;
grant execute on function public.ingest_bill_email(text, text, text, text, text, numeric, numeric, numeric, text, text) to anon, authenticated;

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

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'bill_inbox_events'
  ) then
    alter publication supabase_realtime add table public.bill_inbox_events;
  end if;
end
$$;
