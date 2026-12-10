import type { OperatingCalendar } from "../../types/scheduling.types.js";

export interface SchedulingRequest {
    month: number;
    year: number;
    generatedBy?: number;
    name?: string;
}

export interface SchedulingPod {
    id: number;
    name: string;
    isActive: boolean;
}

export interface SchedulingEmployee {
    id: number;
    employeeCode: string;
    fullName: string;
    podId: number;
    role: "EMPLOYEE" | "POD_LEAD" | "MANAGER";
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    isActive: boolean;
}

export interface SchedulingBrand {
    id: number;
    name: string;
    podId: number;
    operatingCalendar: OperatingCalendar;
    priority: number;
    isActive: boolean;
}

export interface SchedulingProcess {
    id: number;
    code: string;
    name: string;
    isActive: boolean;
}

export interface SchedulingBrandProcess {
    id: number;
    brandId: number;
    processId: number;
    minStaff: number;
    workloadMinutes: number;
    operatingCalendar: OperatingCalendar | null;
    windowStart: string | null;
    windowEnd: string | null;
    isActive: boolean;
}

export interface SchedulingAllocation {
    employeeId: number;
    brandProcessId: number;
    allocationType: "PRIMARY" | "BACKUP";
    skillLevel: number;
    isActive: boolean;
}

export interface SchedulingHoliday {
    id: number;
    holidayDate: string;
    name: string;
}

export interface SchedulingWeeklyOff {
    id: number;
    employeeId: number;
    dayOfWeek: number;
    offType: "FIXED" | "PREFERRED";
    isActive: boolean;
}

export interface SchedulingLeave {
    id: number;
    employeeId: number;
    startDate: string;
    endDate: string;
    leaveType: "CASUAL_LEAVE" | "SICK_LEAVE" | "EARNED_LEAVE" | "COMP_OFF" | "OTHER";
    status: "PENDING" | "APPROVED";
}

export interface SchedulingCoverageRequirement {
    id: number;
    brandProcessId: number;
    dayOfWeek: number | null;
    specificDate: string | null;
    minStaff: number;
    workloadMinutes: number | null;
}

export interface HistoricalRosterDay {
    rosterId: number;
    revision: number;
    employeeId: number;
    date: string;
    dayStatus: "WORKING" | "WEEKLY_OFF" | "LEAVE" | "COMP_OFF" | "HOLIDAY" | "UNASSIGNED";
    isLocked: boolean;
    assignmentCount: number;
}

export interface BoundaryContext {
    previousMonthStart: string;
    previousMonthEnd: string;
    followingMonthStart: string;
    followingMonthEnd: string;
    hasPreviousPublishedRoster: boolean;
    hasFollowingPublishedRoster: boolean;
    missingPreviousHistory: boolean;
    missingFollowingBoundary: boolean;
}

export interface SchedulingIndexes {
    employeesById: Map<number, SchedulingEmployee>;
    podsById: Map<number, SchedulingPod>;
    brandsById: Map<number, SchedulingBrand>;
    processesById: Map<number, SchedulingProcess>;
    brandProcessesById: Map<number, SchedulingBrandProcess>;
    allocationsByEmployeeId: Map<number, SchedulingAllocation[]>;
    allocationsByBrandProcessId: Map<number, SchedulingAllocation[]>;
    weeklyOffsByEmployeeId: Map<number, SchedulingWeeklyOff[]>;
    leavesByEmployeeId: Map<number, SchedulingLeave[]>;
    coverageRequirementsByBrandProcessId: Map<number, SchedulingCoverageRequirement[]>;
    holidayDates: Set<string>;
}

export interface SchedulingContext {
    month: number;
    year: number;
    startDate: string;
    endDate: string;
    dates: string[];
    pods: SchedulingPod[];
    employees: SchedulingEmployee[];
    brands: SchedulingBrand[];
    processes: SchedulingProcess[];
    brandProcesses: SchedulingBrandProcess[];
    allocations: SchedulingAllocation[];
    holidays: SchedulingHoliday[];
    weeklyOffs: SchedulingWeeklyOff[];
    leaves: SchedulingLeave[];
    coverageRequirements: SchedulingCoverageRequirement[];
    historicalRosterDays: HistoricalRosterDay[];
    followingRosterDays: HistoricalRosterDay[];
    boundaryContext: BoundaryContext;
    indexes: SchedulingIndexes;
}
