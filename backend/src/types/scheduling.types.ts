export type OperatingCalendar = "ALL_DAYS" | "EXCLUDE_HOLIDAYS" | "EXCLUDE_SUNDAYS_HOLIDAYS";
export type LeaveType = "CASUAL_LEAVE" | "SICK_LEAVE" | "EARNED_LEAVE" | "COMP_OFF" | "OTHER";
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type DemandSource = "CLOSED_CALENDAR" | "SPECIFIC_DATE" | "DAY_OF_WEEK" | "DEFAULT";

export type AvailabilityBlocker =
    | "INACTIVE_EMPLOYEE"
    | "INACTIVE_POD"
    | "APPROVED_LEAVE"
    | "APPROVED_COMP_OFF"
    | "FIXED_WEEKLY_OFF";

export type AvailabilityPreference = "PREFERRED_WEEKLY_OFF";
export type AvailabilityWarning = "PENDING_LEAVE";

export interface ResolvedDemand {
    brandProcessId: number;
    date: string;
    dayOfWeek: number;
    isOpen: boolean;
    isPublicHoliday: boolean;
    effectiveOperatingCalendar: OperatingCalendar;
    requiredStaff: number;
    workloadMinutes: number;
    totalRequiredMinutes: number;
    source: DemandSource;
    windowStart: string | null;
    windowEnd: string | null;
}

export interface EmployeeAvailability {
    employeeId: number;
    date: string;
    dayOfWeek: number;
    isAvailable: boolean;
    dailyCapacityMinutes: number;
    weeklyRestDays: number;
    maxConsecutiveWorkDays: number;
    hardBlockers: AvailabilityBlocker[];
    softPreferences: AvailabilityPreference[];
    warnings: AvailabilityWarning[];
}
