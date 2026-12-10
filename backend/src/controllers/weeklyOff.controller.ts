import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as service from "../services/weeklyOff.service.js";
import { getEmployeeWeeklyOffs } from "../services/weeklyOff.service.js";
export const createWeeklyOff = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await service.createWeeklyOff(id, req.body);
    res.status(201).json({ success: true, message: "Weekly-off preference created successfully", data });
});
export const updateWeeklyOff = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await service.updateWeeklyOff(id, req.body);
    res.status(200).json({ success: true, message: "Weekly-off preference updated successfully", data });
});
export const deactivateWeeklyOff = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await service.deactivateWeeklyOff(id);
    res.status(200).json({ success: true, message: "Weekly-off preference deactivated successfully", data });
});
