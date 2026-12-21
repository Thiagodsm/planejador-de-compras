// Teste ponta a ponta (constituição, princípio VI): planilhas de exemplo → lista → .xlsx gravado → releitura → comparação
// com o resultado esperado, que foi escrito à mão a partir da spec (tests/fixtures/lista-esperada.json).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { carregarConfiguracao, salvarConfiguracao } from '../../src/config/armazenamento';
import { validarConfiguracao } from '../../src/config/validacao';
import { canalDoItem, gerarLista, itensNaLista, listaRevisada } from '../../src/regras/lista';
import { arredondarCentavos } from '../../src/regras/precos';
import { marcadorSimilar } from '../../src/regras/texto';
import type { AjusteSemana, ConfiguracaoComprador, EntradaCalculo, PlanilhaLida } from '../../src/regras/tipos';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { gravarERelerArquivo, lerEntradaDeExemplo } from '../apoio/fixture';
import { valoresRecalculados } from '../apoio/formulas';
import { StorageFalso } from '../apoio/storage-falso';
import { caminhoFixture, lerPlanilhaDoDisco } from '../apoio/xlsx-node';

interface ItemEsperado {
  produtoId: string;
  categoria: string;
  quantidade: number;
  embalagem: number;
  regra: string;
  total: number;
  prioridade: boolean;
  coberturaAcimaDeN: boolean;
}

/** Um alerta do "Revisar": o produto ou, nos candidatos a grupo, o par de produtos. */
interface AlertaEsperado {
  produtoId?: string;
  par?: string[];
  alerta: string;
}

/** A coluna ID da aba Revisar: o produto, ou "A e B" nos candidatos a grupo. */
function idDoAlerta(alerta: AlertaEsperado): string {
  return alerta.par ? alerta.par.join(' e ') : (alerta.produtoId ?? '');
}

/** Um bloco de canal da lista (US6), com os subtotais calculados à parte, sem arredondar. */
interface BlocoEsperado {
  canal: string;
  titulo: string;
  subtotal: number;
  categorias: Record<string, number>;
  itens: string[];
}

interface EsperadoConfiguracao {
  totalPrevisto: number;
  itens: ItemEsperado[];
  subtotais: Record<string, number>;
  /** O canal de cada produto registrado (US6): fornecedor, distribuidor ou atacadista. */
  canais: Record<string, string[]>;
  blocosCanal: BlocoEsperado[];
  revisar: AlertaEsperado[];
  similares: Record<string, string>;
  aguardandoConfirmacao: string[];
  candidatosPendentes: string[];
  /** O mesmo caso sem os registros por produto (US4): o número que a US3 conferia sozinha. */
  semRegistros: { totalPrevisto: number; quantidadesQueOsRegistrosMudam: Record<string, number> };
}

interface Esperado {
  padrao: {
    itens: ItemEsperado[];
    subtotais: Record<string, number>;
    totalPrevisto: number;
    revisar: AlertaEsperado[];
  };
  ajusteBebidas30: {
    ajuste: Record<string, number>;
    quantidadesAlteradas: Record<string, number>;
    totalPrevisto: number;
    subtotalBebidas: number;
  };
  revisado: {
    revisoes: Record<string, number>;
    incluidos: Record<string, number>;
    totalPrevisto: number;
  };
}

const esperado = JSON.parse(readFileSync(caminhoFixture('lista-esperada.json'), 'utf8')) as Esperado;

describe('lista semanal ponta a ponta (planilhas de exemplo)', () => {
  it('caso padrão: o arquivo relido bate com o resultado esperado', async () => {
    const lista = gerarLista(await lerEntradaDeExemplo());
    const relido = await gravarERelerArquivo(lista);
    expect(relido.abas.map((a) => a.nome)).toEqual(['Lista', 'Detalhe', 'Revisar']);

    // Detalhe: ID, Sugerido, Revisado, Embalagem e Regra de cada item.
    const detalhe = relido.abas[1]!.linhas.slice(1);
    expect(detalhe).toHaveLength(esperado.padrao.itens.length);
    for (const item of esperado.padrao.itens) {
      const linha = detalhe.find((l) => l[0] === item.produtoId);
      expect(linha, `item ${item.produtoId} no Detalhe`).toBeDefined();
      expect(linha?.[6], `Sugerido de ${item.produtoId}`).toBe(item.quantidade);
      expect(linha?.[7], `Revisado de ${item.produtoId}`).toBe(item.quantidade);
      expect(linha?.[8], `Embalagem de ${item.produtoId}`).toBe(item.embalagem);
      expect(linha?.[9], `Regra de ${item.produtoId}`).toBe(item.regra);
    }

    // Lista: subtotais por categoria e TOTAL PREVISTO.
    const linhasLista = relido.abas[0]!.linhas;
    for (const [categoria, subtotal] of Object.entries(esperado.padrao.subtotais)) {
      const linha = linhasLista.find((l) => l[0] === `Subtotal ${categoria}`);
      expect(linha, `Subtotal ${categoria}`).toBeDefined();
      expect(linha?.[5]).toBeCloseTo(subtotal, 6);
    }
    const total = linhasLista.find((l) => l[0] === 'TOTAL PREVISTO');
    expect(total?.[5]).toBeCloseTo(esperado.padrao.totalPrevisto, 6);
    expect(arredondarCentavos(total?.[5] as number)).toBe(1209.24);

    // Revisar: ID e alerta, comparados como conjunto.
    const alertas = relido.abas[2]!.linhas.slice(1).map((l) => `${l[0]}|${l[2]}`).sort();
    const alertasEsperados = esperado.padrao.revisar.map((r) => `${idDoAlerta(r)}|${r.alerta}`).sort();
    expect(alertas).toEqual(alertasEsperados);
  });

  it('caso padrão: as fórmulas da aba Lista, calculadas do zero, dão o TOTAL PREVISTO de R$ 1.209,24', async () => {
    const lista = gerarLista(await lerEntradaDeExemplo());
    const planilha = montarArquivoLista(lista).abas[0]!;
    const total = valoresRecalculados(planilha).at(-1)![5] as number;
    expect(total).toBeCloseTo(esperado.padrao.totalPrevisto, 6);
    expect(arredondarCentavos(total)).toBe(1209.24);
  });

  it('caso padrão: o motor chega aos mesmos valores sem passar pelo arquivo (total sem arredondar)', async () => {
    const lista = gerarLista(await lerEntradaDeExemplo());
    expect(lista.totalPrevisto).toBeCloseTo(esperado.padrao.totalPrevisto, 6);
    for (const item of esperado.padrao.itens) {
      const calculado = lista.itens.find((i) => i.produtoId === item.produtoId);
      expect(calculado?.quantidadeRevisada, `quantidade de ${item.produtoId}`).toBe(item.quantidade);
      expect(calculado?.total, `total de ${item.produtoId}`).toBeCloseTo(item.total, 6);
      expect(calculado?.prioridade, `prioridade de ${item.produtoId}`).toBe(item.prioridade);
      expect(calculado?.coberturaAcimaDeN, `cobertura de ${item.produtoId}`).toBe(item.coberturaAcimaDeN);
    }
  });

  it('caso padrão: prioridades e marcas aparecem na aba Lista', async () => {
    const relido = await gravarERelerArquivo(gerarLista(await lerEntradaDeExemplo()));
    // O nome fica como no planograma (coluna A); as marcas vão para a coluna G, "Observações".
    const linhas = relido.abas[0]!.linhas;
    expect(linhas[3]?.[6]).toBe('Observações');
    const observacoes = (parte: string) => String(linhas.find((l) => String(l[0] ?? '').includes(parte))?.[6] ?? '');
    const zerados = linhas.filter((l) => String(l[6] ?? '').includes('ZERADO'));
    expect(zerados).toHaveLength(4); // 1022, 1027, 1029 e 1033
    for (const linha of zerados) expect(String(linha[0])).not.toMatch(/ZERADO| · /);
    expect(observacoes('CERVEJA MARCAK')).toContain('passa de 8 semanas (embalagem)');
    expect(observacoes('AZEITE')).toContain('passa de 8 semanas (mínimo de 1)');
  });

  it('+30% em Bebidas: só Bebidas muda, e o total fecha em R$ 1.487,82', async () => {
    const ajuste: AjusteSemana = { percentuais: esperado.ajusteBebidas30.ajuste };
    const lista = gerarLista(await lerEntradaDeExemplo(ajuste));
    const relido = await gravarERelerArquivo(lista);

    const detalhe = relido.abas[1]!.linhas.slice(1);
    const quantidade = (id: string) => detalhe.find((l) => l[0] === id)?.[7];
    for (const [id, qtd] of Object.entries(esperado.ajusteBebidas30.quantidadesAlteradas)) {
      expect(quantidade(id), `quantidade de ${id} com o ajuste`).toBe(qtd);
    }
    // O que não é bebida, ou não depende de venda ajustada, continua como no caso padrão.
    for (const item of esperado.padrao.itens) {
      if (item.categoria === 'Bebidas' || item.categoria === 'Bebidas Alcoólicas') continue;
      expect(quantidade(item.produtoId), `quantidade de ${item.produtoId} (fora de Bebidas)`).toBe(item.quantidade);
    }
    expect(lista.totalPrevisto).toBeCloseTo(esperado.ajusteBebidas30.totalPrevisto, 6);
    const total = relido.abas[0]!.linhas.find((l) => l[0] === 'TOTAL PREVISTO');
    expect(arredondarCentavos(total?.[5] as number)).toBe(1487.82);
    expect(relido.abas[0]!.linhas[1]?.[0]).toContain('Ajuste da semana: Bebidas +30%');
  });

  it('uma lista nova começa sem ajuste, mesmo depois de uma com ajuste (FR-030)', async () => {
    const comAjuste = gerarLista(await lerEntradaDeExemplo({ percentuais: { Bebidas: 30 } }));
    const semAjuste = gerarLista(await lerEntradaDeExemplo());
    expect(comAjuste.ajusteSemana).toBeDefined();
    expect(semAjuste.ajusteSemana).toBeUndefined();
    expect(semAjuste.totalPrevisto).toBeCloseTo(esperado.padrao.totalPrevisto, 6);
  });
});

describe('RN-14: o histórico de vendas é a referência, não o Mínimo crítico', () => {
  /** Troca o Mínimo crítico de todos os produtos do planograma pelo valor dado; as outras colunas ficam como estão. */
  function comMinimoCritico(valor: number): (planilha: PlanilhaLida) => PlanilhaLida {
    return (planilha) => ({
      ...planilha,
      abas: planilha.abas.map((aba) => {
        const coluna = aba.linhas[0]?.indexOf('Mínimo crítico') ?? -1;
        if (coluna < 0) throw new Error('o relatório de exemplo deveria ter a coluna "Mínimo crítico"');
        return {
          ...aba,
          linhas: aba.linhas.map((linha, indice) => (indice === 0 ? linha : linha.map((celula, i) => (i === coluna ? valor : celula)))),
        };
      }),
    });
  }

  it('o ajudante troca de fato o Mínimo crítico (o teste a seguir não é vazio)', async () => {
    const original = await lerPlanilhaDoDisco(caminhoFixture('estoque-exemplo.xlsx'));
    const trocada = comMinimoCritico(15)(original);
    const coluna = original.abas[0]?.linhas[0]?.indexOf('Mínimo crítico') ?? -1;
    expect(coluna).toBeGreaterThan(0);
    expect(original.abas[0]?.linhas.slice(1).some((linha) => linha[coluna] !== 15)).toBe(true);
    expect(trocada.abas[0]?.linhas.slice(1).every((linha) => linha[coluna] === 15)).toBe(true);
  });

  it('RN-14: com Mínimo crítico 15 (ou 0, ou 9999) em todos os produtos, a lista é a mesma: o item que vende 2 por semana é avaliado pelas vendas, e não pelo mínimo', async () => {
    const base = gerarLista(await lerEntradaDeExemplo());
    expect(itensNaLista(base.itens).length).toBeGreaterThan(0);
    for (const minimo of [15, 0, 9999]) {
      const lista = gerarLista(await lerEntradaDeExemplo(undefined, {}, comMinimoCritico(minimo)));
      expect(lista, `Mínimo crítico ${minimo}`).toEqual(base);
    }
  });
});

describe('lista revisada pelo comprador (US2)', () => {
  it('1001 → 36, 1013 → 0 e 1003 incluído com 12: o arquivo relido tem esses valores e R$ 1.273,11', async () => {
    const entrada = await lerEntradaDeExemplo();
    const lista = listaRevisada(entrada, esperado.revisado.revisoes, esperado.revisado.incluidos);
    const relido = await gravarERelerArquivo(lista);

    const detalhe = relido.abas[1]!.linhas.slice(1);
    const linha = (id: string) => detalhe.find((l) => l[0] === id);
    expect(linha('1001')?.[6]).toBe(24); // a sugestão original fica no arquivo (SC-005)
    expect(linha('1001')?.[7]).toBe(36);
    expect(linha('1013')?.[6]).toBe(7);
    expect(linha('1013')?.[7]).toBe(0);
    expect(linha('1003')?.[6]).toBe(0);
    expect(linha('1003')?.[7]).toBe(12);
    expect(linha('1003')?.[9]).toBe('incluído');

    const produtosDaLista = relido.abas[0]!.linhas.map((l) => String(l[0] ?? ''));
    expect(produtosDaLista.some((p) => p.startsWith('BISCOITO MARCAB'))).toBe(false); // 1013 zerado sai da lista
    expect(produtosDaLista.some((p) => p.startsWith('REFRIG. MARCAF LARANJA'))).toBe(true); // 1003 incluído entra

    expect(lista.totalPrevisto).toBeCloseTo(esperado.revisado.totalPrevisto, 6);
    const total = relido.abas[0]!.linhas.find((l) => l[0] === 'TOTAL PREVISTO');
    expect(arredondarCentavos(total?.[5] as number)).toBe(1273.11);
  });
});

// ---------- US3 e US4: grupos, similares, possível item não lançado e registros, com a configuração de exemplo ----------

const esperadoConfiguracao = JSON.parse(
  readFileSync(caminhoFixture('lista-esperada-configuracao.json'), 'utf8'),
) as EsperadoConfiguracao;

function lerConfiguracaoDeExemplo(): ConfiguracaoComprador {
  const resultado = validarConfiguracao(JSON.parse(readFileSync(caminhoFixture('configuracao-exemplo.json'), 'utf8')));
  if ('erro' in resultado) throw new Error(resultado.erro);
  return resultado.config;
}

async function lerEntradaComConfiguracao(): Promise<EntradaCalculo> {
  const config = lerConfiguracaoDeExemplo();
  return lerEntradaDeExemplo(undefined, {
    parametros: config.parametros,
    registros: config.registros,
    grupos: config.grupos,
    inativos: config.inativos,
    candidatosVistos: config.candidatosVistos,
    ...(config.ultimaLista ? { ultimaLista: config.ultimaLista } : {}),
  });
}

describe('caso com configuração (US3): grupos, similares e lista anterior', () => {
  it('a configuração de exemplo é válida', () => {
    expect(lerConfiguracaoDeExemplo().grupos).toHaveLength(5);
  });

  it('o arquivo relido bate com o resultado esperado: R$ 1.034,31 (já com os registros da US4)', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    const relido = await gravarERelerArquivo(lista);

    const detalhe = relido.abas[1]!.linhas.slice(1);
    expect(detalhe).toHaveLength(esperadoConfiguracao.itens.length);
    for (const item of esperadoConfiguracao.itens) {
      const linha = detalhe.find((l) => l[0] === item.produtoId);
      expect(linha, `item ${item.produtoId} no Detalhe`).toBeDefined();
      expect(linha?.[7], `Revisado de ${item.produtoId}`).toBe(item.quantidade);
      expect(linha?.[8], `Embalagem de ${item.produtoId}`).toBe(item.embalagem);
      expect(linha?.[9], `Regra de ${item.produtoId}`).toBe(item.regra);
    }

    // Com canais registrados (US6), cada categoria tem o subtotal dentro do canal dela; o total da semana é um só.
    const linhasLista = relido.abas[0]!.linhas;
    for (const bloco of esperadoConfiguracao.blocosCanal) {
      const dentro = linhasDoCanal(linhasLista, bloco.titulo);
      for (const [categoria, subtotal] of Object.entries(bloco.categorias)) {
        const linha = dentro.find((l) => l[0] === `Subtotal ${categoria}`);
        expect(linha?.[5], `Subtotal ${categoria} em ${bloco.titulo}`).toBeCloseTo(subtotal, 6);
      }
    }
    expect(lista.subtotais.map((s) => s.categoria)).toEqual(Object.keys(esperadoConfiguracao.subtotais));
    for (const [categoria, subtotal] of Object.entries(esperadoConfiguracao.subtotais)) {
      expect(lista.subtotais.find((s) => s.categoria === categoria)?.total, `Subtotal da semana, ${categoria}`).toBeCloseTo(subtotal, 6);
    }
    const total = linhasLista.find((l) => l[0] === 'TOTAL PREVISTO');
    expect(arredondarCentavos(total?.[5] as number)).toBe(1034.31);
    expect(lista.totalPrevisto).toBeCloseTo(esperadoConfiguracao.totalPrevisto, 6);

    const alertas = relido.abas[2]!.linhas.slice(1).map((l) => `${l[0]}|${l[2]}`).sort();
    expect(alertas).toEqual(esperadoConfiguracao.revisar.map((r) => `${idDoAlerta(r)}|${r.alerta}`).sort());
  });

  it('a 1022 sai da lista (o grupo tem estoque) e a 1029 aguarda confirmação, fora do arquivo', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    expect(lista.itens.some((item) => item.produtoId === '1022')).toBe(false);
    const pendentes = lista.itens.filter((item) => item.aguardandoConfirmacao).map((item) => item.produtoId);
    expect(pendentes).toEqual(esperadoConfiguracao.aguardandoConfirmacao);
    expect(itensNaLista(lista.itens).some((item) => item.produtoId === '1029')).toBe(false);
    const relido = await gravarERelerArquivo(lista);
    expect(relido.abas[1]!.linhas.some((l) => l[0] === '1029')).toBe(false);
    expect(relido.abas[0]!.linhas.some((l) => String(l[0]).includes('LEITE INTEGRAL'))).toBe(false);
  });

  it('os membros não principais, sem venda e zerados, não recebem sugestão nem alerta de código morto', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    for (const id of ['1020', '1025', '1026']) {
      expect(lista.itens.some((item) => item.produtoId === id), `item ${id}`).toBe(false);
      expect(lista.revisar.some((alerta) => alerta.produtoId === id), `alerta ${id}`).toBe(false);
    }
  });

  it('a 1018 e a 1019 saem lado a lado, cada uma com a indicação do similar', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    for (const [id, marcador] of Object.entries(esperadoConfiguracao.similares)) {
      const item = lista.itens.find((candidato) => candidato.produtoId === id);
      expect(item, `item ${id}`).toBeDefined();
      expect(marcadorSimilar(item!.similares)).toBe(marcador);
    }
    const ordem = itensNaLista(lista.itens).map((item) => item.produtoId);
    expect(Math.abs(ordem.indexOf('1018') - ordem.indexOf('1019'))).toBe(1);
  });

  it('com todos os pares decididos, nenhum candidato fica pendente', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    expect(lista.candidatos).toEqual([]);
    expect(esperadoConfiguracao.candidatosPendentes).toEqual([]);
  });

  it('o comprador confirma a 1029: ela entra na lista, como prioridade, e o total sobe', async () => {
    const entrada = await lerEntradaComConfiguracao();
    const sem = gerarLista(entrada);
    const com = listaRevisada(entrada, {}, {}, { '1029': true });
    const item = com.itens.find((candidato) => candidato.produtoId === '1029');
    expect(item).toMatchObject({ aguardandoConfirmacao: false, prioridade: true, quantidadeRevisada: 33 });
    expect(com.totalPrevisto).toBeCloseTo(sem.totalPrevisto + 33 * 5.49 * 0.67, 6);
    expect(com.revisar.some((alerta) => alerta.alerta === 'possivel_nao_lancado')).toBe(false);
  });
});

describe('caso com registros por produto (US4): embalagem e reposição', () => {
  it('a configuração de exemplo traz os três registros de embalagem e de reposição', () => {
    const registros = lerConfiguracaoDeExemplo().registros.filter(
      (registro) => registro.embalagem !== undefined || registro.reposicaoSemanas !== undefined,
    );
    expect(registros).toEqual([
      { produtoId: '1008', embalagem: 6 },
      { produtoId: '1010', embalagem: 6 },
      { produtoId: '1018', reposicaoSemanas: 1.5, canal: 'fornecedor' },
    ]);
  });

  it('1008 → 6 (1 × 6) a R$ 52,22, 1010 → 12 (2 × 6) a R$ 72,28 e 1018 → 3 a R$ 20,08', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    const esperados = { '1008': [6, 6, 52.22], '1010': [12, 6, 72.28], '1018': [3, 1, 20.08] } as const;
    for (const [id, [quantidade, embalagem, total]] of Object.entries(esperados)) {
      const item = lista.itens.find((candidato) => candidato.produtoId === id);
      expect(item, `item ${id}`).toMatchObject({ quantidadeSugerida: quantidade, quantidadeRevisada: quantidade, embalagem });
      expect(arredondarCentavos(item!.total), `total de ${id}`).toBe(total);
    }
    expect(lista.totalPrevisto).toBeCloseTo(1034.3125, 6);
  });

  it('o motivo do item registrado mostra as embalagens (1 × 6 e 2 × 6)', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    expect(lista.itens.find((item) => item.produtoId === '1008')?.motivo).toContain('sugerido 6 (1 × 6)');
    expect(lista.itens.find((item) => item.produtoId === '1010')?.motivo).toContain('sugerido 12 (2 × 6)');
  });

  it('sem os registros, o caso volta ao total da US3 (R$ 1.073,81), e só esses 3 itens mudam', async () => {
    const entrada = { ...(await lerEntradaComConfiguracao()), registros: [] };
    const semRegistros = gerarLista(entrada);
    expect(semRegistros.totalPrevisto).toBeCloseTo(esperadoConfiguracao.semRegistros.totalPrevisto, 6);
    expect(arredondarCentavos(semRegistros.totalPrevisto)).toBe(1073.81);

    const comRegistros = gerarLista(await lerEntradaComConfiguracao());
    const quantidades = (lista: typeof comRegistros) =>
      new Map(itensNaLista(lista.itens).map((item) => [item.produtoId, item.quantidadeRevisada]));
    const antes = quantidades(semRegistros);
    const depois = quantidades(comRegistros);
    const mudaram = [...new Set([...antes.keys(), ...depois.keys()])].filter((id) => antes.get(id) !== depois.get(id));
    expect(mudaram.sort()).toEqual(Object.keys(esperadoConfiguracao.semRegistros.quantidadesQueOsRegistrosMudam).sort());
    for (const [id, quantidade] of Object.entries(esperadoConfiguracao.semRegistros.quantidadesQueOsRegistrosMudam)) {
      expect(antes.get(id), `antes, ${id}`).toBe(quantidade);
    }
  });

  it('o registro de um produto que saiu do planograma é ignorado, sem erro, e a lista não muda', async () => {
    const base = await lerEntradaComConfiguracao();
    const comFantasma = { ...base, registros: [...base.registros, { produtoId: '9999', embalagem: 12 }] };
    expect(gerarLista(comFantasma).totalPrevisto).toBeCloseTo(gerarLista(base).totalPrevisto, 9);
  });
});

// ---------- US6: canais de compra ----------

/** As linhas da aba Lista entre a linha de um canal e o subtotal dele. */
function linhasDoCanal(linhas: readonly (readonly unknown[])[], titulo: string): (readonly unknown[])[] {
  const inicio = linhas.findIndex((linha) => linha[0] === titulo);
  const fim = linhas.findIndex((linha) => linha[0] === `Subtotal ${titulo}`);
  expect(inicio, `linha do canal ${titulo}`).toBeGreaterThanOrEqual(0);
  expect(fim, `subtotal do canal ${titulo}`).toBeGreaterThan(inicio);
  return linhas.slice(inicio + 1, fim);
}

describe('caso com canais de compra (US6)', () => {
  it('a configuração de exemplo registra o canal de dez produtos, como no resultado esperado', () => {
    const porCanal: Record<string, string[]> = {};
    for (const registro of lerConfiguracaoDeExemplo().registros) {
      if (registro.canal) (porCanal[registro.canal] ??= []).push(registro.produtoId);
    }
    expect(porCanal).toEqual(esperadoConfiguracao.canais);
    expect(Object.values(porCanal).flat()).toHaveLength(10);
  });

  it('cenário 1: R$ 489,56 no distribuidor, R$ 49,83 nos fornecedores, R$ 11,68 no atacadista e R$ 483,24 sem canal; o total fica R$ 1.034,31', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    expect(lista.blocosCanal?.map((bloco) => bloco.titulo)).toEqual([
      'Pedido a fornecedores',
      'Distribuidor de bebidas',
      'Atacadista',
      'Canal a definir',
    ]);
    expect(lista.blocosCanal?.map((bloco) => arredondarCentavos(bloco.subtotal))).toEqual([49.83, 489.56, 11.68, 483.24]);
    expect(arredondarCentavos(lista.totalPrevisto)).toBe(1034.31);
    expect(lista.totalPrevisto).toBeCloseTo(esperadoConfiguracao.totalPrevisto, 6);

    expect(lista.blocosCanal).toHaveLength(esperadoConfiguracao.blocosCanal.length);
    for (const esperadoBloco of esperadoConfiguracao.blocosCanal) {
      const bloco = lista.blocosCanal?.find((candidato) => candidato.canal === esperadoBloco.canal);
      expect(bloco?.titulo).toBe(esperadoBloco.titulo);
      expect(bloco?.subtotal, `subtotal de ${esperadoBloco.titulo}`).toBeCloseTo(esperadoBloco.subtotal, 6);
      expect(bloco?.categorias.map((categoria) => categoria.categoria)).toEqual(Object.keys(esperadoBloco.categorias));
      for (const categoria of bloco?.categorias ?? []) {
        expect(categoria.total, `${esperadoBloco.titulo}, ${categoria.categoria}`).toBeCloseTo(esperadoBloco.categorias[categoria.categoria]!, 6);
      }
      const ids = itensNaLista(lista.itens)
        .filter((item) => canalDoItem(item) === esperadoBloco.canal)
        .map((item) => item.produtoId)
        .sort();
      expect(ids, `itens de ${esperadoBloco.titulo}`).toEqual(esperadoBloco.itens);
    }
  });

  it('com canais, as fórmulas calculadas do zero dão cada subtotal de canal e o TOTAL PREVISTO de R$ 1.034,31', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    const planilha = montarArquivoLista(lista).abas[0]!;
    const recalculada = valoresRecalculados(planilha);
    for (const bloco of esperadoConfiguracao.blocosCanal) {
      const indice = planilha.linhas.findIndex((linha) => linha[0]?.valor === `Subtotal ${bloco.titulo}`);
      expect(recalculada[indice]![5], `Subtotal ${bloco.titulo}`).toBeCloseTo(bloco.subtotal, 6);
    }
    expect(arredondarCentavos(recalculada.at(-1)![5] as number)).toBe(1034.31);
  });

  it('o arquivo relido tem os quatro blocos, cada item no canal dele, os subtotais e o mesmo TOTAL PREVISTO', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    const linhas = (await gravarERelerArquivo(lista)).abas[0]!.linhas;

    for (const bloco of esperadoConfiguracao.blocosCanal) {
      const dentro = linhasDoCanal(linhas, bloco.titulo);
      expect(linhas.find((linha) => linha[0] === `Subtotal ${bloco.titulo}`)?.[5], `Subtotal ${bloco.titulo}`).toBeCloseTo(
        bloco.subtotal,
        6,
      );
      for (const [categoria, subtotal] of Object.entries(bloco.categorias)) {
        expect(dentro.find((linha) => linha[0] === categoria), `${categoria} em ${bloco.titulo}`).toBeDefined();
        expect(dentro.find((linha) => linha[0] === `Subtotal ${categoria}`)?.[5], `Subtotal ${categoria} em ${bloco.titulo}`).toBeCloseTo(
          subtotal,
          6,
        );
      }
      for (const id of bloco.itens) {
        const descricao = lista.itens.find((item) => item.produtoId === id)!.descricao;
        const naLinha = dentro.filter((linha) => typeof linha[0] === 'string' && linha[0].split(' · ')[0] === descricao);
        expect(naLinha, `${id} (${descricao}) em ${bloco.titulo}`).toHaveLength(1);
      }
    }
    expect(arredondarCentavos(linhas.find((linha) => linha[0] === 'TOTAL PREVISTO')?.[5] as number)).toBe(1034.31);
    // Cada produto aparece uma vez só, no canal dele: 21 itens no Detalhe e 21 linhas de item no total dos blocos.
    const itensNosBlocos = esperadoConfiguracao.blocosCanal.reduce((soma, bloco) => soma + bloco.itens.length, 0);
    expect(itensNosBlocos).toBe(esperadoConfiguracao.itens.length);
  });

  it('cenário 2: o produto sem canal aparece em "Canal a definir"', async () => {
    const lista = gerarLista(await lerEntradaComConfiguracao());
    const semCanal = itensNaLista(lista.itens)
      .filter((item) => item.canal === undefined)
      .map((item) => item.produtoId)
      .sort();
    const esperadoSemCanal = esperadoConfiguracao.blocosCanal.find((bloco) => bloco.canal === 'a_definir')!;
    expect(semCanal).toEqual(esperadoSemCanal.itens);
    expect(lista.blocosCanal?.at(-1)?.titulo).toBe('Canal a definir');
  });

  it('cenário 3: os canais registrados numa semana continuam valendo na lista da semana seguinte', async () => {
    const storage = new StorageFalso();
    expect(salvarConfiguracao(storage, lerConfiguracaoDeExemplo())).toBe(true);
    // Outra semana: o aparelho carrega o que estava salvo.
    const carga = carregarConfiguracao(storage);
    expect(carga.ilegivel).toBe(false);
    const entrada = await lerEntradaDeExemplo(undefined, {
      parametros: carga.config.parametros,
      registros: carga.config.registros,
      grupos: carga.config.grupos,
      inativos: carga.config.inativos,
      candidatosVistos: carga.config.candidatosVistos,
      ...(carga.config.ultimaLista ? { ultimaLista: carga.config.ultimaLista } : {}),
    });
    const lista = gerarLista(entrada);
    expect(lista.blocosCanal?.map((bloco) => arredondarCentavos(bloco.subtotal))).toEqual([49.83, 489.56, 11.68, 483.24]);
  });

  it('sem os canais, a lista é única, como antes, e o total não muda', async () => {
    const base = await lerEntradaComConfiguracao();
    const semCanais = gerarLista({ ...base, registros: base.registros.map(({ canal: _canal, ...resto }) => resto) });
    expect(semCanais.blocosCanal).toBeUndefined();
    expect(semCanais.totalPrevisto).toBeCloseTo(esperadoConfiguracao.totalPrevisto, 6);
    const linhas = (await gravarERelerArquivo(semCanais)).abas[0]!.linhas;
    for (const titulo of ['Pedido a fornecedores', 'Distribuidor de bebidas', 'Atacadista', 'Canal a definir']) {
      expect(linhas.find((linha) => linha[0] === titulo), titulo).toBeUndefined();
    }
  });
});
