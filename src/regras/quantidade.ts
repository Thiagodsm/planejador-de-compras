// Quanto comprar de um produto: RN-15, RC-04, RN-13, RN-05 (vende 1 ou mais por semana),
// RN-09, RN-10, RN-12 e RN-16 (giro baixo) e RN-18 (reposição por produto).
// Função pura. A ordem do cálculo é a da D-08 (research.md), item 3.

import { ehCaro, ehGiroBaixo } from './classificacao';
import { arredondarParaEmbalagem } from './embalagem';
import { PONTO_PEDIDO_ITEM_BARATO, PONTO_PEDIDO_ITEM_CARO } from './tipos';
import type { CausaCobertura, Parametros } from './tipos';

/** Tolerância para comparar números que vieram de contas com ponto flutuante. */
const TOLERANCIA = 1e-9;

export interface EntradaQuantidade {
  /** Venda semanal do histórico, sem o ajuste da semana. Classifica o giro e mede a cobertura (FR-009). */
  vendaSemanal: number;
  /** Venda semanal com o ajuste da semana (RN-17). Dá o gatilho e a necessidade. */
  vendaConsiderada: number;
  /** Quantidade atual, com o depósito. Negativo conta como 0. */
  atual: number;
  /** Nível de par: o teto da compra (RC-04). */
  par: number;
  /** Preço de venda. Separa o item caro do barato no giro baixo (RN-12). */
  preco: number;
  /** Quantidade por embalagem (RN-13). 1 quando se compra por unidade. */
  embalagem: number;
  /** RN-18: semanas de reposição do produto. Vale no lugar de 3 semanas (ou das 4 do giro baixo). */
  reposicaoSemanas?: number;
  parametros: Parametros;
}

export type RegraQuantidade = 'RN-15' | 'RN-12' | 'RN-16';

export interface ResultadoQuantidade {
  /** 0 quando não há o que comprar. */
  quantidade: number;
  /** Nula quando não há sugestão. */
  regra: RegraQuantidade | null;
  /** O teto par − atual reduziu a necessidade. */
  limitadoPeloPar: boolean;
  /** (atual + quantidade) ÷ venda semanal do histórico passa de N semanas (SC-009). */
  coberturaAcimaDeN: boolean;
  causaCobertura?: CausaCobertura;
  giroBaixo: boolean;
  caro: boolean;
}

/** Arredonda ao inteiro mais próximo, com meio para cima. */
function arredondarMeioParaCima(valor: number): number {
  return Math.floor(valor + 0.5 + TOLERANCIA);
}

function semSugestao(giroBaixo: boolean, caro: boolean): ResultadoQuantidade {
  return { quantidade: 0, regra: null, limitadoPeloPar: false, coberturaAcimaDeN: false, giroBaixo, caro };
}

export function calcularQuantidade(entrada: EntradaQuantidade): ResultadoQuantidade {
  const { vendaSemanal, vendaConsiderada, par, embalagem, parametros, reposicaoSemanas } = entrada;
  const atual = Math.max(entrada.atual, 0);
  const giroBaixo = ehGiroBaixo(vendaSemanal, parametros);
  const caro = ehCaro(entrada.preco, parametros);

  // Sem venda no período, nenhuma regra de compra dispara (D-08, item 6).
  if (!(vendaSemanal > 0) || !(vendaConsiderada > 0)) return semSugestao(giroBaixo, caro);

  let regra: RegraQuantidade;
  let necessidade: number;

  if (!giroBaixo) {
    // RN-15: quem vende 1 ou mais por semana. O gatilho é estrito: no gatilho ou acima, não compra.
    const gatilhoSemanas =
      reposicaoSemanas !== undefined ? Math.min(parametros.gatilhoSemanas, reposicaoSemanas) : parametros.gatilhoSemanas;
    if (!(atual < gatilhoSemanas * vendaConsiderada - TOLERANCIA)) return semSugestao(giroBaixo, caro);
    const cobertura = reposicaoSemanas ?? parametros.coberturaSemanas;
    necessidade = Math.max(cobertura * vendaConsiderada - atual, 1);
    regra = 'RN-15';
  } else {
    // RN-12 e RN-16: giro baixo. O ponto de pedido é fixo: 1 unidade para o item caro e 2 para o barato.
    const pontoPedido = caro ? PONTO_PEDIDO_ITEM_CARO : PONTO_PEDIDO_ITEM_BARATO;
    if (!(atual <= pontoPedido)) return semSugestao(giroBaixo, caro);
    const semanas = reposicaoSemanas ?? parametros.semanasGiroBaixo;
    necessidade = Math.max(arredondarMeioParaCima(semanas * vendaConsiderada), 1);
    regra = caro ? 'RN-12' : 'RN-16';
  }

  // RC-04: o par é o teto. Sem espaço até o par, não há sugestão (RN-04), mesmo com o gatilho disparado.
  const teto = par - atual;
  if (!(teto > 0)) return semSugestao(giroBaixo, caro);
  const limitadoPeloPar = teto < necessidade;

  // RN-13: o múltiplo mais próximo da embalagem. A menor compra é 1 embalagem, mesmo que passe do teto.
  const quantidade = arredondarParaEmbalagem(Math.min(necessidade, teto), embalagem);

  // SC-009: a quantidade leva o estoque a mais de N semanas de venda do histórico?
  const coberturaAcimaDeN = atual + quantidade > parametros.estoqueAltoSemanas * vendaSemanal + TOLERANCIA;
  let causaCobertura: CausaCobertura | undefined;
  if (coberturaAcimaDeN) {
    if (embalagem > 1 && quantidade === embalagem) causaCobertura = 'embalagem';
    else if (embalagem === 1 && quantidade === 1) causaCobertura = 'minimo_unidade';
    else causaCobertura = 'regra';
  }

  return {
    quantidade,
    regra,
    limitadoPeloPar,
    coberturaAcimaDeN,
    ...(causaCobertura ? { causaCobertura } : {}),
    giroBaixo,
    caro,
  };
}
