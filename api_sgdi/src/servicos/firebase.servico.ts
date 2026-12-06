import fs from 'node:fs';
import path from 'node:path';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App,
  type AppOptions,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { config } from '../config/env.js';

let appInicializado: App | null = null;
let tentativaInicializacaoRealizada = false;

function possuiServiceAccountExplicita(): boolean {
  return Boolean(
    config.firebaseProjectId &&
      config.firebaseClientEmail &&
      config.firebasePrivateKey &&
      !config.firebasePrivateKey.includes('SUBSTITUA_PELA_CHAVE_PRIVADA')
  );
}

function possuiAdcValido(): boolean {
  if (!config.googleApplicationCredentials) {
    return false;
  }
  const caminhoResolvido = path.resolve(config.googleApplicationCredentials);
  return fs.existsSync(caminhoResolvido);
}

function possuiEmulatorConfigurado(): boolean {
  return Boolean(config.firestoreEmulatorHost || config.firebaseAuthEmulatorHost);
}

function inicializarFirebaseAdmin(): App | null {
  if (tentativaInicializacaoRealizada) {
    return appInicializado;
  }
  tentativaInicializacaoRealizada = true;

  const appsExistentes = getApps();
  if (appsExistentes.length > 0) {
    appInicializado = appsExistentes[0];
    return appInicializado;
  }

  try {
    if (possuiServiceAccountExplicita()) {
      const options: AppOptions = {
        credential: cert({
          projectId: config.firebaseProjectId,
          clientEmail: config.firebaseClientEmail,
          privateKey: config.firebasePrivateKey,
        }),
        projectId: config.firebaseProjectId,
      };
      if (config.firebaseStorageBucket) {
        options.storageBucket = config.firebaseStorageBucket;
      }
      appInicializado = initializeApp(options);
      return appInicializado;
    }

    if (possuiAdcValido()) {
      const options: AppOptions = {
        credential: applicationDefault(),
      };
      if (config.firebaseProjectId) {
        options.projectId = config.firebaseProjectId;
      }
      if (config.firebaseStorageBucket) {
        options.storageBucket = config.firebaseStorageBucket;
      }
      appInicializado = initializeApp(options);
      return appInicializado;
    }

    if (possuiEmulatorConfigurado()) {
      const options: AppOptions = {
        projectId: config.firebaseProjectId || 'demo-sgdi-freela',
      };
      if (config.firebaseStorageBucket) {
        options.storageBucket = config.firebaseStorageBucket;
      }
      appInicializado = initializeApp(options);
      return appInicializado;
    }
  } catch (err) {
    console.warn('[AVISO] Não foi possível inicializar o Firebase Admin SDK (modo fallback em memória ativo):', err);
    appInicializado = null;
  }

  return appInicializado;
}

export function obterFirebaseAdmin(): App | null {
  return inicializarFirebaseAdmin();
}

export function firebaseConfigurado(): boolean {
  return obterFirebaseAdmin() !== null;
}

export function obterFirestoreAdmin(): Firestore | null {
  const app = obterFirebaseAdmin();
  if (!app) return null;
  return getFirestore(app);
}

export function obterAuthAdmin(): Auth | null {
  const app = obterFirebaseAdmin();
  if (!app) return null;
  return getAuth(app);
}

export function obterStorageAdmin(): Storage | null {
  const app = obterFirebaseAdmin();
  if (!app) return null;
  return getStorage(app);
}

// Aliases alinhados com ARQUITETURA_FIREBASE.md
export const obterFirestore = obterFirestoreAdmin;
export const obterFirebaseAuth = obterAuthAdmin;
export const obterFirebaseStorage = obterStorageAdmin;
