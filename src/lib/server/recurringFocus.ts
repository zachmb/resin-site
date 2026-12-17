import { createHash } from 'node:crypto';

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DAY_BY_ABBREVIATION: Record<string, number> = {
    sun: 0,
    mon: 1,
    tue: 2,
    wed: 3,
    thu: 4,
    fri: 5,
    sat: 6
};

export function normalizeTimeZone(value: unknown): string {
    const candidate = typeof value === 'string' ? value.trim().slice(0, 64) : '';
    if (!candidate) return 'UTC';
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
        return candidate;
    } catch {
        return 'UTC';
    }
}

function dateTimeParts(date: Date, timeZone: string) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    return {
        year: values.year,
        month: values.month,
        day: values.day,
        hour: values.hour,
        minute: values.minute,
        second: values.second
    };
}

function zonedDateTime(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date | null {
    const desired = Date.UTC(year, month - 1, day, hour, minute, 0);
    let timestamp = desired;

    for (let attempt = 0; attempt < 4; attempt += 1) {
        const actual = dateTimeParts(new Date(timestamp), timeZone);
        const actualAsUtc = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second);
        const adjustment = desired - actualAsUtc;
        timestamp += adjustment;
        if (adjustment === 0) break;
    }

    const result = new Date(timestamp);
    const verified = dateTimeParts(result, timeZone);
    return verified.year === year && verified.month === month && verified.day === day &&
        verified.hour === hour && verified.minute === minute
        ? result
        : null;
}

export function timeStringInTimeZone(date: Date, timeZone: string): string {
    const parts = dateTimeParts(date, normalizeTimeZone(timeZone));
    return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function recurringFocusSessionId(automationId: string, start: Date): string {
    const bytes = createHash('sha256')
        .update(`${automationId}\u0000${start.toISOString()}`)
        .digest()
        .subarray(0, 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x50;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = bytes.toString('hex');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function recurringFocusStarts(
    now: Date,
    daysOfWeek: string,
    time: string,
    timeZone: string,
    maximum: number
): Date[] {
    const timeMatch = TIME_RE.exec(time);
    if (!timeMatch || maximum <= 0) return [];

    const targetDays = new Set(
        daysOfWeek
            .split(',')
            .map((day) => DAY_BY_ABBREVIATION[day.trim().slice(0, 3).toLowerCase()])
            .filter((day): day is number => day !== undefined)
    );
    if (targetDays.size === 0) return [];

    const safeTimeZone = normalizeTimeZone(timeZone);
    const localToday = dateTimeParts(now, safeTimeZone);
    const calendarDate = new Date(Date.UTC(localToday.year, localToday.month - 1, localToday.day));
    const starts: Date[] = [];

    for (let offset = 0; offset <= 7 && starts.length < maximum; offset += 1) {
        const date = new Date(calendarDate.getTime() + offset * 24 * 60 * 60 * 1000);
        if (!targetDays.has(date.getUTCDay())) continue;
        const start = zonedDateTime(
            date.getUTCFullYear(),
            date.getUTCMonth() + 1,
            date.getUTCDate(),
            Number(timeMatch[1]),
            Number(timeMatch[2]),
            safeTimeZone
        );
        if (start && start > now) starts.push(start);
    }

    return starts;
}
