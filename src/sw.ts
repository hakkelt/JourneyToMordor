/// <reference lib="webworker" />

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { clientsClaim } from 'workbox-core';

declare let self: ServiceWorkerGlobalScope & {
	__WB_MANIFEST: Array<string | { url: string; revision?: string | null }>;
};

const shouldPrecache = new URL(self.location.href).searchParams.get('installed') === '1';

self.skipWaiting();
clientsClaim();

if (shouldPrecache) {
	precacheAndRoute(self.__WB_MANIFEST);
	cleanupOutdatedCaches();
} else {
	self.addEventListener('activate', (event) => {
		event.waitUntil(
			(async () => {
				const keys = await caches.keys();
				const precacheKeys = keys.filter((key) => key.includes('precache'));
				await Promise.all(precacheKeys.map((key) => caches.delete(key)));
			})()
		);
	});
}

// Left over from versions that loaded fonts from Google.
self.addEventListener('activate', (event) => {
	event.waitUntil(
		Promise.all(['google-fonts-cache', 'gstatic-fonts-cache'].map((key) => caches.delete(key)))
	);
});

registerRoute(
	/\.(?:png|jpg|jpeg|webp|avif|gif)$/i,
	new CacheFirst({
		cacheName: 'images',
		plugins: [
			new ExpirationPlugin({
				maxEntries: 100,
				maxAgeSeconds: 30 * 24 * 60 * 60
			})
		]
	})
);
