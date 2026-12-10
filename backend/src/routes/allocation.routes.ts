import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    createAllocation,
    createBulkAllocations,
    deactivateAllocation,
    getAllocation,
    listAllocations,
    updateAllocation
} from "../controllers/allocation.controller.js";
import { validate } from "../middleware/validate.js";
import {
    allocationIdSchema,
    allocationListQuerySchema,
    bulkCreateAllocationSchema,
    createAllocationSchema,
    updateAllocationSchema
} from "../schemas/allocation.schema.js";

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

router.get("/", validateQuery(allocationListQuerySchema), listAllocations);
router.post("/bulk", validate(bulkCreateAllocationSchema), createBulkAllocations);
router.get("/:id", validateParams(allocationIdSchema), getAllocation);
router.post("/", validate(createAllocationSchema), createAllocation);
router.patch("/:id", validateParams(allocationIdSchema), validate(updateAllocationSchema), updateAllocation);
router.delete("/:id", validateParams(allocationIdSchema), deactivateAllocation);

export default router;
