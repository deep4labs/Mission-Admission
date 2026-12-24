-- Server-only staging CRM mirror. The service uses a dedicated Supabase secret key.
begin;
create table if not exists public.mission_school_leads (
 id uuid primary key default gen_random_uuid(),
 school_id text not null,
 lead_id text not null,
 session_id text,
 payload jsonb not null,
 updated_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 unique(school_id,lead_id)
);
alter table public.mission_school_leads enable row level security;
revoke all on table public.mission_school_leads from public, anon, authenticated;
grant select,insert,update,delete on table public.mission_school_leads to service_role;
create index if not exists mission_school_leads_session_idx on public.mission_school_leads(school_id,session_id);
commit;
