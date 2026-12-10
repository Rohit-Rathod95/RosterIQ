import { AppError } from "../utils/AppError.js";
import { query } from "../utils/database.js";
import { getUtcDayOfWeek } from "../utils/date.js";
import type {
    AvailabilityBlocker,
    AvailabilityPreference,
    AvailabilityWarning,
    EmployeeAvailability
} from "../types/scheduling.types.js";

interface AvailabilityInput {
    employeeId: number;
    date: string;
    isEmployeeActive: boolean;
    isPodActive: boolean;
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    approvedLeaves: Array<{ leaveType: "APPROVED_COMP_OFF" | "APPROVED_LEAVE" }>;
    fixedWeeklyOff: boolean;
    preferredWeeklyOff: boolean;
    pendingLeave: boolean;
}

export function resolveAvailability(input: AvailabilityInput): EmployeeAvailability {
    const hardBlockers: AvailabilityBlocker[] = [];
    const softPreferences: AvailabilityPreference[] = [];
    const warnings: AvailabilityWarning[] = [];
    if (!input.isEmployeeActive) hardBlockers.push("INACTIVE_EMPLOYEE");
    if (!input.isPodActive) hardBlockers.push("INACTIVE_POD");
    if (input.fixedWeeklyOff) hardBlockers.push("FIXED_WEEKLY_OFF");
    if (input.approvedLeaves.some(item => item.leaveType === "APPROVED_COMP_OFF")) {
        hardBlockers.push("APPROVED_COMP_OFF");
    } else if (input.approvedLeaves.some(item => item.leaveType === "APPROVED_LEAVE")) {
        hardBlockers.push("APPROVED_LEAVE");
    }
    if (input.preferredWeeklyOff) softPreferences.push("PREFERRED_WEEKLY_OFF");
    if (input.pendingLeave) warnings.push("PENDING_LEAVE");
    return {
        employeeId: input.employeeId,
        date: input.date,
        dayOfWeek: getUtcDayOfWeek(input.date),
        isAvailable: hardBlockers.length === 0,
        dailyCapacityMinutes: input.dailyCapacityMinutes,
        weeklyRestDays: input.weeklyRestDays,
        maxConsecutiveWorkDays: input.maxConsecutiveWorkDays,
        hardBlockers,
        softPreferences,
        warnings
    };
}

export async function getEmployeeAvailability(employeeId: number, date: string): Promise<EmployeeAvailability> {
    const employee = await query<{
        is_active: boolean; pod_is_active: boolean;
        daily_capacity_minutes: number; weekly_rest_days: number; max_consecutive_work_days: number;
    }>(`
        SELECT e.is_active, p.is_active AS pod_is_active,
               e.daily_capacity_minutes, e.weekly_rest_days, e.max_consecutive_work_days
        FROM rosteriq.employees e
        JOIN rosteriq.pods p ON p.id = e.pod_id
        WHERE e.id = $1
    `, [employeeId]);
    const row = employee.rows[0];
    if (!row) throw new AppError("Employee not found", 404);
    const dayOfWeek = getUtcDayOfWeek(date);
    const state = await query<{
        approved_leave: boolean; approved_comp_off: boolean; pending_leave: boolean;
        fixed_weekly_off: boolean; preferred_weekly_off: boolean;
    }>(`
        SELECT
            EXISTS (
                SELECT 1 FROM rosteriq.employee_leaves
                WHERE employee_id = $1 AND status = 'APPROVED'
                  AND leave_type <> 'COMP_OFF'
                  AND start_date <= $2::date AND end_date >= $2::date
            ) AS approved_leave,
            EXISTS (
                SELECT 1 FROM rosteriq.employee_leaves
                WHERE employee_id = $1 AND status = 'APPROVED'
                  AND leave_type = 'COMP_OFF'
                  AND start_date <= $2::date AND end_date >= $2::date
            ) AS approved_comp_off,
            EXISTS (
                SELECT 1 FROM rosteriq.employee_leaves
                WHERE employee_id = $1 AND status = 'PENDING'
                  AND start_date <= $2::date AND end_date >= $2::date
            ) AS pending_leave,
            EXISTS (
                SELECT 1 FROM rosteriq.employee_weekly_offs
                WHERE employee_id = $1 AND day_of_week = $3
                  AND off_type = 'FIXED' AND is_active = TRUE
            ) AS fixed_weekly_off,
            EXISTS (
                SELECT 1 FROM rosteriq.employee_weekly_offs
                WHERE employee_id = $1 AND day_of_week = $3
                  AND off_type = 'PREFERRED' AND is_active = TRUE
            ) AS preferred_weekly_off
    `, [employeeId, date, dayOfWeek]);
    const flags = state.rows[0];
    return resolveAvailability({
        employeeId,
        date,
        isEmployeeActive: row.is_active,
        isPodActive: row.pod_is_active,
        dailyCapacityMinutes: row.daily_capacity_minutes,
        weeklyRestDays: row.weekly_rest_days,
        maxConsecutiveWorkDays: row.max_consecutive_work_days,
        approvedLeaves: [
            ...(flags.approved_leave ? [{ leaveType: "APPROVED_LEAVE" as const }] : []),
            ...(flags.approved_comp_off ? [{ leaveType: "APPROVED_COMP_OFF" as const }] : [])
        ],
        fixedWeeklyOff: flags.fixed_weekly_off,
        preferredWeeklyOff: flags.preferred_weekly_off,
        pendingLeave: flags.pending_leave
    });
}
