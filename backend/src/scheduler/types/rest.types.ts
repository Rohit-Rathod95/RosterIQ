export type RestDaySource =
    | "FIXED_WEEKLY_OFF"
    | "FLEXIBLE_WEEKLY_REST"
    | "APPROVED_LEAVE"
    | "APPROVED_COMP_OFF"
    | "HISTORICAL_NON_WORKING_DAY";

export interface PlannedRestDay {
    employeeId: number;
    date: string;
    source: RestDaySource;
    isMandatory: boolean;
    reasonCodes: string[];
    estimatedStaffingImpact: number;
}

export interface EmployeeRestPlan {
    employeeId: number;
    plannedRestDays: PlannedRestDay[];
    preferredOffDaysHonoured: number;
    unresolvedWindowCount: number;
}

export interface RestPlanningWarning {
    code:
        | "MISSING_BOUNDARY_HISTORY"
        | "IMMUTABLE_BOUNDARY_CONFLICT"
        | "UNRESOLVED_REST_REQUIREMENT"
        | "STAFFING_SHORTAGE";
    message: string;
    employeeId?: number;
    date?: string;
}

export interface RestPlanningMetrics {
    totalEmployees: number;
    totalFixedRestDays: number;
    totalFlexibleRestDays: number;
    totalApprovedLeaveDays: number;
    totalApprovedCompOffDays: number;
    employeesWithAdditionalRestRequirements: number;
    employeesWithUnresolvedRestRequirements: number;
    preferredOffDaysHonoured: number;
    candidatePoolsAffectedByRest: number;
    additionalPotentialShortageSlots: number;
    unknownBoundaryWindowCount: number;
    planningDurationMs: number;
}

export interface RestPlanningResult {
    plans: EmployeeRestPlan[];
    warnings: RestPlanningWarning[];
    metrics: RestPlanningMetrics;
}
