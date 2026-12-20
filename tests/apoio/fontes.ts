// Leitura do código-fonte do app para os testes que conferem regras do projeto (acessibilidade, constituição).
// Só lê arquivos do próprio repositório; não escreve nada.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ_DO_REPOSITORIO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export interface Fonte {
  /** Caminho relativo à raiz do repositório, com barras normais (ex.: `src/ui/gerar.ts`). */
  caminho: string;
  texto: string;
}

function listar(pasta: string, extensoes: readonly string[]): string[] {
  const achados: string[] = [];
  for (const nome of readdirSync(pasta).sort()) {
    const completo = join(pasta, nome);
    if (statSync(completo).isDirectory()) achados.push(...listar(completo, extensoes));
    else if (extensoes.some((extensao) => nome.endsWith(extensao))) achados.push(completo);
  }
  return achados;
}

/** Todos os arquivos com as extensões dadas dentro de uma pasta do repositório (ex.: `src`), em ordem alfabética. */
export function lerFontes(pastaRelativa: string, extensoes: readonly string[] = ['.ts']): Fonte[] {
  return listar(join(RAIZ_DO_REPOSITORIO, pastaRelativa), extensoes).map((completo) => ({
    caminho: relative(RAIZ_DO_REPOSITORIO, completo).split('\\').join('/'),
    texto: readFileSync(completo, 'utf8').replace(/\r\n/g, '\n'),
  }));
}
