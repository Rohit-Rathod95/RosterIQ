import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as service from "../services/coverageRequirement.service.js";
export const listCoverageRequirements = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success:true, message:"Coverage requirements fetched successfully", data: await service.listCoverageRequirements(id) });
});
export const createCoverageRequirement = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(201).json({ success:true, message:"Coverage requirement created successfully", data: await service.createCoverageRequirement(id, req.body) });
});
export const updateCoverageRequirement = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success:true, message:"Coverage requirement updated successfully", data: await service.updateCoverageRequirement(id, req.body) });
});
export const deleteCoverageRequirement = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    await service.deleteCoverageRequirement(id);
    res.status(200).json({ success:true, message:"Coverage requirement deleted successfully" });
});
