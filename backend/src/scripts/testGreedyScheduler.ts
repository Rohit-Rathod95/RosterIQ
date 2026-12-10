import "dotenv/config";
import pool from "../config/db.js";
import { loadSchedulingContext } from "../scheduler/loaders/schedulingData.loader.js";
import { prepareSchedulingContext } from "../scheduler/planners/prepareSchedulingContext.js";
import { generateGreedyRoster } from "../scheduler/engines/greedy.engine.js";

async function main(): Promise<void> {
    const loadingStarted = Date.now();
    try {
        const context = await loadSchedulingContext({ month: 1, year: 2027 });
        const loadingDurationMs = Date.now() - loadingStarted;
        const preparationStarted = Date.now();
        const prepared = prepareSchedulingContext(context);
        const preparationDurationMs = Date.now() - preparationStarted;
        const generationStarted = Date.now();
        const result = generateGreedyRoster(prepared);
        const generationDurationMs = Date.now() - generationStarted;

        const scenarios: Record<string, unknown> = {};
        const findBrandProcess = (brandName: string, processCode: string) => {
            const brand = context.brands.find(item => item.name === brandName);
            const process = context.processes.find(item => item.code === processCode);
            if (!brand || !process) return undefined;
            return context.brandProcesses.find(item =>
                item.brandId === brand.id && item.processId === process.id
            );
        };

        for (const scenario of [
            { label: "GlowSkin CS Jan 6", brand: "GlowSkin", process: "CS", date: "2027-01-06" },
            { label: "UrbanWear CS Monday", brand: "UrbanWear", process: "CS", date: "2027-01-04" },
            { label: "MegaFashion CS Jan 20", brand: "MegaFashion", process: "CS", date: "2027-01-20" },
            { label: "Wellness360 CS Sunday", brand: "Wellness360", process: "CS", date: "2027-01-24" }
        ]) {
            const brandProcess =
                findBrandProcess(scenario.brand, scenario.process);
            if (!brandProcess) {
                scenarios[scenario.label] = "seed record not found";
                continue;
            }
            const assignments =
                result.assignments.filter(item =>
                    item.brandProcessId === brandProcess.id
                    && item.date === scenario.date
                );
            scenarios[scenario.label] = {
                assignmentCount: assignments.length,
                employeeCount: new Set(assignments.map(item => item.employeeId)).size
            };
        }

        const employeeScenarios: Record<string, unknown> = {};
        for (const employeeCode of ["EMP001", "EMP027", "EMP028"]) {
            const employee = context.employees.find(
                item => item.employeeCode === employeeCode
            );
            if (!employee) {
                employeeScenarios[employeeCode] = "seed employee not found";
                continue;
            }
            employeeScenarios[employeeCode] = {
                jan5Assignments:
                    result.assignments.filter(item =>
                        item.employeeId === employee.id
                        && item.date === "2027-01-05"
                    ).length,
                jan6Assignments:
                    result.assignments.filter(item =>
                        item.employeeId === employee.id
                        && item.date === "2027-01-06"
                    ).length,
                jan7Assignments:
                    result.assignments.filter(item =>
                        item.employeeId === employee.id
                        && item.date === "2027-01-07"
                    ).length
            };
        }

        const natureBloom = context.brands.find(
            item => item.name === "NatureBloom"
        );
        const natureProcess = natureBloom
            ? context.processes.find(item => item.code === "CS")
            : undefined;
        const natureBrandProcess = natureBloom && natureProcess
            ? context.brandProcesses.find(item =>
                item.brandId === natureBloom.id
                && item.processId === natureProcess.id
            )
            : undefined;
        const natureClosureAssignments =
            natureBrandProcess
                ? result.assignments.filter(item =>
                    item.brandProcessId === natureBrandProcess.id
                    && (item.date === "2027-01-03"
                        || item.date === "2027-01-26")
                ).length
                : null;

        const employeeSchedules =
            result.rosterDays
                .filter(day => day.dayStatus === "WORKING")
                .slice(0, 12)
                .map(day => ({
                    employeeId: day.employeeId,
                    date: day.date,
                    dayStatus: day.dayStatus
                }));

        console.log(JSON.stringify({
            month: result.month,
            year: result.year,
            generationStatus: result.generationStatus,
            generationMetrics: {
                loadingDurationMs,
                preparationDurationMs,
                generationDurationMs,
                totalRequiredStaffingSlots:
                    result.metrics.totalRequiredStaffingSlots,
                filledStaffingSlots: result.metrics.filledStaffingSlots,
                unfilledStaffingSlots: result.metrics.unfilledStaffingSlots,
                coveragePercentage: result.metrics.coveragePercentage,
                primaryAssignmentCount: result.metrics.primaryAssignmentCount,
                backupAssignmentCount: result.metrics.backupAssignmentCount,
                employeesWithNoAssignments:
                    result.metrics.employeesWithNoAssignments,
                processesWithUnfilledDemand:
                    result.metrics.processesWithUnfilledDemand
            },
            restPlanningMetrics: result.restPlanningMetrics,
            unknownBoundaryWindowCount:
                result.metrics.unknownBoundaryWindowCount,
            hardConstraintValidation: {
                isValid: result.validationSummary?.isValid,
                violationCount:
                    result.validationSummary?.violations.length ?? 0
            },
            unresolvedShortageCount:
                result.unfilledDemands?.length ?? 0,
            unresolvedShortageSlots:
                (result.unfilledDemands ?? [])
                    .reduce((total, shortage) => total + shortage.missingStaff, 0),
            limitedShortages:
                (result.unfilledDemands ?? []).slice(0, 10).map(shortage => ({
                    brandProcessId: shortage.brandProcessId,
                    date: shortage.date,
                    missingStaff: shortage.missingStaff,
                    reasonCodes: shortage.reasonCodes
                })),
            limitedEmployeeSchedules: employeeSchedules,
            workloadSummary:
                (result.employeeWorkloadMetrics ?? []).slice(0, 12).map(metric => ({
                    employeeId: metric.employeeId,
                    assignedMinutes: metric.assignedMinutes,
                    utilisationPercentage: metric.utilisationPercentage,
                    workingDays: metric.workingDays,
                    assignmentCount: metric.assignmentCount
                })),
            scenarios,
            employeeScenarios,
            natureBloomClosedDayAssignmentCount: natureClosureAssignments
        }, null, 2));
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(
        "Greedy scheduling verification failed:",
        error instanceof Error ? error.message : "Unknown error"
    );
    process.exitCode = 1;
});
