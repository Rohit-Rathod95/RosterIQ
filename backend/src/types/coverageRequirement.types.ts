export interface CoverageRequirement {
    id: number;
    brandProcessId: number;
    dayOfWeek: number | null;
    specificDate: string | null;
    minStaff: number;
    workloadMinutes: number | null;
    createdAt: string;
}

export interface CreateCoverageRequirementInput {
    dayOfWeek?: number;
    specificDate?: string;
    minStaff: number;
    workloadMinutes?: number | null;
}

export interface UpdateCoverageRequirementInput {
    dayOfWeek?: number | null;
    specificDate?: string | null;
    minStaff?: number;
    workloadMinutes?: number | null;
}
