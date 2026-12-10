import type { OperatingCalendar } from "../../types/scheduling.types.js";
import type {
    SchedulingContext,
    SchedulingBrandProcess
} from "./scheduler.types.js";
import type {
    AvailabilityBlocker,
    AvailabilityPreference,
    AvailabilityWarning
} from "../../types/scheduling.types.js";

export type DemandSource = "CLOSED_CALENDAR" | "SPECIFIC_DATE" | "DAY_OF_WEEK" | "DEFAULT";

export interface DailyDemand {
    brandProcessId: number;
    brandId: number;
    brandName: string;
    processId: number;
    processCode: string;
    brandPriority: number;
    date: string;
    dayOfWeek: number;
    isOpen: boolean;
    isPublicHoliday: boolean;
    effectiveOperatingCalendar: OperatingCalendar;
    requiredStaff: number;
    workloadMinutes: number;
    totalRequiredMinutes: number;
    windowStart: string | null;
    windowEnd: string | null;
    source: DemandSource;
}

export interface DemandMatrix {
    byBrandProcessAndDate: Map<number, Map<string, DailyDemand>>;
    byDate: Map<string, DailyDemand[]>;
    byBrandProcess: Map<number, DailyDemand[]>;
    openPositiveDemands: DailyDemand[];
    totalRequiredStaffingSlots: number;
    totalRequiredWorkforceMinutes: number;
}

export interface DailyEmployeeAvailability {
    employeeId: number;
    date: string;
    dayOfWeek: number;
    isAvailable: boolean;
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    hardBlockers: AvailabilityBlocker[];
    softPreferences: AvailabilityPreference[];
    warnings: AvailabilityWarning[];
    hasApprovedLeave: boolean;
    hasApprovedCompOff: boolean;
    hasFixedWeeklyOff: boolean;
    hasPreferredWeeklyOff: boolean;
    hasPendingLeave: boolean;
}

export interface AvailabilityMatrix {
    byEmployeeAndDate: Map<number, Map<string, DailyEmployeeAvailability>>;
    byDate: Map<string, DailyEmployeeAvailability[]>;
    byEmployee: Map<number, DailyEmployeeAvailability[]>;
    availableByDate: Map<string, number[]>;
    unavailableByDate: Map<string, number[]>;
}

export interface SchedulingCandidate {
    employeeId: number;
    employeeCode: string;
    fullName: string;
    employeePodId: number;
    brandProcessId: number;
    allocationType: "PRIMARY" | "BACKUP";
    skillLevel: number;
    dailyCapacityMinutes: number;
    hasPreferredWeeklyOff: boolean;
    hasPendingLeave: boolean;
}

export interface ExcludedCandidate {
    employeeId: number;
    reasonCodes: string[];
}

export interface DailyCandidatePool {
    brandProcessId: number;
    date: string;
    requiredStaff: number;
    candidates: SchedulingCandidate[];
    primaryCandidates: SchedulingCandidate[];
    backupCandidates: SchedulingCandidate[];
    totalCandidateCount: number;
    primaryCandidateCount: number;
    backupCandidateCount: number;
    excludedCandidates: ExcludedCandidate[];
    candidateSlack: number;
    potentialShortage: number;
}

export interface CandidateMatrix {
    byBrandProcessAndDate: Map<number, Map<string, DailyCandidatePool>>;
    byDate: Map<string, DailyCandidatePool[]>;
    byBrandProcess: Map<number, DailyCandidatePool[]>;
}

export interface MatrixPreparationWarning {
    code:
        | "NO_ELIGIBLE_CANDIDATES"
        | "STAFFING_SHORTAGE"
        | "MISSING_PARENT"
        | "INVALID_WORKLOAD"
        | "MISSING_HISTORY"
        | "EMPLOYEE_NO_ALLOCATIONS"
        | "WORKLOAD_EXCEEDS_ALL_CAPACITY";
    message: string;
    date?: string;
    brandProcessId?: number;
    employeeId?: number;
}

export interface PreparationMetrics {
    totalSchedulingDays: number;
    totalEmployees: number;
    totalBrandProcesses: number;
    totalDemandEntries: number;
    openProcessDays: number;
    closedProcessDays: number;
    zeroDemandOpenProcessDays: number;
    totalRequiredStaffingSlots: number;
    totalRequiredWorkforceMinutes: number;
    totalAvailabilityEntries: number;
    availableEmployeeDays: number;
    unavailableEmployeeDays: number;
    preferredOffEmployeeDays: number;
    pendingLeaveEmployeeDays: number;
    totalCandidatePools: number;
    candidatePoolsWithNoCandidates: number;
    candidatePoolsWithPotentialShortages: number;
    totalPotentialShortageSlots: number;
    preparationDurationMs: number;
}

export interface PreparedSchedulingContext {
    context: SchedulingContext;
    demandMatrix: DemandMatrix;
    availabilityMatrix: AvailabilityMatrix;
    candidateMatrix: CandidateMatrix;
    warnings: MatrixPreparationWarning[];
    metrics: PreparationMetrics;
}
