# Scheduling Constraints

## Coverage Precedence

The resolved demand precedence is:

1. Closed operating calendar
2. Specific-date coverage override
3. Day-of-week coverage override
4. Default brand-process minimum staffing and workload

A closed operating calendar always takes precedence over coverage overrides.

## Calendar Rules

- `ALL_DAYS`
- `EXCLUDE_HOLIDAYS`
- `EXCLUDE_SUNDAYS_HOLIDAYS`

The brand-process operating calendar overrides the brand calendar when configured.

## Availability

The availability endpoint returns:

- Hard blockers: inactive employee/POD, approved leave, approved comp-off, fixed weekly off
- Soft preferences: preferred weekly off
- Warnings: pending leave

Pending and preferred weekly-off states do not make an employee unavailable.

This endpoint does not evaluate remaining capacity, weekly rest compliance, overlaps, shift coverage or date-specific demand.

## Leave Disruption

Approving leave after roster publication preserves assignments and creates CRITICAL `LEAVE_CONFLICT` records for affected published assignments. It increments affected roster revisions and adds a `leave.approved` notification event with a deterministic idempotency key.

Cancellation preserves history and requires affected rosters to be revalidated. This module does not automatically regenerate or remove assignments.

## Date Handling

Date-only values use `YYYY-MM-DD` and UTC-based weekday calculations. The company timezone is Asia/Kolkata. Coverage and leave ranges are inclusive.

## Concurrency

Leave overlap checks lock the employee row. Approval and cancellation use transaction-level updates. Published-roster changes must use the same employee/roster locking protocol in future scheduling services.
