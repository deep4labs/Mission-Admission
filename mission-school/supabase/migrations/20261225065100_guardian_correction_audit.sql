-- Dedicated synthetic staging: extend the audit enum for an explicit
-- consented correction. No data, roles, RLS policies or retention changed.
begin;
alter table mission.audit_events drop constraint audit_events_kind_check;
alter table mission.audit_events add constraint audit_events_kind_check
 check(kind in ('intake','book','handoff','advance','assign','retry','reconcile',
 'optout','call','erase','retention','due','simulate','sync_ok','sync_retry','update'));
commit;
