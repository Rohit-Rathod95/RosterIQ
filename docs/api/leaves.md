# Leave API

- `GET /api/leaves`
- `GET /api/leaves/:id`
- `POST /api/leaves`
- `PATCH /api/leaves/:id`
- `PATCH /api/leaves/:id/approve`
- `PATCH /api/leaves/:id/reject`
- `PATCH /api/leaves/:id/cancel`
- `GET /api/employees/:id/leaves`

Create example:

```json
{
  "employeeId": 35,
  "startDate": "2027-01-15",
  "endDate": "2027-01-17",
  "leaveType": "CASUAL_LEAVE",
  "reason": "Personal reasons"
}
```

Leave ranges are inclusive. PENDING leaves can be edited. Approval creates an impact summary and, for published roster assignments, CRITICAL `LEAVE_CONFLICT` records and increments roster revisions.

Development approval actor header:

```text
X-Development-Actor-Employee-Id: 35
```

This header does not prove identity or authorization in production.
