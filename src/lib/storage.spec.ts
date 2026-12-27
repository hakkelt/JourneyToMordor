/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	loadData,
	loadStorageMode,
	saveData,
	addLog,
	deleteLog,
	deleteAllLogs,
	importLogs,
	setPace,
	setUnit,
	getStartDate,
	hasUnsyncedChanges,
	resetData,
	deleteUserAccount,
	syncWithFirestore,
	resetStorageMode,
	setStorageMode,
	storageMode,
	journeyStore,
	isInstalledPWA,
	STORAGE_KEY,
	STORAGE_MODE_KEY,
	CLOUD_PENDING_USER_KEY,
	CLOUD_MODE_DESC_BROWSER,
	CLOUD_MODE_DESC_INSTALLED,
	LOCAL_MODE_DESC_LINE1,
	LOCAL_MODE_DESC_LINE2,
	CLOUD_MODE_DESC_LINE2
} from './storage';
import type { User } from 'firebase/auth';
import { get } from 'svelte/store';
import { isOnline, hasPendingSync, syncFailed } from './stores/network';

vi.mock('./firebase', () => ({
	db: {},
	auth: { currentUser: null },
	googleProvider: {}
}));

vi.mock('firebase/firestore', () => {
	const mockGetDoc = vi.fn(() => Promise.resolve({ exists: () => false, data: () => ({}) }));
	const mockSetDoc = vi.fn(() => Promise.resolve());
	const mockDeleteDoc = vi.fn(() => Promise.resolve());

	return {
		doc: vi.fn(),
		getDoc: mockGetDoc,
		setDoc: mockSetDoc,
		deleteDoc: mockDeleteDoc,
		getFirestore: vi.fn()
	};
});

vi.mock('firebase/auth', () => {
	const mockDeleteUser = vi.fn(() => Promise.resolve());

	return {
		getAuth: vi.fn(),
		GoogleAuthProvider: vi.fn(),
		deleteUser: mockDeleteUser
	};
});

const localStorageMock = (function () {
	let store: Record<string, string> = {};
	return {
		getItem: vi.fn((key: string) => store[key] || null),
		setItem: vi.fn((key: string, value: string) => {
			store[key] = value.toString();
		}),
		removeItem: vi.fn((key: string) => {
			delete store[key];
		}),
		clear: vi.fn(() => {
			store = {};
		}),
		_getAll: () => store
	};
})();

Object.defineProperty(global, 'localStorage', {
	value: localStorageMock
});

describe('Storage', () => {
	beforeEach(() => {
		localStorageMock.clear();
		vi.clearAllMocks();
		resetData();
		setStorageMode('local');
		loadStorageMode();
	});

	it('should return default state when local storage is empty', () => {
		const data = loadData();
		expect(data.logs).toEqual([]);
		expect(data.deletedLogIds).toEqual([]);
		expect(data.unit).toBe('km');
	});

	it('should save and load data with deletion tombstones', () => {
		const data = {
			logs: [{ id: 11, date: '2023-01-01', distance: 5 }],
			unit: 'km' as const,
			deletedLogIds: [99]
		};
		saveData(data);
		expect(localStorageMock.setItem).toHaveBeenCalledWith(STORAGE_KEY, JSON.stringify(data));

		const loaded = loadData();
		expect(loaded).toEqual(data);
	});

	it('should migrate older schema gracefully', () => {
		localStorageMock.setItem(
			STORAGE_KEY,
			JSON.stringify({ logs: [{ id: 123, date: '2023-01-05', distance: 5 }] })
		);
		const loaded = loadData();
		expect(loaded.unit).toBe('km');
		expect(loaded.deletedLogIds).toEqual([]);
		expect(loaded.logs).toHaveLength(1);
	});

	it('should add log entries and persist', () => {
		const result = addLog({ date: '2023-01-01', distance: 10, note: 'Run' });
		expect(result.logs).toHaveLength(1);
		expect(result.deletedLogIds).toEqual([]);
		expect(loadData().logs).toHaveLength(1);
	});

	it('should delete a single log and track deletion event', () => {
		const withLog = addLog({ date: '2023-01-01', distance: 10 });
		const id = withLog.logs[0].id;

		const result = deleteLog(id);
		expect(result.logs).toHaveLength(0);
		expect(result.deletedLogIds).toContain(id);
	});

	it('should delete all logs and preserve deletion events through import', () => {
		addLog({ date: '2023-01-01', distance: 10 });
		const withSecond = addLog({ date: '2023-01-02', distance: 20 });
		const removedIds = withSecond.logs.map((log) => log.id);

		const afterDeleteAll = deleteAllLogs();
		expect(afterDeleteAll.logs).toHaveLength(0);
		expect(afterDeleteAll.deletedLogIds).toEqual(expect.arrayContaining(removedIds));

		const importedId = Date.now() + 100;
		const imported = importLogs([{ id: importedId, date: '2023-01-03', distance: 15 }]);
		expect(imported.logs).toHaveLength(1);
		expect(imported.deletedLogIds).toEqual(expect.arrayContaining(removedIds));
	});

	it('should set and persist unit preferences', () => {
		expect(setUnit('miles').unit).toBe('miles');
		expect(loadData().unit).toBe('miles');
		expect(setUnit('km').unit).toBe('km');
	});

	it('getStartDate should return earliest log date', () => {
		const logs = [
			{ id: 1, date: '2023-01-10', distance: 5 },
			{ id: 2, date: '2023-01-05', distance: 3 },
			{ id: 3, date: '2023-01-15', distance: 7 }
		];
		expect(getStartDate(logs)).toBe('2023-01-05');
	});

	it('should persist and load storage mode', () => {
		setStorageMode('local');
		expect(localStorageMock.getItem(STORAGE_MODE_KEY)).toBe('local');
		expect(loadStorageMode()).toBe('local');
		expect(get(storageMode)).toBe('local');
	});

	it('should persist cloud mode and should reset mode', () => {
		setStorageMode('cloud');
		expect(localStorageMock.getItem(STORAGE_MODE_KEY)).toBe('cloud');
		expect(get(storageMode)).toBe('cloud');
		expect(loadStorageMode()).toBe('cloud');

		resetStorageMode();
		expect(get(storageMode)).toBeNull();
		expect(localStorageMock.getItem(STORAGE_MODE_KEY)).toBeNull();
	});

	it('should not write journey data to localStorage in cloud mode', () => {
		setStorageMode('cloud');
		const data = {
			logs: [{ id: 1, date: '2023-01-01', distance: 1 }],
			unit: 'km' as const,
			deletedLogIds: []
		};
		saveData(data);
		expect(localStorageMock.setItem).not.toHaveBeenCalledWith(STORAGE_KEY, expect.any(String));
		expect(loadData()).toEqual({ logs: [], unit: 'km', deletedLogIds: [] });
	});

	it('should infer cloud mode when pending cloud cache contains user id', () => {
		localStorageMock.removeItem(STORAGE_MODE_KEY);
		localStorageMock.setItem(
			STORAGE_KEY,
			JSON.stringify({ logs: [], unit: 'km', deletedLogIds: [] })
		);
		localStorageMock.setItem(CLOUD_PENDING_USER_KEY, 'pending-user');

		expect(loadStorageMode()).toBe('cloud');
		expect(get(storageMode)).toBe('cloud');
	});

	it('should infer local mode when stored data has no pending cloud user id', () => {
		localStorageMock.setItem(
			STORAGE_KEY,
			JSON.stringify({ logs: [], unit: 'km', deletedLogIds: [] })
		);

		expect(loadStorageMode()).toBe('local');
		expect(get(storageMode)).toBe('local');
		expect(localStorageMock.getItem(STORAGE_MODE_KEY)).toBe('local');
	});

	it('should infer cloud mode when a user is already signed in', async () => {
		const { auth } = await import('./firebase');
		localStorageMock.removeItem(STORAGE_MODE_KEY);
		(auth as { currentUser: unknown }).currentUser = { uid: 'signed-in-user' };

		expect(loadStorageMode()).toBe('cloud');

		(auth as { currentUser: unknown }).currentUser = null;
	});

	it('should cache cloud changes locally when offline with user id', () => {
		const mockUser = { uid: 'offline-user' } as User;
		const data = {
			logs: [{ id: 2, date: '2023-01-02', distance: 2 }],
			unit: 'km' as const,
			deletedLogIds: []
		};

		setStorageMode('cloud');
		isOnline.set(false);
		saveData(data, mockUser);

		expect(localStorageMock.getItem(STORAGE_KEY)).toBe(JSON.stringify(data));
		expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('offline-user');

		isOnline.set(true);
	});

	it('should clear pending cloud cache when switching to local mode', () => {
		localStorageMock.setItem(
			STORAGE_KEY,
			JSON.stringify({ logs: [], unit: 'km', deletedLogIds: [] })
		);
		localStorageMock.setItem(CLOUD_PENDING_USER_KEY, 'pending-user');

		setStorageMode('local');

		expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBeNull();
		expect(localStorageMock.getItem(STORAGE_KEY)).toBeNull();
	});

	it('should clear persisted storage mode when resetting data', () => {
		setStorageMode('local');
		resetData();

		expect(localStorageMock.getItem(STORAGE_MODE_KEY)).toBeNull();
	});

	describe('pace settings', () => {
		const restart = { date: '2026-06-01', distance: 100 };

		it('are left out until changed, then saved and loaded', () => {
			setStorageMode('local');
			setUnit('km');
			expect(loadData()).not.toHaveProperty('pace');

			setPace({ compare: false, restart });
			expect(loadData().pace).toMatchObject({ compare: false, restart });
		});

		it('send Frodo back to the start when all logs are deleted', () => {
			setPace({ compare: false, restart });
			const { pace } = deleteAllLogs();
			expect(pace?.compare).toBe(false);
			expect(pace).not.toHaveProperty('restart');
		});
	});

	describe('Firestore sync', () => {
		beforeEach(() => {
			setStorageMode('cloud');
		});

		const mockUser: User = {
			uid: 'test-user-123',
			email: 'test@example.com',
			displayName: 'Test User',
			photoURL: null,
			emailVerified: true,
			isAnonymous: false,
			metadata: {},
			providerData: [],
			refreshToken: '',
			tenantId: null,
			delete: vi.fn(),
			getIdToken: vi.fn(),
			getIdTokenResult: vi.fn(),
			reload: vi.fn(),
			toJSON: vi.fn(),
			providerId: 'firebase'
		} as unknown as User;

		it('should upload local data when no remote data exists', async () => {
			const { getDoc, setDoc } = await import('firebase/firestore');
			journeyStore.set({
				logs: [{ id: 1, date: '2023-01-01', distance: 10 }],
				unit: 'km',
				deletedLogIds: []
			});

			(getDoc as any).mockResolvedValueOnce({ exists: () => false, data: () => undefined } as any);
			await syncWithFirestore(mockUser);
			expect(setDoc).toHaveBeenCalled();
		});

		it.each([
			['remote', 1, 2],
			['local', 2, 1]
		])('keeps the newest pace settings when they are %s', async (_, localTime, remoteTime) => {
			const { getDoc, setDoc } = await import('firebase/firestore');
			const local = { compare: localTime > remoteTime, updatedAt: localTime };
			const remote = { compare: remoteTime > localTime, updatedAt: remoteTime };
			const base = { logs: [], unit: 'km' as const, deletedLogIds: [] };
			storageMode.set('cloud');
			isOnline.set(true);
			journeyStore.set({ ...base, pace: local });
			vi.mocked(getDoc).mockResolvedValueOnce({
				exists: () => true,
				data: () => ({ ...base, pace: remote })
			} as any);
			vi.mocked(setDoc).mockClear();

			await syncWithFirestore({ uid: 'pace-user' } as User);

			expect(get(journeyStore).pace).toEqual({ compare: true, updatedAt: 2 });
			expect(setDoc).toHaveBeenCalledTimes(localTime > remoteTime ? 1 : 0);
		});

		it('should merge remote deletions into local state', async () => {
			const { getDoc } = await import('firebase/firestore');
			journeyStore.set({
				logs: [{ id: 5, date: '2023-01-01', distance: 10 }],
				unit: 'km',
				deletedLogIds: []
			});

			(getDoc as any).mockResolvedValueOnce({
				exists: () => true,
				data: () => ({ logs: [], unit: 'km', deletedLogIds: [5] })
			} as any);

			await syncWithFirestore(mockUser);
			const merged = get(journeyStore);
			expect(merged.logs.some((log) => log.id === 5)).toBe(false);
			expect(merged.deletedLogIds).toContain(5);
		});

		it('should queue sync when offline in cloud mode', async () => {
			const { setDoc } = await import('firebase/firestore');
			isOnline.set(false);
			hasPendingSync.set(false);

			addLog({ date: '2023-01-01', distance: 10 }, mockUser);
			expect(setDoc).not.toHaveBeenCalled();
			expect(get(hasPendingSync)).toBe(true);

			isOnline.set(true);
		});
	});

	describe('Installed PWA behavior in cloud mode', () => {
		const mockInstalledUser: User = {
			uid: 'installed-user-123',
			email: 'installed@example.com',
			displayName: 'Installed User',
			photoURL: null,
			emailVerified: true,
			isAnonymous: false,
			metadata: {},
			providerData: [],
			refreshToken: '',
			tenantId: null,
			delete: vi.fn(),
			getIdToken: vi.fn(),
			getIdTokenResult: vi.fn(),
			reload: vi.fn(),
			toJSON: vi.fn(),
			providerId: 'firebase'
		} as unknown as User;

		beforeEach(() => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: vi.fn().mockImplementation((query: string) => ({
					matches: query === '(display-mode: standalone)',
					media: query,
					onchange: null,
					addListener: vi.fn(),
					removeListener: vi.fn(),
					addEventListener: vi.fn(),
					removeEventListener: vi.fn(),
					dispatchEvent: vi.fn()
				}))
			});
			setStorageMode('cloud');
			isOnline.set(true);
		});

		afterEach(() => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: undefined
			});
			localStorageMock.clear();
			isOnline.set(true);
		});

		it('should preserve local cache after successful sync when installed', async () => {
			const { getDoc } = await import('firebase/firestore');
			journeyStore.set({
				logs: [{ id: 10, date: '2023-02-01', distance: 5 }],
				unit: 'km',
				deletedLogIds: []
			});

			(getDoc as any).mockResolvedValueOnce({ exists: () => false, data: () => undefined } as any);
			await syncWithFirestore(mockInstalledUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('installed-user-123');
			expect(localStorageMock.getItem(STORAGE_KEY)).not.toBeNull();
		});

		it('should preserve local cache after merging remote data when installed', async () => {
			const { getDoc } = await import('firebase/firestore');
			journeyStore.set({ logs: [], unit: 'km', deletedLogIds: [] });

			(getDoc as any).mockResolvedValueOnce({
				exists: () => true,
				data: () => ({
					logs: [{ id: 20, date: '2023-02-02', distance: 8 }],
					unit: 'km',
					deletedLogIds: []
				})
			} as any);

			await syncWithFirestore(mockInstalledUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('installed-user-123');
			expect(localStorageMock.getItem(STORAGE_KEY)).not.toBeNull();
			const cached = JSON.parse(localStorageMock.getItem(STORAGE_KEY)!);
			expect(cached.logs.some((l: { id: number }) => l.id === 20)).toBe(true);
		});

		it('should preserve local cache after addLog when online and installed', async () => {
			const { setDoc } = await import('firebase/firestore');
			(setDoc as any).mockResolvedValue(undefined);

			addLog({ date: '2023-02-03', distance: 3 }, mockInstalledUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('installed-user-123');
			expect(localStorageMock.getItem(STORAGE_KEY)).not.toBeNull();
		});

		it('should preserve local cache after deleteLog when online and installed', async () => {
			const { setDoc } = await import('firebase/firestore');
			(setDoc as any).mockResolvedValue(undefined);

			const withLog = addLog({ date: '2023-02-04', distance: 4 }, mockInstalledUser);
			const id = withLog.logs[0].id;
			deleteLog(id, mockInstalledUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('installed-user-123');
			expect(localStorageMock.getItem(STORAGE_KEY)).not.toBeNull();
			const cached = JSON.parse(localStorageMock.getItem(STORAGE_KEY)!);
			expect(cached.deletedLogIds).toContain(id);
		});

		it('should preserve local cache after setUnit when online and installed', async () => {
			const { setDoc } = await import('firebase/firestore');
			(setDoc as any).mockResolvedValue(undefined);

			setUnit('miles', mockInstalledUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBe('installed-user-123');
			expect(localStorageMock.getItem(STORAGE_KEY)).not.toBeNull();
			const cached = JSON.parse(localStorageMock.getItem(STORAGE_KEY)!);
			expect(cached.unit).toBe('miles');
		});
	});

	describe('Non-installed browser cloud mode', () => {
		const mockUser: User = {
			uid: 'browser-user-456',
			email: 'browser@example.com',
			displayName: 'Browser User',
			photoURL: null,
			emailVerified: true,
			isAnonymous: false,
			metadata: {},
			providerData: [],
			refreshToken: '',
			tenantId: null,
			delete: vi.fn(),
			getIdToken: vi.fn(),
			getIdTokenResult: vi.fn(),
			reload: vi.fn(),
			toJSON: vi.fn(),
			providerId: 'firebase'
		} as unknown as User;

		beforeEach(() => {
			// Ensure matchMedia is NOT available (non-installed browser mode)
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: undefined
			});
			setStorageMode('cloud');
			isOnline.set(true);
		});

		afterEach(() => {
			localStorageMock.clear();
			isOnline.set(true);
		});

		it('should clear local cache after successful sync when not installed', async () => {
			const { getDoc } = await import('firebase/firestore');
			localStorageMock.setItem(
				STORAGE_KEY,
				JSON.stringify({ logs: [], unit: 'km', deletedLogIds: [] })
			);
			localStorageMock.setItem(CLOUD_PENDING_USER_KEY, 'browser-user-456');
			journeyStore.set({ logs: [], unit: 'km', deletedLogIds: [] });

			(getDoc as any).mockResolvedValueOnce({ exists: () => false, data: () => undefined } as any);
			await syncWithFirestore(mockUser);

			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBeNull();
		});

		const remoteCopy = (data: object) => ({ exists: () => true, data: () => data }) as any;
		const history = {
			logs: [{ id: 1, date: '2023-01-01', distance: 40 }],
			unit: 'miles',
			deletedLogIds: []
		};
		const cachedLogs = () => JSON.parse(localStorageMock.getItem(STORAGE_KEY) ?? '{}').logs;
		/** Lets a sync started in the background run until it waits for the cloud. */
		const settle = () => new Promise((done) => setTimeout(done));

		it('keeps the local copy until the cloud has confirmed the new log', async () => {
			const { setDoc } = await import('firebase/firestore');
			let confirmSave = () => {};
			vi.mocked(setDoc).mockReturnValueOnce(new Promise((done) => (confirmSave = done)));

			addLog({ date: '2023-03-01', distance: 5 }, mockUser);
			await settle();
			expect(cachedLogs()).toHaveLength(1);
			expect(hasUnsyncedChanges()).toBe(true);

			confirmSave();
			await settle();
			expect(localStorageMock.getItem(CLOUD_PENDING_USER_KEY)).toBeNull();
			expect(localStorageMock.getItem(STORAGE_KEY)).toBeNull();
			expect(hasUnsyncedChanges()).toBe(false);
		});

		it.each(['getDoc', 'setDoc'] as const)(
			'keeps the local copy and warns when %s fails, then recovers',
			async (request) => {
				const firestore = await import('firebase/firestore');
				const log = vi.spyOn(console, 'error').mockImplementation(() => {});
				vi.mocked(firestore[request] as any).mockRejectedValueOnce(new Error('permission-denied'));

				addLog({ date: '2023-03-01', distance: 5 }, mockUser);
				await settle();
				expect(cachedLogs()).toHaveLength(1);
				expect(get(syncFailed)).toBe(true);
				expect(hasUnsyncedChanges()).toBe(true);

				await syncWithFirestore(mockUser);
				expect(get(syncFailed)).toBe(false);
				expect(localStorageMock.getItem(STORAGE_KEY)).toBeNull();
				log.mockRestore();
			}
		);

		it('does not overwrite the cloud history with a log added before it was loaded', async () => {
			const { getDoc, setDoc } = await import('firebase/firestore');
			vi.mocked(getDoc).mockResolvedValueOnce(remoteCopy(history));

			addLog({ date: '2023-03-01', distance: 5 }, mockUser);
			await settle();

			const saved = vi.mocked(setDoc).mock.calls.at(-1)?.[1] as { logs: { distance: number }[] };
			expect(saved.logs.map((log) => log.distance)).toEqual([5, 40]);
		});

		it('keeps and saves a log added while a sync is running', async () => {
			const { getDoc, setDoc } = await import('firebase/firestore');
			let answer: (snapshot: any) => void = () => {};
			vi.mocked(getDoc).mockReturnValueOnce(new Promise((done) => (answer = done)));

			const sync = syncWithFirestore(mockUser);
			addLog({ date: '2023-03-01', distance: 5 }, mockUser);
			answer(remoteCopy(history));
			await sync;

			expect(get(journeyStore).logs).toHaveLength(2);
			const saved = vi.mocked(setDoc).mock.calls.at(-1)?.[1] as { logs: unknown[] };
			expect(saved.logs).toHaveLength(2);
		});

		it('saves a log added while the previous one is being written', async () => {
			const { setDoc } = await import('firebase/firestore');
			let confirmSave = () => {};
			vi.mocked(setDoc).mockReturnValueOnce(new Promise((done) => (confirmSave = done)));

			addLog({ date: '2023-03-01', distance: 5 }, mockUser);
			await settle();
			importLogs([...get(journeyStore).logs, { id: 7, date: '2023-03-02', distance: 6 }], mockUser);
			confirmSave();
			await settle();

			const saved = vi.mocked(setDoc).mock.calls.at(-1)?.[1] as { logs: unknown[] };
			expect(saved.logs).toHaveLength(2);
			expect(hasUnsyncedChanges()).toBe(false);
		});

		it('ignores the answer of the cloud after signing out', async () => {
			const { getDoc, setDoc } = await import('firebase/firestore');
			let answer: (snapshot: any) => void = () => {};
			vi.mocked(getDoc).mockReturnValueOnce(new Promise((done) => (answer = done)));

			const sync = syncWithFirestore(mockUser);
			resetData();
			resetStorageMode();
			answer(remoteCopy(history));
			await sync;

			expect(get(journeyStore).logs).toEqual([]);
			expect(setDoc).not.toHaveBeenCalled();
			expect(localStorageMock.getItem(STORAGE_KEY)).toBeNull();
		});

		it('takes over the unit from the cloud in a fresh browser session', async () => {
			const { getDoc } = await import('firebase/firestore');
			vi.mocked(getDoc).mockResolvedValueOnce(remoteCopy(history));
			await syncWithFirestore(mockUser);
			expect(get(journeyStore).unit).toBe('miles');
		});
	});

	describe('isInstalledPWA', () => {
		afterEach(() => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: undefined
			});
			Object.defineProperty(globalThis, 'navigator', {
				writable: true,
				configurable: true,
				value: undefined
			});
		});

		it('should return false when matchMedia is not available (SSR/Node)', () => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: undefined
			});
			expect(isInstalledPWA()).toBe(false);
		});

		it('should return true when display-mode is standalone', () => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: (query: string) => ({
					matches: query === '(display-mode: standalone)',
					media: query
				})
			});
			expect(isInstalledPWA()).toBe(true);
		});

		it('should return true when display-mode is fullscreen', () => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: (query: string) => ({
					matches: query === '(display-mode: fullscreen)',
					media: query
				})
			});
			expect(isInstalledPWA()).toBe(true);
		});

		it('should return false when display-mode is browser', () => {
			Object.defineProperty(globalThis, 'matchMedia', {
				writable: true,
				configurable: true,
				value: (_query: string) => ({ matches: false, media: _query })
			});
			expect(isInstalledPWA()).toBe(false);
		});
	});

	describe('storage mode description constants', () => {
		it('should export non-empty LOCAL_MODE_DESC_LINE1', () => {
			expect(LOCAL_MODE_DESC_LINE1.length).toBeGreaterThan(0);
			expect(LOCAL_MODE_DESC_LINE1).toContain('locally on this device');
		});

		it('should export non-empty LOCAL_MODE_DESC_LINE2', () => {
			expect(LOCAL_MODE_DESC_LINE2.length).toBeGreaterThan(0);
			expect(LOCAL_MODE_DESC_LINE2).toContain('private');
		});

		it('should export CLOUD_MODE_DESC_BROWSER mentioning offline', () => {
			expect(CLOUD_MODE_DESC_BROWSER).toContain('offline');
		});

		it('should export CLOUD_MODE_DESC_INSTALLED mentioning offline use', () => {
			expect(CLOUD_MODE_DESC_INSTALLED).toContain('offline use');
		});

		it('should export CLOUD_MODE_DESC_LINE2 mentioning multiple devices', () => {
			expect(CLOUD_MODE_DESC_LINE2).toContain('multiple devices');
		});
	});

	it('deleteUserAccount should delete remote and clear local state', async () => {
		const { deleteDoc } = await import('firebase/firestore');
		const { deleteUser } = await import('firebase/auth');
		const mockUser = { uid: 'test-uid' } as User;

		addLog({ date: '2023-01-01', distance: 10 });
		await deleteUserAccount(mockUser);

		expect(deleteDoc).toHaveBeenCalled();
		expect(deleteUser).toHaveBeenCalledWith(mockUser);
		expect(loadData().logs).toHaveLength(0);
	});

	it('deleteUserAccount should delete nothing when the sign-in is too old', async () => {
		const { deleteDoc } = await import('firebase/firestore');
		vi.mocked(deleteDoc).mockClear();
		const lastSignInTime = new Date(Date.now() - 60 * 60 * 1000).toUTCString();
		const user = { uid: 'test-uid', metadata: { lastSignInTime } } as User;

		await expect(deleteUserAccount(user)).rejects.toMatchObject({
			code: 'auth/requires-recent-login'
		});
		expect(deleteDoc).not.toHaveBeenCalled();
	});

	it('loadData should drop malformed entries and unknown fields', () => {
		const good = { id: 1, date: '2026-01-01', distance: 5, note: 'ok' };
		const logs = [{ ...good, extra: 'x' }, null, { id: 2, date: 'nope', distance: 1 }, { id: 3 }];
		localStorageMock.setItem(STORAGE_KEY, JSON.stringify({ logs, deletedLogIds: [4, 'x'] }));

		expect(loadData()).toEqual({ logs: [good], unit: 'km', deletedLogIds: [4] });
	});

	it('should support Google authentication', async () => {
		const { googleProvider } = await import('./firebase');
		expect(googleProvider).toBeDefined();
	});
});
