import type { Pagination } from "./api.types.js";

export type OperatingCalendar = "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";

export interface Brand {
    id: number;
    name: string;
    description: string | null;
    podId: number;
    podName: string;
    operatingCalendar: OperatingCalendar;
    priority: number;
    isActive: boolean;
    createdAt: string;
}

export interface BrandSummary extends Brand {
    activeProcessCount: number;
    primaryEmployeeCount: number;
    backupEmployeeCount: number;
}

export interface BrandDetails extends BrandSummary {
    pod: { id: number; name: string };
}

export interface CreateBrandInput {
    name: string;
    description?: string | null;
    podId: number;
    operatingCalendar: OperatingCalendar;
    priority: number;
}

export interface UpdateBrandInput {
    name?: string;
    description?: string | null;
    podId?: number;
    operatingCalendar?: OperatingCalendar;
    priority?: number;
}

export interface BrandListFilters {
    search?: string;
    podId?: number;
    operatingCalendar?: OperatingCalendar;
    priority?: number;
    isActive: boolean;
    page: number;
    limit: number;
}

export interface BrandAllocation {
    allocationId: number;
    brandProcessId: number;
    processCode: string;
    processName: string;
    allocationType: "PRIMARY" | "BACKUP";
    skillLevel: number;
    isActive: boolean;
}

export interface BrandEmployee {
    employeeId: number;
    employeeCode: string;
    fullName: string;
    employeePodId: number;
    employeePodName: string;
    employeeRole: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    isActive: boolean;
    allocations: BrandAllocation[];
}

export interface BrandEmployeeFilters {
    allocationType?: "PRIMARY" | "BACKUP";
    employeeIsActive?: boolean;
    allocationIsActive?: boolean;
}

export interface PaginatedBrandResponse {
    brands: BrandSummary[];
    pagination: Pagination;
}
