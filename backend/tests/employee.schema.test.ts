import { describe, expect, it } from "vitest";

import {
    createEmployeeSchema,
    employeeAllocationQuerySchema,
    employeeIdSchema,
    employeeLeaveQuerySchema,
    employeeListQuerySchema,
    updateEmployeeSchema
} from "../src/schemas/employee.schema.js";

describe("Employee schemas", () => {
    it("normalizes a valid employee and email", () => {
        expect(createEmployeeSchema.parse({
            employeeCode: " EMP033 ",
            fullName: " Test Employee ",
            email: " Employee33@Example.com ",
            podId: 10
        })).toMatchObject({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            role: "EMPLOYEE",
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6
        });
    });

    it("rejects invalid employee IDs", () => {
        for (const id of ["abc", "-1", "0", "1.5", "12abc"]) {
            expect(employeeIdSchema.safeParse({ id }).success).toBe(false);
        }
    });

    it("rejects invalid roles and capacity", () => {
        expect(createEmployeeSchema.safeParse({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 10,
            role: "INVALID"
        }).success).toBe(false);
        expect(createEmployeeSchema.safeParse({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 10,
            dailyCapacityMinutes: 1441
        }).success).toBe(false);
    });

    it("rejects empty updates and unknown fields", () => {
        expect(updateEmployeeSchema.safeParse({}).success).toBe(false);
        expect(updateEmployeeSchema.safeParse({ isActive: false }).success).toBe(false);
    });

    it("parses false explicitly and supports employee filters", () => {
        expect(employeeListQuerySchema.parse({
            isActive: "false",
            podId: "10",
            role: "POD_LEAD",
            page: "2",
            limit: "50"
        })).toEqual({
            isActive: false,
            podId: 10,
            role: "POD_LEAD",
            page: 2,
            limit: 50
        });
    });

    it("rejects excessive pagination", () => {
        expect(employeeListQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    });

    it("parses allocation filters", () => {
        expect(employeeAllocationQuerySchema.parse({
            allocationType: "BACKUP",
            isActive: "false"
        })).toEqual({
            allocationType: "BACKUP",
            isActive: false
        });
    });

    it("validates leave dates and overlap range order", () => {
        expect(employeeLeaveQuerySchema.safeParse({
            fromDate: "2026-02-30"
        }).success).toBe(false);
        expect(employeeLeaveQuerySchema.safeParse({
            fromDate: "2026-05-10",
            toDate: "2026-05-01"
        }).success).toBe(false);
        expect(employeeLeaveQuerySchema.safeParse({
            fromDate: "2026-05-01",
            toDate: "2026-05-10",
            status: "APPROVED"
        }).success).toBe(true);
    });
});
