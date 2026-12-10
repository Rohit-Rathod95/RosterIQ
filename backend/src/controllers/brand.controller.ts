import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as brandService from "../services/brand.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    BrandDetails,
    BrandEmployee,
    BrandEmployeeFilters,
    BrandListFilters,
    CreateBrandInput,
    PaginatedBrandResponse,
    UpdateBrandInput
} from "../types/brand.types.js";

export const listBrands = asyncHandler(async (req: Request, res: Response) => {
    const data = await brandService.listBrands(req.validatedQuery as BrandListFilters);
    const response: ApiResponse<PaginatedBrandResponse> = {
        success: true, message: "Brands fetched successfully", data
    };
    res.status(200).json(response);
});

export const getBrand = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandService.getBrand(id);
    res.status(200).json({
        success: true, message: "Brand fetched successfully", data
    } satisfies ApiResponse<BrandDetails>);
});

export const createBrand = asyncHandler(async (req: Request, res: Response) => {
    const data = await brandService.createBrand(req.body as CreateBrandInput);
    res.status(201).json({
        success: true, message: "Brand created successfully", data
    } satisfies ApiResponse<BrandDetails>);
});

export const updateBrand = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandService.updateBrand(id, req.body as UpdateBrandInput);
    res.status(200).json({
        success: true, message: "Brand updated successfully", data
    } satisfies ApiResponse<BrandDetails>);
});

export const deactivateBrand = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandService.deactivateBrand(id);
    res.status(200).json({
        success: true, message: "Brand deactivated successfully", data
    } satisfies ApiResponse<BrandDetails>);
});

export const getBrandEmployees = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await brandService.getBrandEmployees(
        id,
        req.validatedQuery as BrandEmployeeFilters
    );
    res.status(200).json({
        success: true, message: "Brand employees fetched successfully", data
    } satisfies ApiResponse<BrandEmployee[]>);
});
