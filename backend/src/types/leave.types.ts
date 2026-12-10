import type { LeaveStatus, LeaveType } from "./scheduling.types.js";

export interface EmployeeLeave {
    id: number;
    employeeId: number;
    employeeCode: string;
    employeeName: string;
    podId: number;
    startDate: string;
    endDate: string;
    leaveType: LeaveType;
    status: LeaveStatus;
    reason: string | null;
    approvedBy: number | null;
    approvedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface CreateLeaveInput {
    employeeId: number;
    startDate: string;
    endDate: string;
    leaveType: LeaveType;
    reason?: string | null;
}

export interface UpdateLeaveInput {
    startDate?: string;
    endDate?: string;
    leaveType?: LeaveType;
    reason?: string | null;
}

export interface LeaveListFilters {
    employeeId?: number;
    podId?: number;
    leaveType?: LeaveType;
    status?: LeaveStatus;
    fromDate?: string;
    toDate?: string;
    page: number;
    limit: number;
}

export interface LeaveImpactSummary {
    leaveId: number;
    status: LeaveStatus;
    affectedRosterCount: number;
    affectedAssignmentCount: number;
    conflictCount: number;
    rosters: Array<{
        rosterId: number;
        revision: number;
        affectedDates: string[];
    }>;
}
