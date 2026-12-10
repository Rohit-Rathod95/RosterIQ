export function parseTime(time: string): number {
    if (!/^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/.test(time)) {
        throw new Error("Invalid time");
    }
    const [hours, minutes, seconds = 0] = time.split(":").map(Number);
    return hours * 3600 + minutes * 60 + seconds;
}

export function parseTimeToMinutes(time: string): number {
    return Math.floor(parseTime(time) / 60);
}

export function minutesToTime(minutes: number): string {
    if (!Number.isInteger(minutes) || minutes < 0 || minutes >= 24 * 60) {
        throw new Error("Invalid minutes");
    }
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function intervalDuration(startTime: string, endTime: string): number {
    const start = parseTime(startTime);
    const end = parseTime(endTime);
    if (end <= start) throw new Error("Invalid interval");
    return (end - start) / 60;
}

export function intervalsOverlap(
    startA: string,
    endA: string,
    startB: string,
    endB: string
): boolean {
    const aStart = parseTime(startA);
    const aEnd = parseTime(endA);
    const bStart = parseTime(startB);
    const bEnd = parseTime(endB);
    if (aEnd <= aStart || bEnd <= bStart) throw new Error("Invalid interval");
    return aStart < bEnd && bStart < aEnd;
}

export function findAvailableTimeSlot(
    occupied: Array<{ startTime: string; endTime: string }>,
    durationMinutes: number,
    windowStart = "09:00",
    windowEnd = "18:00"
): { startTime: string; endTime: string } | null {
    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) return null;
    let cursor = parseTimeToMinutes(windowStart);
    const windowEndMinutes = parseTimeToMinutes(windowEnd);
    if (windowEndMinutes <= cursor) return null;

    const sorted = [...occupied].sort((a, b) =>
        parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime)
    );
    for (const interval of sorted) {
        const start = parseTimeToMinutes(interval.startTime);
        const end = parseTimeToMinutes(interval.endTime);
        if (cursor + durationMinutes <= start) break;
        if (cursor < end && start < cursor + durationMinutes) {
            cursor = Math.max(cursor, end);
        }
    }
    if (cursor + durationMinutes <= windowEndMinutes) {
        return {
            startTime: minutesToTime(cursor),
            endTime: minutesToTime(cursor + durationMinutes)
        };
    }
    return null;
}

export function validateAssignmentWindow(
    startTime: string,
    endTime: string,
    assignedMinutes: number
): boolean {
    if (!Number.isInteger(assignedMinutes) || assignedMinutes <= 0) return false;
    try {
        return intervalDuration(startTime, endTime) === assignedMinutes;
    } catch {
        return false;
    }
}
