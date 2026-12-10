import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as brandProcessService from "../services/brandProcess.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    BrandProcess,
    CreateBrandProcessInput,
    UpdateBrandProcessInput
} from "../types/brandProcess.types.js";

export const listBrandProcesses = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const { isActive } = req.validatedQuery as { isActive?: boolean };
    const data = await brandProcessService.listBrandProcesses(id, isActive);
    res.status(200).json({
        success: true, message: "Brand processes fetched successfully", data
    } satisfies ApiResponse<BrandProcess[]>);
});

export const createBrandProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandProcessService.createBrandProcess(
        id,
        req.body as CreateBrandProcessInput
    );
    res.status(201).json({
        success: true, message: "Brand-process configuration created successfully", data
    } satisfies ApiResponse<BrandProcess>);
});

export const getBrandProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandProcessService.getBrandProcess(id);
    res.status(200).json({
        success: true, message: "Brand-process configuration fetched successfully", data
    } satisfies ApiResponse<BrandProcess>);
});

export const updateBrandProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandProcessService.updateBrandProcess(
        id,
        req.body as UpdateBrandProcessInput
    );
    res.status(200).json({
        success: true, message: "Brand-process configuration updated successfully", data
    } satisfies ApiResponse<BrandProcess>);
});

export const deactivateBrandProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandProcessService.deactivateBrandProcess(id);
    res.status(200).json({
        success: true, message: "Brand-process configuration deactivated successfully", data
    } satisfies ApiResponse<BrandProcess>);
});
