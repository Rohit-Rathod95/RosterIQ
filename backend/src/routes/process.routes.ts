import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    createProcess, deactivateProcess, getProcess, listProcesses, updateProcess
} from "../controllers/process.controller.js";
import { validate } from "../middleware/validate.js";
import {
    createProcessSchema, processIdSchema, processListQuerySchema, updateProcessSchema
} from "../schemas/process.schema.js";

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

router.get("/", validateQuery(processListQuerySchema), listProcesses);
router.get("/:id", validateParams(processIdSchema), getProcess);
router.post("/", validate(createProcessSchema), createProcess);
router.patch("/:id", validateParams(processIdSchema), validate(updateProcessSchema), updateProcess);
router.delete("/:id", validateParams(processIdSchema), deactivateProcess);

export default router;
