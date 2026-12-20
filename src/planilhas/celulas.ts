// O valor das células lidas das planilhas: números que podem vir como texto e textos com espaços sobrando.
// Funções puras, usadas pelos conversores dos relatórios e pela leitura da lista anterior.

import { limparEspacos } from '../regras/texto';
import type { CelulaLida } from '../regras/tipos';

/**
 * Lê um número que pode vir como número ou como texto (research D-08, item 9).
 * - com vírgula e ponto, o ponto é o separador de milhar e a vírgula é o decimal ("1.234,56");
 * - só com vírgula, a vírgula é o decimal ("3,99");
 * - só com ponto, o ponto é o decimal ("3.99").
 * Devolve `null` para célula vazia e `NaN` para o que não é número. "R$" e espaços são ignorados.
 */
export function lerNumero(valor: CelulaLida | undefined): number | null {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : Number.NaN;
  if (typeof valor !== 'string') return Number.NaN;

  const texto = valor.replace(/R\$/gi, '').replace(/[\s ]/g, '');
  if (texto === '') return null;

  let normalizado: string;
  if (texto.includes(',') && texto.includes('.')) {
    // O ponto só vale como separador de milhar quando a vírgula vem depois dele e os grupos têm 3 dígitos.
    if (!/^[+-]?\d{1,3}(\.\d{3})*,\d+$/.test(texto)) return Number.NaN;
    normalizado = texto.replace(/\./g, '').replace(',', '.');
  } else {
    normalizado = texto.replace(',', '.');
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalizado)) return Number.NaN;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : Number.NaN;
}

/** O texto de uma célula, sem espaços nas pontas e com os repetidos juntos. Vazio quando não há texto. */
export function textoDaCelula(valor: CelulaLida | undefined): string {
  if (typeof valor === 'string') return limparEspacos(valor);
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor);
  return '';
}
