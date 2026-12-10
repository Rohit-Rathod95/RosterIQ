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

The constraint evaluator and greedy engine are intentionally not implemented in this phase.

## Known Limitations

- No demand matrix or availability matrix is generated.
- No roster assignments are calculated or persisted.
- Missing historical roster records are unknown boundary history.
- Repository integration tests require an isolated database.
