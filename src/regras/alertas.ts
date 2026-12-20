// Alertas da aba "Revisar": o que o comprador precisa conferir e que não vira sugestão de compra.
// RC-05 (código sem venda e zerado), RC-06 (ruptura é prioridade), RC-07 (estoque alto), RC-08 (vendido fora
// do planograma), RC-11 (possível item não lançado), FR-014 (sem preço), candidatos a grupo (FR-019) e estoque
// negativo (D-08, item 7). Funções puras.

import { formatarDiaMes, formatarNumero, primeiraMaiuscula } from './texto';
import type { CandidatoGrupo, ItemRevisar, Parametros, ProdutoPlanograma, TipoAlerta, UltimaLista } from './tipos';

/** Os textos da coluna "Alerta" da aba Revisar do arquivo (contracts/saida-lista-xlsx.md). */
export const TEXTO_ALERTA: Readonly<Record<TipoAlerta, string>> = Object.freeze({
  codigo_morto: 'Código sem venda e zerado',
  fora_do_planograma: 'Vendido fora do planograma',
  estoque_alto: 'Estoque alto',
  sem_preco: 'Sem preço',
  possivel_nao_lancado: 'Possível item não lançado',
  candidato_grupo: 'Possível duplicado ou similar',
  quantidade_negativa: 'Estoque negativo',
});

type Identificacao = Pick<ProdutoPlanograma, 'id' | 'descricao'>;

/** Diferença mínima para dois números contarem como diferentes (ponto flutuante). */
const TOLERANCIA = 1e-9;

/** RC-05: sem nenhuma venda no período e sem estoque. */
export function precisaAlertaCodigoMorto(atual: number, vendido: number): boolean {
  return atual <= 0 && vendido <= 0;
}

/** RC-06: vende e está zerado. É prioridade na lista. */
export function ehPrioridade(atual: number, vendido: number): boolean {
  return atual <= 0 && vendido > 0;
}

/** RC-07: o estoque cobre mais de N semanas de venda. Sem venda e com estoque também conta (D-08, item 6). */
export function temEstoqueAlto(atual: number, vendaSemanal: number, parametros: Parametros): boolean {
  return atual > parametros.estoqueAltoSemanas * vendaSemanal + TOLERANCIA;
}

/** `codigosNoGrupo` maior que 1: os números são da soma de um grupo de mesmo produto (RN-06). */
export function alertaCodigoMorto(produto: Identificacao, codigosNoGrupo = 1): ItemRevisar {
  const motivo =
    codigosNoGrupo > 1
      ? `Nenhum dos ${codigosNoGrupo} códigos do grupo vendeu nada no período, e todos estão zerados. Podem ser códigos antigos que não se usam mais.`
      : 'Não vendeu nada no período e está zerado. Pode ser um código antigo que não se usa mais.';
  return { produtoId: produto.id, descricao: produto.descricao, alerta: 'codigo_morto', motivo };
}

/** `codigosNoGrupo` maior que 1: o estoque e a venda são a soma de um grupo de mesmo produto (RN-06). */
export function alertaEstoqueAlto(
  produto: Identificacao,
  atual: number,
  vendaSemanal: number,
  codigosNoGrupo = 1,
): ItemRevisar {
  const base =
    vendaSemanal > 0
      ? `Tem ${formatarNumero(atual)} e vende ~${formatarNumero(vendaSemanal)}/sem: dá para ${formatarNumero(atual / vendaSemanal)} semanas de venda.`
      : `Tem ${formatarNumero(atual)} e não vendeu nada no período.`;
  const motivo = codigosNoGrupo > 1 ? `${base} Soma dos ${codigosNoGrupo} códigos do grupo.` : base;
  return { produtoId: produto.id, descricao: produto.descricao, alerta: 'estoque_alto', motivo };
}

/** RC-11: algum dos códigos estava na lista da semana anterior. */
export function estavaNaListaAnterior(produtoIds: readonly string[], ultimaLista: UltimaLista | undefined): boolean {
  if (!ultimaLista) return false;
  const ids = new Set(produtoIds);
  return ultimaLista.itens.some((item) => ids.has(item.produtoId));
}

/** RC-11: estava na lista anterior e continua zerado. A compra pode ter chegado sem ser lançada no sistema. */
export function alertaPossivelNaoLancado(produto: Identificacao, listaAnteriorEm: string): ItemRevisar {
  return {
    produtoId: produto.id,
    descricao: produto.descricao,
    alerta: 'possivel_nao_lancado',
    motivo: `Estava na lista de ${formatarDiaMes(listaAnteriorEm)} e continua zerado. Confira se a compra foi lançada no sistema.`,
  };
}

/** Um dos dois produtos de um candidato a grupo, com o que o comprador precisa ver para decidir. */
export interface DetalheDoCandidato {
  id: string;
  descricao: string;
  /** Quantidade vendida no período. */
  vendido: number;
  atual: number;
}

/** FR-019: dois cadastros que parecem o mesmo produto. Uma linha por par, com o motivo da suspeita. */
export function alertaCandidatoGrupo(candidato: CandidatoGrupo, a: DetalheDoCandidato, b: DetalheDoCandidato): ItemRevisar {
  const texto = primeiraMaiuscula(candidato.texto);
  const resumo = (produto: DetalheDoCandidato) =>
    `${produto.id}: vendeu ${formatarNumero(produto.vendido)}, tem ${formatarNumero(Math.max(produto.atual, 0))}`;
  return {
    descricao: `${a.descricao} × ${b.descricao}`,
    alerta: 'candidato_grupo',
    motivo: `${texto}. ${resumo(a)}. ${resumo(b)}.`,
    par: [a.id, b.id],
  };
}

/** RC-08: vendeu no período, mas o produto não está no relatório de estoque. */
export function alertaForaDoPlanograma(venda: { id: string; vendido: number; descricao?: string }): ItemRevisar {
  const descricao = venda.descricao && venda.descricao.trim() !== '' ? venda.descricao : `Produto ${venda.id}`;
  return {
    produtoId: venda.id,
    descricao,
    alerta: 'fora_do_planograma',
    motivo: `Vendeu ${formatarNumero(venda.vendido)} no período, mas não está no relatório de estoque.`,
  };
}

/** FR-014: precisa comprar, mas o preço está zerado ou vazio, então não dá para calcular o custo. */
export function alertaSemPreco(produto: Identificacao, quantidadeNecessaria: number): ItemRevisar {
  return {
    produtoId: produto.id,
    descricao: produto.descricao,
    alerta: 'sem_preco',
    motivo: `Precisa de ${formatarNumero(quantidadeNecessaria)}, mas o preço está zerado ou vazio no relatório de estoque. Corrija o preço para calcular o custo.`,
  };
}

/** D-08, item 7: a quantidade atual veio negativa. O cálculo usa 0. */
export function alertaQuantidadeNegativa(produto: Identificacao, atualOriginal: number): ItemRevisar {
  return {
    produtoId: produto.id,
    descricao: produto.descricao,
    alerta: 'quantidade_negativa',
    motivo: `A quantidade atual está em ${formatarNumero(atualOriginal)}. Foi calculada como 0. Confira a contagem.`,
  };
}
