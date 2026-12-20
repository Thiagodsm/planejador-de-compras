// RN-08 (embalagens padrão das bebidas) e RN-13 (arredondamento para a embalagem).
// A detecção segue research D-07: a primeira regra que bater vale.

import { extrairTamanho, normalizarTexto } from './texto';
import type { RegistroProduto } from './tipos';

const EPSILON = 1e-9;

/**
 * Embalagem padrão pela descrição e pela categoria:
 * 1. (a embalagem registrada pelo comprador vale antes, ver `embalagemDoProduto`)
 * 2. categoria sem "BEBIDA" → unidade;
 * 3. cerveja → 12;
 * 4. refrigerante de 2 L ou 1,5 L → 6;
 * 5. lata → 12: a palavra LATA, ou refrigerante de 269 ml ou 350 ml sem GARRAFA nem PET;
 * 6. o resto → unidade.
 */
export function embalagemPadrao(descricao: string, categoria: string): 1 | 6 | 12 {
  if (!normalizarTexto(categoria).includes('BEBIDA')) return 1;
  const normalizada = normalizarTexto(descricao);
  const palavras = new Set(normalizada.split(/[^A-Z0-9]+/).filter(Boolean));
  if (palavras.has('CERVEJA')) return 12;

  const ehRefrigerante = palavras.has('REFRIG') || palavras.has('REFRI') || palavras.has('REFRIGERANTE');
  const tamanho = extrairTamanho(normalizada);
  const ml = tamanho?.unidade === 'ML' ? tamanho.valor : null;

  if (ehRefrigerante && (ml === 2000 || ml === 1500)) return 6;
  if (palavras.has('LATA')) return 12;
  if (ehRefrigerante && (ml === 269 || ml === 350) && !palavras.has('GARRAFA') && !palavras.has('PET')) return 12;
  return 1;
}

/** Embalagem do produto: o registro do comprador (US4) vale no lugar do padrão. */
export function embalagemDoProduto(descricao: string, categoria: string, registro?: RegistroProduto): number {
  if (registro?.embalagem !== undefined && registro.embalagem >= 1) return registro.embalagem;
  return embalagemPadrao(descricao, categoria);
}

/** RN-13: o múltiplo mais próximo da necessidade, com empate para cima e mínimo de 1 embalagem. */
export function arredondarParaEmbalagem(necessidade: number, embalagem: number): number {
  const tamanho = embalagem >= 1 ? embalagem : 1;
  const embalagens = Math.max(Math.floor(necessidade / tamanho + 0.5 + EPSILON), 1);
  return embalagens * tamanho;
}
