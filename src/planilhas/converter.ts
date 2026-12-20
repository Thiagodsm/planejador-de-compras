// Transforma as linhas lidas das planilhas em produtos e vendas (FR-005 a FR-007, FR-014 e FR-006).
// Guarda o número da linha para as mensagens de erro. Funções puras.

import { normalizarCategorias } from '../regras/texto';
import type { CelulaLida, ProdutoPlanograma, VendaPeriodo } from '../regras/tipos';
import { lerNumero, textoDaCelula } from './celulas';
import { COLUNAS_ESTOQUE, COLUNAS_VENDAS, chaveColuna } from './ler';

type Colunas = Readonly<Record<string, number>>;

function linhaEmBranco(linha: readonly CelulaLida[]): boolean {
  return linha.every((celula) => textoDaCelula(celula) === '');
}

function celulaNaColuna(linha: readonly CelulaLida[], colunas: Colunas, nomeDaColuna: string): CelulaLida | undefined {
  const posicao = colunas[chaveColuna(nomeDaColuna)];
  return posicao === undefined ? undefined : linha[posicao];
}

function prefixoDaLinha(nomeArquivo: string, nomeAba: string, linha: number): string {
  return `No arquivo "${nomeArquivo}", aba "${nomeAba}", linha ${linha}:`;
}

type ResultadoNumero = { valor: number } | { erro: string };

/** Lê uma célula numérica obrigatória ou não. Vazia vale `padrao`. Texto que não é número vira erro da linha. */
function lerCelulaNumerica(
  linha: readonly CelulaLida[],
  colunas: Colunas,
  nomeDaColuna: string,
  prefixo: string,
  opcoes: { padrao: number; admiteNegativo: boolean },
): ResultadoNumero {
  const bruto = celulaNaColuna(linha, colunas, nomeDaColuna);
  const numero = lerNumero(bruto);
  if (numero === null) return { valor: opcoes.padrao };
  if (Number.isNaN(numero)) return { erro: `${prefixo} "${textoDaCelula(bruto) || String(bruto)}" na coluna "${nomeDaColuna}" não é um número.` };
  if (numero < 0 && !opcoes.admiteNegativo) {
    return { erro: `${prefixo} "${textoDaCelula(bruto)}" na coluna "${nomeDaColuna}" não pode ser negativo.` };
  }
  return { valor: numero };
}

// ---------- Estoque ----------

export interface ResultadoEstoque {
  produtos: ProdutoPlanograma[];
  erros: string[];
}

/**
 * Converte as linhas do relatório de estoque.
 * `primeiraLinha` é o número, na planilha, da primeira linha de `linhas`.
 * Linhas em branco são ignoradas, e também as sem ID e sem descrição (rodapé de total).
 */
export function converterEstoque(
  linhas: readonly (readonly CelulaLida[])[],
  colunas: Colunas,
  primeiraLinha: number,
  nomeArquivo: string,
  nomeAba: string,
): ResultadoEstoque {
  const erros: string[] = [];
  const lidos: { produto: Omit<ProdutoPlanograma, 'categoria'>; categoria: string }[] = [];
  const linhasDoId = new Map<string, number[]>();

  linhas.forEach((linha, posicao) => {
    if (linhaEmBranco(linha)) return;
    const linhaNaPlanilha = primeiraLinha + posicao;
    const prefixo = prefixoDaLinha(nomeArquivo, nomeAba, linhaNaPlanilha);

    const id = textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_ESTOQUE.id));
    const descricao = textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_ESTOQUE.descricao));
    if (id === '' && descricao === '') return;
    if (id === '') {
      erros.push(`${prefixo} a coluna "${COLUNAS_ESTOQUE.id}" está vazia.`);
      return;
    }
    if (descricao === '') {
      erros.push(`${prefixo} a coluna "${COLUNAS_ESTOQUE.descricao}" está vazia.`);
      return;
    }

    const preco = lerCelulaNumerica(linha, colunas, COLUNAS_ESTOQUE.preco, prefixo, { padrao: 0, admiteNegativo: false });
    const par = lerCelulaNumerica(linha, colunas, COLUNAS_ESTOQUE.par, prefixo, { padrao: 0, admiteNegativo: false });
    const atual = lerCelulaNumerica(linha, colunas, COLUNAS_ESTOQUE.atual, prefixo, { padrao: 0, admiteNegativo: true });
    if ('erro' in preco || 'erro' in par || 'erro' in atual) {
      for (const resultado of [preco, par, atual]) if ('erro' in resultado) erros.push(resultado.erro);
      return;
    }

    linhasDoId.set(id, [...(linhasDoId.get(id) ?? []), linhaNaPlanilha]);
    lidos.push({
      produto: { id, descricao, preco: preco.valor, par: par.valor, atual: atual.valor, linha: linhaNaPlanilha },
      categoria: textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_ESTOQUE.categoria)),
    });
  });

  for (const [id, onde] of linhasDoId) {
    if (onde.length > 1) {
      erros.push(
        `No arquivo "${nomeArquivo}", aba "${nomeAba}", o ${COLUNAS_ESTOQUE.id} ${id} aparece nas linhas ${listarLinhas(onde)}.`,
      );
    }
  }

  const categorias = normalizarCategorias(lidos.map((lido) => lido.categoria));
  const produtos: ProdutoPlanograma[] = lidos.map((lido, indice) => ({
    ...lido.produto,
    categoria: categorias[indice]!,
  }));
  return { produtos, erros };
}

/** "14 e 37" · "14, 37 e 50". */
function listarLinhas(linhas: readonly number[]): string {
  if (linhas.length <= 1) return linhas.join('');
  return `${linhas.slice(0, -1).join(', ')} e ${linhas[linhas.length - 1]}`;
}

// ---------- Vendas ----------

export interface ResultadoVendas {
  vendas: VendaPeriodo[];
  /** Linhas com quantidade vendida e sem ID, ignoradas. Viram um aviso. */
  semId: number;
  erros: string[];
}

/**
 * Converte as linhas do relatório de vendas. O mesmo ID em mais de uma linha tem as quantidades somadas.
 * Linhas em branco são ignoradas.
 */
export function converterVendas(
  linhas: readonly (readonly CelulaLida[])[],
  colunas: Colunas,
  primeiraLinha: number,
  nomeArquivo: string,
  nomeAba: string,
): ResultadoVendas {
  const erros: string[] = [];
  const porId = new Map<string, VendaPeriodo>();
  let semId = 0;

  linhas.forEach((linha, posicao) => {
    if (linhaEmBranco(linha)) return;
    const prefixo = prefixoDaLinha(nomeArquivo, nomeAba, primeiraLinha + posicao);
    const id = textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_VENDAS.id));
    const vendido = lerCelulaNumerica(linha, colunas, COLUNAS_VENDAS.vendido, prefixo, { padrao: 0, admiteNegativo: false });
    if ('erro' in vendido) {
      if (id !== '') erros.push(vendido.erro);
      return;
    }
    if (id === '') {
      if (vendido.valor !== 0) semId += 1;
      return;
    }

    const descricao = textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_VENDAS.descricao));
    const categoria = textoDaCelula(celulaNaColuna(linha, colunas, COLUNAS_VENDAS.categoria));
    const existente = porId.get(id);
    if (existente) {
      existente.vendido += vendido.valor;
      if (descricao !== '' && existente.descricao === undefined) existente.descricao = descricao;
      if (categoria !== '' && existente.categoria === undefined) existente.categoria = categoria;
    } else {
      porId.set(id, {
        id,
        vendido: vendido.valor,
        ...(descricao !== '' ? { descricao } : {}),
        ...(categoria !== '' ? { categoria } : {}),
      });
    }
  });

  return { vendas: [...porId.values()], semId, erros };
}
