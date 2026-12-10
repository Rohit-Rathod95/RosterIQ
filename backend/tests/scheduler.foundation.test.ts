import { describe, expect, it } from "vitest";

import {
    addDays,
    enumerateMonthDates,
    getMonthEnd,
    getMonthStart,
    getUtcDayOfWeek
} from "../src/utils/date.js";
import { schedulingRequestSchema } from "../src/scheduler/types/schedulingRequest.schema.js";
import { buildSchedulingIndexes } from "../src/scheduler/loaders/schedulingData.loader.js";

describe("Scheduling date foundation", () => {
    it("enumerates January with 31 days", () => {
        expect(enumerateMonthDates(1, 2027)).toHaveLength(31);
        expect(enumerateMonthDates(1, 2027)[0]).toBe("2027-01-01");
        expect(enumerateMonthDates(1, 2027)[30]).toBe("2027-01-31");
    });

    it("enumerates April with 30 days", () => {
        expect(enumerateMonthDates(4, 2027)).toHaveLength(30);
        expect(getMonthEnd(4, 2027)).toBe("2027-04-30");
    });

    it("handles non-leap February", () => {
        expect(enumerateMonthDates(2, 2027)).toHaveLength(28);
        expect(getMonthEnd(2, 2027)).toBe("2027-02-28");
    });

    it("handles leap February", () => {
        expect(enumerateMonthDates(2, 2028)).toHaveLength(29);
        expect(getMonthEnd(2, 2028)).toBe("2027-02-29".replace("2027", "2028"));
    });

    it("rejects invalid scheduling requests", () => {
        expect(schedulingRequestSchema.safeParse({ month: 13, year: 2027 }).success).toBe(false);
        expect(schedulingRequestSchema.safeParse({ month: 1, year: 1999 }).success).toBe(false);
    });

    it("calculates weekdays and boundaries", () => {
        expect(getUtcDayOfWeek("2027-01-24")).toBe(0);
        expect(getMonthStart(1, 2027)).toBe("2027-01-01");
        expect(addDays("2027-01-01", -7)).toBe("2026-12-25");
    });
});

describe("Scheduling lookup indexes", () => {
    it("builds employee, allocation, leave and holiday indexes", () => {
        const indexes = buildSchedulingIndexes({
            pods: [{ id: 10, name: "POD Alpha", isActive: true }],
            employees: [{
                id: 35,
                employeeCode: "EMP035",
                fullName: "Test Employee",
                podId: 10,
                role: "EMPLOYEE",
                dailyCapacityMinutes: 480,
                weeklyRestDays: 1,
                maxConsecutiveWorkDays: 6,
                isActive: true
            }],
            brands: [{
                id: 20,
                name: "TechGear",
                podId: 10,
                operatingCalendar: "ALL_DAYS",
                priority: 4,
                isActive: true
            }],
            processes: [{ id: 9, code: "CS", name: "Customer Support", isActive: true }],
            brandProcesses: [{
                id: 82,
                brandId: 20,
                processId: 9,
                minStaff: 2,
                workloadMinutes: 120,
                operatingCalendar: null,
                windowStart: "09:00:00",
                windowEnd: "12:00:00",
                isActive: true
            }],
            allocations: [
                { employeeId: 35, brandProcessId: 82, allocationType: "PRIMARY", skillLevel: 5, isActive: true },
                { employeeId: 35, brandProcessId: 83, allocationType: "BACKUP", skillLevel: 3, isActive: true }
            ],
            weeklyOffs: [{ id: 1, employeeId: 35, dayOfWeek: 0, offType: "FIXED", isActive: true }],
            leaves: [{
                id: 1,
                employeeId: 35,
                startDate: "2027-01-15",
                endDate: "2027-01-17",
                leaveType: "CASUAL_LEAVE",
                status: "APPROVED"
            }],
            coverageRequirements: [{
                id: 1,
                brandProcessId: 82,
                dayOfWeek: 1,
                specificDate: null,
                minStaff: 3,
                workloadMinutes: 180
            }],
            holidays: [{ id: 1, holidayDate: "2027-01-26", name: "Republic Day" }]
        });
        expect(indexes.employeesById.get(35)?.employeeCode).toBe("EMP035");
        expect(indexes.allocationsByEmployeeId.get(35)).toHaveLength(2);
        expect(indexes.allocationsByBrandProcessId.get(82)).toHaveLength(1);
        expect(indexes.weeklyOffsByEmployeeId.get(35)).toHaveLength(1);
        expect(indexes.leavesByEmployeeId.get(35)).toHaveLength(1);
        expect(indexes.coverageRequirementsByBrandProcessId.get(82)).toHaveLength(1);
        expect(indexes.holidayDates.has("2027-01-26")).toBe(true);
    });

    it("handles empty datasets without synthetic records", () => {
        const indexes = buildSchedulingIndexes({
            pods: [],
            employees: [],
            brands: [],
            processes: [],
            brandProcesses: [],
            allocations: [],
            weeklyOffs: [],
            leaves: [],
            coverageRequirements: [],
            holidays: []
        });
        expect(indexes.employeesById.size).toBe(0);
        expect(indexes.allocationsByEmployeeId.size).toBe(0);
        expect(indexes.holidayDates.size).toBe(0);
    });
});
