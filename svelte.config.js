import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://svelte.dev/docs/kit/integrations
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-auto only supports some environments, see https://svelte.dev/docs/kit/adapter-auto for a list.
		// If your environment is not supported, or you settled on a specific environment, switch out the adapter.
		// See https://svelte.dev/docs/kit/adapters for more information about adapters.
		adapter: adapter({
			fallback: '404.html'
		}),
		// Emitted as a <meta> tag, since GitHub Pages cannot send custom headers.
		csp: {
			mode: 'hash',
			directives: {
				'default-src': ['self'],
				'script-src': ['self', 'https://apis.google.com'],
				// Svelte transitions and inline style attributes need unsafe-inline.
				'style-src': ['self', 'unsafe-inline'],
				'img-src': ['self', 'data:', 'blob:', 'https://*.googleusercontent.com'],
				'font-src': ['self', 'data:'],
				// Firebase Auth and Firestore.
				'connect-src': ['self', 'https://*.googleapis.com', 'https://apis.google.com'],
				// Firebase Auth's Google sign-in helper.
				'frame-src': ['https://journeytomordor-98c3d.firebaseapp.com'],
				'worker-src': ['self'],
				'manifest-src': ['self'],
				'object-src': ['none'],
				'base-uri': ['self'],
				'form-action': ['self']
			}
		},
		paths: {
			base: process.env.BASE_PATH || ''
		}
	}
};

export default config;
