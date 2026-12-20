import { describe, expect, it } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import {
  TEXTO_ALERTA,
  alertaCodigoMorto,
  alertaEstoqueAlto,
  alertaForaDoPlanograma,
  alertaPossivelNaoLancado,
  alertaQuantidadeNegativa,
  alertaSemPreco,
  ehPrioridade,
  estavaNaListaAnterior,
  precisaAlertaCodigoMorto,
  temEstoqueAlto,
} from '../../src/regras/alertas';
import { confirmarNaoLancado, gerarLista, itensNaLista, listaRevisada } from '../../src/regras/lista';
import type { UltimaLista } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { entrada, produto } from '../apoio/entradas';

describe('RC-05: sem venda e zerado vai para "Revisar"', () => {
  it('RC-05: código antigo do KitKat (par 24, atual 0, sem vendas) → alerta de código morto', () => {
    expect(precisaAlertaCodigoMorto(0, 0)).toBe(true);
    const alerta = alertaCodigoMorto({ id: '1020', descricao: 'CHOCOLATE CROCANTE AO LEITE 41,5G' });
    expect(alerta.alerta).toBe('codigo_morto');
    expect(alerta.produtoId).toBe('1020');
    expect(TEXTO_ALERTA.codigo_morto).toBe('Código sem venda e zerado');
  });

  it('com venda ou com estoque, não é código morto', () => {
    expect(precisaAlertaCodigoMorto(0, 5)).toBe(false);
    expect(precisaAlertaCodigoMorto(3, 0)).toBe(false);
  });
});

describe('RC-06: ruptura é prioridade', () => {
  it('RC-06: leite que vende ~11 por semana e está com atual 0 → prioridade', () => {
    expect(ehPrioridade(0, 110)).toBe(true);
  });

  it('com estoque, ou sem venda, não é prioridade', () => {
    expect(ehPrioridade(5, 110)).toBe(false);
    expect(ehPrioridade(0, 0)).toBe(false);
  });
});

describe('RC-07: estoque alto', () => {
  it('RC-07: vende 2 por semana e tem 20 → alerta (mais de 8 semanas)', () => {
    expect(temEstoqueAlto(20, 2, PARAMETROS_PADRAO)).toBe(true);
  });

  it('RC-07: tem 16 (exatamente 8 semanas) → sem alerta', () => {
    expect(temEstoqueAlto(16, 2, PARAMETROS_PADRAO)).toBe(false);
  });

  it('D-08 item 6: sem venda e com estoque → alerta', () => {
    expect(temEstoqueAlto(5, 0, PARAMETROS_PADRAO)).toBe(true);
    expect(temEstoqueAlto(0, 0, PARAMETROS_PADRAO)).toBe(false);
  });

  it('N vem dos parâmetros', () => {
    expect(temEstoqueAlto(10, 2, { ...PARAMETROS_PADRAO, estoqueAltoSemanas: 4 })).toBe(true);
  });

  it('o alerta explica em semanas de venda', () => {
    const alerta = alertaEstoqueAlto({ id: '1028', descricao: 'SABONETE MARCAH 90G' }, 20, 2);
    expect(alerta.alerta).toBe('estoque_alto');
    expect(alerta.motivo).toContain('20');
    expect(alerta.motivo).toContain('10 semanas');
    const semVenda = alertaEstoqueAlto({ id: '1034', descricao: 'PRODUTO PARADO' }, 5, 0);
    expect(semVenda.motivo).toContain('não vendeu');
    expect(TEXTO_ALERTA.estoque_alto).toBe('Estoque alto');
  });
});

describe('RC-08: vendido fora do planograma', () => {
  it('RC-08: salgadinho vendido no período e ausente do relatório de estoque → "Revisar", sem sugestão', () => {
    const alerta = alertaForaDoPlanograma({ id: '9001', vendido: 15, descricao: 'SALGADINHO MARCAV 50G' });
    expect(alerta.alerta).toBe('fora_do_planograma');
    expect(alerta.produtoId).toBe('9001');
    expect(alerta.descricao).toBe('SALGADINHO MARCAV 50G');
    expect(alerta.motivo).toContain('15');
    expect(TEXTO_ALERTA.fora_do_planograma).toBe('Vendido fora do planograma');
  });

  it('sem descrição no relatório de vendas, usa o ID', () => {
    const alerta = alertaForaDoPlanograma({ id: '9002', vendido: 3 });
    expect(alerta.descricao).toBe('Produto 9002');
  });
});

describe('FR-014: sem preço', () => {
  it('FR-014: preço zerado ou vazio com necessidade → "Revisar", sem custo', () => {
    const alerta = alertaSemPreco({ id: '1032', descricao: 'PRODUTO SEM PRECO MARCAP' }, 9);
    expect(alerta.alerta).toBe('sem_preco');
    expect(alerta.motivo).toContain('9');
    expect(TEXTO_ALERTA.sem_preco).toBe('Sem preço');
  });
});

describe('estoque negativo (D-08 item 7)', () => {
  it('D-08 item 7: atual −2 é calculado como 0 e vira alerta', () => {
    const alerta = alertaQuantidadeNegativa({ id: '1033', descricao: 'PRODUTO NEGATIVO MARCAR' }, -2);
    expect(alerta.alerta).toBe('quantidade_negativa');
    expect(alerta.motivo).toContain('-2');
    expect(TEXTO_ALERTA.quantidade_negativa).toBe('Estoque negativo');
  });
});

describe('textos dos alertas na aba Revisar', () => {
  it('seguem o contrato da lista em Excel', () => {
    expect(TEXTO_ALERTA).toEqual({
      codigo_morto: 'Código sem venda e zerado',
      fora_do_planograma: 'Vendido fora do planograma',
      estoque_alto: 'Estoque alto',
      sem_preco: 'Sem preço',
      possivel_nao_lancado: 'Possível item não lançado',
      candidato_grupo: 'Possível duplicado ou similar',
      quantidade_negativa: 'Estoque negativo',
    });
  });
});

describe('RC-11: possível item não lançado (US3 cenário 7, FR-023)', () => {
  const LEITE = produto('l1', 'LEITE INTEGRAL MARCAL 1L', 'Frios e Laticínios', 5.49, 40, 0);
  const ULTIMA: UltimaLista = {
    geradaEm: '2026-12-13',
    itens: [{ produtoId: 'l1', descricao: 'LEITE INTEGRAL MARCAL 1L', quantidade: 33 }],
  };
  const PRECO_COMPRA = 5.49 * 0.67;
  const gerar = () => gerarLista(entrada([LEITE], { l1: 110 }, { ultimaLista: ULTIMA }));

  it('estavaNaListaAnterior: qualquer código dado que esteja na lista anterior', () => {
    expect(estavaNaListaAnterior(['l1'], ULTIMA)).toBe(true);
    expect(estavaNaListaAnterior(['x', 'l1'], ULTIMA)).toBe(true);
    expect(estavaNaListaAnterior(['x'], ULTIMA)).toBe(false);
    expect(estavaNaListaAnterior(['l1'], undefined)).toBe(false);
  });

  it('o alerta usa o dia e o mês da lista anterior', () => {
    const alerta = alertaPossivelNaoLancado({ id: 'l1', descricao: 'LEITE INTEGRAL MARCAL 1L' }, '2026-12-13');
    expect(alerta).toEqual({
      produtoId: 'l1',
      descricao: 'LEITE INTEGRAL MARCAL 1L',
      alerta: 'possivel_nao_lancado',
      motivo: 'Estava na lista de 13/12 e continua zerado. Confira se a compra foi lançada no sistema.',
    });
    expect(TEXTO_ALERTA.possivel_nao_lancado).toBe('Possível item não lançado');
  });

  it('um produto da lista anterior que continua com atual 0 fica aguardando confirmação, fora da lista', () => {
    const lista = gerar();
    expect(lista.itens).toHaveLength(1);
    expect(lista.itens[0]).toMatchObject({
      produtoId: 'l1',
      aguardandoConfirmacao: true,
      listaAnteriorEm: '2026-12-13',
      quantidadeSugerida: 33,
      quantidadeRevisada: 33,
    });
    expect(itensNaLista(lista.itens)).toEqual([]);
    expect(lista.subtotais).toEqual([]);
    expect(lista.totalPrevisto).toBe(0);
  });

  it('vai para "Revisar" com o texto da RC-11', () => {
    expect(gerar().revisar).toEqual([
      {
        produtoId: 'l1',
        descricao: 'LEITE INTEGRAL MARCAL 1L',
        alerta: 'possivel_nao_lancado',
        motivo: 'Estava na lista de 13/12 e continua zerado. Confira se a compra foi lançada no sistema.',
      },
    ]);
  });

  it('fica fora do arquivo (Lista e Detalhe) e aparece na aba Revisar', () => {
    const arquivo = montarArquivoLista(gerar());
    const aba = (nome: string) => arquivo.abas.find((candidata) => candidata.nome === nome)!;
    const textos = (nome: string) => aba(nome).linhas.flatMap((linha) => linha.map((celula) => String(celula.valor ?? '')));
    expect(textos('Lista').some((texto) => texto.includes('LEITE'))).toBe(false);
    expect(aba('Detalhe').linhas).toHaveLength(1); // só o cabeçalho
    expect(aba('Revisar').linhas.slice(1).map((linha) => [linha[0]?.valor, linha[2]?.valor])).toEqual([
      ['l1', 'Possível item não lançado'],
    ]);
  });

  it('a prioridade da RC-06 só aparece depois da confirmação', () => {
    const pendente = gerar().itens[0]!;
    expect(pendente.prioridade).toBe(false);
    const confirmado = confirmarNaoLancado(gerar(), 'l1', true).itens[0]!;
    expect(confirmado.prioridade).toBe(true);
  });

  it('confirmado ("Incluir mesmo assim"), entra normalmente e o alerta some', () => {
    const lista = confirmarNaoLancado(gerar(), 'l1', true);
    expect(lista.itens[0]).toMatchObject({ aguardandoConfirmacao: false, quantidadeRevisada: 33 });
    expect(itensNaLista(lista.itens).map((item) => item.produtoId)).toEqual(['l1']);
    expect(lista.totalPrevisto).toBeCloseTo(33 * PRECO_COMPRA, 10);
    expect(lista.subtotais.map((subtotal) => subtotal.categoria)).toEqual(['Frios e Laticínios']);
    expect(lista.revisar).toEqual([]);
  });

  it('"Não incluir": o item fica de fora, zerado no Detalhe, e o alerta some', () => {
    const lista = confirmarNaoLancado(gerar(), 'l1', false);
    expect(lista.itens[0]).toMatchObject({ aguardandoConfirmacao: false, quantidadeRevisada: 0, quantidadeSugerida: 33, total: 0 });
    expect(itensNaLista(lista.itens)).toEqual([]);
    expect(lista.totalPrevisto).toBe(0);
    expect(lista.revisar).toEqual([]);
  });

  it('confirmar um item que não aguarda confirmação não muda nada', () => {
    const lista = gerarLista(entrada([LEITE], { l1: 110 }));
    expect(confirmarNaoLancado(lista, 'l1', true)).toEqual(lista);
    expect(confirmarNaoLancado(lista, 'inexistente', false)).toEqual(lista);
  });

  it('com estoque, o produto da lista anterior entra normalmente', () => {
    const comEstoque = produto('l1', 'LEITE INTEGRAL MARCAL 1L', 'Frios e Laticínios', 5.49, 40, 2);
    const lista = gerarLista(entrada([comEstoque], { l1: 110 }, { ultimaLista: ULTIMA }));
    expect(lista.itens[0]).toMatchObject({ aguardandoConfirmacao: false });
    expect(lista.revisar.some((alerta) => alerta.alerta === 'possivel_nao_lancado')).toBe(false);
  });

  it('sem sugestão não há dúvida: zerado e sem venda só recebe o alerta de código morto', () => {
    const lista = gerarLista(entrada([LEITE], {}, { ultimaLista: ULTIMA }));
    expect(lista.itens).toEqual([]);
    expect(lista.revisar.map((alerta) => alerta.alerta)).toEqual(['codigo_morto']);
  });

  it('um zerado que não estava na lista anterior entra direto, como prioridade (RC-06)', () => {
    const lista = gerarLista(entrada([LEITE], { l1: 110 }));
    expect(lista.itens[0]).toMatchObject({ aguardandoConfirmacao: false, prioridade: true });
    expect(lista.itens[0]!.listaAnteriorEm).toBeUndefined();
  });

  it('vale para o grupo: um membro estava na lista anterior e o estoque somado é 0', () => {
    const antigo = produto('l2', 'LEITE INTEGRAL MARCAL 1L ANTIGO', 'Frios e Laticínios', 5.49, 40, 0);
    const grupos = [{ id: 'g1', tipo: 'mesmo_produto' as const, membros: ['l1', 'l2'], principal: 'l1', decididoEm: '2026-12-13' }];
    const ultimaDoAntigo: UltimaLista = { geradaEm: '2026-12-13', itens: [{ produtoId: 'l2', descricao: 'antigo', quantidade: 20 }] };
    const lista = gerarLista(entrada([LEITE, antigo], { l1: 110 }, { grupos, ultimaLista: ultimaDoAntigo }));
    expect(lista.itens).toHaveLength(1);
    expect(lista.itens[0]).toMatchObject({ produtoId: 'l1', aguardandoConfirmacao: true });
  });

  it('vale para o grupo: com estoque em outro código do grupo, não há dúvida', () => {
    const antigo = produto('l2', 'LEITE INTEGRAL MARCAL 1L ANTIGO', 'Frios e Laticínios', 5.49, 40, 5);
    const grupos = [{ id: 'g1', tipo: 'mesmo_produto' as const, membros: ['l1', 'l2'], principal: 'l1', decididoEm: '2026-12-13' }];
    const ultima: UltimaLista = { geradaEm: '2026-12-13', itens: [{ produtoId: 'l2', descricao: 'antigo', quantidade: 20 }] };
    const lista = gerarLista(entrada([LEITE, antigo], { l1: 110 }, { grupos, ultimaLista: ultima }));
    expect(lista.itens[0]).toMatchObject({ produtoId: 'l1', aguardandoConfirmacao: false });
  });

  it('as decisões do comprador sobrevivem ao recálculo (listaRevisada com confirmações)', () => {
    const dados = entrada([LEITE], { l1: 110 }, { ultimaLista: ULTIMA });
    expect(itensNaLista(listaRevisada(dados, {}, {}, {}).itens)).toEqual([]);
    expect(itensNaLista(listaRevisada(dados, {}, {}, { l1: true }).itens).map((item) => item.quantidadeRevisada)).toEqual([33]);
    expect(itensNaLista(listaRevisada(dados, {}, {}, { l1: false }).itens)).toEqual([]);
    // A quantidade revisada vale depois da confirmação.
    expect(itensNaLista(listaRevisada(dados, { l1: 20 }, {}, { l1: true }).itens).map((item) => item.quantidadeRevisada)).toEqual([20]);
  });
});
