# Process Management API

Base path: `/api/processes`

## Endpoints

### GET /api/processes

Supports `search`, `isActive=true|false`, `page`, and `limit`. Returns active brand count.

### GET /api/processes/:id

Returns process details and active brand count.

### POST /api/processes

```json
{
  "code": "QA",
  "name": "Quality Assurance",
  "description": "Customer support quality monitoring"
}
```

Code is trimmed and uppercase-normalized. Valid codes contain 2–20 letters, numbers, underscores or hyphens.

### PATCH /api/processes/:id

Supports code, name and description updates. Unknown fields and empty bodies are rejected. Direct `isActive` updates are not accepted.

### DELETE /api/processes/:id

Soft deletion is used. Deactivation is rejected for active brand-process configurations, active allocations or current/future published roster assignments.

## Status Codes

| Code | Meaning |
|---:|---|
| 200 | Success |
| 201 | Created |
| 400 | Invalid request |
| 404 | Process not found |
| 409 | Duplicate code or unsafe deactivation/update |
| 500 | Unexpected server error |
