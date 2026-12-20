// Leitura das planilhas de entrada (FR-001 e FR-002).
// O arquivo é lido aqui mesmo, no navegador, pela entrada de navegador da biblioteca, sem Web Worker
// (research D-02 e D-06). O reconhecimento do relatório é feito por funções puras, testadas no Node.

import readXlsxFile from 'read-excel-file/browser';
import { ehDataIso } from '../config/validacao';
import { normalizarTexto } from '../regras/texto';
import type { AbaLida, ArquivoEnviado, CelulaLida, ItemUltimaLista, PlanilhaLida, UltimaLista } from '../regras/tipos';
import { lerNumero, textoDaCelula } from './celulas';

// ---------- Nomes das colunas ----------

/** Os nomes das colunas como o comprador os vê, usados nas mensagens. */
export const COLUNAS_ESTOQUE = {
  id: 'ID produto',
  descricao: 'Descrição Produto',
  categoria: 'Categoria produto',
  preco: 'Preço',
  par: 'Nível de par',
  atual: 'Quant. atual',
} as const;

export const COLUNAS_VENDAS = {
  id: 'ID',
  vendido: 'Qtd. vendida',
  descricao: 'Descrição',
  categoria: 'Categoria',
} as const;

export type TipoRelatorio = 'estoque' | 'vendas';

/** Compara nomes de coluna sem diferença de maiúsculas, acentos e espaços sobrando (FR-002). */
export function chaveColuna(nome: string): string {
  return normalizarTexto(nome);
}

// ---------- Leitura do arquivo ----------

/** O que a biblioteca devolve por aba. */
export interface AbaDaBiblioteca {
  sheet: string;
  data: readonly (readonly CelulaLida[])[];
}

export function planilhaDeAbas(nomeArquivo: string, abas: readonly AbaDaBiblioteca[]): PlanilhaLida {
  return {
    nomeArquivo,
    abas: abas.map((aba) => ({ nome: aba.sheet, linhas: aba.data.map((linha) => [...linha]) })),
  };
}

export function ehArquivoDeTrava(nomeArquivo: string): boolean {
  return nomeArquivo.startsWith('~$');
}

export function ehXlsx(nomeArquivo: string): boolean {
  return /\.xlsx$/i.test(nomeArquivo);
}

/**
 * Lê um arquivo escolhido pelo comprador. Nunca falha: quando o arquivo não pode ser lido, devolve o nome
 * e o motivo, e a validação monta a mensagem. A trava do Excel (~$) e os arquivos que não são .xlsx
 * nem chegam a ser abertos.
 */
export async function lerArquivoNavegador(arquivo: File): Promise<ArquivoEnviado> {
  const nomeArquivo = arquivo.name;
  if (ehArquivoDeTrava(nomeArquivo) || !ehXlsx(nomeArquivo)) return { nomeArquivo };
  try {
    const abas = await readXlsxFile(arquivo, { worker: false });
    return { nomeArquivo, planilha: planilhaDeAbas(nomeArquivo, abas) };
  } catch (erro) {
    return { nomeArquivo, erroLeitura: erro instanceof Error ? erro.message : String(erro) };
  }
}

// ---------- Reconhecimento pelo conteúdo (FR-002) ----------

export interface RelatorioReconhecido {
  tipo: TipoRelatorio;
  nomeArquivo: string;
  aba: AbaLida;
  /** Linha do cabeçalho na planilha, contando a partir de 1. */
  linhaCabecalho: number;
  /** Posição de cada coluna, pelo nome normalizado (ver `chaveColuna`). */
  colunas: Record<string, number>;
}

export interface RelatorioNaoReconhecido {
  naoReconhecido: true;
}

function celulaVazia(celula: CelulaLida | undefined): boolean {
  return celula === null || celula === undefined || (typeof celula === 'string' && celula.trim() === '');
}

/** O cabeçalho é a primeira linha que tem alguma célula preenchida. */
function acharCabecalho(aba: AbaLida): { indice: number; colunas: Record<string, number> } | undefined {
  const indice = aba.linhas.findIndex((linha) => linha.some((celula) => !celulaVazia(celula)));
  if (indice < 0) return undefined;
  const colunas: Record<string, number> = {};
  aba.linhas[indice]!.forEach((celula, posicao) => {
    if (celulaVazia(celula)) return;
    const chave = chaveColuna(String(celula));
    if (!(chave in colunas)) colunas[chave] = posicao;
  });
  return { indice, colunas };
}

/**
 * Procura na planilha a primeira aba que seja um relatório de estoque ou de vendas.
 * - Estoque: tem "ID produto" e pelo menos uma entre "Nível de par" e "Quant. atual". Se faltar alguma
 *   coluna obrigatória, a validação diz qual, em vez de só dizer que não reconheceu.
 * - Vendas: tem "ID" e "Qtd. vendida", sem "ID produto" nem "Nível de par".
 */
export function reconhecerRelatorio(planilha: PlanilhaLida): RelatorioReconhecido | RelatorioNaoReconhecido {
  const idEstoque = chaveColuna(COLUNAS_ESTOQUE.id);
  const par = chaveColuna(COLUNAS_ESTOQUE.par);
  const atual = chaveColuna(COLUNAS_ESTOQUE.atual);
  const idVendas = chaveColuna(COLUNAS_VENDAS.id);
  const vendido = chaveColuna(COLUNAS_VENDAS.vendido);

  for (const aba of planilha.abas) {
    const cabecalho = acharCabecalho(aba);
    if (!cabecalho) continue;
    const { colunas, indice } = cabecalho;
    const ehEstoque = idEstoque in colunas && (par in colunas || atual in colunas);
    const ehVendas = idVendas in colunas && vendido in colunas && !(par in colunas) && !(idEstoque in colunas);
    if (ehEstoque || ehVendas) {
      return {
        tipo: ehEstoque ? 'estoque' : 'vendas',
        nomeArquivo: planilha.nomeArquivo,
        aba,
        linhaCabecalho: indice + 1,
        colunas,
      };
    }
  }
  return { naoReconhecido: true };
}

// ---------- Lista da semana anterior (FR-023) ----------

export type ResultadoListaAnterior = { ultimaLista: UltimaLista } | { erro: string };

/** A data da geração: a da primeira linha da aba "Lista" ("Lista de compras — 13/12/2026") ou a do nome do arquivo. */
function dataDaLista(planilha: PlanilhaLida): string | undefined {
  const aba = planilha.abas.find((candidata) => chaveColuna(candidata.nome) === 'LISTA');
  const titulo = aba?.linhas[0]?.map((celula) => textoDaCelula(celula)).find((texto) => texto !== '') ?? '';
  const noTitulo = /(\d{2})\/(\d{2})\/(\d{4})/.exec(titulo);
  if (noTitulo) {
    const iso = `${noTitulo[3]}-${noTitulo[2]}-${noTitulo[1]}`;
    if (ehDataIso(iso)) return iso;
  }
  const noNome = /lista-compras-(\d{4}-\d{2}-\d{2})/i.exec(planilha.nomeArquivo);
  return noNome && ehDataIso(noNome[1]) ? noNome[1] : undefined;
}

/**
 * Lê um arquivo `lista-compras-*.xlsx` gerado pelo app e devolve a lista da semana anterior (FR-023): a data da
 * geração e os itens com "Revisado" maior que 0 da aba "Detalhe". Um ID repetido tem as quantidades somadas.
 */
export function lerListaAnterior(planilha: PlanilhaLida): ResultadoListaAnterior {
  const naoParece = (motivo: string): { erro: string } => ({
    erro: `O arquivo "${planilha.nomeArquivo}" não parece uma lista gerada por este app: ${motivo}.`,
  });

  const detalhe = planilha.abas.find((aba) => chaveColuna(aba.nome) === 'DETALHE');
  if (!detalhe) return naoParece('falta a aba Detalhe');
  const cabecalho = acharCabecalho(detalhe);
  const colunaId = cabecalho?.colunas[chaveColuna('ID')];
  const colunaRevisado = cabecalho?.colunas[chaveColuna('Revisado')];
  if (!cabecalho || colunaId === undefined || colunaRevisado === undefined) {
    return naoParece('a aba Detalhe não tem as colunas ID e Revisado');
  }
  const geradaEm = dataDaLista(planilha);
  if (!geradaEm) return naoParece('não encontrei a data da lista');

  const colunaProduto = cabecalho.colunas[chaveColuna('Produto')];
  const itens = new Map<string, ItemUltimaLista>();
  for (const linha of detalhe.linhas.slice(cabecalho.indice + 1)) {
    const produtoId = textoDaCelula(linha[colunaId]);
    const quantidade = lerNumero(linha[colunaRevisado]);
    if (produtoId === '' || quantidade === null || !(quantidade > 0)) continue;
    const anterior = itens.get(produtoId);
    if (anterior) {
      anterior.quantidade += quantidade;
    } else {
      const descricao = colunaProduto === undefined ? '' : textoDaCelula(linha[colunaProduto]);
      itens.set(produtoId, { produtoId, descricao, quantidade });
    }
  }
  return { ultimaLista: { geradaEm, itens: [...itens.values()] } };
}
