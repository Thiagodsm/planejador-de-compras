// FR-023: a lista da semana anterior pode ser a que o sistema lembra ou um arquivo `lista-compras-*.xlsx`
// que o comprador reenvia. O arquivo é lido pela aba "Detalhe", que traz o ID do produto.

import { describe, expect, it } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { lerListaAnterior } from '../../src/planilhas/ler';
import { lerListaAnteriorEnviada } from '../../src/planilhas/validar';
import { aplicarRevisoes, gerarLista, revisarQuantidade } from '../../src/regras/lista';
import type { PlanilhaLida } from '../../src/regras/tipos';
import { entrada, produto } from '../apoio/entradas';
import { gravarPlanilhaEmBuffer, lerPlanilhaDeBuffer } from '../apoio/xlsx-node';

const COCA = produto('1001', 'REFRIG. MARCAF COLA LATA 350ML', 'Bebidas', 4.99, 60, 23);
const LEITE = produto('1029', 'LEITE INTEGRAL MARCAL 1L', 'Frios e Laticínios', 5.49, 40, 5);
const DETERGENTE = produto('1030', 'DETERGENTE MARCAN 500ML', 'Limpeza', 2.49, 12, 2);
const CAFE = produto('2001', 'CAFE TORRADO 500G', 'Mercearia', 18.9, 30, 20); // não precisa de compra
const VENDAS = { '1001': 175, '1029': 110, '1030': 30, '2001': 5 };

/** Grava a lista num .xlsx e lê de volta, como o comprador faria ao reenviar o arquivo. */
async function relerArquivo(lista: ReturnType<typeof gerarLista>, nomeArquivo?: string): Promise<PlanilhaLida> {
  const arquivo = montarArquivoLista(lista);
  const buffer = await gravarPlanilhaEmBuffer(arquivo);
  return lerPlanilhaDeBuffer(buffer, nomeArquivo ?? arquivo.nomeArquivo);
}

function listaDeExemplo(data = '2026-12-13') {
  return gerarLista(entrada([COCA, LEITE, DETERGENTE, CAFE], VENDAS, { data }));
}

describe('lerListaAnterior: um arquivo gerado pelo app', () => {
  it('gera uma UltimaLista só com as linhas de Revisado maior que 0 (FR-023)', async () => {
    const lista = revisarQuantidade(listaDeExemplo(), '1030', 0); // o comprador zerou o detergente
    const resultado = lerListaAnterior(await relerArquivo(lista));
    expect(resultado).toEqual({
      ultimaLista: {
        geradaEm: '2026-12-13',
        itens: [
          { produtoId: '1001', descricao: 'REFRIG. MARCAF COLA LATA 350ML', quantidade: 24 },
          { produtoId: '1029', descricao: 'LEITE INTEGRAL MARCAL 1L', quantidade: 28 },
        ],
      },
    });
  });

  it('usa a quantidade revisada, e não a sugerida', async () => {
    const lista = revisarQuantidade(listaDeExemplo(), '1001', 36);
    const resultado = lerListaAnterior(await relerArquivo(lista));
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens.find((item) => item.produtoId === '1001')?.quantidade).toBe(36);
  });

  it('um item incluído pelo comprador também conta', async () => {
    const dados = entrada([COCA, LEITE, DETERGENTE, CAFE], VENDAS, { data: '2026-12-13' });
    const lista = aplicarRevisoes(gerarLista(dados), dados, {}, { '2001': 6 });
    const resultado = lerListaAnterior(await relerArquivo(lista));
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens.find((item) => item.produtoId === '2001')).toEqual({
      produtoId: '2001',
      descricao: 'CAFE TORRADO 500G',
      quantidade: 6,
    });
  });

  it('um item que aguardava confirmação (RC-11) não entra: ele não estava na lista', async () => {
    const zerado = produto('1029', 'LEITE INTEGRAL MARCAL 1L', 'Frios e Laticínios', 5.49, 40, 0);
    const ultima = { geradaEm: '2026-12-06', itens: [{ produtoId: '1029', descricao: 'LEITE', quantidade: 33 }] };
    const lista = gerarLista(entrada([zerado], { '1029': 110 }, { data: '2026-12-13', ultimaLista: ultima }));
    const resultado = lerListaAnterior(await relerArquivo(lista));
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens).toEqual([]);
  });

  it('o ID sai como texto, mesmo quando a célula é número', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [
        {
          nome: 'Detalhe',
          linhas: [
            ['ID', 'Produto', 'Categoria', 'Atual', 'Par', 'Venda/sem', 'Sugerido', 'Revisado'],
            [1001, 'COLA', 'Bebidas', 1, 10, 5, 6, 6],
            ['  1002 ', 'GUARANA', 'Bebidas', 1, 10, 5, 6, 6],
          ],
        },
      ],
    };
    const resultado = lerListaAnterior(planilha);
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens.map((item) => item.produtoId)).toEqual(['1001', '1002']);
  });

  it('ignora linhas sem ID, com Revisado vazio, zero, negativo ou que não é número', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [
        {
          nome: 'Detalhe',
          linhas: [
            ['ID', 'Produto', 'Revisado'],
            ['1001', 'COLA', 12],
            ['1002', 'GUARANA', 0],
            ['1003', 'LARANJA', -4],
            ['1004', 'UVA', null],
            ['1005', 'LIMAO', 'abc'],
            [null, 'SEM ID', 5],
            ['', 'ID VAZIO', 5],
          ],
        },
      ],
    };
    const resultado = lerListaAnterior(planilha);
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens).toEqual([{ produtoId: '1001', descricao: 'COLA', quantidade: 12 }]);
  });

  it('um ID repetido tem as quantidades somadas', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [['ID', 'Produto', 'Revisado'], ['1001', 'COLA', 12], ['1001', 'COLA', 6]] }],
    };
    const resultado = lerListaAnterior(planilha);
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.itens).toEqual([{ produtoId: '1001', descricao: 'COLA', quantidade: 18 }]);
  });

  it('uma lista sem nenhum item com Revisado maior que 0 é válida, e vazia', async () => {
    const lista = revisarQuantidade(revisarQuantidade(revisarQuantidade(listaDeExemplo(), '1001', 0), '1029', 0), '1030', 0);
    const resultado = lerListaAnterior(await relerArquivo(lista));
    expect(resultado).toEqual({ ultimaLista: { geradaEm: '2026-12-13', itens: [] } });
  });
});

describe('lerListaAnterior: a data da lista', () => {
  it('vem da primeira linha da aba Lista, mesmo que o arquivo tenha sido renomeado', async () => {
    const resultado = lerListaAnterior(await relerArquivo(listaDeExemplo('2026-12-06'), 'copia de lista.xlsx'));
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.geradaEm).toBe('2026-12-06');
  });

  it('sem a aba Lista, vem do nome do arquivo lista-compras-AAAA-MM-DD.xlsx', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [['ID', 'Produto', 'Revisado'], ['1001', 'COLA', 12]] }],
    };
    const resultado = lerListaAnterior(planilha);
    if (!('ultimaLista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.ultimaLista.geradaEm).toBe('2026-12-13');
  });

  it('sem data no arquivo nem no nome, o arquivo é recusado', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'minha lista.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [['ID', 'Produto', 'Revisado'], ['1001', 'COLA', 12]] }],
    };
    expect(lerListaAnterior(planilha)).toEqual({
      erro: 'O arquivo "minha lista.xlsx" não parece uma lista gerada por este app: não encontrei a data da lista.',
    });
  });

  it('uma data impossível no nome do arquivo não vale', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-13-45.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [['ID', 'Produto', 'Revisado'], ['1001', 'COLA', 12]] }],
    };
    expect(lerListaAnterior(planilha)).toEqual({
      erro: 'O arquivo "lista-compras-2026-13-45.xlsx" não parece uma lista gerada por este app: não encontrei a data da lista.',
    });
  });
});

describe('lerListaAnterior: arquivos que não são uma lista do app', () => {
  it('sem a aba Detalhe, o arquivo é recusado com a mensagem do contrato', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'Lista', linhas: [['Lista de compras — 13/12/2026']] }],
    };
    expect(lerListaAnterior(planilha)).toEqual({
      erro: 'O arquivo "lista-compras-2026-12-13.xlsx" não parece uma lista gerada por este app: falta a aba Detalhe.',
    });
  });

  it('a aba Detalhe é reconhecida sem diferença de maiúsculas', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'DETALHE', linhas: [['ID', 'Produto', 'Revisado'], ['1001', 'COLA', 12]] }],
    };
    expect('ultimaLista' in lerListaAnterior(planilha)).toBe(true);
  });

  it('um relatório de estoque não vale como lista anterior', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'Relatório_estoque.xlsx',
      abas: [{ nome: 'Estoque', linhas: [['ID produto', 'Descrição Produto', 'Nível de par', 'Quant. atual'], ['1001', 'COLA', 10, 5]] }],
    };
    expect(lerListaAnterior(planilha)).toEqual({
      erro: 'O arquivo "Relatório_estoque.xlsx" não parece uma lista gerada por este app: falta a aba Detalhe.',
    });
  });

  it('com a aba Detalhe sem as colunas ID e Revisado, o arquivo é recusado', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [['Código', 'Quantidade'], ['1001', 12]] }],
    };
    expect(lerListaAnterior(planilha)).toEqual({
      erro: 'O arquivo "lista-compras-2026-12-13.xlsx" não parece uma lista gerada por este app: a aba Detalhe não tem as colunas ID e Revisado.',
    });
  });

  it('uma aba Detalhe vazia também é recusada', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'lista-compras-2026-12-13.xlsx',
      abas: [{ nome: 'Detalhe', linhas: [] }],
    };
    expect('erro' in lerListaAnterior(planilha)).toBe(true);
  });
});

describe('lerListaAnteriorEnviada: o arquivo do campo "Lista da semana anterior"', () => {
  it('um arquivo gerado pelo app vira a lista anterior', async () => {
    const planilha = await relerArquivo(listaDeExemplo());
    const resultado = lerListaAnteriorEnviada({ nomeArquivo: planilha.nomeArquivo, planilha });
    expect(resultado).toEqual(lerListaAnterior(planilha));
    expect('ultimaLista' in resultado).toBe(true);
  });

  it('arquivo de trava do Excel pede o arquivo original', () => {
    expect(lerListaAnteriorEnviada({ nomeArquivo: '~$lista-compras-2026-12-13.xlsx' })).toEqual({
      erro: 'O arquivo "~$lista-compras-2026-12-13.xlsx" é um arquivo temporário do Excel. Feche a planilha no Excel e envie o arquivo original.',
    });
  });

  it('arquivo que não é .xlsx é recusado', () => {
    expect(lerListaAnteriorEnviada({ nomeArquivo: 'lista.csv' })).toEqual({
      erro: 'O arquivo "lista.csv" não é uma planilha Excel (.xlsx).',
    });
  });

  it('.xlsx que não abre (corrompido ou com senha) diz para conferir o arquivo', () => {
    expect(lerListaAnteriorEnviada({ nomeArquivo: 'quebrado.xlsx', erroLeitura: 'invalid zip' })).toEqual({
      erro: 'Não consegui abrir o arquivo "quebrado.xlsx". Confira se é uma planilha Excel (.xlsx) sem senha.',
    });
  });

  it('um relatório de estoque não é uma lista gerada pelo app', () => {
    const planilha: PlanilhaLida = {
      nomeArquivo: 'Relatório_estoque.xlsx',
      abas: [{ nome: 'Estoque', linhas: [['ID produto', 'Nível de par', 'Quant. atual'], ['1001', 60, 23]] }],
    };
    expect(lerListaAnteriorEnviada({ nomeArquivo: planilha.nomeArquivo, planilha })).toEqual({
      erro: 'O arquivo "Relatório_estoque.xlsx" não parece uma lista gerada por este app: falta a aba Detalhe.',
    });
  });
});
