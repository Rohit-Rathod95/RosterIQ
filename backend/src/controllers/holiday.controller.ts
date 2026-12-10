import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as service from "../services/holiday.service.js";
import type { ApiResponse, Pagination } from "../types/api.types.js";
import type { PublicHoliday } from "../types/holiday.types.js";

export const listHolidays = asyncHandler(async (req, res) => {
    const data = await service.listHolidays(req.validatedQuery as never);
    res.status(200).json({ success: true, message: "Holidays fetched successfully", data } satisfies ApiResponse<{ holidays: PublicHoliday[]; pagination: Pagination }>);
});
export const getHoliday = asyncHandler(async (req, res) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Holiday fetched successfully", data: await service.getHoliday(id) } satisfies ApiResponse<PublicHoliday>);
});
export const createHoliday = asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, message: "Holiday created successfully", data: await service.createHoliday(req.body) } satisfies ApiResponse<PublicHoliday>);
});
export const updateHoliday = asyncHandler(async (req, res) => {
    const { id } = req.validatedParams as { id: number };
    res.status(200).json({ success: true, message: "Holiday updated successfully", data: await service.updateHoliday(id, req.body) } satisfies ApiResponse<PublicHoliday>);
});
export const deleteHoliday = asyncHandler(async (req, res) => {
    const { id } = req.validatedParams as { id: number };
    await service.deleteHoliday(id);
    res.status(200).json({ success: true, message: "Holiday deleted successfully" });
});
