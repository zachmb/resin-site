const WEEKDAY_INDEX: Record<string, number> = {
	Sun: 0,
	Mon: 1,
	Tue: 2,
	Wed: 3,
	Thu: 4,
	Fri: 5,
	Sat: 6
};

function dateTimeParts(date: Date, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(date);
	const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
	return {
		year: Number(values.year),
		month: Number(values.month),
		day: Number(values.day),
		hour: Number(values.hour),
		minute: Number(values.minute),
		second: Number(values.second)
	};
}

function localDateTimeToUtc(
	year: number,
	month: number,
	day: number,
	timeZone: string
): Date {
	const targetWallTime = Date.UTC(year, month - 1, day);
	let instant = targetWallTime;

	for (let attempt = 0; attempt < 3; attempt += 1) {
		const parts = dateTimeParts(new Date(instant), timeZone);
		const representedWallTime = Date.UTC(
			parts.year,
			parts.month - 1,
			parts.day,
			parts.hour,
			parts.minute,
			parts.second
		);
		const adjusted = targetWallTime - (representedWallTime - instant);
		if (adjusted === instant) break;
		instant = adjusted;
	}

	return new Date(instant);
}

export function dateStringInTimezone(date: Date, timeZone: string): string {
	if (!Number.isFinite(date.getTime())) return '';
	try {
		const parts = dateTimeParts(date, timeZone);
		return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
	} catch {
		return date.toISOString().slice(0, 10);
	}
}

export function dayBoundsInTimezone(date: Date, timeZone: string, dayOffset = 0): { start: Date; end: Date } {
	try {
		const local = dateTimeParts(date, timeZone);
		const targetDate = new Date(Date.UTC(local.year, local.month - 1, local.day + dayOffset));
		const start = localDateTimeToUtc(
			targetDate.getUTCFullYear(),
			targetDate.getUTCMonth() + 1,
			targetDate.getUTCDate(),
			timeZone
		);
		const nextDate = new Date(targetDate.getTime() + 86_400_000);
		const end = localDateTimeToUtc(
			nextDate.getUTCFullYear(),
			nextDate.getUTCMonth() + 1,
			nextDate.getUTCDate(),
			timeZone
		);
		return { start, end };
	} catch {
		const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + dayOffset));
		return { start, end: new Date(start.getTime() + 86_400_000) };
	}
}

export function weekdayIndexInTimezone(date: Date, timeZone: string): number {
	try {
		const weekday = new Intl.DateTimeFormat('en-US', {
			timeZone,
			weekday: 'short'
		}).format(date);
		return WEEKDAY_INDEX[weekday] ?? date.getUTCDay();
	} catch {
		return date.getUTCDay();
	}
}

export function hourInTimezone(date: Date, timeZone: string): number {
	try {
		const hour = new Intl.DateTimeFormat('en-US', {
			timeZone,
			hour: '2-digit',
			hourCycle: 'h23'
		}).formatToParts(date).find((part) => part.type === 'hour')?.value;
		const parsed = Number(hour);
		return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : date.getUTCHours();
	} catch {
		return date.getUTCHours();
	}
}
