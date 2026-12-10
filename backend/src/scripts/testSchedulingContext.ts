import "dotenv/config";
import pool from "../config/db.js";
import { loadSchedulingContext } from "../scheduler/loaders/schedulingData.loader.js";

async function main(): Promise<void> {
    const startedAt = Date.now();
    try {
        const context = await loadSchedulingContext({
            month: 1,
            year: 2027
        });
        console.log(JSON.stringify({
            month: context.month,
            year: context.year,
            schedulingDates: context.dates.length,
            podCount: context.pods.length,
            employeeCount: context.employees.length,
            brandCount: context.brands.length,
            processCount: context.processes.length,
            brandProcessCount: context.brandProcesses.length,
            allocationCount: context.allocations.length,
            holidayCount: context.holidays.length,
            weeklyOffCount: context.weeklyOffs.length,
            leaveCount: context.leaves.length,
            coverageOverrideCount: context.coverageRequirements.length,
            historicalRosterDayCount: context.historicalRosterDays.length,
            missingPreviousHistory: context.boundaryContext.missingPreviousHistory,
            missingFollowingBoundary: context.boundaryContext.missingFollowingBoundary,
            dataLoadingDurationMs: Date.now() - startedAt
        }, null, 2));
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error("Scheduling context load failed:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
});
