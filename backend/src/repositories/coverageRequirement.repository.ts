import type { PoolClient, QueryResultRow } from "pg";
import { query } from "../utils/database.js";
import type { CoverageRequirement, CreateCoverageRequirementInput, UpdateCoverageRequirementInput } from "../types/coverageRequirement.types.js";

interface Row extends QueryResultRow {
    id: number; brand_process_id: number; day_of_week: number | null; specific_date: string | null;
    min_staff: number; workload_minutes: number | null; created_at: string;
}
function map(row: Row): CoverageRequirement {
    return { id: row.id, brandProcessId: row.brand_process_id, dayOfWeek: row.day_of_week,
        specificDate: row.specific_date, minStaff: row.min_staff, workloadMinutes: row.workload_minutes,
        createdAt: row.created_at };
}
export async function findCoverageRequirements(brandProcessId: number): Promise<CoverageRequirement[]> {
    const result = await query<Row>(`
        SELECT id, brand_process_id, day_of_week, specific_date::text AS specific_date,
               min_staff, workload_minutes, created_at::text AS created_at
        FROM rosteriq.coverage_requirements
        WHERE brand_process_id = $1
        ORDER BY specific_date ASC NULLS LAST, day_of_week ASC, id ASC
    `, [brandProcessId]);
    return result.rows.map(map);
}
export async function findCoverageById(id: number, client?: PoolClient): Promise<CoverageRequirement | null> {
    const sql = `SELECT id, brand_process_id, day_of_week, specific_date::text AS specific_date,
                        min_staff, workload_minutes, created_at::text AS created_at
                 FROM rosteriq.coverage_requirements WHERE id = $1`;
    const result = client ? await client.query<Row>(sql, [id]) : await query<Row>(sql, [id]);
    return result.rows[0] ? map(result.rows[0]) : null;
}
export async function lockBrandProcess(id: number, client: PoolClient): Promise<{
    id: number; isActive: boolean; brandActive: boolean; processActive: boolean;
    windowStart: string | null; windowEnd: string | null;
} | null> {
    const result = await client.query<{
        id: number; is_active: boolean; brand_active: boolean; process_active: boolean;
        window_start: string | null; window_end: string | null;
    }>(`
        SELECT bp.id, bp.is_active, b.is_active AS brand_active, pr.is_active AS process_active,
               bp.window_start::text AS window_start, bp.window_end::text AS window_end
        FROM rosteriq.brand_processes bp
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE bp.id = $1
        FOR UPDATE OF bp
    `, [id]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active, brandActive: row.brand_active,
        processActive: row.process_active, windowStart: row.window_start, windowEnd: row.window_end } : null;
}
export async function findDuplicateCoverage(
    brandProcessId: number,
    dayOfWeek: number | undefined,
    specificDate: string | undefined,
    excludeId: number | undefined,
    client: PoolClient
): Promise<boolean> {
    const params: unknown[] = [brandProcessId];
    let sql = `SELECT EXISTS (
        SELECT 1 FROM rosteriq.coverage_requirements WHERE brand_process_id = $1`;
    if (dayOfWeek !== undefined) { params.push(dayOfWeek); sql += ` AND day_of_week = $${params.length}`; }
    if (specificDate !== undefined) { params.push(specificDate); sql += ` AND specific_date = $${params.length}::date`; }
    if (excludeId !== undefined) { params.push(excludeId); sql += ` AND id <> $${params.length}`; }
    sql += `) AS exists`;
    const result = await client.query<{ exists: boolean }>(sql, params);
    return result.rows[0]?.exists ?? false;
}
export async function createCoverage(
    brandProcessId: number,
    input: CreateCoverageRequirementInput,
    client: PoolClient
): Promise<CoverageRequirement | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.coverage_requirements
            (brand_process_id, day_of_week, specific_date, min_staff, workload_minutes)
        VALUES ($1, $2, $3::date, $4, $5)
        RETURNING id
    `, [brandProcessId, input.dayOfWeek ?? null, input.specificDate ?? null, input.minStaff, input.workloadMinutes ?? null]);
    return findCoverageById(result.rows[0].id, client);
}
export async function updateCoverage(id: number, input: UpdateCoverageRequirementInput, client: PoolClient): Promise<CoverageRequirement | null> {
    const clauses: string[] = []; const params: unknown[] = [];
    const columns = { dayOfWeek: "day_of_week", specificDate: "specific_date", minStaff: "min_staff", workloadMinutes: "workload_minutes" } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            clauses.push(`${columns[key as keyof UpdateCoverageRequirementInput]} = $${params.length}${key === "specificDate" ? "::date" : ""}`);
        }
    }
    params.push(id);
    await client.query(`UPDATE rosteriq.coverage_requirements SET ${clauses.join(", ")} WHERE id = $${params.length}`, params);
    return findCoverageById(id, client);
}
export async function deleteCoverage(id: number, client: PoolClient): Promise<void> {
    await client.query(`DELETE FROM rosteriq.coverage_requirements WHERE id = $1`, [id]);
}
