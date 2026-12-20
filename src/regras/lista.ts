// A lista de compras: junta as regras de cada produto, ordena por categoria e soma os totais.
// RN-03 (só entra o que precisa comprar), RN-02 (totais sem arredondar), RN-11 (lista completa por categoria),
// RN-06 e RN-19 (grupos), RC-11 (possível item não lançado) e FR-008 a FR-014.
// Função pura e determinística: a mesma entrada gera a mesma saída, na mesma ordem.

import {
  alertaCandidatoGrupo,
  alertaCodigoMorto,
  alertaEstoqueAlto,
  alertaForaDoPlanograma,
  alertaPossivelNaoLancado,
  alertaQuantidadeNegativa,
  alertaSemPreco,
  ehPrioridade,
  estavaNaListaAnterior,
  precisaAlertaCodigoMorto,
  temEstoqueAlto,
} from './alertas';
import { embalagemDoProduto } from './embalagem';
import { aplicarGrupos, detalharProdutos, sugerirCandidatos } from './grupos';
import type { VisaoDosGrupos } from './grupos';
import { precoCompra as calcularPrecoCompra, totalItem } from './precos';
import { calcularQuantidade } from './quantidade';
import { ORDEM_DOS_CANAIS, TITULO_DO_CANAL, montarMotivo, normalizarTexto } from './texto';
import type {
  BlocoCanal,
  EntradaCalculo,
  ItemLista,
  ItemRevisar,
  ListaCompras,
  ProdutoPlanograma,
  RegistroProduto,
  RotuloCanal,
  SimilarItem,
  SubtotalCategoria,
  TipoAlerta,
  Totais,
  UltimaLista,
} from './tipos';
import { percentualDoAjuste, somarVendasPorId, vendaConsiderada, vendaSemanal } from './venda-semanal';

const COLETOR = new Intl.Collator('pt-BR');

/** Diferença mínima para duas quantidades contarem como diferentes (ponto flutuante). */
const TOLERANCIA = 1e-9;

/** A ordem dos alertas na aba "Revisar": primeiro os que pedem uma decisão ou travam uma compra. */
const ORDEM_DOS_ALERTAS: readonly TipoAlerta[] = [
  'possivel_nao_lancado',
  'sem_preco',
  'quantidade_negativa',
  'fora_do_planograma',
  'candidato_grupo',
  'estoque_alto',
  'codigo_morto',
];

/** Os itens que contam para a lista e para os totais: quantidade revisada maior que 0 e sem dúvida pendente (RN-03). */
export function itensNaLista(itens: readonly ItemLista[]): ItemLista[] {
  return itens.filter((item) => item.quantidadeRevisada > 0 && !item.aguardandoConfirmacao);
}

/**
 * A lista que o comprador baixou, como "lista da semana anterior" da próxima geração (RC-11):
 * só os itens com quantidade maior que 0, sem os que ainda aguardam confirmação.
 */
export function ultimaListaDe(lista: ListaCompras): UltimaLista {
  return {
    geradaEm: lista.data,
    itens: itensNaLista(lista.itens).map((item) => ({
      produtoId: item.produtoId,
      descricao: item.descricao,
      quantidade: item.quantidadeRevisada,
    })),
  };
}

/**
 * Por categoria em ordem alfabética (pt-BR), com as prioridades primeiro e depois a descrição.
 * Os similares (RN-19) ficam lado a lado, no lugar do primeiro deles.
 */
export function ordenarItens(itens: readonly ItemLista[]): ItemLista[] {
  const ordenados = [...itens].sort(
    (a, b) =>
      COLETOR.compare(a.categoria, b.categoria) ||
      Number(b.prioridade) - Number(a.prioridade) ||
      COLETOR.compare(a.descricao, b.descricao) ||
      COLETOR.compare(a.produtoId, b.produtoId),
  );
  const colocados = new Set<string>();
  const resultado: ItemLista[] = [];
  for (const item of ordenados) {
    if (colocados.has(item.produtoId)) continue;
    resultado.push(item);
    colocados.add(item.produtoId);
    if (item.similares.length === 0) continue;
    const similares = new Set(item.similares.map((similar) => similar.produtoId));
    for (const outro of ordenados) {
      if (colocados.has(outro.produtoId) || !similares.has(outro.produtoId) || outro.categoria !== item.categoria) continue;
      resultado.push(outro);
      colocados.add(outro.produtoId);
    }
  }
  return resultado;
}

/** US6: o canal de compra do item, ou "a definir" quando o produto não tem canal registrado (FR-029). */
export function canalDoItem(item: ItemLista): RotuloCanal {
  return item.canal ?? 'a_definir';
}

/**
 * US6: os itens de um canal numa categoria, na ordem em que vieram. Com os itens já ordenados por `ordenarItens`,
 * as prioridades ficam primeiro e os similares do mesmo canal ficam lado a lado.
 */
export function itensDoCanalNaCategoria(itens: readonly ItemLista[], canal: RotuloCanal, categoria: string): ItemLista[] {
  return itens.filter((item) => canalDoItem(item) === canal && item.categoria === categoria);
}

/** Soma os totais por categoria, que saem em ordem alfabética (pt-BR). */
function subtotaisPorCategoria(itens: readonly ItemLista[]): SubtotalCategoria[] {
  const porCategoria = new Map<string, number>();
  for (const item of itens) porCategoria.set(item.categoria, (porCategoria.get(item.categoria) ?? 0) + item.total);
  return [...porCategoria]
    .map(([categoria, total]) => ({ categoria, total }))
    .sort((a, b) => COLETOR.compare(a.categoria, b.categoria));
}

/**
 * US6 (FR-029): os blocos por canal, na ordem de `ORDEM_DOS_CANAIS`, só com os canais que têm itens e, dentro de cada
 * um, o subtotal por categoria. Quem não tem canal registrado fica em "Canal a definir". Sem nenhum item com canal,
 * a lista é única (FR-018) e não há blocos.
 */
function blocosPorCanal(itens: readonly ItemLista[]): BlocoCanal[] | undefined {
  if (!itens.some((item) => item.canal !== undefined)) return undefined;
  const blocos: BlocoCanal[] = [];
  for (const canal of ORDEM_DOS_CANAIS) {
    const doCanal = itens.filter((item) => canalDoItem(item) === canal);
    if (doCanal.length === 0) continue;
    blocos.push({
      canal,
      titulo: TITULO_DO_CANAL[canal],
      subtotal: doCanal.reduce((soma, item) => soma + item.total, 0),
      categorias: subtotaisPorCategoria(doCanal),
    });
  }
  return blocos;
}

/**
 * RN-02: subtotais por categoria e TOTAL PREVISTO, somando os totais dos itens sem arredondar. Com canais
 * registrados (US6), traz também os blocos por canal; o total é sempre o da semana inteira.
 */
export function recalcularTotais(itens: readonly ItemLista[]): Totais {
  const contam = itensNaLista(itens);
  const blocosCanal = blocosPorCanal(contam);
  return {
    subtotais: subtotaisPorCategoria(contam),
    ...(blocosCanal ? { blocosCanal } : {}),
    totalPrevisto: contam.reduce((soma, item) => soma + item.total, 0),
  };
}

function ordenarAlertas(alertas: readonly ItemRevisar[]): ItemRevisar[] {
  // Array.prototype.sort é estável: dentro de cada tipo, vale a ordem em que os alertas foram achados.
  return [...alertas].sort((a, b) => ORDEM_DOS_ALERTAS.indexOf(a.alerta) - ORDEM_DOS_ALERTAS.indexOf(b.alerta));
}

/** Troca os itens da lista e recalcula os totais, sem deixar para trás os blocos de canal da lista antiga. */
function comItens(lista: ListaCompras, itens: readonly ItemLista[]): ListaCompras {
  const { blocosCanal: _blocosAntigos, ...semBlocos } = lista;
  return { ...semBlocos, itens: [...itens], ...recalcularTotais(itens) };
}

export function gerarLista(entrada: EntradaCalculo): ListaCompras {
  const { periodo, parametros, ajusteSemana } = entrada;

  const vendidoPorId = somarVendasPorId(entrada.vendas);
  const descricaoDaVenda = new Map<string, string>();
  for (const venda of entrada.vendas) {
    if (venda.descricao && !descricaoDaVenda.has(venda.id)) descricaoDaVenda.set(venda.id, venda.descricao);
  }
  const registroPorId = new Map<string, RegistroProduto>(entrada.registros.map((registro) => [registro.produtoId, registro]));
  const produtoPorId = new Map<string, ProdutoPlanograma>(entrada.produtos.map((produto) => [produto.id, produto]));
  const visao = aplicarGrupos(entrada.produtos, entrada.grupos, entrada.inativos);

  const itens: ItemLista[] = [];
  const alertas: ItemRevisar[] = [];

  for (const produto of entrada.produtos) {
    const papel = visao.papel(produto.id);
    if (papel === 'inativo') continue;
    if (produto.atual < 0) alertas.push(alertaQuantidadeNegativa(produto, produto.atual));
    if (papel === 'membro') continue; // o estoque e as vendas dele entram na conta do principal

    // Num grupo de mesmo produto, o estoque e as vendas de todos os códigos somam (RN-06, D-08 item 5).
    const codigos = papel === 'principal' ? visao.membrosDoGrupo(produto.id) : [produto.id];
    const atual = codigos.reduce((soma, id) => soma + Math.max(produtoPorId.get(id)?.atual ?? 0, 0), 0);
    const vendido = codigos.reduce((soma, id) => soma + (vendidoPorId.get(id) ?? 0), 0);
    const listaAnteriorEm = estavaNaListaAnterior(codigos, entrada.ultimaLista) ? entrada.ultimaLista?.geradaEm : undefined;

    const item = calcularProduto(
      {
        produto,
        vendido,
        atual,
        codigos: codigos.length,
        similares: similaresDoItem(produto.id, vendido, visao, produtoPorId, vendidoPorId),
        ...(listaAnteriorEm ? { listaAnteriorEm } : {}),
      },
      entrada,
      registroPorId.get(produto.id),
      alertas,
    );
    if (item) itens.push(item);
  }

  // RC-08: vendeu no período e não está no relatório de estoque. Quem já está num grupo válido tem a venda contada no principal.
  for (const [id, vendido] of vendidoPorId) {
    if (produtoPorId.has(id) || visao.vendaJaContada(id) || !(vendido > 0)) continue;
    const descricao = descricaoDaVenda.get(id);
    alertas.push(alertaForaDoPlanograma({ id, vendido, ...(descricao ? { descricao } : {}) }));
  }

  // FR-019: pares que parecem o mesmo produto. O comprador decide; a lista não espera por isso.
  const candidatos = sugerirCandidatos(entrada);
  const detalhes = detalharProdutos(entrada);
  for (const candidato of candidatos) {
    alertas.push(alertaCandidatoGrupo(candidato, detalhes.get(candidato.a)!, detalhes.get(candidato.b)!));
  }

  const itensOrdenados = ordenarItens(itens);
  return {
    data: entrada.data,
    periodo,
    ...(ajusteSemana ? { ajusteSemana } : {}),
    parametros,
    itens: itensOrdenados,
    revisar: ordenarAlertas(alertas),
    candidatos,
    ...recalcularTotais(itensOrdenados),
  };
}

/** RN-19: os outros produtos do grupo de similares, com as vendas para saber qual vende mais. */
function similaresDoItem(
  produtoId: string,
  vendido: number,
  visao: VisaoDosGrupos,
  produtoPorId: ReadonlyMap<string, ProdutoPlanograma>,
  vendidoPorId: ReadonlyMap<string, number>,
): SimilarItem[] {
  return visao.similaresDe(produtoId).map((id) => {
    const vendidoDoOutro = vendidoPorId.get(id) ?? 0;
    return {
      produtoId: id,
      descricao: produtoPorId.get(id)?.descricao ?? id,
      vendido: vendidoDoOutro,
      vendeMais: vendidoDoOutro > vendido + TOLERANCIA,
      vendeIgual: Math.abs(vendidoDoOutro - vendido) <= TOLERANCIA,
    };
  });
}

/** O que se avalia de uma vez: um produto, ou um grupo de mesmo produto representado pelo principal. */
interface Avaliacao {
  /** O produto que dá nome, par, preço, categoria e embalagem: o principal, no caso de um grupo. */
  produto: ProdutoPlanograma;
  /** Quantidade vendida no período, somada no grupo. */
  vendido: number;
  /** Estoque, somado no grupo, nunca negativo. */
  atual: number;
  /** Quantos códigos entram na soma. 1 fora de grupo. */
  codigos: number;
  similares: SimilarItem[];
  /** Algum dos códigos estava na lista anterior desta data (RC-11). */
  listaAnteriorEm?: string;
}

/** Calcula uma avaliação: devolve o item da lista, se há o que comprar, e acrescenta os alertas que ela gerar. */
function calcularProduto(
  avaliacao: Avaliacao,
  entrada: EntradaCalculo,
  registro: RegistroProduto | undefined,
  alertas: ItemRevisar[],
): ItemLista | undefined {
  const { produto, vendido, atual, codigos, similares, listaAnteriorEm } = avaliacao;
  const { periodo, parametros, ajusteSemana } = entrada;
  const venda = vendaSemanal(vendido, periodo.dias);
  const considerada = vendaConsiderada(venda, produto.categoria, ajusteSemana);
  const embalagem = embalagemDoProduto(produto.descricao, produto.categoria, registro);

  if (precisaAlertaCodigoMorto(atual, vendido)) alertas.push(alertaCodigoMorto(produto, codigos));
  if (temEstoqueAlto(atual, venda, parametros)) alertas.push(alertaEstoqueAlto(produto, atual, venda, codigos));

  const resultado = calcularQuantidade({
    vendaSemanal: venda,
    vendaConsiderada: considerada,
    atual,
    par: produto.par,
    preco: produto.preco,
    embalagem,
    ...(registro?.reposicaoSemanas !== undefined ? { reposicaoSemanas: registro.reposicaoSemanas } : {}),
    parametros,
  });
  if (resultado.quantidade <= 0 || resultado.regra === null) return undefined;

  // FR-014: sem preço não há custo, então o item vai para "Revisar" em vez de entrar na lista.
  if (!(produto.preco > 0)) {
    alertas.push(alertaSemPreco(produto, resultado.quantidade));
    return undefined;
  }

  // RC-11: estava na lista anterior e continua zerado. O item só entra com a confirmação do comprador.
  const aguardandoConfirmacao = listaAnteriorEm !== undefined && atual <= 0;
  if (aguardandoConfirmacao) alertas.push(alertaPossivelNaoLancado(produto, listaAnteriorEm));

  const precoDeCompra = calcularPrecoCompra(produto.preco, parametros);
  return {
    produtoId: produto.id,
    descricao: produto.descricao,
    categoria: produto.categoria,
    ...(registro?.canal ? { canal: registro.canal } : {}),
    vendaSemanal: venda,
    vendaConsiderada: considerada,
    vendido,
    atual,
    par: produto.par,
    embalagem,
    regraAplicada: resultado.regra,
    quantidadeSugerida: resultado.quantidade,
    quantidadeRevisada: resultado.quantidade,
    precoVenda: produto.preco,
    precoCompra: precoDeCompra,
    total: totalItem(resultado.quantidade, precoDeCompra),
    motivo: montarMotivo({
      vendaConsiderada: considerada,
      atual,
      quantidade: resultado.quantidade,
      embalagem,
      ajustePercentual: percentualDoAjuste(produto.categoria, ajusteSemana),
      regra: resultado.regra,
      limitadoPeloPar: resultado.limitadoPeloPar,
      coberturaAcimaDeN: resultado.coberturaAcimaDeN,
      ...(resultado.causaCobertura ? { causaCobertura: resultado.causaCobertura } : {}),
      estoqueAltoSemanas: parametros.estoqueAltoSemanas,
      ...(codigos > 1 ? { codigosNoGrupo: codigos } : {}),
    }),
    // A prioridade da RC-06 só vale depois que o comprador confirma o item (RC-11).
    prioridade: ehPrioridade(atual, vendido) && !aguardandoConfirmacao,
    coberturaAcimaDeN: resultado.coberturaAcimaDeN,
    ...(resultado.causaCobertura ? { causaCobertura: resultado.causaCobertura } : {}),
    similares,
    aguardandoConfirmacao,
    ...(aguardandoConfirmacao ? { listaAnteriorEm } : {}),
    origem: 'sugerido',
  };
}

// ---------- US2: revisar e ajustar a lista ----------

/** Os botões − e + andam de uma embalagem (de 1 em 1 sem embalagem), sem passar de 0. */
export function ajustarQuantidade(quantidade: number, embalagem: number, sentido: 1 | -1): number {
  const passo = embalagem >= 1 ? embalagem : 1;
  return Math.max(quantidade + sentido * passo, 0);
}

/**
 * Muda a quantidade revisada de um item e recalcula o total do item, os subtotais e o TOTAL PREVISTO.
 * A sugestão original fica guardada. Zero tira o item da lista (RN-03), mas ele continua em `itens` para a aba Detalhe.
 */
export function revisarQuantidade(lista: ListaCompras, produtoId: string, quantidade: number): ListaCompras {
  const alvo = lista.itens.find((item) => item.produtoId === produtoId);
  if (!alvo) return lista;
  const nova = Number.isFinite(quantidade) ? Math.max(quantidade, 0) : alvo.quantidadeRevisada;
  return comItens(
    lista,
    lista.itens.map((item) =>
      item.produtoId === produtoId ? { ...item, quantidadeRevisada: nova, total: totalItem(nova, item.precoCompra) } : item,
    ),
  );
}

/**
 * RC-11: o comprador decide sobre um item que estava na lista anterior e continua zerado.
 * - "Incluir mesmo assim": o item entra na lista, e a prioridade da RC-06 passa a valer;
 * - "Não incluir": o item fica de fora, zerado no Detalhe.
 * Nos dois casos o alerta sai de "Revisar", porque a dúvida foi resolvida. Vale só para esta lista.
 */
export function confirmarNaoLancado(lista: ListaCompras, produtoId: string, incluir: boolean): ListaCompras {
  const alvo = lista.itens.find((item) => item.produtoId === produtoId && item.aguardandoConfirmacao);
  if (!alvo) return lista;
  const itens = lista.itens.map((item): ItemLista => {
    if (item.produtoId !== produtoId) return item;
    return incluir
      ? { ...item, aguardandoConfirmacao: false, prioridade: ehPrioridade(item.atual, item.vendido) }
      : { ...item, aguardandoConfirmacao: false, quantidadeRevisada: 0, total: 0, prioridade: false };
  });
  const revisar = lista.revisar.filter((alerta) => !(alerta.alerta === 'possivel_nao_lancado' && alerta.produtoId === produtoId));
  return { ...comItens(lista, ordenarItens(itens)), revisar };
}

export type ResultadoInclusao = { lista: ListaCompras } | { erro: string };

export const ERRO_SEM_PRECO_AO_INCLUIR =
  'Este produto está sem preço no relatório de estoque. Corrija o preço antes de incluir.';

/**
 * Inclui na lista um produto do planograma que o comprador escolheu. Um produto que já está na lista só tem a
 * quantidade ajustada, sem duplicar. Produto sem preço é recusado (FR-014).
 */
export function incluirProduto(
  lista: ListaCompras,
  produtoId: string,
  quantidade: number,
  entrada: EntradaCalculo,
): ResultadoInclusao {
  const produto = entrada.produtos.find((candidato) => candidato.id === produtoId);
  if (!produto) return { erro: 'Produto não encontrado no relatório de estoque.' };
  if (!(produto.preco > 0)) return { erro: ERRO_SEM_PRECO_AO_INCLUIR };
  if (!(Number.isFinite(quantidade) && quantidade > 0)) return { erro: 'Informe uma quantidade maior que zero.' };
  const existente = lista.itens.find((item) => item.produtoId === produtoId);
  if (existente) {
    const ajustada = revisarQuantidade(lista, produtoId, quantidade);
    // Incluir de propósito um item que aguardava confirmação (RC-11) é a confirmação.
    return { lista: existente.aguardandoConfirmacao ? confirmarNaoLancado(ajustada, produtoId, true) : ajustada };
  }

  const { parametros, periodo, ajusteSemana } = entrada;
  const vendido = entrada.vendas.filter((venda) => venda.id === produtoId).reduce((soma, venda) => soma + venda.vendido, 0);
  const venda = vendaSemanal(vendido, periodo.dias);
  const considerada = vendaConsiderada(venda, produto.categoria, ajusteSemana);
  const atual = Math.max(produto.atual, 0);
  const registro = entrada.registros.find((candidato) => candidato.produtoId === produtoId);
  const embalagem = embalagemDoProduto(produto.descricao, produto.categoria, registro);
  const precoDeCompra = calcularPrecoCompra(produto.preco, parametros);

  const novo: ItemLista = {
    produtoId: produto.id,
    descricao: produto.descricao,
    categoria: produto.categoria,
    ...(registro?.canal ? { canal: registro.canal } : {}),
    vendaSemanal: venda,
    vendaConsiderada: considerada,
    vendido,
    atual,
    par: produto.par,
    embalagem,
    regraAplicada: 'incluido',
    quantidadeSugerida: 0,
    quantidadeRevisada: quantidade,
    precoVenda: produto.preco,
    precoCompra: precoDeCompra,
    total: totalItem(quantidade, precoDeCompra),
    motivo: montarMotivo({
      vendaConsiderada: considerada,
      atual,
      quantidade,
      embalagem,
      ajustePercentual: 0,
      regra: 'incluido',
      limitadoPeloPar: false,
      coberturaAcimaDeN: false,
      estoqueAltoSemanas: parametros.estoqueAltoSemanas,
    }),
    prioridade: ehPrioridade(atual, vendido),
    coberturaAcimaDeN: false,
    similares: [],
    aguardandoConfirmacao: false,
    origem: 'incluido',
  };
  return { lista: comItens(lista, ordenarItens([...lista.itens, novo])) };
}

/**
 * Reaplica sobre uma lista recém-calculada o que o comprador já tinha feito: as decisões sobre itens que
 * aguardavam confirmação (RC-11), os produtos que incluiu e as quantidades que revisou. Serve para essas decisões
 * sobreviverem a um recálculo. Inclusão com quantidade 0, produto sem preço e ID desconhecido são ignorados.
 */
export function aplicarRevisoes(
  base: ListaCompras,
  entrada: EntradaCalculo,
  revisoes: Readonly<Record<string, number>>,
  incluidos: Readonly<Record<string, number>>,
  confirmacoes: Readonly<Record<string, boolean>> = {},
): ListaCompras {
  let lista = base;
  for (const [produtoId, incluir] of Object.entries(confirmacoes)) lista = confirmarNaoLancado(lista, produtoId, incluir);
  for (const [produtoId, quantidade] of Object.entries(incluidos)) {
    if (!(quantidade > 0)) continue;
    const resultado = incluirProduto(lista, produtoId, quantidade, entrada);
    if ('lista' in resultado) lista = resultado.lista;
  }
  for (const [produtoId, quantidade] of Object.entries(revisoes)) lista = revisarQuantidade(lista, produtoId, quantidade);
  return lista;
}

// A lista do cálculo só depende da entrada, e a entrada não muda enquanto o comprador mexe nas quantidades.
// Lembrar o resultado por entrada evita refazer o cálculo inteiro (regras, similares, alertas) a cada quantidade
// mexida: com 1.000 produtos, esse era o grosso do tempo de cada edição (SC-010). Uma entrada nova (outra geração,
// outros parâmetros ou registros) é outro objeto e é calculada de novo. As revisões nunca alteram a lista lembrada,
// porque todas as funções que a recebem devolvem uma lista nova.
const listaPorEntrada = new WeakMap<EntradaCalculo, ListaCompras>();

/** O mesmo resultado de `gerarLista`, lembrado enquanto a mesma entrada for usada. A entrada deve ser tratada como imutável. */
export function gerarListaLembrada(entrada: EntradaCalculo): ListaCompras {
  let lista = listaPorEntrada.get(entrada);
  if (!lista) {
    lista = gerarLista(entrada);
    listaPorEntrada.set(entrada, lista);
  }
  return lista;
}

/** A lista do cálculo com as decisões do comprador por cima. */
export function listaRevisada(
  entrada: EntradaCalculo,
  revisoes: Readonly<Record<string, number>>,
  incluidos: Readonly<Record<string, number>>,
  confirmacoes: Readonly<Record<string, boolean>> = {},
): ListaCompras {
  return aplicarRevisoes(gerarListaLembrada(entrada), entrada, revisoes, incluidos, confirmacoes);
}

/** Busca no planograma pela descrição ou pelo ID, sem diferença de acentos e maiúsculas. Todas as palavras precisam aparecer. */
export function buscarProdutos(produtos: readonly ProdutoPlanograma[], termo: string, limite = 20): ProdutoPlanograma[] {
  const palavras = normalizarTexto(termo).split(' ').filter(Boolean);
  if (palavras.length === 0) return [];
  return produtos
    .filter((produto) => {
      const texto = normalizarTexto(`${produto.descricao} ${produto.id}`);
      return palavras.every((palavra) => texto.includes(palavra));
    })
    .sort((a, b) => COLETOR.compare(a.descricao, b.descricao) || COLETOR.compare(a.id, b.id))
    .slice(0, limite);
}
