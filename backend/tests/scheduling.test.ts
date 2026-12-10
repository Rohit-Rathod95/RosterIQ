import { describe, expect, it } from "vitest";

import { createHolidaySchema, holidayListQuerySchema } from "../src/schemas/holiday.schema.js";
import { createWeeklyOffSchema, updateWeeklyOffSchema } from "../src/schemas/weeklyOff.schema.js";
import { createLeaveSchema, updateLeaveSchema } from "../src/schemas/leave.schema.js";
import { createCoverageRequirementSchema, updateCoverageRequirementSchema } from "../src/schemas/coverageRequirement.schema.js";
import { resolveDemand } from "../src/services/demand.service.js";
import { resolveAvailability } from "../src/services/availability.service.js";
import { isValidDateString, getUtcDayOfWeek } from "../src/utils/date.js";

describe("Scheduling schemas", () => {
    it("validates holidays and rejects impossible dates", () => {
        expect(createHolidaySchema.parse({
            holidayDate: "2027-01-26",
            name: "Republic Day"
        }).holidayDate).toBe("2027-01-26");
        expect(isValidDateString("2027-02-30")).toBe(false);
        expect(createHolidaySchema.safeParse({
            holidayDate: "2027-02-30",
            name: "Bad date"
        }).success).toBe(false);
    });

    it("validates holiday range order", () => {
        expect(holidayListQuerySchema.safeParse({
            fromDate: "2027-05-10",
            toDate: "2027-05-01"
        }).success).toBe(false);
    });

    it("validates fixed and preferred weekly offs", () => {
        expect(createWeeklyOffSchema.parse({ dayOfWeek: 0 })).toEqual({
            dayOfWeek: 0,
            offType: "PREFERRED"
        });
        expect(updateWeeklyOffSchema.safeParse({}).success).toBe(false);
        expect(createWeeklyOffSchema.safeParse({ dayOfWeek: 7 }).success).toBe(false);
    });

    it("validates leave ranges and states", () => {
        expect(createLeaveSchema.safeParse({
            employeeId: 35,
            startDate: "2027-01-17",
            endDate: "2027-01-15",
            leaveType: "CASUAL_LEAVE"
        }).success).toBe(false);
        expect(updateLeaveSchema.safeParse({ status: "APPROVED" }).success).toBe(false);
    });

    it("requires exactly one coverage target", () => {
        expect(createCoverageRequirementSchema.safeParse({
            dayOfWeek: 1,
            specificDate: "2027-01-20",
            minStaff: 2
        }).success).toBe(false);
        expect(createCoverageRequirementSchema.safeParse({
            minStaff: 2
        }).success).toBe(false);
        expect(createCoverageRequirementSchema.parse({
            dayOfWeek: 1,
            minStaff: 0,
            workloadMinutes: null
        }).minStaff).toBe(0);
    });

    it("allows coverage target switching in updates", () => {
        expect(updateCoverageRequirementSchema.safeParse({
            dayOfWeek: null,
            specificDate: "2027-01-20"
        }).success).toBe(true);
    });
});

describe("Pure scheduling functions", () => {
    it("uses default demand", () => {
        const result = resolveDemand({
            brandProcessId: 82,
            brandOperatingCalendar: "ALL_DAYS",
            brandProcessCalendar: null,
            defaultMinStaff: 2,
            defaultWorkloadMinutes: 120,
            windowStart: "09:00:00",
            windowEnd: "12:00:00",
            isPublicHoliday: false
        }, "2027-01-20");
        expect(result.requiredStaff).toBe(2);
        expect(result.source).toBe("DEFAULT");
        expect(result.totalRequiredMinutes).toBe(240);
    });

    it("applies specific-date demand precedence", () => {
        const result = resolveDemand({
            brandProcessId: 82,
            brandOperatingCalendar: "ALL_DAYS",
            brandProcessCalendar: null,
            defaultMinStaff: 2,
            defaultWorkloadMinutes: 120,
            windowStart: null,
            windowEnd: null,
            weekdayOverride: { minStaff: 3, workloadMinutes: 150 },
            specificOverride: { minStaff: 4, workloadMinutes: 180 },
            isPublicHoliday: false
        }, "2027-01-20");
        expect(result.requiredStaff).toBe(4);
        expect(result.source).toBe("SPECIFIC_DATE");
    });

    it("closes Sunday and public holidays according to the operating calendar", () => {
        const sunday = resolveDemand({
            brandProcessId: 82,
            brandOperatingCalendar: "EXCLUDE_SUNDAYS_HOLIDAYS",
            brandProcessCalendar: null,
            defaultMinStaff: 2,
            defaultWorkloadMinutes: 120,
            windowStart: null,
            windowEnd: null,
            isPublicHoliday: false
        }, "2027-01-24");
        expect(sunday.isOpen).toBe(false);
        expect(sunday.source).toBe("CLOSED_CALENDAR");
    });

    it("evaluates approved leave and fixed weekly-off blockers", () => {
        const result = resolveAvailability({
            employeeId: 35,
            date: "2027-01-24",
            isEmployeeActive: true,
            isPodActive: true,
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6,
            approvedLeaves: [{ leaveType: "APPROVED_LEAVE" }],
            fixedWeeklyOff: true,
            preferredWeeklyOff: true,
            pendingLeave: true
        });
        expect(result.isAvailable).toBe(false);
        expect(result.hardBlockers).toContain("APPROVED_LEAVE");
        expect(result.hardBlockers).toContain("FIXED_WEEKLY_OFF");
        expect(result.softPreferences).toContain("PREFERRED_WEEKLY_OFF");
        expect(result.warnings).toContain("PENDING_LEAVE");
    });

    it("keeps preferred weekly off and pending leave non-blocking", () => {
        const result = resolveAvailability({
            employeeId: 35,
            date: "2027-01-20",
            isEmployeeActive: true,
            isPodActive: true,
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6,
            approvedLeaves: [],
            fixedWeeklyOff: false,
            preferredWeeklyOff: true,
            pendingLeave: true
        });
        expect(result.isAvailable).toBe(true);
        expect(result.hardBlockers).toHaveLength(0);
    });

    it("calculates UTC weekdays", () => {
        expect(getUtcDayOfWeek("2027-01-24")).toBe(0);
        expect(getUtcDayOfWeek("2027-01-20")).toBe(3);
    });
});
