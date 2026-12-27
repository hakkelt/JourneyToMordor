import { newerPace, normalizePace, type PaceSettings } from './pace';

export interface LogEntry {
	id: number;
	date: string; // YYYY-MM-DD
	distance: number; // in km
	note?: string;
}

export interface LocalStorageSchema {
	logs: LogEntry[];
	unit: 'km' | 'miles';
	deletedLogIds: number[];
	/** Absent until the user changes how they are compared with Frodo. */
	pace?: PaceSettings;
}

export const DEFAULT_STATE: LocalStorageSchema = {
	logs: [],
	unit: 'km',
	deletedLogIds: []
};

/**
 * Rebuilds a log entry from untrusted data (localStorage or Firestore), or returns null if it is
 * unusable. An absent note is left out entirely, because Firestore rejects `undefined` values.
 */
function normalizeLog(input: unknown): LogEntry | null {
	if (typeof input !== 'object' || input === null) return null;
	const { id, date, distance, note } = input as Partial<LogEntry>;
	if (!Number.isFinite(id) || !Number.isFinite(distance) || (distance as number) < 0) return null;
	if (typeof date !== 'string' || Number.isNaN(Date.parse(date))) return null;

	const log: LogEntry = { id: id as number, date, distance: distance as number };
	if (typeof note === 'string') log.note = note;
	return log;
}

export function normalizeData(input: unknown): LocalStorageSchema {
	const parsed =
		typeof input === 'object' && input !== null ? (input as Partial<LocalStorageSchema>) : {};
	const pace = normalizePace(parsed.pace);
	return {
		logs: Array.isArray(parsed.logs)
			? parsed.logs.map(normalizeLog).filter((log) => log !== null)
			: [],
		unit: parsed.unit === 'miles' ? 'miles' : 'km',
		deletedLogIds: Array.isArray(parsed.deletedLogIds)
			? parsed.deletedLogIds.filter((id) => Number.isFinite(id))
			: [],
		...(pace && { pace })
	};
}

/** Combines two copies of a journey: every log from both, except those deleted in either. */
export function mergeData(
	local: LocalStorageSchema,
	remote: LocalStorageSchema
): LocalStorageSchema {
	const deletedSet = new Set<number>([...local.deletedLogIds, ...remote.deletedLogIds]);
	const uniqueLogsMap = new Map<number, LogEntry>();

	for (const log of local.logs) {
		if (!deletedSet.has(log.id)) {
			uniqueLogsMap.set(log.id, log);
		}
	}

	for (const log of remote.logs) {
		if (!deletedSet.has(log.id) && !uniqueLogsMap.has(log.id)) {
			uniqueLogsMap.set(log.id, log);
		}
	}

	const unifiedLogs = Array.from(uniqueLogsMap.values()).sort(
		(a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.id - a.id
	);

	const pace = newerPace(local.pace, remote.pace);
	const mergedData: LocalStorageSchema = {
		logs: unifiedLogs,
		unit: local.unit,
		deletedLogIds: Array.from(deletedSet).sort((a, b) => b - a),
		...(pace && { pace })
	};

	return mergedData;
}
