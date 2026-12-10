import type { Pagination } from "./api.types.js";

export interface Process {
    id: number;
    code: string;
    name: string;
    description: string | null;
    isActive: boolean;
}

export interface ProcessSummary extends Process {
    activeBrandCount: number;
}

export interface CreateProcessInput {
    code: string;
    name: string;
    description?: string | null;
}

export interface UpdateProcessInput {
    code?: string;
    name?: string;
    description?: string | null;
}

export interface ProcessListFilters {
    search?: string;
    isActive: boolean;
    page: number;
    limit: number;
}

export interface PaginatedProcessResponse {
    processes: ProcessSummary[];
    pagination: Pagination;
}
