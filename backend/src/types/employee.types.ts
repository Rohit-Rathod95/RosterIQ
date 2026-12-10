import type { Pagination } from "./api.types.js";

export type EmployeeRole = "EMPLOYEE" | "POD_LEAD" | "MANAGER";

export interface EmployeePod {
    id: number;
    name: string;
}

export interface Employee {
    id: number;
    employeeCode: string;
    fullName: string;
    email: string;
    role: EmployeeRole;
    podId: number;
    podName: string;
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    isActive: boolean;
    createdAt: string;
}

export interface EmployeeSummary extends Employee {
    primaryAllocationCount: number;
    backupAllocationCount: number;
}

export interface EmployeeDetails extends EmployeeSummary {
    pod: EmployeePod;
}

export interface CreateEmployeeInput {
    employeeCode: string;
    fullName: string;
    email: string;
    podId: number;
    role: EmployeeRole;
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
}

export interface UpdateEmployeeInput {
    employeeCode?: string;
    fullName?: string;
    email?: string;
    podId?: number;
    role?: EmployeeRole;
    dailyCapacityMinutes?: number;
    weeklyRestDays?: number;
    maxConsecutiveWorkDays?: number;
}

export interface EmployeeListFilters {
    search?: string;
    podId?: number;
    role?: EmployeeRole;
    isActive: boolean;
    page: number;
    limit: number;
}

export interface EmployeeAllocation {
    allocationId: number;
    employeeId: number;
    brandProcessId: number;
    brandId: number;
    brandName: string;
    brandPodId: number;
    processId: number;
    processCode: string;
    processName: string;
    allocationType: "PRIMARY" | "BACKUP";
    skillLevel: number;
    workloadMinutes: number;
    isActive: boolean;
}

export interface EmployeeWeeklyOff {
    id: number;
    employeeId: number;
    dayOfWeek: number;
    dayName: "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";
    offType: "FIXED" | "PREFERRED";
    isActive: boolean;
}

export type LeaveType = "CASUAL_LEAVE" | "SICK_LEAVE" | "EARNED_LEAVE" | "COMP_OFF" | "OTHER";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface EmployeeLeave {
    id: number;
    employeeId: number;
    startDate: string;
    endDate: string;
    leaveType: LeaveType;
    status: LeaveStatus;
    reason: string | null;
    approvedBy: number | null;
    approvedAt: string | null;
    createdAt: string;
}

export interface EmployeeLeaveFilters {
    status?: LeaveStatus;
    leaveType?: LeaveType;
    fromDate?: string;
    toDate?: string;
}

export interface EmployeeAllocationFilters {
    allocationType?: "PRIMARY" | "BACKUP";
    isActive?: boolean;
}

export interface PaginatedEmployeeResponse {
    employees: EmployeeSummary[];
    pagination: Pagination;
}
