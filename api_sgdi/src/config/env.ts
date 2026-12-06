import dotenv from 'dotenv';

// Carrega as variáveis do arquivo .env
dotenv.config();

export interface ConfiguracaoAmbiente {
  porta: number;
  chaveApi: string;
  ambiente: string;
  firebaseProjectId: string;
  firebaseClientEmail: string;
  firebasePrivateKey: string;
  googleApplicationCredentials: string;
  firebaseStorageBucket: string;
  firestoreEmulatorHost: string;
  firebaseAuthEmulatorHost: string;
  frontendUrl: string;
  apiBaseUrl: string;
  corsOrigensPermitidas: string[];
}

function normalizarPrivateKey(valor?: string): string {
  if (!valor) return '';
  return valor.replace(/\\n/g, '\n').trim();
}

function parseOrigensCors(valor: string | undefined, frontendUrl: string): string[] {
  if (valor && valor.trim().length > 0) {
    return valor
      .split(',')
      .map((origem) => origem.trim())
      .filter((origem) => origem.length > 0);
  }

  return Array.from(new Set([frontendUrl, 'http://localhost:8080', 'http://localhost:5173']));
}

const porta = Number(process.env.PORT) || 3001;
const chaveApi = process.env.API_KEY || 'sgdi_secret_token_integracao_externa_2026';
const ambiente = process.env.NODE_ENV || 'development';
const firebaseProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || '';
const firebaseClientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
const firebasePrivateKey = normalizarPrivateKey(process.env.FIREBASE_PRIVATE_KEY);
const googleApplicationCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || '';
const firebaseStorageBucket = process.env.FIREBASE_STORAGE_BUCKET?.trim() || '';
const firestoreEmulatorHost = process.env.FIRESTORE_EMULATOR_HOST?.trim() || '';
const firebaseAuthEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim() || '';
const frontendUrl = process.env.FRONTEND_URL?.trim() || 'http://localhost:8080';
const apiBaseUrl = process.env.API_BASE_URL?.trim() || `http://localhost:${porta}`;
const corsOrigensPermitidas = parseOrigensCors(process.env.CORS_ORIGENS_PERMITIDAS, frontendUrl);

if (!process.env.API_KEY) {
  console.warn(
    '[AVISO DE SEGURANÇA] A variável de ambiente API_KEY não foi explicitamente definida no arquivo .env. Utilizando chave padrão para ambiente de desenvolvimento.'
  );
}

export const config: ConfiguracaoAmbiente = {
  porta,
  chaveApi,
  ambiente,
  firebaseProjectId,
  firebaseClientEmail,
  firebasePrivateKey,
  googleApplicationCredentials,
  firebaseStorageBucket,
  firestoreEmulatorHost,
  firebaseAuthEmulatorHost,
  frontendUrl,
  apiBaseUrl,
  corsOrigensPermitidas,
};
