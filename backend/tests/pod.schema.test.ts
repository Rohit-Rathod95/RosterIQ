import { describe, expect, it } from "vitest";

import {
    createPodSchema,
    podDependencyQuerySchema,
    podIdSchema,
    podListQuerySchema,
    updatePodSchema
} from "../src/schemas/pod.schema.js";

describe("POD schemas", () => {
    it("trims a valid POD name and accepts a nullable description", () => {
        expect(createPodSchema.parse({
            name: "  POD Delta  ",
            description: null
        })).toEqual({
            name: "POD Delta",
            description: null
        });
    });

    it("rejects an empty POD name", () => {
        expect(createPodSchema.safeParse({ name: " " }).success).toBe(false);
    });

    it("rejects an empty update", () => {
        expect(updatePodSchema.safeParse({}).success).toBe(false);
    });

    it("rejects unknown update fields", () => {
        expect(updatePodSchema.safeParse({ isActive: false }).success).toBe(false);
    });

    it.each(["abc", "-1", "0", "1.5", "12abc"])(
        "rejects invalid POD ID %s",
        (id) => {
            expect(podIdSchema.safeParse({ id }).success).toBe(false);
        }
    );

    it("parses false as a boolean without coerce.boolean behavior", () => {
        const parsed = podDependencyQuerySchema.parse({ isActive: "false" });
        expect(parsed.isActive).toBe(false);
    });

    it("defaults listing isActive to true and parses pagination", () => {
        const parsed = podListQuerySchema.parse({
            search: "  Alpha  ",
            page: "2",
            limit: "25"
        });
        expect(parsed).toEqual({
            search: "Alpha",
            isActive: true,
            page: 2,
            limit: 25
        });
    });

    it("rejects negative or excessive pagination", () => {
        expect(podListQuerySchema.safeParse({ page: "-1" }).success).toBe(false);
        expect(podListQuerySchema.safeParse({ limit: "101" }).success).toBe(false);
    });
});
