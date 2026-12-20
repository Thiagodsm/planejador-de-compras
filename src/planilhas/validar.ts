// Validação da entrada da tela Gerar: arquivos, relatórios, período e ajuste da semana (FR-001 a FR-004, FR-030).
// Devolve todos os erros de uma vez, em português e com arquivo, aba, linha ou coluna (FR-003, SC-006).
// Com qualquer erro, `dados` fica ausente e nenhuma lista é gerada. Funções puras.

import { ehDataIso } from '../config/validacao';
import { diasDoPeriodo } from '../regras/venda-semanal';
import { formatarData } from '../regras/texto';
import type { AjusteSemana, ArquivoEnviado, Periodo, PlanilhaLida, ProdutoPlanograma, VendaPeriodo } from '../regras/tipos';
import { lerNumero } from './celulas';
import { converterEstoque, converterVendas } from './converter';
import {
  COLUNAS_ESTOQUE,
  COLUNAS_VENDAS,
  chaveColuna,
  ehArquivoDeTrava,
  ehXlsx,
  lerListaAnterior,
  reconhecerRelatorio,
} from './ler';
import type { RelatorioReconhecido, ResultadoListaAnterior, TipoRelatorio } from './ler';

/** Menos dias que isso gera um aviso (FR-004): 4 semanas. */
export const DIAS_MINIMOS_DO_PERIODO = 28;

export interface LinhaDeAjuste {
  categoria: string;
  /** O que o comprador digitou, em pontos percentuais: "30", "30%" ou "30,5". */
  percentual: string;
}

export interface EntradaBruta {
  arquivos: readonly ArquivoEnviado[];
  /** AAAA-MM-DD, ou vazio quando não foi informada. */
  inicio: string;
  fim: string;
  ajuste: readonly LinhaDeAjuste[];
}

export interface DadosValidados {
  produtos: ProdutoPlanograma[];
  vendas: VendaPeriodo[];
  periodo: Periodo;
  ajusteSemana?: AjusteSemana;
}

export interface ResultadoValidacao {
  erros: string[];
  avisos: string[];
  /** Presente só quando não há nenhum erro. */
  dados?: DadosValidados;
}

const NOME_DO_TIPO: Record<TipoRelatorio, string> = { estoque: 'estoque', vendas: 'vendas' };

const COLUNAS_OBRIGATORIAS: Record<TipoRelatorio, string[]> = {
  estoque: [
    COLUNAS_ESTOQUE.id,
    COLUNAS_ESTOQUE.descricao,
    COLUNAS_ESTOQUE.categoria,
    COLUNAS_ESTOQUE.preco,
    COLUNAS_ESTOQUE.par,
    COLUNAS_ESTOQUE.atual,
  ],
  vendas: [COLUNAS_VENDAS.id, COLUNAS_VENDAS.vendido],
};

const MENSAGEM_NAO_RECONHECIDO = (nomeArquivo: string): string =>
  `Não encontrei um relatório de estoque nem de vendas em "${nomeArquivo}". ` +
  `O de estoque precisa das colunas ${COLUNAS_ESTOQUE.id}, ${COLUNAS_ESTOQUE.par} e ${COLUNAS_ESTOQUE.atual}. ` +
  `O de vendas precisa das colunas ${COLUNAS_VENDAS.id} e ${COLUNAS_VENDAS.vendido}.`;

// ---------- Arquivos e relatórios ----------

interface ResultadoArquivos {
  erros: string[];
  estoque?: RelatorioReconhecido;
  vendas?: RelatorioReconhecido;
}

/** Abre o arquivo enviado como planilha, ou diz o que impede: trava do Excel, outro formato ou arquivo que não abre. */
function abrirArquivo(arquivo: ArquivoEnviado): { planilha: PlanilhaLida } | { problema: string } {
  const { nomeArquivo } = arquivo;
  if (ehArquivoDeTrava(nomeArquivo)) {
    return {
      problema: `O arquivo "${nomeArquivo}" é um arquivo temporário do Excel. Feche a planilha no Excel e envie o arquivo original.`,
    };
  }
  if (!ehXlsx(nomeArquivo)) return { problema: `O arquivo "${nomeArquivo}" não é uma planilha Excel (.xlsx).` };
  if (!arquivo.planilha) {
    return { problema: `Não consegui abrir o arquivo "${nomeArquivo}". Confira se é uma planilha Excel (.xlsx) sem senha.` };
  }
  return { planilha: arquivo.planilha };
}

/** O que dá para dizer de um arquivo sozinho: o relatório que ele contém ou o problema que ele tem. */
function analisarArquivo(arquivo: ArquivoEnviado): { relatorio: RelatorioReconhecido } | { problema: string } {
  const aberto = abrirArquivo(arquivo);
  if ('problema' in aberto) return aberto;
  const relatorio = reconhecerRelatorio(aberto.planilha);
  return 'tipo' in relatorio ? { relatorio } : { problema: MENSAGEM_NAO_RECONHECIDO(arquivo.nomeArquivo) };
}

/** O arquivo do campo "Lista da semana anterior" (FR-023): a lista lembrada, ou o problema em português. */
export function lerListaAnteriorEnviada(arquivo: ArquivoEnviado): ResultadoListaAnterior {
  const aberto = abrirArquivo(arquivo);
  return 'problema' in aberto ? { erro: aberto.problema } : lerListaAnterior(aberto.planilha);
}

function reconhecerArquivos(arquivos: readonly ArquivoEnviado[]): ResultadoArquivos {
  const erros: string[] = [];
  const reconhecidos: RelatorioReconhecido[] = [];

  for (const arquivo of arquivos) {
    const analise = analisarArquivo(arquivo);
    if ('relatorio' in analise) reconhecidos.push(analise.relatorio);
    else erros.push(analise.problema);
  }

  const estoques = reconhecidos.filter((relatorio) => relatorio.tipo === 'estoque');
  const vendas = reconhecidos.filter((relatorio) => relatorio.tipo === 'vendas');

  for (const tipo of ['estoque', 'vendas'] as const) {
    const doTipo = tipo === 'estoque' ? estoques : vendas;
    const doOutroTipo = tipo === 'estoque' ? vendas : estoques;
    if (doTipo.length > 1) {
      const quantos = doTipo.length === 2 && reconhecidos.length === 2 ? 'Os dois arquivos são' : `Há ${doTipo.length}`;
      erros.push(`${quantos} relatórios de ${NOME_DO_TIPO[tipo]}. Envie um relatório de estoque e um de vendas.`);
    } else if (doTipo.length === 0 && doOutroTipo.length <= 1) {
      erros.push(`Falta o relatório de ${NOME_DO_TIPO[tipo]}.`);
    }
  }

  return {
    erros,
    ...(estoques.length === 1 ? { estoque: estoques[0]! } : {}),
    ...(vendas.length === 1 ? { vendas: vendas[0]! } : {}),
  };
}

function colunasQueFaltam(relatorio: RelatorioReconhecido): string[] {
  return COLUNAS_OBRIGATORIAS[relatorio.tipo].filter((nome) => !(chaveColuna(nome) in relatorio.colunas));
}

function mensagemDeColunaFaltando(relatorio: RelatorioReconhecido, coluna: string): string {
  return `No arquivo "${relatorio.nomeArquivo}", aba "${relatorio.aba.nome}", falta a coluna "${coluna}".`;
}

// ---------- Período ----------

function validarPeriodo(inicio: string, fim: string, erros: string[], avisos: string[]): Periodo | undefined {
  if (!ehDataIso(inicio) || !ehDataIso(fim)) {
    erros.push('Informe a data de início e a de fim das vendas.');
    return undefined;
  }
  if (fim < inicio) {
    erros.push(`A data de fim (${formatarData(fim)}) vem antes da data de início (${formatarData(inicio)}).`);
    return undefined;
  }
  const dias = diasDoPeriodo(inicio, fim);
  if (dias < DIAS_MINIMOS_DO_PERIODO) {
    avisos.push(`O período tem ${dias} dias. Com menos de 4 semanas, a venda semanal fica menos confiável.`);
  }
  return { inicio, fim, dias };
}

// ---------- Ajuste da semana ----------

/** Lê "30", "30%", "30,5" ou "5.5" como pontos percentuais. Devolve `undefined` quando não é um número maior que zero. */
export function lerPercentual(texto: string): number | undefined {
  const numero = lerNumero(texto.replace('%', ''));
  return numero !== null && Number.isFinite(numero) && numero > 0 ? numero : undefined;
}

function validarAjuste(linhas: readonly LinhaDeAjuste[], erros: string[]): AjusteSemana | undefined {
  const percentuais: Record<string, number> = {};
  const vistas = new Set<string>();
  let comErro = false;

  for (const linha of linhas) {
    const categoria = linha.categoria.trim();
    const percentual = linha.percentual.trim();
    if (categoria === '' && percentual === '') continue; // linha em branco

    if (categoria === '') {
      erros.push(`Escolha a categoria do ajuste da semana de ${percentual}.`);
      comErro = true;
      continue;
    }
    const valor = lerPercentual(percentual);
    if (valor === undefined) {
      erros.push(`O ajuste da semana para "${categoria}" precisa ser um número maior que zero.`);
      comErro = true;
      continue;
    }
    const chave = chaveColuna(categoria);
    if (vistas.has(chave)) {
      erros.push(`O ajuste da semana para "${categoria}" aparece mais de uma vez.`);
      comErro = true;
      continue;
    }
    vistas.add(chave);
    percentuais[categoria] = valor;
  }

  if (comErro || Object.keys(percentuais).length === 0) return undefined;
  return { percentuais };
}

// ---------- O que a tela Gerar mostra de cada arquivo ----------

export interface ResumoArquivo {
  reconhecido: boolean;
  /** "Estoque: Relatório_estoque.xlsx · 364 produtos", ou o problema do arquivo. */
  texto: string;
}

function contarProdutos(relatorio: RelatorioReconhecido): number {
  const coluna = relatorio.colunas[chaveColuna(relatorio.tipo === 'estoque' ? COLUNAS_ESTOQUE.id : COLUNAS_VENDAS.id)];
  if (coluna === undefined) return 0;
  const ids = new Set<string>();
  for (const linha of relatorio.aba.linhas.slice(relatorio.linhaCabecalho)) {
    const celula = linha[coluna];
    const id = typeof celula === 'string' ? celula.trim() : typeof celula === 'number' ? String(celula) : '';
    if (id !== '') ids.add(id);
  }
  return ids.size;
}

export function resumirArquivo(arquivo: ArquivoEnviado): ResumoArquivo {
  const analise = analisarArquivo(arquivo);
  if ('problema' in analise) return { reconhecido: false, texto: analise.problema };
  const { relatorio } = analise;
  const produtos = contarProdutos(relatorio);
  const rotulo = relatorio.tipo === 'estoque' ? 'Estoque' : 'Vendas';
  return {
    reconhecido: true,
    texto: `${rotulo}: ${arquivo.nomeArquivo} · ${produtos} ${produtos === 1 ? 'produto' : 'produtos'}`,
  };
}

/**
 * Os produtos do relatório de estoque enviado, antes mesmo de gerar a lista: dá para buscar um produto em
 * Configurações logo depois de enviar o relatório. Vazio sem relatório de estoque válido.
 */
export function produtosDoEstoque(arquivos: readonly ArquivoEnviado[]): ProdutoPlanograma[] {
  for (const arquivo of arquivos) {
    const analise = analisarArquivo(arquivo);
    if (!('relatorio' in analise) || analise.relatorio.tipo !== 'estoque') continue;
    const { relatorio } = analise;
    if (colunasQueFaltam(relatorio).length > 0) return [];
    return converterEstoque(
      relatorio.aba.linhas.slice(relatorio.linhaCabecalho),
      relatorio.colunas,
      relatorio.linhaCabecalho + 1,
      relatorio.nomeArquivo,
      relatorio.aba.nome,
    ).produtos;
  }
  return [];
}

/** As categorias do relatório de estoque, para o comprador escolher no ajuste da semana. */
export function categoriasDoEstoque(arquivos: readonly ArquivoEnviado[]): string[] {
  const coletor = new Intl.Collator('pt-BR');
  return [...new Set(produtosDoEstoque(arquivos).map((produto) => produto.categoria))].sort((a, b) => coletor.compare(a, b));
}

// ---------- Validação completa ----------

export function validarEntrada(entrada: EntradaBruta): ResultadoValidacao {
  const erros: string[] = [];
  const avisos: string[] = [];

  const arquivos = reconhecerArquivos(entrada.arquivos);
  erros.push(...arquivos.erros);

  let produtos: ProdutoPlanograma[] | undefined;
  let vendas: VendaPeriodo[] | undefined;

  if (arquivos.estoque) {
    const faltando = colunasQueFaltam(arquivos.estoque);
    if (faltando.length > 0) {
      erros.push(...faltando.map((coluna) => mensagemDeColunaFaltando(arquivos.estoque!, coluna)));
    } else {
      const relatorio = arquivos.estoque;
      const convertido = converterEstoque(
        relatorio.aba.linhas.slice(relatorio.linhaCabecalho),
        relatorio.colunas,
        relatorio.linhaCabecalho + 1,
        relatorio.nomeArquivo,
        relatorio.aba.nome,
      );
      erros.push(...convertido.erros);
      if (convertido.erros.length === 0) produtos = convertido.produtos;
    }
  }

  if (arquivos.vendas) {
    const faltando = colunasQueFaltam(arquivos.vendas);
    if (faltando.length > 0) {
      erros.push(...faltando.map((coluna) => mensagemDeColunaFaltando(arquivos.vendas!, coluna)));
    } else {
      const relatorio = arquivos.vendas;
      const convertido = converterVendas(
        relatorio.aba.linhas.slice(relatorio.linhaCabecalho),
        relatorio.colunas,
        relatorio.linhaCabecalho + 1,
        relatorio.nomeArquivo,
        relatorio.aba.nome,
      );
      erros.push(...convertido.erros);
      if (convertido.semId > 0) {
        const onde = `No arquivo "${relatorio.nomeArquivo}", aba "${relatorio.aba.nome}"`;
        avisos.push(
          convertido.semId === 1
            ? `${onde}, 1 linha com vendas e sem ID foi ignorada.`
            : `${onde}, ${convertido.semId} linhas com vendas e sem ID foram ignoradas.`,
        );
      }
      if (convertido.erros.length === 0) vendas = convertido.vendas;
    }
  }

  const periodo = validarPeriodo(entrada.inicio, entrada.fim, erros, avisos);
  const ajusteSemana = validarAjuste(entrada.ajuste, erros);

  if (erros.length > 0 || !produtos || !vendas || !periodo) return { erros, avisos };
  return {
    erros,
    avisos,
    dados: { produtos, vendas, periodo, ...(ajusteSemana ? { ajusteSemana } : {}) },
  };
}
