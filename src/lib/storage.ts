export type StorageMode = 'local' | 'cloud';

import { get, writable } from 'svelte/store';
import { auth, db } from './firebase';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { type User, deleteUser } from 'firebase/auth';
import type { PaceSettings } from './pace';
import { isOnline, hasPendingSync, syncFailed } from './stores/network';
import {
	DEFAULT_STATE,
	mergeData,
	normalizeData,
	type LocalStorageSchema,
	type LogEntry
} from './journey-data';
import { CLOUD_PENDING_USER_KEY, STORAGE_KEY, STORAGE_MODE_KEY } from './storage.keys';

export { STORAGE_KEY, STORAGE_MODE_KEY, CLOUD_PENDING_USER_KEY, DEFAULT_STATE };
export type { LocalStorageSchema, LogEntry };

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

// The journey as last confirmed by the cloud. Every change creates a new object, so comparing
// references is enough to see whether something is still unsaved.
let lastSynced: LocalStorageSchema | null = null;

/** Whether signing out now would lose changes that have not reached the cloud. */
export function hasUnsyncedChanges(): boolean {
	const current = get(journeyStore);
	return get(storageMode) === 'cloud' && current !== DEFAULT_STATE && current !== lastSynced;
}

/** False once the user signed out, switched account or left cloud mode during a request. */
function isStillSyncing(user: User): boolean {
	const currentUid = auth.currentUser?.uid ?? user.uid;
	return get(storageMode) === 'cloud' && currentUid === user.uid;
}

/**
 * Reads the cloud copy, merges it with the current journey and writes the result back. The copy on
 * this device is dropped only after the cloud has confirmed the very data that is on screen.
 */
async function readMergeWrite(user: User): Promise<void> {
	const userDocRef = doc(db, 'users', user.uid);

	for (;;) {
		const docSnap = await getDoc(userDocRef);
		if (!isStillSyncing(user)) return;

		// Read the store only now, to include changes made while waiting for the cloud.
		const local = get(journeyStore);
		const remote = docSnap.exists() ? normalizeData(docSnap.data()) : null;
		// Without local data, take the cloud copy as it is instead of merging in default settings.
		const merged = remote && local !== DEFAULT_STATE ? mergeData(local, remote) : (remote ?? local);
		journeyStore.set(merged);
		saveData(merged, user);

		if (!remote || JSON.stringify(merged) !== JSON.stringify(remote)) {
			await setDoc(userDocRef, normalizeData(merged));
			if (!isStillSyncing(user)) return;
		}

		if (get(journeyStore) === merged) {
			lastSynced = merged;
			break;
		}
		// Something changed during the write: go again so that it is saved too.
	}

	hasPendingSync.set(false);
	syncFailed.set(false);
	if (!isInstalledPWA()) {
		clearPendingCloudCache(false);
	}
}

let running: { uid: string; promise: Promise<void> } | null = null;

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

	// One sync at a time. The running one picks up any change made in the meantime.
	if (running?.uid === user.uid) return running.promise;

	const promise = readMergeWrite(user)
		.catch((e) => {
			console.error('Sync failed:', e);
			if (!isStillSyncing(user)) return;
			// The copy on this device stays, and the periodic sync tries again.
			hasPendingSync.set(true);
			syncFailed.set(true);
		})
		.finally(() => {
			if (running?.promise === promise) running = null;
		});
	running = { uid: user.uid, promise };
	return promise;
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

/** Sends a change to the cloud. `saveData` has already stored it on this device. */
function syncOrQueue(user: User | null | undefined): void {
	if (get(storageMode) !== 'cloud' || !user) return;
	void syncWithFirestore(user);
}

export function saveData(data: LocalStorageSchema, currentUser?: User | null): void {
	if (!isBrowser()) return;

	if (get(storageMode) === 'cloud') {
		// Keep a copy on this device until the cloud has confirmed the data.
		if (currentUser) {
			cachePendingCloudData(data, currentUser.uid);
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

	syncOrQueue(currentUser);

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

	syncOrQueue(currentUser);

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

	syncOrQueue(currentUser);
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

	syncOrQueue(currentUser);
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

	syncOrQueue(currentUser);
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

	syncOrQueue(currentUser);
	return updated;
}

export function resetData(): LocalStorageSchema {
	if (isBrowser()) {
		localStorage.removeItem(STORAGE_KEY);
		localStorage.removeItem(STORAGE_MODE_KEY);
	}
	clearPendingCloudCache(true);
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
		hasPendingSync.set(false);
		syncFailed.set(false);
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
