import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type {
    GeneratedRosterDay,
    SchedulingMetrics,
    UnfilledDemand
} from "../types/result.types.js";

export function calculateSchedulingMetrics(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    rosterDays: GeneratedRosterDay[],
    unfilledDemands: UnfilledDemand[],
    restPlanningMetrics: import("../types/rest.types.js").RestPlanningMetrics,
    generationDurationMs: number
): SchedulingMetrics {
    const totalRequiredStaffingSlots =
        prepared.demandMatrix.totalRequiredStaffingSlots;
    const filledStaffingSlots =
        state.primaryAssignmentCount + state.backupAssignmentCount;
    const unfilledStaffingSlots =
        Math.max(
            0,
            totalRequiredStaffingSlots - filledStaffingSlots
        );
    const coveragePercentage =
        totalRequiredStaffingSlots > 0
            ? (filledStaffingSlots / totalRequiredStaffingSlots) * 100
            : 100;
    const totalAssignedMinutes =
        [...state.monthlyWorkloadByEmployee.values()]
            .reduce((total, minutes) => total + minutes, 0);
    let workingEmployeeDays = 0;
    let weeklyOffEmployeeDays = 0;
    let leaveEmployeeDays = 0;
    let compOffEmployeeDays = 0;
    let unassignedEmployeeDays = 0;
    for (const rosterDay of rosterDays) {
        if (rosterDay.dayStatus === "WORKING") workingEmployeeDays++;
        else if (rosterDay.dayStatus === "WEEKLY_OFF") weeklyOffEmployeeDays++;
        else if (rosterDay.dayStatus === "LEAVE") leaveEmployeeDays++;
        else if (rosterDay.dayStatus === "COMP_OFF") compOffEmployeeDays++;
        else unassignedEmployeeDays++;
    }
    const employeesWithNoAssignments =
        prepared.context.employees.filter(employee =>
            (state.assignmentCountByEmployee.get(employee.id) ?? 0) === 0
        ).length;
    return {
        totalSchedulingDays: prepared.context.dates.length,
        totalEmployees: prepared.context.employees.length,
        totalBrandProcesses: prepared.context.brandProcesses.length,
        totalRosterDays: rosterDays.length,
        totalRequiredStaffingSlots,
        filledStaffingSlots,
        unfilledStaffingSlots,
        coveragePercentage:
            Number.isFinite(coveragePercentage)
                ? coveragePercentage
                : 100,
        totalRequiredWorkforceMinutes:
            prepared.demandMatrix.totalRequiredWorkforceMinutes,
        totalAssignedMinutes,
        primaryAssignmentCount: state.primaryAssignmentCount,
        backupAssignmentCount: state.backupAssignmentCount,
        workingEmployeeDays,
        weeklyOffEmployeeDays,
        leaveEmployeeDays,
        compOffEmployeeDays,
        unassignedEmployeeDays,
        preferredOffViolationCount: 0,
        hardConstraintViolationCount: 0,
        generationDurationMs,
        unknownBoundaryWindowCount:
            restPlanningMetrics.unknownBoundaryWindowCount,
        employeesWithNoAssignments,
        processesWithUnfilledDemand:
            new Set(unfilledDemands.map(item => item.brandProcessId)).size
    };
}
