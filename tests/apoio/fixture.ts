// A entrada de cálculo montada a partir das planilhas de exemplo (100% fictícias), pelo mesmo caminho do app:
// leitura das duas planilhas, validação e conversão. Usada pelos testes de regras e pelos ponta a ponta.

import { expect } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { validarEntrada } from '../../src/planilhas/validar';
import type { AjusteSemana, EntradaCalculo, ListaCompras, PlanilhaLida } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { caminhoFixture, gravarPlanilhaEmBuffer, lerPlanilhaDeBuffer, lerPlanilhaDoDisco } from './xlsx-node';

/** Período das planilhas de exemplo: 10/10/2026 a 18/12/2026, 70 dias. */
export const INICIO_EXEMPLO = '2026-10-10';
export const FIM_EXEMPLO = '2026-12-18';

/** Lê as planilhas de exemplo e devolve a entrada do cálculo, com a configuração padrão (sem grupos nem registros). */
export async function lerEntradaDeExemplo(
  ajuste?: AjusteSemana,
  extras: Partial<EntradaCalculo> = {},
  /** Muda o relatório de estoque antes da validação (por exemplo, para trocar uma coluna que a regra deve ignorar). */
  alterarEstoque?: (planilha: PlanilhaLida) => PlanilhaLida,
): Promise<EntradaCalculo> {
  const estoqueLido = await lerPlanilhaDoDisco(caminhoFixture('estoque-exemplo.xlsx'));
  const estoque = alterarEstoque ? alterarEstoque(estoqueLido) : estoqueLido;
  const vendas = await lerPlanilhaDoDisco(caminhoFixture('vendas-exemplo.xlsx'));
  const resultado = validarEntrada({
    arquivos: [
      { nomeArquivo: vendas.nomeArquivo, planilha: vendas },
      { nomeArquivo: estoque.nomeArquivo, planilha: estoque },
    ],
    inicio: INICIO_EXEMPLO,
    fim: FIM_EXEMPLO,
    ajuste: ajuste
      ? Object.entries(ajuste.percentuais).map(([categoria, percentual]) => ({ categoria, percentual: String(percentual) }))
      : [],
  });
  expect(resultado.erros).toEqual([]);
  const dados = resultado.dados!;
  return {
    produtos: dados.produtos,
    vendas: dados.vendas,
    periodo: dados.periodo,
    ...(dados.ajusteSemana ? { ajusteSemana: dados.ajusteSemana } : {}),
    parametros: { ...PARAMETROS_PADRAO },
    registros: [],
    grupos: [],
    inativos: [],
    candidatosVistos: [],
    data: '2026-12-20',
    ...extras,
  };
}

/** Grava a lista num .xlsx em memória e a lê de volta, como o comprador abriria no Excel. */
export async function gravarERelerArquivo(lista: ListaCompras): Promise<PlanilhaLida> {
  const arquivo = montarArquivoLista(lista);
  const buffer = await gravarPlanilhaEmBuffer(arquivo);
  return lerPlanilhaDeBuffer(buffer, arquivo.nomeArquivo);
}
