export type WeeklyOffType = "FIXED" | "PREFERRED";

export interface EmployeeWeeklyOff {
    id: number;
    employeeId: number;
    dayOfWeek: number;
    dayName: "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";
    offType: WeeklyOffType;
    isActive: boolean;
}

export interface CreateWeeklyOffInput {
    dayOfWeek: number;
    offType: WeeklyOffType;
}

export interface UpdateWeeklyOffInput {
    dayOfWeek?: number;
    offType?: WeeklyOffType;
    isActive?: boolean;
}
