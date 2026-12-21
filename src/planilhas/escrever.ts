// O arquivo da lista de compras (contracts/saida-lista-xlsx.md): abas "Lista", "Detalhe" e "Revisar".
// `montarArquivoLista` é pura. Na aba "Lista", o preço de compra, o total do item, os subtotais e o TOTAL PREVISTO
// são fórmulas, com o resultado já calculado guardado junto (assim abrem em qualquer visualizador e recalculam
// quando o comprador muda a quantidade). A gravação do .xlsx usa a entrada de navegador da biblioteca, sem
// Web Worker (research D-02 e D-06).

import writeXlsxFile from 'write-excel-file/browser';
import type { Cell } from 'write-excel-file/browser';
import { TEXTO_ALERTA } from '../regras/alertas';
import { itensDoCanalNaCategoria, itensNaLista, ordenarItens } from '../regras/lista';
import { arredondarCasas } from '../regras/precos';
import { descreverAjuste, formatarData, marcadorCobertura, marcadorSimilar } from '../regras/texto';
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

/** Valor em R$ sem fórmula, mostrado com 2 casas mas guardado sem arredondar (RN-02). */
function reais(valor: number, extras: Partial<CelulaEscrita> = {}): CelulaEscrita {
  return { valor, formato: 'reais', ...extras };
}

/** Valor em R$ calculado por fórmula; `resultado` é o valor em cache, o mesmo que a planilha vai calcular. */
function formulaReais(formula: string, resultado: number, extras: Partial<CelulaEscrita> = {}): CelulaEscrita {
  return { valor: resultado, formula, formato: 'reais', ...extras };
}

// Colunas da aba "Lista". O total fica sempre na última.
// A coluna G ("Observações") é a última de propósito: o comprador pode ocultá-la sem mexer em mais nada.
const CABECALHO_DA_LISTA = ['Produto', 'Par', 'Qtd', 'Preço venda', 'Preço compra', 'Total', 'Observações'];
const LARGURAS_DA_LISTA = [30, 6, 6, 11, 12, 12, 42];
const COLUNA_PRECO_VENDA = 'D';
const COLUNA_PRECO_COMPRA = 'E';
const COLUNA_QTD = 'C';
const COLUNA_TOTAL = 'F';

/**
 * A embalagem que fecha a quantidade, como "3 × 12". Vai para as observações porque a coluna Qtd é só o número:
 * é ele que as fórmulas multiplicam.
 */
function marcadorEmbalagem(item: ItemLista): string {
  const { quantidadeRevisada: quantidade, embalagem } = item;
  const empacotado = embalagem > 1 && quantidade > 0 && Number.isInteger(quantidade / embalagem);
  return empacotado ? `${quantidade / embalagem} × ${embalagem}` : '';
}

/** As observações do item (coluna G), nesta ordem: ZERADO, similar, passa de N semanas e a embalagem. */
function observacoesDoItem(item: ItemLista, semanasN: number): string {
  const marcadores: string[] = [];
  if (item.prioridade) marcadores.push('ZERADO');
  const similar = marcadorSimilar(item.similares);
  if (similar !== '') marcadores.push(similar);
  if (item.coberturaAcimaDeN) marcadores.push(marcadorCobertura(item.causaCobertura, semanasN));
  const embalagem = marcadorEmbalagem(item);
  if (embalagem !== '') marcadores.push(embalagem);
  return marcadores.join(SEPARADOR_DE_MARCADORES);
}

/** O número como entra numa fórmula: ponto decimal, sem notação científica. */
function numeroNaFormula(valor: number): string {
  return String(Number(valor.toFixed(10)));
}

/**
 * A linha de um item na aba Lista: o produto com a descrição original do planograma, par, quantidade, preço de venda,
 * preço de compra, total e, na última coluna, as observações (marcadores). `numero` é o número da linha na planilha (começa em 1), usado nas fórmulas.
 */
function linhaDoItem(item: ItemLista, semanasN: number, percentualCompra: number, numero: number): CelulaEscrita[] {
  const observacoes = observacoesDoItem(item, semanasN);
  return [
    texto(item.descricao, { quebraTexto: true }),
    { valor: item.par },
    { valor: item.quantidadeRevisada },
    reais(item.precoVenda),
    // RN-01: preço de compra = preço de venda × (1 − percentual).
    formulaReais(`${COLUNA_PRECO_VENDA}${numero}*(1-${numeroNaFormula(percentualCompra)})`, item.precoCompra),
    // RN-02: total do item = quantidade × preço de compra, sem arredondar.
    formulaReais(`${COLUNA_QTD}${numero}*${COLUNA_PRECO_COMPRA}${numero}`, item.total),
    observacoes === '' ? vazia() : texto(observacoes, { quebraTexto: true }),
  ];
}

/** Uma linha só com um nome em negrito (categoria ou canal), com as outras colunas em branco. */
function linhaDeTitulo(nome: string): CelulaEscrita[] {
  return [texto(nome, { negrito: true }), ...CABECALHO_DA_LISTA.slice(1).map(vazia)];
}

/** Uma linha "<rótulo>", em negrito, com a soma na coluna Total (uma fórmula que o comprador vê e confere). */
function linhaDeSoma(rotulo: string, formula: string, total: number | null): CelulaEscrita[] {
  const celulaDoTotal = formula === '' ? reais(total ?? 0, { negrito: true }) : formulaReais(formula, total ?? 0, { negrito: true });
  return [texto(rotulo, { negrito: true }), ...[1, 2, 3, 4].map(vazia), celulaDoTotal, vazia()];
}

function montarAbaLista(lista: ListaCompras, itens: readonly ItemLista[]): AbaEscrita {
  const { periodo } = lista;
  const semanasN = lista.parametros.estoqueAltoSemanas;
  const percentualCompra = lista.parametros.percentualCompra;
  const linhas: CelulaEscrita[][] = [
    [texto(`Lista de compras — ${formatarData(lista.data)}`, { negrito: true })],
    [
      texto(
        `Vendas de ${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)} (${periodo.dias} dias)${lista.ajusteSemana ? ` · Ajuste da semana: ${descreverAjuste(lista.ajusteSemana)}` : ''}`,
      ),
    ],
    [vazia()],
    CABECALHO_DA_LISTA.map((titulo) => texto(titulo, { negrito: true })),
  ];

  /** Os itens de uma categoria, sempre contíguos, e o subtotal logo abaixo: SUM(F<primeira>:F<última>). */
  const categoriaComItens = (categoria: string, doBloco: readonly ItemLista[], total: number): number => {
    linhas.push(linhaDeTitulo(categoria));
    const primeira = linhas.length + 1;
    for (const item of doBloco) linhas.push(linhaDoItem(item, semanasN, percentualCompra, linhas.length + 1));
    const ultima = linhas.length;
    linhas.push(linhaDeSoma(`Subtotal ${categoria}`, `SUM(${COLUNA_TOTAL}${primeira}:${COLUNA_TOTAL}${ultima})`, total));
    return linhas.length; // número da linha do subtotal
  };

  const somas: number[] = []; // linhas de subtotal que entram no TOTAL PREVISTO

  if (lista.blocosCanal) {
    // US6 (FR-029): um bloco por canal, com as categorias dentro dele e o subtotal do canal no fim.
    for (const bloco of lista.blocosCanal) {
      linhas.push(linhaDeTitulo(bloco.titulo));
      const subtotaisDasCategorias: number[] = [];
      for (const { categoria, total } of bloco.categorias) {
        subtotaisDasCategorias.push(categoriaComItens(categoria, itensDoCanalNaCategoria(itens, bloco.canal, categoria), total));
      }
      const referencias = subtotaisDasCategorias.map((numero) => `${COLUNA_TOTAL}${numero}`).join(',');
      linhas.push(linhaDeSoma(`Subtotal ${bloco.titulo}`, `SUM(${referencias})`, bloco.subtotal));
      somas.push(linhas.length);
    }
  } else {
    for (const { categoria, total } of lista.subtotais) {
      somas.push(categoriaComItens(categoria, itens.filter((candidato) => candidato.categoria === categoria), total));
    }
  }

  // Sem nenhum item, não há o que somar: o total é só o número 0, sem fórmula.
  if (somas.length === 0) {
    linhas.push(linhaDeSoma('TOTAL PREVISTO', '', 0));
  } else {
    const referenciasDoTotal = somas.map((numero) => `${COLUNA_TOTAL}${numero}`).join(',');
    linhas.push(linhaDeSoma('TOTAL PREVISTO', `SUM(${referenciasDoTotal})`, lista.totalPrevisto));
  }
  return { nome: 'Lista', larguras: LARGURAS_DA_LISTA, linhas };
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
  if (celula.formula !== undefined) return { value: celula.formula, type: 'Formula', ...estilo };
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

/** "A" para a coluna 0, "F" para a 5, "AA" para a 26. */
function letraDaColuna(indice: number): string {
  let letras = '';
  for (let resto = indice + 1; resto > 0; resto = Math.floor((resto - 1) / 26)) {
    letras = String.fromCharCode(65 + ((resto - 1) % 26)) + letras;
  }
  return letras;
}

/** O resultado de cada fórmula, por aba (na ordem do arquivo) e por endereço ("F12"). */
function resultadosDasFormulas(arquivo: ArquivoPlanilha): Map<string, number>[] {
  return arquivo.abas.map((aba) => {
    const resultados = new Map<string, number>();
    aba.linhas.forEach((linha, linhaIndice) => {
      linha.forEach((celula, colunaIndice) => {
        if (celula.formula !== undefined && typeof celula.valor === 'number') {
          resultados.set(`${letraDaColuna(colunaIndice)}${linhaIndice + 1}`, celula.valor);
        }
      });
    });
    return resultados;
  });
}

const CELULA_COM_FORMULA = /<c ([^>]*)><f>([\s\S]*?)<\/f><\/c>/g;

/**
 * A biblioteca grava só a fórmula, sem o resultado. Alguns visualizadores (prévia de arquivo no celular, leitores
 * simples) não calculam e mostrariam a célula vazia. Este complemento acrescenta o resultado, em <v>, a cada fórmula.
 */
export function complementoDeResultados(arquivo: ArquivoPlanilha): {
  files: { transform: { 'xl/worksheets/sheet{id}.xml': { transform: (xml: string, opcoes: unknown, propriedades: { sheetIndex: number }) => string } } };
} {
  const resultados = resultadosDasFormulas(arquivo);
  return {
    files: {
      transform: {
        'xl/worksheets/sheet{id}.xml': {
          transform: (xml, _opcoes, { sheetIndex }) =>
            xml.replace(CELULA_COM_FORMULA, (inteiro, atributos: string, formula: string) => {
              const endereco = /(?:^|\s)r="([A-Z]+\d+)"/.exec(atributos)?.[1];
              const resultado = endereco === undefined ? undefined : resultados[sheetIndex]?.get(endereco);
              return resultado === undefined ? inteiro : `<c ${atributos}><f>${formula}</f><v>${resultado}</v></c>`;
            }),
        },
      },
    },
  };
}

/** Grava o arquivo no navegador, sem Web Worker. */
export async function gerarBlobXlsx(arquivo: ArquivoPlanilha): Promise<Blob> {
  return writeXlsxFile(paraFolhasDaBiblioteca(arquivo), {
    worker: false,
    features: [complementoDeResultados(arquivo)],
  }).toBlob();
}
