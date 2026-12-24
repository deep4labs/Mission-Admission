-- अGyan360. Review in a new disposable Supabase sandbox only.
begin;
create schema mission;
revoke all on schema mission from public, anon, authenticated;
create table mission.schools(id uuid primary key default gen_random_uuid(), name text not null);
create table mission.staff(school uuid references mission.schools,person uuid references auth.users on delete cascade,role text not null check(role in ('admin','counsellor')),primary key(school,person));
create table mission.knowledge(school uuid references mission.schools,topic text,language text check(language in ('hi','hinglish','en')),answer text not null,source text not null,approved_by uuid references auth.users,verified_at timestamptz,primary key(school,topic,language));
create table mission.enquiries(
 id uuid primary key default gen_random_uuid(), school uuid not null references mission.schools,
 session_id uuid not null, crm_call_id text, grade_interest text not null,academic_session text not null,
 language text check(language in ('hi','hinglish','en')),stage smallint not null default 0 check(stage between 0 and 7),
 assigned_to uuid, summary text check(length(summary)<=500), consent_timestamp timestamptz not null,
 channel text not null default 'none' check(channel in ('none','phone','email')), opted_out_at timestamptz,
 next_followup_at timestamptz,expires_at timestamptz not null,
 created_at timestamptz default now(), updated_at timestamptz default now(),
 unique(school,session_id),unique(school,crm_call_id),unique(school,id),
 foreign key(school,assigned_to) references mission.staff(school,person),
 check(opted_out_at is null or channel='none'),check(channel<>'none' or next_followup_at is null)
);
create table mission.appointments(school uuid,lead uuid primary key,slot timestamptz not null,unique(school,slot),foreign key(school,lead) references mission.enquiries(school,id) on delete cascade);
create table mission.events(id uuid primary key,school uuid not null,lead uuid not null,kind text not null check(kind in ('consent','assigned','booked','optout','sync_error','sent')),created_at timestamptz default now(),foreign key(school,lead) references mission.enquiries(school,id) on delete cascade);
alter table mission.staff enable row level security;
alter table mission.schools enable row level security;
alter table mission.knowledge enable row level security;
alter table mission.enquiries enable row level security;
alter table mission.appointments enable row level security;
alter table mission.events enable row level security;
revoke all on all tables in schema mission from public,anon,authenticated;
grant usage on schema mission to authenticated;
grant select on all tables in schema mission to authenticated;
create policy own_role on mission.staff for select to authenticated using (person=auth.uid());
create policy school_reader on mission.schools for select to authenticated using (id in (select school from mission.staff));
create policy approved on mission.knowledge for select to authenticated using (verified_at is not null and approved_by is not null and school in (select school from mission.staff));
create policy assigned_reader on mission.enquiries for select to authenticated using (expires_at>now() and exists(select 1 from mission.staff s where s.school=enquiries.school and (s.role='admin' or s.person=enquiries.assigned_to)));
create policy visit_reader on mission.appointments for select to authenticated using (lead in (select id from mission.enquiries));
create policy event_reader on mission.events for select to authenticated using (lead in (select id from mission.enquiries));
commit;
