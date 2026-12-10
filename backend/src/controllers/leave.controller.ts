import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as service from "../services/leave.service.js";

export const listLeaves = asyncHandler(async (req: Request, res: Response) => {
    const data = await service.listLeaves(req.validatedQuery as never);
    res.status(200).json({ success: true, message: "Leaves fetched successfully", data });
});
export const getLeave = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Leave fetched successfully", data: await service.getLeave(id) });
});
export const createLeave = asyncHandler(async (req: Request, res: Response) => {
    const data = await service.createLeave(req.body);
    res.status(201).json({ success: true, message: "Leave request created successfully", data });
});
export const updateLeave = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Leave request updated successfully", data: await service.updateLeave(id, req.body) });
});
export const approveLeave = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const actorHeader = req.header("X-Development-Actor-Employee-Id");
    const actorId = actorHeader ? Number(actorHeader) : undefined;
    if (actorHeader && (!Number.isInteger(actorId) || (actorId ?? 0) <= 0)) {
        res.status(400).json({ success: false, message: "Invalid development actor employee ID" });
        return;
    }
    const data = await service.approveLeave(id, actorId);
    res.status(200).json({ success: true, message: "Leave approved successfully", data });
});
export const rejectLeave = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Leave rejected successfully", data: await service.rejectLeave(id) });
});
export const cancelLeave = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Leave cancelled successfully", data: await service.cancelLeave(id) });
});
