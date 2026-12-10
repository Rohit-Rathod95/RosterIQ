import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as podRepository from "../repositories/pod.repository.js";
import type {
    CreatePodInput,
    PaginatedPodResponse,
    PodBrand,
    PodEmployee,
    PodListFilters,
    PodSummary,
    UpdatePodInput
} from "../types/pod.types.js";

function ensurePodExists(pod: PodSummary | null): PodSummary {
    if (!pod) {
        throw new AppError("POD not found", 404);
    }
    return pod;
}

function isDuplicateError(error: unknown): boolean {
    return typeof error === "object"
        && error !== null
        && "code" in error
        && error.code === "23505";
}

export async function listPods(filters: PodListFilters): Promise<PaginatedPodResponse> {
    const [pods, total] = await Promise.all([
        podRepository.findAllPods(filters),
        podRepository.countPods(filters)
    ]);

    return {
        pods,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit)
        }
    };
}

export async function getPod(id: number): Promise<PodSummary> {
    return ensurePodExists(await podRepository.findPodById(id));
}

export async function createPod(input: CreatePodInput): Promise<PodSummary> {
    try {
        return await podRepository.createPod(input);
    } catch (error) {
        if (isDuplicateError(error)) {
            throw new AppError("POD name already exists", 409);
        }
        throw error;
    }
}

export async function updatePod(id: number, input: UpdatePodInput): Promise<PodSummary> {
    const existing = await podRepository.findPodById(id);
    ensurePodExists(existing);

    try {
        return ensurePodExists(await podRepository.updatePod(id, input));
    } catch (error) {
        if (isDuplicateError(error)) {
            throw new AppError("POD name already exists", 409);
        }
        throw error;
    }
}

export async function deactivatePod(id: number): Promise<PodSummary> {
    return transaction(async (client) => {
        const existing = await podRepository.findPodById(id, client);
        if (!existing) {
            throw new AppError("POD not found", 404);
        }

        if (!existing.isActive) {
            return existing;
        }

        const dependencies = await podRepository.countActivePodDependencies(id, client);
        if (dependencies.employeeCount > 0 || dependencies.brandCount > 0) {
            const parts: string[] = [];
            if (dependencies.employeeCount > 0) {
                parts.push(`${dependencies.employeeCount} active employee(s)`);
            }
            if (dependencies.brandCount > 0) {
                parts.push(`${dependencies.brandCount} active brand(s)`);
            }
            throw new AppError(
                `Cannot deactivate POD because it contains ${parts.join(" and ")}`,
                409
            );
        }

        return ensurePodExists(await podRepository.deactivatePod(id, client));
    });
}

export async function getPodEmployees(
    podId: number,
    isActive?: boolean
): Promise<PodEmployee[]> {
    ensurePodExists(await podRepository.findPodById(podId));
    return podRepository.findPodEmployees(podId, isActive);
}

export async function getPodBrands(
    podId: number,
    isActive?: boolean
): Promise<PodBrand[]> {
    ensurePodExists(await podRepository.findPodById(podId));
    return podRepository.findPodBrands(podId, isActive);
}
