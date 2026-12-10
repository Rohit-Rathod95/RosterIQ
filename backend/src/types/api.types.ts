export interface ApiResponse<T> {
    success: boolean;
    message: string;
    data?: T;
    errors?: unknown;
}

export interface Pagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}