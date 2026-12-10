import type { PoolClient, QueryResultRow } from "pg";
import { query } from "../utils/database.js";
import type { CreateLeaveInput, EmployeeLeave, LeaveListFilters, UpdateLeaveInput } from "../types/leave.types.js";
import type { LeaveStatus } from "../types/scheduling.types.js";

interface Row extends QueryResultRow {
    id: number; employee_id: number; employee_code: string; employee_name: string; pod_id: number;
    start_date: string; end_date: string; leave_type: EmployeeLeave["leaveType"]; status: LeaveStatus;
    reason: string | null; approved_by: number | null; approved_at: string | null;
    created_at: string; updated_at: string;
}
function map(row: Row): EmployeeLeave {
    return {
        id: row.id, employeeId: row.employee_id, employeeCode: row.employee_code, employeeName: row.employee_name,
        podId: row.pod_id, startDate: row.start_date, endDate: row.end_date, leaveType: row.leave_type,
        status: row.status, reason: row.reason, approvedBy: row.approved_by, approvedAt: row.approved_at,
        createdAt: row.created_at, updatedAt: row.updated_at
    };
}
const selectSql = `
    SELECT l.id, l.employee_id, e.employee_code, e.full_name AS employee_name, e.pod_id,
           l.start_date::text AS start_date, l.end_date::text AS end_date, l.leave_type, l.status,
           l.reason, l.approved_by, l.approved_at::text AS approved_at,
           l.created_at::text AS created_at, l.updated_at::text AS updated_at
    FROM rosteriq.employee_leaves l
    JOIN rosteriq.employees e ON e.id = l.employee_id
`;
export async function findAllLeaves(filters: LeaveListFilters): Promise<EmployeeLeave[]> {
    const conditions: string[] = []; const params: unknown[] = [];
    if (filters.employeeId) { params.push(filters.employeeId); conditions.push(`l.employee_id = $${params.length}`); }
    if (filters.podId) { params.push(filters.podId); conditions.push(`e.pod_id = $${params.length}`); }
    if (filters.leaveType) { params.push(filters.leaveType); conditions.push(`l.leave_type = $${params.length}`); }
    if (filters.status) { params.push(filters.status); conditions.push(`l.status = $${params.length}`); }
    if (filters.fromDate) { params.push(filters.fromDate); conditions.push(`l.end_date >= $${params.length}::date`); }
    if (filters.toDate) { params.push(filters.toDate); conditions.push(`l.start_date <= $${params.length}::date`); }
    params.push(filters.limit, (filters.page - 1) * filters.limit);
    const result = await query<Row>(`
        ${selectSql}
        ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
        ORDER BY l.start_date ASC, l.end_date ASC, l.id ASC
        LIMIT $${params.length - 1} OFFSET $${params.length}
    `, params);
    return result.rows.map(map);
}
export async function countLeaves(filters: LeaveListFilters): Promise<number> {
    const conditions: string[] = []; const params: unknown[] = [];
    if (filters.employeeId) { params.push(filters.employeeId); conditions.push(`l.employee_id = $${params.length}`); }
    if (filters.podId) { params.push(filters.podId); conditions.push(`e.pod_id = $${params.length}`); }
    if (filters.leaveType) { params.push(filters.leaveType); conditions.push(`l.leave_type = $${params.length}`); }
    if (filters.status) { params.push(filters.status); conditions.push(`l.status = $${params.length}`); }
    if (filters.fromDate) { params.push(filters.fromDate); conditions.push(`l.end_date >= $${params.length}::date`); }
    if (filters.toDate) { params.push(filters.toDate); conditions.push(`l.start_date <= $${params.length}::date`); }
    const result = await query<{ total: string | number }>(`
        SELECT COUNT(*) AS total
        FROM rosteriq.employee_leaves l JOIN rosteriq.employees e ON e.id = l.employee_id
        ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
    `, params);
    return Number(result.rows[0]?.total ?? 0);
}
export async function findLeaveById(id: number, client?: PoolClient): Promise<EmployeeLeave | null> {
    const sql = `${selectSql} WHERE l.id = $1`;
    const result = client ? await client.query<Row>(sql, [id]) : await query<Row>(sql, [id]);
    return result.rows[0] ? map(result.rows[0]) : null;
}
export async function lockEmployeeAndLeave(employeeId: number, client: PoolClient): Promise<{ isActive: boolean } | null> {
    const result = await client.query<{ is_active: boolean }>(`
        SELECT is_active FROM rosteriq.employees WHERE id = $1 FOR UPDATE
    `, [employeeId]);
    const row = result.rows[0];
    return row ? { isActive: row.is_active } : null;
}
export async function findOverlappingLeave(employeeId: number, startDate: string, endDate: string, excludeId: number | undefined, client: PoolClient): Promise<boolean> {
    const params: unknown[] = [employeeId, startDate, endDate];
    let sql = `
        SELECT EXISTS (
            SELECT 1 FROM rosteriq.employee_leaves
            WHERE employee_id = $1
              AND status IN ('PENDING', 'APPROVED')
              AND start_date <= $3::date
              AND end_date >= $2::date
    `;
    if (excludeId !== undefined) { params.push(excludeId); sql += ` AND id <> $${params.length}`; }
    sql += `) AS exists`;
    const result = await client.query<{ exists: boolean }>(sql, params);
    return result.rows[0]?.exists ?? false;
}
export async function createLeave(input: CreateLeaveInput, client: PoolClient): Promise<EmployeeLeave | null> {
    const result = await client.query<{ id: number }>(`
        INSERT INTO rosteriq.employee_leaves
            (employee_id, start_date, end_date, leave_type, status, reason, created_at, updated_at)
        VALUES ($1, $2::date, $3::date, $4, 'PENDING', $5, NOW(), NOW())
        RETURNING id
    `, [input.employeeId, input.startDate, input.endDate, input.leaveType, input.reason ?? null]);
    return findLeaveById(result.rows[0].id, client);
}
export async function updateLeave(id: number, input: UpdateLeaveInput, client: PoolClient): Promise<EmployeeLeave | null> {
    const clauses: string[] = []; const params: unknown[] = [];
    const columns = { startDate: "start_date", endDate: "end_date", leaveType: "leave_type", reason: "reason" } as const;
    for (const [key, value] of Object.entries(input)) {
        if (value !== undefined) { params.push(value); clauses.push(`${columns[key as keyof UpdateLeaveInput]} = $${params.length}${key === "startDate" || key === "endDate" ? "::date" : ""}`); }
    }
    clauses.push("updated_at = NOW()");
    params.push(id);
    await client.query(`UPDATE rosteriq.employee_leaves SET ${clauses.join(", ")} WHERE id = $${params.length}`, params);
    return findLeaveById(id, client);
}
export async function lockLeave(id: number, client: PoolClient): Promise<EmployeeLeave | null> {
    const locked = await client.query<{ id: number }>(`SELECT id FROM rosteriq.employee_leaves WHERE id = $1 FOR UPDATE`, [id]);
    return locked.rows[0] ? findLeaveById(id, client) : null;
}
export async function setLeaveStatus(id: number, status: LeaveStatus, approvedBy: number | undefined, client: PoolClient): Promise<EmployeeLeave | null> {
    await client.query(`
        UPDATE rosteriq.employee_leaves
        SET status = $2,
            approved_by = CASE WHEN $2 = 'APPROVED' THEN $3 ELSE approved_by END,
            approved_at = CASE WHEN $2 = 'APPROVED' THEN NOW() ELSE approved_at END,
            updated_at = NOW()
        WHERE id = $1
    `, [id, status, approvedBy ?? null]);
    return findLeaveById(id, client);
}

export async function findAffectedPublishedAssignments(
    employeeId: number,
    startDate: string,
    endDate: string,
    client: PoolClient
): Promise<Array<{
    rosterId: number;
    revision: number;
    assignmentId: number;
    assignmentDate: string;
    brandProcessId: number;
    brandName: string;
    processName: string;
}>> {
    const result = await client.query<{
        roster_id: number;
        revision: number;
        assignment_id: number;
        assignment_date: string;
        brand_process_id: number;
        brand_name: string;
        process_name: string;
    }>(`
        SELECT r.id AS roster_id, r.revision,
               ra.id AS assignment_id, rd.roster_date::text AS assignment_date,
               ra.brand_process_id, b.name AS brand_name, pr.name AS process_name
        FROM rosteriq.rosters r
        JOIN rosteriq.roster_days rd ON rd.roster_id = r.id
        JOIN rosteriq.roster_assignments ra ON ra.roster_day_id = rd.id
        JOIN rosteriq.brand_processes bp ON bp.id = ra.brand_process_id
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE r.status = 'PUBLISHED'
          AND rd.employee_id = $1
          AND rd.roster_date >= $2::date
          AND rd.roster_date <= $3::date
        ORDER BY r.id, rd.roster_date, ra.id
    `, [employeeId, startDate, endDate]);
    return result.rows.map(row => ({
        rosterId: row.roster_id,
        revision: row.revision,
        assignmentId: row.assignment_id,
        assignmentDate: row.assignment_date,
        brandProcessId: row.brand_process_id,
        brandName: row.brand_name,
        processName: row.process_name
    }));
}

export async function createLeaveConflictIfMissing(
    rosterId: number,
    employeeId: number,
    brandProcessId: number,
    conflictDate: string,
    leaveId: number,
    client: PoolClient
): Promise<number> {
    const existing = await client.query<{ id: number }>(`
        SELECT id FROM rosteriq.roster_conflicts
        WHERE roster_id = $1
          AND employee_id = $2
          AND brand_process_id = $3
          AND conflict_date = $4::date
          AND conflict_type = 'LEAVE_CONFLICT'
          AND status = 'OPEN'
        LIMIT 1
        FOR UPDATE
    `, [rosterId, employeeId, brandProcessId, conflictDate]);
    if (existing.rows[0]) return 0;
    await client.query(`
        INSERT INTO rosteriq.roster_conflicts
            (roster_id, employee_id, brand_process_id, conflict_date,
             conflict_type, severity, description, details, status)
        VALUES ($1, $2, $3, $4::date, 'LEAVE_CONFLICT', 'CRITICAL',
                'Approved leave conflicts with an existing roster assignment',
                $5::jsonb, 'OPEN')
    `, [
        rosterId,
        employeeId,
        brandProcessId,
        conflictDate,
        JSON.stringify({ leaveId })
    ]);
    return 1;
}

export async function incrementRosterRevision(rosterId: number, client: PoolClient): Promise<number> {
    const result = await client.query<{ revision: number }>(`
        UPDATE rosteriq.rosters
        SET revision = revision + 1, updated_at = NOW()
        WHERE id = $1
        RETURNING revision
    `, [rosterId]);
    return result.rows[0]?.revision ?? 0;
}
