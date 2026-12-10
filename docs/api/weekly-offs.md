# Weekly-Off API

- `GET /api/employees/:id/weekly-offs`
- `POST /api/employees/:id/weekly-offs`
- `PATCH /api/weekly-offs/:id`
- `DELETE /api/weekly-offs/:id`

Create example:

```json
{
  "dayOfWeek": 0,
  "offType": "FIXED"
}
```

Weekdays use 0 for Sunday through 6 for Saturday. Fixed weekly offs are hard blockers; preferred weekly offs are soft preferences.

Duplicate employee/weekday records return HTTP 409. Deletion is soft.
