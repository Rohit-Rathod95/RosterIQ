import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    deactivateBrandProcess, getBrandProcess, updateBrandProcess
} from "../controllers/brandProcess.controller.js";
import { validate } from "../middleware/validate.js";
import {
    brandProcessIdSchema, updateBrandProcessSchema
} from "../schemas/brandProcess.schema.js";
import {
    brandProcessEmployeeQuerySchema,
    eligibleEmployeeQuerySchema
} from "../schemas/allocation.schema.js";
import {
    getBrandProcessEmployees,
    getEligibleEmployees
} from "../controllers/allocation.controller.js";

const router = Router();

function validateParams(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."), message: issue.message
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
                    field: issue.path.join("."), message: issue.message
                }))
            });
            return;
        }
        req.validatedQuery = result.data;
        next();
    };
}

router.get("/:id", validateParams(brandProcessIdSchema), getBrandProcess);
router.patch(
    "/:id",
    validateParams(brandProcessIdSchema),
    validate(updateBrandProcessSchema),
    updateBrandProcess
);
router.delete("/:id", validateParams(brandProcessIdSchema), deactivateBrandProcess);
router.get(
    "/:id/employees",
    validateParams(brandProcessIdSchema),
    validateQuery(brandProcessEmployeeQuerySchema),
    getBrandProcessEmployees
);
router.get(
    "/:id/eligible-employees",
    validateParams(brandProcessIdSchema),
    validateQuery(eligibleEmployeeQuerySchema),
    getEligibleEmployees
);

export default router;
