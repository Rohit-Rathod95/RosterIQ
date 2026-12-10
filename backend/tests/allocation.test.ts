import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    allocationIdSchema,
    allocationListQuerySchema,
    bulkCreateAllocationSchema,
    createAllocationSchema,
    updateAllocationSchema
} from "../src/schemas/allocation.schema.js";

vi.mock("../src/repositories/allocation.repository.js", () => ({
    findAllAllocations: vi.fn(),
    countAllocations: vi.fn(),
    findAllocationById: vi.fn(),
    findAllocationByEmployeeAndBrandProcess: vi.fn(),
    lockAllocation: vi.fn(),
    validateAllocationParents: vi.fn(),
    lockEmployeesAndBrandProcesses: vi.fn(),
    createAllocation: vi.fn(),
    createBulkAllocations: vi.fn(),
    updateAllocation: vi.fn(),
    findPublishedAssignmentDependencies: vi.fn(),
    findBrandProcessEmployees: vi.fn(),
    findEligibleEmployees: vi.fn(),
    findBrandProcessExists: vi.fn()
}));

vi.mock("../src/utils/database.js", () => ({
    transaction: vi.fn(async (callback: (client: object) => Promise<unknown>) =>
        callback({}))
}));

import * as allocationRepository from "../src/repositories/allocation.repository.js";
import * as allocationService from "../src/services/allocation.service.js";

const allocation = {
    id: 101,
    employeeId: 35,
    employeeCode: "EMP035",
    employeeName: "Test Employee",
    employeePodId: 10,
    employeePodName: "POD Alpha",
    brandProcessId: 82,
    brandId: 20,
    brandName: "TechGear",
    brandPodId: 10,
    processId: 9,
    processCode: "CS",
    processName: "Customer Support",
    allocationType: "PRIMARY" as const,
    skillLevel: 4,
    isActive: true,
    createdAt: "2026-01-01 00:00:00+00"
};

describe("Allocation schemas", () => {
    it("creates allocation defaults", () => {
        expect(createAllocationSchema.parse({
            employeeId: 35,
            brandProcessId: 82
        })).toEqual({
            employeeId: 35,
            brandProcessId: 82,
            allocationType: "PRIMARY",
            skillLevel: 3
        });
    });

    it("rejects invalid allocation IDs and skill levels", () => {
        expect(allocationIdSchema.safeParse({ id: "-1" }).success).toBe(false);
        expect(createAllocationSchema.safeParse({
            employeeId: 35,
            brandProcessId: 82,
            skillLevel: 6
        }).success).toBe(false);
    });

    it("rejects empty and unknown updates", () => {
        expect(updateAllocationSchema.safeParse({}).success).toBe(false);
        expect(updateAllocationSchema.safeParse({ employeeId: 35 }).success).toBe(false);
    });

    it("rejects duplicate pairs in bulk requests", () => {
        expect(bulkCreateAllocationSchema.safeParse({
            allocations: [
                { employeeId: 35, brandProcessId: 82 },
                { employeeId: 35, brandProcessId: 82 }
            ]
        }).success).toBe(false);
    });

    it("parses false and listing filters explicitly", () => {
        expect(allocationListQuerySchema.parse({
            isActive: "false",
            podId: "10",
            allocationType: "BACKUP",
            skillLevel: "5",
            page: "2",
            limit: "25"
        })).toEqual({
            isActive: false,
            podId: 10,
            allocationType: "BACKUP",
            skillLevel: 5,
            page: 2,
            limit: 25
        });
    });
});

describe("Allocation services", () => {
    beforeEach(() => vi.clearAllMocks());

    it("lists allocations with pagination", async () => {
        vi.mocked(allocationRepository.findAllAllocations).mockResolvedValue([]);
        vi.mocked(allocationRepository.countAllocations).mockResolvedValue(250);
        await expect(allocationService.listAllocations({
            isActive: true,
            page: 2,
            limit: 20
        })).resolves.toMatchObject({
            pagination: { page: 2, limit: 20, total: 250, totalPages: 13 }
        });
    });

    it("creates a cross-POD allocation", async () => {
        vi.mocked(allocationRepository.validateAllocationParents).mockResolvedValue({
            employeeActive: true,
            employeePodActive: true,
            brandProcessActive: true,
            brandActive: true,
            brandPodActive: true,
            processActive: true
        });
        vi.mocked(allocationRepository.findAllocationByEmployeeAndBrandProcess).mockResolvedValue(null);
        vi.mocked(allocationRepository.createAllocation).mockResolvedValue({
            ...allocation,
            employeePodId: 11,
            brandPodId: 10
        });
        await expect(allocationService.createAllocation({
            employeeId: 35,
            brandProcessId: 82,
            allocationType: "PRIMARY",
            skillLevel: 4
        })).resolves.toMatchObject({ employeePodId: 11, brandPodId: 10 });
    });

    it("rejects inactive allocation parents", async () => {
        vi.mocked(allocationRepository.validateAllocationParents).mockResolvedValue({
            employeeActive: true,
            employeePodActive: true,
            brandProcessActive: false,
            brandActive: true,
            brandPodActive: true,
            processActive: true
        });
        await expect(allocationService.createAllocation({
            employeeId: 35,
            brandProcessId: 82,
            allocationType: "PRIMARY",
            skillLevel: 4
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects duplicate allocations", async () => {
        vi.mocked(allocationRepository.validateAllocationParents).mockResolvedValue({
            employeeActive: true,
            employeePodActive: true,
            brandProcessActive: true,
            brandActive: true,
            brandPodActive: true,
            processActive: true
        });
        vi.mocked(allocationRepository.findAllocationByEmployeeAndBrandProcess).mockResolvedValue({
            id: 101,
            isActive: true
        });
        await expect(allocationService.createAllocation({
            employeeId: 35,
            brandProcessId: 82,
            allocationType: "PRIMARY",
            skillLevel: 4
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("creates bulk allocations all-or-nothing", async () => {
        vi.mocked(allocationRepository.validateAllocationParents).mockResolvedValue({
            employeeActive: true,
            employeePodActive: true,
            brandProcessActive: true,
            brandActive: true,
            brandPodActive: true,
            processActive: true
        });
        vi.mocked(allocationRepository.findAllocationByEmployeeAndBrandProcess).mockResolvedValue(null);
        vi.mocked(allocationRepository.createBulkAllocations).mockResolvedValue([
            allocation,
            { ...allocation, id: 102, brandProcessId: 83 }
        ]);
        await expect(allocationService.createBulkAllocations({
            allocations: [
                { employeeId: 35, brandProcessId: 82, allocationType: "PRIMARY", skillLevel: 4 },
                { employeeId: 35, brandProcessId: 83, allocationType: "BACKUP", skillLevel: 3 }
            ]
        })).resolves.toMatchObject({ createdCount: 2 });
    });

    it("rejects deactivation with published assignments", async () => {
        vi.mocked(allocationRepository.lockAllocation).mockResolvedValue(allocation);
        vi.mocked(allocationRepository.findPublishedAssignmentDependencies).mockResolvedValue(2);
        await expect(allocationService.deactivateAllocation(101))
            .rejects.toMatchObject({ statusCode: 409 });
    });

    it("deactivates successfully and is idempotent", async () => {
        vi.mocked(allocationRepository.lockAllocation)
            .mockResolvedValueOnce(allocation)
            .mockResolvedValueOnce({ ...allocation, isActive: false });
        vi.mocked(allocationRepository.findPublishedAssignmentDependencies).mockResolvedValue(0);
        vi.mocked(allocationRepository.updateAllocation).mockResolvedValue({
            ...allocation,
            isActive: false
        });
        await expect(allocationService.deactivateAllocation(101))
            .resolves.toMatchObject({ isActive: false });
        await expect(allocationService.deactivateAllocation(101))
            .resolves.toMatchObject({ isActive: false });
    });

    it("calculates structural staffing shortage", async () => {
        vi.mocked(allocationRepository.findBrandProcessExists).mockResolvedValue(true);
        vi.mocked(allocationRepository.findEligibleEmployees).mockResolvedValue({
            candidates: [],
            requiredStaff: 3,
            workloadMinutes: 120
        });
        await expect(allocationService.getEligibleEmployees(82))
            .resolves.toMatchObject({
                brandProcessId: 82,
                requiredStaff: 3,
                potentialStaffingShortage: 3,
                totalEligibleEmployees: 0
            });
    });

    it("returns 404 for nonexistent brand-process employee retrieval", async () => {
        vi.mocked(allocationRepository.findBrandProcessExists).mockResolvedValue(false);
        await expect(allocationService.getBrandProcessEmployees(999, {}))
            .rejects.toMatchObject({ statusCode: 404 });
    });
});
