import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type { GreedySchedulerConfig, EmployeeScoreBreakdown, EmployeeScoreFactors } from "../types/scoring.types.js";

function clamp(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(1, value));
}

function recentContinuityFactor(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    employeeId: number,
    brandProcessId: number,
    date: string
): number {
    const target = prepared.context.indexes.brandProcessesById.get(brandProcessId);
    if (!target) return 0;
    const previousAssignments: Array<{ brandProcessId: number; date: string }> = [];
    for (const [key, assignments] of state.assignmentsByEmployeeDate) {
        if (!key.startsWith(`${employeeId}:`)) continue;
        for (const assignment of assignments) {
            if (assignment.date < date) {
                previousAssignments.push({
                    brandProcessId: assignment.brandProcessId,
                    date: assignment.date
                });
            }
        }
    }
    previousAssignments.sort((a, b) => b.date.localeCompare(a.date));
    for (const assignment of previousAssignments.slice(0, 14)) {
        if (assignment.brandProcessId === brandProcessId) return 1;
    }
    for (const assignment of previousAssignments.slice(0, 14)) {
        const other = prepared.context.indexes.brandProcessesById.get(assignment.brandProcessId);
        if (other?.brandId === target.brandId) return 0.5;
    }
    return 0;
}

function elapsedAvailableCapacity(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    employeeId: number,
    date: string,
    dailyCapacity: number
): number {
    let capacity = 0;
    for (const currentDate of prepared.context.dates) {
        if (currentDate > date) break;
        const availability =
            prepared.availabilityMatrix.byEmployeeAndDate
                .get(employeeId)?.get(currentDate);
        if (availability?.isAvailable
            && !state.plannedRestDaysByEmployee.get(employeeId)?.has(currentDate)) {
            capacity += dailyCapacity;
        }
    }
    return capacity;
}

export function scoreEmployeeCandidate(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    config: GreedySchedulerConfig,
    employeeId: number,
    brandProcessId: number,
    date: string,
    allocationType: "PRIMARY" | "BACKUP",
    skillLevel: number
): EmployeeScoreBreakdown {
    const employee = prepared.context.indexes.employeesById.get(employeeId);
    const primaryAllocationFactor = allocationType === "PRIMARY" ? 1 : 0;
    const skillFactor = clamp(skillLevel / 5);
    const continuityFactor = recentContinuityFactor(
        prepared,
        state,
        employeeId,
        brandProcessId,
        date
    );

    const assignedMinutes =
        state.monthlyWorkloadByEmployee.get(employeeId) ?? 0;
    const availableCapacity = employee
        ? elapsedAvailableCapacity(
            prepared,
            state,
            employeeId,
            date,
            employee.dailyCapacityMinutes
        )
        : 0;
    const utilisation =
        availableCapacity > 0
            ? assignedMinutes / availableCapacity
            : 0;
    const fairnessFactor = clamp(1 - utilisation);

    const availability =
        prepared.availabilityMatrix.byEmployeeAndDate
            .get(employeeId)?.get(date);
    const weeklyOffPreferenceFactor =
        availability?.hasPreferredWeeklyOff ? 0 : 1;

    const factors: EmployeeScoreFactors = {
        primaryAllocationFactor,
        skillFactor,
        continuityFactor,
        fairnessFactor,
        weeklyOffPreferenceFactor
    };
    const totalWeight =
        config.primaryAllocationWeight
        + config.skillWeight
        + config.continuityWeight
        + config.fairnessWeight
        + config.weeklyOffPreferenceWeight;
    const primaryAllocationContribution =
        totalWeight > 0
            ? config.primaryAllocationWeight * primaryAllocationFactor / totalWeight * 100
            : 0;
    const skillContribution =
        totalWeight > 0
            ? config.skillWeight * skillFactor / totalWeight * 100
            : 0;
    const continuityContribution =
        totalWeight > 0
            ? config.continuityWeight * continuityFactor / totalWeight * 100
            : 0;
    const fairnessContribution =
        totalWeight > 0
            ? config.fairnessWeight * fairnessFactor / totalWeight * 100
            : 0;
    const weeklyOffPreferenceContribution =
        totalWeight > 0
            ? config.weeklyOffPreferenceWeight * weeklyOffPreferenceFactor / totalWeight * 100
            : 0;
    const finalScore =
        primaryAllocationContribution
        + skillContribution
        + continuityContribution
        + fairnessContribution
        + weeklyOffPreferenceContribution;
    return {
        employeeId,
        brandProcessId,
        date,
        allocationType,
        factors,
        primaryAllocationContribution,
        skillContribution,
        continuityContribution,
        fairnessContribution,
        weeklyOffPreferenceContribution,
        finalScore: clamp(finalScore)
    };
}
