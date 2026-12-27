import { writable } from 'svelte/store';
import { browser } from '$app/env';

/**
 * Store to track online/offline status
 */
export const isOnline = writable(browser ? navigator.onLine : true);

/**
 * Store to track pending sync operations
 */
export const hasPendingSync = writable(false);

/** True while the last attempt to save to the cloud failed although the device is online. */
export const syncFailed = writable(false);

if (browser) {
	// Update online status when network status changes
	window.addEventListener('online', () => {
		isOnline.set(true);
	});

	window.addEventListener('offline', () => {
		isOnline.set(false);
	});
}
