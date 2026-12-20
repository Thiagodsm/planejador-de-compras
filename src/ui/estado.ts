// Estado único do app, em memória (research D-01). Não toca no DOM.
// Cada aba lê o estado e se redesenha quando ele muda.

import {
  MENSAGEM_INDISPONIVEL,
  carregarConfiguracao,
  configuracaoPadrao,
  salvarConfiguracao,
} from '../config/armazenamento';
import type { ResultadoCarga, ResultadoOperacao } from '../config/armazenamento';
import { incluirProduto, listaRevisada } from '../regras/lista';
import type {
  ArquivoEnviado,
  ConfiguracaoComprador,
  EntradaCalculo,
  ListaCompras,
  UltimaLista,
} from '../regras/tipos';

export type { ArquivoEnviado } from '../regras/tipos';

export type Aba = 'gerar' | 'revisar' | 'configuracoes';

export interface LinhaAjuste {
  categoria: string;
  /** Texto digitado pelo comprador, em pontos percentuais (ex.: "30"). */
  percentual: string;
}

export interface EstadoApp {
  aba: Aba;
  config: ConfiguracaoComprador;
  /** O que está salvo existe, mas não pôde ser lido: nada é gravado até o comprador decidir. */
  configIlegivel: boolean;
  /** Mensagem sobre a configuração salva (ilegível ou armazenamento indisponível). */
  avisoConfig?: string;
  // ----- Gerar -----
  arquivos: ArquivoEnviado[];
  inicio: string;
  fim: string;
  ajuste: LinhaAjuste[];
  /** Lista da semana anterior enviada pelo comprador, no lugar da lembrada (FR-023). */
  listaAnteriorEnviada?: UltimaLista;
  erros: string[];
  avisos: string[];
  // ----- Revisar -----
  lista?: ListaCompras;
  /** Entrada do último cálculo, para recalcular e incluir produtos. */
  entrada?: EntradaCalculo;
  /** Quantidades que o comprador mudou, por produto. Sobrevivem ao recálculo. */
  revisoes: Record<string, number>;
  /** Produtos que o comprador incluiu, com a quantidade. */
  incluidos: Record<string, number>;
  /** Decisões sobre possível item não lançado (RC-11): true = incluir mesmo assim. */
  confirmacoes: Record<string, boolean>;
  /** Mensagem curta depois de uma ação (ex.: "Lista baixada"). */
  mensagem?: string;
  /** Mensagem de falha depois de uma ação (ex.: o arquivo não pôde ser gerado). */
  mensagemErro?: string;
}

type Ouvinte = () => void;

let storage: Storage | null = null;
try {
  storage = typeof localStorage !== 'undefined' ? localStorage : null;
} catch {
  storage = null;
}

function estadoInicial(): EstadoApp {
  const carga: ResultadoCarga = storage
    ? carregarConfiguracao(storage)
    : { config: configuracaoPadrao(), ilegivel: false, indisponivel: true, erro: MENSAGEM_INDISPONIVEL };
  return {
    aba: 'gerar',
    config: carga.config,
    configIlegivel: carga.ilegivel,
    avisoConfig: carga.erro,
    arquivos: [],
    inicio: '',
    fim: '',
    ajuste: [],
    erros: [],
    avisos: [],
    revisoes: {},
    incluidos: {},
    confirmacoes: {},
  };
}

let estado: EstadoApp = estadoInicial();
const ouvintes = new Set<Ouvinte>();

export function obterEstado(): EstadoApp {
  return estado;
}

export function atualizarEstado(parcial: Partial<EstadoApp>): void {
  estado = { ...estado, ...parcial };
  for (const ouvinte of [...ouvintes]) ouvinte();
}

/** Guarda o que o comprador digitou sem redesenhar a tela, para o campo não perder o foco a cada letra. */
export function guardarSemRedesenhar(parcial: Partial<EstadoApp>): void {
  estado = { ...estado, ...parcial };
}

export function assinar(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

const AVISO_SEM_GRAVAR =
  'Este navegador não deixou salvar as configurações. Elas valem só até fechar a página. Use "Exportar configurações" para guardar uma cópia.';

/**
 * Grava a configuração no aparelho e devolve o que muda no estado por causa disso.
 * Enquanto a configuração salva estiver ilegível, nada é gravado por cima.
 */
function gravarConfig(nova: ConfiguracaoComprador): Partial<EstadoApp> {
  if (!estado.configIlegivel && storage) {
    const gravou = salvarConfiguracao(storage, nova);
    if (!gravou) return { config: nova, avisoConfig: AVISO_SEM_GRAVAR };
  }
  return { config: nova };
}

/** Aplica uma mudança na configuração e a grava no aparelho. Sem mudança, não grava nem redesenha. */
export function atualizarConfig(mudar: (config: ConfiguracaoComprador) => ConfiguracaoComprador): void {
  const nova = mudar(estado.config);
  if (nova === estado.config) return;
  atualizarEstado(gravarConfig(nova));
}

/**
 * Troca a configuração inteira (importação de backup ou "continuar com as padrão") e grava. Uma lista aberta é
 * refeita com os parâmetros, os registros e as decisões novos.
 */
export function substituirConfig(nova: ConfiguracaoComprador): void {
  let avisoConfig: string | undefined;
  if (!storage) avisoConfig = MENSAGEM_INDISPONIVEL;
  else if (!salvarConfiguracao(storage, nova)) avisoConfig = AVISO_SEM_GRAVAR;
  const { entrada } = estado;
  atualizarEstado({
    config: nova,
    configIlegivel: false,
    avisoConfig,
    ...(entrada ? relistar(estado.revisoes, estado.incluidos, estado.confirmacoes, entradaComConfig(entrada, nova)) : {}),
  });
}

// ---------- Revisão da lista (FR-015) ----------
// As quantidades que o comprador mudou e os produtos que incluiu ficam em `revisoes` e `incluidos`, e a lista é
// sempre refeita a partir da entrada do cálculo com essas decisões por cima. Assim elas sobrevivem a qualquer recálculo.

/** Refaz `lista` a partir de `entrada`, das revisões, das inclusões e das confirmações do RC-11. */
function relistar(
  revisoes: Record<string, number>,
  incluidos: Record<string, number>,
  confirmacoes: Record<string, boolean> = estado.confirmacoes,
  entrada: EntradaCalculo | undefined = estado.entrada,
): Partial<EstadoApp> {
  return {
    revisoes,
    incluidos,
    confirmacoes,
    mensagem: undefined,
    mensagemErro: undefined,
    ...(entrada ? { entrada, lista: listaRevisada(entrada, revisoes, incluidos, confirmacoes) } : {}),
  };
}

/** O comprador mudou a quantidade de um item da lista. Zero tira o item da lista (RN-03). */
export function definirQuantidade(produtoId: string, quantidade: number): void {
  const item = estado.lista?.itens.find((candidato) => candidato.produtoId === produtoId);
  if (!item) return;
  const nova = Number.isFinite(quantidade) ? Math.max(0, Math.round(quantidade)) : item.quantidadeRevisada;
  if (item.origem === 'incluido') {
    atualizarEstado(relistar(estado.revisoes, { ...estado.incluidos, [produtoId]: nova }));
  } else {
    atualizarEstado(relistar({ ...estado.revisoes, [produtoId]: nova }, estado.incluidos));
  }
}

/**
 * O comprador incluiu um produto do planograma. Devolve a mensagem de recusa, ou `undefined` quando incluiu.
 * Um produto que já estava na lista só tem a quantidade ajustada.
 */
export function incluirProdutoNaLista(produtoId: string, quantidade: number): string | undefined {
  const { lista, entrada } = estado;
  if (!lista || !entrada) return 'Gere uma lista antes de incluir produtos.';
  const quantidadeInteira = Math.round(quantidade);
  const resultado = incluirProduto(lista, produtoId, quantidadeInteira, entrada);
  if ('erro' in resultado) return resultado.erro;
  const existente = lista.itens.find((item) => item.produtoId === produtoId);
  if (existente && existente.origem === 'sugerido') {
    // Incluir de propósito um item que aguardava confirmação (RC-11) é a confirmação.
    const confirmacoes = existente.aguardandoConfirmacao ? { ...estado.confirmacoes, [produtoId]: true } : estado.confirmacoes;
    atualizarEstado(relistar({ ...estado.revisoes, [produtoId]: quantidadeInteira }, estado.incluidos, confirmacoes));
  } else {
    atualizarEstado(relistar(estado.revisoes, { ...estado.incluidos, [produtoId]: quantidadeInteira }));
  }
  return undefined;
}

// ---------- Decisões do comprador (FR-020, FR-022, RC-11) ----------

/** O que a configuração decide numa lista já aberta: parâmetros, registros, grupos e inativos. O resto da entrada é da geração. */
function entradaComConfig(entrada: EntradaCalculo, config: ConfiguracaoComprador): EntradaCalculo {
  return { ...entrada, parametros: config.parametros, registros: config.registros, grupos: config.grupos, inativos: config.inativos };
}

/**
 * O comprador mudou parâmetros, registros por produto, grupos ou produtos inativos: a mudança é conferida, salva na
 * hora e a lista aberta é refeita com ela. Devolve a mensagem de recusa, ou `undefined` quando valeu. As revisões,
 * as inclusões e as confirmações continuam por cima da lista nova.
 *
 * Com `semRedesenhar`, o estado muda sem redesenhar a tela. É para o campo que salva ao sair dele: redesenhar nessa
 * hora recria o botão em que o comprador acabou de tocar, e o toque se perde.
 */
export function decidirNaConfig(
  operacao: (config: ConfiguracaoComprador) => ResultadoOperacao,
  mensagemOk?: string,
  semRedesenhar = false,
): string | undefined {
  const resultado = operacao(estado.config);
  if ('erro' in resultado) return resultado.erro;
  const nova = resultado.config;
  const parcial = gravarConfig(nova);
  const { entrada } = estado;
  const mudanca: Partial<EstadoApp> = {
    ...parcial,
    ...(entrada ? relistar(estado.revisoes, estado.incluidos, estado.confirmacoes, entradaComConfig(entrada, nova)) : {}),
    mensagem: mensagemOk,
  };
  // Se o navegador não deixou gravar, o aviso do topo precisa aparecer: aí vale redesenhar.
  if (semRedesenhar && !parcial.avisoConfig) guardarSemRedesenhar(mudanca);
  else atualizarEstado(mudanca);
  return undefined;
}

/**
 * RC-11: o comprador decidiu sobre um item que estava na lista anterior e continua zerado.
 * A decisão vale só para a lista em revisão.
 */
export function confirmarItem(produtoId: string, incluir: boolean, mensagemOk?: string): void {
  atualizarEstado({
    ...relistar(estado.revisoes, estado.incluidos, { ...estado.confirmacoes, [produtoId]: incluir }),
    mensagem: mensagemOk,
  });
}
