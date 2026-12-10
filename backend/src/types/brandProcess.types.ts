import type { OperatingCalendar } from "./brand.types.js";

export interface BrandProcess {
    id: number;
    brandId: number;
    brandName: string;
    processId: number;
    processCode: string;
    processName: string;
    minStaff: number;
    workloadMinutes: number;
    operatingCalendar: OperatingCalendar | null;
    effectiveOperatingCalendar: OperatingCalendar;
    windowStart: string | null;
    windowEnd: string | null;
    isActive: boolean;
    primaryEmployeeCount: number;
    backupEmployeeCount: number;
}

export interface CreateBrandProcessInput {
    processId: number;
    minStaff: number;
    workloadMinutes: number;
    operatingCalendar: OperatingCalendar | null;
    windowStart: string | null;
    windowEnd: string | null;
}

export interface UpdateBrandProcessInput {
    minStaff?: number;
    workloadMinutes?: number;
    operatingCalendar?: OperatingCalendar | null;
    windowStart?: string | null;
    windowEnd?: string | null;
}
