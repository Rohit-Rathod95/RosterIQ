import type { Pagination } from "./api.types.js";

export type AllocationType = "PRIMARY" | "BACKUP";

export interface EmployeeAllocation {
    id: number;
    employeeId: number;
    employeeCode: string;
    employeeName: string;
    employeePodId: number;
    employeePodName: string;
    brandProcessId: number;
    brandId: number;
    brandName: string;
    brandPodId: number;
    processId: number;
    processCode: string;
    processName: string;
    allocationType: AllocationType;
    skillLevel: number;
    isActive: boolean;
    createdAt: string;
}

export interface AllocationSummary extends EmployeeAllocation {}

export interface CreateAllocationInput {
    employeeId: number;
    brandProcessId: number;
    allocationType: AllocationType;
    skillLevel: number;
}

export interface UpdateAllocationInput {
    allocationType?: AllocationType;
    skillLevel?: number;
    isActive?: boolean;
}

export interface BulkCreateAllocationInput {
    allocations: CreateAllocationInput[];
}

export interface AllocationListFilters {
    employeeId?: number;
    brandId?: number;
    brandProcessId?: number;
    processId?: number;
    podId?: number;
    allocationType?: AllocationType;
    skillLevel?: number;
    isActive: boolean;
    search?: string;
    page: number;
    limit: number;
}

export interface AllocatedEmployee {
    allocationId: number;
    employeeId: number;
    employeeCode: string;
    fullName: string;
    podId: number;
    podName: string;
    role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    allocationType: AllocationType;
    skillLevel: number;
    employeeIsActive: boolean;
    allocationIsActive: boolean;
}

export interface EligibleEmployee {
    employeeId: number;
    employeeCode: string;
    fullName: string;
    podId: number;
    allocationType: AllocationType;
    skillLevel: number;
    dailyCapacityMinutes: number;
}

export interface EligibleEmployeesResponse {
    brandProcessId: number;
    requiredStaff: number;
    workloadMinutes: number;
    primaryCandidates: EligibleEmployee[];
    backupCandidates: EligibleEmployee[];
    totalEligibleEmployees: number;
    potentialStaffingShortage: number;
}

export interface PaginatedAllocationResponse {
    allocations: AllocationSummary[];
    pagination: Pagination;
}
