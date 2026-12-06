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
  geminiApiKey: string;
  geminiModelRapido: string;
  geminiModelContrato: string;
  iaTimeoutMs: number;
  iaRateLimitJanelaMs: number;
  iaRateLimitMaxIteracao: number;
  iaRateLimitMaxGeracao: number;
  integracoesMasterKey: string;
  githubClientId: string;
  githubClientSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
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

function parseNumeroPositivo(valor: string | undefined, padrao: number): number {
  const parsed = Number(valor);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return padrao;
  }
  return Math.floor(parsed);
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
const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
const geminiModelRapido = process.env.GEMINI_MODEL_RAPIDO?.trim() || 'gemini-3.5-flash-lite';
const geminiModelContrato = process.env.GEMINI_MODEL_CONTRATO?.trim() || 'gemini-3.8-flash';
const iaTimeoutMs = parseNumeroPositivo(process.env.IA_TIMEOUT_MS, 45000);
const iaRateLimitJanelaMs = parseNumeroPositivo(process.env.IA_RATE_LIMIT_JANELA_MS, 900000);
const iaRateLimitMaxIteracao = parseNumeroPositivo(process.env.IA_RATE_LIMIT_MAX_ITERACAO, 25);
const iaRateLimitMaxGeracao = parseNumeroPositivo(process.env.IA_RATE_LIMIT_MAX_GERACAO, 8);
const integracoesMasterKey = process.env.INTEGRACOES_MASTER_KEY?.trim() || '';
const githubClientId = process.env.GITHUB_CLIENT_ID?.trim() || '';
const githubClientSecret = process.env.GITHUB_CLIENT_SECRET?.trim() || '';
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
const googleRedirectUri =
  process.env.GOOGLE_REDIRECT_URI?.trim() ||
  'http://localhost:3001/api/integracoes/gmail/callback';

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
  geminiApiKey,
  geminiModelRapido,
  geminiModelContrato,
  iaTimeoutMs,
  iaRateLimitJanelaMs,
  iaRateLimitMaxIteracao,
  iaRateLimitMaxGeracao,
  integracoesMasterKey,
  githubClientId,
  githubClientSecret,
  googleClientId,
  googleClientSecret,
  googleRedirectUri,
};
