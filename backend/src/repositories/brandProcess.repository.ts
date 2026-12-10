import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type { BrandProcess, CreateBrandProcessInput, UpdateBrandProcessInput } from "../types/brandProcess.types.js";
import type { OperatingCalendar } from "../types/brand.types.js";
import { resolveEffectiveOperatingCalendar } from "../utils/operatingCalendar.js";

interface BrandProcessRow extends QueryResultRow {
    id: number;
    brand_id: number;
    brand_name: string;
    brand_operating_calendar: OperatingCalendar;
    process_id: number;
    process_code: string;
    process_name: string;
    min_staff: number;
    workload_minutes: number;
    operating_calendar: OperatingCalendar | null;
    window_start: string | null;
    window_end: string | null;
    is_active: boolean;
    primary_employee_count: string | number;
    backup_employee_count: string | number;
}

function mapBrandProcess(row: BrandProcessRow): BrandProcess {
    return {
        id: row.id,
        brandId: row.brand_id,
        brandName: row.brand_name,
        processId: row.process_id,
        processCode: row.process_code,
        processName: row.process_name,
        minStaff: row.min_staff,
        workloadMinutes: row.workload_minutes,
        operatingCalendar: row.operating_calendar,
        effectiveOperatingCalendar: resolveEffectiveOperatingCalendar(
            row.operating_calendar,
            row.brand_operating_calendar
        ),
        windowStart: row.window_start,
        windowEnd: row.window_end,
        isActive: row.is_active,
        primaryEmployeeCount: Number(row.primary_employee_count),
        backupEmployeeCount: Number(row.backup_employee_count)
    };
}

const brandProcessSelect = `
    SELECT bp.id, bp.brand_id, b.name AS brand_name,
           b.operating_calendar AS brand_operating_calendar,
           bp.process_id, pr.code AS process_code, pr.name AS process_name,
           bp.min_staff, bp.workload_minutes, bp.operating_calendar,
           bp.window_start::text AS window_start,
           bp.window_end::text AS window_end,
           bp.is_active,
           COALESCE(counts.primary_employee_count, 0) AS primary_employee_count,
           COALESCE(counts.backup_employee_count, 0) AS backup_employee_count
    FROM rosteriq.brand_processes bp
    JOIN rosteriq.brands b ON b.id = bp.brand_id
    JOIN rosteriq.processes pr ON pr.id = bp.process_id
    LEFT JOIN LATERAL (
        SELECT
            COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'PRIMARY' AND ea.is_active = TRUE) AS primary_employee_count,
            COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'BACKUP' AND ea.is_active = TRUE) AS backup_employee_count
        FROM rosteriq.employee_allocations ea
        WHERE ea.brand_process_id = bp.id
    ) counts ON TRUE
`;

export async function findBrandProcesses(
    brandId: number,
    isActive?: boolean
): Promise<BrandProcess[]> {
    const conditions = ["bp.brand_id = $1"];
    const params: unknown[] = [brandId];
    if (isActive !== undefined) {
        params.push(isActive);
        conditions.push(`bp.is_active = $${params.length}`);
    }
    const result = await query<BrandProcessRow>(`
        ${brandProcessSelect}
        WHERE ${conditions.join(" AND ")}
        ORDER BY pr.name ASC, pr.code ASC, bp.id ASC
    `, params);
    return result.rows.map(mapBrandProcess);
}

export async function findBrandProcessById(
    id: number,
    client?: PoolClient
): Promise<BrandProcess | null> {
    const sql = `${brandProcessSelect} WHERE bp.id = $1`;
    const result = client
        ? await client.query<BrandProcessRow>(sql, [id])
        : await query<BrandProcessRow>(sql, [id]);
    return result.rows[0] ? mapBrandProcess(result.rows[0]) : null;
}

export async function lockBrandAndProcess(
    brandId: number,
    processId: number,
    client: PoolClient
): Promise<{ brand: { id: number; isActive: boolean } | null; process: { id: number; isActive: boolean } | null }> {
    const brandResult = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active FROM rosteriq.brands
        WHERE id = $1
        FOR UPDATE
    `, [brandId]);
    const processResult = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active FROM rosteriq.processes
        WHERE id = $1
        FOR UPDATE
    `, [processId]);
    const brandRow = brandResult.rows[0];
    const processRow = processResult.rows[0];
    return {
        brand: brandRow ? { id: brandRow.id, isActive: brandRow.is_active } : null,
        process: processRow ? { id: processRow.id, isActive: processRow.is_active } : null
    };
}

export async function findDuplicateBrandProcess(
    brandId: number,
    processId: number,
    client: PoolClient
): Promise<boolean> {
    const result = await client.query<{ exists: boolean }>(`
        SELECT EXISTS (
            SELECT 1 FROM rosteriq.brand_processes
            WHERE brand_id = $1 AND process_id = $2
        ) AS exists
    `, [brandId, processId]);
    return result.rows[0]?.exists ?? false;
}

export async function createBrandProcess(
    brandId: number,
    input: CreateBrandProcessInput,
    client: PoolClient
): Promise<BrandProcess | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.brand_processes (
            brand_id, process_id, min_staff, workload_minutes,
            operating_calendar, window_start, window_end, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6::time, $7::time, TRUE)
        RETURNING id
    `, [
        brandId,
        input.processId,
        input.minStaff,
        input.workloadMinutes,
        input.operatingCalendar,
        input.windowStart,
        input.windowEnd
    ]);
    return findBrandProcessById(result.rows[0].id, client);
}

export async function lockBrandProcess(
    id: number,
    client: PoolClient
): Promise<BrandProcess | null> {
    const result = await client.query<{ id: number }>(`
        SELECT id FROM rosteriq.brand_processes
        WHERE id = $1
        FOR UPDATE
    `, [id]);
    return result.rows[0]
        ? findBrandProcessById(result.rows[0].id, client)
        : null;
}

export async function updateBrandProcess(
    id: number,
    input: UpdateBrandProcessInput,
    client: PoolClient
): Promise<BrandProcess | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    const columns = {
        minStaff: "min_staff",
        workloadMinutes: "workload_minutes",
        operatingCalendar: "operating_calendar",
        windowStart: "window_start",
        windowEnd: "window_end"
    } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            setClauses.push(`${columns[key as keyof UpdateBrandProcessInput]} = $${params.length}${key === "windowStart" || key === "windowEnd" ? "::time" : ""}`);
        }
    }
    if (!setClauses.length) return findBrandProcessById(id, client);
    params.push(id);
    await client.query(`
        UPDATE rosteriq.brand_processes
        SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
    `, params);
    return findBrandProcessById(id, client);
}

export async function deactivateBrandProcess(
    id: number,
    client: PoolClient
): Promise<BrandProcess | null> {
    await client.query(`
        UPDATE rosteriq.brand_processes
        SET is_active = FALSE
        WHERE id = $1
    `, [id]);
    return findBrandProcessById(id, client);
}

export async function countBrandProcessDependencies(
    id: number,
    client: PoolClient
): Promise<{ allocationCount: number; publishedAssignmentCount: number }> {
    const result = await client.query<{
        allocation_count: string | number;
        published_assignment_count: string | number;
    }>(`
        SELECT
            (SELECT COUNT(*) FROM rosteriq.employee_allocations
             WHERE brand_process_id = $1 AND is_active = TRUE) AS allocation_count,
            (SELECT COUNT(DISTINCT ra.id)
             FROM rosteriq.roster_assignments ra
             JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
             JOIN rosteriq.rosters r ON r.id = rd.roster_id
             WHERE ra.brand_process_id = $1
               AND r.status = 'PUBLISHED'
               AND rd.roster_date >= CURRENT_DATE) AS published_assignment_count
    `, [id]);
    const row = result.rows[0];
    return {
        allocationCount: Number(row?.allocation_count ?? 0),
        publishedAssignmentCount: Number(row?.published_assignment_count ?? 0)
    };
}
