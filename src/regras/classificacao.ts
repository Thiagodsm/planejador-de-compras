// RN-12: classificação do item pelo giro e pelo preço. Usa a venda do histórico, sem o ajuste da semana (FR-009).

import type { Parametros } from './tipos';

/** Giro baixo: menos vendas por semana que o limite (padrão: 1 por semana). */
export function ehGiroBaixo(vendaSemanalDoHistorico: number, parametros: Parametros): boolean {
  return vendaSemanalDoHistorico < parametros.limiteGiroBaixo;
}

/** Item caro: preço de venda a partir do limite (padrão: R$ 20). */
export function ehCaro(precoDeVenda: number, parametros: Parametros): boolean {
  return precoDeVenda >= parametros.limiteCaro;
}
