// SC-010: com 1.000 produtos, a lista aparece em até 5 segundos no celular. Esta é a referência no Node, sem navegador:
// ler as duas planilhas, validar, gerar a lista, montar o arquivo e gravá-lo em menos de 2 s.
// Os arquivos são fictícios, de semente fixa (npm run fixtures), e o resultado é o mesmo em toda rodada.

import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { validarEntrada } from '../../src/planilhas/validar';
import { gerarLista, itensNaLista } from '../../src/regras/lista';
import { arredondarCentavos } from '../../src/regras/precos';
import type { EntradaCalculo, ListaCompras } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { INICIO_EXEMPLO, FIM_EXEMPLO } from '../apoio/fixture';
import { caminhoFixture, gravarPlanilhaEmBuffer, lerPlanilhaDeBuffer, lerPlanilhaDoDisco } from '../apoio/xlsx-node';

const PRODUTOS = 1000;
const LIMITE_EM_MS = 2000;

async function lerEntradaGrande(): Promise<EntradaCalculo> {
  const estoque = await lerPlanilhaDoDisco(caminhoFixture('estoque-1000.xlsx'));
  const vendas = await lerPlanilhaDoDisco(caminhoFixture('vendas-1000.xlsx'));
  const resultado = validarEntrada({
    arquivos: [
      { nomeArquivo: vendas.nomeArquivo, planilha: vendas },
      { nomeArquivo: estoque.nomeArquivo, planilha: estoque },
    ],
    inicio: INICIO_EXEMPLO,
    fim: FIM_EXEMPLO,
    ajuste: [],
  });
  expect(resultado.erros).toEqual([]);
  const dados = resultado.dados!;
  return {
    produtos: dados.produtos,
    vendas: dados.vendas,
    periodo: dados.periodo,
    parametros: { ...PARAMETROS_PADRAO },
    registros: [],
    grupos: [],
    inativos: [],
    candidatosVistos: [],
    data: '2026-12-20',
  };
}

describe('SC-010: desempenho com 1.000 produtos', () => {
  it('lê as duas planilhas, gera a lista e grava o arquivo em menos de 2 s', async () => {
    const inicio = performance.now();
    const entrada = await lerEntradaGrande();
    const lista = gerarLista(entrada);
    const arquivo = montarArquivoLista(lista);
    const buffer = await gravarPlanilhaEmBuffer(arquivo);
    const duracao = performance.now() - inicio;

    console.log(
      `SC-010 (Node): ${entrada.produtos.length} produtos, ${itensNaLista(lista.itens).length} na lista, ${lista.candidatos.length} candidatos a grupo, ` +
        `${lista.revisar.length} alertas, arquivo de ${Math.round(buffer.length / 1024)} KB, ${Math.round(duracao)} ms`,
    );
    expect(entrada.produtos).toHaveLength(PRODUTOS);
    expect(buffer.length).toBeGreaterThan(0);
    expect(duracao).toBeLessThan(LIMITE_EM_MS);
  });

  it('só a geração da lista, sem ler nem gravar arquivos, leva uma fração disso', async () => {
    const entrada = await lerEntradaGrande();
    const inicio = performance.now();
    gerarLista(entrada);
    expect(performance.now() - inicio).toBeLessThan(LIMITE_EM_MS / 2);
  });

  it('a fixture tem o que um relatório real tem: itens na lista, zerados, sem preço, fora do planograma e candidatos a grupo', async () => {
    const lista = gerarLista(await lerEntradaGrande());
    const naLista = itensNaLista(lista.itens);
    expect(naLista.length).toBeGreaterThan(200);
    expect(naLista.some((item) => item.prioridade)).toBe(true);
    const alertas = new Set(lista.revisar.map((alerta) => alerta.alerta));
    for (const esperado of ['sem_preco', 'fora_do_planograma', 'quantidade_negativa', 'estoque_alto', 'codigo_morto', 'candidato_grupo'] as const) {
      expect(alertas.has(esperado), `alerta ${esperado}`).toBe(true);
    }
    // Candidatos suficientes para a tela de Revisar mostrar em lotes ("Mostrar mais").
    expect(lista.candidatos.length).toBeGreaterThan(20);
  });

  it('o resultado é o mesmo em duas gerações, na mesma ordem (determinismo)', async () => {
    const entrada = await lerEntradaGrande();
    const resumo = (lista: ListaCompras) => ({
      itens: lista.itens.map((item) => [item.produtoId, item.quantidadeSugerida, item.regraAplicada]),
      total: lista.totalPrevisto,
      revisar: lista.revisar.map((alerta) => [alerta.alerta, alerta.produtoId ?? alerta.par?.join('|')]),
      candidatos: lista.candidatos.map((candidato) => `${candidato.a}|${candidato.b}`),
    });
    expect(resumo(gerarLista(entrada))).toEqual(resumo(gerarLista(entrada)));
  });

  it('os totais fecham: o TOTAL PREVISTO é a soma dos itens e dos subtotais por categoria', async () => {
    const lista = gerarLista(await lerEntradaGrande());
    const somaDosItens = itensNaLista(lista.itens).reduce((soma, item) => soma + item.total, 0);
    const somaDasCategorias = lista.subtotais.reduce((soma, subtotal) => soma + subtotal.total, 0);
    expect(lista.totalPrevisto).toBeCloseTo(somaDosItens, 6);
    expect(somaDasCategorias).toBeCloseTo(lista.totalPrevisto, 6);
    expect(lista.totalPrevisto).toBeGreaterThan(0);
  });

  it('o arquivo gravado e relido traz todos os itens da lista no Detalhe e o mesmo TOTAL PREVISTO', async () => {
    const lista = gerarLista(await lerEntradaGrande());
    const arquivo = montarArquivoLista(lista);
    const relido = await lerPlanilhaDeBuffer(await gravarPlanilhaEmBuffer(arquivo), arquivo.nomeArquivo);
    expect(relido.abas.map((aba) => aba.nome)).toEqual(['Lista', 'Detalhe', 'Revisar']);
    const detalhe = relido.abas[1]!.linhas.slice(1);
    expect(detalhe).toHaveLength(lista.itens.filter((item) => !item.aguardandoConfirmacao).length);
    const total = relido.abas[0]!.linhas.find((linha) => linha[0] === 'TOTAL PREVISTO');
    expect(total?.[3]).toBe(arredondarCentavos(lista.totalPrevisto));
    expect(relido.abas[2]!.linhas.length - 1).toBe(lista.revisar.length);
  });
});
