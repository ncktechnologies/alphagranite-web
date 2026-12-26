import { format } from 'date-fns';

/**
 * Dates as the shop tables show them. A date-time keeps the calendar day it was written
 * with (the day part of the text), whatever time zone the browser is in.
 */
export const parseDateForDisplay = (s: string | undefined): Date | undefined => {
    if (!s || typeof s !== 'string' || s.trim() === '') return undefined;
    try {
        const parts = s.split('-');
        if (parts.length === 3) {
            const year = parseInt(parts[0], 10);
            const month = parseInt(parts[1], 10);
            const day = parseInt(parts[2], 10);
            if (isNaN(year) || isNaN(month) || isNaN(day)) return undefined;
            if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
            return new Date(year, month - 1, day);
        }
        if (s.includes('T')) {
            const datePart = s.split('T')[0];
            const dateParts = datePart.split('-');
            if (dateParts.length === 3) {
                const year = parseInt(dateParts[0], 10);
                const month = parseInt(dateParts[1], 10);
                const day = parseInt(dateParts[2], 10);
                if (isNaN(year) || isNaN(month) || isNaN(day)) return undefined;
                if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
                return new Date(year, month - 1, day);
            }
        }
        const d = new Date(s);
        return isNaN(d.getTime()) ? undefined : d;
    } catch {
        return undefined;
    }
};

export const safeFormatDate = (dateStr: string | undefined, formatStr: string): string => {
    const date = parseDateForDisplay(dateStr);
    if (!date || isNaN(date.getTime())) return '—';
    try {
        return format(date, formatStr);
    } catch {
        return '—';
    }
};

/** A picked date range as the days the API filters by; a single picked day is that day only. */
export const pickedDays = (range: { from?: Date; to?: Date } | undefined): { start?: string; end?: string } => {
    if (!range?.from) return {};
    return { start: format(range.from, 'yyyy-MM-dd'), end: format(range.to ?? range.from, 'yyyy-MM-dd') };
};
