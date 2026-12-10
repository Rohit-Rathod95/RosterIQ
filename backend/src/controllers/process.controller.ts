import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as processService from "../services/process.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    CreateProcessInput,
    PaginatedProcessResponse,
    ProcessListFilters,
    ProcessSummary,
    UpdateProcessInput
} from "../types/process.types.js";

export const listProcesses = asyncHandler(async (req: Request, res: Response) => {
    const data = await processService.listProcesses(req.validatedQuery as ProcessListFilters);
    res.status(200).json({
        success: true, message: "Processes fetched successfully", data
    } satisfies ApiResponse<PaginatedProcessResponse>);
});

export const getProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await processService.getProcess(id);
    res.status(200).json({
        success: true, message: "Process fetched successfully", data
    } satisfies ApiResponse<ProcessSummary>);
});

export const createProcess = asyncHandler(async (req: Request, res: Response) => {
    const data = await processService.createProcess(req.body as CreateProcessInput);
    res.status(201).json({
        success: true, message: "Process created successfully", data
    } satisfies ApiResponse<ProcessSummary>);
});

export const updateProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await processService.updateProcess(id, req.body as UpdateProcessInput);
    res.status(200).json({
        success: true, message: "Process updated successfully", data
    } satisfies ApiResponse<ProcessSummary>);
});

export const deactivateProcess = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await processService.deactivateProcess(id);
    res.status(200).json({
        success: true, message: "Process deactivated successfully", data
    } satisfies ApiResponse<ProcessSummary>);
});
