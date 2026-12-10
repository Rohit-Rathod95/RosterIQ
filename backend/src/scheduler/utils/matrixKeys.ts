export function matrixKey(brandProcessId: number, date: string): string {
    return `${brandProcessId}:${date}`;
}

export function employeeDateKey(employeeId: number, date: string): string {
    return `${employeeId}:${date}`;
}
