import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppError } from "../src/utils/AppError.js";

vi.mock("../src/repositories/pod.repository.js", () => ({
    findAllPods: vi.fn(),
    countPods: vi.fn(),
    findPodById: vi.fn(),
    createPod: vi.fn(),
    updatePod: vi.fn(),
    deactivatePod: vi.fn(),
    countActivePodDependencies: vi.fn(),
    findPodEmployees: vi.fn(),
    findPodBrands: vi.fn()
}));

vi.mock("../src/utils/database.js", () => ({
    transaction: vi.fn(async (callback: (client: object) => Promise<unknown>) =>
        callback({}))
}));

import * as podRepository from "../src/repositories/pod.repository.js";
import * as podService from "../src/services/pod.service.js";

const pod = {
    id: 1,
    name: "POD Alpha",
    description: "Test POD",
    isActive: true,
    createdAt: "2026-01-01 00:00:00+00",
    activeEmployeeCount: 0,
    activeBrandCount: 0,
    podLead: null
};

describe("POD service", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("returns 404 for a nonexistent POD", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(null);
        await expect(podService.getPod(999)).rejects.toMatchObject({
            statusCode: 404,
            message: "POD not found"
        } satisfies Partial<AppError>);
    });

    it("creates a valid POD", async () => {
        vi.mocked(podRepository.createPod).mockResolvedValue(pod);
        await expect(podService.createPod({
            name: "POD Alpha",
            description: "Test POD"
        })).resolves.toEqual(pod);
    });

    it("converts duplicate POD names to HTTP 409", async () => {
        vi.mocked(podRepository.createPod).mockRejectedValue({ code: "23505" });
        await expect(podService.createPod({
            name: "POD Alpha"
        })).rejects.toMatchObject({
            statusCode: 409,
            message: "POD name already exists"
        } satisfies Partial<AppError>);
    });

    it("rejects an update to a nonexistent POD", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(null);
        await expect(podService.updatePod(999, { name: "POD Updated" }))
            .rejects.toMatchObject({ statusCode: 404 });
    });

    it("rejects deactivation when active employees exist", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(pod);
        vi.mocked(podRepository.countActivePodDependencies).mockResolvedValue({
            employeeCount: 3,
            brandCount: 0
        });
        await expect(podService.deactivatePod(1)).rejects.toMatchObject({
            statusCode: 409,
            message: "Cannot deactivate POD because it contains 3 active employee(s)"
        } satisfies Partial<AppError>);
    });

    it("rejects deactivation when active brands exist", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(pod);
        vi.mocked(podRepository.countActivePodDependencies).mockResolvedValue({
            employeeCount: 0,
            brandCount: 2
        });
        await expect(podService.deactivatePod(1)).rejects.toMatchObject({
            statusCode: 409
        });
    });

    it("deactivates an empty POD successfully", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(pod);
        vi.mocked(podRepository.countActivePodDependencies).mockResolvedValue({
            employeeCount: 0,
            brandCount: 0
        });
        vi.mocked(podRepository.deactivatePod).mockResolvedValue({
            ...pod,
            isActive: false
        });

        await expect(podService.deactivatePod(1)).resolves.toMatchObject({
            isActive: false
        });
    });

    it("treats repeated deactivation as success", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue({
            ...pod,
            isActive: false
        });
        await expect(podService.deactivatePod(1)).resolves.toMatchObject({
            isActive: false
        });
        expect(podRepository.deactivatePod).not.toHaveBeenCalled();
    });

    it("returns an empty employee array for an existing POD", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(pod);
        vi.mocked(podRepository.findPodEmployees).mockResolvedValue([]);
        await expect(podService.getPodEmployees(1)).resolves.toEqual([]);
    });

    it("returns an empty brand array for an existing POD", async () => {
        vi.mocked(podRepository.findPodById).mockResolvedValue(pod);
        vi.mocked(podRepository.findPodBrands).mockResolvedValue([]);
        await expect(podService.getPodBrands(1)).resolves.toEqual([]);
    });

    it("returns pagination metadata", async () => {
        vi.mocked(podRepository.findAllPods).mockResolvedValue([]);
        vi.mocked(podRepository.countPods).mockResolvedValue(21);
        await expect(podService.listPods({
            isActive: false,
            page: 2,
            limit: 10
        })).resolves.toEqual({
            pods: [],
            pagination: {
                page: 2,
                limit: 10,
                total: 21,
                totalPages: 3
            }
        });
    });
});
