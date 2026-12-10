import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type {
    CreateProcessInput,
    ProcessListFilters,
    ProcessSummary,
    UpdateProcessInput
} from "../types/process.types.js";

interface ProcessRow extends QueryResultRow {
    id: number;
    code: string;
    name: string;
    description: string | null;
    is_active: boolean;
    active_brand_count: string | number;
}

function mapProcess(row: ProcessRow): ProcessSummary {
    return {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        isActive: row.is_active,
        activeBrandCount: Number(row.active_brand_count)
    };
}

export async function findAllProcesses(filters: ProcessListFilters): Promise<ProcessSummary[]> {
    const conditions = ["pr.is_active = $1"];
    const params: unknown[] = [filters.isActive];
    if (filters.search) {
        params.push(`%${filters.search}%`);
        const index = params.length;
        conditions.push(`(pr.code ILIKE $${index} OR pr.name ILIKE $${index})`);
    }
    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const result = await query<ProcessRow>(`
        SELECT pr.id, pr.code, pr.name, pr.description, pr.is_active,
               COALESCE(counts.active_brand_count, 0) AS active_brand_count
        FROM rosteriq.processes pr
        LEFT JOIN LATERAL (
            SELECT COUNT(DISTINCT bp.brand_id) AS active_brand_count
            FROM rosteriq.brand_processes bp
            JOIN rosteriq.brands b ON b.id = bp.brand_id
            WHERE bp.process_id = pr.id
              AND bp.is_active = TRUE
              AND b.is_active = TRUE
        ) counts ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY pr.name ASC, pr.code ASC, pr.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);
    return result.rows.map(mapProcess);
}

export async function countProcesses(filters: ProcessListFilters): Promise<number> {
    const conditions = ["pr.is_active = $1"];
    const params: unknown[] = [filters.isActive];
    if (filters.search) {
        params.push(`%${filters.search}%`);
        const index = params.length;
        conditions.push(`(pr.code ILIKE $${index} OR pr.name ILIKE $${index})`);
    }
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.processes pr
        WHERE ${conditions.join(" AND ")}
    `, params);
    return Number(result.rows[0]?.total ?? 0);
}

export async function findProcessById(id: number, client?: PoolClient): Promise<ProcessSummary | null> {
    const sql = `
        SELECT pr.id, pr.code, pr.name, pr.description, pr.is_active,
               COALESCE(counts.active_brand_count, 0) AS active_brand_count
        FROM rosteriq.processes pr
        LEFT JOIN LATERAL (
            SELECT COUNT(DISTINCT bp.brand_id) AS active_brand_count
            FROM rosteriq.brand_processes bp
            JOIN rosteriq.brands b ON b.id = bp.brand_id
            WHERE bp.process_id = pr.id
              AND bp.is_active = TRUE
              AND b.is_active = TRUE
        ) counts ON TRUE
        WHERE pr.id = $1
    `;
    const result = client
        ? await client.query<ProcessRow>(sql, [id])
        : await query<ProcessRow>(sql, [id]);
    return result.rows[0] ? mapProcess(result.rows[0]) : null;
}

export async function lockProcess(id: number, client: PoolClient): Promise<{ id: number; isActive: boolean } | null> {
    const result = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active FROM rosteriq.processes
        WHERE id = $1
        FOR UPDATE
    `, [id]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active } : null;
}

export async function createProcess(input: CreateProcessInput, client: PoolClient): Promise<ProcessSummary | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.processes (code, name, description, is_active)
        VALUES ($1, $2, $3, TRUE)
        RETURNING id
    `, [input.code, input.name, input.description ?? null]);
    return findProcessById(result.rows[0].id, client);
}

export async function updateProcess(id: number, input: UpdateProcessInput, client: PoolClient): Promise<ProcessSummary | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    const columns = { code: "code", name: "name", description: "description" } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            setClauses.push(`${columns[key as keyof UpdateProcessInput]} = $${params.length}`);
        }
    }
    if (!setClauses.length) return findProcessById(id, client);
    params.push(id);
    const result = await client.query<{ id: number }>(`
        UPDATE rosteriq.processes SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
        RETURNING id
    `, params);
    return result.rows[0] ? findProcessById(result.rows[0].id, client) : null;
}

export async function deactivateProcess(id: number, client: PoolClient): Promise<ProcessSummary | null> {
    await client.query(`UPDATE rosteriq.processes SET is_active = FALSE WHERE id = $1`, [id]);
    return findProcessById(id, client);
}

export async function countProcessDependencies(id: number, client: PoolClient): Promise<{
    brandProcessCount: number;
    allocationCount: number;
    publishedAssignmentCount: number;
}> {
    const result = await client.query<{
        brand_process_count: string | number;
        allocation_count: string | number;
        published_assignment_count: string | number;
    }>(`
        SELECT
            (SELECT COUNT(*) FROM rosteriq.brand_processes
             WHERE process_id = $1 AND is_active = TRUE) AS brand_process_count,
            (SELECT COUNT(DISTINCT ea.id)
             FROM rosteriq.employee_allocations ea
             JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
             WHERE bp.process_id = $1 AND ea.is_active = TRUE) AS allocation_count,
            (SELECT COUNT(DISTINCT ra.id)
             FROM rosteriq.roster_assignments ra
             JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
             JOIN rosteriq.rosters r ON r.id = rd.roster_id
             JOIN rosteriq.brand_processes bp ON bp.id = ra.brand_process_id
             WHERE bp.process_id = $1 AND r.status = 'PUBLISHED'
               AND rd.roster_date >= CURRENT_DATE) AS published_assignment_count
    `, [id]);
    const row = result.rows[0];
    return {
        brandProcessCount: Number(row?.brand_process_count ?? 0),
        allocationCount: Number(row?.allocation_count ?? 0),
        publishedAssignmentCount: Number(row?.published_assignment_count ?? 0)
    };
}
