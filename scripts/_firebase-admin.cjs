const fs = require('node:fs');
const path = require('node:path');

function resolverModulo(nomeModulo) {
  try {
    return require(nomeModulo);
  } catch {
    return require(path.resolve(__dirname, '../api_sgdi/node_modules', nomeModulo));
  }
}

const dotenv = resolverModulo('dotenv');
const admin = resolverModulo('firebase-admin');

// Carrega variáveis de api_sgdi/.env (se existir) e .env na raiz (sem sobrescrever env já exportadas)
const caminhoEnvApi = path.resolve(__dirname, '../api_sgdi/.env');
if (fs.existsSync(caminhoEnvApi)) {
  dotenv.config({ path: caminhoEnvApi });
}
const caminhoEnvRaiz = path.resolve(__dirname, '../.env');
if (fs.existsSync(caminhoEnvRaiz)) {
  dotenv.config({ path: caminhoEnvRaiz });
}

function normalizarPrivateKey(valor) {
  if (!valor) return '';
  return String(valor).replace(/\\n/g, '\n').trim();
}

function inicializarFirestoreAdmin() {
  if (admin.apps.length > 0) {
    return admin.firestore();
  }

  const projectId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
  const privateKey = normalizarPrivateKey(process.env.FIREBASE_PRIVATE_KEY);
  const adcPath = (process.env.GOOGLE_APPLICATION_CREDENTIALS || '').trim();
  const emulatorHost = (process.env.FIRESTORE_EMULATOR_HOST || '').trim();

  if (projectId && clientEmail && privateKey && !privateKey.includes('SUBSTITUA_PELA_CHAVE_PRIVADA')) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId,
        clientEmail,
        privateKey,
      }),
      projectId,
    });
    console.log(`🔥 Firebase Admin conectado via Service Account (projeto: ${projectId})`);
    return admin.firestore();
  }

  if (adcPath && fs.existsSync(path.resolve(adcPath))) {
    const options = {
      credential: admin.credential.applicationDefault(),
    };
    if (projectId) {
      options.projectId = projectId;
    }
    admin.initializeApp(options);
    console.log(`🔥 Firebase Admin conectado via GOOGLE_APPLICATION_CREDENTIALS (${adcPath})`);
    return admin.firestore();
  }

  if (emulatorHost) {
    const projetoEmulator = projectId || 'demo-sgdi-freela';
    admin.initializeApp({ projectId: projetoEmulator });
    console.log(`🔥 Firebase Admin conectado ao Firestore Emulator (${emulatorHost}, projeto: ${projetoEmulator})`);
    return admin.firestore();
  }

  throw new Error(
    'Credenciais Firebase Admin não configuradas. Defina FIREBASE_PROJECT_ID/FIREBASE_CLIENT_EMAIL/FIREBASE_PRIVATE_KEY, ' +
      'GOOGLE_APPLICATION_CREDENTIALS ou FIRESTORE_EMULATOR_HOST (ex.: 127.0.0.1:8081) antes de executar o seed.'
  );
}

async function limparColecao(db, nomeColecao, tamanhoLote = 450) {
  let totalRemovidos = 0;

  while (true) {
    const snapshot = await db.collection(nomeColecao).limit(tamanhoLote).get();
    if (snapshot.empty) {
      break;
    }

    const batch = db.batch();
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
    totalRemovidos += snapshot.size;
  }

  return totalRemovidos;
}

module.exports = {
  admin,
  inicializarFirestoreAdmin,
  limparColecao,
};
