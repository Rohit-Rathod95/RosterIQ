# Brand-Process Management API

Brand-process configurations bind a process to a brand.

## Endpoints

### GET /api/brands/:id/processes

Returns configurations for an existing brand. Supports `isActive=true|false`.

### POST /api/brands/:id/processes

```json
{
  "processId": 4,
  "minStaff": 2,
  "workloadMinutes": 120,
  "operatingCalendar": null,
  "windowStart": "09:00",
  "windowEnd": "12:00"
}
```

Brand and process must exist and be active. The brand/process combination must be unique.

### GET /api/brand-processes/:id

Returns one configuration.

### PATCH /api/brand-processes/:id

Supports `minStaff`, `workloadMinutes`, `operatingCalendar`, `windowStart`, and `windowEnd`. Both window fields must be supplied or explicitly cleared together. Merged existing/new values are validated.

### DELETE /api/brand-processes/:id

Soft deletion is used. Deactivation is rejected for active employee allocations or current/future published roster assignments.

## Calendar Resolution

```text
effective calendar = brand-process operatingCalendar ?? brand operatingCalendar
```

Future scheduling precedence:

1. Effective operating calendar determines whether the process is open.
2. Specific-date coverage override.
3. Day-of-week coverage override.
4. Default brand-process minimum staffing and workload.

Coverage overrides must not reopen a closed process unless future business rules explicitly permit it.

## Workload and Staffing

- `workloadMinutes` is required work per assigned employee.
- It is not multiplied by `minStaff`.
- `minStaff` is the count of distinct employees required.
- A window must have `windowStart` and `windowEnd` together.
- Overnight windows are not supported.
- Workload duration must fit inside the window.

## Concurrency

Creation locks the brand first, then the process. Updates and deactivation lock the configuration. Future allocation and scheduling modules must follow these row-locking and dependency-checking rules.
