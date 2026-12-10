import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type {
    AllocatedEmployee,
    AllocationListFilters,
    CreateAllocationInput,
    EligibleEmployee,
    EmployeeAllocation,
    UpdateAllocationInput
} from "../types/allocation.types.js";

interface AllocationRow extends QueryResultRow {
    id: number;
    employee_id: number;
    employee_code: string;
    employee_name: string;
    employee_pod_id: number;
    employee_pod_name: string;
    brand_process_id: number;
    brand_id: number;
    brand_name: string;
    brand_pod_id: number;
    process_id: number;
    process_code: string;
    process_name: string;
    allocation_type: "PRIMARY" | "BACKUP";
    skill_level: number;
    is_active: boolean;
    created_at: string;
}

function mapAllocation(row: AllocationRow): EmployeeAllocation {
    return {
        id: row.id,
        employeeId: row.employee_id,
        employeeCode: row.employee_code,
        employeeName: row.employee_name,
        employeePodId: row.employee_pod_id,
        employeePodName: row.employee_pod_name,
        brandProcessId: row.brand_process_id,
        brandId: row.brand_id,
        brandName: row.brand_name,
        brandPodId: row.brand_pod_id,
        processId: row.process_id,
        processCode: row.process_code,
        processName: row.process_name,
        allocationType: row.allocation_type,
        skillLevel: row.skill_level,
        isActive: row.is_active,
        createdAt: row.created_at
    };
}

function buildAllocationConditions(filters: AllocationListFilters): { conditions: string[]; params: unknown[] } {
    const conditions = ["ea.is_active = $1"];
    const params: unknown[] = [filters.isActive];
    const add = (value: unknown, sql: string) => {
        params.push(value);
        conditions.push(sql.replace("$?", `$${params.length}`));
    };
    if (filters.employeeId !== undefined) add(filters.employeeId, "ea.employee_id = $?");
    if (filters.brandId !== undefined) add(filters.brandId, "b.id = $?");
    if (filters.brandProcessId !== undefined) add(filters.brandProcessId, "ea.brand_process_id = $?");
    if (filters.processId !== undefined) add(filters.processId, "pr.id = $?");
    if (filters.podId !== undefined) add(filters.podId, "e.pod_id = $?");
    if (filters.allocationType) add(filters.allocationType, "ea.allocation_type = $?");
    if (filters.skillLevel !== undefined) add(filters.skillLevel, "ea.skill_level = $?");
    if (filters.search) {
        params.push(`%${filters.search}%`);
        const index = params.length;
        conditions.push(`(e.full_name ILIKE $${index} OR e.employee_code ILIKE $${index} OR b.name ILIKE $${index})`);
    }
    return { conditions, params };
}

const allocationSelect = `
    SELECT ea.id, ea.employee_id, e.employee_code, e.full_name AS employee_name,
           e.pod_id AS employee_pod_id, ep.name AS employee_pod_name,
           ea.brand_process_id, b.id AS brand_id, b.name AS brand_name,
           b.pod_id AS brand_pod_id, pr.id AS process_id,
           pr.code AS process_code, pr.name AS process_name,
           ea.allocation_type, ea.skill_level, ea.is_active,
           ea.created_at::text AS created_at
    FROM rosteriq.employee_allocations ea
    JOIN rosteriq.employees e ON e.id = ea.employee_id
    JOIN rosteriq.pods ep ON ep.id = e.pod_id
    JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
    JOIN rosteriq.brands b ON b.id = bp.brand_id
    JOIN rosteriq.processes pr ON pr.id = bp.process_id
`;

export async function findAllAllocations(filters: AllocationListFilters): Promise<EmployeeAllocation[]> {
    const { conditions, params } = buildAllocationConditions(filters);
    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const result = await query<AllocationRow>(`
        ${allocationSelect}
        WHERE ${conditions.join(" AND ")}
        ORDER BY e.full_name ASC, b.name ASC, pr.code ASC, ea.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);
    return result.rows.map(mapAllocation);
}

export async function countAllocations(filters: AllocationListFilters): Promise<number> {
    const { conditions, params } = buildAllocationConditions(filters);
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.employee_allocations ea
        JOIN rosteriq.employees e ON e.id = ea.employee_id
        JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE ${conditions.join(" AND ")}
    `, params);
    return Number(result.rows[0]?.total ?? 0);
}

export async function findAllocationById(
    id: number,
    client?: PoolClient
): Promise<EmployeeAllocation | null> {
    const sql = `${allocationSelect} WHERE ea.id = $1`;
    const result = client
        ? await client.query<AllocationRow>(sql, [id])
        : await query<AllocationRow>(sql, [id]);
    return result.rows[0] ? mapAllocation(result.rows[0]) : null;
}

export async function findAllocationByEmployeeAndBrandProcess(
    employeeId: number,
    brandProcessId: number,
    client: PoolClient
): Promise<{ id: number; isActive: boolean } | null> {
    const result = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active
        FROM rosteriq.employee_allocations
        WHERE employee_id = $1 AND brand_process_id = $2
        FOR UPDATE
    `, [employeeId, brandProcessId]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active } : null;
}

export async function lockAllocation(
    id: number,
    client: PoolClient
): Promise<EmployeeAllocation | null> {
    const locked = await client.query<{ id: number }>(`
        SELECT id FROM rosteriq.employee_allocations
        WHERE id = $1
        FOR UPDATE
    `, [id]);
    if (!locked.rows[0]) return null;
    return findAllocationById(id, client);
}

export async function validateAllocationParents(
    employeeId: number,
    brandProcessId: number,
    client: PoolClient
): Promise<{
    employeeActive: boolean;
    employeePodActive: boolean;
    brandProcessActive: boolean;
    brandActive: boolean;
    brandPodActive: boolean;
    processActive: boolean;
}> {
    const result = await client.query<{
        employee_active: boolean;
        employee_pod_active: boolean;
        brand_process_active: boolean;
        brand_active: boolean;
        brand_pod_active: boolean;
        process_active: boolean;
    }>(`
        SELECT
            e.is_active AS employee_active,
            ep.is_active AS employee_pod_active,
            bp.is_active AS brand_process_active,
            b.is_active AS brand_active,
            bpod.is_active AS brand_pod_active,
            pr.is_active AS process_active
        FROM rosteriq.brand_processes bp
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.pods bpod ON bpod.id = b.pod_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        CROSS JOIN rosteriq.employees e
        JOIN rosteriq.pods ep ON ep.id = e.pod_id
        WHERE bp.id = $1 AND e.id = $2
    `, [brandProcessId, employeeId]);
    const row = result.rows[0];
    return row
        ? {
            employeeActive: row.employee_active,
            employeePodActive: row.employee_pod_active,
            brandProcessActive: row.brand_process_active,
            brandActive: row.brand_active,
            brandPodActive: row.brand_pod_active,
            processActive: row.process_active
        }
        : {
            employeeActive: false,
            employeePodActive: false,
            brandProcessActive: false,
            brandActive: false,
            brandPodActive: false,
            processActive: false
        };
}

export async function lockEmployeesAndBrandProcesses(
    employeeIds: number[],
    brandProcessIds: number[],
    client: PoolClient
): Promise<void> {
    if (employeeIds.length) {
        await client.query(`
            SELECT id FROM rosteriq.employees
            WHERE id = ANY($1::int[])
            ORDER BY id
            FOR UPDATE
        `, [employeeIds]);
    }
    if (brandProcessIds.length) {
        await client.query(`
            SELECT id FROM rosteriq.brand_processes
            WHERE id = ANY($1::int[])
            ORDER BY id
            FOR UPDATE
        `, [brandProcessIds]);
    }
}

export async function createAllocation(
    input: CreateAllocationInput,
    client: PoolClient
): Promise<EmployeeAllocation | null> {
    const inserted = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.employee_allocations
            (employee_id, brand_process_id, allocation_type, skill_level, is_active)
        VALUES ($1, $2, $3, $4, TRUE)
        RETURNING id
    `, [input.employeeId, input.brandProcessId, input.allocationType, input.skillLevel]);
    return findAllocationById(inserted.rows[0].id, client);
}

export async function createBulkAllocations(
    allocations: CreateAllocationInput[],
    client: PoolClient
): Promise<EmployeeAllocation[]> {
    const created: EmployeeAllocation[] = [];
    for (const allocation of allocations) {
        const result = await createAllocation(allocation, client);
        if (result) created.push(result);
    }
    return created;
}

export async function updateAllocation(
    id: number,
    input: UpdateAllocationInput,
    client: PoolClient
): Promise<EmployeeAllocation | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    const columns = {
        allocationType: "allocation_type",
        skillLevel: "skill_level",
        isActive: "is_active"
    } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            setClauses.push(`${columns[key as keyof UpdateAllocationInput]} = $${params.length}`);
        }
    }
    if (!setClauses.length) return findAllocationById(id, client);
    params.push(id);
    await client.query(`
        UPDATE rosteriq.employee_allocations
        SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
    `, params);
    return findAllocationById(id, client);
}

export async function findPublishedAssignmentDependencies(
    id: number,
    client: PoolClient
): Promise<number> {
    const result = await client.query<{ count: string | number }>(`
        SELECT COUNT(DISTINCT ra.id) AS count
        FROM rosteriq.roster_assignments ra
        JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
        JOIN rosteriq.rosters r ON r.id = rd.roster_id
        JOIN rosteriq.employee_allocations ea ON ea.brand_process_id = ra.brand_process_id
        WHERE ea.id = $1
          AND rd.employee_id = ea.employee_id
          AND r.status = 'PUBLISHED'
          AND rd.roster_date >= CURRENT_DATE
    `, [id]);
    return Number(result.rows[0]?.count ?? 0);
}

export async function findBrandProcessEmployees(
    brandProcessId: number,
    filters: {
        allocationType?: "PRIMARY" | "BACKUP";
        employeeIsActive?: boolean;
        allocationIsActive?: boolean;
    }
): Promise<AllocatedEmployee[]> {
    const conditions = ["ea.brand_process_id = $1"];
    const params: unknown[] = [brandProcessId];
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
    const result = await query<{
        allocation_id: number;
        employee_id: number;
        employee_code: string;
        full_name: string;
        pod_id: number;
        pod_name: string;
        role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
        daily_capacity_minutes: number;
        weekly_rest_days: number;
        max_consecutive_work_days: number;
        allocation_type: "PRIMARY" | "BACKUP";
        skill_level: number;
        employee_is_active: boolean;
        allocation_is_active: boolean;
    }>(`
        SELECT ea.id AS allocation_id, e.id AS employee_id,
               e.employee_code, e.full_name, e.pod_id, p.name AS pod_name,
               e.role, e.daily_capacity_minutes, e.weekly_rest_days,
               e.max_consecutive_work_days, ea.allocation_type, ea.skill_level,
               e.is_active AS employee_is_active, ea.is_active AS allocation_is_active
        FROM rosteriq.employee_allocations ea
        JOIN rosteriq.employees e ON e.id = ea.employee_id
        JOIN rosteriq.pods p ON p.id = e.pod_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY CASE ea.allocation_type WHEN 'PRIMARY' THEN 0 ELSE 1 END,
                 ea.skill_level DESC, e.id ASC
    `, params);
    return result.rows.map(row => ({
        allocationId: row.allocation_id,
        employeeId: row.employee_id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        podId: row.pod_id,
        podName: row.pod_name,
        role: row.role,
        dailyCapacityMinutes: row.daily_capacity_minutes,
        weeklyRestDays: row.weekly_rest_days,
        maxConsecutiveWorkDays: row.max_consecutive_work_days,
        allocationType: row.allocation_type,
        skillLevel: row.skill_level,
        employeeIsActive: row.employee_is_active,
        allocationIsActive: row.allocation_is_active
    }));
}

export async function findEligibleEmployees(
    brandProcessId: number,
    allocationType?: "PRIMARY" | "BACKUP",
    minSkillLevel?: number
): Promise<{ candidates: EligibleEmployee[]; requiredStaff: number; workloadMinutes: number }> {
    const metadata = await query<{ required_staff: number; workload_minutes: number }>(`
        SELECT min_staff AS required_staff, workload_minutes
        FROM rosteriq.brand_processes
        WHERE id = $1
    `, [brandProcessId]);
    if (!metadata.rows[0]) {
        return { candidates: [], requiredStaff: 0, workloadMinutes: 0 };
    }
    const conditions = [
        "ea.brand_process_id = $1",
        "ea.is_active = TRUE",
        "e.is_active = TRUE",
        "ep.is_active = TRUE",
        "bp.is_active = TRUE",
        "b.is_active = TRUE",
        "bpod.is_active = TRUE",
        "pr.is_active = TRUE"
    ];
    const params: unknown[] = [brandProcessId];
    if (allocationType) {
        params.push(allocationType);
        conditions.push(`ea.allocation_type = $${params.length}`);
    }
    if (minSkillLevel !== undefined) {
        params.push(minSkillLevel);
        conditions.push(`ea.skill_level >= $${params.length}`);
    }
    const result = await query<{
        employee_id: number;
        employee_code: string;
        full_name: string;
        pod_id: number;
        allocation_type: "PRIMARY" | "BACKUP";
        skill_level: number;
        daily_capacity_minutes: number;
        required_staff: number;
        workload_minutes: number;
    }>(`
        SELECT e.id AS employee_id, e.employee_code, e.full_name, e.pod_id,
               ea.allocation_type, ea.skill_level, e.daily_capacity_minutes,
               bp.min_staff AS required_staff, bp.workload_minutes
        FROM rosteriq.brand_processes bp
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.pods bpod ON bpod.id = b.pod_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        JOIN rosteriq.employee_allocations ea ON ea.brand_process_id = bp.id
        JOIN rosteriq.employees e ON e.id = ea.employee_id
        JOIN rosteriq.pods ep ON ep.id = e.pod_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY CASE ea.allocation_type WHEN 'PRIMARY' THEN 0 ELSE 1 END,
                 ea.skill_level DESC, e.id ASC
    `, params);
    const candidates = result.rows.map(row => ({
        employeeId: row.employee_id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        podId: row.pod_id,
        allocationType: row.allocation_type,
        skillLevel: row.skill_level,
        dailyCapacityMinutes: row.daily_capacity_minutes
    }));
    return {
        candidates,
        requiredStaff: metadata.rows[0].required_staff,
        workloadMinutes: metadata.rows[0].workload_minutes
    };
}

export async function findBrandProcessExists(
    brandProcessId: number
): Promise<boolean> {
    const result = await query<{ exists: boolean }>(`
        SELECT EXISTS (
            SELECT 1
            FROM rosteriq.brand_processes
            WHERE id = $1
        ) AS exists
    `, [brandProcessId]);
    return result.rows[0]?.exists ?? false;
}
