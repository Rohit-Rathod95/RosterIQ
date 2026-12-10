import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type {
    PodBrand,
    PodEmployee,
    PodListFilters,
    PodSummary,
    CreatePodInput,
    UpdatePodInput
} from "../types/pod.types.js";

interface PodRow extends QueryResultRow {
    id: number;
    name: string;
    description: string | null;
    is_active: boolean;
    created_at: string;
    active_employee_count: string | number;
    active_brand_count: string | number;
    lead_id: number | null;
    lead_employee_code: string | null;
    lead_full_name: string | null;
    lead_email: string | null;
    lead_role: "POD_LEAD" | null;
}

interface EmployeeRow extends QueryResultRow {
    id: number;
    employee_code: string;
    full_name: string;
    email: string;
    role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    daily_capacity_minutes: number;
    weekly_rest_days: number;
    max_consecutive_work_days: number;
    is_active: boolean;
}

interface BrandRow extends QueryResultRow {
    id: number;
    name: string;
    description: string | null;
    operating_calendar: "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";
    priority: number;
    is_active: boolean;
    active_process_count: string | number;
}

interface DependencyRow extends QueryResultRow {
    employee_count: string | number;
    brand_count: string | number;
}

function mapPod(row: PodRow): PodSummary {
    return {
        id: row.id,
        name: row.name,
        description: row.description,
        isActive: row.is_active,
        createdAt: row.created_at,
        activeEmployeeCount: Number(row.active_employee_count),
        activeBrandCount: Number(row.active_brand_count),
        podLead: row.lead_id
            ? {
                id: row.lead_id,
                employeeCode: row.lead_employee_code ?? "",
                fullName: row.lead_full_name ?? "",
                email: row.lead_email ?? "",
                role: "POD_LEAD"
            }
            : null
    };
}

export async function findAllPods(
    filters: PodListFilters
): Promise<PodSummary[]> {
    const offset = (filters.page - 1) * filters.limit;
    const conditions = ["p.is_active = $1"];
    const params: unknown[] = [filters.isActive];

    if (filters.search) {
        params.push(`%${filters.search}%`);
        conditions.push(`p.name ILIKE $${params.length} ESCAPE '\\'`);
    }

    params.push(filters.limit, offset);

    const result = await query<PodRow>(`
        SELECT
            p.id,
            p.name,
            p.description,
            p.is_active,
            p.created_at::text AS created_at,
            COALESCE(employee_counts.active_employee_count, 0) AS active_employee_count,
            COALESCE(brand_counts.active_brand_count, 0) AS active_brand_count,
            pod_leads.id AS lead_id,
            pod_leads.employee_code AS lead_employee_code,
            pod_leads.full_name AS lead_full_name,
            pod_leads.email AS lead_email,
            CASE WHEN pod_leads.id IS NULL THEN NULL ELSE 'POD_LEAD'::varchar END AS lead_role
        FROM rosteriq.pods p
        LEFT JOIN LATERAL (
            SELECT e.id, e.employee_code, e.full_name, e.email
            FROM rosteriq.employees e
            WHERE e.pod_id = p.id
              AND e.is_active = TRUE
              AND e.role = 'POD_LEAD'
            ORDER BY e.id ASC
            LIMIT 1
        ) pod_leads ON TRUE
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_employee_count
            FROM rosteriq.employees e
            WHERE e.pod_id = p.id
              AND e.is_active = TRUE
        ) employee_counts ON TRUE
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_brand_count
            FROM rosteriq.brands b
            WHERE b.pod_id = p.id
              AND b.is_active = TRUE
        ) brand_counts ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY p.name ASC, p.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);

    return result.rows.map(mapPod);
}

export async function countPods(filters: PodListFilters): Promise<number> {
    const conditions = ["is_active = $1"];
    const params: unknown[] = [filters.isActive];

    if (filters.search) {
        params.push(`%${filters.search}%`);
        conditions.push(`name ILIKE $${params.length} ESCAPE '\\'`);
    }

    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.pods
        WHERE ${conditions.join(" AND ")}
    `, params);

    return Number(result.rows[0]?.total ?? 0);
}

export async function findPodById(
    id: number,
    client?: PoolClient
): Promise<PodSummary | null> {
    const sql = `
        SELECT
            p.id,
            p.name,
            p.description,
            p.is_active,
            p.created_at::text AS created_at,
            COALESCE(employee_counts.active_employee_count, 0) AS active_employee_count,
            COALESCE(brand_counts.active_brand_count, 0) AS active_brand_count,
            pod_leads.id AS lead_id,
            pod_leads.employee_code AS lead_employee_code,
            pod_leads.full_name AS lead_full_name,
            pod_leads.email AS lead_email,
            CASE WHEN pod_leads.id IS NULL THEN NULL ELSE 'POD_LEAD'::varchar END AS lead_role
        FROM rosteriq.pods p
        LEFT JOIN LATERAL (
            SELECT e.id, e.employee_code, e.full_name, e.email
            FROM rosteriq.employees e
            WHERE e.pod_id = p.id
              AND e.is_active = TRUE
              AND e.role = 'POD_LEAD'
            ORDER BY e.id ASC
            LIMIT 1
        ) pod_leads ON TRUE
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_employee_count
            FROM rosteriq.employees e
            WHERE e.pod_id = p.id
              AND e.is_active = TRUE
        ) employee_counts ON TRUE
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_brand_count
            FROM rosteriq.brands b
            WHERE b.pod_id = p.id
              AND b.is_active = TRUE
        ) brand_counts ON TRUE
        WHERE p.id = $1
    `;
    const result = client
        ? await client.query<PodRow>(sql, [id])
        : await query<PodRow>(sql, [id]);

    return result.rows[0] ? mapPod(result.rows[0]) : null;
}

export async function createPod(input: CreatePodInput): Promise<PodSummary> {
    const result = await query<PodRow>(`
        INSERT INTO rosteriq.pods (name, description, is_active)
        VALUES ($1, $2, TRUE)
        RETURNING
            id,
            name,
            description,
            is_active,
            created_at::text AS created_at,
            0::bigint AS active_employee_count,
            0::bigint AS active_brand_count,
            NULL::integer AS lead_id,
            NULL::varchar AS lead_employee_code,
            NULL::varchar AS lead_full_name,
            NULL::varchar AS lead_email,
            NULL::varchar AS lead_role
    `, [input.name, input.description ?? null]);

    return mapPod(result.rows[0]);
}

export async function updatePod(
    id: number,
    input: UpdatePodInput
): Promise<PodSummary | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];

    if (input.name !== undefined) {
        params.push(input.name);
        setClauses.push(`name = $${params.length}`);
    }
    if (input.description !== undefined) {
        params.push(input.description);
        setClauses.push(`description = $${params.length}`);
    }

    if (setClauses.length === 0) {
        return findPodById(id);
    }

    params.push(id);
    const updated = await query<{ id: number }>(`
        UPDATE rosteriq.pods
        SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
        RETURNING id
    `, params);

    if (!updated.rows[0]) {
        return null;
    }

    return findPodById(updated.rows[0].id);
}

export async function deactivatePod(
    id: number,
    client: PoolClient
): Promise<PodSummary | null> {
    const locked = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active
        FROM rosteriq.pods
        WHERE id = $1
        FOR UPDATE
    `, [id]);

    if (!locked.rows[0]) {
        return null;
    }

    await client.query(`
        UPDATE rosteriq.pods
        SET is_active = FALSE
        WHERE id = $1
    `, [id]);

    return findPodById(id, client);
}

export async function countActivePodDependencies(
    id: number,
    client: PoolClient
): Promise<{ employeeCount: number; brandCount: number }> {
    const result = await client.query<DependencyRow>(`
        SELECT
            (SELECT COUNT(*) FROM rosteriq.employees WHERE pod_id = $1 AND is_active = TRUE) AS employee_count,
            (SELECT COUNT(*) FROM rosteriq.brands WHERE pod_id = $1 AND is_active = TRUE) AS brand_count
    `, [id]);

    const row = result.rows[0];
    return {
        employeeCount: Number(row?.employee_count ?? 0),
        brandCount: Number(row?.brand_count ?? 0)
    };
}

export async function findPodEmployees(
    podId: number,
    isActive?: boolean
): Promise<PodEmployee[]> {
    const conditions = ["pod_id = $1"];
    const params: unknown[] = [podId];

    if (isActive !== undefined) {
        params.push(isActive);
        conditions.push(`is_active = $${params.length}`);
    }

    const result = await query<EmployeeRow>(`
        SELECT
            id,
            employee_code,
            full_name,
            email,
            role,
            daily_capacity_minutes,
            weekly_rest_days,
            max_consecutive_work_days,
            is_active
        FROM rosteriq.employees
        WHERE ${conditions.join(" AND ")}
        ORDER BY full_name ASC, id ASC
    `, params);

    return result.rows.map(row => ({
        id: row.id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        email: row.email,
        role: row.role,
        dailyCapacityMinutes: row.daily_capacity_minutes,
        weeklyRestDays: row.weekly_rest_days,
        maxConsecutiveWorkingDays: row.max_consecutive_work_days,
        isActive: row.is_active
    }));
}

export async function findPodBrands(
    podId: number,
    isActive?: boolean
): Promise<PodBrand[]> {
    const conditions = ["b.pod_id = $1"];
    const params: unknown[] = [podId];

    if (isActive !== undefined) {
        params.push(isActive);
        conditions.push(`b.is_active = $${params.length}`);
    }

    const result = await query<BrandRow>(`
        SELECT
            b.id,
            b.name,
            b.description,
            b.operating_calendar,
            b.priority,
            b.is_active,
            COALESCE(process_counts.active_process_count, 0) AS active_process_count
        FROM rosteriq.brands b
        LEFT JOIN LATERAL (
            SELECT COUNT(*) AS active_process_count
            FROM rosteriq.brand_processes bp
            WHERE bp.brand_id = b.id
              AND bp.is_active = TRUE
        ) process_counts ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY b.name ASC, b.id ASC
    `, params);

    return result.rows.map(row => ({
        id: row.id,
        name: row.name,
        description: row.description,
        operatingCalendar: row.operating_calendar,
        priority: row.priority,
        isActive: row.is_active,
        activeProcessCount: Number(row.active_process_count)
    }));
}
