import type { OperatingCalendar } from "../types/brand.types.js";

export function resolveEffectiveOperatingCalendar(
    brandProcessCalendar: OperatingCalendar | null,
    brandCalendar: OperatingCalendar
): OperatingCalendar {
    return brandProcessCalendar ?? brandCalendar;
}
