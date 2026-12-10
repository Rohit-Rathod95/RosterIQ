export interface GeneratedRosterDay {
    employeeId: number;
    date: string;
    dayStatus: "WORKING" | "WEEKLY_OFF" | "LEAVE" | "COMP_OFF" | "HOLIDAY" | "UNASSIGNED";
    isLocked: boolean;
}

export interface GeneratedRosterAssignment {
    employeeId: number;
    brandProcessId: number;
    date: string;
    assignedMinutes: number;
    startTime: string | null;
    endTime: string | null;
    allocationType: "PRIMARY" | "BACKUP";
    assignmentSource: "GENERATED" | "MANUAL" | "REPAIR";
}

export interface UnfilledDemand {
    brandProcessId: number;
    date: string;
    requiredStaff: number;
    assignedStaff: number;
    missingStaff: number;
    reasonCodes: string[];
    brandId?: number;
    processId?: number;
    initialCandidateCount?: number;
    remainingValidCandidateCount?: number;
    rejectionReasonCounts?: Record<string, number>;
}

export interface SchedulingWarning {
    code: string;
    message: string;
    date?: string;
    employeeId?: number;
    brandProcessId?: number;
}

export interface SchedulingMetrics {
    totalSchedulingDays?: number;
    totalEmployees?: number;
    totalBrandProcesses?: number;
    totalRosterDays?: number;
    totalRequiredStaffingSlots: number;
    filledStaffingSlots: number;
    unfilledStaffingSlots: number;
    coveragePercentage: number;
    totalRequiredWorkforceMinutes?: number;
    totalAssignedMinutes: number;
    primaryAssignmentCount: number;
    backupAssignmentCount: number;
    workingEmployeeDays?: number;
    weeklyOffEmployeeDays?: number;
    leaveEmployeeDays?: number;
    compOffEmployeeDays?: number;
    unassignedEmployeeDays?: number;
    hardConstraintViolationCount: number;
    preferredOffViolationCount: number;
    generationDurationMs: number;
    unknownBoundaryWindowCount?: number;
    employeesWithNoAssignments?: number;
    processesWithUnfilledDemand?: number;
}

export interface SchedulingResult {
    month?: number;
    year?: number;
    generationMethod?: "GREEDY";
    generationStatus?: "COMPLETE_COVERAGE" | "PARTIAL_COVERAGE" | "INVALID_RESULT" | "INTERRUPTED";
    rosterDays: GeneratedRosterDay[];
    assignments: GeneratedRosterAssignment[];
    unfilledDemand: UnfilledDemand[];
    warnings: SchedulingWarning[];
    metrics: SchedulingMetrics;
    unfilledDemands?: UnfilledDemand[];
    validationSummary?: {
        isValid: boolean;
        violations: ConstraintViolationSummary[];
        unknownBoundaryCompliant: boolean;
    };
    employeeWorkloadMetrics?: EmployeeWorkloadMetric[];
    restPlanningMetrics?: import("./rest.types.js").RestPlanningMetrics;
    decisionTraces?: GreedyDecisionTrace[];
}

export interface ConstraintViolationSummary {
    code: string;
    message: string;
    employeeId?: number;
    brandProcessId?: number;
    date?: string;
}

export interface EmployeeWorkloadMetric {
    employeeId: number;
    assignedMinutes: number;
    availableCapacityMinutes: number;
    utilisationPercentage: number;
    workingDays: number;
    assignmentCount: number;
    primaryAssignments: number;
    backupAssignments: number;
    preferredOffViolations: number;
}

export interface GreedyDecisionTrace {
    date: string;
    brandProcessId: number;
    remainingDemand: number;
    candidateSlack: number;
    selectedEmployeeId: number | null;
    allocationType: "PRIMARY" | "BACKUP" | null;
    scoreBreakdown: Record<string, number> | null;
    rejectedCandidateReasonCounts: Record<string, number>;
    assignmentInterval: { startTime: string; endTime: string } | null;
}

export interface ProposedAssignment {
    employeeId: number;
    brandProcessId: number;
    date: string;
    assignedMinutes: number;
    startTime: string | null;
    endTime: string | null;
    allocationType: "PRIMARY" | "BACKUP";
    assignmentSource: "GENERATED" | "MANUAL" | "REPAIR";
}
