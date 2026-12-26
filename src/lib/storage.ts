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

export type StorageMode = 'local' | 'cloud';

import { get, writable } from 'svelte/store';
import { auth, db } from './firebase';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { type User, deleteUser } from 'firebase/auth';
import { newerPace, normalizePace, type PaceSettings } from './pace';
import { isOnline, hasPendingSync } from './stores/network';
import { CLOUD_PENDING_USER_KEY, STORAGE_KEY, STORAGE_MODE_KEY } from './storage.keys';

export { STORAGE_KEY, STORAGE_MODE_KEY, CLOUD_PENDING_USER_KEY };

export const DEFAULT_STATE: LocalStorageSchema = {
	logs: [],
	unit: 'km',
	deletedLogIds: []
};

export const journeyStore = writable<LocalStorageSchema>(DEFAULT_STATE);
export const storageMode = writable<StorageMode | null>(null);

// Helper to ensure we're in the browser
const isBrowser = () => typeof localStorage !== 'undefined';

// Helper to detect if the app is running as an installed PWA (standalone mode)
export function isInstalledPWA(): boolean {
	if (!isBrowser() || typeof globalThis.matchMedia !== 'function') return false;
	return (
		globalThis.matchMedia('(display-mode: standalone)').matches ||
		globalThis.matchMedia('(display-mode: fullscreen)').matches ||
		(globalThis.navigator as Navigator & { standalone?: boolean })?.standalone === true
	);
}

// Storage mode description texts (shared between UI components and e2e tests)
export {
	LOCAL_MODE_DESC_LINE1,
	LOCAL_MODE_DESC_LINE2,
	CLOUD_MODE_DESC_BROWSER,
	CLOUD_MODE_DESC_INSTALLED,
	CLOUD_MODE_DESC_LINE2
} from './storage.descriptions';

// Helper to calculate start date from logs
export function getStartDate(logs: LogEntry[]): string {
	if (logs.length === 0) {
		return new Date().toISOString().split('T')[0];
	}
	// Find the earliest log entry
	const sortedDates = logs.map((log) => log.date).sort();
	return sortedDates[0];
}

export function loadData(): LocalStorageSchema {
	if (!isBrowser()) return DEFAULT_STATE;

	const mode = get(storageMode);
	const raw = localStorage.getItem(STORAGE_KEY);
	let data = DEFAULT_STATE;
	if (raw) {
		try {
			const parsed = JSON.parse(raw);
			data = normalizeData(parsed);
		} catch (e) {
			console.error('Failed to parse journey data', e);
		}
	}

	// In cloud mode without internet, load cached data if available
	// This allows the app to start offline
	if (mode === 'cloud' && !getPendingCloudUserId() && !raw) {
		journeyStore.set(DEFAULT_STATE);
		return DEFAULT_STATE;
	}

	journeyStore.set(data);
	return data;
}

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

function normalizeData(input: unknown): LocalStorageSchema {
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

export function loadStorageMode(): StorageMode | null {
	if (!isBrowser()) return null;

	const raw = localStorage.getItem(STORAGE_MODE_KEY);
	if (raw === 'local' || raw === 'cloud') {
		if (raw === 'local') {
			clearPendingCloudCache(false);
		}
		storageMode.set(raw);
		return raw;
	}

	const pendingCloudUserId = getPendingCloudUserId();
	if (pendingCloudUserId) {
		storageMode.set('cloud');
		return 'cloud';
	}

	if (localStorage.getItem(STORAGE_KEY)) {
		storageMode.set('local');
		localStorage.setItem(STORAGE_MODE_KEY, 'local');
		return 'local';
	}

	if (auth.currentUser) {
		storageMode.set('cloud');
		return 'cloud';
	}

	storageMode.set(null);
	return null;
}

export function setStorageMode(mode: StorageMode): void {
	storageMode.set(mode);
	if (!isBrowser()) return;

	if (mode === 'local') {
		clearPendingCloudCache(false);
	}

	localStorage.setItem(STORAGE_MODE_KEY, mode);
}

export function resetStorageMode(): void {
	storageMode.set(null);
	if (!isBrowser()) return;
	localStorage.removeItem(STORAGE_MODE_KEY);
}

export async function changeStorageMode(
	mode: StorageMode,
	currentUser?: User | null
): Promise<void> {
	const currentData = get(journeyStore);
	setStorageMode(mode);

	if (mode !== 'cloud') {
		saveData(currentData);
	}

	if (currentUser && mode === 'cloud' && get(isOnline)) {
		await syncWithFirestore(currentUser);
	}
}

export async function syncWithFirestore(user: User): Promise<void> {
	if (!user) return;
	const mode = get(storageMode);
	if (!mode || mode === 'local') return;

	// Check if we're online before attempting sync
	if (!get(isOnline)) {
		console.log('Offline: sync will be attempted when connection is restored');
		hasPendingSync.set(true);
		return;
	}

	const userDocRef = doc(db, 'users', user.uid);
	const localData = get(journeyStore);

	try {
		const docSnap = await getDoc(userDocRef);

		if (docSnap.exists()) {
			const remoteData = normalizeData(docSnap.data());
			const merged = mergeData(localData, remoteData);

			// Update local
			journeyStore.set(merged);
			saveData(merged, user);

			// Update remote if different
			if (JSON.stringify(merged) !== JSON.stringify(remoteData)) {
				await setDoc(userDocRef, normalizeData(merged));
			}
		} else {
			// No remote data, upload local
			await setDoc(userDocRef, normalizeData(localData));
			saveData(localData, user);
		}

		// Clear pending sync flag on successful sync
		hasPendingSync.set(false);
		if (!isInstalledPWA()) {
			clearPendingCloudCache(false);
		}
	} catch (e) {
		console.error('Sync failed:', e);
		// Mark as pending sync if it failed
		hasPendingSync.set(true);
	}
}

// Periodic sync interval in milliseconds (5 seconds)
const SYNC_INTERVAL = 5 * 1000;

/**
 * Start periodic syncing with Firestore when in cloud mode and online.
 * Returns a cleanup function to stop the periodic sync.
 */
export function startPeriodicSync(user: User): () => void {
	let intervalId: ReturnType<typeof setInterval> | null = null;

	const doSync = () => {
		const mode = get(storageMode);
		if (mode === 'cloud' && get(isOnline)) {
			syncWithFirestore(user);
		}
	};

	// Start periodic sync
	intervalId = setInterval(doSync, SYNC_INTERVAL);

	// Return cleanup function
	return () => {
		if (intervalId) {
			clearInterval(intervalId);
			intervalId = null;
		}
	};
}

function mergeData(local: LocalStorageSchema, remote: LocalStorageSchema): LocalStorageSchema {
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

async function syncOrQueue(user: User | null | undefined, data: LocalStorageSchema) {
	const mode = get(storageMode);
	if (!mode || mode === 'local') return;

	if (user) {
		if (get(isOnline)) {
			const userDocRef = doc(db, 'users', user.uid);
			setDoc(userDocRef, normalizeData(data)).catch((e) =>
				console.error('Failed to save to firestore', e)
			);
			if (!isInstalledPWA()) {
				clearPendingCloudCache(false);
			}
		} else {
			cachePendingCloudData(data, user.uid);
			hasPendingSync.set(true);
		}
	}
}

export function saveData(data: LocalStorageSchema, currentUser?: User | null): void {
	if (!isBrowser()) return;

	if (get(storageMode) === 'cloud') {
		// Always cache data locally in cloud mode for offline access
		if (currentUser) {
			cachePendingCloudData(data, currentUser.uid);
		}
		if (!get(isOnline)) {
			return;
		}
		return;
	}

	clearPendingCloudCache(false);
	localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function addLog(entry: Omit<LogEntry, 'id'>, currentUser?: User | null): LocalStorageSchema {
	const current = get(journeyStore); // Use store state instead of reloading from disk
	const newEntry: LogEntry = {
		...entry,
		id: Date.now()
	};

	const updated: LocalStorageSchema = {
		...current,
		logs: [newEntry, ...current.logs],
		deletedLogIds: current.deletedLogIds.filter((deletedId) => deletedId !== newEntry.id)
	};

	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);

	return updated;
}

export function deleteLog(id: number, currentUser?: User | null): LocalStorageSchema {
	const current = get(journeyStore);
	const updated: LocalStorageSchema = {
		...current,
		logs: current.logs.filter((log) => log.id !== id),
		deletedLogIds: Array.from(new Set([...current.deletedLogIds, id]))
	};
	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);

	return updated;
}

export function deleteAllLogs(currentUser?: User | null): LocalStorageSchema {
	const current = get(journeyStore);
	const updated: LocalStorageSchema = {
		...current,
		logs: [],
		deletedLogIds: Array.from(
			new Set([...current.deletedLogIds, ...current.logs.map((log) => log.id)])
		),
		// A new journey starts at Bag End, so Frodo does too.
		...(current.pace && { pace: { compare: current.pace.compare, updatedAt: Date.now() } })
	};
	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);
	return updated;
}

export function importLogs(newLogs: LogEntry[], currentUser?: User | null): LocalStorageSchema {
	const current = get(journeyStore);
	const newLogIdSet = new Set(newLogs.map((log) => log.id));
	const removedIds = current.logs.filter((log) => !newLogIdSet.has(log.id)).map((log) => log.id);
	const updated: LocalStorageSchema = {
		...current,
		logs: newLogs,
		deletedLogIds: Array.from(new Set([...current.deletedLogIds, ...removedIds]))
	};
	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);
	return updated;
}

export function setUnit(unit: 'km' | 'miles', currentUser?: User | null): LocalStorageSchema {
	const current = get(journeyStore);
	const updated: LocalStorageSchema = {
		...current,
		unit
	};
	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);
	return updated;
}

export function setPace(
	pace: Omit<PaceSettings, 'updatedAt'>,
	currentUser?: User | null
): LocalStorageSchema {
	const updated: LocalStorageSchema = {
		...get(journeyStore),
		pace: { ...pace, updatedAt: Date.now() }
	};
	saveData(updated, currentUser);
	journeyStore.set(updated);

	syncOrQueue(currentUser, updated);
	return updated;
}

export function resetData(): LocalStorageSchema {
	if (isBrowser()) {
		localStorage.removeItem(STORAGE_KEY);
		localStorage.removeItem(STORAGE_MODE_KEY);
	}
	clearPendingCloudCache(false);
	journeyStore.set(DEFAULT_STATE);
	return DEFAULT_STATE;
}

function cachePendingCloudData(data: LocalStorageSchema, userId: string): void {
	if (!isBrowser()) return;
	localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
	localStorage.setItem(CLOUD_PENDING_USER_KEY, userId);
}

export function getPendingCloudUserId(): string | null {
	if (!isBrowser()) return null;
	return localStorage.getItem(CLOUD_PENDING_USER_KEY);
}

export function hasPendingCloudData(): boolean {
	if (!isBrowser()) return false;
	return Boolean(localStorage.getItem(STORAGE_KEY) && localStorage.getItem(CLOUD_PENDING_USER_KEY));
}

export function clearPendingCloudCache(resetStore: boolean = false): void {
	if (isBrowser()) {
		const hadPendingCloudCache = Boolean(localStorage.getItem(CLOUD_PENDING_USER_KEY));
		localStorage.removeItem(CLOUD_PENDING_USER_KEY);
		if (hadPendingCloudCache) {
			localStorage.removeItem(STORAGE_KEY);
		}
	}

	if (resetStore) {
		journeyStore.set(DEFAULT_STATE);
	}
}

export function discardPendingCloudChangesAndResetMode(): void {
	if (isBrowser()) {
		localStorage.removeItem(STORAGE_KEY);
	}
	clearPendingCloudCache(true);
	resetStorageMode();
}

// Firebase refuses to delete a user whose last sign-in is older than five minutes.
const RECENT_LOGIN_MS = 4.5 * 60 * 1000;

export async function deleteUserAccount(user: User): Promise<void> {
	// Check this first: otherwise the journey data is deleted and then the account deletion fails.
	const lastSignIn = Date.parse(user.metadata?.lastSignInTime ?? '');
	if (Date.now() - lastSignIn > RECENT_LOGIN_MS) {
		throw Object.assign(new Error('Recent sign-in required'), {
			code: 'auth/requires-recent-login'
		});
	}

	try {
		const userDocRef = doc(db, 'users', user.uid);
		await deleteDoc(userDocRef);
		await deleteUser(user);
		resetData();
	} catch (e) {
		console.error('Failed to delete user account', e);
		throw e;
	}
}
