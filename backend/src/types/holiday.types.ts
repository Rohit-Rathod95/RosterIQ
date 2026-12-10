export interface PublicHoliday {
    id: number;
    holidayDate: string;
    name: string;
    description: string | null;
    createdAt: string;
}

export interface CreateHolidayInput {
    holidayDate: string;
    name: string;
    description?: string | null;
}

export interface UpdateHolidayInput {
    holidayDate?: string;
    name?: string;
    description?: string | null;
}

export interface HolidayListFilters {
    year?: number;
    month?: number;
    fromDate?: string;
    toDate?: string;
    search?: string;
    page: number;
    limit: number;
}
