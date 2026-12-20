// RN-01 (preço de compra estimado) e RN-02 (totais). O cálculo nunca arredonda: só a exibição usa 2 casas.

import type { Parametros } from './tipos';

/** RN-01: preço de compra = preço de venda × (1 − percentual). */
export function precoCompra(precoDeVenda: number, parametros: Parametros): number {
  return precoDeVenda * (1 - parametros.percentualCompra);
}

/** RN-02: total do item = quantidade × preço de compra, sem arredondar. */
export function totalItem(quantidade: number, precoDeCompra: number): number {
  return quantidade * precoDeCompra;
}

/** Arredonda para `casas` casas com o meio para cima, sem o erro do ponto flutuante (1,005 → 1,01). */
export function arredondarCasas(valor: number, casas: number): number {
  const fator = 10 ** casas;
  const sinal = valor < 0 ? -1 : 1;
  return (sinal * Math.floor(Math.abs(valor) * fator + 0.5 + 1e-7)) / fator;
}

/** Arredonda para 2 casas com meio centavo para cima, sem o erro do ponto flutuante (1,005 → 1,01). */
export function arredondarCentavos(valor: number): number {
  return arredondarCasas(valor, 2);
}

/** "R$ 1.209,24": vírgula nos centavos e ponto no milhar. */
export function formatarReais(valor: number): string {
  const centavos = Math.round(arredondarCentavos(valor) * 100);
  const negativo = centavos < 0;
  const absoluto = Math.abs(centavos);
  const inteiro = Math.floor(absoluto / 100);
  const fracao = String(absoluto % 100).padStart(2, '0');
  const milhar = String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negativo ? '-' : ''}R$ ${milhar},${fracao}`;
}
