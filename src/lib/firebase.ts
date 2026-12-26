import { initializeApp } from 'firebase/app';
import {
	browserLocalPersistence,
	browserSessionPersistence,
	getAuth,
	GoogleAuthProvider,
	indexedDBLocalPersistence,
	initializeAuth,
	type Auth
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { STORAGE_MODE_KEY } from './storage.keys';

// These values identify the Firebase project and are public by design. Access to user data is
// controlled by firestore.rules, not by keeping this config secret.
const firebaseConfig = {
	apiKey: 'AIzaSyD7DUP7QHiYrTl0N33a8TPR6LbsRsVKE4g',
	authDomain: 'journeytomordor-98c3d.firebaseapp.com',
	projectId: 'journeytomordor-98c3d',
	storageBucket: 'journeytomordor-98c3d.firebasestorage.app',
	messagingSenderId: '304883708353',
	appId: '1:304883708353:web:2ad0b59807c5560c8d7f40'
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

/**
 * getAuth() registers the Google sign-in popup handler, and on Safari and mobile browsers that
 * contacts Google as soon as the page loads. Local mode promises not to do that, so there we
 * leave the handler out; AuthModal passes it explicitly when the user actually signs in.
 */
function createAuth(): Auth {
	const isLocalMode =
		typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_MODE_KEY) === 'local';
	if (!isLocalMode) return getAuth(app);

	return initializeAuth(app, {
		persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
	});
}

// Initialize Firebase features
export const auth = createAuth();
export const googleProvider = new GoogleAuthProvider();
export const db = getFirestore(app);
