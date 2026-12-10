# Weekly Rest Planning

## Policy Assumptions

For scheduling purposes, each employee receives mandatory rest in rolling seven-calendar-day windows according to `weeklyRestDays`. Maximum consecutive work is evaluated independently.

Approved leave and approved comp-off count as confirmed non-working rest. Fixed weekly-offs are mandatory. Preferred weekly-offs are soft preferences.

This policy is an implementation assumption, not a claim of statutory labour-law compliance.

## Boundary Handling

Published history is loaded for the preceding seven days and following seven days. Missing boundary records remain unknown. Unknown boundaries produce warnings and conservative validation results.

Historical or following working-day data is not modified.

## Heuristic

Potential rest dates use:

```text
100 * additionalShortageSlots
+ 20 * priorityWeightedAdditionalShortage
+ 10 * lostBackupFlexibility
+ 5 * preferredOffPenalty
```

The implementation selects the lowest cost while deterministic tie-breaking uses preferred-off match, date and employee ID. It is not globally optimal.

Candidate-pool shortage is evaluated as:

```text
before = max(0, requiredStaff - currentCandidateCount)
after = max(0, requiredStaff - candidateCountAfterRemoval)
additional = after - before
```
