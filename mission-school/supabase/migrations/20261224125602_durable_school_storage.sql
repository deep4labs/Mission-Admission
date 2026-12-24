begin;
-- Each dedicated database login belongs to exactly one school. Never use
-- postgres, service_role or a BYPASSRLS login for application traffic.
create role mission_runtime nologin nobypassrls;
create table mission.runtime_schools (
 login name primary key, school uuid not null references mission.schools,
 environment text not null check(environment in ('staging','production'))
);
alter table mission.runtime_schools enable row level security;
create policy own_binding on mission.runtime_schools for select to mission_runtime
 using (login=current_user);
grant usage on schema mission to mission_runtime;
grant select on mission.runtime_schools to mission_runtime;

-- Restrictive policies combine with all existing membership/assignment policies.
do $$
declare rel text;
begin
 foreach rel in array array['staff','schools','knowledge','enquiries','appointments','events'] loop
  execute format('create policy require_mfa on mission.%I as restrictive for select to authenticated using ((select auth.jwt()->>''aal'')=''aal2'')',rel);
 end loop;
end $$;

create table mission.workspaces (
 school uuid not null references mission.schools, scope text not null,
 metadata jsonb not null, primary key(school,scope)
);
alter table mission.enquiries
 add column scope text,
 add column payload jsonb,
 add column mirror jsonb,
 add foreign key(school,scope) references mission.workspaces(school,scope),
 add constraint bounded_retention check (scope is null or
  (payload is not null and created_at is not null and expires_at=created_at+interval '720 hours'));
create index school_expiry on mission.enquiries(school,expires_at);
create index workspace_enquiries on mission.enquiries(school,scope);
alter table mission.appointments alter column school set not null;
create table mission.consents (
 school uuid not null, lead uuid not null, purpose text not null
  check(purpose in ('storage','phone','email','student')),
 granted_at timestamptz not null, revoked_at timestamptz,
 primary key(school,lead,purpose),
 foreign key(school,lead) references mission.enquiries(school,id) on delete cascade
);
-- Deliberately no lead FK or arbitrary data column. Erasure must survive
-- removal of the final enquiry, including a provider outage.
create table mission.retry_jobs (
 school uuid not null, scope text not null, lead uuid not null,
 provider text not null check(provider in ('sheets','supabase')),
 remove boolean not null, job_id uuid not null unique,
 attempts integer not null check(attempts>=0), due_ms bigint not null check(due_ms>=0),
 primary key(school,scope,lead,provider),
 foreign key(school,scope) references mission.workspaces(school,scope)
);
create index pending_jobs on mission.retry_jobs(school,due_ms);
create table mission.audit_events (
 id uuid primary key default gen_random_uuid(), school uuid not null references mission.schools,
 kind text not null check(kind in ('intake','book','handoff','advance','assign','retry','reconcile',
 'optout','call','erase','retention','due','simulate','sync_ok','sync_retry')),
 occurred_at timestamptz not null default now()
);
do $$
declare rel text;
begin
 foreach rel in array array['workspaces','consents','retry_jobs','audit_events','enquiries','appointments'] loop
  execute format('alter table mission.%I enable row level security',rel);
  execute format('create policy school_backend on mission.%I for all to mission_runtime
    using (school=(select school from mission.runtime_schools where login=current_user))
    with check (school=(select school from mission.runtime_schools where login=current_user))',rel);
 end loop;
end $$;
grant select,insert,update,delete on mission.workspaces,mission.enquiries,mission.appointments,
 mission.consents,mission.retry_jobs to mission_runtime;
grant insert on mission.audit_events to mission_runtime;
grant select on mission.consents,mission.audit_events to authenticated;
create policy consent_reader on mission.consents for select to authenticated
 using ((select auth.jwt()->>'aal')='aal2' and lead in (select id from mission.enquiries));
create policy audit_admin on mission.audit_events for select to authenticated
 using ((select auth.jwt()->>'aal')='aal2' and school in (select school from mission.staff where role='admin'));
revoke all on mission.retry_jobs,mission.workspaces,mission.runtime_schools from public,anon,authenticated;
commit;
