begin;
-- Separate from workspaces so last-lead cleanup cannot remove the guard.
create table mission.erased_intake_keys (
 school uuid not null references mission.schools,
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),
 primary key(school,fingerprint)
);
alter table mission.erased_intake_keys enable row level security;
revoke all on mission.erased_intake_keys from public, anon, authenticated;
grant select,insert on mission.erased_intake_keys to mission_runtime;
create policy own_erased_keys on mission.erased_intake_keys to mission_runtime
 using (school=(select school from mission.runtime_schools where login=current_user))
 with check (school=(select school from mission.runtime_schools where login=current_user));
commit;
