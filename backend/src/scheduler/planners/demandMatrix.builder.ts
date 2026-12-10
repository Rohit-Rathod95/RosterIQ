import type { SchedulingContext, SchedulingCoverageRequirement } from "../types/scheduler.types.js";
import type { DailyDemand, DemandMatrix } from "../types/matrix.types.js";
import type { OperatingCalendar } from "../../types/scheduling.types.js";
import { getUtcDayOfWeek } from "../../utils/date.js";

export function buildDemandMatrix(context: SchedulingContext): DemandMatrix {
    const byBrandProcessAndDate = new Map<number, Map<string, DailyDemand>>();
    const byDate = new Map<string, DailyDemand[]>();
    const byBrandProcess = new Map<number, DailyDemand[]>();
    const openPositiveDemands: DailyDemand[] = [];
    let totalRequiredStaffingSlots = 0;
    let totalRequiredWorkforceMinutes = 0;

    for (const brandProcess of context.brandProcesses) {
        if (!brandProcess.isActive) continue;
        const brand = context.indexes.brandsById.get(brandProcess.brandId);
        const process = context.indexes.processesById.get(brandProcess.processId);
        if (!brand?.isActive || !process?.isActive) continue;

        const effectiveCalendar: OperatingCalendar =
            brandProcess.operatingCalendar ?? brand.operatingCalendar;
        const overrides =
            context.indexes.coverageRequirementsByBrandProcessId.get(brandProcess.id) ?? [];
        const processDemands = new Map<string, DailyDemand>();

        for (const date of context.dates) {
            const dayOfWeek = getUtcDayOfWeek(date);
            const isPublicHoliday = context.indexes.holidayDates.has(date);

            let isOpen = true;
            if (effectiveCalendar === "EXCLUDE_HOLIDAYS" && isPublicHoliday) {
                isOpen = false;
            }
            if (effectiveCalendar === "EXCLUDE_SUNDAYS_HOLIDAYS"
                && (dayOfWeek === 0 || isPublicHoliday)) {
                isOpen = false;
            }

            let requiredStaff = 0;
            let workloadMinutes = brandProcess.workloadMinutes;
            let source: DailyDemand["source"] = "CLOSED_CALENDAR";

            if (isOpen) {
                const weekdayOverride = overrides.find(
                    (override: SchedulingCoverageRequirement) =>
                        override.dayOfWeek === dayOfWeek
                        && override.specificDate === null
                );
                const specificOverride = overrides.find(
                    (override: SchedulingCoverageRequirement) =>
                        override.specificDate === date
                );

                requiredStaff = brandProcess.minStaff;
                workloadMinutes = brandProcess.workloadMinutes;
                source = "DEFAULT";

                if (weekdayOverride) {
                    requiredStaff = weekdayOverride.minStaff;
                    workloadMinutes =
                        weekdayOverride.workloadMinutes ?? brandProcess.workloadMinutes;
                    source = "DAY_OF_WEEK";
                }
                if (specificOverride) {
                    requiredStaff = specificOverride.minStaff;
                    workloadMinutes =
                        specificOverride.workloadMinutes ?? brandProcess.workloadMinutes;
                    source = "SPECIFIC_DATE";
                }
            }

            const totalRequiredMinutes =
                isOpen ? requiredStaff * workloadMinutes : 0;
            const dailyDemand: DailyDemand = {
                brandProcessId: brandProcess.id,
                brandId: brand.id,
                brandName: brand.name,
                processId: process.id,
                processCode: process.code,
                brandPriority: brand.priority,
                date,
                dayOfWeek,
                isOpen,
                isPublicHoliday,
                effectiveOperatingCalendar: effectiveCalendar,
                requiredStaff,
                workloadMinutes,
                totalRequiredMinutes,
                windowStart: brandProcess.windowStart,
                windowEnd: brandProcess.windowEnd,
                source
            };

            processDemands.set(date, dailyDemand);
            const dateDemands = byDate.get(date) ?? [];
            dateDemands.push(dailyDemand);
            byDate.set(date, dateDemands);
            const processDemandsList = byBrandProcess.get(brandProcess.id) ?? [];
            processDemandsList.push(dailyDemand);
            byBrandProcess.set(brandProcess.id, processDemandsList);

            if (isOpen && requiredStaff > 0) {
                openPositiveDemands.push(dailyDemand);
                totalRequiredStaffingSlots += requiredStaff;
                totalRequiredWorkforceMinutes += totalRequiredMinutes;
            }
        }

        byBrandProcessAndDate.set(brandProcess.id, processDemands);
    }

    return {
        byBrandProcessAndDate,
        byDate,
        byBrandProcess,
        openPositiveDemands,
        totalRequiredStaffingSlots,
        totalRequiredWorkforceMinutes
    };
}
