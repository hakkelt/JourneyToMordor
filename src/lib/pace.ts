import { FRODO_JOURNEY } from './data';
import { daysBetween, frodoDayAt } from './map/route';

/** How the user wants to be compared with Frodo. */
export interface PaceSettings {
	/** Whether Frodo is shown at all. */
	compare: boolean;
	/** Set when Frodo was moved to the user: where (in km) and on which day he set off again. */
	restart?: { date: string; distance: number };
	/** When this was last changed, so that the newest choice wins when devices sync. */
	updatedAt: number;
}

/** Rebuilds the settings from untrusted data, or returns undefined if there are none. */
export function normalizePace(input: unknown): PaceSettings | undefined {
	if (typeof input !== 'object' || input === null) return undefined;
	const { compare, restart, updatedAt } = input as Partial<PaceSettings>;
	if (typeof compare !== 'boolean' || !Number.isFinite(updatedAt)) return undefined;

	const pace: PaceSettings = { compare, updatedAt: updatedAt as number };
	if (
		typeof restart?.date === 'string' &&
		/^\d{4}-\d{2}-\d{2}$/.test(restart.date) &&
		!Number.isNaN(Date.parse(restart.date)) &&
		Number.isFinite(restart.distance) &&
		restart.distance >= 0
	) {
		pace.restart = { date: restart.date, distance: restart.distance };
	}
	return pace;
}

export function newerPace(a?: PaceSettings, b?: PaceSettings): PaceSettings | undefined {
	if (!a || !b) return a ?? b;
	return b.updatedAt > a.updatedAt ? b : a;
}

/** The day of his own journey that Frodo is on, which has a fraction after he was moved. */
export function frodoDayOn(
	today: string,
	startDate: string,
	restart?: PaceSettings['restart']
): number {
	if (!restart) return Math.max(0, daysBetween(startDate, today));
	return (
		frodoDayAt(restart.distance, FRODO_JOURNEY) + Math.max(0, daysBetween(restart.date, today))
	);
}
