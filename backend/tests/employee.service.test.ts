import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/employee.repository.js", () => ({
    findAllEmployees: vi.fn(),
    countEmployees: vi.fn(),
    findEmployeeById: vi.fn(),
    findActivePodForUpdate: vi.fn(),
    findDuplicateEmployee: vi.fn(),
    createEmployee: vi.fn(),
    lockEmployee: vi.fn(),
    updateEmployee: vi.fn(),
    deactivateEmployee: vi.fn(),
    countActiveEmployeeDependencies: vi.fn(),
    findEmployeeAllocations: vi.fn(),
    findEmployeeWeeklyOffs: vi.fn(),
    findEmployeeLeaves: vi.fn()
}));

vi.mock("../src/utils/database.js", () => ({
    transaction: vi.fn(async (callback: (client: object) => Promise<unknown>) =>
        callback({}))
}));

import * as employeeRepository from "../src/repositories/employee.repository.js";
import * as employeeService from "../src/services/employee.service.js";

const employee = {
    id: 33,
    employeeCode: "EMP033",
    fullName: "Test Employee",
    email: "employee33@example.com",
    role: "EMPLOYEE" as const,
    podId: 10,
    podName: "POD Delta",
    dailyCapacityMinutes: 480,
    weeklyRestDays: 1,
    maxConsecutiveWorkDays: 6,
    isActive: true,
    createdAt: "2026-01-01 00:00:00+00",
    primaryAllocationCount: 0,
    backupAllocationCount: 0,
    pod: { id: 10, name: "POD Delta" }
};

describe("Employee service", () => {
    beforeEach(() => vi.clearAllMocks());

    it("returns employee listing pagination", async () => {
        vi.mocked(employeeRepository.findAllEmployees).mockResolvedValue([]);
        vi.mocked(employeeRepository.countEmployees).mockResolvedValue(32);
        await expect(employeeService.listEmployees({
            isActive: true,
            page: 2,
            limit: 20
        })).resolves.toEqual({
            employees: [],
            pagination: { page: 2, limit: 20, total: 32, totalPages: 2 }
        });
    });

    it("returns 404 for a nonexistent employee", async () => {
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue(null);
        await expect(employeeService.getEmployee(999)).rejects.toMatchObject({
            statusCode: 404,
            message: "Employee not found"
        });
    });

    it("creates an employee with an active POD", async () => {
        vi.mocked(employeeRepository.findActivePodForUpdate).mockResolvedValue({
            id: 10,
            isActive: true
        });
        vi.mocked(employeeRepository.findDuplicateEmployee).mockResolvedValue(null);
        vi.mocked(employeeRepository.createEmployee).mockResolvedValue(employee);
        await expect(employeeService.createEmployee({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 10,
            role: "EMPLOYEE",
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6
        })).resolves.toEqual(employee);
    });

    it("rejects creation for an inactive or missing POD", async () => {
        vi.mocked(employeeRepository.findActivePodForUpdate).mockResolvedValue(null);
        await expect(employeeService.createEmployee({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 999,
            role: "EMPLOYEE",
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects duplicate employee codes", async () => {
        vi.mocked(employeeRepository.findActivePodForUpdate).mockResolvedValue({
            id: 10,
            isActive: true
        });
        vi.mocked(employeeRepository.findDuplicateEmployee).mockResolvedValue({
            field: "employeeCode"
        });
        await expect(employeeService.createEmployee({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 10,
            role: "EMPLOYEE",
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects duplicate emails", async () => {
        vi.mocked(employeeRepository.findActivePodForUpdate).mockResolvedValue({
            id: 10,
            isActive: true
        });
        vi.mocked(employeeRepository.findDuplicateEmployee).mockResolvedValue({
            field: "email"
        });
        await expect(employeeService.createEmployee({
            employeeCode: "EMP033",
            fullName: "Test Employee",
            email: "employee33@example.com",
            podId: 10,
            role: "EMPLOYEE",
            dailyCapacityMinutes: 480,
            weeklyRestDays: 1,
            maxConsecutiveWorkDays: 6
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("allows a valid POD transfer", async () => {
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue(employee);
        vi.mocked(employeeRepository.findActivePodForUpdate).mockResolvedValue({
            id: 11,
            isActive: true
        });
        vi.mocked(employeeRepository.updateEmployee).mockResolvedValue({
            ...employee,
            podId: 11,
            podName: "POD Gamma"
        });
        await expect(employeeService.updateEmployee(33, { podId: 11 }))
            .resolves.toMatchObject({ podId: 11 });
    });

    it("rejects deactivation with active allocations", async () => {
        vi.mocked(employeeRepository.lockEmployee).mockResolvedValue({
            id: 33,
            isActive: true
        });
        vi.mocked(employeeRepository.countActiveEmployeeDependencies).mockResolvedValue({
            allocationCount: 2,
            publishedFutureAssignmentCount: 0
        });
        await expect(employeeService.deactivateEmployee(33)).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("rejects deactivation with published future assignments", async () => {
        vi.mocked(employeeRepository.lockEmployee).mockResolvedValue({
            id: 33,
            isActive: true
        });
        vi.mocked(employeeRepository.countActiveEmployeeDependencies).mockResolvedValue({
            allocationCount: 0,
            publishedFutureAssignmentCount: 3
        });
        await expect(employeeService.deactivateEmployee(33)).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("deactivates an employee without dependencies", async () => {
        vi.mocked(employeeRepository.lockEmployee).mockResolvedValue({
            id: 33,
            isActive: true
        });
        vi.mocked(employeeRepository.countActiveEmployeeDependencies).mockResolvedValue({
            allocationCount: 0,
            publishedFutureAssignmentCount: 0
        });
        vi.mocked(employeeRepository.deactivateEmployee).mockResolvedValue({
            ...employee,
            isActive: false
        });
        await expect(employeeService.deactivateEmployee(33)).resolves.toMatchObject({
            isActive: false
        });
    });

    it("treats repeated deactivation as success", async () => {
        vi.mocked(employeeRepository.lockEmployee).mockResolvedValue({
            id: 33,
            isActive: false
        });
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue({
            ...employee,
            isActive: false
        });
        await expect(employeeService.deactivateEmployee(33)).resolves.toMatchObject({
            isActive: false
        });
    });

    it("retrieves allocations for an existing employee", async () => {
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue(employee);
        vi.mocked(employeeRepository.findEmployeeAllocations).mockResolvedValue([]);
        await expect(employeeService.getEmployeeAllocations(33, {})).resolves.toEqual([]);
    });

    it("retrieves weekly offs for an existing employee", async () => {
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue(employee);
        vi.mocked(employeeRepository.findEmployeeWeeklyOffs).mockResolvedValue([]);
        await expect(employeeService.getEmployeeWeeklyOffs(33)).resolves.toEqual([]);
    });

    it("retrieves overlapping leave data for an existing employee", async () => {
        vi.mocked(employeeRepository.findEmployeeById).mockResolvedValue(employee);
        vi.mocked(employeeRepository.findEmployeeLeaves).mockResolvedValue([]);
        await expect(employeeService.getEmployeeLeaves(33, {
            fromDate: "2026-05-01",
            toDate: "2026-05-10"
        })).resolves.toEqual([]);
    });
});
