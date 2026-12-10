# Holidays API

Base path: `/api/holidays`

- `GET /api/holidays`
- `GET /api/holidays/:id`
- `POST /api/holidays`
- `PATCH /api/holidays/:id`
- `DELETE /api/holidays/:id`

Listing supports `year`, `month`, `fromDate`, `toDate`, `search`, `page`, and `limit`.

Create example:

```json
{
  "holidayDate": "2027-01-26",
  "name": "Republic Day",
  "description": "National public holiday"
}
```

Holiday dates are unique. Changing or deleting a holiday used by published rosters is rejected with HTTP 409.
