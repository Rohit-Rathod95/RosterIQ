# Constraint-Aware Greedy Scheduling

## Problem formulation

The engine receives a prepared context containing the monthly demand, availability and candidate matrices. It selects one in-memory employee-process-date assignment at a time until every open positive demand is filled or its candidate pool is exhausted.

The objective is heuristic maximum coverage with deterministic employee selection. It does not claim a globally optimal or globally repairable solution.

## Hard constraints

Candidate commitments reuse the unified Phase 3.3 constraint evaluator. Hard constraints include active employee, POD, brand and process eligibility; active allocations; approved leave and comp-off; fixed and planned mandatory rest; daily capacity; shift-window overlap; closed process and zero demand; duplicate assignments; rolling rest; and maximum consecutive work days.

The evaluator is invoked for resolved assignments only. Candidate evaluation does not mutate scheduling state. `tryAssign` resolves a time slot and commits only an assignment that passes every hard constraint.

## Soft preferences

The default employee score is:

```text
40 * primary
+ 20 * skill
+ 15 * continuity
+ 15 * fairness
+ 10 * preferred-off
```

Configured weights are finite and nonnegative, and their sum must be positive. Contributions are normalized by the configured total weight and rendered on a 0–100 scale.

## Process priority

For each unfilled demand, the engine calculates distinct dynamically valid candidates, then compares:

1. Candidate slack ascending.
2. Brand priority descending.
3. Remaining staffing demand descending.
4. Workload duration descending.
5. Brand-process ID ascending.
6. Date ascending where identifiers are equal.

Candidate slack is valid candidate count minus remaining demand. Candidate pools are recalculated after each successful assignment.

## Employee score

- Primary allocation factor: `PRIMARY = 1`, `BACKUP = 0`.
- Skill factor: `clamped(skillLevel / 5)`.
- Continuity: `1` for a recent same brand-process assignment, `0.5` for a recent assignment to another process for the same brand, otherwise `0`. Continuity uses only assignments in scheduling state or loaded historical state.
- Fairness: `1 - clamp(assignedMinutesSoFar / availableCapacitySoFar)`.
- Preferred weekly off: `0` on a preferred off date, otherwise `1`.

Available elapsed capacity excludes dates that are unavailable and planned mandatory-rest dates. It is also used as the fairness denominator, so approved leave does not directly penalize an employee.

## Candidate ranking

Candidates that pass hard constraints are ranked by:

1. Final score descending.
2. Primary allocation before backup.
3. Higher actual skill level.
4. Higher normalized fairness factor.
5. Lower already-used daily capacity.
6. Employee ID ascending.

This is deterministic; no random selection is used. A backup employee can outrank a primary employee when the total weighted score is higher.

## Greedy assignment loop

For each date:

1. Create a queue of open positive-demand entries.
2. Dynamically evaluate valid candidate counts.
3. Select the highest-priority demand.
4. Rank its valid candidates.
5. Attempt the highest-ranked candidate and then remaining candidates until one commits or the pool is exhausted.
6. Recalculate demand and affected candidate pools.
7. Remove satisfied or exhausted demands and record shortages.

The phase makes only additive assignments. It cannot swap or remove an assignment. Unavoidable, early-decision and other unresolved shortages are recorded rather than hidden.

## Multi-resource and cross-resource handling

A process can receive multiple distinct employees. An employee cannot fill the same process-date twice. One employee may cover multiple processes or brands during a date if the unified capacity and overlap constraints pass. Daily capacity and occupied intervals are global per employee.

## Shortages

Every unmet process-date demand produces an unfilled-demand record containing required, assigned and missing staffing, candidate counts and rejection reason counts. Structural, leave, fixed-rest, capacity, overlap, rest and generation-limit reasons are distinguished with existing constraint identifiers where possible.

## Roster finalisation

The finalizer creates one roster day per employee and date:

1. WORKING for assignments.
2. COMP_OFF for approved comp-off.
3. LEAVE for approved non-comp-off leave.
4. WEEKLY_OFF for fixed or planned rest.
5. UNASSIGNED otherwise.

Public holidays are not automatically assigned a HOLIDAY status because some brands operate on public holidays.

## Validation and metrics

After generation, the engine checks assignment month and entity references, positive duration, employee daily capacity, interval overlap, duplicate process assignments, overstaffing, leave/rest constraints, and roster-day consistency. The result is marked invalid or interrupted when its invariants fail or safety limits terminate generation.

Metrics include staffing coverage, workforce-minute coverage, assignment counts, employee workload, preferred-off violations, boundary unknowns and generation duration.

## Determinism and complexity

The engine has no randomness and requires no external service or database access after the prepared context is loaded. For a demand count D and employee count E, candidate evaluation is approximately O(D * E) per date and scheduling updates are in memory. Straight demand/queue recalculation is accepted for the current seed size. Trace entries are bounded when trace collection is enabled.

## Known limitations

- This is a one-pass greedy heuristic; it does not guarantee a globally optimal coverage arrangement.
- It does not implement assignment swaps or local repair.
- Missing historical boundaries remain unknown rather than confirmed compliant or violating.
- Final rolling-rest validation remains limited to the available state and historical boundary windows.

Future local search can remove or swap assignments to repair shortages, improve fairness or continuity, and recheck the unified constraint evaluator.
