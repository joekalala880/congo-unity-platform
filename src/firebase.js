import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

// V12.0 Phase 2/3 — before this, every value here was a literal, so local
// dev, staging, and production all had to point at the exact same
// Firebase project (there was no way to configure otherwise without
// editing source). Values now come from VITE_FIREBASE_* env vars, with
// the project's original, still-in-use values as the fallback default —
// so this is a non-breaking change: an unconfigured checkout behaves
// exactly as before. Standing up an actual separate staging Firebase
// project (a real console/billing action) is outside what this session
// can do; this only makes the code CAPABLE of pointing elsewhere via
// .env, once a staging project exists. See .env.example.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyDNljDNMNtgTLaqwPbAz8YaNYxQG2Sr1uE",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "congo-unity-platform.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "congo-unity-platform",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "congo-unity-platform.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "335406147258",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:335406147258:web:41f5d6d8f5639c0d614483",
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
