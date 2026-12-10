# Monthly Matrix Preparation

## Demand Matrix

The demand matrix contains one `DailyDemand` for every active brand-process and every scheduling date. Closed process dates are retained with zero staffing.

Calendar precedence:

1. Process-specific operating calendar
2. Brand operating calendar

Staffing precedence:

1. Closed calendar
2. Specific-date override
3. Weekday override
4. Brand-process default

## Availability Matrix

The availability matrix contains date-level employee records. Hard blockers include inactive employee/POD, approved leave, approved comp-off and fixed weekly offs. Preferred weekly offs and pending leaves are soft or warning states.

## Candidate Matrix

Candidate pools include structurally available employees with sufficient individual daily capacity for one workload assignment.

Ordering:

1. PRIMARY before BACKUP
2. Higher skill level
3. Employee ID

Candidate slack is `candidateCount - requiredStaff`. Potential shortage is `max(0, requiredStaff - candidateCount)`.

## Metrics

Preparation metrics distinguish process-date entries from total staffing slots. Multiple employees required for one process-day count as multiple staffing slots.

## Complexity

With N employees, D dates, B brand-processes and A allocations:

- Demand preparation: O(B * D)
- Availability preparation: O(N * D)
- Candidate preparation: O(B * D * allocations per brand-process)
- Lookup: O(1) through nested maps

## Limitations

Matrix preparation does not evaluate remaining capacity, shift overlap, fixed rest planning, consecutive work limits or published roster assignments. Candidate presence is not guaranteed staffing coverage.
