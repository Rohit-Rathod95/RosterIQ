import type { GeneratedRosterAssignment, UnfilledDemand } from "../types/result.types.js";
import type { SchedulingState } from "../types/state.types.js";

export function schedulingEmployeeDateKey(employeeId: number, date: string): string {
    return `${employeeId}:${date}`;
}

export function processDateKey(brandProcessId: number, date: string): string {
    return `${brandProcessId}:${date}`;
}

export function createSchedulingState(
    historicalBoundaryDays?: ReadonlyMap<number, Set<string>>,
    followingBoundaryDays?: ReadonlyMap<number, Set<string>>
): SchedulingState {
    return {
        assignedMinutesByEmployeeDate: new Map(),
        assignmentsByEmployeeDate: new Map(),
        assignmentsByBrandProcessDate: new Map(),
        plannedRestDaysByEmployee: new Map(),
        monthlyWorkloadByEmployee: new Map(),
        workingDaysByEmployee: new Map(),
        occupiedIntervalsByEmployeeDate: new Map(),
        assignmentCountByEmployee: new Map(),
        assignmentCountByBrandProcess: new Map(),
        primaryAssignmentCount: 0,
        backupAssignmentCount: 0,
        historicalBoundaryDays: cloneEmployeeDateSetMap(historicalBoundaryDays),
        followingBoundaryDays: cloneEmployeeDateSetMap(followingBoundaryDays)
    };
}

function cloneEmployeeDateSetMap(
    source?: ReadonlyMap<number, Set<string>>
): ReadonlyMap<number, Set<string>> {
    const cloned = new Map<number, Set<string>>();
    if (source) {
        for (const [employeeId, dates] of source) {
            cloned.set(employeeId, new Set(dates));
        }
    }
    return cloned;
}

export function cloneSchedulingState(state: SchedulingState): SchedulingState {
    const cloned = createSchedulingState(
        state.historicalBoundaryDays,
        state.followingBoundaryDays
    );
    cloned.assignedMinutesByEmployeeDate =
        new Map(state.assignedMinutesByEmployeeDate);
    cloned.assignmentsByEmployeeDate =
        new Map([...state.assignmentsByEmployeeDate].map(([key, value]) =>
            [key, value.map(assignment => ({ ...assignment }))]
        ));
    cloned.assignmentsByBrandProcessDate =
        new Map([...state.assignmentsByBrandProcessDate].map(([key, value]) =>
            [key, value.map(assignment => ({ ...assignment }))]
        ));
    cloned.plannedRestDaysByEmployee =
        new Map([...state.plannedRestDaysByEmployee].map(([key, value]) =>
            [key, new Set(value)]
        ));
    cloned.monthlyWorkloadByEmployee =
        new Map(state.monthlyWorkloadByEmployee);
    cloned.workingDaysByEmployee =
        new Map([...state.workingDaysByEmployee].map(([key, value]) =>
            [key, new Set(value)]
        ));
    cloned.occupiedIntervalsByEmployeeDate =
        new Map([...state.occupiedIntervalsByEmployeeDate].map(([key, value]) =>
            [key, value.map(interval => ({ ...interval }))]
        ));
    cloned.assignmentCountByEmployee =
        new Map(state.assignmentCountByEmployee);
    cloned.assignmentCountByBrandProcess =
        new Map(state.assignmentCountByBrandProcess);
    cloned.primaryAssignmentCount = state.primaryAssignmentCount;
    cloned.backupAssignmentCount = state.backupAssignmentCount;
    return cloned;
}

export function getEmployeeAssignments(
    state: SchedulingState,
    employeeId: number,
    date?: string
): GeneratedRosterAssignment[] {
    if (date) {
        return [...(state.assignmentsByEmployeeDate.get(schedulingEmployeeDateKey(employeeId, date)) ?? [])];
    }
    const assignments: GeneratedRosterAssignment[] = [];
    for (const [key, value] of state.assignmentsByEmployeeDate) {
        if (key.startsWith(`${employeeId}:`)) assignments.push(...value);
    }
    return assignments;
}

export function getProcessAssignments(
    state: SchedulingState,
    brandProcessId: number,
    date?: string
): GeneratedRosterAssignment[] {
    if (date) {
        return [...(state.assignmentsByBrandProcessDate.get(processDateKey(brandProcessId, date)) ?? [])];
    }
    const assignments: GeneratedRosterAssignment[] = [];
    for (const [key, value] of state.assignmentsByBrandProcessDate) {
        if (key.startsWith(`${brandProcessId}:`)) assignments.push(...value);
    }
    return assignments;
}

export function getAssignedMinutes(
    state: SchedulingState,
    employeeId: number,
    date: string
): number {
    return state.assignedMinutesByEmployeeDate.get(schedulingEmployeeDateKey(employeeId, date)) ?? 0;
}

export function getRemainingCapacity(
    state: SchedulingState,
    employeeId: number,
    date: string,
    dailyCapacityMinutes: number
): number {
    return Math.max(0, dailyCapacityMinutes - getAssignedMinutes(state, employeeId, date));
}

export function getOccupiedIntervals(
    state: SchedulingState,
    employeeId: number,
    date: string
): Array<{ startTime: string; endTime: string }> {
    return [...(state.occupiedIntervalsByEmployeeDate.get(schedulingEmployeeDateKey(employeeId, date)) ?? [])];
}

export function isPlannedRestDay(
    state: SchedulingState,
    employeeId: number,
    date: string
): boolean {
    return state.plannedRestDaysByEmployee.get(employeeId)?.has(date) ?? false;
}

export function hasExistingProcessAssignment(
    state: SchedulingState,
    employeeId: number,
    brandProcessId: number,
    date: string
): boolean {
    return getEmployeeAssignments(state, employeeId, date).some(
        assignment => assignment.brandProcessId === brandProcessId
    );
}

export function getMonthlyAssignedMinutes(
    state: SchedulingState,
    employeeId: number
): number {
    return state.monthlyWorkloadByEmployee.get(employeeId) ?? 0;
}

export function addAssignment(
    state: SchedulingState,
    assignment: GeneratedRosterAssignment
): void {
    if (!Number.isInteger(assignment.assignedMinutes) || assignment.assignedMinutes <= 0) {
        throw new Error("Assigned minutes must be a positive integer");
    }
    if (hasExistingProcessAssignment(
        state,
        assignment.employeeId,
        assignment.brandProcessId,
        assignment.date
    )) {
        throw new Error("Duplicate employee, date and brand-process assignment");
    }

    const employeeKey = schedulingEmployeeDateKey(assignment.employeeId, assignment.date);
    const processKey = processDateKey(assignment.brandProcessId, assignment.date);

    const employeeAssignments =
        state.assignmentsByEmployeeDate.get(employeeKey) ?? [];
    employeeAssignments.push({ ...assignment });
    state.assignmentsByEmployeeDate.set(employeeKey, employeeAssignments);

    const processAssignments =
        state.assignmentsByBrandProcessDate.get(processKey) ?? [];
    processAssignments.push({ ...assignment });
    state.assignmentsByBrandProcessDate.set(processKey, processAssignments);

    state.assignedMinutesByEmployeeDate.set(
        employeeKey,
        getAssignedMinutes(state, assignment.employeeId, assignment.date)
            + assignment.assignedMinutes
    );
    state.monthlyWorkloadByEmployee.set(
        assignment.employeeId,
        getMonthlyAssignedMinutes(state, assignment.employeeId)
            + assignment.assignedMinutes
    );
    if (assignment.startTime && assignment.endTime) {
        const intervals =
            state.occupiedIntervalsByEmployeeDate.get(employeeKey) ?? [];
        intervals.push({
            startTime: assignment.startTime,
            endTime: assignment.endTime
        });
        intervals.sort((a, b) => a.startTime.localeCompare(b.startTime));
        state.occupiedIntervalsByEmployeeDate.set(employeeKey, intervals);
    }
    const workingDays =
        state.workingDaysByEmployee.get(assignment.employeeId) ?? new Set<string>();
    workingDays.add(assignment.date);
    state.workingDaysByEmployee.set(assignment.employeeId, workingDays);
    state.assignmentCountByEmployee.set(
        assignment.employeeId,
        (state.assignmentCountByEmployee.get(assignment.employeeId) ?? 0) + 1
    );
    state.assignmentCountByBrandProcess.set(
        assignment.brandProcessId,
        (state.assignmentCountByBrandProcess.get(assignment.brandProcessId) ?? 0) + 1
    );
    if (assignment.allocationType === "PRIMARY") {
        state.primaryAssignmentCount++;
    } else {
        state.backupAssignmentCount++;
    }
}

export function removeAssignment(
    state: SchedulingState,
    employeeId: number,
    brandProcessId: number,
    date: string
): boolean {
    const employeeKey = schedulingEmployeeDateKey(employeeId, date);
    const processKey = processDateKey(brandProcessId, date);
    const employeeAssignments =
        state.assignmentsByEmployeeDate.get(employeeKey) ?? [];
    const index = employeeAssignments.findIndex(
        assignment => assignment.brandProcessId === brandProcessId
    );
    if (index < 0) return false;
    const [removed] = employeeAssignments.splice(index, 1);
    if (employeeAssignments.length === 0) {
        state.assignmentsByEmployeeDate.delete(employeeKey);
    } else {
        state.assignmentsByEmployeeDate.set(employeeKey, employeeAssignments);
    }

    const processAssignments =
        state.assignmentsByBrandProcessDate.get(processKey) ?? [];
    const processIndex = processAssignments.findIndex(
        assignment => assignment.employeeId === employeeId
    );
    if (processIndex >= 0) processAssignments.splice(processIndex, 1);
    if (processAssignments.length === 0) {
        state.assignmentsByBrandProcessDate.delete(processKey);
    } else {
        state.assignmentsByBrandProcessDate.set(processKey, processAssignments);
    }

    state.assignedMinutesByEmployeeDate.set(
        employeeKey,
        Math.max(0, getAssignedMinutes(state, employeeId, date) - removed.assignedMinutes)
    );
    const remaining = getAssignedMinutes(state, employeeId, date);
    if (remaining === 0) state.assignedMinutesByEmployeeDate.delete(employeeKey);

    state.monthlyWorkloadByEmployee.set(
        employeeId,
        Math.max(
            0,
            getMonthlyAssignedMinutes(state, employeeId) - removed.assignedMinutes
        )
    );
    if (getEmployeeAssignments(state, employeeId, date).length === 0) {
        state.workingDaysByEmployee.get(employeeId)?.delete(date);
    }

    const intervals =
        state.occupiedIntervalsByEmployeeDate.get(employeeKey) ?? [];
    if (removed.startTime && removed.endTime) {
        const intervalIndex = intervals.findIndex(
            interval =>
                interval.startTime === removed.startTime
                && interval.endTime === removed.endTime
        );
        if (intervalIndex >= 0) intervals.splice(intervalIndex, 1);
    }
    if (intervals.length === 0) {
        state.occupiedIntervalsByEmployeeDate.delete(employeeKey);
    } else {
        state.occupiedIntervalsByEmployeeDate.set(employeeKey, intervals);
    }

    state.assignmentCountByEmployee.set(
        employeeId,
        Math.max(0, (state.assignmentCountByEmployee.get(employeeId) ?? 0) - 1)
    );
    state.assignmentCountByBrandProcess.set(
        brandProcessId,
        Math.max(0, (state.assignmentCountByBrandProcess.get(brandProcessId) ?? 0) - 1)
    );
    if (removed.allocationType === "PRIMARY") {
        state.primaryAssignmentCount = Math.max(0, state.primaryAssignmentCount - 1);
    } else {
        state.backupAssignmentCount = Math.max(0, state.backupAssignmentCount - 1);
    }
    return true;
}
