/**
 * Cliente Firebase Web SDK — SGDI Freela (FMS).
 *
 * Inicialização idempotente para Auth, Cloud Firestore e Storage opcional (Spark-first),
 * com conexão automática aos Firebase Emulators quando `VITE_FIREBASE_USE_EMULATOR=true`
 * e degradação segura quando o arquivo `.env` não estiver configurado (ex.: testes unitários).
 */

import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, type Firestore } from "firebase/firestore";
import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";

const env = import.meta.env;

const API_KEY = (env.VITE_FIREBASE_API_KEY ?? "").trim();
const AUTH_DOMAIN = (env.VITE_FIREBASE_AUTH_DOMAIN ?? "").trim();
const PROJECT_ID = (env.VITE_FIREBASE_PROJECT_ID ?? "").trim();
const STORAGE_BUCKET = (env.VITE_FIREBASE_STORAGE_BUCKET ?? "").trim();
const MESSAGING_SENDER_ID = (env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "").trim();
const APP_ID = (env.VITE_FIREBASE_APP_ID ?? "").trim();
const MEASUREMENT_ID = (env.VITE_FIREBASE_MEASUREMENT_ID ?? "").trim();
const USE_EMULATOR = String(env.VITE_FIREBASE_USE_EMULATOR ?? "").toLowerCase() === "true";

function valorValido(v: string): boolean {
  return (
    v.length > 0 &&
    !v.startsWith("sua_") &&
    !v.startsWith("seu-") &&
    v !== "000000000000"
  );
}

/**
 * Indica se há configuração válida para inicializar o Firebase SDK
 * (credenciais reais no `.env` ou modo Emulator local explícito).
 */
export const firebaseConfigurado: boolean =
  USE_EMULATOR || (valorValido(API_KEY) && valorValido(PROJECT_ID) && valorValido(APP_ID));

export const usandoEmulator: boolean = USE_EMULATOR;

const firebaseConfig: FirebaseOptions = {
  apiKey: API_KEY || "demo-sgdi-api-key",
  authDomain: AUTH_DOMAIN || `${PROJECT_ID || "demo-sgdi"}.firebaseapp.com`,
  projectId: PROJECT_ID || "demo-sgdi",
  ...(STORAGE_BUCKET ? { storageBucket: STORAGE_BUCKET } : {}),
  ...(MESSAGING_SENDER_ID ? { messagingSenderId: MESSAGING_SENDER_ID } : {}),
  appId: APP_ID || "1:000000000000:web:demo-sgdi",
  ...(MEASUREMENT_ID ? { measurementId: MEASUREMENT_ID } : {}),
};

let appInstancia: FirebaseApp | null = null;
let authInstancia: Auth | null = null;
let dbInstancia: Firestore | null = null;
let storageInstancia: FirebaseStorage | null = null;

// Guarda global para evitar reconexão duplicada aos Emulators durante Vite HMR
const chaveEmuladoresConectados = "__SGDI_FIREBASE_EMULATORS_CONNECTED__";

if (firebaseConfigurado) {
  try {
    appInstancia = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    authInstancia = getAuth(appInstancia);
    dbInstancia = getFirestore(appInstancia);

    if (STORAGE_BUCKET || USE_EMULATOR) {
      try {
        storageInstancia = getStorage(appInstancia);
      } catch (err) {
        console.warn("Aviso ao inicializar Firebase Storage opcional:", err);
        storageInstancia = null;
      }
    }

    if (USE_EMULATOR && !(globalThis as Record<string, unknown>)[chaveEmuladoresConectados]) {
      connectAuthEmulator(authInstancia, "http://127.0.0.1:9099", {
        disableWarnings: true,
      });
      // Firestore Emulator na porta 8081 (conforme firebase.json / ARQUITETURA_FIREBASE.md)
      connectFirestoreEmulator(dbInstancia, "127.0.0.1", 8081);
      if (storageInstancia) {
        connectStorageEmulator(storageInstancia, "127.0.0.1", 9199);
      }
      (globalThis as Record<string, unknown>)[chaveEmuladoresConectados] = true;
    }
  } catch (err) {
    console.error("Erro ao inicializar cliente Firebase:", err);
    appInstancia = null;
    authInstancia = null;
    dbInstancia = null;
    storageInstancia = null;
  }
}

export const firebaseApp: FirebaseApp | null = appInstancia;
export const auth: Auth | null = authInstancia;
export const db: Firestore | null = dbInstancia;
export const storage: FirebaseStorage | null = storageInstancia;

export function obterAuthObrigatorio(): Auth {
  if (!auth) {
    throw new Error(
      "Firebase Auth não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env."
    );
  }
  return auth;
}

export function obterFirestoreObrigatorio(): Firestore {
  if (!db) {
    throw new Error(
      "Cloud Firestore não configurado. Verifique as variáveis VITE_FIREBASE_* no arquivo .env."
    );
  }
  return db;
}
