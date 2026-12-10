import { addDays } from "../../utils/date.js";

export function enumerateRollingWindows(
    startDate: string,
    endDate: string
): Array<{ startDate: string; endDate: string }> {
    const windows: Array<{ startDate: string; endDate: string }> = [];
    let cursor = startDate;
    while (cursor <= endDate) {
        const windowEnd = addDays(cursor, 6);
        if (windowEnd > endDate) break;
        windows.push({ startDate: cursor, endDate: windowEnd });
        cursor = addDays(cursor, 1);
    }
    return windows;
}

export function countWorkingDates(
    windowStart: string,
    windowEnd: string,
    workingDates: ReadonlySet<string>
): number {
    let count = 0;
    let date = windowStart;
    while (date <= windowEnd) {
        if (workingDates.has(date)) count++;
        date = addDays(date, 1);
    }
    return count;
}

export function countConfirmedRestDates(
    windowStart: string,
    windowEnd: string,
    restDates: ReadonlySet<string>
): number {
    let count = 0;
    let date = windowStart;
    while (date <= windowEnd) {
        if (restDates.has(date)) count++;
        date = addDays(date, 1);
    }
    return count;
}
