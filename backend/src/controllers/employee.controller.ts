import type { Request, Response } from "express";

import { asyncHandler } from "../utils/asyncHandler.js";
import * as employeeService from "../services/employee.service.js";
import type { ApiResponse } from "../types/api.types.js";
import type {
    CreateEmployeeInput,
    EmployeeAllocation,
    EmployeeAllocationFilters,
    EmployeeDetails,
    EmployeeLeave,
    EmployeeLeaveFilters,
    EmployeeListFilters,
    EmployeeWeeklyOff,
    PaginatedEmployeeResponse,
    UpdateEmployeeInput
} from "../types/employee.types.js";

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
    const data = await employeeService.listEmployees(
        req.validatedQuery as EmployeeListFilters
    );
    const response: ApiResponse<PaginatedEmployeeResponse> = {
        success: true,
        message: "Employees fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const getEmployee = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.getEmployee(id);
    const response: ApiResponse<EmployeeDetails> = {
        success: true,
        message: "Employee fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
    const data = await employeeService.createEmployee(
        req.body as CreateEmployeeInput
    );
    const response: ApiResponse<EmployeeDetails> = {
        success: true,
        message: "Employee created successfully",
        data
    };
    res.status(201).json(response);
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.updateEmployee(
        id,
        req.body as UpdateEmployeeInput
    );
    const response: ApiResponse<EmployeeDetails> = {
        success: true,
        message: "Employee updated successfully",
        data
    };
    res.status(200).json(response);
});

export const deactivateEmployee = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.deactivateEmployee(id);
    const response: ApiResponse<EmployeeDetails> = {
        success: true,
        message: "Employee deactivated successfully",
        data
    };
    res.status(200).json(response);
});

export const getEmployeeAllocations = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.getEmployeeAllocations(
        id,
        req.validatedQuery as EmployeeAllocationFilters
    );
    const response: ApiResponse<EmployeeAllocation[]> = {
        success: true,
        message: "Employee allocations fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const getEmployeeWeeklyOffs = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.getEmployeeWeeklyOffs(id);
    const response: ApiResponse<EmployeeWeeklyOff[]> = {
        success: true,
        message: "Employee weekly offs fetched successfully",
        data
    };
    res.status(200).json(response);
});

export const getEmployeeLeaves = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.validatedParams as { id: number };
    const data = await employeeService.getEmployeeLeaves(
        id,
        req.validatedQuery as EmployeeLeaveFilters
    );
    const response: ApiResponse<EmployeeLeave[]> = {
        success: true,
        message: "Employee leaves fetched successfully",
        data
    };
    res.status(200).json(response);
});
