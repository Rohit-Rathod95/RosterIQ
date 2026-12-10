import type { Pagination } from "./api.types.js";

export interface Pod {
    id: number;
    name: string;
    description: string | null;
    isActive: boolean;
    createdAt: string;
}

export interface PodLead {
    id: number;
    employeeCode: string;
    fullName: string;
    email: string;
    role: "POD_LEAD";
}

export interface PodSummary extends Pod {
    activeEmployeeCount: number;
    activeBrandCount: number;
    podLead: PodLead | null;
}

export interface CreatePodInput {
    name: string;
    description?: string | null;
}

export interface UpdatePodInput {
    name?: string;
    description?: string | null;
}

export interface PodListFilters {
    search?: string;
    isActive: boolean;
    page: number;
    limit: number;
}

export interface PodEmployee {
    id: number;
    employeeCode: string;
    fullName: string;
    email: string;
    role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkingDays: number;
    isActive: boolean;
}

export interface PodBrand {
    id: number;
    name: string;
    description: string | null;
    operatingCalendar: "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";
    priority: number;
    isActive: boolean;
    activeProcessCount: number;
}

export interface PaginatedPodResponse {
    pods: PodSummary[];
    pagination: Pagination;
}
