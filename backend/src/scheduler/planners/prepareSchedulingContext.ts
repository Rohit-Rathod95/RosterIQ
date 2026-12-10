import type { SchedulingContext } from "../types/scheduler.types.js";
import type {
    MatrixPreparationWarning,
    PreparationMetrics,
    PreparedSchedulingContext
} from "../types/matrix.types.js";
import { buildDemandMatrix } from "./demandMatrix.builder.js";
import { buildAvailabilityMatrix } from "./availabilityMatrix.builder.js";
import { buildCandidateMatrix } from "./candidateMatrix.builder.js";

export function prepareSchedulingContext(
    context: SchedulingContext
): PreparedSchedulingContext {
    const startedAt = Date.now();
    const demandMatrix = buildDemandMatrix(context);
    const availabilityMatrix = buildAvailabilityMatrix(context);
    const candidateMatrix = buildCandidateMatrix(
        context,
        demandMatrix,
        availabilityMatrix
    );

    const warnings: MatrixPreparationWarning[] = [];
    const addWarning = (warning: MatrixPreparationWarning) => {
        if (!warnings.some(existing =>
            existing.code === warning.code
            && existing.brandProcessId === warning.brandProcessId
            && existing.employeeId === warning.employeeId
            && existing.date === warning.date
        )) {
            warnings.push(warning);
        }
    };

    for (const brandProcess of context.brandProcesses) {
        const brand = context.indexes.brandsById.get(brandProcess.brandId);
        const process = context.indexes.processesById.get(brandProcess.processId);
        if (!brandProcess.isActive || !brand?.isActive || !process?.isActive) {
            addWarning({
                code: "MISSING_PARENT",
                message: "Brand-process has missing or inactive parent configuration",
                brandProcessId: brandProcess.id
            });
        }
        if (brandProcess.workloadMinutes <= 0) {
            addWarning({
                code: "INVALID_WORKLOAD",
                message: "Brand-process workload minutes must be positive",
                brandProcessId: brandProcess.id
            });
        }
        if (brandProcess.windowStart && brandProcess.windowEnd
            && brandProcess.windowEnd <= brandProcess.windowStart) {
            addWarning({
                code: "INVALID_WORKLOAD",
                message: "Brand-process time window is invalid",
                brandProcessId: brandProcess.id
            });
        }
    }

    if (context.boundaryContext.missingPreviousHistory) {
        addWarning({
            code: "MISSING_HISTORY",
            message: "Published roster history for the previous boundary window is missing"
        });
    }

    for (const employee of context.employees) {
        const allocations =
            context.indexes.allocationsByEmployeeId.get(employee.id) ?? [];
        if (!allocations.some(allocation => allocation.isActive)) {
            addWarning({
                code: "EMPLOYEE_NO_ALLOCATIONS",
                message: "Employee has no active allocations",
                employeeId: employee.id
            });
        }
    }

    for (const pool of candidateMatrix.byDate.values()) {
        void pool;
    }
    for (const demand of demandMatrix.openPositiveDemands) {
        const pool =
            candidateMatrix.byBrandProcessAndDate
                .get(demand.brandProcessId)?.get(demand.date);
        if (!pool || pool.totalCandidateCount === 0) {
            addWarning({
                code: "NO_ELIGIBLE_CANDIDATES",
                message: "Open positive demand has no eligible candidates",
                brandProcessId: demand.brandProcessId,
                date: demand.date
            });
        } else if (pool.potentialShortage > 0) {
            addWarning({
                code: "STAFFING_SHORTAGE",
                message: "Initial candidate count is below required staffing",
                brandProcessId: demand.brandProcessId,
                date: demand.date
            });
        }
        if (pool
            && pool.totalCandidateCount === 0
            && pool.excludedCandidates.length > 0
            && pool.excludedCandidates.every(excluded =>
                excluded.reasonCodes.includes("DAILY_CAPACITY_BELOW_WORKLOAD")
            )) {
            addWarning({
                code: "WORKLOAD_EXCEEDS_ALL_CAPACITY",
                message: "Workload exceeds the daily capacity of all eligible employees",
                brandProcessId: demand.brandProcessId,
                date: demand.date
            });
        }
    }

    let totalDemandEntries = 0;
    let openProcessDays = 0;
    let closedProcessDays = 0;
    let zeroDemandOpenProcessDays = 0;
    for (const demands of demandMatrix.byDate.values()) {
        totalDemandEntries += demands.length;
        for (const demand of demands) {
            if (!demand.isOpen) closedProcessDays++;
            else {
                openProcessDays++;
                if (demand.requiredStaff === 0) zeroDemandOpenProcessDays++;
            }
        }
    }

    const totalAvailabilityEntries =
        availabilityMatrix.byDate.size === 0
            ? 0
            : [...availabilityMatrix.byDate.values()]
                .reduce((count, records) => count + records.length, 0);

    let availableEmployeeDays = 0;
    let unavailableEmployeeDays = 0;
    let preferredOffEmployeeDays = 0;
    let pendingLeaveEmployeeDays = 0;
    for (const records of availabilityMatrix.byDate.values()) {
        for (const record of records) {
            if (record.isAvailable) availableEmployeeDays++;
            else unavailableEmployeeDays++;
            if (record.hasPreferredWeeklyOff) preferredOffEmployeeDays++;
            if (record.hasPendingLeave) pendingLeaveEmployeeDays++;
        }
    }

    let totalCandidatePools = 0;
    let candidatePoolsWithNoCandidates = 0;
    let candidatePoolsWithPotentialShortages = 0;
    let totalPotentialShortageSlots = 0;
    for (const pools of candidateMatrix.byDate.values()) {
        totalCandidatePools += pools.length;
        for (const pool of pools) {
            if (pool.totalCandidateCount === 0) candidatePoolsWithNoCandidates++;
            if (pool.potentialShortage > 0) {
                candidatePoolsWithPotentialShortages++;
                totalPotentialShortageSlots += pool.potentialShortage;
            }
        }
    }

    const metrics: PreparationMetrics = {
        totalSchedulingDays: context.dates.length,
        totalEmployees: context.employees.length,
        totalBrandProcesses: context.brandProcesses.length,
        totalDemandEntries,
        openProcessDays,
        closedProcessDays,
        zeroDemandOpenProcessDays,
        totalRequiredStaffingSlots:
            demandMatrix.totalRequiredStaffingSlots,
        totalRequiredWorkforceMinutes:
            demandMatrix.totalRequiredWorkforceMinutes,
        totalAvailabilityEntries,
        availableEmployeeDays,
        unavailableEmployeeDays,
        preferredOffEmployeeDays,
        pendingLeaveEmployeeDays,
        totalCandidatePools,
        candidatePoolsWithNoCandidates,
        candidatePoolsWithPotentialShortages,
        totalPotentialShortageSlots,
        preparationDurationMs: Date.now() - startedAt
    };

    return {
        context,
        demandMatrix,
        availabilityMatrix,
        candidateMatrix,
        warnings,
        metrics
    };
}
