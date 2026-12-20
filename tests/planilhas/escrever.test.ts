import { describe, expect, it } from 'vitest';
import { montarArquivoLista } from '../../src/planilhas/escrever';
import { arredondarCentavos } from '../../src/regras/precos';
import { recalcularTotais } from '../../src/regras/lista';
import type { AbaEscrita, ItemLista, ItemRevisar, ListaCompras } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { gravarPlanilhaEmBuffer, lerPlanilhaDeBuffer } from '../apoio/xlsx-node';

function item(parcial: Partial<ItemLista> & Pick<ItemLista, 'produtoId' | 'descricao' | 'categoria'>): ItemLista {
  const base: ItemLista = {
    vendaSemanal: 5,
    vendaConsiderada: 5,
    vendido: 50,
    atual: 2,
    par: 20,
    embalagem: 1,
    regraAplicada: 'RN-15',
    quantidadeSugerida: 6,
    quantidadeRevisada: 6,
    precoVenda: 9.99,
    precoCompra: 9.99 * 0.67,
    total: 0,
    motivo: 'vende ~5/sem · tem 2 · sugerido 6',
    prioridade: false,
    coberturaAcimaDeN: false,
    similares: [],
    aguardandoConfirmacao: false,
    origem: 'sugerido',
    ...parcial,
  };
  return { ...base, total: parcial.total ?? base.quantidadeRevisada * base.precoCompra };
}

const COCA = item({
  produtoId: '1001',
  descricao: 'Refrigerante cola lata 350 ml',
  categoria: 'Bebidas',
  embalagem: 12,
  quantidadeSugerida: 36,
  quantidadeRevisada: 36,
  precoVenda: 4.99,
  precoCompra: 4.99 * 0.67,
  vendaSemanal: 17.5,
  atual: 15,
  par: 60,
  motivo: 'vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)',
});
const PAO_A = item({
  produtoId: '1018',
  descricao: 'Pão de forma marca A 400 g',
  categoria: 'Mercearia',
  quantidadeSugerida: 6,
  quantidadeRevisada: 6,
  similares: [{ produtoId: '1019', descricao: 'Pão de forma marca B 400 g', vendido: 10, vendeMais: false, vendeIgual: false }],
});
const PAO_B = item({
  produtoId: '1019',
  descricao: 'Pão de forma marca B 400 g',
  categoria: 'Mercearia',
  quantidadeSugerida: 2,
  quantidadeRevisada: 2,
  similares: [{ produtoId: '1018', descricao: 'Pão de forma marca A 400 g', vendido: 40, vendeMais: true, vendeIgual: false }],
});
const LEITE = item({
  produtoId: '1029',
  descricao: 'Leite integral 1 L',
  categoria: 'Frios e Laticínios',
  atual: 0,
  prioridade: true,
  quantidadeSugerida: 33,
  quantidadeRevisada: 33,
  precoCompra: 5.49 * 0.67,
});
const CERVEJA = item({
  produtoId: '1012',
  descricao: 'Cerveja puro malte lata 350 ml',
  categoria: 'Bebidas',
  embalagem: 12,
  quantidadeSugerida: 12,
  quantidadeRevisada: 12,
  coberturaAcimaDeN: true,
  causaCobertura: 'embalagem',
  precoCompra: 7.99 * 0.67,
});
const AZEITE = item({
  produtoId: '1016',
  descricao: 'Azeite extra virgem 500 ml',
  categoria: 'Mercearia',
  quantidadeSugerida: 1,
  quantidadeRevisada: 1,
  regraAplicada: 'RN-12',
  coberturaAcimaDeN: true,
  causaCobertura: 'minimo_unidade',
  precoCompra: 26.99 * 0.67,
});

const REVISAR: ItemRevisar[] = [
  { produtoId: '1020', descricao: 'Chocolate antigo', alerta: 'codigo_morto', motivo: 'Sem vendas e zerado.' },
  { produtoId: '9001', descricao: 'Salgadinho', alerta: 'fora_do_planograma', motivo: 'Vendeu 15.' },
  { produtoId: '1028', descricao: 'Sabonete', alerta: 'estoque_alto', motivo: 'Tem 20.' },
  { produtoId: '1032', descricao: 'Sem preço', alerta: 'sem_preco', motivo: 'Preço zerado.' },
  { produtoId: '1029', descricao: 'Leite', alerta: 'possivel_nao_lancado', motivo: 'Estava na lista.' },
  { produtoId: '1018', descricao: 'Pão A × Pão B', alerta: 'candidato_grupo', motivo: 'Marcas parecidas.', par: ['1018', '1019'] },
  { produtoId: '1033', descricao: 'Negativo', alerta: 'quantidade_negativa', motivo: 'Estoque −2.' },
];

function montarLista(itens: ItemLista[], extras: Partial<ListaCompras> = {}): ListaCompras {
  return {
    data: '2026-12-20',
    periodo: { inicio: '2026-10-10', fim: '2026-12-18', dias: 70 },
    parametros: { ...PARAMETROS_PADRAO },
    itens,
    revisar: REVISAR,
    candidatos: [],
    ...recalcularTotais(itens),
    ...extras,
  };
}

const aba = (arquivo: ReturnType<typeof montarArquivoLista>, nome: string): AbaEscrita =>
  arquivo.abas.find((a) => a.nome === nome) as AbaEscrita;
const textoDe = (aba: AbaEscrita, linha: number, coluna = 0): string => String(aba.linhas[linha]?.[coluna]?.valor ?? '');
const linhaDe = (aba: AbaEscrita, comeco: string) => aba.linhas.find((l) => String(l[0]?.valor ?? '').startsWith(comeco));

describe('arquivo da lista (contracts/saida-lista-xlsx.md)', () => {
  const arquivo = montarArquivoLista(montarLista([COCA, PAO_A, PAO_B, LEITE, CERVEJA, AZEITE], { ajusteSemana: { percentuais: { Bebidas: 30 } } }));

  it('nome do arquivo e abas, nessa ordem', () => {
    expect(arquivo.nomeArquivo).toBe('lista-compras-2026-12-20.xlsx');
    expect(arquivo.abas.map((a) => a.nome)).toEqual(['Lista', 'Detalhe', 'Revisar']);
  });

  it('aba Lista: título, período com ajuste da semana, linha em branco e cabeçalho', () => {
    const lista = aba(arquivo, 'Lista');
    expect(textoDe(lista, 0)).toBe('Lista de compras — 20/12/2026');
    expect(textoDe(lista, 1)).toBe('Vendas de 10/10/2026 a 18/12/2026 (70 dias) · Ajuste da semana: Bebidas +30%');
    expect(lista.linhas[2]?.every((c) => c.valor === null)).toBe(true);
    expect(lista.linhas[3]?.map((c) => c.valor)).toEqual(['Produto', 'Qtd', 'Preço compra', 'Total']);
    expect(lista.linhas[3]?.every((c) => c.negrito)).toBe(true);
  });

  it('sem ajuste da semana, a linha 2 mostra só o período', () => {
    const semAjuste = montarArquivoLista(montarLista([COCA]));
    expect(textoDe(aba(semAjuste, 'Lista'), 1)).toBe('Vendas de 10/10/2026 a 18/12/2026 (70 dias)');
  });

  it('blocos de categoria em ordem alfabética, com subtotal em negrito, e TOTAL PREVISTO na última linha', () => {
    const lista = aba(arquivo, 'Lista');
    const primeiraColuna = lista.linhas.map((l) => String(l[0]?.valor ?? ''));
    const categorias = primeiraColuna.filter((t, i) => i >= 4 && ['Bebidas', 'Frios e Laticínios', 'Mercearia'].includes(t));
    expect(categorias).toEqual(['Bebidas', 'Frios e Laticínios', 'Mercearia']);
    for (const nome of ['Bebidas', 'Frios e Laticínios', 'Mercearia']) {
      expect(linhaDe(lista, nome)?.[0]?.negrito).toBe(true);
      expect(linhaDe(lista, `Subtotal ${nome}`)?.[0]?.negrito).toBe(true);
    }
    const ultima = lista.linhas[lista.linhas.length - 1]!;
    expect(ultima[0]?.valor).toBe('TOTAL PREVISTO');
    expect(ultima[0]?.negrito).toBe(true);
    const totais = recalcularTotais([COCA, PAO_A, PAO_B, LEITE, CERVEJA, AZEITE]);
    expect(ultima[3]?.valor).toBe(arredondarCentavos(totais.totalPrevisto));
  });

  it('Qtd é texto "36 (3 × 12)" com embalagem e número sem embalagem; valores em R$ com 2 casas', () => {
    const lista = aba(arquivo, 'Lista');
    const linhaCoca = linhaDe(lista, 'Refrigerante cola lata 350 ml')!;
    expect(linhaCoca[1]?.valor).toBe('36 (3 × 12)');
    expect(linhaCoca[2]?.valor).toBe(arredondarCentavos(4.99 * 0.67));
    expect(linhaCoca[2]?.formato).toBe('reais');
    expect(linhaCoca[3]?.valor).toBe(arredondarCentavos(36 * 4.99 * 0.67));
    const linhaPao = linhaDe(lista, 'Pão de forma marca A')!;
    expect(linhaPao[1]?.valor).toBe(6);
  });

  it('marcadores no fim da descrição, separados por " · "', () => {
    const lista = aba(arquivo, 'Lista');
    expect(textoDe(lista, lista.linhas.indexOf(linhaDe(lista, 'Leite integral')!))).toBe('Leite integral 1 L · ZERADO');
    expect(linhaDe(lista, 'Cerveja')?.[0]?.valor).toBe('Cerveja puro malte lata 350 ml · passa de 8 semanas (embalagem)');
    expect(linhaDe(lista, 'Azeite')?.[0]?.valor).toBe('Azeite extra virgem 500 ml · passa de 8 semanas (mínimo de 1)');
  });

  it('o número do marcador de cobertura segue o parâmetro N', () => {
    const outro = montarArquivoLista(
      montarLista([CERVEJA], { parametros: { ...PARAMETROS_PADRAO, estoqueAltoSemanas: 10 } }),
    );
    expect(linhaDe(aba(outro, 'Lista'), 'Cerveja')?.[0]?.valor).toBe('Cerveja puro malte lata 350 ml · passa de 10 semanas (embalagem)');
  });

  it('RN-19: marcadores de similar nos dois pães', () => {
    const lista = aba(arquivo, 'Lista');
    expect(linhaDe(lista, 'Pão de forma marca A')?.[0]?.valor).toBe('Pão de forma marca A 400 g · similar: Pão de forma marca B 400 g');
    expect(linhaDe(lista, 'Pão de forma marca B')?.[0]?.valor).toBe(
      'Pão de forma marca B 400 g · similar: Pão de forma marca A 400 g, que vende mais — pode ser removido',
    );
  });

  it('aba Detalhe: 11 colunas e uma linha por item', () => {
    const detalhe = aba(arquivo, 'Detalhe');
    expect(detalhe.linhas[0]?.map((c) => c.valor)).toEqual([
      'ID', 'Produto', 'Categoria', 'Atual', 'Par', 'Venda/sem', 'Sugerido', 'Revisado', 'Embalagem', 'Regra', 'Motivo',
    ]);
    expect(detalhe.linhas).toHaveLength(1 + 6);
    const linhaCoca = detalhe.linhas.find((l) => l[0]?.valor === '1001')!;
    expect(linhaCoca.map((c) => c.valor)).toEqual([
      '1001', 'Refrigerante cola lata 350 ml', 'Bebidas', 15, 60, 17.5, 36, 36, 12, 'RN-15',
      'vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)',
    ]);
    expect(linhaCoca[5]?.formato).toBe('decimal1');
    expect(detalhe.linhas.find((l) => l[0]?.valor === '1016')?.[9]?.valor).toBe('RN-12');
  });

  it('aba Revisar: 4 colunas e os textos de alerta do contrato', () => {
    const revisar = aba(arquivo, 'Revisar');
    expect(revisar.linhas[0]?.map((c) => c.valor)).toEqual(['ID', 'Produto', 'Alerta', 'Motivo']);
    expect(revisar.linhas.slice(1).map((l) => l[2]?.valor)).toEqual([
      'Código sem venda e zerado',
      'Vendido fora do planograma',
      'Estoque alto',
      'Sem preço',
      'Possível item não lançado',
      'Possível duplicado ou similar',
      'Estoque negativo',
    ]);
  });

  it('só valores: nenhuma célula é fórmula', () => {
    for (const planilha of arquivo.abas) {
      for (const linha of planilha.linhas) {
        for (const celula of linha) {
          if (typeof celula.valor === 'string') expect(celula.valor.startsWith('=')).toBe(false);
        }
      }
    }
  });

  it('sobrevive à gravação e à releitura do .xlsx', async () => {
    const buffer = await gravarPlanilhaEmBuffer(arquivo);
    const relido = await lerPlanilhaDeBuffer(buffer, arquivo.nomeArquivo);
    expect(relido.abas.map((a) => a.nome)).toEqual(['Lista', 'Detalhe', 'Revisar']);
    const lista = relido.abas[0]!;
    expect(lista.linhas[0]?.[0]).toBe('Lista de compras — 20/12/2026');
    const total = lista.linhas.find((l) => l[0] === 'TOTAL PREVISTO');
    expect(total?.[3]).toBe(arredondarCentavos(recalcularTotais([COCA, PAO_A, PAO_B, LEITE, CERVEJA, AZEITE]).totalPrevisto));
    expect(lista.linhas.find((l) => l[0] === 'Subtotal Bebidas')).toBeDefined();
    const detalhe = relido.abas[1]!;
    expect(detalhe.linhas.find((l) => l[0] === '1001')?.[7]).toBe(36);
  });
});

describe('US2: a lista revisada no arquivo', () => {
  const ZERADO_PELO_COMPRADOR = item({
    produtoId: '1030',
    descricao: 'Detergente 500 ml',
    categoria: 'Limpeza',
    quantidadeSugerida: 7,
    quantidadeRevisada: 0,
    total: 0,
  });
  const INCLUIDO = item({
    produtoId: '1003',
    descricao: 'Refrigerante laranja lata 350 ml',
    categoria: 'Bebidas',
    embalagem: 12,
    regraAplicada: 'incluido',
    origem: 'incluido',
    quantidadeSugerida: 0,
    quantidadeRevisada: 12,
    precoCompra: 4.99 * 0.67,
    motivo: 'incluído pelo comprador · vende ~17,5/sem · tem 30',
  });
  const arquivo = montarArquivoLista(montarLista([COCA, ZERADO_PELO_COMPRADOR, INCLUIDO]));

  it('a aba Lista só tem itens com Revisado maior que 0, e a categoria zerada some', () => {
    const lista = aba(arquivo, 'Lista');
    expect(linhaDe(lista, 'Detergente')).toBeUndefined();
    expect(linhaDe(lista, 'Limpeza')).toBeUndefined();
    expect(linhaDe(lista, 'Subtotal Limpeza')).toBeUndefined();
    expect(linhaDe(lista, 'Refrigerante laranja')?.[1]?.valor).toBe('12 (1 × 12)');
  });

  it('a aba Detalhe mantém os itens sugeridos ou incluídos, com Sugerido e Revisado, inclusive os zerados', () => {
    const detalhe = aba(arquivo, 'Detalhe');
    expect(detalhe.linhas).toHaveLength(1 + 3);
    const zerado = detalhe.linhas.find((l) => l[0]?.valor === '1030')!;
    expect(zerado[6]?.valor).toBe(7);
    expect(zerado[7]?.valor).toBe(0);
  });

  it('o item incluído aparece com a regra "incluído" e sugestão 0', () => {
    const incluido = aba(arquivo, 'Detalhe').linhas.find((l) => l[0]?.valor === '1003')!;
    expect(incluido[6]?.valor).toBe(0);
    expect(incluido[7]?.valor).toBe(12);
    expect(incluido[9]?.valor).toBe('incluído');
  });

  it('o TOTAL PREVISTO só soma os itens que contam', () => {
    const total = aba(arquivo, 'Lista').linhas.at(-1)!;
    expect(total[3]?.valor).toBe(arredondarCentavos(recalcularTotais([COCA, INCLUIDO]).totalPrevisto));
  });
});

describe('US6: os blocos de canal na aba Lista', () => {
  const COM_CANAL: ItemLista[] = [
    { ...COCA, canal: 'distribuidor' },
    { ...CERVEJA, canal: 'distribuidor' },
    { ...PAO_A, canal: 'fornecedor' },
    { ...PAO_B, canal: 'fornecedor' },
    { ...AZEITE, canal: 'atacadista' },
    LEITE, // sem canal registrado
  ];
  const arquivo = montarArquivoLista(montarLista(COM_CANAL));
  const lista = aba(arquivo, 'Lista');
  const totais = recalcularTotais(COM_CANAL);
  const bloco = (canal: string) => totais.blocosCanal!.find((candidato) => candidato.canal === canal)!;

  /** Os textos da primeira coluna entre a linha do canal e o subtotal dele, sem os marcadores do fim da descrição. */
  const dentroDoCanal = (aba: AbaEscrita, titulo: string): string[] => {
    const inicio = aba.linhas.findIndex((l) => l[0]?.valor === titulo);
    const fim = aba.linhas.findIndex((l) => l[0]?.valor === `Subtotal ${titulo}`);
    return aba.linhas.slice(inicio + 1, fim).map((l) => String(l[0]?.valor ?? '').split(' · ')[0]!);
  };

  it('a ordem das linhas em negrito: canal, categorias com subtotal e subtotal do canal, por canal, e o TOTAL PREVISTO', () => {
    const negritos = lista.linhas
      .slice(4)
      .filter((linha) => linha[0]?.negrito)
      .map((linha) => String(linha[0]?.valor));
    expect(negritos).toEqual([
      'Pedido a fornecedores',
      'Mercearia',
      'Subtotal Mercearia',
      'Subtotal Pedido a fornecedores',
      'Distribuidor de bebidas',
      'Bebidas',
      'Subtotal Bebidas',
      'Subtotal Distribuidor de bebidas',
      'Atacadista',
      'Mercearia',
      'Subtotal Mercearia',
      'Subtotal Atacadista',
      'Canal a definir',
      'Frios e Laticínios',
      'Subtotal Frios e Laticínios',
      'Subtotal Canal a definir',
      'TOTAL PREVISTO',
    ]);
  });

  it('a linha do canal tem só o nome, em negrito, e as outras colunas em branco', () => {
    for (const titulo of ['Pedido a fornecedores', 'Distribuidor de bebidas', 'Atacadista', 'Canal a definir']) {
      const linha = linhaDe(lista, titulo)!;
      expect(linha).toHaveLength(4);
      expect(linha[0]?.negrito).toBe(true);
      expect(linha.slice(1).map((celula) => celula.valor)).toEqual([null, null, null]);
    }
  });

  it('cada item fica dentro do canal e da categoria dele', () => {
    expect(dentroDoCanal(lista, 'Pedido a fornecedores')).toEqual([
      'Mercearia',
      'Pão de forma marca A 400 g',
      'Pão de forma marca B 400 g',
      'Subtotal Mercearia',
    ]);
    expect(dentroDoCanal(lista, 'Distribuidor de bebidas')).toEqual([
      'Bebidas',
      'Cerveja puro malte lata 350 ml',
      'Refrigerante cola lata 350 ml',
      'Subtotal Bebidas',
    ]);
    expect(dentroDoCanal(lista, 'Atacadista')).toEqual(['Mercearia', 'Azeite extra virgem 500 ml', 'Subtotal Mercearia']);
    expect(dentroDoCanal(lista, 'Canal a definir')).toEqual(['Frios e Laticínios', 'Leite integral 1 L', 'Subtotal Frios e Laticínios']);
  });

  it('o subtotal do canal fica na coluna Total, em negrito, em R$ com 2 casas', () => {
    for (const [titulo, canal] of [
      ['Pedido a fornecedores', 'fornecedor'],
      ['Distribuidor de bebidas', 'distribuidor'],
      ['Atacadista', 'atacadista'],
      ['Canal a definir', 'a_definir'],
    ] as const) {
      const linha = linhaDe(lista, `Subtotal ${titulo}`)!;
      expect(linha[0]?.negrito).toBe(true);
      expect(linha[3]).toMatchObject({ valor: arredondarCentavos(bloco(canal).subtotal), formato: 'reais', negrito: true });
      expect(linha[1]?.valor).toBeNull();
      expect(linha[2]?.valor).toBeNull();
    }
  });

  it('o subtotal da categoria dentro do canal é só o dos itens daquele canal', () => {
    const subtotaisDeMercearia = lista.linhas.filter((linha) => linha[0]?.valor === 'Subtotal Mercearia').map((linha) => linha[3]?.valor);
    expect(subtotaisDeMercearia).toEqual([
      arredondarCentavos(bloco('fornecedor').categorias[0]!.total),
      arredondarCentavos(bloco('atacadista').categorias[0]!.total),
    ]);
  });

  it('o TOTAL PREVISTO é o da semana, o mesmo da lista sem canais', () => {
    const total = lista.linhas.at(-1)!;
    expect(total[0]?.valor).toBe('TOTAL PREVISTO');
    expect(total[3]?.valor).toBe(arredondarCentavos(totais.totalPrevisto));
    const semCanais = montarArquivoLista(montarLista(COM_CANAL.map(({ canal: _canal, ...semCanal }) => semCanal)));
    expect(aba(semCanais, 'Lista').linhas.at(-1)![3]?.valor).toBe(total[3]?.valor);
  });

  it('cada linha de item mantém Produto, Qtd, Preço compra e Total, como na lista única', () => {
    const linha = linhaDe(lista, 'Refrigerante cola lata 350 ml')!;
    expect(linha).toHaveLength(4);
    expect(linha[0]?.quebraTexto).toBe(true);
    expect(linha[1]?.valor).toBe('36 (3 × 12)');
    expect(linha[2]).toMatchObject({ valor: arredondarCentavos(COCA.precoCompra), formato: 'reais' });
    expect(linha[3]).toMatchObject({ valor: arredondarCentavos(COCA.total), formato: 'reais' });
  });

  it('sem canal registrado, não há linhas de canal e a lista é a de sempre', () => {
    const unica = aba(montarArquivoLista(montarLista([COCA, PAO_A, LEITE])), 'Lista');
    for (const titulo of ['Pedido a fornecedores', 'Distribuidor de bebidas', 'Atacadista', 'Canal a definir']) {
      expect(linhaDe(unica, titulo)).toBeUndefined();
      expect(linhaDe(unica, `Subtotal ${titulo}`)).toBeUndefined();
    }
    expect(unica.linhas.filter((linha) => linha[0]?.negrito).map((linha) => String(linha[0]?.valor)).slice(1)).toEqual([
      'Produto',
      'Bebidas',
      'Subtotal Bebidas',
      'Frios e Laticínios',
      'Subtotal Frios e Laticínios',
      'Mercearia',
      'Subtotal Mercearia',
      'TOTAL PREVISTO',
    ]);
  });

  it('o canal que fica sem itens na revisão some da aba Lista, e o item zerado segue no Detalhe', () => {
    const zerado = { ...AZEITE, canal: 'atacadista' as const, quantidadeRevisada: 0, total: 0 };
    const itens = [...COM_CANAL.filter((item) => item.produtoId !== AZEITE.produtoId), zerado];
    const revisado = montarArquivoLista(montarLista(itens));
    expect(linhaDe(aba(revisado, 'Lista'), 'Atacadista')).toBeUndefined();
    expect(linhaDe(aba(revisado, 'Lista'), 'Subtotal Atacadista')).toBeUndefined();
    expect(linhaDe(aba(revisado, 'Lista'), 'Pedido a fornecedores')).toBeDefined();
    expect(aba(revisado, 'Detalhe').linhas.find((l) => l[0]?.valor === '1016')?.[7]?.valor).toBe(0);
  });

  it('a aba Detalhe e a aba Revisar não mudam com os canais', () => {
    const semCanais = montarArquivoLista(montarLista(COM_CANAL.map(({ canal: _canal, ...semCanal }) => semCanal)));
    expect(aba(arquivo, 'Detalhe')).toEqual(aba(semCanais, 'Detalhe'));
    expect(aba(arquivo, 'Revisar')).toEqual(aba(semCanais, 'Revisar'));
    expect(aba(arquivo, 'Detalhe').linhas[0]).toHaveLength(11);
  });

  it('sobrevive à gravação e à releitura do .xlsx, com os blocos de canal', async () => {
    const relido = await lerPlanilhaDeBuffer(await gravarPlanilhaEmBuffer(arquivo), arquivo.nomeArquivo);
    const linhas = relido.abas[0]!.linhas;
    expect(linhas.find((l) => l[0] === 'Pedido a fornecedores')).toBeDefined();
    expect(linhas.find((l) => l[0] === 'Subtotal Distribuidor de bebidas')?.[3]).toBe(arredondarCentavos(bloco('distribuidor').subtotal));
    expect(linhas.find((l) => l[0] === 'Subtotal Canal a definir')?.[3]).toBe(arredondarCentavos(bloco('a_definir').subtotal));
    expect(linhas.find((l) => l[0] === 'TOTAL PREVISTO')?.[3]).toBe(arredondarCentavos(totais.totalPrevisto));
  });
});
