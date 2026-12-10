import type { PoolClient, QueryResultRow } from "pg";
import { query } from "../utils/database.js";
import type { CreateHolidayInput, HolidayListFilters, PublicHoliday, UpdateHolidayInput } from "../types/holiday.types.js";

interface HolidayRow extends QueryResultRow {
    id: number; holiday_date: string; name: string; description: string | null; created_at: string;
}
function map(row: HolidayRow): PublicHoliday {
    return { id: row.id, holidayDate: row.holiday_date, name: row.name, description: row.description, createdAt: row.created_at };
}
function filters(input: HolidayListFilters) {
    const conditions: string[][] = [];
    const params: unknown[] = [];
    const add = (value: unknown, sql: string) => { params.push(value); conditions.push([sql.replace("?", `$${params.length}`)]); };
    if (input.year) add(input.year, "EXTRACT(YEAR FROM holiday_date)::int = ?");
    if (input.month) add(input.month, "EXTRACT(MONTH FROM holiday_date)::int = ?");
    if (input.fromDate) add(input.fromDate, "holiday_date >= $?::date");
    if (input.toDate) add(input.toDate, "holiday_date <= $?::date");
    if (input.search) { params.push(`%${input.search}%`); conditions.push([`(name ILIKE $${params.length} OR COALESCE(description, '') ILIKE $${params.length})`]); }
    return { conditions: conditions.flat(), params };
}
export async function findAllHolidays(input: HolidayListFilters): Promise<PublicHoliday[]> {
    const built = filters(input); built.params.push(input.limit, (input.page - 1) * input.limit);
    const result = await query<HolidayRow>(`
        SELECT id, holiday_date::text AS holiday_date, name, description, created_at::text AS created_at
        FROM rosteriq.public_holidays
        ${built.conditions.length ? `WHERE ${built.conditions.join(" AND ")}` : ""}
        ORDER BY holiday_date ASC, id ASC
        LIMIT $${built.params.length - 1} OFFSET $${built.params.length}
    `, built.params);
    return result.rows.map(map);
}
export async function countHolidays(input: HolidayListFilters): Promise<number> {
    const built = filters(input);
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total FROM rosteriq.public_holidays
        ${built.conditions.length ? `WHERE ${built.conditions.join(" AND ")}` : ""}
    `, built.params);
    return Number(result.rows[0]?.total ?? 0);
}
export async function findHolidayById(id: number, client?: PoolClient): Promise<PublicHoliday | null> {
    const sql = `SELECT id, holiday_date::text AS holiday_date, name, description, created_at::text AS created_at
                 FROM rosteriq.public_holidays WHERE id = $1`;
    const result = client ? await client.query<HolidayRow>(sql, [id]) : await query<HolidayRow>(sql, [id]);
    return result.rows[0] ? map(result.rows[0]) : null;
}
export async function findHolidayByDate(date: string, client: PoolClient): Promise<{ id: number } | null> {
    const result = await client.query<{ id: number }>(`SELECT id FROM rosteriq.public_holidays WHERE holiday_date = $1::date FOR UPDATE`, [date]);
    return result.rows[0] ?? null;
}
export async function createHoliday(input: CreateHolidayInput, client: PoolClient): Promise<PublicHoliday | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.public_holidays (holiday_date, name, description)
        VALUES ($1::date, $2, $3) RETURNING id
    `, [input.holidayDate, input.name, input.description ?? null]);
    return findHolidayById(result.rows[0].id, client);
}
export async function updateHoliday(id: number, input: UpdateHolidayInput, client: PoolClient): Promise<PublicHoliday | null> {
    const clauses: string[] = []; const params: unknown[] = [];
    const columns = { holidayDate: "holiday_date", name: "name", description: "description" } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) { params.push(value); clauses.push(`${columns[key as keyof UpdateHolidayInput]} = $${params.length}${key === "holidayDate" ? "::date" : ""}`); }
    }
    params.push(id);
    await client.query(`UPDATE rosteriq.public_holidays SET ${clauses.join(", ")} WHERE id = $${params.length}`, params);
    return findHolidayById(id, client);
}
export async function deleteHoliday(id: number, client: PoolClient): Promise<void> {
    await client.query(`DELETE FROM rosteriq.public_holidays WHERE id = $1`, [id]);
}
export async function countPublishedRosterDependency(date: string, client: PoolClient): Promise<number> {
    const result = await client.query<{ count: string | number }>(`
        SELECT COUNT(DISTINCT r.id) AS count
        FROM rosteriq.rosters r
        JOIN rosteriq.roster_days rd ON rd.roster_id = r.id
        WHERE r.status = 'PUBLISHED' AND rd.roster_date = $1::date
    `, [date]);
    return Number(result.rows[0]?.count ?? 0);
}
