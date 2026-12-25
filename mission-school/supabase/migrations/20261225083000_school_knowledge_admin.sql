begin;
create table mission.knowledge_entries (
 school uuid not null references mission.schools(id),
 id text not null check(id ~ '^[a-z][a-z0-9-]{1,79}$'),
 version integer not null check(version>0),
 approval text not null check(approval in ('pending-approval','demo-approved','disabled')),
 payload jsonb not null check(jsonb_typeof(payload)='object'),
 updated_at timestamptz not null default now(),
 primary key(school,id)
);
create table mission.knowledge_history (
 school uuid not null references mission.schools(id),
 id text not null,
 version integer not null,
 action text not null check(action in ('edit','approve','disable')),
 snapshot jsonb not null,
 occurred_at timestamptz not null default now(),
 primary key(school,id,version),
 foreign key(school,id) references mission.knowledge_entries(school,id)
);
alter table mission.knowledge_entries enable row level security;
alter table mission.knowledge_history enable row level security;
create policy school_backend on mission.knowledge_entries for all to mission_runtime
 using (school=(select school from mission.runtime_schools where login=current_user))
 with check (school=(select school from mission.runtime_schools where login=current_user));
create policy school_backend on mission.knowledge_history for all to mission_runtime
 using (school=(select school from mission.runtime_schools where login=current_user))
 with check (school=(select school from mission.runtime_schools where login=current_user));
revoke all on mission.knowledge_entries,mission.knowledge_history from public,anon,authenticated;
grant select,insert,update on mission.knowledge_entries to mission_runtime;
grant select,insert on mission.knowledge_history to mission_runtime;
commit;
