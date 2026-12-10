import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type {
    BrandDetails,
    BrandEmployee,
    BrandEmployeeFilters,
    BrandListFilters,
    BrandSummary,
    CreateBrandInput,
    UpdateBrandInput
} from "../types/brand.types.js";

interface BrandRow extends QueryResultRow {
    id: number;
    name: string;
    description: string | null;
    pod_id: number;
    pod_name: string;
    operating_calendar: "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";
    priority: number;
    is_active: boolean;
    created_at: string;
    active_process_count: string | number;
    primary_employee_count: string | number;
    backup_employee_count: string | number;
}

function mapBrand(row: BrandRow): BrandSummary {
    return {
        id: row.id,
        name: row.name,
        description: row.description,
        podId: row.pod_id,
        podName: row.pod_name,
        operatingCalendar: row.operating_calendar,
        priority: row.priority,
        isActive: row.is_active,
        createdAt: row.created_at,
        activeProcessCount: Number(row.active_process_count),
        primaryEmployeeCount: Number(row.primary_employee_count),
        backupEmployeeCount: Number(row.backup_employee_count)
    };
}

function brandConditions(filters: BrandListFilters): { conditions: string[]; params: unknown[] } {
    const conditions = ["b.is_active = $1"];
    const params: unknown[] = [filters.isActive];
    if (filters.search) {
        params.push(`%${filters.search}%`);
        conditions.push(`b.name ILIKE $${params.length}`);
    }
    if (filters.podId !== undefined) {
        params.push(filters.podId);
        conditions.push(`b.pod_id = $${params.length}`);
    }
    if (filters.operatingCalendar) {
        params.push(filters.operatingCalendar);
        conditions.push(`b.operating_calendar = $${params.length}`);
    }
    if (filters.priority !== undefined) {
        params.push(filters.priority);
        conditions.push(`b.priority = $${params.length}`);
    }
    return { conditions, params };
}

export async function findAllBrands(filters: BrandListFilters): Promise<BrandSummary[]> {
    const { conditions, params } = brandConditions(filters);
    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const result = await query<BrandRow>(`
        SELECT b.id, b.name, b.description, b.pod_id, p.name AS pod_name,
               b.operating_calendar, b.priority, b.is_active, b.created_at::text AS created_at,
               COALESCE(bp_counts.active_process_count, 0) AS active_process_count,
               COALESCE(employee_counts.primary_employee_count, 0) AS primary_employee_count,
               COALESCE(employee_counts.backup_employee_count, 0) AS backup_employee_count
        FROM rosteriq.brands b
        JOIN rosteriq.pods p ON p.id = b.pod_id
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_process_count
            FROM rosteriq.brand_processes bp
            WHERE bp.brand_id = b.id AND bp.is_active = TRUE
        ) bp_counts ON TRUE
        LEFT JOIN LATERAL (
            SELECT
                COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'PRIMARY' AND ea.is_active = TRUE) AS primary_employee_count,
                COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'BACKUP' AND ea.is_active = TRUE) AS backup_employee_count
            FROM rosteriq.employee_allocations ea
            JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
            WHERE bp.brand_id = b.id
        ) employee_counts ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY b.name ASC, b.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);
    return result.rows.map(mapBrand);
}

export async function countBrands(filters: BrandListFilters): Promise<number> {
    const { conditions, params } = brandConditions(filters);
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.brands b
        WHERE ${conditions.join(" AND ")}
    `, params);
    return Number(result.rows[0]?.total ?? 0);
}

export async function findBrandById(id: number, client?: PoolClient): Promise<BrandDetails | null> {
    const sql = `
        SELECT b.id, b.name, b.description, b.pod_id, p.name AS pod_name,
               b.operating_calendar, b.priority, b.is_active, b.created_at::text AS created_at,
               COALESCE(bp_counts.active_process_count, 0) AS active_process_count,
               COALESCE(employee_counts.primary_employee_count, 0) AS primary_employee_count,
               COALESCE(employee_counts.backup_employee_count, 0) AS backup_employee_count
        FROM rosteriq.brands b
        JOIN rosteriq.pods p ON p.id = b.pod_id
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_process_count
            FROM rosteriq.brand_processes bp
            WHERE bp.brand_id = b.id AND bp.is_active = TRUE
        ) bp_counts ON TRUE
        LEFT JOIN LATERAL (
            SELECT
                COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'PRIMARY' AND ea.is_active = TRUE) AS primary_employee_count,
                COUNT(DISTINCT ea.employee_id) FILTER (WHERE ea.allocation_type = 'BACKUP' AND ea.is_active = TRUE) AS backup_employee_count
            FROM rosteriq.employee_allocations ea
            JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
            WHERE bp.brand_id = b.id
        ) employee_counts ON TRUE
        WHERE b.id = $1
    `;
    const result = client
        ? await client.query<BrandRow>(sql, [id])
        : await query<BrandRow>(sql, [id]);
    if (!result.rows[0]) return null;
    const brand = mapBrand(result.rows[0]);
    return { ...brand, pod: { id: brand.podId, name: brand.podName } };
}

export async function findActivePodForUpdate(podId: number, client: PoolClient): Promise<{ id: number } | null> {
    const result = await client.query<{ id: number }>(`
        SELECT id FROM rosteriq.pods
        WHERE id = $1 AND is_active = TRUE
        FOR UPDATE
    `, [podId]);
    return result.rows[0] ?? null;
}

export async function lockBrand(id: number, client: PoolClient): Promise<{ id: number; isActive: boolean } | null> {
    const result = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active FROM rosteriq.brands
        WHERE id = $1
        FOR UPDATE
    `, [id]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active } : null;
}

export async function createBrand(input: CreateBrandInput, client: PoolClient): Promise<BrandDetails | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.brands (pod_id, name, description, operating_calendar, priority, is_active)
        VALUES ($1, $2, $3, $4, $5, TRUE)
        RETURNING id
    `, [input.podId, input.name, input.description ?? null, input.operatingCalendar, input.priority]);
    return findBrandById(result.rows[0].id, client);
}

export async function updateBrand(id: number, input: UpdateBrandInput, client: PoolClient): Promise<BrandDetails | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    const columns = {
        name: "name", description: "description", podId: "pod_id",
        operatingCalendar: "operating_calendar", priority: "priority"
    } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            setClauses.push(`${columns[key as keyof UpdateBrandInput]} = $${params.length}`);
        }
    }
    if (!setClauses.length) return findBrandById(id, client);
    params.push(id);
    const result = await client.query<{ id: number }>(`
        UPDATE rosteriq.brands SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
        RETURNING id
    `, params);
    return result.rows[0] ? findBrandById(result.rows[0].id, client) : null;
}

export async function deactivateBrand(id: number, client: PoolClient): Promise<BrandDetails | null> {
    await client.query(`UPDATE rosteriq.brands SET is_active = FALSE WHERE id = $1`, [id]);
    return findBrandById(id, client);
}

export async function countBrandDependencies(id: number, client: PoolClient): Promise<{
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
            (SELECT COUNT(*) FROM rosteriq.brand_processes bp
             JOIN rosteriq.brands b ON b.id = bp.brand_id
             WHERE bp.brand_id = $1 AND bp.is_active = TRUE) AS brand_process_count,
            (SELECT COUNT(DISTINCT ea.id)
             FROM rosteriq.employee_allocations ea
             JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
             WHERE bp.brand_id = $1 AND ea.is_active = TRUE) AS allocation_count,
            (SELECT COUNT(DISTINCT ra.id)
             FROM rosteriq.roster_assignments ra
             JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
             JOIN rosteriq.rosters r ON r.id = rd.roster_id
             JOIN rosteriq.brand_processes bp ON bp.id = ra.brand_process_id
             WHERE bp.brand_id = $1 AND r.status = 'PUBLISHED'
               AND rd.roster_date >= CURRENT_DATE) AS published_assignment_count
    `, [id]);
    const row = result.rows[0];
    return {
        brandProcessCount: Number(row?.brand_process_count ?? 0),
        allocationCount: Number(row?.allocation_count ?? 0),
        publishedAssignmentCount: Number(row?.published_assignment_count ?? 0)
    };
}

interface BrandEmployeeRow extends QueryResultRow {
    employee_id: number;
    employee_code: string;
    full_name: string;
    employee_pod_id: number;
    employee_pod_name: string;
    employee_role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    employee_is_active: boolean;
    allocation_id: number;
    brand_process_id: number;
    process_code: string;
    process_name: string;
    allocation_type: "PRIMARY" | "BACKUP";
    skill_level: number;
    allocation_is_active: boolean;
}

export async function findBrandEmployees(
    brandId: number,
    filters: BrandEmployeeFilters
): Promise<BrandEmployee[]> {
    const conditions = ["bp.brand_id = $1"];
    const params: unknown[] = [brandId];
    if (filters.allocationType) {
        params.push(filters.allocationType);
        conditions.push(`ea.allocation_type = $${params.length}`);
    }
    if (filters.employeeIsActive !== undefined) {
        params.push(filters.employeeIsActive);
        conditions.push(`e.is_active = $${params.length}`);
    }
    if (filters.allocationIsActive !== undefined) {
        params.push(filters.allocationIsActive);
        conditions.push(`ea.is_active = $${params.length}`);
    }
    const result = await query<BrandEmployeeRow>(`
        SELECT e.id AS employee_id, e.employee_code, e.full_name,
               e.pod_id AS employee_pod_id, ep.name AS employee_pod_name,
               e.role AS employee_role, e.is_active AS employee_is_active,
               ea.id AS allocation_id, ea.brand_process_id,
               pr.code AS process_code, pr.name AS process_name,
               ea.allocation_type, ea.skill_level, ea.is_active AS allocation_is_active
        FROM rosteriq.employee_allocations ea
        JOIN rosteriq.employees e ON e.id = ea.employee_id
        JOIN rosteriq.pods ep ON ep.id = e.pod_id
        JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY e.full_name ASC, e.id ASC, pr.code ASC, ea.id ASC
    `, params);

    const employees = new Map<number, BrandEmployee>();
    for (const row of result.rows) {
        let employee = employees.get(row.employee_id);
        if (!employee) {
            employee = {
                employeeId: row.employee_id,
                employeeCode: row.employee_code,
                fullName: row.full_name,
                employeePodId: row.employee_pod_id,
                employeePodName: row.employee_pod_name,
                employeeRole: row.employee_role,
                isActive: row.employee_is_active,
                allocations: []
            };
            employees.set(row.employee_id, employee);
        }
        employee.allocations.push({
            allocationId: row.allocation_id,
            brandProcessId: row.brand_process_id,
            processCode: row.process_code,
            processName: row.process_name,
            allocationType: row.allocation_type,
            skillLevel: row.skill_level,
            isActive: row.allocation_is_active
        });
    }
    return [...employees.values()];
}
