import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { validate } from "../middleware/validate.js";
import {
    createLeaveSchema, leaveIdSchema, leaveListQuerySchema, updateLeaveSchema
} from "../schemas/leave.schema.js";
import {
    approveLeave, cancelLeave, createLeave, getLeave, listLeaves, rejectLeave, updateLeave
} from "../controllers/leave.controller.js";
const router = Router();
function params(schema: ZodType) { return (req:Request,res:Response,next:NextFunction) => { const r=schema.safeParse(req.params); if(!r.success){res.status(400).json({success:false,message:"Validation failed",errors:r.error.issues});return;} req.validatedParams=r.data; next(); }; }
function query(schema: ZodType) { return (req:Request,res:Response,next:NextFunction) => { const r=schema.safeParse(req.query); if(!r.success){res.status(400).json({success:false,message:"Validation failed",errors:r.error.issues});return;} req.validatedQuery=r.data; next(); }; }
router.get("/", query(leaveListQuerySchema), listLeaves);
router.post("/", validate(createLeaveSchema), createLeave);
router.get("/:id", params(leaveIdSchema), getLeave);
router.patch("/:id", params(leaveIdSchema), validate(updateLeaveSchema), updateLeave);
router.patch("/:id/approve", params(leaveIdSchema), approveLeave);
router.patch("/:id/reject", params(leaveIdSchema), rejectLeave);
router.patch("/:id/cancel", params(leaveIdSchema), cancelLeave);
export default router;
