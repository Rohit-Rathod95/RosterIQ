import { AppError } from "../utils/AppError.js";
import { query } from "../utils/database.js";
import { getUtcDayOfWeek } from "../utils/date.js";
import type { OperatingCalendar, ResolvedDemand, DemandSource } from "../types/scheduling.types.js";

export interface PreloadedDemandConfig {
    brandProcessId: number;
    brandOperatingCalendar: OperatingCalendar;
    brandProcessCalendar: OperatingCalendar | null;
    defaultMinStaff: number;
    defaultWorkloadMinutes: number;
    windowStart: string | null;
    windowEnd: string | null;
    specificOverride?: { minStaff: number; workloadMinutes: number | null } | null;
    weekdayOverride?: { minStaff: number; workloadMinutes: number | null } | null;
    isPublicHoliday: boolean;
}

export function resolveDemand(config: PreloadedDemandConfig, date: string): ResolvedDemand {
    const effectiveCalendar = config.brandProcessCalendar ?? config.brandOperatingCalendar;
    const dayOfWeek = getUtcDayOfWeek(date);
    const isSunday = dayOfWeek === 0;
    let isOpen = true;
    if (effectiveCalendar === "EXCLUDE_HOLIDAYS" && config.isPublicHoliday) isOpen = false;
    if (effectiveCalendar === "EXCLUDE_SUNDAYS_HOLIDAYS"
        && (isSunday || config.isPublicHoliday)) isOpen = false;

    if (!isOpen) {
        return {
            brandProcessId: config.brandProcessId, date, dayOfWeek, isOpen: false,
            isPublicHoliday: config.isPublicHoliday,
            effectiveOperatingCalendar: effectiveCalendar,
            requiredStaff: 0, workloadMinutes: config.defaultWorkloadMinutes,
            totalRequiredMinutes: 0, source: "CLOSED_CALENDAR",
            windowStart: config.windowStart, windowEnd: config.windowEnd
        };
    }

    let requiredStaff = config.defaultMinStaff;
    let workloadMinutes = config.defaultWorkloadMinutes;
    let source: DemandSource = "DEFAULT";
    if (config.weekdayOverride) {
        requiredStaff = config.weekdayOverride.minStaff;
        workloadMinutes = config.weekdayOverride.workloadMinutes ?? config.defaultWorkloadMinutes;
        source = "DAY_OF_WEEK";
    }
    if (config.specificOverride) {
        requiredStaff = config.specificOverride.minStaff;
        workloadMinutes = config.specificOverride.workloadMinutes ?? config.defaultWorkloadMinutes;
        source = "SPECIFIC_DATE";
    }
    return {
        brandProcessId: config.brandProcessId, date, dayOfWeek, isOpen: true,
        isPublicHoliday: config.isPublicHoliday,
        effectiveOperatingCalendar: effectiveCalendar,
        requiredStaff, workloadMinutes,
        totalRequiredMinutes: requiredStaff * workloadMinutes,
        source, windowStart: config.windowStart, windowEnd: config.windowEnd
    };
}

export async function getResolvedDemand(brandProcessId: number, date: string): Promise<ResolvedDemand> {
    const base = await query<{
        bp_is_active: boolean; brand_is_active: boolean; process_is_active: boolean;
        brand_operating_calendar: OperatingCalendar;
        bp_operating_calendar: OperatingCalendar | null;
        min_staff: number; workload_minutes: number;
        window_start: string | null; window_end: string | null;
        is_holiday: boolean;
    }>(`
        SELECT bp.is_active AS bp_is_active, b.is_active AS brand_is_active,
               pr.is_active AS process_is_active,
               b.operating_calendar AS brand_operating_calendar,
               bp.operating_calendar AS bp_operating_calendar,
               bp.min_staff, bp.workload_minutes,
               bp.window_start::text AS window_start, bp.window_end::text AS window_end,
               EXISTS (
                   SELECT 1 FROM rosteriq.public_holidays h
                   WHERE h.holiday_date = $2::date
               ) AS is_holiday
        FROM rosteriq.brand_processes bp
        JOIN rosteriq.brands b ON b.id = bp.brand_id
        JOIN rosteriq.processes pr ON pr.id = bp.process_id
        WHERE bp.id = $1
    `, [brandProcessId, date]);
    const row = base.rows[0];
    if (!row) throw new AppError("Brand-process configuration not found", 404);
    if (!row.bp_is_active) throw new AppError("Brand-process configuration is inactive", 409);
    if (!row.brand_is_active) throw new AppError("Parent brand is inactive", 409);
    if (!row.process_is_active) throw new AppError("Parent process is inactive", 409);

    const dayOfWeek = getUtcDayOfWeek(date);
    const overrides = await query<{
        day_of_week: number | null; specific_date: string | null;
        min_staff: number; workload_minutes: number | null;
    }>(`
        SELECT day_of_week, specific_date::text AS specific_date, min_staff, workload_minutes
        FROM rosteriq.coverage_requirements
        WHERE brand_process_id = $1
          AND (specific_date = $2::date OR day_of_week = $3)
    `, [brandProcessId, date, dayOfWeek]);
    let specificOverride: { minStaff: number; workloadMinutes: number | null } | null = null;
    let weekdayOverride: { minStaff: number; workloadMinutes: number | null } | null = null;
    for (const override of overrides.rows) {
        if (override.specific_date === date) {
            specificOverride = { minStaff: override.min_staff, workloadMinutes: override.workload_minutes };
        } else if (override.day_of_week === dayOfWeek) {
            weekdayOverride = { minStaff: override.min_staff, workloadMinutes: override.workload_minutes };
        }
    }
    return resolveDemand({
        brandProcessId,
        brandOperatingCalendar: row.brand_operating_calendar,
        brandProcessCalendar: row.bp_operating_calendar,
        defaultMinStaff: row.min_staff,
        defaultWorkloadMinutes: row.workload_minutes,
        windowStart: row.window_start,
        windowEnd: row.window_end,
        specificOverride,
        weekdayOverride,
        isPublicHoliday: row.is_holiday
    }, date);
}
