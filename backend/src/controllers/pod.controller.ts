import type { Request, Response } from "express";

import { asyncHandler } from "../utils/asyncHandler.js";
import * as podService from "../services/pod.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    CreatePodInput,
    PaginatedPodResponse,
    PodBrand,
    PodEmployee,
    PodListFilters,
    PodSummary,
    UpdatePodInput
} from "../types/pod.types.js";

export const listPods = asyncHandler(async (req: Request, res: Response) => {
    const filters = req.validatedQuery as PodListFilters;
    const data = await podService.listPods(filters);

    const response: ApiResponse<PaginatedPodResponse> = {
        success: true,
        message: "PODs fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const getPod = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await podService.getPod(id);

    const response: ApiResponse<PodSummary> = {
        success: true,
        message: "POD fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const createPod = asyncHandler(async (req: Request, res: Response) => {
    const data = await podService.createPod(req.body as CreatePodInput);

    const response: ApiResponse<PodSummary> = {
        success: true,
        message: "POD created successfully",
        data
    };
    res.status(201).json(response);
});

export const updatePod = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await podService.updatePod(id, req.body as UpdatePodInput);

    const response: ApiResponse<PodSummary> = {
        success: true,
        message: "POD updated successfully",
        data
    };
    res.status(200).json(response);
});

export const deactivatePod = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await podService.deactivatePod(id);

    const response: ApiResponse<PodSummary> = {
        success: true,
        message: "POD deactivated successfully",
        data
    };
    res.status(200).json(response);
});

export const getPodEmployees = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const { isActive } = req.validatedQuery as { isActive?: boolean };
    const data = await podService.getPodEmployees(id, isActive);

    const response: ApiResponse<PodEmployee[]> = {
        success: true,
        message: "POD employees fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const getPodBrands = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const { isActive } = req.validatedQuery as { isActive?: boolean };
    const data = await podService.getPodBrands(id, isActive);

    const response: ApiResponse<PodBrand[]> = {
        success: true,
        message: "POD brands fetched successfully",
        data
    };
    res.status(200).json(response);
});
