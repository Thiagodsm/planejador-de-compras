import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Content-Security-Policy do build publicado (research D-06): só recursos do próprio site e nenhuma conexão aberta
// pelo código, então um código acidental não consegue enviar as planilhas para fora (FR-027, SC-008).
// A leitura e a escrita dos .xlsx rodam sem Web Worker, por isso `worker-src 'none'` e sem `blob:` nos scripts.
const POLITICA_DE_SEGURANCA = [
  "default-src 'self'",
  "connect-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "worker-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

/** Só no build: o modo de desenvolvimento do Vite injeta estilos e uma conexão de recarga que a política bloquearia. */
function politicaDeSeguranca(): Plugin {
  return {
    name: 'politica-de-seguranca',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITICA_DE_SEGURANCA },
          injectTo: 'head-prepend',
        },
      ],
    },
  };
}

// O site é publicado em https://<usuário>.github.io/planejador-de-compras/, por isso o caminho base.
export default defineConfig({
  base: '/planejador-de-compras/',
  plugins: [politicaDeSeguranca()],
  build: {
    target: 'es2022',
    // O polyfill de pré-carga usa fetch, que a política de segurança do build bloqueia (D-06).
    modulePreload: { polyfill: false },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
