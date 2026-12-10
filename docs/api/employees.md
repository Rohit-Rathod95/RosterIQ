# Employee Management API

Base path: `/api/employees`

Employee records contain potentially sensitive personal and leave information. Authentication and authorization are not implemented yet, so this API must not be exposed publicly.

## GET /api/employees

Query parameters:

| Parameter | Type | Default | Description |
|---|---|---:|---|
| `search` | string | omitted | Case-insensitive name, code or email search |
| `podId` | positive integer | omitted | Filter by POD |
| `role` | enum | omitted | `EMPLOYEE`, `POD_LEAD`, or `MANAGER` |
| `isActive` | `true` or `false` | `true` | Active status |
| `page` | integer | `1` | Positive page |
| `limit` | integer | `20` | Positive page size, maximum 100 |

## GET /api/employees/:id

Returns employee data, POD details and active primary/backup allocation counts.

## POST /api/employees

```json
{
  "employeeCode": "EMP033",
  "fullName": "Test Employee",
  "email": "employee33@example.com",
  "podId": 10,
  "role": "EMPLOYEE",
  "dailyCapacityMinutes": 480,
  "weeklyRestDays": 1,
  "maxConsecutiveWorkDays": 6
}
```

The POD must exist and be active. Email addresses are normalized to lowercase. Employee code and email duplicates return `409`.

## PATCH /api/employees/:id

Supports partial updates to code, name, email, POD, role, daily capacity, weekly rest days and consecutive work days. Empty bodies and unknown fields are rejected. A destination POD must exist and be active.

Allocation records are preserved during POD transfers. Cross-POD allocations remain allowed by the existing data model.

Changing capacity or rest rules is rejected when the employee has current or future assignments in a published roster. Other roster-impact validation is deferred to scheduling and conflict-detection phases.

## DELETE /api/employees/:id

Soft deletion is used. Repeated deactivation is idempotent.

Deactivation is rejected when the employee has:

- Any active allocation
- Current or future assignments in published rosters

Published roster assignments and historical records are preserved. The employee row is locked with `FOR UPDATE` during deactivation.

Future allocation and scheduling modules should lock POD/employee rows consistently and recheck active status and published assignments before writes.

## GET /api/employees/:id/allocations

Optional filters:

- `allocationType`: `PRIMARY` or `BACKUP`
- `isActive`: `true` or `false`

## GET /api/employees/:id/weekly-offs

Returns weekday preferences using:

- `0`: Sunday
- `1`: Monday
- `2`: Tuesday
- `3`: Wednesday
- `4`: Thursday
- `5`: Friday
- `6`: Saturday

## GET /api/employees/:id/leaves

Optional filters:

- `status`: `PENDING`, `APPROVED`, `REJECTED`, or `CANCELLED`
- `leaveType`: `CASUAL_LEAVE`, `SICK_LEAVE`, `EARNED_LEAVE`, `COMP_OFF`, or `OTHER`
- `fromDate`: `YYYY-MM-DD`
- `toDate`: `YYYY-MM-DD`

Date ranges use leave overlap semantics: a leave is returned when `leave.end_date >= fromDate` and `leave.start_date <= toDate`.

## Status Codes

| Code | Meaning |
|---:|---|
| 200 | Success |
| 201 | Employee created |
| 400 | Invalid ID, enum, date or request body |
| 404 | Employee not found |
| 409 | Duplicate value, inactive POD or unsafe deactivation/update |
| 500 | Unexpected server error |

## Testing

```powershell
cd backend
npm test
npm run typecheck
npm run build
```

Tests use mocked repositories. Destructive integration testing against the existing Supabase seed dataset is not used; isolated database integration tests require a separate PostgreSQL database.
