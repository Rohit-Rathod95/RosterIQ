# Dynamic Constraint Evaluation

## Evaluation Order

The evaluator checks eligibility, date-level availability, planned rest, daily demand and operating calendar, daily capacity, shift windows, overlap, duplicate assignments, rolling rest and consecutive working days.

The evaluator is pure and never mutates scheduling state.

## State Operations

`tryAssign` resolves a time interval, evaluates the complete proposal, and commits only valid assignments. State clones are independent and support safe simulation.

## Time Windows

Assignments use half-open intervals `[start, end)`. Adjacent intervals do not overlap. Processes with windows are scheduled inside those windows. Processes without windows use the default 09:00–18:00 scheduling horizon.

Default horizon and rest policy are implementation assumptions.

## Limitations

Final roster rest validation, greedy selection, weighted scoring and full monthly generation remain future phases.
