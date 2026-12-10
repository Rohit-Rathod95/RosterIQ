import type { SchedulingContext, SchedulingLeave } from "../types/scheduler.types.js";
import type {
    AvailabilityMatrix,
    DailyEmployeeAvailability
} from "../types/matrix.types.js";
import type {
    AvailabilityBlocker,
    AvailabilityPreference,
    AvailabilityWarning
} from "../../types/scheduling.types.js";
import { getUtcDayOfWeek, isDateWithinRange } from "../../utils/date.js";

export function buildAvailabilityMatrix(context: SchedulingContext): AvailabilityMatrix {
    const byEmployeeAndDate =
        new Map<number, Map<string, DailyEmployeeAvailability>>();
    const byDate = new Map<string, DailyEmployeeAvailability[]>();
    const byEmployee = new Map<number, DailyEmployeeAvailability[]>();
    const availableByDate = new Map<string, number[]>();
    const unavailableByDate = new Map<string, number[]>();

    for (const employee of context.employees) {
        const employeePod = context.indexes.podsById.get(employee.podId);
        const podActive = employeePod?.isActive ?? false;
        const employeeDates = new Map<string, DailyEmployeeAvailability>();

        for (const date of context.dates) {
            const dayOfWeek = getUtcDayOfWeek(date);
            const hardBlockers: AvailabilityBlocker[] = [];
            const softPreferences: AvailabilityPreference[] = [];
            const warnings: AvailabilityWarning[] = [];

            if (!employee.isActive) hardBlockers.push("INACTIVE_EMPLOYEE");
            if (!podActive) hardBlockers.push("INACTIVE_POD");

            const weeklyOffs =
                context.indexes.weeklyOffsByEmployeeId.get(employee.id) ?? [];
            const fixedWeeklyOff = weeklyOffs.some(
                item => item.isActive
                    && item.offType === "FIXED"
                    && item.dayOfWeek === dayOfWeek
            );
            const preferredWeeklyOff = weeklyOffs.some(
                item => item.isActive
                    && item.offType === "PREFERRED"
                    && item.dayOfWeek === dayOfWeek
            );
            if (fixedWeeklyOff) hardBlockers.push("FIXED_WEEKLY_OFF");
            if (preferredWeeklyOff) softPreferences.push("PREFERRED_WEEKLY_OFF");

            const leaves =
                context.indexes.leavesByEmployeeId.get(employee.id) ?? [];
            const approvedLeave = leaves.some((leave: SchedulingLeave) =>
                leave.status === "APPROVED"
                && leave.leaveType !== "COMP_OFF"
                && isDateWithinRange(date, leave.startDate, leave.endDate)
            );
            const approvedCompOff = leaves.some((leave: SchedulingLeave) =>
                leave.status === "APPROVED"
                && leave.leaveType === "COMP_OFF"
                && isDateWithinRange(date, leave.startDate, leave.endDate)
            );
            const pendingLeave = leaves.some((leave: SchedulingLeave) =>
                leave.status === "PENDING"
                && isDateWithinRange(date, leave.startDate, leave.endDate)
            );
            if (approvedLeave) hardBlockers.push("APPROVED_LEAVE");
            if (approvedCompOff) hardBlockers.push("APPROVED_COMP_OFF");
            if (pendingLeave) warnings.push("PENDING_LEAVE");

            const record: DailyEmployeeAvailability = {
                employeeId: employee.id,
                date,
                dayOfWeek,
                isAvailable: hardBlockers.length === 0,
                dailyCapacityMinutes: employee.dailyCapacityMinutes,
                weeklyRestDays: employee.weeklyRestDays,
                maxConsecutiveWorkDays: employee.maxConsecutiveWorkDays,
                hardBlockers,
                softPreferences,
                warnings,
                hasApprovedLeave: approvedLeave,
                hasApprovedCompOff: approvedCompOff,
                hasFixedWeeklyOff: fixedWeeklyOff,
                hasPreferredWeeklyOff: preferredWeeklyOff,
                hasPendingLeave: pendingLeave
            };

            employeeDates.set(date, record);
            const dateRecords = byDate.get(date) ?? [];
            dateRecords.push(record);
            byDate.set(date, dateRecords);
            const employeeRecords = byEmployee.get(employee.id) ?? [];
            employeeRecords.push(record);
            byEmployee.set(employee.id, employeeRecords);

            if (record.isAvailable) {
                const ids = availableByDate.get(date) ?? [];
                ids.push(employee.id);
                availableByDate.set(date, ids);
            } else {
                const ids = unavailableByDate.get(date) ?? [];
                ids.push(employee.id);
                unavailableByDate.set(date, ids);
            }
        }

        byEmployeeAndDate.set(employee.id, employeeDates);
    }

    for (const date of context.dates) {
        availableByDate.set(
            date,
            (availableByDate.get(date) ?? []).sort((a, b) => a - b)
        );
        unavailableByDate.set(
            date,
            (unavailableByDate.get(date) ?? []).sort((a, b) => a - b)
        );
    }

    return {
        byEmployeeAndDate,
        byDate,
        byEmployee,
        availableByDate,
        unavailableByDate
    };
}
