import type { Request, Response } from "express";

import { asyncHandler } from "../utils/asyncHandler.js";
import * as allocationService from "../services/allocation.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    AllocatedEmployee,
    AllocationListFilters,
    BulkCreateAllocationInput,
    CreateAllocationInput,
    EligibleEmployeesResponse,
    EmployeeAllocation,
    PaginatedAllocationResponse,
    UpdateAllocationInput
} from "../types/allocation.types.js";

export const listAllocations = asyncHandler(async (req: Request, res: Response) => {
    const data = await allocationService.listAllocations(
        req.validatedQuery as AllocationListFilters
    );
    res.status(200).json({
        success: true, message: "Allocations fetched successfully", data
    } satisfies ApiResponse<PaginatedAllocationResponse>);
});

export const getAllocation = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await allocationService.getAllocation(id);
    res.status(200).json({
        success: true, message: "Allocation fetched successfully", data
    } satisfies ApiResponse<EmployeeAllocation>);
});

export const createAllocation = asyncHandler(async (req: Request, res: Response) => {
    const data = await allocationService.createAllocation(
        req.body as CreateAllocationInput
    );
    res.status(201).json({
        success: true, message: "Allocation created successfully", data
    } satisfies ApiResponse<EmployeeAllocation>);
});

export const createBulkAllocations = asyncHandler(async (req: Request, res: Response) => {
    const data = await allocationService.createBulkAllocations(
        req.body as BulkCreateAllocationInput
    );
    res.status(201).json({
        success: true,
        message: "Bulk allocations created successfully",
        data
    });
});

export const updateAllocation = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await allocationService.updateAllocation(
        id,
        req.body as UpdateAllocationInput
    );
    res.status(200).json({
        success: true, message: "Allocation updated successfully", data
    } satisfies ApiResponse<EmployeeAllocation>);
});

export const deactivateAllocation = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await allocationService.deactivateAllocation(id);
    res.status(200).json({
        success: true, message: "Allocation deactivated successfully", data
    } satisfies ApiResponse<EmployeeAllocation>);
});

export const getBrandProcessEmployees = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await allocationService.getBrandProcessEmployees(
        id,
        req.validatedQuery as {
            allocationType?: "PRIMARY" | "BACKUP";
            employeeIsActive?: boolean;
            allocationIsActive?: boolean;
        }
    );
    res.status(200).json({
        success: true, message: "Brand-process employees fetched successfully", data
    } satisfies ApiResponse<AllocatedEmployee[]>);
});

export const getEligibleEmployees = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const { allocationType, minSkillLevel } = req.validatedQuery as {
        allocationType?: "PRIMARY" | "BACKUP";
        minSkillLevel?: number;
    };
    const data = await allocationService.getEligibleEmployees(
        id,
        allocationType,
        minSkillLevel
    );
    res.status(200).json({
        success: true, message: "Eligible employees fetched successfully", data
    } satisfies ApiResponse<EligibleEmployeesResponse>);
});
