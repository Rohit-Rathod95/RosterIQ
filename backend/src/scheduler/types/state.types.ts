import type { GeneratedRosterAssignment } from "./result.types.js";

export interface MutableSchedulingState {
    assignedMinutesByEmployeeDate: Map<string, number>;
    assignmentsByEmployeeDate: Map<string, GeneratedRosterAssignment[]>;
    assignmentsByBrandProcessDate: Map<string, GeneratedRosterAssignment[]>;
    plannedWeeklyRestDays: Map<number, Set<string>>;
    monthlyWorkloadByEmployee: Map<number, number>;
    consecutiveWorkingDaysByEmployee: Map<number, number>;
    existingIntervalsByEmployeeDate: Map<string, Array<{ startTime: string; endTime: string }>>;
    unfilledDemand: import("./result.types.js").UnfilledDemand[];
}
