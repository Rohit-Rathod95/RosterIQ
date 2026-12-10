import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    createEmployee,
    deactivateEmployee,
    getEmployee,
    getEmployeeAllocations,
    getEmployeeLeaves,
    getEmployeeWeeklyOffs,
    listEmployees,
    updateEmployee
} from "../controllers/employee.controller.js";
import { validate } from "../middleware/validate.js";
import {
    createEmployeeSchema,
    employeeAllocationQuerySchema,
    employeeIdSchema,
    employeeLeaveQuerySchema,
    employeeListQuerySchema,
    updateEmployeeSchema
} from "../schemas/employee.schema.js";
import { createWeeklyOffSchema } from "../schemas/weeklyOff.schema.js";
import { availabilityQuerySchema } from "../schemas/leave.schema.js";
import { createWeeklyOff } from "../controllers/weeklyOff.controller.js";
import { getEmployeeAvailability } from "../services/availability.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

function validateParams(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
            return;
        }
        req.validatedParams = result.data;
        next();
    };
}

function validateQuery(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.query);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
            return;
        }
        req.validatedQuery = result.data;
        next();
    };
}

router.get("/", validateQuery(employeeListQuerySchema), listEmployees);
router.get("/:id", validateParams(employeeIdSchema), getEmployee);
router.post("/", validate(createEmployeeSchema), createEmployee);
router.patch("/:id", validateParams(employeeIdSchema), validate(updateEmployeeSchema), updateEmployee);
router.delete("/:id", validateParams(employeeIdSchema), deactivateEmployee);
router.get(
    "/:id/allocations",
    validateParams(employeeIdSchema),
    validateQuery(employeeAllocationQuerySchema),
    getEmployeeAllocations
);
router.get("/:id/weekly-offs", validateParams(employeeIdSchema), getEmployeeWeeklyOffs);
router.get(
    "/:id/leaves",
    validateParams(employeeIdSchema),
    validateQuery(employeeLeaveQuerySchema),
    getEmployeeLeaves
);
router.post(
    "/:id/weekly-offs",
    validateParams(employeeIdSchema),
    validate(createWeeklyOffSchema),
    createWeeklyOff
);
router.get(
    "/:id/availability",
    validateParams(employeeIdSchema),
    validateQuery(availabilityQuerySchema),
    asyncHandler(async (req: Request, res: Response) => {
        const { id } = req.validatedParams as { id: number };
        const { date } = req.validatedQuery as { date: string };
        const data = await getEmployeeAvailability(id, date);
        res.status(200).json({
            success: true,
            message: "Employee availability fetched successfully",
            data
        });
    })
);

export default router;
