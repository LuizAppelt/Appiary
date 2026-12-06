// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  gerarDocumentoIframeEmail,
  sanitizarHtmlEmail,
} from './sanitizador-email';

describe('sanitizador-email', () => {
  it('remove tags <script>, <iframe>, <object> e atributos on* de vetores XSS', () => {
    const htmlMalicioso = `
      <p>Olá <b>Cliente</b></p>
      <script>alert('xss')</script>
      <iframe src="https://evil.example/phish"></iframe>
      <object data="https://evil.example/payload.swf"></object>
      <img src="x" onerror="alert('img-xss')" />
      <div onclick="stealCookies()">Clique aqui</div>
    `;

    const { htmlSeguro } = sanitizarHtmlEmail(htmlMalicioso);

    expect(htmlSeguro).toContain('<p>Olá <b>Cliente</b></p>');
    expect(htmlSeguro).not.toMatch(/<script/i);
    expect(htmlSeguro).not.toMatch(/<iframe/i);
    expect(htmlSeguro).not.toMatch(/<object/i);
    expect(htmlSeguro).not.toMatch(/onerror/i);
    expect(htmlSeguro).not.toMatch(/onclick/i);
    expect(htmlSeguro).not.toContain('alert(');
  });

  it('remove protocolos perigosos javascript: e preserva links https:// seguros com rel=noopener', () => {
    const html = `
      <p>
        <a href="javascript:alert(1)">Link malicioso</a>
        <a href="https://appiary.dev/proposta">Ver proposta</a>
      </p>
    `;

    const { htmlSeguro } = sanitizarHtmlEmail(html);

    expect(htmlSeguro).not.toMatch(/javascript:/i);
    expect(htmlSeguro).toContain('href="https://appiary.dev/proposta"');
    expect(htmlSeguro).toContain('target="_blank"');
    expect(htmlSeguro).toContain('rel="noopener noreferrer"');
  });

  it('preserva formatação segura como <p>, <b>, <table> e listas', () => {
    const html = `
      <p>Resumo do projeto:</p>
      <table>
        <thead><tr><th>Etapa</th><th>Valor</th></tr></thead>
        <tbody><tr><td><b>Entrega 1</b></td><td>R$ 2.500,00</td></tr></tbody>
      </table>
    `;

    const { htmlSeguro } = sanitizarHtmlEmail(html);

    expect(htmlSeguro).toContain('<table>');
    expect(htmlSeguro).toContain('<th>Etapa</th>');
    expect(htmlSeguro).toContain('<b>Entrega 1</b>');
  });

  it('bloqueia imagens externas por padrão e permite quando explicitamente autorizado', () => {
    const htmlComPixel =
      '<p>Proposta enviada</p><img src="https://tracker.example/pixel.png" alt="pixel" />';

    const bloqueado = sanitizarHtmlEmail(htmlComPixel);
    expect(bloqueado.possuiImagensExternasBloqueadas).toBe(true);
    expect(bloqueado.htmlSeguro).not.toContain('tracker.example');
    expect(bloqueado.htmlSeguro).not.toContain('<img');

    const permitido = sanitizarHtmlEmail(htmlComPixel, {
      permitirImagensExternas: true,
    });
    expect(permitido.possuiImagensExternasBloqueadas).toBe(false);
    expect(permitido.htmlSeguro).toContain('https://tracker.example/pixel.png');
    expect(permitido.htmlSeguro).toContain('referrerpolicy="no-referrer"');
  });

  it('gera documento HTML isolado com CSP restritiva para iframe sandbox', () => {
    const { srcDoc, htmlSeguro } = gerarDocumentoIframeEmail(
      '<p>Olá!</p><script>window.top.location="https://evil.example"</script>'
    );

    expect(htmlSeguro).toContain('<p>Olá!</p>');
    expect(htmlSeguro).not.toMatch(/<script/i);
    expect(srcDoc).toContain('<!DOCTYPE html>');
    expect(srcDoc).toContain("default-src 'none'");
    expect(srcDoc).toContain('img-src data:;');
    expect(srcDoc).toContain('<body><p>Olá!</p></body>');
  });
});
