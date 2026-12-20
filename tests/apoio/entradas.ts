// Montagem de entradas pequenas para os testes do motor de regras.
// O período padrão tem 70 dias (10/10/2026 a 18/12/2026), então a venda semanal é o vendido ÷ 10.

import { diasDoPeriodo } from '../../src/regras/venda-semanal';
import type { EntradaCalculo, ProdutoPlanograma, VendaPeriodo } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';

export const INICIO_PADRAO = '2026-10-10';
export const FIM_PADRAO = '2026-12-18';
export const DATA_GERACAO = '2026-12-20';

export function produto(
  id: string,
  descricao: string,
  categoria: string,
  preco: number,
  par: number,
  atual: number,
  linha = 2,
): ProdutoPlanograma {
  return { id, descricao, categoria, preco, par, atual, linha };
}

/** `vendas` mapeia ID → quantidade vendida no período. */
export function entrada(
  produtos: ProdutoPlanograma[],
  vendas: Record<string, number> = {},
  extras: Partial<EntradaCalculo> = {},
): EntradaCalculo {
  const listaVendas: VendaPeriodo[] = Object.entries(vendas).map(([id, vendido]) => ({ id, vendido }));
  return {
    produtos,
    vendas: listaVendas,
    periodo: { inicio: INICIO_PADRAO, fim: FIM_PADRAO, dias: diasDoPeriodo(INICIO_PADRAO, FIM_PADRAO) },
    parametros: { ...PARAMETROS_PADRAO },
    registros: [],
    grupos: [],
    inativos: [],
    candidatosVistos: [],
    data: DATA_GERACAO,
    ...extras,
  };
}
