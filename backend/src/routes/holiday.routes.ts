import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { validate } from "../middleware/validate.js";
import { createHolidaySchema, holidayIdSchema, holidayListQuerySchema, updateHolidaySchema } from "../schemas/holiday.schema.js";
import { createHoliday, deleteHoliday, getHoliday, listHolidays, updateHoliday } from "../controllers/holiday.controller.js";
const router = Router();
function params(schema: ZodType) { return (req: Request, res: Response, next: NextFunction) => { const r=schema.safeParse(req.params); if(!r.success){res.status(400).json({success:false,message:"Validation failed",errors:r.error.issues});return;} req.validatedParams=r.data; next(); }; }
function query(schema: ZodType) { return (req: Request, res: Response, next: NextFunction) => { const r=schema.safeParse(req.query); if(!r.success){res.status(400).json({success:false,message:"Validation failed",errors:r.error.issues});return;} req.validatedQuery=r.data; next(); }; }
router.get("/", query(holidayListQuerySchema), listHolidays);
router.get("/:id", params(holidayIdSchema), getHoliday);
router.post("/", validate(createHolidaySchema), createHoliday);
router.patch("/:id", params(holidayIdSchema), validate(updateHolidaySchema), updateHoliday);
router.delete("/:id", params(holidayIdSchema), deleteHoliday);
export default router;
