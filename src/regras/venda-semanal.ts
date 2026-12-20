// RC-01 (venda semanal) e RN-17 (ajuste da semana). Funções puras.

import { chaveCategoria } from './texto';
import type { AjusteSemana, VendaPeriodo } from './tipos';

const MS_POR_DIA = 86_400_000;

function paraUtc(data: string): number {
  const [ano, mes, dia] = data.split('-').map(Number) as [number, number, number];
  return Date.UTC(ano, mes - 1, dia);
}

/** Dias do período, contando o início e o fim: fim − início + 1 (research D-08). */
export function diasDoPeriodo(inicio: string, fim: string): number {
  return Math.round((paraUtc(fim) - paraUtc(inicio)) / MS_POR_DIA) + 1;
}

/** A quantidade vendida de cada produto no período. IDs repetidos no relatório de vendas têm as quantidades somadas. */
export function somarVendasPorId(vendas: readonly VendaPeriodo[]): Map<string, number> {
  const vendidoPorId = new Map<string, number>();
  for (const venda of vendas) vendidoPorId.set(venda.id, (vendidoPorId.get(venda.id) ?? 0) + venda.vendido);
  return vendidoPorId;
}

/** RC-01: venda semanal = quantidade vendida ÷ (dias ÷ 7), sem arredondar. */
export function vendaSemanal(vendido: number, dias: number): number {
  return dias > 0 ? (vendido * 7) / dias : 0;
}

/** Pontos percentuais do ajuste da semana para a categoria (0 quando não há). */
export function percentualDoAjuste(categoria: string, ajuste?: AjusteSemana): number {
  if (!ajuste) return 0;
  const chave = chaveCategoria(categoria);
  for (const [nome, percentual] of Object.entries(ajuste.percentuais)) {
    if (chaveCategoria(nome) === chave) return percentual;
  }
  return 0;
}

/** RN-17: nas categorias do ajuste, a venda semanal é multiplicada por (1 + percentual). */
export function vendaConsiderada(venda: number, categoria: string, ajuste?: AjusteSemana): number {
  const percentual = percentualDoAjuste(categoria, ajuste);
  return percentual === 0 ? venda : (venda * (100 + percentual)) / 100;
}
