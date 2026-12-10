import { describe, expect, it } from "vitest";

import { createBrandSchema, brandListQuerySchema, updateBrandSchema } from "../src/schemas/brand.schema.js";
import { createProcessSchema, processListQuerySchema, updateProcessSchema } from "../src/schemas/process.schema.js";
import {
    createBrandProcessSchema,
    updateBrandProcessSchema
} from "../src/schemas/brandProcess.schema.js";
import { resolveEffectiveOperatingCalendar } from "../src/utils/operatingCalendar.js";

describe("Brand, process and brand-process schemas", () => {
    it("creates a brand with defaults", () => {
        expect(createBrandSchema.parse({
            name: " TechGear ",
            podId: 10
        })).toMatchObject({
            name: "TechGear",
            podId: 10,
            operatingCalendar: "ALL_DAYS",
            priority: 3
        });
    });

    it("rejects empty and unknown brand updates", () => {
        expect(updateBrandSchema.safeParse({}).success).toBe(false);
        expect(updateBrandSchema.safeParse({ isActive: false }).success).toBe(false);
    });

    it("parses brand filters explicitly", () => {
        expect(brandListQuerySchema.parse({
            isActive: "false",
            podId: "10",
            priority: "5"
        })).toMatchObject({
            isActive: false,
            podId: 10,
            priority: 5,
            page: 1,
            limit: 20
        });
    });

    it("normalizes process codes", () => {
        expect(createProcessSchema.parse({
            code: " qa ",
            name: "Quality Assurance"
        })).toMatchObject({ code: "QA", name: "Quality Assurance" });
    });

    it("rejects invalid process codes and empty updates", () => {
        expect(createProcessSchema.safeParse({ code: "A", name: "Quality" }).success).toBe(false);
        expect(createProcessSchema.safeParse({ code: "QA 1", name: "Quality" }).success).toBe(false);
        expect(updateProcessSchema.safeParse({}).success).toBe(false);
    });

    it("parses process listing filters", () => {
        expect(processListQuerySchema.parse({
            isActive: "false",
            page: "2",
            limit: "25"
        })).toEqual({ isActive: false, page: 2, limit: 25 });
    });

    it("validates a brand-process time window and workload", () => {
        expect(createBrandProcessSchema.parse({
            processId: 4,
            minStaff: 2,
            workloadMinutes: 120,
            operatingCalendar: null,
            windowStart: "09:00",
            windowEnd: "12:00"
        })).toMatchObject({
            processId: 4,
            windowStart: "09:00:00",
            windowEnd: "12:00:00"
        });
    });

    it("rejects missing time-window halves", () => {
        expect(createBrandProcessSchema.safeParse({
            processId: 4,
            windowStart: "09:00"
        }).success).toBe(false);
    });

    it("rejects overnight and reversed windows", () => {
        expect(createBrandProcessSchema.safeParse({
            processId: 4,
            windowStart: "22:00",
            windowEnd: "02:00"
        }).success).toBe(false);
    });

    it("rejects workload exceeding window duration", () => {
        expect(createBrandProcessSchema.safeParse({
            processId: 4,
            workloadMinutes: 181,
            windowStart: "09:00",
            windowEnd: "12:00"
        }).success).toBe(false);
    });

    it("allows clearing windows in an update", () => {
        expect(updateBrandProcessSchema.parse({
            windowStart: null,
            windowEnd: null
        })).toEqual({ windowStart: null, windowEnd: null });
    });

    it("resolves inherited and overridden operating calendars", () => {
        expect(resolveEffectiveOperatingCalendar(null, "EXCLUDE_HOLIDAYS"))
            .toBe("EXCLUDE_HOLIDAYS");
        expect(resolveEffectiveOperatingCalendar("ALL_DAYS", "EXCLUDE_HOLIDAYS"))
            .toBe("ALL_DAYS");
    });
});
