export interface GreedySchedulerConfig {
    primaryAllocationWeight: number;
    skillWeight: number;
    continuityWeight: number;
    fairnessWeight: number;
    weeklyOffPreferenceWeight: number;
    maximumAssignmentAttempts: number;
    maximumSchedulingIterations: number;
    collectDecisionTrace: boolean;
    maximumDiagnosticTraceEntries: number;
}

export interface EmployeeScoreFactors {
    primaryAllocationFactor: number;
    skillFactor: number;
    continuityFactor: number;
    fairnessFactor: number;
    weeklyOffPreferenceFactor: number;
}

export interface EmployeeScoreBreakdown {
    employeeId: number;
    brandProcessId: number;
    date: string;
    allocationType: "PRIMARY" | "BACKUP";
    factors: EmployeeScoreFactors;
    primaryAllocationContribution: number;
    skillContribution: number;
    continuityContribution: number;
    fairnessContribution: number;
    weeklyOffPreferenceContribution: number;
    finalScore: number;
}

export interface RankedSchedulingCandidate {
    employeeId: number;
    allocationType: "PRIMARY" | "BACKUP";
    skillLevel: number;
    dailyCapacityUsed: number;
    scoreBreakdown: EmployeeScoreBreakdown;
}

export interface CandidateRejection {
    employeeId: number;
    reasonCodes: string[];
}

export interface ProcessPriorityEvaluation {
    brandProcessId: number;
    date: string;
    requiredStaff: number;
    assignedStaff: number;
    remainingDemand: number;
    validCandidateCount: number;
    candidateSlack: number;
    brandPriority: number;
    workloadMinutes: number;
}
