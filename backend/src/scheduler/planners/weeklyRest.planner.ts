import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type {
    EmployeeRestPlan,
    PlannedRestDay,
    RestPlanningResult
} from "../types/rest.types.js";
import { enumerateRollingWindows, countConfirmedRestDates } from "../utils/rest.utils.js";
import { addDays } from "../../utils/date.js";

export function planWeeklyRest(
    preparedContext: PreparedSchedulingContext
): RestPlanningResult {
    const startedAt = Date.now();
    const context = preparedContext.context;
    const plans: EmployeeRestPlan[] = [];
    const warnings: RestPlanningResult["warnings"] = [];
    let totalFixedRestDays = 0;
    let totalFlexibleRestDays = 0;
    let totalApprovedLeaveDays = 0;
    let totalApprovedCompOffDays = 0;
    let employeesWithAdditionalRestRequirements = 0;
    let employeesWithUnresolvedRestRequirements = 0;
    let preferredOffDaysHonoured = 0;
    let candidatePoolsAffectedByRest = 0;
    let additionalPotentialShortageSlots = 0;

    if (context.boundaryContext.missingPreviousHistory
        || context.boundaryContext.missingFollowingBoundary) {
        warnings.push({
            code: "MISSING_BOUNDARY_HISTORY",
            message: "One or both published-roster boundary windows are missing; rest compliance is not fully established"
        });
    }

    const windows = enumerateRollingWindows(context.startDate, context.endDate);

    for (const employee of context.employees) {
        const restDates = new Set<string>();
        const restReasons = new Map<string, string[]>();
        const weeklyOffs =
            context.indexes.weeklyOffsByEmployeeId.get(employee.id) ?? [];

        for (const weeklyOff of weeklyOffs) {
            if (!weeklyOff.isActive) continue;
            for (const date of context.dates) {
                if (new Date(`${date}T00:00:00Z`).getUTCDay() === weeklyOff.dayOfWeek) {
                    if (weeklyOff.offType === "FIXED") {
                        restDates.add(date);
                        restReasons.set(date, ["FIXED_WEEKLY_OFF"]);
                        totalFixedRestDays++;
                    }
                }
            }
        }

        const leaves =
            context.indexes.leavesByEmployeeId.get(employee.id) ?? [];
        for (const leave of leaves) {
            if (leave.status !== "APPROVED") continue;
            let date = leave.startDate;
            while (date <= leave.endDate) {
                if (date >= context.startDate && date <= context.endDate) {
                    restDates.add(date);
                    const reason = leave.leaveType === "COMP_OFF"
                        ? "APPROVED_COMP_OFF"
                        : "APPROVED_LEAVE";
                    restReasons.set(date, [
                        ...(restReasons.get(date) ?? []),
                        reason
                    ]);
                    if (leave.leaveType === "COMP_OFF") totalApprovedCompOffDays++;
                    else totalApprovedLeaveDays++;
                }
                date = addDays(date, 1);
            }
        }

        let flexibleCountBefore = restDates.size;
        const planned: PlannedRestDay[] = [];

        for (const weeklyWindow of windows) {
            let restCount = countConfirmedRestDates(
                weeklyWindow.startDate,
                weeklyWindow.endDate,
                restDates
            );
            while (restCount < employee.weeklyRestDays) {
                const candidates: Array<{
                    date: string;
                    cost: number;
                    additionalShortage: number;
                    affectedPools: number;
                    preferredMatch: boolean;
                }> = [];

                let date = weeklyWindow.startDate;
                while (date <= weeklyWindow.endDate) {
                    if (!restDates.has(date)) {
                        const preferredMatch = weeklyOffs.some(
                            off => off.isActive
                                && off.offType === "PREFERRED"
                                && new Date(`${date}T00:00:00Z`).getUTCDay() === off.dayOfWeek
                        );
                        let affectedPools = 0;
                        let additionalShortage = 0;
                        for (const pool of preparedContext.candidateMatrix.byDate.get(date) ?? []) {
                            if (!pool.candidates.some(candidate => candidate.employeeId === employee.id)) {
                                continue;
                            }
                            affectedPools++;
                            const before = pool.potentialShortage;
                            const afterCandidateCount = pool.totalCandidateCount - 1;
                            const after = Math.max(
                                0,
                                pool.requiredStaff - afterCandidateCount
                            );
                            const additional = after - before;
                            if (additional > 0) additionalShortage += additional;
                        }
                        const cost =
                            100 * additionalShortage
                            + 10 * affectedPools
                            + (preferredMatch ? 0 : 5);
                        candidates.push({
                            date,
                            cost,
                            additionalShortage,
                            affectedPools,
                            preferredMatch
                        });
                    }
                    date = addDays(date, 1);
                }

                if (candidates.length === 0) break;
                candidates.sort((a, b) =>
                    a.cost - b.cost
                    || (a.preferredMatch === b.preferredMatch ? 0 : a.preferredMatch ? -1 : 1)
                    || a.date.localeCompare(b.date)
                );
                const selected = candidates[0];
                restDates.add(selected.date);
                restReasons.set(selected.date, ["FLEXIBLE_WEEKLY_REST"]);
                planned.push({
                    employeeId: employee.id,
                    date: selected.date,
                    source: "FLEXIBLE_WEEKLY_REST",
                    isMandatory: true,
                    reasonCodes: ["WEEKLY_REST_DAYS"],
                    estimatedStaffingImpact:
                        selected.additionalShortage + selected.affectedPools
                });
                totalFlexibleRestDays++;
                if (selected.preferredMatch) preferredOffDaysHonoured++;
                candidatePoolsAffectedByRest += selected.affectedPools;
                additionalPotentialShortageSlots += selected.additionalShortage;
                restCount++;
            }
        }

        for (const date of restDates) {
            const reasonCodes = restReasons.get(date);
            if (reasonCodes?.includes("FLEXIBLE_WEEKLY_REST")) continue;
            if (reasonCodes?.includes("FIXED_WEEKLY_OFF")) {
                planned.push({
                    employeeId: employee.id,
                    date,
                    source: "FIXED_WEEKLY_OFF",
                    isMandatory: true,
                    reasonCodes,
                    estimatedStaffingImpact: 0
                });
            } else if (reasonCodes?.includes("APPROVED_COMP_OFF")) {
                planned.push({
                    employeeId: employee.id,
                    date,
                    source: "APPROVED_COMP_OFF",
                    isMandatory: true,
                    reasonCodes,
                    estimatedStaffingImpact: 0
                });
            } else if (reasonCodes?.includes("APPROVED_LEAVE")) {
                planned.push({
                    employeeId: employee.id,
                    date,
                    source: "APPROVED_LEAVE",
                    isMandatory: true,
                    reasonCodes,
                    estimatedStaffingImpact: 0
                });
            }
        }

        planned.sort((a, b) =>
            a.date.localeCompare(b.date)
            || a.source.localeCompare(b.source)
        );

        let unresolvedWindowCount = 0;
        for (const weeklyWindow of windows) {
            if (countConfirmedRestDates(
                weeklyWindow.startDate,
                weeklyWindow.endDate,
                restDates
            ) < employee.weeklyRestDays) {
                unresolvedWindowCount++;
            }
        }
        if (restDates.size > flexibleCountBefore) {
            employeesWithAdditionalRestRequirements++;
        }
        if (unresolvedWindowCount > 0) {
            employeesWithUnresolvedRestRequirements++;
            warnings.push({
                code: "UNRESOLVED_REST_REQUIREMENT",
                message: "Employee has one or more unresolved rolling rest requirements",
                employeeId: employee.id
            });
        }
        plans.push({
            employeeId: employee.id,
            plannedRestDays: planned,
            preferredOffDaysHonoured,
            unresolvedWindowCount
        });
    }

    return {
        plans,
        warnings,
        metrics: {
            totalEmployees: context.employees.length,
            totalFixedRestDays,
            totalFlexibleRestDays,
            totalApprovedLeaveDays,
            totalApprovedCompOffDays,
            employeesWithAdditionalRestRequirements,
            employeesWithUnresolvedRestRequirements,
            preferredOffDaysHonoured,
            candidatePoolsAffectedByRest,
            additionalPotentialShortageSlots,
            unknownBoundaryWindowCount:
                context.boundaryContext.missingPreviousHistory
                    || context.boundaryContext.missingFollowingBoundary
                    ? 1
                    : 0,
            planningDurationMs: Date.now() - startedAt
        }
    };
}
