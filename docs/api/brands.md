# Brand Management API

Base path: `/api/brands`

## Endpoints

### GET /api/brands

Supports `search`, `podId`, `operatingCalendar`, `priority`, `isActive=true|false`, `page`, and `limit` (maximum 100).

Returns POD and aggregate process/employee counts. Primary and backup employee counts are distinct counts of employees and may overlap when an employee has both allocation types.

### GET /api/brands/:id

Returns brand details, POD information and aggregate counts.

### POST /api/brands

```json
{
  "name": "TechGear",
  "description": "Consumer electronics brand",
  "podId": 10,
  "operatingCalendar": "ALL_DAYS",
  "priority": 4
}
```

The parent POD must be active. Names are unique. Priority 5 is highest. No process configurations or allocations are created automatically.

### PATCH /api/brands/:id

Supports partial updates to name, description, POD, operating calendar and priority. Empty bodies and unknown fields are rejected. Description may be `null`.

POD or calendar changes are rejected while current or future published roster assignments depend on the brand.

### DELETE /api/brands/:id

Soft deletion is used. Deactivation is rejected for active brand-process configurations, active allocations or current/future published assignments.

### GET /api/brands/:id/employees

Returns each employee once with their allocations.

Optional filters:

- `allocationType=PRIMARY|BACKUP`
- `employeeIsActive=true|false`
- `allocationIsActive=true|false`

These parameters separately control employee and allocation filtering.

All mutation endpoints require authentication/authorization before public deployment.
