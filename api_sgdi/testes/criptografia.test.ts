import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  criptografarSegredo,
  descriptografarSegredo,
  ErroCriptografia,
} from '../src/servicos/criptografia.servico.js';

const CHAVE_MESTRA_TESTE = crypto.randomBytes(32).toString('hex');

describe('Serviço de Criptografia AES-256-GCM (criptografia.servico.ts)', () => {
  it('realiza roundtrip completo no formato v1:<iv>:<authTag>:<ciphertext> com IV aleatório', () => {
    const segredoOriginal = 'github_pat_11ABCDEF_teste_segredo_super_confidencial';
    const cifrado1 = criptografarSegredo(segredoOriginal, 'uid-123', 'github', CHAVE_MESTRA_TESTE);
    const cifrado2 = criptografarSegredo(segredoOriginal, 'uid-123', 'github', CHAVE_MESTRA_TESTE);

    expect(cifrado1).not.toBe(cifrado2);
    const partes = cifrado1.split(':');
    expect(partes).toHaveLength(4);
    expect(partes[0]).toBe('v1');
    expect(Buffer.from(partes[1], 'base64').length).toBe(12);
    expect(Buffer.from(partes[2], 'base64').length).toBe(16);

    const decifrado = descriptografarSegredo(cifrado1, 'uid-123', 'github', CHAVE_MESTRA_TESTE);
    expect(decifrado).toBe(segredoOriginal);
  });

  it('rejeita descriptografia quando AAD (idUsuario ou contexto) é adulterado', () => {
    const cifrado = criptografarSegredo('token-secreto', 'uid-123', 'github', CHAVE_MESTRA_TESTE);

    expect(() =>
      descriptografarSegredo(cifrado, 'uid-outro', 'github', CHAVE_MESTRA_TESTE)
    ).toThrow(ErroCriptografia);

    expect(() =>
      descriptografarSegredo(cifrado, 'uid-123', 'gmail', CHAVE_MESTRA_TESTE)
    ).toThrow(ErroCriptografia);
  });

  it('rejeita ciphertext ou authTag adulterados', () => {
    const cifrado = criptografarSegredo('token-secreto', 'uid-123', 'github', CHAVE_MESTRA_TESTE);
    const [versao, iv, authTag, ciphertext] = cifrado.split(':');

    const cipherBuf = Buffer.from(ciphertext, 'base64');
    cipherBuf[0] = cipherBuf[0] ^ 0xff;
    const payloadAdulterado = [versao, iv, authTag, cipherBuf.toString('base64')].join(':');

    expect(() =>
      descriptografarSegredo(payloadAdulterado, 'uid-123', 'github', CHAVE_MESTRA_TESTE)
    ).toThrow(ErroCriptografia);

    const tagBuf = Buffer.from(authTag, 'base64');
    tagBuf[0] = tagBuf[0] ^ 0xff;
    const tagAdulterada = [versao, iv, tagBuf.toString('base64'), ciphertext].join(':');

    expect(() =>
      descriptografarSegredo(tagAdulterada, 'uid-123', 'github', CHAVE_MESTRA_TESTE)
    ).toThrow(ErroCriptografia);
  });

  it('rejeita chave mestra ausente ou fora do padrão de 64 caracteres hex', () => {
    expect(() => criptografarSegredo('abc', 'uid-1', 'github', 'chave-curta')).toThrow(
      ErroCriptografia
    );
    expect(() => criptografarSegredo('abc', 'uid-1', 'github', '')).toThrow(ErroCriptografia);
  });
});
