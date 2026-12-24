# Mission School database preparation

Step 7A is offline only. No data transfer, remote migration or production cutover is included.

## Reproduce locally

Use Node 24 and a non-root test account with PostgreSQL initdb and pg_ctl on PATH.
Run npm ci, npm run check, npm test and npm run test:postgres in mission-school.
The last command creates a disposable cluster on a random loopback port, using
trust authentication for fictional fixtures only. Run on an isolated host.
It supplies test equivalents of auth.users, auth.uid() and auth.jwt(). This
checks database policy behavior, not actual Supabase MFA enrollment or sign-in.
The existing GitHub workflow runs the default suite only.

## Configuration contract for a later approved staging cutover

Use a new dedicated project only. Review all three SQL files in order on an
empty database. The third migration expects the first two and introduces a
NOLOGIN mission_runtime group. The administrator must provision an unprivileged
LOGIN per school, inheriting only mission_runtime, and bind that login to one
mission.schools UUID and environment in mission.runtime_schools. The login
must not own tables or have privileged role memberships. Do not expose the
mission schema through the public Data API. Staff SELECT access requires
authenticated membership, an aal2 claim and admin or assignment scope.
Actual identity enrollment, staff UI and production launch remain separate work.

Set APP_ENV=staging, MISSION_STORAGE=postgres, SUPABASE_SCHOOL_ID to the binding
UUID, and MISSION_DATABASE_URL to the secret direct PostgreSQL URL on
db.<project-ref>.supabase.co using that mission_ login. Use certificate
verification and a trusted CA. Do not set STAGING_DB or SUPABASE_SECRET_KEY
in this mode. A direct connection is required. No staging REST mirror writes
are made back to the primary. The legacy demo REST mirror is not migrated.
SQLite remains a separate synthetic mode. Production HTTP startup stays blocked.

State, consent, visits and job references commit atomically. Delivery locks
serialize Sheets writes within this database. A lost acknowledgement can
cause redelivery, so provider idempotence remains required. Jobs are stored
by school and opaque workspace, with no lead body. Retry scheduling needs a
running process. A 30-day expiry is swept at startup and hourly. Audit entries
contain school, event type, timestamp and a random event identifier only.
Before a later cutover reconcile existing SQLite records and pending remote
deletes. Do not discard a queue or assume these migrations copy it.
