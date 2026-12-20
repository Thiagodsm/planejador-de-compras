import { describe, expect, it } from 'vitest';
import {
  ajustarQuantidade,
  aplicarRevisoes,
  buscarProdutos,
  canalDoItem,
  confirmarNaoLancado,
  gerarLista,
  gerarListaLembrada,
  incluirProduto,
  itensDoCanalNaCategoria,
  itensNaLista,
  listaRevisada,
  recalcularTotais,
  revisarQuantidade,
  ultimaListaDe,
} from '../../src/regras/lista';
import { arredondarCentavos } from '../../src/regras/precos';
import type { ListaCompras, RegistroProduto } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { entrada, produto } from '../apoio/entradas';
import { lerEntradaDeExemplo } from '../apoio/fixture';

const COCA = produto('c1', 'REFRIG. COLA LATA 350ML', 'Bebidas', 4.99, 60, 15);
const DETERGENTE = produto('l1', 'DETERGENTE 500ML', 'Limpeza', 2.49, 12, 2);

describe('RN-03: só entra o que precisa comprar', () => {
  it('RN-03: item com sugestão 0 não aparece na lista', () => {
    const cheia = produto('c2', 'REFRIG. GUARANA LATA 350ML', 'Bebidas', 4.99, 60, 40);
    const lista = gerarLista(entrada([COCA, cheia], { c1: 175, c2: 175 }));
    expect(itensNaLista(lista.itens).map((item) => item.produtoId)).toEqual(['c1']);
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['c1']);
  });
});

describe('RN-11 e FR-018: lista completa, por categoria', () => {
  it('traz todas as categorias com sugestão, em ordem alfabética', () => {
    const produtos = [
      produto('m1', 'FERMENTO 100G', 'Mercearia', 8, 10, 1),
      DETERGENTE,
      COCA,
      produto('h1', 'SABONETE 90G', 'Higiene', 2.99, 10, 1),
    ];
    const lista = gerarLista(entrada(produtos, { m1: 20, l1: 30, c1: 175, h1: 30 }));
    expect(lista.subtotais.map((subtotal) => subtotal.categoria)).toEqual([
      'Bebidas',
      'Higiene',
      'Limpeza',
      'Mercearia',
    ]);
  });

  it('dentro da categoria, as prioridades (zeradas que vendem) vêm primeiro e depois a descrição', () => {
    const produtos = [
      produto('d1', 'BALA BETA', 'Doces', 1, 20, 1),
      produto('d2', 'BALA ALFA', 'Doces', 1, 20, 1),
      produto('d3', 'BALA ZEBRA', 'Doces', 1, 20, 0),
    ];
    const lista = gerarLista(entrada(produtos, { d1: 50, d2: 50, d3: 50 }));
    expect(itensNaLista(lista.itens).map((item) => item.descricao)).toEqual(['BALA ZEBRA', 'BALA ALFA', 'BALA BETA']);
    expect(itensNaLista(lista.itens)[0]?.prioridade).toBe(true);
    expect(itensNaLista(lista.itens)[1]?.prioridade).toBe(false);
  });
});

describe('US4: os registros por produto chegam às sugestões', () => {
  const ENERGETICO = produto('e1', 'ENERGETICO MARCAM 473ML', 'Bebidas', 12.99, 12, 1);
  const PAO = produto('p1', 'PAO DE FORMA MARCAA 400G', 'Mercearia', 9.99, 20, 3);
  const SUCO = produto('s1', 'SUCO MARCAS UVA 1L', 'Bebidas', 8.99, 24, 3);

  it('US4 cenário 1: a embalagem registrada arredonda a sugestão (energético 3/sem, atual 1: de 8 para 6)', () => {
    const vendas = { e1: 30 };
    const sem = gerarLista(entrada([ENERGETICO], vendas));
    expect(sem.itens[0]).toMatchObject({ quantidadeSugerida: 8, embalagem: 1 });
    const com = gerarLista(entrada([ENERGETICO], vendas, { registros: [{ produtoId: 'e1', embalagem: 6 }] }));
    expect(com.itens[0]).toMatchObject({ quantidadeSugerida: 6, quantidadeRevisada: 6, embalagem: 6 });
  });

  it('US4 cenário 4: o pão de forma (4/sem, par 20) com reposição de 1,5 semana: atual 3 → 3, e não 9', () => {
    const vendas = { p1: 40 };
    expect(gerarLista(entrada([PAO], vendas)).itens[0]?.quantidadeSugerida).toBe(9);
    const registrado = gerarLista(entrada([PAO], vendas, { registros: [{ produtoId: 'p1', reposicaoSemanas: 1.5 }] }));
    expect(registrado.itens[0]?.quantidadeSugerida).toBe(3);
    expect(registrado.totalPrevisto).toBeCloseTo(3 * 9.99 * 0.67, 6);
  });

  it('US4 cenário 4: com atual 6 e reposição de 1,5 semana, o pão não entra na lista', () => {
    const paoCheio = produto('p1', 'PAO DE FORMA MARCAA 400G', 'Mercearia', 9.99, 20, 6);
    const lista = gerarLista(entrada([paoCheio], { p1: 40 }, { registros: [{ produtoId: 'p1', reposicaoSemanas: 1.5 }] }));
    expect(lista.itens).toEqual([]);
  });

  it('o registro de um produto vale só para ele: os outros seguem o padrão', () => {
    const lista = gerarLista(
      entrada([PAO, SUCO], { p1: 40, s1: 40 }, { registros: [{ produtoId: 's1', embalagem: 6 }] }),
    );
    const pao = lista.itens.find((item) => item.produtoId === 'p1');
    const suco = lista.itens.find((item) => item.produtoId === 's1');
    expect(pao).toMatchObject({ quantidadeSugerida: 9, embalagem: 1 });
    expect(suco).toMatchObject({ embalagem: 6 });
    expect(suco!.quantidadeSugerida % 6).toBe(0);
  });

  it('um registro de produto que não está no planograma é ignorado, sem erro', () => {
    const lista = gerarLista(entrada([PAO], { p1: 40 }, { registros: [{ produtoId: '9999', embalagem: 6 }] }));
    expect(lista.itens).toHaveLength(1);
    expect(lista.itens[0]?.quantidadeSugerida).toBe(9);
  });

  it('o produto incluído pelo comprador também usa a embalagem registrada', () => {
    const base = entrada([ENERGETICO], {}, { registros: [{ produtoId: 'e1', embalagem: 6 }] });
    const resultado = incluirProduto(gerarLista(base), 'e1', 6, base);
    if ('erro' in resultado) throw new Error(resultado.erro);
    expect(resultado.lista.itens[0]).toMatchObject({ origem: 'incluido', embalagem: 6, quantidadeRevisada: 6 });
  });
});

describe('US5: os parâmetros mudam os preços e as sugestões', () => {
  const quantidadesRN15 = (lista: ListaCompras): Record<string, number> =>
    Object.fromEntries(lista.itens.filter((item) => item.regraAplicada === 'RN-15').map((item) => [item.produtoId, item.quantidadeSugerida]));

  it('US5 cenário 1: com percentual de compra de 30%, um item de R$ 3,99 passa a custar R$ 2,79, e os totais acompanham', () => {
    const uva = produto('u1', 'REFRIG. UVA LATA 350ML', 'Bebidas', 3.99, 20, 5);
    const lista = gerarLista(entrada([uva], { u1: 40 }, { parametros: { ...PARAMETROS_PADRAO, percentualCompra: 0.3 } }));
    const item = lista.itens[0]!;
    expect(arredondarCentavos(item.precoCompra)).toBe(2.79);
    expect(item.total).toBeCloseTo(item.quantidadeRevisada * 3.99 * 0.7, 9);
    expect(lista.totalPrevisto).toBeCloseTo(item.total, 9);
    expect(lista.subtotais).toEqual([{ categoria: 'Bebidas', total: item.total }]);
    expect(lista.parametros.percentualCompra).toBe(0.3);

    const padrao = gerarLista(entrada([uva], { u1: 40 })).itens[0]!;
    expect(arredondarCentavos(padrao.precoCompra)).toBe(2.67);
  });

  it('US5 cenário 1: na fixture, só os preços e os totais mudam com 30%; as quantidades ficam as mesmas', async () => {
    const padrao = gerarLista(await lerEntradaDeExemplo());
    const trinta = gerarLista(await lerEntradaDeExemplo(undefined, { parametros: { ...PARAMETROS_PADRAO, percentualCompra: 0.3 } }));
    expect(trinta.itens.map((item) => [item.produtoId, item.quantidadeSugerida])).toEqual(
      padrao.itens.map((item) => [item.produtoId, item.quantidadeSugerida]),
    );
    const uva = trinta.itens.find((item) => item.produtoId === '1004')!;
    expect(arredondarCentavos(uva.precoCompra)).toBe(2.79);
    expect(trinta.totalPrevisto).toBeGreaterThan(padrao.totalPrevisto);
    expect(trinta.totalPrevisto).toBeCloseTo(padrao.itens.reduce((soma, item) => soma + item.quantidadeRevisada * item.precoVenda * 0.7, 0), 6);
  });

  it('US5 cenário 2: com cobertura de 4 semanas, as quantidades sobem, limitadas pelo par e arredondadas pela embalagem', async () => {
    const padrao = gerarLista(await lerEntradaDeExemplo());
    const quatro = gerarLista(await lerEntradaDeExemplo(undefined, { parametros: { ...PARAMETROS_PADRAO, coberturaSemanas: 4 } }));

    expect(quantidadesRN15(padrao)).toMatchObject({ '1001': 24, '1005': 12, '1018': 9, '1029': 33 });
    expect(quantidadesRN15(quatro)).toEqual({
      '1001': 36, '1002': 48, '1004': 12, '1005': 18, '1006': 24, '1007': 22, '1008': 11, '1009': 12, '1010': 13, '1011': 36,
      '1012': 12, '1013': 7, '1018': 13, '1019': 3, '1022': 4, '1027': 17, '1029': 40, '1030': 10, '1031': 7, '1033': 12,
    });

    // 1029: a cobertura pediria 44, mas o par (40) é o teto.
    const leite = quatro.itens.find((item) => item.produtoId === '1029')!;
    expect(leite.quantidadeSugerida).toBe(leite.par - leite.atual);
    expect(leite.motivo).toContain('limitado pelo par');
    // Embalagens: os itens de múltiplos continuam em múltiplos.
    for (const item of quatro.itens.filter((candidato) => candidato.embalagem > 1)) {
      expect(item.quantidadeSugerida % item.embalagem, `múltiplo de ${item.embalagem} em ${item.produtoId}`).toBe(0);
    }
  });

  it('o gatilho, o item caro, as semanas do giro baixo e o limite de giro baixo também vêm dos parâmetros', () => {
    const parametros = (mudanca: Partial<typeof PARAMETROS_PADRAO>) => ({ parametros: { ...PARAMETROS_PADRAO, ...mudanca } });

    // Gatilho: vende 2 por semana e tem 3. Com o gatilho de 1,5 semana (= 3) não compra; com 2 semanas (= 4), compra 3.
    const refri = produto('r1', 'REFRIG. LATA 350ML', 'Mercearia', 4, 20, 3);
    expect(gerarLista(entrada([refri], { r1: 20 })).itens).toEqual([]);
    expect(gerarLista(entrada([refri], { r1: 20 }, parametros({ gatilhoSemanas: 2 }))).itens[0]?.quantidadeSugerida).toBe(3);

    // Item caro e semanas do giro baixo: azeite de R$ 26,99 que vende ~0,5 por semana, com 1 em estoque.
    const azeite = produto('a1', 'AZEITE 500ML', 'Mercearia', 26.99, 6, 1);
    const vendas = { a1: 5 };
    expect(gerarLista(entrada([azeite], vendas)).itens[0]).toMatchObject({ regraAplicada: 'RN-12', quantidadeSugerida: 2 });
    expect(gerarLista(entrada([azeite], vendas, parametros({ limiteCaro: 30 }))).itens[0]?.regraAplicada).toBe('RN-16');
    expect(gerarLista(entrada([azeite], vendas, parametros({ semanasGiroBaixo: 8 }))).itens[0]?.quantidadeSugerida).toBe(4);

    // Limite de giro baixo: com 0,4 por semana como limite, o azeite zerado deixa de ser giro baixo e segue a RN-15.
    const zerado = produto('a2', 'AZEITE 500ML', 'Mercearia', 26.99, 6, 0);
    const vendasDoZerado = { a2: 5 };
    expect(gerarLista(entrada([zerado], vendasDoZerado)).itens[0]?.regraAplicada).toBe('RN-12');
    expect(gerarLista(entrada([zerado], vendasDoZerado, parametros({ limiteGiroBaixo: 0.4 }))).itens[0]).toMatchObject({
      regraAplicada: 'RN-15',
      quantidadeSugerida: 2,
    });
  });
});

describe('US6: a lista por canal de compra', () => {
  const REFRI = produto('c1', 'REFRIG. COLA LATA 350ML', 'Bebidas', 4.99, 60, 15);
  const CERVEJA = produto('c2', 'CERVEJA PURO MALTE LATA 350ML', 'Bebidas', 5.99, 60, 10);
  const LEITE = produto('f1', 'LEITE INTEGRAL 1L', 'Frios e Laticínios', 5.49, 40, 4);
  const IOGURTE = produto('f2', 'IOGURTE NATURAL 170G', 'Frios e Laticínios', 3.5, 30, 2);
  const FERMENTO = produto('m1', 'FERMENTO 100G', 'Mercearia', 8, 10, 1);
  const SABAO = produto('l1', 'DETERGENTE 500ML', 'Limpeza', 2.49, 12, 2);
  const CHEIO = produto('h1', 'SABONETE 90G', 'Higiene', 2.99, 10, 10); // nada a comprar
  const PRODUTOS = [REFRI, CERVEJA, LEITE, IOGURTE, FERMENTO, SABAO, CHEIO];
  const VENDAS = { c1: 175, c2: 150, f1: 120, f2: 60, m1: 20, l1: 30, h1: 30 };
  const CANAIS: RegistroProduto[] = [
    { produtoId: 'c1', canal: 'distribuidor' },
    { produtoId: 'f1', canal: 'fornecedor' },
    { produtoId: 'f2', canal: 'fornecedor' },
    { produtoId: 'm1', canal: 'atacadista' },
  ];
  const comCanais = gerarLista(entrada(PRODUTOS, VENDAS, { registros: CANAIS }));
  const semCanais = gerarLista(entrada(PRODUTOS, VENDAS));

  /** A soma dos totais dos itens, escolhidos pelo ID, sem arredondar. */
  const totalDe = (...ids: string[]): number =>
    comCanais.itens.filter((item) => ids.includes(item.produtoId)).reduce((soma, item) => soma + item.total, 0);

  it('os seis produtos do cenário entram na lista, e o de estoque cheio não', () => {
    expect(comCanais.itens.map((item) => item.produtoId).sort()).toEqual(['c1', 'c2', 'f1', 'f2', 'l1', 'm1']);
  });

  it('cenário 1: a lista sai por canal, na ordem Pedido a fornecedores, Distribuidor de bebidas, Atacadista e Canal a definir', () => {
    expect(comCanais.blocosCanal?.map((bloco) => [bloco.canal, bloco.titulo])).toEqual([
      ['fornecedor', 'Pedido a fornecedores'],
      ['distribuidor', 'Distribuidor de bebidas'],
      ['atacadista', 'Atacadista'],
      ['a_definir', 'Canal a definir'],
    ]);
  });

  it('dentro de cada canal, por categoria em ordem alfabética, e a mesma categoria pode estar em dois canais', () => {
    expect(comCanais.blocosCanal?.map((bloco) => bloco.categorias.map((categoria) => categoria.categoria))).toEqual([
      ['Frios e Laticínios'],
      ['Bebidas'],
      ['Mercearia'],
      ['Bebidas', 'Limpeza'],
    ]);
  });

  it('cenário 1: há subtotal por canal e por categoria, e o TOTAL PREVISTO é o da semana inteira', () => {
    const [fornecedor, distribuidor, atacadista, aDefinir] = comCanais.blocosCanal ?? [];
    expect(fornecedor?.subtotal).toBeCloseTo(totalDe('f1', 'f2'), 9);
    expect(distribuidor?.subtotal).toBeCloseTo(totalDe('c1'), 9);
    expect(atacadista?.subtotal).toBeCloseTo(totalDe('m1'), 9);
    expect(aDefinir?.subtotal).toBeCloseTo(totalDe('c2', 'l1'), 9);
    expect(fornecedor?.categorias[0]?.total).toBeCloseTo(totalDe('f1', 'f2'), 9);
    expect(aDefinir?.categorias[0]?.total).toBeCloseTo(totalDe('c2'), 9);
    expect(aDefinir?.categorias[1]?.total).toBeCloseTo(totalDe('l1'), 9);

    const somaDosCanais = (comCanais.blocosCanal ?? []).reduce((soma, bloco) => soma + bloco.subtotal, 0);
    expect(somaDosCanais).toBeCloseTo(comCanais.totalPrevisto, 9);
    expect(comCanais.totalPrevisto).toBeCloseTo(semCanais.totalPrevisto, 9);
    // Os subtotais por categoria da semana continuam inteiros: somam os canais.
    expect(comCanais.subtotais.find((subtotal) => subtotal.categoria === 'Bebidas')?.total).toBeCloseTo(totalDe('c1', 'c2'), 9);
  });

  it('o canal não muda o que se compra nem o quanto, só como a lista é dividida', () => {
    const quantidades = (lista: ListaCompras) => lista.itens.map((item) => [item.produtoId, item.quantidadeSugerida]);
    expect(quantidades(comCanais)).toEqual(quantidades(semCanais));
  });

  it('cenário 2: o produto sem canal registrado vai para "Canal a definir"', () => {
    const cerveja = comCanais.itens.find((item) => item.produtoId === 'c2')!;
    expect(cerveja.canal).toBeUndefined();
    expect(canalDoItem(cerveja)).toBe('a_definir');
    expect(itensDoCanalNaCategoria(comCanais.itens, 'a_definir', 'Bebidas').map((item) => item.produtoId)).toEqual(['c2']);
    expect(itensDoCanalNaCategoria(comCanais.itens, 'a_definir', 'Limpeza').map((item) => item.produtoId)).toEqual(['l1']);
  });

  it('o item com canal registrado fica no canal dele e em mais nenhum', () => {
    const refri = comCanais.itens.find((item) => item.produtoId === 'c1')!;
    expect(canalDoItem(refri)).toBe('distribuidor');
    expect(itensDoCanalNaCategoria(comCanais.itens, 'distribuidor', 'Bebidas').map((item) => item.produtoId)).toEqual(['c1']);
    expect(itensDoCanalNaCategoria(comCanais.itens, 'fornecedor', 'Bebidas')).toEqual([]);
  });

  it('os itens de um canal e categoria vêm na ordem da lista (a mesma da lista única)', () => {
    const esperado = comCanais.itens.filter((item) => item.categoria === 'Frios e Laticínios').map((item) => item.produtoId);
    expect(itensDoCanalNaCategoria(comCanais.itens, 'fornecedor', 'Frios e Laticínios').map((item) => item.produtoId)).toEqual(esperado);
  });

  it('FR-018: sem nenhum canal registrado, a lista é única, como antes', () => {
    expect(semCanais.blocosCanal).toBeUndefined();
    expect('blocosCanal' in semCanais).toBe(false);
    expect(semCanais.subtotais.map((subtotal) => subtotal.categoria)).toEqual(['Bebidas', 'Frios e Laticínios', 'Limpeza', 'Mercearia']);
  });

  it('um canal registrado num produto que não está na lista não divide a lista', () => {
    const lista = gerarLista(entrada(PRODUTOS, VENDAS, { registros: [{ produtoId: 'h1', canal: 'fornecedor' }] }));
    expect(lista.itens.some((item) => item.produtoId === 'h1')).toBe(false);
    expect(lista.blocosCanal).toBeUndefined();
  });

  it('o canal do item de um grupo de mesmo produto é o do principal', () => {
    const promo = produto('f9', 'LEITE INTEGRAL 1L PROMO', 'Frios e Laticínios', 5.49, 40, 0);
    const grupos = [{ id: 'g1', tipo: 'mesmo_produto' as const, membros: ['f1', 'f9'], principal: 'f1', decididoEm: '2026-12-13' }];
    const registros: RegistroProduto[] = [
      { produtoId: 'f1', canal: 'fornecedor' },
      { produtoId: 'f9', canal: 'atacadista' },
    ];
    const lista = gerarLista(entrada([LEITE, promo], { f1: 120 }, { grupos, registros }));
    expect(lista.itens.map((item) => [item.produtoId, item.canal])).toEqual([['f1', 'fornecedor']]);
    expect(lista.blocosCanal?.map((bloco) => bloco.canal)).toEqual(['fornecedor']);
  });

  it('zerar na revisão tira o item do canal, e o canal que fica sem itens some', () => {
    const semFermento = revisarQuantidade(comCanais, 'm1', 0);
    expect(semFermento.blocosCanal?.map((bloco) => bloco.canal)).toEqual(['fornecedor', 'distribuidor', 'a_definir']);
    const somaDosCanais = (semFermento.blocosCanal ?? []).reduce((soma, bloco) => soma + bloco.subtotal, 0);
    expect(somaDosCanais).toBeCloseTo(semFermento.totalPrevisto, 9);
    expect(semFermento.totalPrevisto).toBeCloseTo(comCanais.totalPrevisto - totalDe('m1'), 9);
  });

  it('mudar a quantidade de um item refaz o subtotal do canal dele', () => {
    const mais = revisarQuantidade(comCanais, 'c1', 48);
    const refri = mais.itens.find((item) => item.produtoId === 'c1')!;
    expect(mais.blocosCanal?.find((bloco) => bloco.canal === 'distribuidor')?.subtotal).toBeCloseTo(48 * refri.precoCompra, 9);
    expect(mais.blocosCanal?.find((bloco) => bloco.canal === 'fornecedor')?.subtotal).toBeCloseTo(totalDe('f1', 'f2'), 9);
  });

  it('se todos os itens com canal saem na revisão, a lista volta a ser única', () => {
    let lista = comCanais;
    for (const id of ['c1', 'f1', 'f2', 'm1']) lista = revisarQuantidade(lista, id, 0);
    expect(lista.blocosCanal).toBeUndefined();
    expect('blocosCanal' in lista).toBe(false);
    expect(lista.subtotais.map((subtotal) => subtotal.categoria)).toEqual(['Bebidas', 'Limpeza']);
  });

  it('um produto incluído pelo comprador entra no canal do seu registro', () => {
    const base = entrada(PRODUTOS, VENDAS, { registros: [...CANAIS, { produtoId: 'h1', canal: 'atacadista' }] });
    const incluido = incluirProduto(gerarLista(base), 'h1', 12, base);
    if (!('lista' in incluido)) throw new Error(incluido.erro);
    expect(incluido.lista.itens.find((item) => item.produtoId === 'h1')?.canal).toBe('atacadista');
    const atacadista = incluido.lista.blocosCanal?.find((bloco) => bloco.canal === 'atacadista');
    expect(atacadista?.categorias.map((categoria) => categoria.categoria)).toEqual(['Higiene', 'Mercearia']);
    expect(atacadista?.subtotal).toBeCloseTo(totalDe('m1') + 12 * 2.99 * 0.67, 9);
  });

  it('o item que aguarda confirmação (RC-11) não entra nos subtotais do canal', () => {
    const ultimaLista = { geradaEm: '2026-12-13', itens: [{ produtoId: 'm1', descricao: 'FERMENTO 100G', quantidade: 5 }] };
    const zerado = produto('m1', 'FERMENTO 100G', 'Mercearia', 8, 10, 0);
    const lista = gerarLista(entrada([REFRI, zerado], { c1: 175, m1: 20 }, { registros: CANAIS, ultimaLista }));
    expect(lista.itens.find((item) => item.produtoId === 'm1')?.aguardandoConfirmacao).toBe(true);
    expect(lista.blocosCanal?.map((bloco) => bloco.canal)).toEqual(['distribuidor']);
    const confirmada = confirmarNaoLancado(lista, 'm1', true);
    expect(confirmada.blocosCanal?.map((bloco) => bloco.canal)).toEqual(['distribuidor', 'atacadista']);
  });
});

describe('RN-02: totais sem arredondar', () => {
  it('RN-02: total do item = quantidade × preço de compra, e o TOTAL PREVISTO soma os itens sem arredondar', () => {
    const a = produto('a', 'PRODUTO A', 'Mercearia', 3.99, 12, 0);
    const b = produto('b', 'PRODUTO B', 'Mercearia', 3.49, 10, 3);
    const lista = gerarLista(entrada([a, b], { a: 40, b: 40 }));
    const itemA = lista.itens.find((item) => item.produtoId === 'a');
    const itemB = lista.itens.find((item) => item.produtoId === 'b');
    expect(itemA?.quantidadeSugerida).toBe(12); // repõe até 3 semanas (12), e o teto é par − atual = 12
    expect(itemB?.quantidadeSugerida).toBe(7); // faltam 9, mas o teto é par − atual = 7
    const esperado = (itemA?.quantidadeRevisada ?? 0) * 3.99 * 0.67 + (itemB?.quantidadeRevisada ?? 0) * 3.49 * 0.67;
    expect(lista.totalPrevisto).toBeCloseTo(esperado, 10);
    expect(lista.subtotais).toHaveLength(1);
    expect(lista.subtotais[0]?.total).toBeCloseTo(esperado, 10);
  });
});

describe('motivo exibido em cada item (SC-011)', () => {
  it('US1 cenário 2: "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)"', () => {
    const lista = gerarLista(entrada([COCA], { c1: 175 }));
    expect(lista.itens[0]?.motivo).toBe('vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)');
    expect(lista.itens[0]?.regraAplicada).toBe('RN-15');
  });

  it('item sem embalagem não mostra a conta de múltiplos', () => {
    const lista = gerarLista(entrada([DETERGENTE], { l1: 30 }));
    expect(lista.itens[0]?.motivo).toBe('vende ~3/sem · tem 2 · sugerido 7');
  });

  it('o teto do par aparece no motivo', () => {
    const limitado = produto('b1', 'BISCOITO 100G', 'Mercearia', 3.49, 10, 3);
    const lista = gerarLista(entrada([limitado], { b1: 40 }));
    expect(lista.itens[0]?.quantidadeSugerida).toBe(7);
    expect(lista.itens[0]?.motivo).toContain('limitado pelo par');
  });

  it('o giro baixo aparece no motivo', () => {
    const fermento = produto('f1', 'FERMENTO 100G', 'Mercearia', 8, 10, 2);
    const azeite = produto('f2', 'AZEITE 500ML', 'Mercearia', 26.99, 4, 1);
    const lista = gerarLista(entrada([fermento, azeite], { f1: 5, f2: 2 }));
    const motivoFermento = lista.itens.find((item) => item.produtoId === 'f1')?.motivo;
    const motivoAzeite = lista.itens.find((item) => item.produtoId === 'f2')?.motivo;
    expect(motivoFermento).toContain('giro baixo: pede com 2 ou menos');
    expect(motivoAzeite).toContain('item caro: pede com 1');
  });

  it('cobertura acima de N semanas aparece no motivo e marca o item', () => {
    const azeite = produto('f2', 'AZEITE 500ML', 'Mercearia', 26.99, 4, 1);
    const lista = gerarLista(entrada([azeite], { f2: 2 }));
    expect(lista.itens[0]?.coberturaAcimaDeN).toBe(true);
    expect(lista.itens[0]?.causaCobertura).toBe('minimo_unidade');
    expect(lista.itens[0]?.motivo).toContain('passa de 8 semanas pelo mínimo de 1 unidade');
  });
});

describe('RN-17: ajuste da semana na lista', () => {
  const ajuste = { percentuais: { Bebidas: 30 } };
  const cocaAtual23 = produto('c1', 'REFRIG. COLA LATA 350ML', 'Bebidas', 4.99, 60, 23);

  it('RN-17 (cenário 12): +30% em Bebidas muda só Bebidas', () => {
    const base = gerarLista(entrada([cocaAtual23, DETERGENTE], { c1: 175, l1: 30 }));
    const comAjuste = gerarLista(entrada([cocaAtual23, DETERGENTE], { c1: 175, l1: 30 }, { ajusteSemana: ajuste }));
    const qtd = (lista: typeof base, id: string) => lista.itens.find((item) => item.produtoId === id)?.quantidadeSugerida;
    expect(qtd(comAjuste, 'c1')).toBe(36);
    expect(qtd(comAjuste, 'l1')).toBe(qtd(base, 'l1'));
    expect(comAjuste.ajusteSemana).toEqual(ajuste);
  });

  it('RN-17 (cenário 13): a mesma entrada sem ajuste volta a 24', () => {
    const lista = gerarLista(entrada([cocaAtual23], { c1: 175 }));
    expect(lista.itens[0]?.quantidadeSugerida).toBe(24);
    expect(lista.ajusteSemana).toBeUndefined();
  });

  it('o motivo mostra o ajuste', () => {
    const lista = gerarLista(entrada([cocaAtual23], { c1: 175 }, { ajusteSemana: ajuste }));
    expect(lista.itens[0]?.motivo).toBe(
      'vende ~22,8/sem · tem 23 · sugerido 36 (3 × 12) · +30% da semana · limitado pelo par',
    );
  });
});

describe('alertas na geração', () => {
  it('RC-05, RC-07, RC-08, FR-014 e estoque negativo vão para "Revisar", sem sugestão', () => {
    const produtos = [
      produto('k1', 'KITKAT ANTIGO', 'Doces', 4.99, 24, 0),
      produto('s1', 'SABONETE', 'Higiene', 2.99, 10, 20),
      produto('p1', 'SEM PRECO', 'Mercearia', 0, 10, 0),
      produto('n1', 'NEGATIVO', 'Mercearia', 4, 12, -2),
    ];
    const lista = gerarLista(entrada(produtos, { s1: 20, p1: 30, n1: 30, x9: 15 }));
    const alertas = lista.revisar.map((item) => `${item.produtoId}:${item.alerta}`).sort();
    expect(alertas).toEqual(
      ['k1:codigo_morto', 'n1:quantidade_negativa', 'p1:sem_preco', 's1:estoque_alto', 'x9:fora_do_planograma'].sort(),
    );
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['n1']);
    expect(lista.itens[0]?.prioridade).toBe(true);
  });
});

describe('determinismo', () => {
  it('a mesma entrada gera a mesma saída, na mesma ordem', () => {
    const produtos = [DETERGENTE, COCA, produto('m1', 'FERMENTO 100G', 'Mercearia', 8, 10, 1)];
    const vendas = { c1: 175, l1: 30, m1: 20 };
    expect(gerarLista(entrada(produtos, vendas))).toEqual(gerarLista(entrada(produtos, vendas)));
  });
});

// ---------- US2: revisar e ajustar a lista ----------

describe('RN-07 e US2: conferência física, o comprador revisa a quantidade', () => {
  const PC_COCA = 4.99 * 0.67;
  const PC_DETERGENTE = 2.49 * 0.67;
  const base = () => gerarLista(entrada([COCA, DETERGENTE], { c1: 175, l1: 30 }));

  it('US2 cenário 1: mudar a quantidade recalcula o total do item, o subtotal e o TOTAL PREVISTO', () => {
    const revisada = revisarQuantidade(base(), 'c1', 24);
    const item = revisada.itens.find((i) => i.produtoId === 'c1');
    expect(item?.quantidadeRevisada).toBe(24);
    expect(item?.quantidadeSugerida).toBe(36); // a sugestão original fica guardada (SC-005)
    expect(item?.total).toBeCloseTo(24 * PC_COCA, 10);
    expect(revisada.subtotais.find((s) => s.categoria === 'Bebidas')?.total).toBeCloseTo(24 * PC_COCA, 10);
    expect(revisada.totalPrevisto).toBeCloseTo(24 * PC_COCA + 7 * PC_DETERGENTE, 10);
  });

  it('RN-07 e US2 cenário 2: o comprador acha a mercadoria não lançada de um item sugerido e zera a sugestão: o item sai da lista e o total é recalculado, mas ele continua em itens para o Detalhe', () => {
    const zerada = revisarQuantidade(base(), 'l1', 0);
    expect(itensNaLista(zerada.itens).map((i) => i.produtoId)).toEqual(['c1']);
    expect(zerada.itens).toHaveLength(2);
    expect(zerada.itens.find((i) => i.produtoId === 'l1')?.quantidadeSugerida).toBe(7);
    expect(zerada.subtotais.map((s) => s.categoria)).toEqual(['Bebidas']);
    expect(zerada.totalPrevisto).toBeCloseTo(36 * PC_COCA, 10);
  });

  it('a quantidade revisada nunca fica negativa', () => {
    expect(revisarQuantidade(base(), 'l1', -3).itens.find((i) => i.produtoId === 'l1')?.quantidadeRevisada).toBe(0);
  });

  it('produto que não está na lista não muda nada', () => {
    const lista = base();
    expect(revisarQuantidade(lista, 'inexistente', 5)).toEqual(lista);
  });

  it('o motivo do item não muda quando o comprador revisa a quantidade', () => {
    const antes = base().itens.find((i) => i.produtoId === 'c1')?.motivo;
    expect(revisarQuantidade(base(), 'c1', 24).itens.find((i) => i.produtoId === 'c1')?.motivo).toBe(antes);
  });

  it('recalcularTotais ignora os itens zerados', () => {
    const itens = base().itens.map((i) => (i.produtoId === 'l1' ? { ...i, quantidadeRevisada: 0, total: 0 } : i));
    expect(recalcularTotais(itens).totalPrevisto).toBeCloseTo(36 * PC_COCA, 10);
  });
});

describe('US2: botões − e + andam de uma embalagem', () => {
  it('soma e subtrai uma embalagem, sem passar de 0', () => {
    expect(ajustarQuantidade(36, 12, 1)).toBe(48);
    expect(ajustarQuantidade(36, 12, -1)).toBe(24);
    expect(ajustarQuantidade(6, 12, -1)).toBe(0);
    expect(ajustarQuantidade(0, 12, -1)).toBe(0);
    expect(ajustarQuantidade(5, 1, 1)).toBe(6);
    expect(ajustarQuantidade(5, 1, -1)).toBe(4);
  });

  it('com embalagem inválida, anda de 1 em 1', () => {
    expect(ajustarQuantidade(5, 0, 1)).toBe(6);
  });
});

describe('US2: incluir produto do planograma', () => {
  const CAFE = produto('p9', 'CAFE TORRADO 500G', 'Mercearia', 18.9, 10, 8);
  const SEM_PRECO = produto('s0', 'PRODUTO SEM PRECO', 'Mercearia', 0, 10, 1);
  const entradaX = entrada([COCA, DETERGENTE, CAFE, SEM_PRECO], { c1: 175, l1: 30, p9: 20 });
  const base = () => gerarLista(entradaX);

  it('US2 cenário 3: o item entra na sua categoria, com origem e regra "incluido", preço, total e motivo', () => {
    const resultado = incluirProduto(base(), 'p9', 6, entradaX);
    if (!('lista' in resultado)) throw new Error(resultado.erro);
    const item = resultado.lista.itens.find((i) => i.produtoId === 'p9');
    expect(item).toMatchObject({
      origem: 'incluido',
      regraAplicada: 'incluido',
      categoria: 'Mercearia',
      quantidadeSugerida: 0,
      quantidadeRevisada: 6,
      aguardandoConfirmacao: false,
    });
    expect(item?.precoCompra).toBeCloseTo(18.9 * 0.67, 10);
    expect(item?.total).toBeCloseTo(6 * 18.9 * 0.67, 10);
    expect(item?.motivo).toContain('incluído pelo comprador');
    expect(resultado.lista.subtotais.map((s) => s.categoria)).toEqual(['Bebidas', 'Limpeza', 'Mercearia']);
    expect(resultado.lista.totalPrevisto).toBeCloseTo(base().totalPrevisto + 6 * 18.9 * 0.67, 10);
  });

  it('o item incluído que vende fica na ordem da categoria, com as prioridades primeiro', () => {
    const zerado = produto('p8', 'ARROZ 5KG', 'Mercearia', 25, 10, 0);
    const e = entrada([CAFE, zerado], { p9: 20, p8: 5 });
    const resultado = incluirProduto(gerarLista(e), 'p9', 2, e);
    if (!('lista' in resultado)) throw new Error(resultado.erro);
    expect(itensNaLista(resultado.lista.itens).map((i) => i.produtoId)).toEqual(['p8', 'p9']);
  });

  it('um produto que já está na lista tem a quantidade ajustada, sem duplicar', () => {
    const resultado = incluirProduto(base(), 'c1', 48, entradaX);
    if (!('lista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.lista.itens.filter((i) => i.produtoId === 'c1')).toHaveLength(1);
    const item = resultado.lista.itens.find((i) => i.produtoId === 'c1');
    expect(item?.quantidadeRevisada).toBe(48);
    expect(item?.origem).toBe('sugerido');
  });

  it('um produto que o comprador zerou volta à lista quando é incluído de novo', () => {
    const zerada = revisarQuantidade(base(), 'l1', 0);
    const resultado = incluirProduto(zerada, 'l1', 3, entradaX);
    if (!('lista' in resultado)) throw new Error(resultado.erro);
    expect(resultado.lista.itens.filter((i) => i.produtoId === 'l1')).toHaveLength(1);
    expect(resultado.lista.itens.find((i) => i.produtoId === 'l1')?.quantidadeRevisada).toBe(3);
  });

  it('FR-014: produto sem preço é recusado, com a orientação', () => {
    expect(incluirProduto(base(), 's0', 3, entradaX)).toEqual({
      erro: 'Este produto está sem preço no relatório de estoque. Corrija o preço antes de incluir.',
    });
  });

  it('quantidade zero, negativa ou inválida é recusada', () => {
    for (const quantidade of [0, -2, Number.NaN]) {
      expect(incluirProduto(base(), 'p9', quantidade, entradaX)).toEqual({ erro: 'Informe uma quantidade maior que zero.' });
    }
  });

  it('produto que não está no relatório de estoque é recusado', () => {
    expect(incluirProduto(base(), 'zzz', 3, entradaX)).toEqual({ erro: 'Produto não encontrado no relatório de estoque.' });
  });
});

describe('US2: busca no planograma pela descrição', () => {
  const produtos = [
    produto('1001', 'REFRIGERANTE COLA LATA 350ML', 'Bebidas', 4.99, 60, 15),
    produto('1002', 'Café Pilão 500g', 'Mercearia', 18.9, 10, 8),
    produto('1003', 'REFRIGERANTE GUARANA LATA 350ML', 'Bebidas', 4.99, 60, 15),
  ];

  it('ignora acentos e maiúsculas', () => {
    expect(buscarProdutos(produtos, 'cafe pilao').map((p) => p.id)).toEqual(['1002']);
    expect(buscarProdutos(produtos, 'CAFÉ').map((p) => p.id)).toEqual(['1002']);
  });

  it('todas as palavras digitadas precisam aparecer, em qualquer ordem', () => {
    expect(buscarProdutos(produtos, '350 lata cola').map((p) => p.id)).toEqual(['1001']);
  });

  it('acha pelo ID e devolve em ordem de descrição', () => {
    expect(buscarProdutos(produtos, '1003').map((p) => p.id)).toEqual(['1003']);
    expect(buscarProdutos(produtos, 'lata').map((p) => p.id)).toEqual(['1001', '1003']);
  });

  it('busca vazia não devolve nada, e o limite vale', () => {
    expect(buscarProdutos(produtos, '   ')).toEqual([]);
    expect(buscarProdutos(produtos, 'lata', 1)).toHaveLength(1);
  });
});

describe('US2: as revisões sobrevivem ao recálculo', () => {
  const CAFE = produto('p9', 'CAFE TORRADO 500G', 'Mercearia', 18.9, 10, 8);
  const SEM_PRECO = produto('s0', 'PRODUTO SEM PRECO', 'Mercearia', 0, 10, 1);
  const entradaX = entrada([COCA, DETERGENTE, CAFE, SEM_PRECO], { c1: 175, l1: 30, p9: 20 });

  it('listaRevisada aplica as quantidades revisadas e os produtos incluídos sobre a lista nova', () => {
    const lista = listaRevisada(entradaX, { c1: 24, l1: 0 }, { p9: 6 });
    const quantidades = Object.fromEntries(itensNaLista(lista.itens).map((i) => [i.produtoId, i.quantidadeRevisada]));
    expect(quantidades).toEqual({ c1: 24, p9: 6 });
    expect(lista.totalPrevisto).toBeCloseTo(24 * 4.99 * 0.67 + 6 * 18.9 * 0.67, 10);
  });

  it('inclusão zerada, produto sem preço e ID desconhecido são ignorados', () => {
    const lista = aplicarRevisoes(gerarLista(entradaX), entradaX, { zzz: 5 }, { p9: 0, s0: 3, yyy: 2 });
    expect(lista).toEqual(gerarLista(entradaX));
  });

  it('sem revisões, a lista é a mesma gerada', () => {
    expect(listaRevisada(entradaX, {}, {})).toEqual(gerarLista(entradaX));
  });
});

describe('SC-010: o cálculo da semana é lembrado enquanto a entrada é a mesma', () => {
  const CAFE = produto('p9', 'CAFE TORRADO 500G', 'Mercearia', 18.9, 10, 8);
  const entradaX = entrada([COCA, DETERGENTE, CAFE], { c1: 175, l1: 30, p9: 20 });

  it('a mesma entrada devolve a mesma lista, e é igual ao cálculo feito do zero', () => {
    const primeira = gerarListaLembrada(entradaX);
    expect(gerarListaLembrada(entradaX)).toBe(primeira);
    expect(primeira).toEqual(gerarLista(entradaX));
  });

  it('uma entrada nova (parâmetros ou registros diferentes) é calculada de novo', () => {
    const antes = gerarListaLembrada(entradaX);
    const outra = { ...entradaX, parametros: { ...entradaX.parametros, percentualCompra: 0.5 } };
    const depois = gerarListaLembrada(outra);
    expect(depois).not.toBe(antes);
    expect(depois.totalPrevisto).not.toBeCloseTo(antes.totalPrevisto, 6);
    expect(depois).toEqual(gerarLista(outra));
    expect(gerarListaLembrada(entradaX)).toBe(antes);
  });

  it('listaRevisada não altera a lista lembrada: as revisões de uma chamada não vazam para a seguinte', () => {
    const base = gerarListaLembrada(entradaX);
    const copiaDaBase = structuredClone(base);
    const revisada = listaRevisada(entradaX, { c1: 24, l1: 0 }, { p9: 6 });
    expect(revisada).not.toEqual(base);
    expect(base).toEqual(copiaDaBase);
    expect(listaRevisada(entradaX, {}, {})).toEqual(copiaDaBase);
    // Revisar duas vezes seguidas dá o mesmo resultado, sem acumular nada entre as chamadas.
    expect(listaRevisada(entradaX, { c1: 24, l1: 0 }, { p9: 6 })).toEqual(revisada);
  });

  it('confirmar um item não lançado (RC-11) também não suja a lista lembrada', () => {
    const zerado = produto('m1', 'FERMENTO 100G', 'Mercearia', 8, 10, 0);
    const ultimaLista = { geradaEm: '2026-12-13', itens: [{ produtoId: 'm1', descricao: 'FERMENTO 100G', quantidade: 5 }] };
    const comAnterior = entrada([COCA, zerado], { c1: 175, m1: 20 }, { ultimaLista });
    const base = gerarListaLembrada(comAnterior);
    expect(base.itens.find((item) => item.produtoId === 'm1')?.aguardandoConfirmacao).toBe(true);
    const copiaDaBase = structuredClone(base);
    const confirmada = listaRevisada(comAnterior, {}, {}, { m1: true });
    expect(confirmada.itens.find((item) => item.produtoId === 'm1')?.aguardandoConfirmacao).toBe(false);
    expect(base).toEqual(copiaDaBase);
    expect(gerarListaLembrada(comAnterior).itens.find((item) => item.produtoId === 'm1')?.aguardandoConfirmacao).toBe(true);
  });
});

describe('RC-11: a lista baixada vira a lista da semana anterior', () => {
  const CAFE = produto('p9', 'CAFE TORRADO 500G', 'Mercearia', 18.9, 10, 8);
  const entradaX = entrada([COCA, DETERGENTE, CAFE], { c1: 175, l1: 30, p9: 20 });

  it('guarda a data da geração e os itens com quantidade maior que 0', () => {
    const lista = listaRevisada(entradaX, { c1: 24, l1: 0 }, { p9: 6 });
    expect(ultimaListaDe(lista)).toEqual({
      geradaEm: '2026-12-20',
      itens: [
        { produtoId: 'c1', descricao: 'REFRIG. COLA LATA 350ML', quantidade: 24 },
        { produtoId: 'p9', descricao: 'CAFE TORRADO 500G', quantidade: 6 },
      ],
    });
  });

  it('o item zerado pelo comprador não conta, e uma lista sem itens vale', () => {
    const lista = listaRevisada(entradaX, { c1: 0, l1: 0 }, {});
    expect(ultimaListaDe(lista)).toEqual({ geradaEm: '2026-12-20', itens: [] });
  });
});
