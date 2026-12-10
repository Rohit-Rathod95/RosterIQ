import type { PoolClient, QueryResultRow } from "pg";

import { query } from "../utils/database.js";
import type {
    CreateEmployeeInput,
    EmployeeAllocation,
    EmployeeAllocationFilters,
    EmployeeDetails,
    EmployeeLeave,
    EmployeeLeaveFilters,
    EmployeeListFilters,
    EmployeeSummary,
    EmployeeWeeklyOff,
    UpdateEmployeeInput
} from "../types/employee.types.js";

interface EmployeeRow extends QueryResultRow {
    id: number;
    employee_code: string;
    full_name: string;
    email: string;
    role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    pod_id: number;
    pod_name: string;
    daily_capacity_minutes: number;
    weekly_rest_days: number;
    max_consecutive_work_days: number;
    is_active: boolean;
    created_at: string;
    primary_allocation_count: string | number;
    backup_allocation_count: string | number;
}

interface AllocationRow extends QueryResultRow {
    allocation_id: number;
    employee_id: number;
    brand_process_id: number;
    brand_id: number;
    brand_name: string;
    brand_pod_id: number;
    process_id: number;
    process_code: string;
    process_name: string;
    allocation_type: "PRIMARY" | "BACKUP";
    skill_level: number;
    workload_minutes: number;
    is_active: boolean;
}

interface WeeklyOffRow extends QueryResultRow {
    id: number;
    employee_id: number;
    day_of_week: number;
    off_type: "FIXED" | "PREFERRED";
    is_active: boolean;
}

interface LeaveRow extends QueryResultRow {
    id: number;
    employee_id: number;
    start_date: string;
    end_date: string;
    leave_type: "CASUAL_LEAVE" | "SICK_LEAVE" | "EARNED_LEAVE" | "COMP_OFF" | "OTHER";
    status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
    reason: string | null;
    approved_by: number | null;
    approved_at: string | null;
    created_at: string;
}

function mapEmployee(row: EmployeeRow): EmployeeSummary {
    return {
        id: row.id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        email: row.email,
        role: row.role,
        podId: row.pod_id,
        podName: row.pod_name,
        dailyCapacityMinutes: row.daily_capacity_minutes,
        weeklyRestDays: row.weekly_rest_days,
        maxConsecutiveWorkDays: row.max_consecutive_work_days,
        isActive: row.is_active,
        createdAt: row.created_at,
        primaryAllocationCount: Number(row.primary_allocation_count),
        backupAllocationCount: Number(row.backup_allocation_count)
    };
}

export async function findAllEmployees(filters: EmployeeListFilters): Promise<EmployeeSummary[]> {
    const conditions: string[] = ["e.is_active = $1"];
    const params: unknown[] = [filters.isActive];

    if (filters.search) {
        params.push(`%${filters.search}%`);
        const index = params.length;
        conditions.push(`(e.full_name ILIKE $${index} OR e.employee_code ILIKE $${index} OR e.email ILIKE $${index})`);
    }
    if (filters.podId !== undefined) {
        params.push(filters.podId);
        conditions.push(`e.pod_id = $${params.length}`);
    }
    if (filters.role !== undefined) {
        params.push(filters.role);
        conditions.push(`e.role = $${params.length}`);
    }

    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const result = await query<EmployeeRow>(`
        SELECT
            e.id,
            e.employee_code,
            e.full_name,
            e.email,
            e.role,
            e.pod_id,
            p.name AS pod_name,
            e.daily_capacity_minutes,
            e.weekly_rest_days,
            e.max_consecutive_work_days,
            e.is_active,
            e.created_at::text AS created_at,
            COALESCE(allocation_counts.primary_allocation_count, 0) AS primary_allocation_count,
            COALESCE(allocation_counts.backup_allocation_count, 0) AS backup_allocation_count
        FROM rosteriq.employees e
        JOIN rosteriq.pods p ON p.id = e.pod_id
        LEFT JOIN LATERAL (
            SELECT
                COUNT(*) FILTER (WHERE ea.allocation_type = 'PRIMARY' AND ea.is_active = TRUE) AS primary_allocation_count,
                COUNT(*) FILTER (WHERE ea.allocation_type = 'BACKUP' AND ea.is_active = TRUE) AS backup_allocation_count
            FROM rosteriq.employee_allocations ea
            WHERE ea.employee_id = e.id
        ) allocation_counts ON TRUE
        WHERE ${conditions.join(" AND ")}
        ORDER BY e.full_name ASC, e.employee_code ASC, e.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);
    return result.rows.map(mapEmployee);
}

export async function countEmployees(filters: EmployeeListFilters): Promise<number> {
    const conditions: string[] = ["e.is_active = $1"];
    const params: unknown[] = [filters.isActive];
    if (filters.search) {
        params.push(`%${filters.search}%`);
        const index = params.length;
        conditions.push(`(e.full_name ILIKE $${index} OR e.employee_code ILIKE $${index} OR e.email ILIKE $${index})`);
    }
    if (filters.podId !== undefined) {
        params.push(filters.podId);
        conditions.push(`e.pod_id = $${params.length}`);
    }
    if (filters.role !== undefined) {
        params.push(filters.role);
        conditions.push(`e.role = $${params.length}`);
    }
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.employees e
        WHERE ${conditions.join(" AND ")}
    `, params);
    return Number(result.rows[0]?.total ?? 0);
}

export async function findEmployeeById(
    id: number,
    client?: PoolClient
): Promise<EmployeeDetails | null> {
    const sql = `
        SELECT
            e.id,
            e.employee_code,
            e.full_name,
            e.email,
            e.role,
            e.pod_id,
            p.name AS pod_name,
            e.daily_capacity_minutes,
            e.weekly_rest_days,
            e.max_consecutive_work_days,
            e.is_active,
            e.created_at::text AS created_at,
            COALESCE(allocation_counts.primary_allocation_count, 0) AS primary_allocation_count,
            COALESCE(allocation_counts.backup_allocation_count, 0) AS backup_allocation_count
        FROM rosteriq.employees e
        JOIN rosteriq.pods p ON p.id = e.pod_id
        LEFT JOIN LATERAL (
            SELECT
                COUNT(*) FILTER (WHERE ea.allocation_type = 'PRIMARY' AND ea.is_active = TRUE) AS primary_allocation_count,
                COUNT(*) FILTER (WHERE ea.allocation_type = 'BACKUP' AND ea.is_active = TRUE) AS backup_allocation_count
            FROM rosteriq.employee_allocations ea
            WHERE ea.employee_id = e.id
        ) allocation_counts ON TRUE
        WHERE e.id = $1
    `;
    const result = client
        ? await client.query<EmployeeRow>(sql, [id])
        : await query<EmployeeRow>(sql, [id]);
    if (!result.rows[0]) return null;
    const employee = mapEmployee(result.rows[0]);
    return {
        ...employee,
        pod: { id: employee.podId, name: employee.podName }
    };
}

export async function findActivePodForUpdate(
    podId: number,
    client: PoolClient
): Promise<{ id: number; isActive: boolean } | null> {
    const result = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active
        FROM rosteriq.pods
        WHERE id = $1 AND is_active = TRUE
        FOR UPDATE
    `, [podId]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active } : null;
}

export async function findDuplicateEmployee(
    employeeCode: string,
    email: string,
    excludeId: number | undefined,
    client: PoolClient
): Promise<{ field: "employeeCode" | "email" } | null> {
    const conditions = [
        `(employee_code = $1 OR LOWER(email) = LOWER($2))`
    ];
    const params: unknown[] = [employeeCode, email];
    if (excludeId !== undefined) {
        params.push(excludeId);
        conditions.push(`id <> $${params.length}`);
    }
    const result = await client.query<{ employee_code: string; email: string }>(`
        SELECT employee_code, email
        FROM rosteriq.employees
        WHERE ${conditions.join(" AND ")}
        LIMIT 1
    `, params);
    const row = result.rows[0];
    if (!row) return null;
    if (row.employee_code === employeeCode) return { field: "employeeCode" };
    return { field: "email" };
}

export async function createEmployee(
    input: CreateEmployeeInput,
    client: PoolClient
): Promise<EmployeeDetails | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.employees (
            pod_id,
            employee_code,
            full_name,
            email,
            role,
            daily_capacity_minutes,
            weekly_rest_days,
            max_consecutive_work_days,
            is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
        RETURNING id
    `, [
        input.podId,
        input.employeeCode,
        input.fullName,
        input.email,
        input.role,
        input.dailyCapacityMinutes,
        input.weeklyRestDays,
        input.maxConsecutiveWorkDays
    ]);
    return findEmployeeById(result.rows[0].id, client);
}

export async function lockEmployee(
    id: number,
    client: PoolClient
): Promise<{ id: number; isActive: boolean } | null> {
    const result = await client.query<{ id: number; is_active: boolean }>(`
        SELECT id, is_active
        FROM rosteriq.employees
        WHERE id = $1
        FOR UPDATE
    `, [id]);
    const row = result.rows[0];
    return row ? { id: row.id, isActive: row.is_active } : null;
}

export async function updateEmployee(
    id: number,
    input: UpdateEmployeeInput,
    client: PoolClient
): Promise<EmployeeDetails | null> {
    const setClauses: string[] = [];
    const params: unknown[] = [];
    const columns: Record<keyof UpdateEmployeeInput, string> = {
        employeeCode: "employee_code",
        fullName: "full_name",
        email: "email",
        podId: "pod_id",
        role: "role",
        dailyCapacityMinutes: "daily_capacity_minutes",
        weeklyRestDays: "weekly_rest_days",
        maxConsecutiveWorkDays: "max_consecutive_work_days"
    };
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) {
            params.push(value);
            setClauses.push(`${columns[key as keyof UpdateEmployeeInput]} = $${params.length}`);
        }
    }
    if (setClauses.length === 0) return findEmployeeById(id, client);
    params.push(id);
    const result = await client.query<{ id: number }>(`
        UPDATE rosteriq.employees
        SET ${setClauses.join(", ")}
        WHERE id = $${params.length}
        RETURNING id
    `, params);
    if (!result.rows[0]) return null;
    return findEmployeeById(result.rows[0].id, client);
}

export async function deactivateEmployee(
    id: number,
    client: PoolClient
): Promise<EmployeeDetails | null> {
    await client.query(`
        UPDATE rosteriq.employees
        SET is_active = FALSE
        WHERE id = $1
    `, [id]);
    return findEmployeeById(id, client);
}

export async function countActiveEmployeeDependencies(
    id: number,
    client: PoolClient
): Promise<{ allocationCount: number; publishedFutureAssignmentCount: number }> {
    const result = await client.query<{
        allocation_count: string | number;
        published_future_assignment_count: string | number;
    }>(`
        SELECT
            (SELECT COUNT(*)
             FROM rosteriq.employee_allocations
             WHERE employee_id = $1 AND is_active = TRUE) AS allocation_count,
            (SELECT COUNT(DISTINCT ra.id)
             FROM rosteriq.roster_assignments ra
             JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
             JOIN rosteriq.rosters r ON r.id = rd.roster_id
             WHERE rd.employee_id = $1
               AND r.status = 'PUBLISHED'
               AND rd.roster_date >= CURRENT_DATE) AS published_future_assignment_count
    `, [id]);
    const row = result.rows[0];
    return {
        allocationCount: Number(row?.allocation_count ?? 0),
        publishedFutureAssignmentCount: Number(row?.published_future_assignment_count ?? 0)
    };
}

export async function findEmployeeAllocations(
    employeeId: number,
    filters: EmployeeAllocationFilters
): Promise<EmployeeAllocation[]> {
    const conditions = ["ea.employee_id = $1"];
    const params: unknown[] = [employeeId];
    if (filters.allocationType) {
        params.push(filters.allocationType);
        conditions.push(`ea.allocation_type = $${params.length}`);
    }
    if (filters.isActive !== undefined) {
        params.push(filters.isActive);
        conditions.push(`ea.is_active = $${params.length}`);
    }
    const result = await query<AllocationRow>(`
        SELECT
            ea.id AS allocation_id,
            ea.employee_id,
            ea.brand_process_id,
            b.id AS brand_id,
            b.name AS brand_name,
            b.pod_id AS brand_pod_id,
            pr.id AS process_id,
            pr.code AS process_code,
            pr.name AS process_name,
            ea.allocation_type,
            ea.skill_level,
            bp.workload_minutes,
            ea.is_active
        FROM rosteriq.employee_allocations ea
        JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY b.name ASC, pr.code ASC, ea.id ASC
    `, params);
    return result.rows.map(row => ({
        allocationId: row.allocation_id,
        employeeId: row.employee_id,
        brandProcessId: row.brand_process_id,
        brandId: row.brand_id,
        brandName: row.brand_name,
        brandPodId: row.brand_pod_id,
        processId: row.process_id,
        processCode: row.process_code,
        processName: row.process_name,
        allocationType: row.allocation_type,
        skillLevel: row.skill_level,
        workloadMinutes: row.workload_minutes,
        isActive: row.is_active
    }));
}

export async function findEmployeeWeeklyOffs(employeeId: number): Promise<EmployeeWeeklyOff[]> {
    const result = await query<WeeklyOffRow>(`
        SELECT id, employee_id, day_of_week, off_type, is_active
        FROM rosteriq.employee_weekly_offs
        WHERE employee_id = $1
        ORDER BY day_of_week ASC, id ASC
    `, [employeeId]);
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
    return result.rows.map(row => ({
        id: row.id,
        employeeId: row.employee_id,
        dayOfWeek: row.day_of_week,
        dayName: dayNames[row.day_of_week],
        offType: row.off_type,
        isActive: row.is_active
    }));
}

export async function findEmployeeLeaves(
    employeeId: number,
    filters: EmployeeLeaveFilters
): Promise<EmployeeLeave[]> {
    const conditions = ["employee_id = $1"];
    const params: unknown[] = [employeeId];
    if (filters.status) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
    }
    if (filters.leaveType) {
        params.push(filters.leaveType);
        conditions.push(`leave_type = $${params.length}`);
    }
    if (filters.fromDate) {
        params.push(filters.fromDate);
        conditions.push(`end_date >= $${params.length}::date`);
    }
    if (filters.toDate) {
        params.push(filters.toDate);
        conditions.push(`start_date <= $${params.length}::date`);
    }
    const result = await query<LeaveRow>(`
        SELECT
            id,
            employee_id,
            start_date::text AS start_date,
            end_date::text AS end_date,
            leave_type,
            status,
            reason,
            approved_by,
            approved_at::text AS approved_at,
            created_at::text AS created_at
        FROM rosteriq.employee_leaves
        WHERE ${conditions.join(" AND ")}
        ORDER BY start_date ASC, end_date ASC, id ASC
    `, params);
    return result.rows.map(row => ({
        id: row.id,
        employeeId: row.employee_id,
        startDate: row.start_date,
        endDate: row.end_date,
        leaveType: row.leave_type,
        status: row.status,
        reason: row.reason,
        approvedBy: row.approved_by,
        approvedAt: row.approved_at,
        createdAt: row.created_at
    }));
}
