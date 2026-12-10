import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as brandRepository from "../repositories/brand.repository.js";
import type {
    BrandDetails,
    BrandEmployee,
    BrandEmployeeFilters,
    BrandListFilters,
    CreateBrandInput,
    PaginatedBrandResponse,
    UpdateBrandInput
} from "../types/brand.types.js";

function ensureBrand<T>(brand: T | null): T {
    if (!brand) throw new AppError("Brand not found", 404);
    return brand;
}

function duplicate(error: unknown): boolean {
    return typeof error === "object" && error !== null
        && "code" in error && error.code === "23505";
}

export async function listBrands(filters: BrandListFilters): Promise<PaginatedBrandResponse> {
    const [brands, total] = await Promise.all([
        brandRepository.findAllBrands(filters),
        brandRepository.countBrands(filters)
    ]);
    return {
        brands,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit)
        }
    };
}

export async function getBrand(id: number): Promise<BrandDetails> {
    return ensureBrand(await brandRepository.findBrandById(id));
}

export async function createBrand(input: CreateBrandInput): Promise<BrandDetails> {
    return transaction(async (client) => {
        const pod = await brandRepository.findActivePodForUpdate(input.podId, client);
        if (!pod) throw new AppError("POD not found or inactive", 409);
        try {
            return ensureBrand(await brandRepository.createBrand(input, client));
        } catch (error) {
            if (duplicate(error)) throw new AppError("Brand name already exists", 409);
            throw error;
        }
    });
}

export async function updateBrand(id: number, input: UpdateBrandInput): Promise<BrandDetails> {
    return transaction(async (client) => {
        const existing = await brandRepository.findBrandById(id, client);
        ensureBrand(existing);

        if (input.podId !== undefined) {
            const pod = await brandRepository.findActivePodForUpdate(input.podId, client);
            if (!pod) throw new AppError("POD not found or inactive", 409);
        }
        if (input.podId !== undefined || input.operatingCalendar !== undefined) {
            const dependencies = await brandRepository.countBrandDependencies(id, client);
            if (dependencies.publishedAssignmentCount > 0) {
                throw new AppError(
                    "Cannot change POD or operating calendar while current or future published roster assignments depend on this brand. Roster repair is required",
                    409
                );
            }
        }
        try {
            return ensureBrand(await brandRepository.updateBrand(id, input, client));
        } catch (error) {
            if (duplicate(error)) throw new AppError("Brand name already exists", 409);
            throw error;
        }
    });
}

export async function deactivateBrand(id: number): Promise<BrandDetails> {
    return transaction(async (client) => {
        const locked = await brandRepository.lockBrand(id, client);
        if (!locked) throw new AppError("Brand not found", 404);
        if (!locked.isActive) {
            return ensureBrand(await brandRepository.findBrandById(id, client));
        }
        const dependencies = await brandRepository.countBrandDependencies(id, client);
        const blockers: string[] = [];
        if (dependencies.brandProcessCount > 0) {
            blockers.push(`${dependencies.brandProcessCount} active brand-process configuration(s)`);
        }
        if (dependencies.allocationCount > 0) {
            blockers.push(`${dependencies.allocationCount} active employee allocation(s)`);
        }
        if (dependencies.publishedAssignmentCount > 0) {
            blockers.push(`${dependencies.publishedAssignmentCount} current or future published roster assignment(s)`);
        }
        if (blockers.length) {
            throw new AppError(`Cannot deactivate brand because it has ${blockers.join(" and ")}`, 409);
        }
        return ensureBrand(await brandRepository.deactivateBrand(id, client));
    });
}

export async function getBrandEmployees(
    id: number,
    filters: BrandEmployeeFilters
): Promise<BrandEmployee[]> {
    ensureBrand(await brandRepository.findBrandById(id));
    return brandRepository.findBrandEmployees(id, filters);
}
