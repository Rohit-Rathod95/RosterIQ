import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type {
    GeneratedRosterDay,
    EmployeeWorkloadMetric
} from "../types/result.types.js";
import { isDateWithinRange } from "../../utils/date.js";

export function finalizeRosterDays(
    prepared: PreparedSchedulingContext,
    state: SchedulingState
): GeneratedRosterDay[] {
    const rosterDays: GeneratedRosterDay[] = [];
    for (const employee of prepared.context.employees) {
        for (const date of prepared.context.dates) {
            const assignments =
                state.assignmentsByEmployeeDate
                    .get(`${employee.id}:${date}`) ?? [];
            let dayStatus: GeneratedRosterDay["dayStatus"] = "UNASSIGNED";
            if (assignments.length > 0) {
                dayStatus = "WORKING";
            } else {
                const leaves =
                    prepared.context.indexes.leavesByEmployeeId
                        .get(employee.id) ?? [];
                const compOff = leaves.some(leave =>
                    leave.status === "APPROVED"
                    && leave.leaveType === "COMP_OFF"
                    && isDateWithinRange(date, leave.startDate, leave.endDate)
                );
                const leave = leaves.some(leave =>
                    leave.status === "APPROVED"
                    && leave.leaveType !== "COMP_OFF"
                    && isDateWithinRange(date, leave.startDate, leave.endDate)
                );
                if (compOff) dayStatus = "COMP_OFF";
                else if (leave) dayStatus = "LEAVE";
                else if (state.plannedRestDaysByEmployee
                    .get(employee.id)?.has(date)
                    || prepared.context.indexes.weeklyOffsByEmployeeId
                        .get(employee.id)?.some(off =>
                            off.isActive
                            && off.offType === "FIXED"
                            && new Date(`${date}T00:00:00Z`).getUTCDay()
                                === off.dayOfWeek
                        )) {
                    dayStatus = "WEEKLY_OFF";
                }
            }
            rosterDays.push({
                employeeId: employee.id,
                date,
                dayStatus,
                isLocked: false
            });
        }
    }
    return rosterDays;
}

export function calculateEmployeeWorkloadMetrics(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    rosterDays: GeneratedRosterDay[]
): EmployeeWorkloadMetric[] {
    return prepared.context.employees.map(employee => {
        const assignedMinutes =
            state.monthlyWorkloadByEmployee.get(employee.id) ?? 0;
        let availableCapacityMinutes = 0;
        for (const date of prepared.context.dates) {
            const availability =
                prepared.availabilityMatrix.byEmployeeAndDate
                    .get(employee.id)?.get(date);
            if (availability?.isAvailable
                && !state.plannedRestDaysByEmployee.get(employee.id)?.has(date)) {
                availableCapacityMinutes += employee.dailyCapacityMinutes;
            }
        }
        const utilisationPercentage =
            availableCapacityMinutes > 0
                ? Math.min(
                    100,
                    (assignedMinutes / availableCapacityMinutes) * 100
                )
                : 0;
        let workingDays = 0;
        let assignmentCount = 0;
        let primaryAssignments = 0;
        let backupAssignments = 0;
        let preferredOffViolations = 0;
        for (const rosterDay of rosterDays) {
            if (rosterDay.employeeId === employee.id
                && rosterDay.dayStatus === "WORKING") {
                workingDays++;
            }
        }
        for (const [key, assignments] of state.assignmentsByEmployeeDate) {
            if (!key.startsWith(`${employee.id}:`)) continue;
            for (const assignment of assignments) {
                assignmentCount++;
                if (assignment.allocationType === "PRIMARY") primaryAssignments++;
                else backupAssignments++;
                const availability =
                    prepared.availabilityMatrix.byEmployeeAndDate
                        .get(employee.id)?.get(assignment.date);
                if (availability?.hasPreferredWeeklyOff) preferredOffViolations++;
            }
        }
        return {
            employeeId: employee.id,
            assignedMinutes,
            availableCapacityMinutes,
            utilisationPercentage:
                Number.isFinite(utilisationPercentage)
                    ? utilisationPercentage
                    : 0,
            workingDays,
            assignmentCount,
            primaryAssignments,
            backupAssignments,
            preferredOffViolations
        };
    });
}
