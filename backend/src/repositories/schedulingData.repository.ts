import type { PoolClient, QueryResultRow } from "pg";

import type {
    SchedulingAllocation,
    SchedulingBrand,
    SchedulingBrandProcess,
    SchedulingCoverageRequirement,
    SchedulingEmployee,
    SchedulingHoliday,
    SchedulingLeave,
    SchedulingPod,
    SchedulingProcess,
    SchedulingWeeklyOff,
    HistoricalRosterDay
} from "../scheduler/types/scheduler.types.js";

export async function loadActivePods(client: PoolClient): Promise<SchedulingPod[]> {
    const result = await client.query<QueryResultRow & { id: number; name: string; is_active: boolean }>(`
        SELECT id, name, is_active
        FROM rosteriq.pods
        WHERE is_active = TRUE
        ORDER BY id ASC
    `);
    return result.rows.map(row => ({ id: row.id, name: row.name, isActive: row.is_active }));
}

export async function loadActiveEmployees(client: PoolClient): Promise<SchedulingEmployee[]> {
    const result = await client.query<QueryResultRow & {
        id: number; employee_code: string; full_name: string; pod_id: number;
        role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
        daily_capacity_minutes: number; weekly_rest_days: number;
        max_consecutive_work_days: number; is_active: boolean;
    }>(`
        SELECT e.id, e.employee_code, e.full_name, e.pod_id, e.role,
               e.daily_capacity_minutes, e.weekly_rest_days,
               e.max_consecutive_work_days, e.is_active
        FROM rosteriq.employees e
        JOIN rosteriq.pods p ON p.id = e.pod_id
        WHERE e.is_active = TRUE AND p.is_active = TRUE
        ORDER BY e.id ASC
    `);
    return result.rows.map(row => ({
        id: row.id,
        employeeCode: row.employee_code,
        fullName: row.full_name,
        podId: row.pod_id,
        role: row.role,
        dailyCapacityMinutes: row.daily_capacity_minutes,
        weeklyRestDays: row.weekly_rest_days,
        maxConsecutiveWorkDays: row.max_consecutive_work_days,
        isActive: row.is_active
    }));
}

export async function loadActiveBrands(client: PoolClient): Promise<SchedulingBrand[]> {
    const result = await client.query<QueryResultRow & {
        id: number; name: string; pod_id: number;
        operating_calendar: "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";
        priority: number; is_active: boolean;
    }>(`
        SELECT b.id, b.name, b.pod_id, b.operating_calendar, b.priority, b.is_active
        FROM rosteriq.brands b
        JOIN rosteriq.pods p ON p.id = b.pod_id
        WHERE b.is_active = TRUE AND p.is_active = TRUE
        ORDER BY b.id ASC
    `);
    return result.rows.map(row => ({
        id: row.id,
        name: row.name,
        podId: row.pod_id,
        operatingCalendar: row.operating_calendar,
        priority: row.priority,
        isActive: row.is_active
    }));
}

export async function loadActiveProcesses(client: PoolClient): Promise<SchedulingProcess[]> {
    const result = await client.query<QueryResultRow & {
        id: number; code: string; name: string; is_active: boolean;
    }>(`
        SELECT id, code, name, is_active
        FROM rosteriq.processes
        WHERE is_active = TRUE
        ORDER BY id ASC
    `);
    return result.rows.map(row => ({
        id: row.id,
        code: row.code,
        name: row.name,
        isActive: row.is_active
    }));
}

export async function loadActiveBrandProcesses(client: PoolClient): Promise<SchedulingBrandProcess[]> {
    const result = await client.query<QueryResultRow & {
        id: number; brand_id: number; process_id: number; min_staff: number;
        workload_minutes: number;
        operating_calendar: "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS" | null;
        window_start: string | null; window_end: string | null; is_active: boolean;
    }>(`
        SELECT bp.id, bp.brand_id, bp.process_id, bp.min_staff, bp.workload_minutes,
               bp.operating_calendar, bp.window_start::text AS window_start,
               bp.window_end::text AS window_end, bp.is_active
        FROM rosteriq.brand_processes bp
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.pods p ON p.id = b.pod_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE bp.is_active = TRUE
          AND b.is_active = TRUE
          AND p.is_active = TRUE
          AND pr.is_active = TRUE
        ORDER BY bp.id ASC
    `);
    return result.rows.map(row => ({
        id: row.id,
        brandId: row.brand_id,
        processId: row.process_id,
        minStaff: row.min_staff,
        workloadMinutes: row.workload_minutes,
        operatingCalendar: row.operating_calendar,
        windowStart: row.window_start,
        windowEnd: row.window_end,
        isActive: row.is_active
    }));
}

export async function loadActiveAllocations(client: PoolClient): Promise<SchedulingAllocation[]> {
    const result = await client.query<QueryResultRow & {
        employee_id: number; brand_process_id: number;
        allocation_type: "PRIMARY" | "BACKUP"; skill_level: number; is_active: boolean;
    }>(`
        SELECT ea.employee_id, ea.brand_process_id, ea.allocation_type,
               ea.skill_level, ea.is_active
        FROM rosteriq.employee_allocations ea
        JOIN rosteriq.employees e ON e.id = ea.employee_id
        JOIN rosteriq.pods ep ON ep.id = e.pod_id
        JOIN rosteriq.brand_processes bp ON bp.id = ea.brand_process_id
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.pods bpod ON bpod.id = b.pod_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE ea.is_active = TRUE
          AND e.is_active = TRUE
          AND ep.is_active = TRUE
          AND bp.is_active = TRUE
          AND b.is_active = TRUE
          AND bpod.is_active = TRUE
          AND pr.is_active = TRUE
        ORDER BY ea.employee_id ASC, ea.brand_process_id ASC
    `);
    return result.rows.map(row => ({
        employeeId: row.employee_id,
        brandProcessId: row.brand_process_id,
        allocationType: row.allocation_type,
        skillLevel: row.skill_level,
        isActive: row.is_active
    }));
}

export async function loadHolidaysForRange(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<SchedulingHoliday[]> {
    const result = await client.query<QueryResultRow & {
        id: number; holiday_date: string; name: string;
    }>(`
        SELECT id, holiday_date::text AS holiday_date, name
        FROM rosteriq.public_holidays
        WHERE holiday_date >= $1::date AND holiday_date <= $2::date
        ORDER BY holiday_date ASC, id ASC
    `, [startDate, endDate]);
    return result.rows.map(row => ({
        id: row.id,
        holidayDate: row.holiday_date,
        name: row.name
    }));
}

export async function loadActiveWeeklyOffs(client: PoolClient): Promise<SchedulingWeeklyOff[]> {
    const result = await client.query<QueryResultRow & {
        id: number; employee_id: number; day_of_week: number;
        off_type: "FIXED" | "PREFERRED"; is_active: boolean;
    }>(`
        SELECT wo.id, wo.employee_id, wo.day_of_week, wo.off_type, wo.is_active
        FROM rosteriq.employee_weekly_offs wo
        JOIN rosteriq.employees e ON e.id = wo.employee_id
        JOIN rosteriq.pods p ON p.id = e.pod_id
        WHERE wo.is_active = TRUE
          AND e.is_active = TRUE
          AND p.is_active = TRUE
        ORDER BY wo.employee_id ASC, wo.day_of_week ASC
    `);
    return result.rows.map(row => ({
        id: row.id,
        employeeId: row.employee_id,
        dayOfWeek: row.day_of_week,
        offType: row.off_type,
        isActive: row.is_active
    }));
}

export async function loadLeavesOverlappingRange(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<SchedulingLeave[]> {
    const result = await client.query<QueryResultRow & {
        id: number; employee_id: number; start_date: string; end_date: string;
        leave_type: "CASUAL_LEAVE" | "SICK_LEAVE" | "EARNED_LEAVE" | "COMP_OFF" | "OTHER";
        status: "PENDING" | "APPROVED";
    }>(`
        SELECT l.id, l.employee_id, l.start_date::text AS start_date,
               l.end_date::text AS end_date, l.leave_type, l.status
        FROM rosteriq.employee_leaves l
        JOIN rosteriq.employees e ON e.id = l.employee_id
        JOIN rosteriq.pods p ON p.id = e.pod_id
        WHERE l.status IN ('PENDING', 'APPROVED')
          AND l.start_date <= $2::date
          AND l.end_date >= $1::date
          AND e.is_active = TRUE
          AND p.is_active = TRUE
        ORDER BY l.employee_id ASC, l.start_date ASC, l.id ASC
    `, [startDate, endDate]);
    return result.rows.map(row => ({
        id: row.id,
        employeeId: row.employee_id,
        startDate: row.start_date,
        endDate: row.end_date,
        leaveType: row.leave_type,
        status: row.status
    }));
}

export async function loadApplicableCoverageRequirements(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<SchedulingCoverageRequirement[]> {
    const result = await client.query<QueryResultRow & {
        id: number; brand_process_id: number; day_of_week: number | null;
        specific_date: string | null; min_staff: number; workload_minutes: number | null;
    }>(`
        SELECT cr.id, cr.brand_process_id, cr.day_of_week,
               cr.specific_date::text AS specific_date,
               cr.min_staff, cr.workload_minutes
        FROM rosteriq.coverage_requirements cr
        JOIN rosteriq.brand_processes bp ON bp.id = cr.brand_process_id
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.pods p ON p.id = b.pod_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE bp.is_active = TRUE
          AND b.is_active = TRUE
          AND p.is_active = TRUE
          AND pr.is_active = TRUE
          AND (
              cr.day_of_week IS NOT NULL
              OR cr.specific_date >= $1::date AND cr.specific_date <= $2::date
          )
        ORDER BY cr.brand_process_id ASC,
                 cr.specific_date ASC NULLS LAST,
                 cr.day_of_week ASC
    `, [startDate, endDate]);
    return result.rows.map(row => ({
        id: row.id,
        brandProcessId: row.brand_process_id,
        dayOfWeek: row.day_of_week,
        specificDate: row.specific_date,
        minStaff: row.min_staff,
        workloadMinutes: row.workload_minutes
    }));
}

export async function loadHistoricalPublishedRosterDays(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<HistoricalRosterDay[]> {
    return loadPublishedRosterDays(client, startDate, endDate);
}

export async function loadFollowingPublishedRosterDays(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<HistoricalRosterDay[]> {
    return loadPublishedRosterDays(client, startDate, endDate);
}

async function loadPublishedRosterDays(
    client: PoolClient,
    startDate: string,
    endDate: string
): Promise<HistoricalRosterDay[]> {
    const result = await client.query<QueryResultRow & {
        roster_id: number; revision: number; employee_id: number;
        roster_date: string;
        day_status: "WORKING" | "WEEKLY_OFF" | "LEAVE" | "COMP_OFF" | "HOLIDAY" | "UNASSIGNED";
        is_locked: boolean; assignment_count: string | number;
    }>(`
        SELECT r.id AS roster_id, r.revision, rd.employee_id,
               rd.roster_date::text AS roster_date, rd.day_status,
               rd.is_locked,
               COUNT(ra.id) AS assignment_count
        FROM rosteriq.rosters r
        JOIN rosteriq.roster_days rd ON rd.roster_id = r.id
        LEFT JOIN rosteriq.roster_assignments ra ON ra.roster_day_id = rd.id
        WHERE r.status = 'PUBLISHED'
          AND rd.roster_date >= $1::date
          AND rd.roster_date <= $2::date
        GROUP BY r.id, r.revision, rd.employee_id, rd.roster_date,
                 rd.day_status, rd.is_locked
        ORDER BY rd.roster_date ASC, rd.employee_id ASC
    `, [startDate, endDate]);
    return result.rows.map(row => ({
        rosterId: row.roster_id,
        revision: row.revision,
        employeeId: row.employee_id,
        date: row.roster_date,
        dayStatus: row.day_status,
        isLocked: row.is_locked,
        assignmentCount: Number(row.assignment_count)
    }));
}
