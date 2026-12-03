import { createContext, useContext, useState, useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import {
    onAuthStateChanged,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    GoogleAuthProvider,
    FacebookAuthProvider,
    signInWithCredential,
    signInWithPopup,
    signInWithRedirect,
    getRedirectResult,
    deleteUser,
} from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";
import {
    buildFacebookOAuthUrl,
    buildGoogleOAuthUrl,
    generateRandomState,
    getOAuthConfig,
    mapOAuthErrorMessage,
    validateOAuthCallback,
} from "../src/auth/oauth2";
import {
    buildConsentMetadata,
    buildUserPortabilityExportJson,
    purgeLocalDeviceData,
} from "../src/privacy/lgpd";
import { accountRef, readAccount, accountStore, countPendingForUser, subscribeAccountChanges, subscribeToForegroundSync, syncAuthenticatedUser } from "../src/offline/runtimeSync";

WebBrowser.maybeCompleteAuthSession();

const authContext = createContext();

async function ensureUserProfileDocument(firebaseUser) {
    if (!firebaseUser?.uid) return;
    try {
        const userRef = doc(db, "users", firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
            const consent = buildConsentMetadata();
            await setDoc(userRef, {
                nome: firebaseUser.displayName || "",
                email: firebaseUser.email || "",
                dataSchemaVersion: 3,
                criadoEm: new Date(),
                atualizadoEm: new Date(),
                ...consent,
            });
        }
    } catch (error) {
        console.warn("Aviso ao provisionar perfil inicial:", error?.message || error);
    }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [syncState, setSyncState] = useState({ status: "idle", pendingCount: 0 });
    const [dataVersion, setDataVersion] = useState(0);
    const syncHandler = useRef(() => Promise.resolve());

    useEffect(() => {
        if (Platform.OS === "web") {
            getRedirectResult(auth)
                .then(async (result) => {
                    if (result?.user) {
                        await ensureUserProfileDocument(result.user);
                        setUser(result.user);
                    }
                })
                .catch((err) => {
                    console.warn("Aviso no retorno OAuth redirect:", err?.code || err?.message);
                });
        }

        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setUser(currentUser);
            setLoading(false);
        });

        return () => unsubscribe();
    }, []);

    useEffect(() => {
        let cancelled = false;
        let intervalId = null;

        async function syncCurrentUser() {
            if (!user?.uid) {
                if (!cancelled) setSyncState({ status: "idle", pendingCount: 0 });
                return;
            }

            try {
                const queued = await countPendingForUser(user.uid);
                if (!cancelled) setSyncState({ status: "syncing", pendingCount: queued });
                const result = await syncAuthenticatedUser(db, user.uid);
                const pendingCount = await countPendingForUser(user.uid);
                if (!cancelled) {
                    setSyncState({
                        status: result.status,
                        pendingCount,
                        message: result.message,
                    });
                    setDataVersion((value) => value + 1);
                }
            } catch (error) {
                const pendingCount = await countPendingForUser(user.uid);
                if (!cancelled) {
                    setSyncState({
                        status: error?.code === 'unavailable' ? 'offline' : 'error',
                        pendingCount,
                        message: error?.message || "Não foi possível sincronizar os dados locais.",
                    });
                }
            }
        }

        syncHandler.current = syncCurrentUser;
        syncCurrentUser();
        intervalId = setInterval(syncCurrentUser, 60000);
        const unsubscribeForeground = subscribeToForegroundSync(syncCurrentUser);
        const unsubscribeChanges = subscribeAccountChanges(syncCurrentUser);

        return () => {
            cancelled = true;
            if (intervalId) clearInterval(intervalId);
            unsubscribeForeground();
            unsubscribeChanges();
        };
    }, [user?.uid]);

    async function signIn(email, password) {
        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            await ensureUserProfileDocument(userCredential.user);
            setUser(userCredential.user);
            return userCredential.user;
        } catch (error) {
            console.error("Erro ao fazer login:", error);
            throw new Error(mapOAuthErrorMessage(error));
        }
    }

    async function signUp(email, password) {
        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            setUser(userCredential.user);
            return userCredential.user;
        } catch (error) {
            console.log("Erro ao criar conta:", error);
            throw new Error(mapOAuthErrorMessage(error));
        }
    }

    /**
     * Login OAuth 2.0 com conta Google (Android, iOS e Web) integrado ao Firebase Auth.
     */
    async function signInWithGoogle() {
        try {
            if (Platform.OS === "web") {
                const provider = new GoogleAuthProvider();
                provider.addScope("email");
                provider.addScope("profile");
                provider.setCustomParameters({ prompt: "select_account" });
                try {
                    const userCredential = await signInWithPopup(auth, provider);
                    await ensureUserProfileDocument(userCredential.user);
                    setUser(userCredential.user);
                    return userCredential.user;
                } catch (popupErr) {
                    if (popupErr?.code === "auth/popup-blocked") {
                        await signInWithRedirect(auth, provider);
                        return null;
                    }
                    throw popupErr;
                }
            }

            const cfg = getOAuthConfig();
            const clientId =
                Platform.OS === "ios" ? cfg.googleIosClientId : cfg.googleAndroidClientId;

            if (!clientId) {
                throw new Error(
                    "Configure EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID (e Android/iOS Client ID) no arquivo .env para habilitar o login com Google."
                );
            }

            const redirectUri = Linking.createURL("auth/callback");
            const state = generateRandomState(24);
            const nonce = generateRandomState(24);
            const authUrl = buildGoogleOAuthUrl({ clientId, redirectUri, state, nonce });

            const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
            if (result.type !== "success" || !result.url) {
                return null; // Usuário cancelou
            }

            const validation = validateOAuthCallback(result.url, state, "google");
            if (!validation.ok) {
                throw new Error(validation.error);
            }

            const credential = GoogleAuthProvider.credential(
                validation.tokens.idToken,
                validation.tokens.accessToken
            );
            const userCredential = await signInWithCredential(auth, credential);
            await ensureUserProfileDocument(userCredential.user);
            setUser(userCredential.user);
            return userCredential.user;
        } catch (error) {
            const friendly = mapOAuthErrorMessage(error);
            if (friendly === "CANCELLED") return null;
            throw new Error(friendly);
        }
    }

    /**
     * Login OAuth 2.0 com conta Facebook (Android, iOS e Web) integrado ao Firebase Auth.
     */
    async function signInWithFacebook() {
        try {
            if (Platform.OS === "web") {
                const provider = new FacebookAuthProvider();
                provider.addScope("email");
                provider.addScope("public_profile");
                try {
                    const userCredential = await signInWithPopup(auth, provider);
                    await ensureUserProfileDocument(userCredential.user);
                    setUser(userCredential.user);
                    return userCredential.user;
                } catch (popupErr) {
                    if (popupErr?.code === "auth/popup-blocked") {
                        await signInWithRedirect(auth, provider);
                        return null;
                    }
                    throw popupErr;
                }
            }

            const cfg = getOAuthConfig();
            if (!cfg.facebookAppId) {
                throw new Error(
                    "Configure EXPO_PUBLIC_FACEBOOK_APP_ID no arquivo .env e ative o provedor Facebook no Firebase Console."
                );
            }

            const redirectUri = Linking.createURL("auth/callback");
            const state = generateRandomState(24);
            const authUrl = buildFacebookOAuthUrl({
                appId: cfg.facebookAppId,
                redirectUri,
                state,
            });

            const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
            if (result.type !== "success" || !result.url) {
                return null; // Usuário cancelou
            }

            const validation = validateOAuthCallback(result.url, state, "facebook");
            if (!validation.ok) {
                throw new Error(validation.error);
            }

            const credential = FacebookAuthProvider.credential(validation.tokens.accessToken);
            const userCredential = await signInWithCredential(auth, credential);
            await ensureUserProfileDocument(userCredential.user);
            setUser(userCredential.user);
            return userCredential.user;
        } catch (error) {
            const friendly = mapOAuthErrorMessage(error);
            if (friendly === "CANCELLED") return null;
            throw new Error(friendly);
        }
    }

    async function signOut() {
        if (user?.uid && await countPendingForUser(user.uid) > 0) {
            throw new Error("Há alterações salvas no aparelho aguardando envio. Sincronize antes de sair.");
        }
        await auth.signOut();
        setUser(null);
    }

    async function resetPassword(email) {
        try {
            await sendPasswordResetEmail(auth, email);
        } catch (error) {
            console.error("Erro ao enviar e-mail:", error.message);
            throw error;
        }
    }

    /**
     * LGPD Art. 18, II e V — Exporta todos os dados pessoais e operacionais do titular em JSON.
     */
    async function exportMyPersonalData() {
        const currentUser = auth.currentUser || user;
        if (!currentUser?.uid) {
            throw new Error("Usuário não autenticado.");
        }
        const snap = await readAccount(accountRef(currentUser.uid));
        return buildUserPortabilityExportJson({
            user: {
                uid: currentUser.uid,
                email: currentUser.email,
                displayName: currentUser.displayName,
            },
            firestoreUserData: snap.exists() ? snap.data() : null,
        });
    }

    /**
     * LGPD Art. 18, VI — Direito ao Esquecimento (Eliminação Definitiva):
     * 1) Purga subcoleções (farms -> animals -> inseminations) e o documento users/{uid} no Firestore;
     * 2) Limpa dados locais (AsyncStorage + SQLite offline);
     * 3) Exclui a conta no Firebase Authentication.
     */
    async function deleteAccountAndAllData() {
        const currentUser = auth.currentUser;
        if (!currentUser?.uid) {
            throw new Error("Sessão inválida. Faça login novamente para excluir a conta.");
        }

        const uid = currentUser.uid;
        if (await countPendingForUser(uid) > 0) throw new Error("Sincronize as alterações pendentes antes de excluir a conta.");

        // 1. Purga subcoleções versionadas (se existirem)
        try {
            const profileSnap = await getDoc(doc(db, "users", uid));
            const profileData = profileSnap.exists() ? profileSnap.data() : {};
            const legacyFarmIds = new Set(
                (Array.isArray(profileData?.fazendas) ? profileData.fazendas : [])
                    .map((farm) => farm?.id)
                    .filter(Boolean)
                    .map(String)
            );

            const farmsCol = collection(db, "users", uid, "farms");
            const farmsSnap = await getDocs(farmsCol);
            for (const farmDoc of farmsSnap.docs) {
                legacyFarmIds.add(farmDoc.id);
                const animalsCol = collection(db, "users", uid, "farms", farmDoc.id, "animals");
                const animalsSnap = await getDocs(animalsCol);
                for (const animalDoc of animalsSnap.docs) {
                    const insCol = collection(
                        db,
                        "users",
                        uid,
                        "farms",
                        farmDoc.id,
                        "animals",
                        animalDoc.id,
                        "inseminations"
                    );
                    const insSnap = await getDocs(insCol);
                    for (const insDoc of insSnap.docs) {
                        await deleteDoc(insDoc.ref);
                    }
                    await deleteDoc(animalDoc.ref);
                }
                await deleteDoc(farmDoc.ref);
            }

            // A loja pública fica fora de users/{uid}; remove-a explicitamente
            // para não deixar catálogo órfão após o direito de apagamento.
            for (const farmId of legacyFarmIds) {
                const storeRef = doc(db, "publicStores", farmId);
                const storeSnap = await getDoc(storeRef);
                if (storeSnap.exists() && storeSnap.data().ownerId === uid) await deleteDoc(storeRef);
            }
            const receipts = await getDocs(collection(db, "users", uid, "syncReceipts"));
            for (const receipt of receipts.docs) await deleteDoc(receipt.ref);
        } catch (subErr) {
            throw new Error(`Exclusão incompleta. Tente novamente antes de remover a conta: ${subErr?.message || subErr}`);
        }

        // 2. Exclui o documento principal do usuário no Firestore
        await deleteDoc(doc(db, "users", uid));

        // 3. Limpa armazenamento local do aparelho (SQLite + AsyncStorage)
        await purgeLocalDeviceData();
        await accountStore.remove(uid);

        // 4. Remove a identidade no Firebase Auth
        try {
            await deleteUser(currentUser);
            setUser(null);
        } catch (error) {
            if (error?.code === "auth/requires-recent-login") {
                throw new Error(
                    "Por segurança, saia e faça login novamente antes de concluir a exclusão definitiva da conta."
                );
            }
            throw error;
        }
    }

    return (
        <authContext.Provider
            value={{
                user,
                loading,
                syncState,
                dataVersion,
                syncNow: () => syncHandler.current(),
                signIn,
                signUp,
                signInWithGoogle,
                signInWithFacebook,
                signOut,
                resetPassword,
                exportMyPersonalData,
                deleteAccountAndAllData,
            }}
        >
            {children}
        </authContext.Provider>
    );
}

export function useAuth() {
    return useContext(authContext);
}
