import pool from "../../config/db.js";
import { schedulingRequestSchema } from "../types/schedulingRequest.schema.js";
import type {
    SchedulingRequest,
    SchedulingContext,
    SchedulingIndexes
} from "../types/scheduler.types.js";
import {
    addDays,
    enumerateMonthDates,
    getMonthEnd,
    getMonthStart
} from "../../utils/date.js";
import * as repository from "../../repositories/schedulingData.repository.js";

export function buildSchedulingIndexes(contextData: {
    pods: SchedulingContext["pods"];
    employees: SchedulingContext["employees"];
    brands: SchedulingContext["brands"];
    processes: SchedulingContext["processes"];
    brandProcesses: SchedulingContext["brandProcesses"];
    allocations: SchedulingContext["allocations"];
    weeklyOffs: SchedulingContext["weeklyOffs"];
    leaves: SchedulingContext["leaves"];
    coverageRequirements: SchedulingContext["coverageRequirements"];
    holidays: SchedulingContext["holidays"];
}): SchedulingIndexes {
    const mapOf = <T>(items: T[], key: (item: T) => number) =>
        new Map(items.map(item => [key(item), item]));
    const groupBy = <T>(items: T[], key: (item: T) => number) => {
        const result = new Map<number, T[]>();
        for (const item of items) {
            const groupKey = key(item);
            const existing = result.get(groupKey) ?? [];
            existing.push(item);
            result.set(groupKey, existing);
        }
        return result;
    };
    return {
        employeesById: mapOf(contextData.employees, item => item.id),
        podsById: mapOf(contextData.pods, item => item.id),
        brandsById: mapOf(contextData.brands, item => item.id),
        processesById: mapOf(contextData.processes, item => item.id),
        brandProcessesById: mapOf(contextData.brandProcesses, item => item.id),
        allocationsByEmployeeId: groupBy(contextData.allocations, item => item.employeeId),
        allocationsByBrandProcessId: groupBy(contextData.allocations, item => item.brandProcessId),
        weeklyOffsByEmployeeId: groupBy(contextData.weeklyOffs, item => item.employeeId),
        leavesByEmployeeId: groupBy(contextData.leaves, item => item.employeeId),
        coverageRequirementsByBrandProcessId: groupBy(
            contextData.coverageRequirements,
            item => item.brandProcessId
        ),
        holidayDates: new Set(contextData.holidays.map(item => item.holidayDate))
    };
}

export async function loadSchedulingContext(
    request: SchedulingRequest
): Promise<SchedulingContext> {
    const parsed = schedulingRequestSchema.parse(request);
    const startDate = getMonthStart(parsed.month, parsed.year);
    const endDate = getMonthEnd(parsed.month, parsed.year);
    const dates = enumerateMonthDates(parsed.month, parsed.year);

    const previousMonthEnd = addDays(startDate, -1);
    const previousMonthStart = addDays(startDate, -7);
    const followingMonthStart = addDays(endDate, 1);
    const followingMonthEnd = addDays(endDate, 7);

    const client = await pool.connect();
    try {
        await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");

        const pods = await repository.loadActivePods(client);
        const employees = await repository.loadActiveEmployees(client);
        const brands = await repository.loadActiveBrands(client);
        const processes = await repository.loadActiveProcesses(client);
        const brandProcesses = await repository.loadActiveBrandProcesses(client);
        const allocations = await repository.loadActiveAllocations(client);
        const holidays = await repository.loadHolidaysForRange(client, startDate, endDate);
        const weeklyOffs = await repository.loadActiveWeeklyOffs(client);
        const leaves = await repository.loadLeavesOverlappingRange(client, startDate, endDate);
        const coverageRequirements =
            await repository.loadApplicableCoverageRequirements(client, startDate, endDate);
        const historicalRosterDays =
            await repository.loadHistoricalPublishedRosterDays(
                client,
                previousMonthStart,
                previousMonthEnd
            );
        const followingRosterDays =
            await repository.loadFollowingPublishedRosterDays(
                client,
                followingMonthStart,
                followingMonthEnd
            );

        await client.query("COMMIT");

        const contextData = {
            pods,
            employees,
            brands,
            processes,
            brandProcesses,
            allocations,
            weeklyOffs,
            leaves,
            coverageRequirements,
            holidays
        };

        const previousRosterIds = new Set(
            historicalRosterDays.map(item => item.rosterId)
        );
        const followingRosterIds = new Set(
            followingRosterDays.map(item => item.rosterId)
        );

        return {
            month: parsed.month,
            year: parsed.year,
            startDate,
            endDate,
            dates,
            pods,
            employees,
            brands,
            processes,
            brandProcesses,
            allocations,
            holidays,
            weeklyOffs,
            leaves,
            coverageRequirements,
            historicalRosterDays,
            followingRosterDays,
            boundaryContext: {
                previousMonthStart,
                previousMonthEnd,
                followingMonthStart,
                followingMonthEnd,
                hasPreviousPublishedRoster: previousRosterIds.size > 0,
                hasFollowingPublishedRoster: followingRosterIds.size > 0,
                missingPreviousHistory: previousRosterIds.size === 0,
                missingFollowingBoundary: followingRosterIds.size === 0
            },
            indexes: buildSchedulingIndexes(contextData)
        };
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}
