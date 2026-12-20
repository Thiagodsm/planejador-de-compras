// O arquivo da lista de compras (contracts/saida-lista-xlsx.md): abas "Lista", "Detalhe" e "Revisar".
// `montarArquivoLista` é pura e só produz valores, sem fórmulas. A gravação do .xlsx usa a entrada de navegador
// da biblioteca, sem Web Worker (research D-02 e D-06).

import writeXlsxFile from 'write-excel-file/browser';
import type { Cell } from 'write-excel-file/browser';
import { TEXTO_ALERTA } from '../regras/alertas';
import { itensDoCanalNaCategoria, itensNaLista, ordenarItens } from '../regras/lista';
import { arredondarCasas, arredondarCentavos } from '../regras/precos';
import { descreverAjuste, formatarData, marcadorCobertura, marcadorSimilar, textoQuantidade } from '../regras/texto';
import type {
  AbaEscrita,
  ArquivoPlanilha,
  CelulaEscrita,
  FormatoCelula,
  ItemLista,
  ListaCompras,
} from '../regras/tipos';

const SEPARADOR_DE_MARCADORES = ' · ';

// ---------- Montagem do arquivo ----------

function texto(valor: string, extras: Partial<CelulaEscrita> = {}): CelulaEscrita {
  return { valor, ...extras };
}

function vazia(): CelulaEscrita {
  return { valor: null };
}

function reais(valor: number, extras: Partial<CelulaEscrita> = {}): CelulaEscrita {
  return { valor: arredondarCentavos(valor), formato: 'reais', ...extras };
}

/** Descrição do item com os marcadores no fim, nesta ordem: ZERADO, similar e passa de N semanas. */
function descricaoComMarcadores(item: ItemLista, semanasN: number): string {
  const marcadores: string[] = [];
  if (item.prioridade) marcadores.push('ZERADO');
  const similar = marcadorSimilar(item.similares);
  if (similar !== '') marcadores.push(similar);
  if (item.coberturaAcimaDeN) marcadores.push(marcadorCobertura(item.causaCobertura, semanasN));
  return [item.descricao, ...marcadores].join(SEPARADOR_DE_MARCADORES);
}

/** Com embalagem inteira, texto "36 (3 × 12)". Sem embalagem, o número. */
function celulaDeQuantidade(quantidade: number, embalagem: number): CelulaEscrita {
  const empacotado = embalagem > 1 && quantidade > 0 && Number.isInteger(quantidade / embalagem);
  return empacotado ? texto(textoQuantidade(quantidade, embalagem)) : { valor: quantidade };
}

/** A linha de um item na aba Lista: produto com marcadores, quantidade, preço de compra e total. */
function linhaDoItem(item: ItemLista, semanasN: number): CelulaEscrita[] {
  return [
    texto(descricaoComMarcadores(item, semanasN), { quebraTexto: true }),
    celulaDeQuantidade(item.quantidadeRevisada, item.embalagem),
    reais(item.precoCompra),
    reais(item.total),
  ];
}

/** Uma linha só com um nome em negrito (categoria ou canal), com as outras colunas em branco. */
function linhaDeTitulo(nome: string): CelulaEscrita[] {
  return [texto(nome, { negrito: true }), vazia(), vazia(), vazia()];
}

/** Uma linha "Subtotal <nome>", em negrito, com o valor na coluna Total. */
function linhaDeSubtotal(nome: string, total: number): CelulaEscrita[] {
  return [texto(`Subtotal ${nome}`, { negrito: true }), vazia(), vazia(), reais(total, { negrito: true })];
}

function montarAbaLista(lista: ListaCompras, itens: readonly ItemLista[]): AbaEscrita {
  const { periodo } = lista;
  const semanasN = lista.parametros.estoqueAltoSemanas;
  const linhas: CelulaEscrita[][] = [
    [texto(`Lista de compras — ${formatarData(lista.data)}`, { negrito: true })],
    [
      texto(
        `Vendas de ${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)} (${periodo.dias} dias)${lista.ajusteSemana ? ` · Ajuste da semana: ${descreverAjuste(lista.ajusteSemana)}` : ''}`,
      ),
    ],
    [vazia()],
    ['Produto', 'Qtd', 'Preço compra', 'Total'].map((titulo) => texto(titulo, { negrito: true })),
  ];

  if (lista.blocosCanal) {
    // US6 (FR-029): um bloco por canal, com as categorias dentro dele e o subtotal do canal no fim.
    for (const bloco of lista.blocosCanal) {
      linhas.push(linhaDeTitulo(bloco.titulo));
      for (const { categoria, total } of bloco.categorias) {
        linhas.push(linhaDeTitulo(categoria));
        for (const item of itensDoCanalNaCategoria(itens, bloco.canal, categoria)) linhas.push(linhaDoItem(item, semanasN));
        linhas.push(linhaDeSubtotal(categoria, total));
      }
      linhas.push(linhaDeSubtotal(bloco.titulo, bloco.subtotal));
    }
  } else {
    for (const { categoria, total } of lista.subtotais) {
      linhas.push(linhaDeTitulo(categoria));
      for (const item of itens.filter((candidato) => candidato.categoria === categoria)) linhas.push(linhaDoItem(item, semanasN));
      linhas.push(linhaDeSubtotal(categoria, total));
    }
  }

  linhas.push([texto('TOTAL PREVISTO', { negrito: true }), vazia(), vazia(), reais(lista.totalPrevisto, { negrito: true })]);
  return { nome: 'Lista', larguras: [34, 14, 13, 13], linhas };
}

function nomeDaRegra(item: ItemLista): string {
  return item.regraAplicada === 'incluido' ? 'incluído' : item.regraAplicada;
}

function montarAbaDetalhe(itens: readonly ItemLista[]): AbaEscrita {
  const cabecalho = ['ID', 'Produto', 'Categoria', 'Atual', 'Par', 'Venda/sem', 'Sugerido', 'Revisado', 'Embalagem', 'Regra', 'Motivo'];
  const linhas: CelulaEscrita[][] = [cabecalho.map((titulo) => texto(titulo, { negrito: true }))];
  for (const item of itens) {
    linhas.push([
      texto(item.produtoId, { formato: 'texto' }),
      texto(item.descricao),
      texto(item.categoria),
      { valor: item.atual },
      { valor: item.par },
      { valor: arredondarCasas(item.vendaSemanal, 1), formato: 'decimal1' },
      { valor: item.quantidadeSugerida },
      { valor: item.quantidadeRevisada },
      { valor: item.embalagem },
      texto(nomeDaRegra(item)),
      texto(item.motivo),
    ]);
  }
  return { nome: 'Detalhe', larguras: [9, 34, 18, 8, 8, 11, 10, 10, 11, 9, 70], congelarLinhas: 1, linhas };
}

function montarAbaRevisar(lista: ListaCompras): AbaEscrita {
  const linhas: CelulaEscrita[][] = [['ID', 'Produto', 'Alerta', 'Motivo'].map((titulo) => texto(titulo, { negrito: true }))];
  for (const item of lista.revisar) {
    const id = item.par ? item.par.join(' e ') : (item.produtoId ?? '');
    linhas.push([
      texto(id, { formato: 'texto' }),
      texto(item.descricao),
      texto(TEXTO_ALERTA[item.alerta]),
      texto(item.motivo),
    ]);
  }
  return { nome: 'Revisar', larguras: [14, 38, 30, 80], congelarLinhas: 1, linhas };
}

/**
 * Monta as três abas do arquivo. O item que o comprador zerou fica só no "Detalhe", para medir quanto da
 * sugestão foi aceito (SC-005). O que aguarda confirmação (RC-11) aparece só em "Revisar".
 */
export function montarArquivoLista(lista: ListaCompras): ArquivoPlanilha {
  const ordenados = ordenarItens(lista.itens.filter((item) => !item.aguardandoConfirmacao));
  const naLista = itensNaLista(ordenados);
  return {
    nomeArquivo: `lista-compras-${lista.data}.xlsx`,
    abas: [montarAbaLista(lista, naLista), montarAbaDetalhe(ordenados), montarAbaRevisar(lista)],
  };
}

// ---------- Gravação ----------

const FORMATO_DE_CELULA: Record<FormatoCelula, string> = {
  reais: '"R$" #,##0.00',
  decimal1: '0.0',
  texto: '@',
};

/** A estrutura que a biblioteca espera para cada aba. Serve às entradas de navegador e de Node. */
export interface FolhaDaBiblioteca {
  sheet: string;
  data: Cell[][];
  columns: { width: number }[];
  stickyRowsCount?: number;
}

function paraCelula(celula: CelulaEscrita): Cell {
  const { valor } = celula;
  if (valor === null) return null;
  const estilo = {
    ...(celula.formato ? { format: FORMATO_DE_CELULA[celula.formato] } : {}),
    ...(celula.negrito ? { fontWeight: 'bold' as const } : {}),
    ...(celula.quebraTexto ? { wrap: true, alignVertical: 'top' as const } : {}),
  };
  return typeof valor === 'number' ? { value: valor, type: Number, ...estilo } : { value: valor, type: String, ...estilo };
}

export function paraFolhasDaBiblioteca(arquivo: ArquivoPlanilha): FolhaDaBiblioteca[] {
  return arquivo.abas.map((aba) => ({
    sheet: aba.nome,
    data: aba.linhas.map((linha) => linha.map(paraCelula)),
    columns: aba.larguras.map((width) => ({ width })),
    ...(aba.congelarLinhas ? { stickyRowsCount: aba.congelarLinhas } : {}),
  }));
}

/** Grava o arquivo no navegador, sem Web Worker. */
export async function gerarBlobXlsx(arquivo: ArquivoPlanilha): Promise<Blob> {
  return writeXlsxFile(paraFolhasDaBiblioteca(arquivo), { worker: false }).toBlob();
}
