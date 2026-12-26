import { LOCATIONS } from './data';
import type { Picture } from 'vite-imagetools';
import headerLogo from '#lib/assets/header.png?enhanced';
import whereAreWeGoing from '#lib/assets/where-are-we-going.jpg?enhanced';

const AVIF_TEST =
	'data:image/avif;base64,AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAA' +
	'AAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAAA5waXRtAAAAAAABAAAAImlsb2MAAAAAREAAAQA' +
	'BAAAAAAD6AAEAAAAAAAAAGgAAACNpaW5mAAAAAAABAAAAFWluZmUCAAAAAAEAAGF2MDEAAAAAVmlwcnAAAAA4aXB' +
	'jbwAAAAxhdjFDgQAMAAAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAE' +
	'AAQOBAgMAAAAibWRhdBIACggYAAYICGg0IDIMFMAEEEEEAAB5S61W';
const WEBP_TEST = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';

// Define explicit types to satisfy linting
type IdleRequestCallback = (deadline: { didTimeout: boolean; timeRemaining: () => number }) => void;

interface ExtendedWindow extends Window {
	requestIdleCallback: (callback: IdleRequestCallback) => number;
}

interface ExtendedRequestInit extends RequestInit {
	priority?: 'high' | 'low' | 'auto';
}

type ImageSource = string | { src: string; w?: string | number };
type CacheImageInput = string | Picture;

async function checkSupport(dataUri: string): Promise<boolean> {
	if (typeof Image === 'undefined') return false;
	return new Promise((resolve) => {
		const img = new Image();
		img.onload = () => resolve(true);
		img.onerror = () => resolve(false);
		img.src = dataUri;
	});
}

interface Candidate {
	url: string;
	size: number;
	/** `w` is a width in pixels, `x` a screen density. */
	unit: 'w' | 'x';
}

function parseSrcset(srcset: string): Candidate[] {
	return srcset
		.split(',')
		.map((part) => part.trim().match(/^(\S+)(?:\s+([\d.]+)([wx]))?$/))
		.filter((match) => match !== null)
		.map(([, url, size, unit]) => ({
			url,
			size: Number(size ?? 1),
			unit: unit === 'w' ? 'w' : 'x'
		}));
}

export async function warmImageCache() {
	if (typeof window === 'undefined') return;

	// Use requestIdleCallback if available, otherwise delayed timeout
	const run = () => process();
	if ('requestIdleCallback' in window) {
		(window as unknown as ExtendedWindow).requestIdleCallback(run);
	} else {
		setTimeout(run, 3000);
	}
}

function chooseSourcesForBrowser(pic: Picture, avif: boolean, webp: boolean): ImageSource[] {
	if (avif && pic.sources?.avif) {
		return Array.isArray(pic.sources.avif) ? pic.sources.avif : [pic.sources.avif];
	}

	if (webp && pic.sources?.webp) {
		return Array.isArray(pic.sources.webp) ? pic.sources.webp : [pic.sources.webp];
	}

	if (pic.img) {
		return [pic.img];
	}

	return [];
}

/** The few files from a srcset that this device is likely to need offline. */
export function selectSrcsetUrls(srcset: string, pixelRatio: number): string[] {
	const candidates = parseSrcset(srcset).sort((a, b) => a.size - b.size);
	if (candidates.length === 0) return [];

	const targets = candidates[0].unit === 'w' ? [480, 960, 1600] : [pixelRatio];
	const largest = candidates[candidates.length - 1];
	return [
		...new Set(targets.map((size) => (candidates.find((c) => c.size >= size) ?? largest).url))
	];
}

function getUrlsToWarm(image: CacheImageInput, avif: boolean, webp: boolean): string[] {
	if (typeof image === 'string') {
		return [image];
	}

	const pic = image as Picture;
	const chosenSources = chooseSourcesForBrowser(pic, avif, webp);
	const urls = new Set<string>();

	for (const entry of chosenSources) {
		const rawSrc = typeof entry === 'string' ? entry : entry.src;
		if (!rawSrc) continue;

		// Small images are inlined and need no caching.
		if (rawSrc.startsWith('data:')) continue;

		for (const url of selectSrcsetUrls(rawSrc, window.devicePixelRatio)) {
			urls.add(url);
		}
	}

	return [...urls];
}

async function process() {
	const avif = await checkSupport(AVIF_TEST);
	const webp = await checkSupport(WEBP_TEST);

	const urls = new Set<string>();

	for (const loc of LOCATIONS) {
		const img = loc.image;
		if (!img) continue;

		for (const url of getUrlsToWarm(img, avif, webp)) {
			urls.add(url);
		}
	}

	for (const url of getUrlsToWarm(headerLogo as Picture, avif, webp)) {
		urls.add(url);
	}

	for (const url of getUrlsToWarm(whereAreWeGoing as Picture, avif, webp)) {
		urls.add(url);
	}

	// Fetch assets to populate the runtime cache
	for (const url of urls) {
		try {
			const response = await fetch(url, { priority: 'low' } as ExtendedRequestInit);

			if ('caches' in window && response.ok) {
				const imageCache = await caches.open('images');
				await imageCache.put(url, response.clone());
			}
		} catch {
			// Ignore errors
		}
	}
}
