import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/brand.repository.js", () => ({
    findAllBrands: vi.fn(),
    countBrands: vi.fn(),
    findBrandById: vi.fn(),
    findActivePodForUpdate: vi.fn(),
    lockBrand: vi.fn(),
    createBrand: vi.fn(),
    updateBrand: vi.fn(),
    deactivateBrand: vi.fn(),
    countBrandDependencies: vi.fn(),
    findBrandEmployees: vi.fn()
}));

vi.mock("../src/repositories/process.repository.js", () => ({
    findAllProcesses: vi.fn(),
    countProcesses: vi.fn(),
    findProcessById: vi.fn(),
    lockProcess: vi.fn(),
    createProcess: vi.fn(),
    updateProcess: vi.fn(),
    deactivateProcess: vi.fn(),
    countProcessDependencies: vi.fn()
}));

vi.mock("../src/repositories/brandProcess.repository.js", () => ({
    findBrandProcesses: vi.fn(),
    findBrandProcessById: vi.fn(),
    lockBrandAndProcess: vi.fn(),
    findDuplicateBrandProcess: vi.fn(),
    createBrandProcess: vi.fn(),
    lockBrandProcess: vi.fn(),
    updateBrandProcess: vi.fn(),
    deactivateBrandProcess: vi.fn(),
    countBrandProcessDependencies: vi.fn()
}));

vi.mock("../src/utils/database.js", () => ({
    transaction: vi.fn(async (callback: (client: object) => Promise<unknown>) =>
        callback({}))
}));

import * as brandRepository from "../src/repositories/brand.repository.js";
import * as processRepository from "../src/repositories/process.repository.js";
import * as brandProcessRepository from "../src/repositories/brandProcess.repository.js";
import * as brandService from "../src/services/brand.service.js";
import * as processService from "../src/services/process.service.js";
import * as brandProcessService from "../src/services/brandProcess.service.js";

const brand = {
    id: 20,
    name: "TechGear",
    description: null,
    podId: 10,
    podName: "POD Delta",
    operatingCalendar: "ALL_DAYS" as const,
    priority: 4,
    isActive: true,
    createdAt: "2026-01-01 00:00:00+00",
    activeProcessCount: 0,
    primaryEmployeeCount: 0,
    backupEmployeeCount: 0,
    pod: { id: 10, name: "POD Delta" }
};

const processRecord = {
    id: 5,
    code: "QA",
    name: "Quality Assurance",
    description: null,
    isActive: true,
    activeBrandCount: 0
};

const brandProcess = {
    id: 81,
    brandId: 20,
    brandName: "TechGear",
    processId: 5,
    processCode: "QA",
    processName: "Quality Assurance",
    minStaff: 2,
    workloadMinutes: 120,
    operatingCalendar: null,
    effectiveOperatingCalendar: "ALL_DAYS" as const,
    windowStart: "09:00:00",
    windowEnd: "12:00:00",
    isActive: true,
    primaryEmployeeCount: 0,
    backupEmployeeCount: 0
};

describe("Brand, process and brand-process services", () => {
    beforeEach(() => vi.clearAllMocks());

    it("lists brands with pagination", async () => {
        vi.mocked(brandRepository.findAllBrands).mockResolvedValue([]);
        vi.mocked(brandRepository.countBrands).mockResolvedValue(21);
        await expect(brandService.listBrands({
            isActive: true, page: 2, limit: 20
        })).resolves.toMatchObject({
            pagination: { page: 2, limit: 20, total: 21, totalPages: 2 }
        });
    });

    it("creates a brand for an active POD", async () => {
        vi.mocked(brandRepository.findActivePodForUpdate).mockResolvedValue({ id: 10 });
        vi.mocked(brandRepository.createBrand).mockResolvedValue(brand);
        await expect(brandService.createBrand({
            name: "TechGear", podId: 10,
            operatingCalendar: "ALL_DAYS", priority: 4
        })).resolves.toEqual(brand);
    });

    it("rejects a brand with an inactive POD", async () => {
        vi.mocked(brandRepository.findActivePodForUpdate).mockResolvedValue(null);
        await expect(brandService.createBrand({
            name: "TechGear", podId: 10,
            operatingCalendar: "ALL_DAYS", priority: 4
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects brand deactivation with active dependencies", async () => {
        vi.mocked(brandRepository.lockBrand).mockResolvedValue({ id: 20, isActive: true });
        vi.mocked(brandRepository.countBrandDependencies).mockResolvedValue({
            brandProcessCount: 1, allocationCount: 0, publishedAssignmentCount: 0
        });
        await expect(brandService.deactivateBrand(20)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("creates a custom process", async () => {
        vi.mocked(processRepository.createProcess).mockResolvedValue(processRecord);
        await expect(processService.createProcess({
            code: "QA", name: "Quality Assurance"
        })).resolves.toEqual(processRecord);
    });

    it("rejects process deactivation with active dependencies", async () => {
        vi.mocked(processRepository.lockProcess).mockResolvedValue({ id: 5, isActive: true });
        vi.mocked(processRepository.countProcessDependencies).mockResolvedValue({
            brandProcessCount: 2, allocationCount: 0, publishedAssignmentCount: 0
        });
        await expect(processService.deactivateProcess(5)).rejects.toMatchObject({ statusCode: 409 });
    });

    it("creates a duplicate-free brand-process configuration", async () => {
        vi.mocked(brandProcessRepository.lockBrandAndProcess).mockResolvedValue({
            brand: { id: 20, isActive: true },
            process: { id: 5, isActive: true }
        });
        vi.mocked(brandProcessRepository.findDuplicateBrandProcess).mockResolvedValue(false);
        vi.mocked(brandProcessRepository.createBrandProcess).mockResolvedValue(brandProcess);
        await expect(brandProcessService.createBrandProcess(20, {
            processId: 5,
            minStaff: 2,
            workloadMinutes: 120,
            operatingCalendar: null,
            windowStart: "09:00:00",
            windowEnd: "12:00:00"
        })).resolves.toEqual(brandProcess);
    });

    it("rejects duplicate brand-process combinations", async () => {
        vi.mocked(brandProcessRepository.lockBrandAndProcess).mockResolvedValue({
            brand: { id: 20, isActive: true },
            process: { id: 5, isActive: true }
        });
        vi.mocked(brandProcessRepository.findDuplicateBrandProcess).mockResolvedValue(true);
        await expect(brandProcessService.createBrandProcess(20, {
            processId: 5,
            minStaff: 1,
            workloadMinutes: 120,
            operatingCalendar: null,
            windowStart: null,
            windowEnd: null
        })).rejects.toMatchObject({ statusCode: 409 });
    });

    it("rejects workload exceeding a merged time window", async () => {
        vi.mocked(brandProcessRepository.lockBrandProcess).mockResolvedValue(brandProcess);
        await expect(brandProcessService.updateBrandProcess(81, {
            workloadMinutes: 181
        })).rejects.toMatchObject({ statusCode: 400 });
    });

    it("rejects brand-process deactivation with published assignments", async () => {
        vi.mocked(brandProcessRepository.lockBrandProcess).mockResolvedValue(brandProcess);
        vi.mocked(brandProcessRepository.countBrandProcessDependencies).mockResolvedValue({
            allocationCount: 0, publishedAssignmentCount: 2
        });
        await expect(brandProcessService.deactivateBrandProcess(81))
            .rejects.toMatchObject({ statusCode: 409 });
    });

    it("allows repeated brand-process deactivation", async () => {
        vi.mocked(brandProcessRepository.lockBrandProcess).mockResolvedValue({
            ...brandProcess,
            isActive: false
        });
        await expect(brandProcessService.deactivateBrandProcess(81))
            .resolves.toMatchObject({ isActive: false });
    });
});
