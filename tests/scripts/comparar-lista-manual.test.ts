// SC-005: scripts/comparar-lista-manual.mjs compara a lista baixada do app com a lista que o comprador faz à mão.
// O script roda como um processo à parte (como no `npm run comparar`), e os testes leem a saída `--json`.
// Tudo é fictício: a lista do app vem das planilhas de exemplo, e as listas manuais são montadas aqui em uma pasta
// temporária, fora do repositório (a lista real do comprador nunca entra no repositório).

import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import escreverXlsx from 'write-excel-file/node';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { gerarLista, recalcularTotais } from '../../src/regras/lista';
import { lerEntradaDeExemplo } from '../apoio/fixture';
import { caminhoFixture, gravarPlanilhaEmBuffer, lerPlanilhaDoDisco } from '../apoio/xlsx-node';

// Cada execução abre um processo do Node e lê dois arquivos: com vários testes em paralelo, 5 s podem não bastar.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const executar = promisify(execFile);
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = fileURLToPath(new URL('../../scripts/comparar-lista-manual.mjs', import.meta.url));

interface Resultado {
  codigo: number;
  saida: string;
  erro: string;
}

async function rodar(...argumentos: string[]): Promise<Resultado> {
  try {
    const { stdout, stderr } = await executar(process.execPath, [SCRIPT, ...argumentos], { cwd: RAIZ });
    return { codigo: 0, saida: stdout, erro: stderr };
  } catch (falha) {
    const { code, stdout, stderr } = falha as { code?: number; stdout?: string; stderr?: string };
    return { codigo: typeof code === 'number' ? code : 1, saida: stdout ?? '', erro: stderr ?? '' };
  }
}

interface Linha {
  id: string;
  produto: string;
  sugerido: number;
  comprado: number;
  embalagem: number;
  diferenca: number;
  situacao: 'igual' | 'ate_uma_embalagem' | 'fora';
  multiplo?: 6 | 12;
}

interface RelatorioJson {
  arquivoDoApp: string;
  arquivoManual: string;
  abaManual: string;
  colunaDaQuantidade: string;
  percentualCompra: number;
  quantidades: {
    sugeridos: number;
    iguais: number;
    ateUmaEmbalagem: number;
    aceitos: number;
    percentualAceito: number;
    metaPercentual: number;
    atingiuMeta: boolean;
    todosOsItens: { total: number; aceitos: number; percentualAceito: number };
  };
  total: { app: number; manual: number; diferencaPercentual: number; limitePercentual: number; atingiuMeta: boolean };
  foraDaTolerancia: Linha[];
  compradosSemSugestao: Linha[];
  sugeridosNaoComprados: Linha[];
  multiplosPorUnidade: Linha[];
  avisos: string[];
}

async function compararJson(...argumentos: string[]): Promise<RelatorioJson> {
  const resultado = await rodar(...argumentos, '--json');
  expect(resultado.erro, 'stderr').toBe('');
  expect(resultado.codigo).toBe(0);
  return JSON.parse(resultado.saida) as RelatorioJson;
}

// ---------- A lista do app e as listas manuais, em uma pasta temporária ----------

const CABECALHO = [
  'Seleção',
  'ID produto',
  'Código Produto',
  'Descrição Produto',
  'Categoria produto',
  'Preço',
  'Código de barras',
  'Capacidade mola',
  'Mínimo crítico',
  'Nível de par',
  'Quant. atual',
  'Tipo do Produto',
];

type Quantidades = Record<string, number | string>;

let pasta = '';
let linhasDoEstoque: unknown[][] = [];
let totalDoApp = 0;
/** O relatório da semana parcial e o da semana em que o comprador comprou o mesmo que o app sugere. */
let principal: RelatorioJson;
let igualAoApp: RelatorioJson;

/** Grava uma lista manual: o relatório de estoque (como o comprador o recebe) mais a coluna da quantidade comprada. */
async function gravarManual(
  nome: string,
  quantidades: Quantidades,
  opcoes: { colunaDaQuantidade?: string; antes?: unknown[][]; depois?: unknown[][]; nomeDaAba?: string } = {},
): Promise<string> {
  const { colunaDaQuantidade = 'Un', antes = [], depois = [], nomeDaAba = 'Estoque' } = opcoes;
  const [cabecalho = [], ...dados] = linhasDoEstoque;
  const linhas = [
    ...antes,
    [...cabecalho, colunaDaQuantidade],
    ...dados.map((linha) => {
      const quantidade = quantidades[String(linha[1])];
      return [...linha, quantidade === undefined ? null : quantidade];
    }),
    ...depois,
  ];
  const caminho = join(pasta, nome);
  await escreverXlsx([{ sheet: nomeDaAba, data: linhas }] as unknown as Parameters<typeof escreverXlsx>[0]).toFile(caminho);
  return caminho;
}

// O que o app sugere por padrão (tests/fixtures/lista-esperada.json) e o que o comprador comprou, nesta semana fictícia:
//   iguais (9):                  1001 1002 1006 1007 1013 1018 1019 1030 1031
//   a até 1 embalagem (6):       1004 (24 em vez de 12, embalagem 12), 1005 (18 em vez de 12, embalagem 6),
//                                1008 (9 em vez de 8), 1010 (8 em vez de 9), e dois que o comprador não comprou, mas que
//                                valem só 1 embalagem: 1012 (12, embalagem 12) e 1016 (1 unidade)
//   fora da tolerância (8):      1009 (12 em vez de 8), 1011 (60 em vez de 24), 1027 (6 em vez de 13), 1029 (48 em vez de 33),
//                                e 1014, 1017, 1022 e 1033, que o comprador não comprou
//   comprados sem sugestão (3):  1024 ("5", escrito como texto), 1028 (12) e 1034 (6)
const COMPRADO_NA_SEMANA: Quantidades = {
  '1001': 24,
  '1002': 36,
  '1004': 24,
  '1005': 18,
  '1006': 24,
  '1007': 16,
  '1008': 9,
  '1009': 12,
  '1010': 8,
  '1011': 60,
  '1013': 7,
  '1018': 9,
  '1019': 2,
  '1024': '5',
  '1027': 6,
  '1028': 12,
  '1029': 48,
  '1030': 7,
  '1031': 5,
  '1034': 6,
};

// Os mesmos 23 itens e quantidades que o app sugere.
const IGUAL_AO_APP: Quantidades = {
  '1001': 24, '1002': 36, '1004': 12, '1005': 12, '1006': 24, '1007': 16, '1008': 8, '1009': 8, '1010': 9, '1011': 24,
  '1012': 12, '1013': 7, '1014': 2, '1016': 1, '1017': 3, '1018': 9, '1019': 2, '1022': 3, '1027': 13, '1029': 33,
  '1030': 7, '1031': 5, '1033': 9,
};

// Preço de venda (relatório de estoque) × quantidade comprada, sem o desconto de compra:
// 119,76 + 179,64 + 95,76 + 179,82 + 119,76 + 56 + 116,91 + 71,88 + 71,92 + 359,40 + 24,43 + 89,91 + 19,98 + 67,50
//   + 83,40 + 35,88 + 263,52 + 17,43 + 9,95 + 30 = 2.012,85. Com 33% de desconto: 2.012,85 × 0,67 = 1.348,6095.
const TOTAL_MANUAL_DA_SEMANA = 1348.6095;

beforeAll(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'comparar-lista-'));
  const entrada = await lerEntradaDeExemplo();
  const geradaPeloApp = gerarLista(entrada);
  totalDoApp = Math.round(geradaPeloApp.totalPrevisto * 100) / 100;
  const arquivo = montarArquivoLista(geradaPeloApp);
  await writeFile(join(pasta, arquivo.nomeArquivo), await gravarPlanilhaEmBuffer(arquivo));
  const estoque = await lerPlanilhaDoDisco(caminhoFixture('estoque-exemplo.xlsx'));
  linhasDoEstoque = estoque.abas[0]!.linhas as unknown[][];
  expect(linhasDoEstoque[0]).toEqual(CABECALHO);
  await gravarManual('manual-da-semana.xlsx', COMPRADO_NA_SEMANA);
  await gravarManual('manual-igual-ao-app.xlsx', IGUAL_AO_APP);
  principal = await compararJson(lista(), manual('manual-da-semana.xlsx'));
  igualAoApp = await compararJson(lista(), manual('manual-igual-ao-app.xlsx'));
});

// Para olhar as listas fictícias geradas aqui: MANTER_PASTA=1 npx vitest run tests/scripts (a pasta fica no temporário do sistema).
afterAll(async () => {
  if (!pasta) return;
  if (process.env['MANTER_PASTA']) console.log(`Pasta mantida: ${pasta}`);
  else await rm(pasta, { recursive: true, force: true });
});

const lista = () => join(pasta, 'lista-compras-2026-12-20.xlsx');
const manual = (nome: string) => join(pasta, nome);

// ---------- As metas da SC-005 ----------

describe('SC-005: quantidades iguais ou a até 1 embalagem da lista manual', () => {
  it('conta os itens iguais, os a até 1 embalagem e os fora da tolerância', () => {
    const r = principal;
    expect(r.quantidades).toMatchObject({ sugeridos: 23, iguais: 9, ateUmaEmbalagem: 6, aceitos: 15, metaPercentual: 80, atingiuMeta: false });
    expect(r.quantidades.percentualAceito).toBeCloseTo((15 / 23) * 100, 6);
    expect(r.foraDaTolerancia).toHaveLength(8);
  });

  it('a visão mais rígida inclui o que o comprador comprou e o app não sugeriu', () => {
    const r = principal;
    expect(r.quantidades.todosOsItens).toMatchObject({ total: 26, aceitos: 15 });
    expect(r.quantidades.todosOsItens.percentualAceito).toBeCloseTo((15 / 26) * 100, 6);
  });

  it('lista os itens fora da tolerância do maior para o menor desvio', () => {
    const r = principal;
    expect(r.foraDaTolerancia.map((item) => item.id)).toEqual(['1011', '1029', '1033', '1027', '1009', '1017', '1022', '1014']);
    expect(r.foraDaTolerancia[0]).toMatchObject({ id: '1011', sugerido: 24, comprado: 60, embalagem: 12, diferenca: -36, situacao: 'fora' });
    expect(r.foraDaTolerancia[7]).toMatchObject({ id: '1014', sugerido: 2, comprado: 0, embalagem: 1, diferenca: 2, situacao: 'fora' });
  });

  it('com a lista manual igual à do app, todos ficam iguais e as duas metas são atingidas', () => {
    const r = igualAoApp;
    expect(r.quantidades).toMatchObject({ sugeridos: 23, iguais: 23, ateUmaEmbalagem: 0, aceitos: 23, percentualAceito: 100, atingiuMeta: true });
    expect(r.quantidades.todosOsItens).toMatchObject({ total: 23, aceitos: 23, percentualAceito: 100 });
    expect(r.total.atingiuMeta).toBe(true);
    expect(Math.abs(r.total.diferencaPercentual)).toBeLessThan(0.01);
    expect(r.foraDaTolerancia).toEqual([]);
    expect(r.compradosSemSugestao).toEqual([]);
    expect(r.sugeridosNaoComprados).toEqual([]);
    expect(r.multiplosPorUnidade).toEqual([]);
  });

  it('a meta é de pelo menos 80%: exatamente 80% conta como atingida, e 75% não', async () => {
    // Uma lista do app com 20 itens (sem 1014, 1016 e 1017), e um comprador que concorda com 16 deles.
    const base = gerarLista(await lerEntradaDeExemplo());
    const itens = base.itens.filter((item) => !['1014', '1016', '1017'].includes(item.produtoId));
    const arquivo = montarArquivoLista({ ...base, itens, ...recalcularTotais(itens) });
    const vinte = join(pasta, 'lista-20-itens.xlsx');
    await writeFile(vinte, await gravarPlanilhaEmBuffer(arquivo));
    const concordo: Quantidades = { ...IGUAL_AO_APP };
    for (const id of ['1014', '1016', '1017']) delete concordo[id];
    const quatroFora = { ...concordo, '1009': 99, '1011': 99, '1027': 99, '1029': 99 };

    const oitenta = await compararJson(vinte, await gravarManual('manual-80.xlsx', quatroFora));
    expect(oitenta.quantidades).toMatchObject({ sugeridos: 20, aceitos: 16, percentualAceito: 80, atingiuMeta: true });

    const setentaECinco = await compararJson(vinte, await gravarManual('manual-75.xlsx', { ...quatroFora, '1033': 99 }));
    expect(setentaECinco.quantidades).toMatchObject({ sugeridos: 20, aceitos: 15, percentualAceito: 75, atingiuMeta: false });
  });
});

describe('SC-005: o TOTAL PREVISTO contra o total da lista manual', () => {
  it('o total manual usa o mesmo preço de compra do app: preço de venda × (1 − 33%)', () => {
    const r = principal;
    expect(r.percentualCompra).toBeCloseTo(0.33, 10);
    expect(r.total.app).toBeCloseTo(totalDoApp, 2);
    expect(r.total.app).toBeCloseTo(1209.24, 2);
    expect(r.total.manual).toBeCloseTo(TOTAL_MANUAL_DA_SEMANA, 4);
    expect(r.total.diferencaPercentual).toBeCloseTo(((1209.24 - TOTAL_MANUAL_DA_SEMANA) / TOTAL_MANUAL_DA_SEMANA) * 100, 4);
    expect(r.total.diferencaPercentual).toBeCloseTo(-10.334, 2);
    expect(r.total).toMatchObject({ limitePercentual: 15, atingiuMeta: true });
  });

  it('uma diferença acima de 15%, para mais ou para menos, não atinge a meta', async () => {
    // Só os dois itens mais caros do app: o total manual fica muito abaixo do TOTAL PREVISTO.
    const pouca = await gravarManual('manual-pouca-coisa.xlsx', { '1001': 24, '1002': 36 });
    const r = await compararJson(lista(), pouca);
    expect(r.total.diferencaPercentual).toBeGreaterThan(15);
    expect(r.total.atingiuMeta).toBe(false);
    // E o contrário: o comprador comprou muito mais do que o app sugere.
    const muita = await gravarManual('manual-muita-coisa.xlsx', { '1011': 400, '1029': 400, '1001': 400 });
    const m = await compararJson(lista(), muita);
    expect(m.total.diferencaPercentual).toBeLessThan(-15);
    expect(m.total.atingiuMeta).toBe(false);
  });

  it('--percentual-compra muda o desconto: 0,30 e 30 (pontos percentuais) dão o mesmo resultado', async () => {
    const decimal = await compararJson(lista(), manual('manual-da-semana.xlsx'), '--percentual-compra', '0,30');
    const pontos = await compararJson(lista(), manual('manual-da-semana.xlsx'), '--percentual-compra', '30');
    expect(decimal.percentualCompra).toBeCloseTo(0.3, 10);
    expect(pontos.percentualCompra).toBeCloseTo(0.3, 10);
    expect(decimal.total.manual).toBeCloseTo(2012.85 * 0.7, 4);
    expect(pontos.total.manual).toBeCloseTo(decimal.total.manual, 10);
  });
});

describe('SC-005: o que o comprador deve conferir', () => {
  it('lista o que o comprador comprou e o app não sugeriu, com o número lido do texto', () => {
    const r = principal;
    expect(r.compradosSemSugestao.map((item) => [item.id, item.comprado])).toEqual([
      ['1024', 5],
      ['1028', 12],
      ['1034', 6],
    ]);
    expect(r.compradosSemSugestao.every((item) => item.sugerido === 0)).toBe(true);
  });

  it('lista o que o app sugeriu e o comprador não comprou', () => {
    const r = principal;
    expect(r.sugeridosNaoComprados.map((item) => item.id)).toEqual(['1012', '1014', '1016', '1017', '1022', '1033']);
  });

  it('aponta os múltiplos de 6 ou 12 em que o app comprou por unidade (D-07)', () => {
    const r = principal;
    expect(r.multiplosPorUnidade.map((item) => [item.id, item.comprado, item.multiplo])).toEqual([
      ['1009', 12, 12],
      ['1027', 6, 6],
      ['1029', 48, 12],
    ]);
    // O 1011 também foi comprado em múltiplo de 12 (60), mas o app já compra por embalagem de 12.
    expect(r.multiplosPorUnidade.some((item) => item.id === '1011')).toBe(false);
    // O 1030 (7 unidades) e os demais não são múltiplos de 6.
    expect(r.multiplosPorUnidade.every((item) => item.embalagem === 1 && item.sugerido > 0)).toBe(true);
  });
});

// ---------- Como o script lê a lista manual ----------

describe('SC-005: a leitura da lista manual', () => {
  it('acha a coluna da quantidade pelo nome "Un" e informa qual usou', () => {
    const r = principal;
    expect(r.colunaDaQuantidade).toBe('Un');
    expect(r.abaManual).toBe('Estoque');
    expect(r.arquivoDoApp).toBe('lista-compras-2026-12-20.xlsx');
    expect(r.arquivoManual).toBe('manual-da-semana.xlsx');
  });

  it('com outro nome de coluna, pede --coluna; com --coluna, aceita o nome ou a letra', async () => {
    const caminho = await gravarManual('manual-outra-coluna.xlsx', COMPRADO_NA_SEMANA, { colunaDaQuantidade: 'Meu pedido' });
    const semOpcao = await rodar(lista(), caminho);
    expect(semOpcao.codigo).toBe(1);
    expect(semOpcao.erro).toContain('--coluna');
    expect(semOpcao.erro).toContain('Meu pedido');

    const referencia = principal;
    const porNome = await compararJson(lista(), caminho, '--coluna', 'Meu pedido');
    const porLetra = await compararJson(lista(), caminho, '--coluna', 'M');
    const porNumero = await compararJson(lista(), caminho, '--coluna', '13');
    for (const r of [porNome, porLetra, porNumero]) {
      expect(r.quantidades).toEqual(referencia.quantidades);
      expect(r.total.manual).toBeCloseTo(referencia.total.manual, 10);
    }
    expect(porNome.colunaDaQuantidade).toBe('Meu pedido');
    expect(porLetra.colunaDaQuantidade).toBe('Meu pedido');
  });

  it('recusa --coluna que não existe, mostrando as colunas que a lista manual tem', async () => {
    const r = await rodar(lista(), manual('manual-da-semana.xlsx'), '--coluna', 'Inexistente');
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('Inexistente');
    expect(r.erro).toContain('ID produto');
  });

  it('acha o cabeçalho mesmo com linhas de título acima dele', async () => {
    const caminho = await gravarManual('manual-com-titulo.xlsx', COMPRADO_NA_SEMANA, {
      antes: [['Lista de compras da semana'], [], ['Gerada em 20/12/2026']],
    });
    const r = await compararJson(lista(), caminho);
    expect(r.quantidades.aceitos).toBe(15);
    expect(r.total.manual).toBeCloseTo(TOTAL_MANUAL_DA_SEMANA, 4);
  });

  it('o ID repetido soma as quantidades e vira um aviso', async () => {
    const repetido: (string | number | null)[] = CABECALHO.map(() => null);
    repetido[1] = 1001;
    repetido[3] = 'REFRIG. MARCAF COLA LATA 350ML';
    repetido[5] = 4.99;
    // 1001 aparece duas vezes: 12 + 12 = 24, igual ao que o app sugere.
    const caminho = await gravarManual('manual-repetido.xlsx', { ...COMPRADO_NA_SEMANA, '1001': 12 }, { depois: [[...repetido, 12]] });
    const r = await compararJson(lista(), caminho);
    expect(r.quantidades.iguais).toBe(9);
    expect(r.avisos.join('\n')).toMatch(/1001/);
    expect(r.avisos.join('\n')).toMatch(/repetid/i);
  });

  it('ignora o texto que não é número na coluna da quantidade e avisa', async () => {
    const caminho = await gravarManual('manual-texto.xlsx', { ...COMPRADO_NA_SEMANA, '1001': 'duas caixas', '1002': '36' });
    const r = await compararJson(lista(), caminho);
    // O 1001 deixa de ser igual (virou 0, e o app sugere 24); o 1002 em texto vale 36.
    expect(r.quantidades.iguais).toBe(8);
    expect(r.avisos.join('\n')).toContain('duas caixas');
    expect(r.avisos.join('\n')).toContain('1001');
  });

  it('a aba pode ser escolhida com --aba', async () => {
    const caminho = await gravarManual('manual-outra-aba.xlsx', COMPRADO_NA_SEMANA, { nomeDaAba: 'Semana 51' });
    const r = await compararJson(lista(), caminho, '--aba', 'Semana 51');
    expect(r.abaManual).toBe('Semana 51');
    expect(r.quantidades.aceitos).toBe(15);
    const errada = await rodar(lista(), caminho, '--aba', 'Outra');
    expect(errada.codigo).toBe(1);
    expect(errada.erro).toContain('Semana 51');
  });
});

describe('SC-005: o aviso de itens editados no app', () => {
  it('a comparação usa o Sugerido; o aviso diz quando o comprador editou a lista no app', async () => {
    const entrada = await lerEntradaDeExemplo();
    const base = gerarLista(entrada);
    // Edita a quantidade de um item e baixa o arquivo.
    const editada = {
      ...base,
      itens: base.itens.map((item) => (item.produtoId === '1001' ? { ...item, quantidadeRevisada: 12 } : item)),
    };
    const arquivo = montarArquivoLista(editada);
    const caminho = join(pasta, 'lista-editada.xlsx');
    await writeFile(caminho, await gravarPlanilhaEmBuffer(arquivo));
    const r = await compararJson(caminho, manual('manual-igual-ao-app.xlsx'));
    expect(r.quantidades.iguais).toBe(23);
    expect(r.avisos.join('\n')).toMatch(/1 item foi editado no app/);
    // Sem edições, não há aviso.
    expect(principal.avisos.join('\n')).not.toMatch(/editado/);
  });
});

// ---------- O relatório em texto ----------

describe('SC-005: o relatório em português', () => {
  it('mostra as duas metas, os números e as seções, com vírgula nos decimais', async () => {
    const r = await rodar(lista(), manual('manual-da-semana.xlsx'));
    expect(r.codigo).toBe(0);
    expect(r.erro).toBe('');
    const texto = r.saida;
    expect(texto).toContain('lista-compras-2026-12-20.xlsx');
    expect(texto).toContain('manual-da-semana.xlsx');
    expect(texto).toContain('coluna "Un"');
    expect(texto).toMatch(/15 de 23 = 65,2%/);
    expect(texto).toMatch(/abaixo da meta de 80%/);
    expect(texto).toContain('R$ 1.209,24');
    expect(texto).toContain('R$ 1.348,61');
    expect(texto).toMatch(/-10,3%/);
    expect(texto).toMatch(/dentro da meta de ±15%/);
    expect(texto).toMatch(/múltiplos de 6 ou 12/);
    expect(texto).toContain('Configurações');
    for (const id of ['1011', '1029', '1028', '1034', '1009', '1027']) expect(texto).toContain(id);
  });

  it('com tudo certo, diz que as duas metas foram atingidas', async () => {
    const r = await rodar(lista(), manual('manual-igual-ao-app.xlsx'));
    expect(r.saida).toMatch(/23 de 23 = 100,0%/);
    expect(r.saida).toMatch(/atingiu a meta de 80%/);
    expect(r.saida).toMatch(/dentro da meta de ±15%/);
    expect(r.saida).not.toMatch(/múltiplos de 6 ou 12/);
  });

  it('--max limita quantos itens cada seção mostra, e diz quantos ficaram de fora', async () => {
    const r = await rodar(lista(), manual('manual-da-semana.xlsx'), '--max', '2');
    // Dos 8 itens fora da tolerância, só os 2 de maior desvio aparecem; os outros 6 ficam num "e mais 6 itens".
    expect(r.saida).toMatch(/e mais 6 itens/);
    expect(r.saida).toContain('1011');
    expect(r.saida).toContain('1029');
    expect(r.saida).not.toContain('1033');
    expect(r.saida).not.toContain('1022');
  });

  it('--ajuda mostra o uso e não precisa de arquivos', async () => {
    const r = await rodar('--ajuda');
    expect(r.codigo).toBe(0);
    expect(r.saida).toContain('npm run comparar');
    expect(r.saida).toContain('--coluna');
    expect(r.saida).toContain('--percentual-compra');
  });
});

// ---------- Erros ----------

describe('SC-005: erros em português', () => {
  it('sem os dois arquivos, mostra o uso', async () => {
    const r = await rodar(lista());
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('npm run comparar');
  });

  it('recusa o arquivo de trava do Excel (~$), o que não é .xlsx e o que não existe', async () => {
    const trava = join(pasta, '~$manual.xlsx');
    await writeFile(trava, 'x');
    const csv = join(pasta, 'manual.csv');
    await writeFile(csv, 'ID produto;Un\n1001;24\n');
    const aTrava = await rodar(lista(), trava);
    expect(aTrava.codigo).toBe(1);
    expect(aTrava.erro).toContain('trava');
    const oCsv = await rodar(lista(), csv);
    expect(oCsv.codigo).toBe(1);
    expect(oCsv.erro).toContain('.xlsx');
    const inexistente = await rodar(lista(), join(pasta, 'nao-existe.xlsx'));
    expect(inexistente.codigo).toBe(1);
    expect(inexistente.erro).toContain('nao-existe.xlsx');
  });

  it('recusa a lista do app trocada com a manual, nos dois sentidos', async () => {
    const trocada = await rodar(manual('manual-da-semana.xlsx'), manual('manual-da-semana.xlsx'));
    expect(trocada.codigo).toBe(1);
    expect(trocada.erro).toContain('Detalhe');
    const outra = await rodar(lista(), lista());
    expect(outra.codigo).toBe(1);
    expect(outra.erro).toContain('lista baixada do app');
  });

  it('recusa a lista manual sem a coluna Preço, que é necessária para o total', async () => {
    const [cabecalho = [], ...dados] = linhasDoEstoque;
    const semPreco = [cabecalho.filter((_, i) => i !== 5), ...dados.map((linha) => linha.filter((_, i) => i !== 5))];
    const caminho = join(pasta, 'manual-sem-preco.xlsx');
    await escreverXlsx([{ sheet: 'Estoque', data: semPreco.map((linha, i) => (i === 0 ? [...linha, 'Un'] : [...linha, 1])) }] as unknown as Parameters<typeof escreverXlsx>[0]).toFile(caminho);
    const r = await rodar(lista(), caminho);
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('Preço');
  });

  it('recusa --percentual-compra fora de 0 a 100', async () => {
    const r = await rodar(lista(), manual('manual-da-semana.xlsx'), '--percentual-compra', '150');
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('--percentual-compra');
  });

  it('recusa uma opção que não existe', async () => {
    const r = await rodar(lista(), manual('manual-da-semana.xlsx'), '--xyz');
    expect(r.codigo).toBe(1);
    expect(r.erro).toContain('--xyz');
  });
});

// ---------- Dados reais ficam fora do repositório ----------

describe('SC-005: não grava nada dentro do repositório', () => {
  it('depois de rodar, a raiz do repositório e a pasta scripts têm os mesmos arquivos', async () => {
    const listar = async () => [...(await readdir(RAIZ)).sort(), '--', ...(await readdir(join(RAIZ, 'scripts'))).sort()];
    const antes = await listar();
    await rodar(lista(), manual('manual-da-semana.xlsx'));
    await rodar(lista(), manual('manual-da-semana.xlsx'), '--json');
    await rodar(lista(), manual('manual-da-semana.xlsx'), '--coluna', 'Inexistente');
    expect(await listar()).toEqual(antes);
  });

  it('nas execuções normais não há aviso de arquivo dentro do repositório (as listas estão na pasta temporária)', () => {
    expect(principal.avisos.join('\n')).not.toMatch(/repositório/);
  });
});
