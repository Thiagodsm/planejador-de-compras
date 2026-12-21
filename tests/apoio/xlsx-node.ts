// Leitura e gravação de .xlsx no Node, para os testes.
// Usa a entrada Node das bibliotecas e as mesmas funções puras que o navegador usa
// (planilhaDeAbas e paraFolhasDaBiblioteca), então os testes cobrem o mesmo caminho dos dados.

import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import lerXlsx from 'read-excel-file/node';
import escreverXlsx from 'write-excel-file/node';
import { complementoDeResultados, paraFolhasDaBiblioteca } from '../../src/planilhas/escrever';
import { planilhaDeAbas } from '../../src/planilhas/ler';
import type { ArquivoPlanilha, PlanilhaLida } from '../../src/regras/tipos';

export const PASTA_FIXTURES = fileURLToPath(new URL('../fixtures/', import.meta.url));

export function caminhoFixture(...partes: string[]): string {
  return join(PASTA_FIXTURES, ...partes);
}

export async function lerPlanilhaDoDisco(caminho: string): Promise<PlanilhaLida> {
  return planilhaDeAbas(basename(caminho), await lerXlsx(caminho));
}

export async function lerPlanilhaDeBuffer(buffer: Buffer, nomeArquivo: string): Promise<PlanilhaLida> {
  return planilhaDeAbas(nomeArquivo, await lerXlsx(buffer));
}

export async function gravarPlanilhaEmBuffer(arquivo: ArquivoPlanilha): Promise<Buffer> {
  return escreverXlsx(paraFolhasDaBiblioteca(arquivo), { features: [complementoDeResultados(arquivo)] }).toBuffer();
}
