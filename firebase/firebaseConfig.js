import { Platform } from "react-native";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, initializeAuth } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY || "demo-api-key",
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || "demo.firebaseapp.com",
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || "demo-project",
    storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || "demo.firebasestorage.app",
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "000000000000",
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID || "1:000000000000:web:demo",
    measurementId: process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID || "",
};

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createPlatformAuth() {
    if (Platform.OS === "web") {
        return getAuth(app);
    }

    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const rnAuth = require("@firebase/auth/dist/rn/index.js");
        if (rnAuth?.getReactNativePersistence) {
            return initializeAuth(app, {
                persistence: rnAuth.getReactNativePersistence(AsyncStorage),
            });
        }
    } catch {
        // Fallback seguro caso já inicializado (Hot Reload) ou ambiente de teste
    }

    return getAuth(app);
}

export const auth = createPlatformAuth();
export const db = getFirestore(app);
