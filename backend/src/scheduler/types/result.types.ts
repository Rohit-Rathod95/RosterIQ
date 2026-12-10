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
}

export interface SchedulingWarning {
    code: string;
    message: string;
    date?: string;
    employeeId?: number;
    brandProcessId?: number;
}

export interface SchedulingMetrics {
    totalRequiredStaffingSlots: number;
    filledStaffingSlots: number;
    unfilledStaffingSlots: number;
    coveragePercentage: number;
    totalAssignedMinutes: number;
    primaryAssignmentCount: number;
    backupAssignmentCount: number;
    hardConstraintViolationCount: number;
    preferredOffViolationCount: number;
    generationDurationMs: number;
}

export interface SchedulingResult {
    rosterDays: GeneratedRosterDay[];
    assignments: GeneratedRosterAssignment[];
    unfilledDemand: UnfilledDemand[];
    warnings: SchedulingWarning[];
    metrics: SchedulingMetrics;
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
