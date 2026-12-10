# Scheduling Engine Architecture

## Input and Output

`loadSchedulingContext(request)` returns static scheduling data in a repeatable-read PostgreSQL snapshot. It does not create assignments or mutate database state.

The engine will consume `SchedulingContext` and maintain a separate `MutableSchedulingState`.

## Batch Loading

The loader loads active pods, employees, brands, processes, brand-processes, allocations, holidays, weekly-offs, overlapping approved/pending leaves and applicable coverage overrides in batches. A snapshot is held only while loading and is released before scheduling computation.

## Lookup Structures

The context provides maps and sets for employees, PODs, brands, processes, brand-processes, allocations, weekly-offs, leaves, coverage requirements and holiday dates.

## Boundaries

Published roster days are loaded for the preceding seven calendar days and following seven calendar days. Missing previous or following published rosters are recorded explicitly as missing boundary information. Future constraint evaluation must treat missing history as unknown, not confirmed rest.

## Constraints

Hard constraints include inactive entities, allocations, leaves, fixed offs, capacity, overlaps, closed processes and rest/consecutive-day limits.

Soft constraints include preferred offs, backup allocations, workload balance and brand continuity.

The Phase 3.3 constraint evaluator remains the single source of truth for assignment hard constraints. The Phase 3.4 greedy engine calls it without mutating scheduling state during candidate evaluation.

## Known Limitations

- Demand, availability and candidate matrices are preparation-only; they do not generate assignments.
- No roster assignments are calculated or persisted.
- Missing historical roster records are unknown boundary history.
- Repository integration tests require an isolated database.
## Matrix Preparation

Phase 3.2 transforms the static context into monthly demand, availability and candidate matrices in memory. The prepared context is immutable relative to matrix builders and does not generate roster assignments.

## Constraint Foundation

Phase 3.3 adds mandatory rest planning, mutable scheduling state and pure assignment validation. The future greedy engine must call `tryAssign` or the evaluator before committing assignments.

## Greedy Scheduling

Phase 3.4 adds deterministic in-memory greedy generation. It uses matrix and rest indexes, never mutates the prepared context, and reports partial coverage rather than silently treating shortages as success.
