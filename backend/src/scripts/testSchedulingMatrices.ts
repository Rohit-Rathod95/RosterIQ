import "dotenv/config";
import pool from "../config/db.js";
import { loadSchedulingContext } from "../scheduler/loaders/schedulingData.loader.js";
import { prepareSchedulingContext } from "../scheduler/planners/prepareSchedulingContext.js";
import { getDemand, getEmployeeAvailability, getCandidatePool } from "../scheduler/utils/matrixLookups.js";

async function main(): Promise<void> {
    const startedAt = Date.now();
    try {
        const context = await loadSchedulingContext({ month: 1, year: 2027 });
        const prepared = prepareSchedulingContext(context);

        const scenarioResults: Record<string, unknown> = {};
        const findBrandProcess = (brandName: string, processCode: string) => {
            const brand = context.brands.find(item => item.name === brandName);
            const process = context.processes.find(item => item.code === processCode);
            if (!brand || !process) return undefined;
            return context.brandProcesses.find(item =>
                item.brandId === brand.id && item.processId === process.id
            );
        };

        const logBrandProcessScenario = (label: string, brandName: string, processCode: string, date: string) => {
            const brandProcess = findBrandProcess(brandName, processCode);
            if (!brandProcess) {
                scenarioResults[label] = "seed record not found";
                return;
            }
            const demand = getDemand(prepared.demandMatrix, brandProcess.id, date);
            const pool = getCandidatePool(prepared.candidateMatrix, brandProcess.id, date);
            scenarioResults[label] = demand
                ? {
                    requiredStaff: demand.requiredStaff,
                    isOpen: demand.isOpen,
                    source: demand.source,
                    candidateCount: pool?.totalCandidateCount ?? 0,
                    shortage: pool?.potentialShortage ?? 0
                }
                : "matrix entry not found";
        };

        logBrandProcessScenario("GlowSkin CS Jan 6", "GlowSkin", "CS", "2027-01-06");
        logBrandProcessScenario("UrbanWear CS Jan 4", "UrbanWear", "CS", "2027-01-04");
        logBrandProcessScenario("MegaFashion CS Jan 20", "MegaFashion", "CS", "2027-01-20");
        logBrandProcessScenario("Wellness360 CS Sunday", "Wellness360", "CS", "2027-01-24");
        logBrandProcessScenario("NatureBloom public holiday", "NatureBloom", "CS", "2027-01-26");

        for (const employeeCode of ["EMP001", "EMP027", "EMP028", "EMP005"]) {
            const employee = context.employees.find(item => item.employeeCode === employeeCode);
            if (!employee) {
                scenarioResults[employeeCode] = "seed employee not found";
                continue;
            }
            const dates = employeeCode === "EMP001"
                ? ["2027-01-05", "2027-01-06", "2027-01-07"]
                : employeeCode === "EMP005"
                    ? ["2027-01-18", "2027-01-19"]
                    : ["2027-01-06"];
            scenarioResults[employeeCode] = dates.map(date => {
                const availability = getEmployeeAvailability(
                    prepared.availabilityMatrix,
                    employee.id,
                    date
                );
                return availability
                    ? {
                        date,
                        isAvailable: availability.isAvailable,
                        hardBlockers: availability.hardBlockers,
                        hasPreferredWeeklyOff: availability.hasPreferredWeeklyOff,
                        hasPendingLeave: availability.hasPendingLeave
                    }
                    : "matrix entry not found";
            });
        }

        console.log(JSON.stringify({
            month: context.month,
            year: context.year,
            employeeCount: context.employees.length,
            brandProcessCount: context.brandProcesses.length,
            schedulingDates: context.dates.length,
            demandMatrixSize: prepared.metrics.totalDemandEntries,
            availabilityMatrixSize: prepared.metrics.totalAvailabilityEntries,
            candidatePoolCount: prepared.metrics.totalCandidatePools,
            totalRequiredStaffingSlots: prepared.metrics.totalRequiredStaffingSlots,
            totalRequiredWorkforceMinutes: prepared.metrics.totalRequiredWorkforceMinutes,
            availableEmployeeDays: prepared.metrics.availableEmployeeDays,
            unavailableEmployeeDays: prepared.metrics.unavailableEmployeeDays,
            potentialShortageCount: prepared.metrics.candidatePoolsWithPotentialShortages,
            preparationDurationMs: prepared.metrics.preparationDurationMs,
            scriptDurationMs: Date.now() - startedAt,
            scenarios: scenarioResults
        }, null, 2));
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(
        "Scheduling matrix verification failed:",
        error instanceof Error ? error.message : "Unknown error"
    );
    process.exitCode = 1;
});
