# POD Management API

Base path: `/api/pods`

PODs are soft-deactivated. The API does not physically delete POD records. Authentication and authorization are not implemented yet, so mutation endpoints must not be exposed publicly.

## GET /api/pods

Returns active PODs by default.

Query parameters:

| Parameter | Type | Default | Description |
|---|---|---:|---|
| `search` | string | omitted | Case-insensitive name search |
| `isActive` | `true` or `false` | `true` | Active status filter |
| `page` | integer | `1` | Positive page number |
| `limit` | integer | `20` | Positive page size, maximum 100 |

Example:

```http
GET /api/pods?search=POD&isActive=true&page=1&limit=20
```

## GET /api/pods/:id

Returns POD details, active employee and brand counts, and the first active POD lead.

## POST /api/pods

```json
{
  "name": "POD Delta",
  "description": "New operational POD"
}
```

POD names are trimmed and must contain 2–100 characters. Descriptions are nullable and limited to 1000 characters. Duplicate names return `409`.

## PATCH /api/pods/:id

```json
{
  "name": "POD Delta Updated",
  "description": "Updated description"
}
```

The body must contain at least one allowed field. Unknown fields and `isActive` changes are rejected. Description can be explicitly set to `null`.

## DELETE /api/pods/:id

Deactivation is blocked while the POD has active employees or active brands. Repeated deactivation is idempotent.

## GET /api/pods/:id/employees

Optional `isActive=true|false` filter. The response includes employee capacity and scheduling constraints.

## GET /api/pods/:id/brands

Optional `isActive=true|false` filter. The response includes the active process count.

## Status Codes

| Code | Meaning |
|---:|---|
| 200 | Success |
| 201 | POD created |
| 400 | Invalid parameters or request body |
| 404 | POD or route not found |
| 409 | Duplicate name or unsafe deactivation |
| 500 | Unexpected server error |

## Concurrency

POD deactivation uses a PostgreSQL transaction and locks the POD row with `FOR UPDATE`. Dependency checks and the update run in the same transaction. New employee/brand services must still enforce that assignments are not made to inactive PODs.

## Testing

Run:

```powershell
cd backend
npm test
npm run typecheck
npm run build
```

Destructive integration tests are intentionally not run against the existing Supabase seed dataset. Database integration testing requires an isolated PostgreSQL/test database.
