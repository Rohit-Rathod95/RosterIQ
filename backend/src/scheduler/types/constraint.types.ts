export type HardConstraintId =
    | "INACTIVE_EMPLOYEE"
    | "INACTIVE_POD"
    | "INACTIVE_PARENT_ENTITY"
    | "INELIGIBLE_ALLOCATION"
    | "APPROVED_LEAVE"
    | "APPROVED_COMP_OFF"
    | "FIXED_WEEKLY_OFF"
    | "DAILY_CAPACITY_EXCEEDED"
    | "SHIFT_OVERLAP"
    | "CLOSED_PROCESS"
    | "WEEKLY_REST_VIOLATION"
    | "MAX_CONSECUTIVE_WORK_DAYS"
    | "DUPLICATE_ASSIGNMENT";

export type SoftConstraintId =
    | "PREFERRED_WEEKLY_OFF"
    | "BACKUP_ALLOCATION"
    | "WORKLOAD_IMBALANCE"
    | "BRAND_CONTINUITY"
    | "PENDING_LEAVE_WARNING";

export interface ConstraintEvaluationResult {
    isValid: boolean;
    hardViolations: HardConstraintId[];
    softViolations: SoftConstraintId[];
    warnings: string[];
}

export interface ConstraintViolationDetail {
    code: HardConstraintId | SoftConstraintId | "UNKNOWN";
    message: string;
    employeeId: number;
    brandProcessId: number;
    date: string;
    details: Record<string, string | number | boolean | null>;
}

export interface DetailedConstraintEvaluationResult {
    isValid: boolean;
    hardViolations: ConstraintViolationDetail[];
    softViolations: ConstraintViolationDetail[];
    warnings: ConstraintViolationDetail[];
}
