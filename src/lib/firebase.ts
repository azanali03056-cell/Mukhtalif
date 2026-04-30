import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

if (!firebaseConfig || !firebaseConfig.apiKey) {
  console.error("Firebase configuration is missing or invalid. Check firebase-applet-config.json.");
}

const app = initializeApp(firebaseConfig);
if (typeof window !== 'undefined') {
  console.log("Firebase initialized for domain:", window.location.hostname);
}
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId || 'default');
export const auth = getAuth(app);
