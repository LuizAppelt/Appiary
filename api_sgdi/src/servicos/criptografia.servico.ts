import crypto from 'node:crypto';
import { config } from '../config/env.js';

const ALGORITMO = 'aes-256-gcm';
const TAMANHO_IV_BYTES = 12;
const TAMANHO_AUTH_TAG_BYTES = 16;
const VERSAO_ATUAL = 'v1';

export class ErroCriptografia extends Error {
  public readonly codigo: string;
  public readonly statusCode: number;

  constructor(mensagem: string, codigo = 'ERRO_CRIPTOGRAFIA', statusCode = 500) {
    super(mensagem);
    this.name = 'ErroCriptografia';
    this.codigo = codigo;
    this.statusCode = statusCode;
  }
}

function resolverChaveMestra(chaveHex?: string): Buffer {
  const hex = (chaveHex ?? process.env.INTEGRACOES_MASTER_KEY ?? config.integracoesMasterKey ?? '').trim();

  if (!hex) {
    throw new ErroCriptografia(
      'Chave mestra INTEGRACOES_MASTER_KEY não configurada no servidor.',
      'CHAVE_MESTRA_AUSENTE',
      500
    );
  }

  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new ErroCriptografia(
      'INTEGRACOES_MASTER_KEY inválida: deve conter exatamente 64 caracteres hexadecimais (32 bytes).',
      'CHAVE_MESTRA_INVALIDA',
      500
    );
  }

  return Buffer.from(hex, 'hex');
}

function construirAad(idUsuario: string, contexto: string): Buffer {
  if (!idUsuario || !contexto) {
    throw new ErroCriptografia(
      'idUsuario e contexto são obrigatórios para composição do AAD.',
      'AAD_INVALIDO',
      400
    );
  }
  return Buffer.from(`${idUsuario}:${contexto}`, 'utf8');
}

/**
 * Criptografa um segredo com AES-256-GCM, IV aleatório de 12 bytes, AAD vinculado ao usuário/contexto
 * e AuthTag de 16 bytes.
 * Formato persistido: `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 */
export function criptografarSegredo(
  texto: string,
  idUsuario: string,
  contexto: string,
  chaveHex?: string
): string {
  const chave = resolverChaveMestra(chaveHex);
  const iv = crypto.randomBytes(TAMANHO_IV_BYTES);
  const aad = construirAad(idUsuario, contexto);

  const cipher = crypto.createCipheriv(ALGORITMO, chave, iv, {
    authTagLength: TAMANHO_AUTH_TAG_BYTES,
  });
  cipher.setAAD(aad);

  const ciphertext = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return [
    VERSAO_ATUAL,
    iv.toString('base64'),
    authTag.toString('base64'),
    ciphertext.toString('base64'),
  ].join(':');
}

/**
 * Descriptografa um payload no formato `v1:<iv_base64>:<authTag_base64>:<ciphertext_base64>`
 * validando obrigatoriamente AAD e AuthTag de 16 bytes.
 */
export function descriptografarSegredo(
  payload: string,
  idUsuario: string,
  contexto: string,
  chaveHex?: string
): string {
  const chave = resolverChaveMestra(chaveHex);
  const aad = construirAad(idUsuario, contexto);

  const partes = payload.split(':');
  if (partes.length !== 4) {
    throw new ErroCriptografia(
      'Formato de segredo criptografado inválido.',
      'PAYLOAD_CRIPTO_INVALIDO',
      400
    );
  }

  const [versao, ivB64, authTagB64, ciphertextB64] = partes;
  if (versao !== VERSAO_ATUAL) {
    throw new ErroCriptografia(
      `Versão de criptografia não suportada: '${versao}'.`,
      'VERSAO_CRIPTO_NAO_SUPORTADA',
      400
    );
  }

  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(authTagB64, 'base64');
  const ciphertext = Buffer.from(ciphertextB64, 'base64');

  if (iv.length !== TAMANHO_IV_BYTES || authTag.length !== TAMANHO_AUTH_TAG_BYTES) {
    throw new ErroCriptografia(
      'IV ou AuthTag com tamanho inválido.',
      'PARAMETROS_CRIPTO_INVALIDOS',
      400
    );
  }

  try {
    const decipher = crypto.createDecipheriv(ALGORITMO, chave, iv, {
      authTagLength: TAMANHO_AUTH_TAG_BYTES,
    });
    decipher.setAAD(aad);
    decipher.setAuthTag(authTag);

    const textoClaro = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return textoClaro.toString('utf8');
  } catch {
    throw new ErroCriptografia(
      'Falha ao descriptografar segredo: chave, AAD ou integridade do payload inválidos.',
      'FALHA_DESCRIPTOGRAFIA',
      400
    );
  }
}
