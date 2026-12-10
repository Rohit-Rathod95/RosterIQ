# Coverage Requirement API

- `GET /api/brand-processes/:id/coverage-requirements`
- `POST /api/brand-processes/:id/coverage-requirements`
- `GET /api/brand-processes/:id/demand?date=YYYY-MM-DD`
- `PATCH /api/coverage-requirements/:id`
- `DELETE /api/coverage-requirements/:id`

Weekday override:

```json
{
  "dayOfWeek": 1,
  "minStaff": 3,
  "workloadMinutes": 180
}
```

Specific-date override:

```json
{
  "specificDate": "2027-01-20",
  "minStaff": 4,
  "workloadMinutes": 180
}
```

Exactly one target must be supplied. `minStaff` may be zero. Null workload inherits the brand-process default.
