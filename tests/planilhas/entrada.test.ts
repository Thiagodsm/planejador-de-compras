import { describe, expect, it } from 'vitest';
import { lerNumero } from '../../src/planilhas/celulas';
import { converterEstoque, converterVendas } from '../../src/planilhas/converter';
import { planilhaDeAbas, reconhecerRelatorio } from '../../src/planilhas/ler';
import { categoriasDoEstoque, produtosDoEstoque, validarEntrada } from '../../src/planilhas/validar';
import type { EntradaBruta } from '../../src/planilhas/validar';
import type { ArquivoEnviado } from '../../src/ui/estado';
import { caminhoFixture, lerPlanilhaDoDisco } from '../apoio/xlsx-node';

async function arquivo(...partes: string[]): Promise<ArquivoEnviado> {
  const planilha = await lerPlanilhaDoDisco(caminhoFixture(...partes));
  return { nomeArquivo: planilha.nomeArquivo, planilha };
}

function bruta(arquivos: ArquivoEnviado[], extras: Partial<EntradaBruta> = {}): EntradaBruta {
  return { arquivos, inicio: '2026-10-10', fim: '2026-12-18', ajuste: [], ...extras };
}

describe('FR-002: reconhecimento pelo conteúdo', () => {
  it('reconhece estoque e vendas, em qualquer ordem, nome de arquivo ou de aba', async () => {
    const estoque = await arquivo('estoque-exemplo.xlsx');
    const vendas = await arquivo('vendas-exemplo.xlsx');
    const renomeado = (a: ArquivoEnviado, nome: string, aba: string): ArquivoEnviado => ({
      nomeArquivo: nome,
      planilha: { nomeArquivo: nome, abas: a.planilha!.abas.map((x) => ({ ...x, nome: aba })) },
    });
    const resultado = validarEntrada(
      bruta([renomeado(vendas, 'xyz.xlsx', 'Planilha1'), renomeado(estoque, 'qualquer coisa.xlsx', 'Aba A')]),
    );
    expect(resultado.erros).toEqual([]);
    expect(resultado.dados?.produtos).toHaveLength(34);
  });

  it('compara os nomes de coluna sem diferença de maiúsculas, acentos e espaços', () => {
    const planilha = planilhaDeAbas('r.xlsx', [
      { sheet: 'x', data: [['  id PRODUTO ', 'NIVEL  de par', 'quant.  ATUAL'], [1, 5, 2]] },
    ]);
    const reconhecido = reconhecerRelatorio(planilha);
    expect('tipo' in reconhecido && reconhecido.tipo).toBe('estoque');
  });

  it('usa a primeira linha não vazia como cabeçalho', () => {
    const planilha = planilhaDeAbas('r.xlsx', [
      { sheet: 'x', data: [[null, null], ['ID', 'Qtd. vendida'], [1, 5]] },
    ]);
    const reconhecido = reconhecerRelatorio(planilha);
    expect('tipo' in reconhecido && reconhecido.tipo).toBe('vendas');
    expect('tipo' in reconhecido && reconhecido.linhaCabecalho).toBe(2);
  });
});

describe('FR-003 e SC-006: erros em português, com arquivo, aba, coluna ou linha', () => {
  it('arquivo de trava do Excel (~$)', () => {
    const resultado = validarEntrada(bruta([{ nomeArquivo: '~$Relatório_estoque.xlsx' }]));
    expect(resultado.erros[0]).toBe(
      'O arquivo "~$Relatório_estoque.xlsx" é um arquivo temporário do Excel. Feche a planilha no Excel e envie o arquivo original.',
    );
    expect(resultado.dados).toBeUndefined();
  });

  it('arquivo que não é .xlsx', () => {
    const resultado = validarEntrada(bruta([{ nomeArquivo: 'estoque.csv' }]));
    expect(resultado.erros[0]).toBe('O arquivo "estoque.csv" não é uma planilha Excel (.xlsx).');
  });

  it('arquivo .xlsx que não abriu', () => {
    const resultado = validarEntrada(bruta([{ nomeArquivo: 'quebrado.xlsx', erroLeitura: 'zip inválido' }]));
    expect(resultado.erros[0]).toBe('Não consegui abrir o arquivo "quebrado.xlsx". Confira se é uma planilha Excel (.xlsx) sem senha.');
  });

  it('planilha desconhecida', async () => {
    const resultado = validarEntrada(bruta([await arquivo('erros', 'planilha-desconhecida.xlsx')]));
    expect(resultado.erros).toContain(
      'Não encontrei um relatório de estoque nem de vendas em "planilha-desconhecida.xlsx". O de estoque precisa das colunas ID produto, Nível de par e Quant. atual. O de vendas precisa das colunas ID e Qtd. vendida.',
    );
  });

  it('falta o relatório de vendas', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx')]));
    expect(resultado.erros).toEqual(['Falta o relatório de vendas.']);
  });

  it('falta o relatório de estoque', async () => {
    const resultado = validarEntrada(bruta([await arquivo('vendas-exemplo.xlsx')]));
    expect(resultado.erros).toEqual(['Falta o relatório de estoque.']);
  });

  it('dois relatórios do mesmo tipo', async () => {
    const e1 = await arquivo('estoque-exemplo.xlsx');
    const e2 = await arquivo('estoque-exemplo.xlsx');
    const resultado = validarEntrada(bruta([e1, e2]));
    expect(resultado.erros).toEqual([
      'Os dois arquivos são relatórios de estoque. Envie um relatório de estoque e um de vendas.',
    ]);
  });

  it('coluna obrigatória faltando: arquivo, aba e coluna', async () => {
    const resultado = validarEntrada(
      bruta([await arquivo('erros', 'estoque-sem-nivel-de-par.xlsx'), await arquivo('vendas-exemplo.xlsx')]),
    );
    expect(resultado.erros).toEqual([
      'No arquivo "estoque-sem-nivel-de-par.xlsx", aba "Estoque", falta a coluna "Nível de par".',
    ]);
    expect(resultado.dados).toBeUndefined();
  });

  it('texto que não é número: arquivo, aba, linha e coluna', async () => {
    const resultado = validarEntrada(
      bruta([await arquivo('erros', 'estoque-texto-na-quantidade.xlsx'), await arquivo('vendas-exemplo.xlsx')]),
    );
    expect(resultado.erros).toEqual([
      'No arquivo "estoque-texto-na-quantidade.xlsx", aba "Estoque", linha 12: "abc" na coluna "Quant. atual" não é um número.',
    ]);
  });

  it('ID repetido no estoque: as linhas dos dois', async () => {
    const resultado = validarEntrada(
      bruta([await arquivo('erros', 'estoque-id-repetido.xlsx'), await arquivo('vendas-exemplo.xlsx')]),
    );
    expect(resultado.erros).toEqual([
      'No arquivo "estoque-id-repetido.xlsx", aba "Estoque", o ID produto 1013 aparece nas linhas 14 e 37.',
    ]);
  });

  it('período sem datas', async () => {
    const lidos = [await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')];
    expect(validarEntrada(bruta(lidos, { inicio: '', fim: '' })).erros).toEqual([
      'Informe a data de início e a de fim das vendas.',
    ]);
    expect(validarEntrada(bruta(lidos, { inicio: '2026-10-10', fim: '' })).erros).toEqual([
      'Informe a data de início e a de fim das vendas.',
    ]);
  });

  it('fim antes do início', async () => {
    const lidos = [await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')];
    const resultado = validarEntrada(bruta(lidos, { inicio: '2026-12-21', fim: '2026-12-01' }));
    expect(resultado.erros).toEqual(['A data de fim (01/12/2026) vem antes da data de início (21/12/2026).']);
  });

  it.each([
    ['', 'O ajuste da semana para "Bebidas" precisa ser um número maior que zero.'],
    ['0', 'O ajuste da semana para "Bebidas" precisa ser um número maior que zero.'],
    ['-10', 'O ajuste da semana para "Bebidas" precisa ser um número maior que zero.'],
    ['abc', 'O ajuste da semana para "Bebidas" precisa ser um número maior que zero.'],
  ])('ajuste da semana inválido (%j)', async (percentual, mensagem) => {
    const lidos = [await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')];
    const resultado = validarEntrada(bruta(lidos, { ajuste: [{ categoria: 'Bebidas', percentual }] }));
    expect(resultado.erros).toEqual([mensagem]);
    expect(resultado.dados).toBeUndefined();
  });

  it('ajuste da semana válido: 30, "30%" e "30,5"', async () => {
    const lidos = [await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')];
    const resultado = validarEntrada(
      bruta(lidos, {
        ajuste: [
          { categoria: 'Bebidas', percentual: '30' },
          { categoria: 'Doces', percentual: '10%' },
          { categoria: 'Higiene', percentual: '5,5' },
          { categoria: '', percentual: '' },
        ],
      }),
    );
    expect(resultado.erros).toEqual([]);
    expect(resultado.dados?.ajusteSemana).toEqual({ percentuais: { Bebidas: 30, Doces: 10, Higiene: 5.5 } });
  });

  it('período curto gera aviso e a lista é gerada mesmo assim', async () => {
    const lidos = [await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')];
    const resultado = validarEntrada(bruta(lidos, { inicio: '2026-12-01', fim: '2026-12-20' }));
    expect(resultado.erros).toEqual([]);
    expect(resultado.avisos).toEqual([
      'O período tem 20 dias. Com menos de 4 semanas, a venda semanal fica menos confiável.',
    ]);
    expect(resultado.dados?.periodo).toEqual({ inicio: '2026-12-01', fim: '2026-12-20', dias: 20 });
  });
});

describe('FR-005 a FR-007: conversão das linhas em produtos e vendas', () => {
  it('lê o estoque de exemplo: 34 produtos, sem a linha em branco', async () => {
    const resultado = validarEntrada(
      bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]),
    );
    expect(resultado.erros).toEqual([]);
    expect(resultado.avisos).toEqual([]);
    const produtos = resultado.dados!.produtos;
    expect(produtos).toHaveLength(34);
    const porId = new Map(produtos.map((p) => [p.id, p]));
    expect(porId.get('1001')).toMatchObject({ descricao: 'REFRIG. MARCAF COLA LATA 350ML', categoria: 'Bebidas', preco: 4.99, par: 60, atual: 23, linha: 2 });
    expect(porId.get('1018')?.linha).toBe(20); // depois da linha em branco (19)
  });

  it('espaços repetidos viram um e os das pontas saem', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    expect(resultado.dados!.produtos.find((p) => p.id === '1011')?.descricao).toBe('CERVEJA MARCAC LATA 350ML');
  });

  it('FR-006: categorias normalizadas', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    const categoria = (id: string) => resultado.dados!.produtos.find((p) => p.id === id)?.categoria;
    expect(categoria('1014')).toBe('Mercearia'); // "mercearia" vira a grafia da primeira ocorrência
    expect(categoria('1030')).toBe('Sem categoria'); // vazia
    expect(categoria('1031')).toBe('Sem categoria'); // "Sem Categoria"
  });

  it('preço como texto "3,99" vira 3,99, e preço vazio vira 0', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    expect(resultado.dados!.produtos.find((p) => p.id === '1004')?.preco).toBe(3.99);
    expect(resultado.dados!.produtos.find((p) => p.id === '1032')?.preco).toBe(0);
  });

  it('FR-005: vendas do mesmo ID são somadas, e a venda fora do planograma é mantida', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    const vendas = new Map(resultado.dados!.vendas.map((v) => [v.id, v]));
    expect(vendas.get('1001')?.vendido).toBe(175);
    expect(vendas.get('9001')).toMatchObject({ vendido: 15, descricao: 'SALGADINHO MARCAV 50G', categoria: 'Salgadinhos' });
    expect(vendas.has('1020')).toBe(false); // produto sem linha de vendas: o motor trata como 0
  });

  it('FR-007: "Preço de referência" e "Mínimo crítico" nunca são usados', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    const produto = resultado.dados!.produtos.find((p) => p.id === '1028')!;
    expect(Object.keys(produto).sort()).toEqual(['atual', 'categoria', 'descricao', 'id', 'linha', 'par', 'preco']);
  });

  it('estoque negativo é mantido na leitura (o motor trata como 0 e sinaliza)', async () => {
    const resultado = validarEntrada(bruta([await arquivo('estoque-exemplo.xlsx'), await arquivo('vendas-exemplo.xlsx')]));
    expect(resultado.dados!.produtos.find((p) => p.id === '1033')?.atual).toBe(-2);
  });

  it('conversão direta de estoque e vendas a partir de linhas', () => {
    const colunas = { 'ID PRODUTO': 0, 'DESCRICAO PRODUTO': 1, 'CATEGORIA PRODUTO': 2, PRECO: 3, 'NIVEL DE PAR': 4, 'QUANT. ATUAL': 5 };
    const estoque = converterEstoque(
      [['A1', 'Café ', 'Mercearia', '1.234,56', 5, null], [null, null, null, null, null, null], [' A2 ', 'Leite', '', 3, '2', 1]],
      colunas,
      2,
      'r.xlsx',
      'Aba',
    );
    expect(estoque.erros).toEqual([]);
    expect(estoque.produtos.map((p) => [p.id, p.descricao, p.preco, p.par, p.atual, p.linha])).toEqual([
      ['A1', 'Café', 1234.56, 5, 0, 2],
      ['A2', 'Leite', 3, 2, 1, 4],
    ]);
    const vendas = converterVendas([[1, 3], [1, 2], ['', 4]], { ID: 0, 'QTD. VENDIDA': 1 }, 2, 'v.xlsx', 'Aba');
    expect(vendas.vendas).toEqual([{ id: '1', vendido: 5 }]);
    expect(vendas.semId).toBe(1);
  });
});

describe('produtosDoEstoque e categoriasDoEstoque: o planograma antes de gerar a lista', () => {
  it('traz os 34 produtos do relatório de estoque, mesmo com o de vendas junto, em qualquer ordem', async () => {
    const estoque = await arquivo('estoque-exemplo.xlsx');
    const vendas = await arquivo('vendas-exemplo.xlsx');
    expect(produtosDoEstoque([vendas, estoque])).toHaveLength(34);
    const energetico = produtosDoEstoque([estoque]).find((produto) => produto.id === '1008');
    expect(energetico).toMatchObject({ descricao: 'ENERGETICO MARCAM 473ML', categoria: 'Bebidas', par: 12, atual: 1 });
  });

  it('sem relatório de estoque, com arquivo que não abre ou com coluna faltando, não traz nada', async () => {
    const vendas = await arquivo('vendas-exemplo.xlsx');
    expect(produtosDoEstoque([])).toEqual([]);
    expect(produtosDoEstoque([vendas])).toEqual([]);
    expect(produtosDoEstoque([{ nomeArquivo: 'quebrado.xlsx' }])).toEqual([]);
    const semPreco = planilhaDeAbas('estoque.xlsx', [
      { sheet: 'Estoque', data: [['ID Produto', 'Nível de par', 'Quant. atual'], [1, 5, 2]] },
    ]);
    expect(produtosDoEstoque([{ nomeArquivo: 'estoque.xlsx', planilha: semPreco }])).toEqual([]);
  });

  it('as categorias saem em ordem alfabética, sem repetir', async () => {
    const estoque = await arquivo('estoque-exemplo.xlsx');
    const categorias = categoriasDoEstoque([estoque]);
    expect(categorias).toEqual([...categorias].sort((a, b) => a.localeCompare(b, 'pt-BR')));
    expect(new Set(categorias).size).toBe(categorias.length);
    expect(categorias).toContain('Bebidas');
    expect(categoriasDoEstoque([])).toEqual([]);
  });
});

describe('D-08 item 9: números em texto, com vírgula ou ponto', () => {
  it.each([
    ['3,99', 3.99],
    ['3.99', 3.99],
    ['1.234,56', 1234.56],
    ['1234,56', 1234.56],
    ['1234.56', 1234.56],
    ['R$ 12,50', 12.5],
    ['  7 ', 7],
    [7, 7],
    [0, 0],
  ])('lerNumero(%j) → %j', (entradaTexto, esperado) => {
    expect(lerNumero(entradaTexto)).toBe(esperado);
  });

  it('vazio vira nulo e texto inválido vira NaN', () => {
    expect(lerNumero(null)).toBeNull();
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('  ')).toBeNull();
    expect(Number.isNaN(lerNumero('abc'))).toBe(true);
    expect(Number.isNaN(lerNumero(true))).toBe(true);
  });
});
