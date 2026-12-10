import type { PoolClient, QueryResultRow } from "pg";
import { query } from "../utils/database.js";
import type { EmployeeWeeklyOff, CreateWeeklyOffInput, UpdateWeeklyOffInput } from "../types/weeklyOff.types.js";

interface Row extends QueryResultRow {
    id: number; employee_id: number; day_of_week: number; off_type: "FIXED" | "PREFERRED"; is_active: boolean;
}
const names = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"] as const;
function map(row: Row): EmployeeWeeklyOff {
    return { id: row.id, employeeId: row.employee_id, dayOfWeek: row.day_of_week, dayName: names[row.day_of_week], offType: row.off_type, isActive: row.is_active };
}
export async function findEmployeeWeeklyOffs(employeeId: number): Promise<EmployeeWeeklyOff[]> {
    const result = await query<Row>(`
        SELECT id, employee_id, day_of_week, off_type, is_active
        FROM rosteriq.employee_weekly_offs
        WHERE employee_id = $1
        ORDER BY day_of_week ASC, id ASC
    `, [employeeId]);
    return result.rows.map(map);
}
export async function findWeeklyOffById(id: number, client?: PoolClient): Promise<EmployeeWeeklyOff | null> {
    const sql = `SELECT id, employee_id, day_of_week, off_type, is_active
                 FROM rosteriq.employee_weekly_offs WHERE id = $1`;
    const result = client ? await client.query<Row>(sql, [id]) : await query<Row>(sql, [id]);
    return result.rows[0] ? map(result.rows[0]) : null;
}
export async function findDuplicateWeeklyOff(employeeId: number, dayOfWeek: number, excludeId: number | undefined, client: PoolClient) {
    const params: unknown[] = [employeeId, dayOfWeek];
    let sql = `SELECT id, is_active FROM rosteriq.employee_weekly_offs
               WHERE employee_id = $1 AND day_of_week = $2`;
    if (excludeId !== undefined) { params.push(excludeId); sql += ` AND id <> $${params.length}`; }
    sql += ` FOR UPDATE`;
    const result = await client.query<{ id: number; is_active: boolean }>(sql, params);
    return result.rows[0] ? { id: result.rows[0].id, isActive: result.rows[0].is_active } : null;
}
export async function createWeeklyOff(employeeId: number, input: CreateWeeklyOffInput, client: PoolClient): Promise<EmployeeWeeklyOff | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.employee_weekly_offs (employee_id, day_of_week, off_type, is_active)
        VALUES ($1, $2, $3, TRUE) RETURNING id
    `, [employeeId, input.dayOfWeek, input.offType]);
    return findWeeklyOffById(result.rows[0].id, client);
}
export async function lockWeeklyOff(id: number, client: PoolClient): Promise<EmployeeWeeklyOff | null> {
    await client.query(`SELECT id FROM rosteriq.employee_weekly_offs WHERE id = $1 FOR UPDATE`, [id]);
    return findWeeklyOffById(id, client);
}
export async function updateWeeklyOff(id: number, input: UpdateWeeklyOffInput, client: PoolClient): Promise<EmployeeWeeklyOff | null> {
    const clauses: string[] = []; const params: unknown[] = [];
    const columns = { dayOfWeek: "day_of_week", offType: "off_type", isActive: "is_active" } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) { params.push(value); clauses.push(`${columns[key as keyof UpdateWeeklyOffInput]} = $${params.length}`); }
    }
    params.push(id);
    await client.query(`UPDATE rosteriq.employee_weekly_offs SET ${clauses.join(", ")} WHERE id = $${params.length}`, params);
    return findWeeklyOffById(id, client);
}
