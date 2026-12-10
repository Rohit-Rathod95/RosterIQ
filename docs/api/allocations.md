# Employee Allocation Management API

Base paths:

- `/api/allocations`
- `/api/brand-processes/:id/employees`
- `/api/brand-processes/:id/eligible-employees`

## Allocation listing

`GET /api/allocations`

Supported filters: `employeeId`, `brandId`, `brandProcessId`, `processId`, `podId`, `allocationType`, `skillLevel`, `isActive`, `search`, `page`, `limit`.

`podId` filters the employee's home POD. Use a brand-specific filter through `brandId` when filtering by brand.

## Allocation details

`GET /api/allocations/:id`

## Create allocation

`POST /api/allocations`

```json
{
  "employeeId": 35,
  "brandProcessId": 82,
  "allocationType": "PRIMARY",
  "skillLevel": 4
}
```

The employee and brand-process parents must be active. Employee and brand-process IDs may belong to different PODs; cross-POD allocations are allowed.

An inactive existing allocation must be reactivated with PATCH instead of recreated.

## Bulk creation

`POST /api/allocations/bulk`

```json
{
  "allocations": [
    {
      "employeeId": 35,
      "brandProcessId": 82,
      "allocationType": "PRIMARY",
      "skillLevel": 5
    },
    {
      "employeeId": 35,
      "brandProcessId": 83,
      "allocationType": "BACKUP",
      "skillLevel": 3
    }
  ]
}
```

Bulk creation accepts 1–100 records. Duplicate pairs and any failed validation roll back the complete transaction.

## Update allocation

`PATCH /api/allocations/:id`

```json
{
  "allocationType": "BACKUP",
  "skillLevel": 5
}
```

Only allocation type, skill level and active status may be changed. Reactivation validates all active parents. Published roster assignments protect incompatible changes.

## Deactivate allocation

`DELETE /api/allocations/:id`

Soft deletion is used. Deactivation is blocked if current or future published roster assignments depend on the allocation. Draft rosters require revalidation before publishing.

## Brand-process employees

`GET /api/brand-processes/:id/employees`

Optional filters:

- `allocationType=PRIMARY|BACKUP`
- `employeeIsActive=true|false`
- `allocationIsActive=true|false`

Ordering: PRIMARY before BACKUP, higher skill first, employee ID as tie-breaker.

## Eligible employees

`GET /api/brand-processes/:id/eligible-employees`

Optional filters:

- `allocationType=PRIMARY|BACKUP`
- `minSkillLevel=1-5`

Returns primary candidates, backup candidates, required staff, workload and potential staffing shortage.

This endpoint only checks structural eligibility. It does not check leave, weekly offs, daily capacity, shift overlap, roster assignments, date-specific coverage or operating calendars.

## Concurrency and Authentication

Bulk operations lock distinct employee and brand-process rows in sorted ID order. Allocation updates/deactivation use row locks and published-assignment dependency checks. Future scheduling operations must follow the same protocol.

No authentication or authorization is implemented. Do not publicly expose allocation mutation endpoints.
