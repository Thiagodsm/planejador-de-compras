// US3: candidatos a grupo (D-09, FR-019 e FR-022), grupos de mesmo produto (RN-06), marcas similares (RN-19)
// e as invariantes das decisões do comprador (FR-020).

import { describe, expect, it } from 'vitest';
import {
  aplicarGrupos,
  chaveDoPar,
  detalharProdutos,
  sugerirCandidatos,
  tokensDescricao,
  validarDecisao,
} from '../../src/regras/grupos';
import { gerarLista, itensNaLista } from '../../src/regras/lista';
import { marcadorSimilar } from '../../src/regras/texto';
import type { DecisaoGrupo, ProdutoInativo } from '../../src/regras/tipos';
import { entrada, produto } from '../apoio/entradas';
import { lerEntradaDeExemplo } from '../apoio/fixture';

const DATA = '2026-12-19';

function grupo(id: string, tipo: DecisaoGrupo['tipo'], membros: string[], principal?: string): DecisaoGrupo {
  return { id, tipo, membros, ...(principal ? { principal } : {}), decididoEm: DATA };
}

function inativo(produtoId: string): ProdutoInativo {
  return { produtoId, decididoEm: DATA };
}

// ---------- D-09: a descrição normalizada ----------

describe('tokensDescricao (D-09)', () => {
  it('expande as abreviações: CHOC, REFRIG, REFRI e ENERG', () => {
    expect([...tokensDescricao('CHOC MARCAY BRANCO').palavras].sort()).toEqual(['BRANCO', 'CHOCOLATE', 'MARCAY']);
    expect(tokensDescricao('REFRIG. MARCAF COLA').palavras.has('REFRIGERANTE')).toBe(true);
    expect(tokensDescricao('REFRI MARCAF COLA').palavras.has('REFRIGERANTE')).toBe(true);
    expect(tokensDescricao('ENERG MARCAM').palavras.has('ENERGETICO')).toBe(true);
  });

  it('separa o tamanho do resto da descrição', () => {
    const lata = tokensDescricao('REFRIG. MARCAF COLA LATA 350ML');
    expect(lata.tamanho).toEqual({ unidade: 'ML', valor: 350 });
    expect([...lata.palavras].some((palavra) => /\d/.test(palavra))).toBe(false);
    expect(tokensDescricao('REFRIGERANTE MARCAF COLA 2L').tamanho).toEqual({ unidade: 'ML', valor: 2000 });
    expect(tokensDescricao('CHOCOLATE MARCAZ 85G').tamanho).toEqual({ unidade: 'G', valor: 85 });
    expect(tokensDescricao('ESPONJA MARCAO').tamanho).toBeNull();
  });

  it('liga COM, C/, SEM e S/ à palavra seguinte, porque "com sal" e "sem sal" são produtos diferentes', () => {
    for (const descricao of ['MARGARINA MARCAQ C/ SAL 500G', 'MARGARINA MARCAQ COM SAL 500G', 'MARGARINA MARCAQ C/SAL 500G']) {
      expect(tokensDescricao(descricao).palavras.has('COM:SAL'), descricao).toBe(true);
    }
    for (const descricao of ['MARGARINA MARCAQ S/ SAL 500G', 'MARGARINA MARCAQ SEM SAL 500G', 'MARGARINA MARCAQ S/SAL 500G']) {
      expect(tokensDescricao(descricao).palavras.has('SEM:SAL'), descricao).toBe(true);
    }
  });

  it('palavras que só começam com COM ou SEM não contam como "com" e "sem"', () => {
    const palavras = tokensDescricao('COMPOTA DE MACA MARCAX SEMENTE 400G').palavras;
    expect(palavras.has('COMPOTA')).toBe(true);
    expect(palavras.has('SEMENTE')).toBe(true);
    expect([...palavras].some((palavra) => palavra.includes(':'))).toBe(false);
  });

  it('deixa de lado as palavras genéricas, de embalagem e neutras', () => {
    expect([...tokensDescricao('PAO DE FORMA MARCAA TRADICIONAL 400G').palavras].sort()).toEqual(['FORMA', 'MARCAA', 'PAO']);
    expect([...tokensDescricao('SUCO DE UVA MARCAS GARRAFA PET 1L').palavras].sort()).toEqual(['MARCAS', 'SUCO', 'UVA']);
    expect([...tokensDescricao('DOCE DE LEITE MARCAD POTE UN 400G').palavras].sort()).toEqual(['DOCE', 'LEITE', 'MARCAD']);
  });

  it('palavras promocionais saem e marcam o código como promocional', () => {
    const promo = tokensDescricao('CHOC MARCAY 80G BRANCO 20% GRATIS');
    expect(promo.promocional).toBe(true);
    expect([...promo.palavras].sort()).toEqual(['BRANCO', 'CHOCOLATE', 'MARCAY']);
    expect(tokensDescricao('SABAO MARCAB LEVE 3 PAGUE 2').promocional).toBe(true);
    expect(tokensDescricao('BISCOITO MARCAB BRINDE 100G').promocional).toBe(true);
    expect(tokensDescricao('CHOCOLATE BRANCO MARCAY 80G').promocional).toBe(false);
  });

  it('não diferencia acentos nem maiúsculas', () => {
    expect(tokensDescricao('Creme dental Marcat Tripla Ação 90g').normalizada).toBe(
      tokensDescricao('CREME DENTAL MARCAT TRIPLA ACAO 90G').normalizada,
    );
  });
});

describe('chaveDoPar', () => {
  it('põe o menor ID primeiro, em qualquer ordem', () => {
    expect(chaveDoPar('1019', '1018')).toBe('1018|1019');
    expect(chaveDoPar('1018', '1019')).toBe('1018|1019');
  });

  it('compara IDs numéricos como números', () => {
    expect(chaveDoPar('1000', '999')).toBe('999|1000');
  });
});

// ---------- D-09: os candidatos ----------

describe('sugerirCandidatos: a fixture (US3 cenário 5)', () => {
  it('saem exatamente os 5 pares esperados, com o motivo de cada um', async () => {
    const candidatos = sugerirCandidatos(await lerEntradaDeExemplo());
    const pares = candidatos.map((candidato) => `${candidato.a}|${candidato.b}|${candidato.motivo}|${candidato.texto}`).sort();
    expect(pares).toEqual([
      '1018|1019|marca_similar|possível marca similar',
      '1020|1021|nome_contido|nome contido no outro',
      '1022|1023|descricao_identica|descrição idêntica',
      '1024|1025|codigo_promocional|código promocional',
      '1026|1027|nome_contido|nome contido no outro, com gramatura diferente',
    ]);
  });

  it('US3 cenário 5: sabores e versões não viram candidatos (1001 a 1004 e 1006)', async () => {
    const candidatos = sugerirCandidatos(await lerEntradaDeExemplo());
    const envolvidos = new Set(candidatos.flatMap((candidato) => [candidato.a, candidato.b]));
    for (const id of ['1001', '1002', '1003', '1004', '1005', '1006', '1007']) expect(envolvidos.has(id), id).toBe(false);
  });

  it('o primeiro código do par é o menor, e todos aparecem como novos na primeira geração', async () => {
    for (const candidato of sugerirCandidatos(await lerEntradaDeExemplo())) {
      expect(Number(candidato.a)).toBeLessThan(Number(candidato.b));
      expect(candidato.novo).toBe(true);
    }
  });

  it('marca os pares que têm venda ou estoque nos dois códigos e põe esses primeiro', async () => {
    const candidatos = sugerirCandidatos(await lerEntradaDeExemplo());
    const ativos = Object.fromEntries(candidatos.map((candidato) => [`${candidato.a}|${candidato.b}`, candidato.ativosNosDois]));
    expect(ativos).toEqual({
      '1018|1019': true, // os dois vendem
      '1020|1021': false, // o 1020 está zerado e sem venda
      '1022|1023': true, // 1022 vende e 1023 tem estoque
      '1024|1025': false, // o 1025 está zerado e sem venda
      '1026|1027': false, // o 1026 está zerado e sem venda
    });
    const ordem = candidatos.map((candidato) => candidato.ativosNosDois);
    expect(ordem).toEqual([...ordem].sort((x, y) => Number(y) - Number(x)));
  });
});

describe('sugerirCandidatos: o que não é candidato', () => {
  const sal = [
    produto('m1', 'MARGARINA MARCAQ C/ SAL 500G', 'Mercearia', 8, 10, 3),
    produto('m2', 'MARGARINA MARCAQ S/ SAL 500G', 'Mercearia', 8, 10, 3),
  ];

  it('"com sal" e "sem sal" são produtos diferentes', () => {
    expect(sugerirCandidatos(entrada(sal, { m1: 10, m2: 10 }))).toEqual([]);
  });

  it('tamanhos de dimensões diferentes ou mais de 20% distantes: refrigerante de 2 L e lata de 350 ml', () => {
    const produtos = [
      produto('r1', 'REFRIGERANTE MARCAF COLA 2L', 'Bebidas', 9.99, 30, 5),
      produto('r2', 'REFRIG. MARCAF COLA LATA 350ML', 'Bebidas', 4.99, 60, 23),
    ];
    expect(sugerirCandidatos(entrada(produtos, { r1: 50, r2: 175 }))).toEqual([]);
    // Até 20% de diferença ainda é variação de gramatura (100 g e 80 g); 30% (100 g e 70 g) já não é.
    const gramas = [
      produto('g1', 'CHOCOLATE MARCAZ 100G', 'Doces', 13.9, 17, 1),
      produto('g2', 'CHOCOLATE MARCAZ 70G', 'Doces', 13.9, 17, 1),
    ];
    expect(sugerirCandidatos(entrada(gramas, { g1: 5, g2: 5 }))).toEqual([]);
    const limite = [
      produto('g1', 'CHOCOLATE MARCAZ 100G', 'Doces', 13.9, 17, 1),
      produto('g2', 'CHOCOLATE MARCAZ 80G', 'Doces', 13.9, 17, 1),
    ];
    expect(sugerirCandidatos(entrada(limite)).map((candidato) => candidato.motivo)).toEqual(['variacao_gramatura']);
    const volume = [produto('v1', 'SUCO MARCAS UVA 1L', 'Bebidas', 8, 24, 3), produto('v2', 'SUCO MARCAS UVA 200G', 'Bebidas', 8, 24, 3)];
    expect(sugerirCandidatos(entrada(volume))).toEqual([]);
  });

  it('versão: tradicional × integral, normal × zero, normal × light, normal × diet', () => {
    const pares: [string, string][] = [
      ['PAO DE FORMA MARCAA TRADICIONAL 400G', 'PAO DE FORMA MARCAA INTEGRAL 400G'],
      ['REFRIG. MARCAF COLA 350ML', 'REFRIG. MARCAF COLA ZERO 350ML'],
      ['IOGURTE MARCAL 170G', 'IOGURTE MARCAL LIGHT 170G'],
      ['GELATINA MARCAD 30G', 'GELATINA MARCAD DIET 30G'],
      ['LEITE MARCAL 1L', 'LEITE MARCAL DESNATADO 1L'],
    ];
    for (const [a, b] of pares) {
      const produtos = [produto('a', a, 'Mercearia', 5, 10, 1), produto('b', b, 'Mercearia', 5, 10, 1)];
      expect(sugerirCandidatos(entrada(produtos, { a: 10, b: 10 })), `${a} × ${b}`).toEqual([]);
    }
  });

  it('sabores: a marca similar não vale quando a palavra que difere é um sabor', () => {
    const produtos = [
      produto('f1', 'REFRIGERANTE MARCAF LARANJA 2L', 'Bebidas', 9, 30, 5),
      produto('f2', 'REFRIGERANTE MARCAF UVA 2L', 'Bebidas', 9, 30, 5),
    ];
    expect(sugerirCandidatos(entrada(produtos, { f1: 50, f2: 50 }))).toEqual([]);
  });

  it('a mesma descrição em categorias diferentes não é candidata', () => {
    const produtos = [
      produto('a', 'CAIXA ORGANIZADORA MARCAX 5L', 'Casa', 20, 5, 1),
      produto('b', 'CAIXA ORGANIZADORA MARCAX 5L', 'Utilidades', 20, 5, 1),
    ];
    expect(sugerirCandidatos(entrada(produtos, { a: 5, b: 5 }))).toEqual([]);
  });

  it('a categoria é comparada sem diferença de maiúsculas e acentos', () => {
    const produtos = [
      produto('a', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 10, 1),
      produto('b', 'DOCE DE LEITE MARCAD 400G', 'MERCEARIA', 8.5, 10, 1),
    ];
    expect(sugerirCandidatos(entrada(produtos)).map((candidato) => candidato.motivo)).toEqual(['descricao_identica']);
  });

  it('são só pares: três cadastros iguais dão três pares, e nunca um grupo', () => {
    const produtos = ['a', 'b', 'c'].map((id) => produto(id, 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 10, 1));
    const chaves = sugerirCandidatos(entrada(produtos)).map((candidato) => `${candidato.a}|${candidato.b}`);
    expect(chaves.sort()).toEqual(['a|b', 'a|c', 'b|c']);
  });
});

describe('sugerirCandidatos: os motivos que a spec cita', () => {
  const unico = (produtos: ReturnType<typeof produto>[]) => sugerirCandidatos(entrada(produtos));

  it('descrição idêntica: "COM SAL 250 G" × "C/SAL POTE 250G" e os dois IDs do doce de leite com preços diferentes', () => {
    const margarina = unico([
      produto('m1', 'MARGARINA MARCAQ COM SAL 250 G', 'Mercearia', 7, 10, 1),
      produto('m2', 'MARGARINA MARCAQ C/SAL POTE 250G', 'Mercearia', 7, 10, 1),
    ]);
    expect(margarina.map((c) => c.motivo)).toEqual(['descricao_identica']);
    const doce = unico([
      produto('d1', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 10, 1),
      produto('d2', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 9.5, 10, 1),
    ]);
    expect(doce.map((c) => c.motivo)).toEqual(['descricao_identica']);
  });

  it('código promocional: "GALAK 80G 20% GRÁTIS" × "GALAK 80G"', () => {
    const candidatos = unico([
      produto('g1', 'CHOCOLATE BRANCO GALAK 80G', 'Doces', 13.5, 17, 8),
      produto('g2', 'CHOC GALAK 80G BRANCO 20% GRATIS', 'Doces', 13.5, 17, 0),
    ]);
    expect(candidatos.map((c) => c.motivo)).toEqual(['codigo_promocional']);
  });

  it('código promocional exige o mesmo tamanho', () => {
    const candidatos = unico([
      produto('g1', 'CHOCOLATE BRANCO GALAK 80G', 'Doces', 13.5, 17, 8),
      produto('g2', 'CHOC GALAK 90G BRANCO LEVE MAIS', 'Doces', 13.5, 17, 0),
    ]);
    expect(candidatos.map((c) => c.motivo)).not.toContain('codigo_promocional');
  });

  it('variação de gramatura: o mesmo nome em 85 g e 80 g (Alpino)', () => {
    const candidatos = unico([
      produto('a1', 'CHOCOLATE ALPINO 85G', 'Doces', 6, 17, 0),
      produto('a2', 'CHOCOLATE ALPINO 80G', 'Doces', 6, 17, 4),
    ]);
    expect(candidatos.map((c) => [c.motivo, c.texto])).toEqual([['variacao_gramatura', 'variação de gramatura']]);
  });

  it('nome contido no outro: código antigo × novo (KitKat)', () => {
    const candidatos = unico([
      produto('k1', 'KITKAT AO LEITE 41,5G', 'Doces', 4.99, 24, 0),
      produto('k2', 'NESTLE KITKAT AO LEITE 41,5G', 'Doces', 4.99, 70, 20),
    ]);
    expect(candidatos.map((c) => [c.motivo, c.texto])).toEqual([['nome_contido', 'nome contido no outro']]);
  });

  it('nome contido no outro exige pelo menos 2 palavras em comum', () => {
    const candidatos = unico([
      produto('a', 'BISCOITO RECHEADO 100G', 'Mercearia', 3, 10, 1),
      produto('b', 'BISCOITO MARCAB RECHEADO MORANGO 100G', 'Mercearia', 3, 10, 1),
      produto('c', 'BISCOITO 100G', 'Mercearia', 3, 10, 1),
    ]);
    const chaves = candidatos.map((candidato) => `${candidato.a}|${candidato.b}`);
    expect(chaves).toContain('a|b');
    expect(chaves).not.toContain('a|c');
    expect(chaves).not.toContain('b|c');
  });

  it('possível marca similar: pão de forma Visconti × Pullman', () => {
    const candidatos = unico([
      produto('v', 'PAO DE FORMA VISCONTI 400G', 'Mercearia', 9.99, 20, 3),
      produto('p', 'PAO DE FORMA PULLMAN 400G', 'Mercearia', 9.99, 10, 1),
    ]);
    expect(candidatos.map((c) => [c.motivo, c.texto])).toEqual([['marca_similar', 'possível marca similar']]);
  });

  it('possível marca similar exige pelo menos 2 palavras em comum', () => {
    const candidatos = unico([
      produto('a', 'PAO MARCAA 400G', 'Mercearia', 9.99, 20, 3),
      produto('b', 'PAO MARCAB 400G', 'Mercearia', 9.99, 10, 1),
    ]);
    expect(candidatos).toEqual([]);
  });
});

describe('sugerirCandidatos: decisões, inativos e candidatos novos (FR-020 e FR-022)', () => {
  const produtos = [
    produto('v', 'PAO DE FORMA VISCONTI 400G', 'Mercearia', 9.99, 20, 3),
    produto('p', 'PAO DE FORMA PULLMAN 400G', 'Mercearia', 9.99, 10, 1),
  ];
  const vendas = { v: 40, p: 10 };

  it('um par decidido como similar não volta', () => {
    expect(sugerirCandidatos(entrada(produtos, vendas, { grupos: [grupo('g1', 'similar', ['v', 'p'])] }))).toEqual([]);
  });

  it('um par decidido como mesmo produto não volta', () => {
    expect(sugerirCandidatos(entrada(produtos, vendas, { grupos: [grupo('g1', 'mesmo_produto', ['v', 'p'], 'v')] }))).toEqual([]);
  });

  it('um par decidido como não relacionado não volta', () => {
    expect(sugerirCandidatos(entrada(produtos, vendas, { grupos: [grupo('g1', 'nao_relacionado', ['v', 'p'])] }))).toEqual([]);
  });

  it('um produto inativo nunca é candidato', () => {
    expect(sugerirCandidatos(entrada(produtos, vendas, { inativos: [inativo('p')] }))).toEqual([]);
  });

  it('um produto novo de uma família já agrupada continua candidato (entra no grupo existente)', () => {
    const novo = produto('n', 'PAO DE FORMA BAUDUCCO 400G', 'Mercearia', 9.99, 10, 1);
    const candidatos = sugerirCandidatos(
      entrada([...produtos, novo], { ...vendas, n: 5 }, { grupos: [grupo('g1', 'similar', ['v', 'p'])] }),
    );
    const chaves = candidatos.map((candidato) => `${candidato.a}|${candidato.b}`).sort();
    expect(chaves).toEqual(['n|p', 'n|v']);
  });

  it('dois produtos que já estão em grupos diferentes não são sugeridos: não há como unir grupos', () => {
    const outros = [
      produto('x', 'PAO DE FORMA SEVEN 400G', 'Mercearia', 9.99, 10, 1),
      produto('y', 'PAO DE FORMA MARCAY 400G', 'Mercearia', 9.99, 10, 1),
    ];
    const grupos = [grupo('g1', 'similar', ['v', 'x']), grupo('g2', 'similar', ['p', 'y'])];
    const candidatos = sugerirCandidatos(entrada([...produtos, ...outros], { v: 40, p: 10, x: 5, y: 5 }, { grupos }));
    const chaves = candidatos.map((candidato) => `${candidato.a}|${candidato.b}`);
    expect(chaves).not.toContain('p|v'); // v e p estão em grupos diferentes
    expect(chaves).not.toContain('v|x'); // x e v são do mesmo grupo
  });

  it('FR-022: "novo" é o par que ainda não estava em candidatosVistos, em qualquer ordem da chave', () => {
    const vistos = sugerirCandidatos(entrada(produtos, vendas, { candidatosVistos: ['p|v'] }));
    expect(vistos.map((candidato) => candidato.novo)).toEqual([false]);
    const novos = sugerirCandidatos(entrada(produtos, vendas, { candidatosVistos: ['x|y'] }));
    expect(novos.map((candidato) => candidato.novo)).toEqual([true]);
  });
});

// ---------- FR-020: as invariantes das decisões ----------

describe('validarDecisao (invariantes de DecisaoGrupo)', () => {
  it('um grupo precisa de pelo menos 2 produtos diferentes', () => {
    expect(validarDecisao(grupo('g1', 'similar', ['a']), [], [])).toMatch(/pelo menos 2/);
    expect(validarDecisao(grupo('g1', 'similar', ['a', 'a']), [], [])).toMatch(/pelo menos 2/);
    expect(validarDecisao(grupo('g1', 'similar', ['a', 'b']), [], [])).toBeNull();
  });

  it('mesmo produto: o principal é obrigatório e precisa ser membro', () => {
    expect(validarDecisao(grupo('g1', 'mesmo_produto', ['a', 'b']), [], [])).toMatch(/principal/);
    expect(validarDecisao(grupo('g1', 'mesmo_produto', ['a', 'b'], 'c'), [], [])).toMatch(/não é membro/);
    expect(validarDecisao(grupo('g1', 'mesmo_produto', ['a', 'b'], 'b'), [], [])).toBeNull();
  });

  it('o principal só existe em grupos de mesmo produto', () => {
    expect(validarDecisao(grupo('g1', 'similar', ['a', 'b'], 'a'), [], [])).toMatch(/só grupos de mesmo produto/);
    expect(validarDecisao(grupo('g1', 'nao_relacionado', ['a', 'b'], 'a'), [], [])).toMatch(/só grupos de mesmo produto/);
  });

  it('um produto está em no máximo um grupo de mesmo produto ou similar', () => {
    const existentes = [grupo('g1', 'mesmo_produto', ['a', 'b'], 'a')];
    expect(validarDecisao(grupo('g2', 'similar', ['b', 'c']), existentes, [])).toMatch(/um grupo só/);
    expect(validarDecisao(grupo('g2', 'mesmo_produto', ['b', 'c'], 'c'), existentes, [])).toMatch(/um grupo só/);
  });

  it('não relacionado só registra a decisão: pode conviver com outros grupos', () => {
    const existentes = [grupo('g1', 'mesmo_produto', ['a', 'b'], 'a')];
    expect(validarDecisao(grupo('g2', 'nao_relacionado', ['b', 'c']), existentes, [])).toBeNull();
  });

  it('o principal de um grupo de mesmo produto não pode estar inativo', () => {
    expect(validarDecisao(grupo('g1', 'mesmo_produto', ['a', 'b'], 'a'), [], [inativo('a')])).toMatch(/inativo/);
    expect(validarDecisao(grupo('g1', 'mesmo_produto', ['a', 'b'], 'a'), [], [inativo('b')])).toBeNull();
  });

  it('o mesmo identificador de grupo não pode repetir', () => {
    expect(validarDecisao(grupo('g1', 'similar', ['c', 'd']), [grupo('g1', 'similar', ['a', 'b'])], [])).toMatch(/mais de uma vez/);
  });
});

// ---------- D-08, item 5 e 11: como os grupos valem num cálculo ----------

describe('aplicarGrupos', () => {
  const a = produto('a', 'PRODUTO A', 'Doces', 5, 10, 1);
  const b = produto('b', 'PRODUTO B', 'Doces', 5, 10, 1);
  const c = produto('c', 'PRODUTO C', 'Doces', 5, 10, 1);

  it('sem grupos nem inativos, todo produto é normal', () => {
    const visao = aplicarGrupos([a, b], [], []);
    expect(visao.papel('a')).toBe('normal');
    expect(visao.similaresDe('a')).toEqual([]);
    expect(visao.vendaJaContada('a')).toBe(false);
  });

  it('mesmo produto: o principal é o principal e os outros são membros', () => {
    const visao = aplicarGrupos([a, b, c], [grupo('g1', 'mesmo_produto', ['a', 'b'], 'b')], []);
    expect(visao.papel('b')).toBe('principal');
    expect(visao.papel('a')).toBe('membro');
    expect(visao.papel('c')).toBe('normal');
    expect(visao.membrosDoGrupo('b')).toEqual(['a', 'b']);
    expect(visao.vendaJaContada('a')).toBe(true);
    expect(visao.vendaJaContada('c')).toBe(false);
  });

  it('inativo vence, mas continua contando no grupo', () => {
    const visao = aplicarGrupos([a, b], [grupo('g1', 'mesmo_produto', ['a', 'b'], 'b')], [inativo('a')]);
    expect(visao.papel('a')).toBe('inativo');
    expect(visao.membrosDoGrupo('b')).toEqual(['a', 'b']);
  });

  it('sem o principal no relatório de estoque, o grupo não vale e os outros ficam normais', () => {
    const visao = aplicarGrupos([a, b], [grupo('g1', 'mesmo_produto', ['a', 'b', 'sumiu'], 'sumiu')], []);
    expect(visao.papel('a')).toBe('normal');
    expect(visao.papel('b')).toBe('normal');
    expect(visao.vendaJaContada('sumiu')).toBe(false);
  });

  it('um membro que saiu do relatório continua no grupo, e a venda dele já está contada', () => {
    const visao = aplicarGrupos([a], [grupo('g1', 'mesmo_produto', ['a', 'velho'], 'a')], []);
    expect(visao.membrosDoGrupo('a')).toEqual(['a', 'velho']);
    expect(visao.vendaJaContada('velho')).toBe(true);
  });

  it('similares: cada um é normal, e os outros do grupo que estão no relatório e ativos são os similares', () => {
    const visao = aplicarGrupos([a, b, c], [grupo('g1', 'similar', ['a', 'b', 'c', 'sumiu'])], [inativo('c')]);
    expect(visao.papel('a')).toBe('normal');
    expect(visao.similaresDe('a')).toEqual(['b']);
    expect(visao.similaresDe('b')).toEqual(['a']);
    expect(visao.papel('c')).toBe('inativo');
  });

  it('não relacionado não muda nada', () => {
    const visao = aplicarGrupos([a, b], [grupo('g1', 'nao_relacionado', ['a', 'b'])], []);
    expect(visao.papel('a')).toBe('normal');
    expect(visao.similaresDe('a')).toEqual([]);
  });
});

// ---------- RN-06: sem pedido em dobro nem pelo código zerado ----------

describe('RN-06: grupo de mesmo produto (US3 cenários 1, 2 e 4)', () => {
  const KITKAT_A = produto('k1', 'KITKAT AO LEITE 41,5G', 'Doces', 4.99, 24, 0);
  const kitkatB = (atual: number) => produto('k2', 'NESTLE KITKAT AO LEITE 41,5G', 'Doces', 4.99, 70, atual);
  const GRUPO_KITKAT = [grupo('g1', 'mesmo_produto', ['k1', 'k2'], 'k2')];

  it('cenário 1: o código A morto nunca recebe sugestão, e com B em 5 a sugestão sai só em B', () => {
    const lista = gerarLista(entrada([KITKAT_A, kitkatB(5)], { k2: 80 }, { grupos: GRUPO_KITKAT }));
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['k2']);
    const item = lista.itens[0]!;
    expect(item.quantidadeSugerida).toBe(19); // 3 semanas × 8/sem − 5, e não 24 + ~50
    expect(item.par).toBe(70); // o par é o do principal
  });

  it('cenário 1: com B em 20 o grupo não precisa de nada', () => {
    const lista = gerarLista(entrada([KITKAT_A, kitkatB(20)], { k2: 80 }, { grupos: GRUPO_KITKAT }));
    expect(lista.itens).toEqual([]);
  });

  it('o código A, sem venda e zerado, não recebe alerta de código morto dentro do grupo', () => {
    const comGrupo = gerarLista(entrada([KITKAT_A, kitkatB(5)], { k2: 80 }, { grupos: GRUPO_KITKAT }));
    expect(comGrupo.revisar.filter((alerta) => alerta.produtoId === 'k1')).toEqual([]);
    const semGrupo = gerarLista(entrada([KITKAT_A, kitkatB(5)], { k2: 80 }));
    expect(semGrupo.revisar.filter((alerta) => alerta.produtoId === 'k1').map((alerta) => alerta.alerta)).toEqual(['codigo_morto']);
  });

  it('o item do principal leva o estoque e a venda somados do grupo, e o motivo diz isso', () => {
    const lista = gerarLista(entrada([KITKAT_A, kitkatB(5)], { k1: 10, k2: 70 }, { grupos: GRUPO_KITKAT }));
    const item = lista.itens[0]!;
    expect(item.produtoId).toBe('k2');
    expect(item.vendido).toBe(80);
    expect(item.vendaSemanal).toBeCloseTo(8, 10);
    expect(item.atual).toBe(5);
    expect(item.motivo).toContain('tem 5 (soma de 2 códigos)');
  });

  it('cenário 2 (Colgate): o grupo soma 12 unidades, não tem sugestão e recebe o alerta de estoque alto', () => {
    const colgateA = produto('c1', 'CREME DENTAL MARCAT TRIPLA ACAO 90G', 'Higiene', 6.99, 9, 0);
    const colgateB = produto('c2', 'CREME DENTAL MARCAT TRIPLA AÇÃO 90G', 'Higiene', 6.99, 8, 12);
    const grupos = [grupo('g1', 'mesmo_produto', ['c1', 'c2'], 'c1')];

    const comGrupo = gerarLista(entrada([colgateA, colgateB], { c1: 10 }, { grupos }));
    expect(comGrupo.itens).toEqual([]);
    expect(comGrupo.revisar.map((alerta) => [alerta.produtoId, alerta.alerta])).toEqual([['c1', 'estoque_alto']]);
    expect(comGrupo.revisar[0]!.motivo).toContain('Tem 12');
    expect(comGrupo.revisar[0]!.motivo).toContain('2 códigos');

    // Sem o grupo, o código A seria comprado e o B teria um alerta só dele: a regra cega do exemplo.
    const semGrupo = gerarLista(entrada([colgateA, colgateB], { c1: 10 }));
    expect(semGrupo.itens.map((item) => item.produtoId)).toEqual(['c1']);
  });

  it('cenário 4: o código promocional ou antigo nunca recebe sugestão separada, nem com venda', () => {
    const galak = produto('g1', 'CHOCOLATE BRANCO GALAK 80G', 'Doces', 13.5, 17, 1);
    const promo = produto('g2', 'CHOC GALAK 80G BRANCO 20% GRATIS', 'Doces', 13.5, 17, 0);
    const lista = gerarLista(
      entrada([galak, promo], { g1: 20, g2: 15 }, { grupos: [grupo('grupo-galak', 'mesmo_produto', ['g1', 'g2'], 'g1')] }),
    );
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['g1']);
    expect(lista.itens[0]!.vendido).toBe(35);
    expect(lista.revisar.some((alerta) => alerta.produtoId === 'g2')).toBe(false);
  });

  it('a soma usa só estoque não negativo, e o estoque negativo do membro continua avisado', () => {
    const principal = produto('p', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 20, 2);
    const membro = produto('m', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 20, -3);
    const lista = gerarLista(entrada([principal, membro], { p: 50 }, { grupos: [grupo('g1', 'mesmo_produto', ['p', 'm'], 'p')] }));
    expect(lista.itens[0]!.atual).toBe(2);
    expect(lista.revisar.map((alerta) => [alerta.produtoId, alerta.alerta])).toEqual([['m', 'quantidade_negativa']]);
  });

  it('a venda de um código que saiu do relatório conta no grupo, sem o alerta de vendido fora do planograma', () => {
    const principal = produto('p', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 40, 0);
    const grupos = [grupo('g1', 'mesmo_produto', ['p', 'velho'], 'p')];
    const lista = gerarLista(entrada([principal], { p: 10, velho: 30 }, { grupos }));
    expect(lista.itens[0]!.vendido).toBe(40);
    expect(lista.revisar.some((alerta) => alerta.alerta === 'fora_do_planograma')).toBe(false);
    // Fora de um grupo válido, o mesmo código continua sendo avisado.
    const semGrupo = gerarLista(entrada([principal], { p: 10, velho: 30 }));
    expect(semGrupo.revisar.map((alerta) => [alerta.produtoId, alerta.alerta])).toContainEqual(['velho', 'fora_do_planograma']);
  });

  it('o par, o preço, a categoria e a embalagem são do principal', () => {
    const principal = produto('p', 'REFRIG. MARCAF COLA LATA 350ML', 'Bebidas', 4.99, 60, 5);
    const membro = produto('m', 'REFRIG. MARCAF COLA LATA 350ML PROMO', 'Promoções', 3.99, 12, 5);
    const lista = gerarLista(entrada([principal, membro], { p: 100, m: 75 }, { grupos: [grupo('g1', 'mesmo_produto', ['p', 'm'], 'p')] }));
    const item = lista.itens[0]!;
    expect(item).toMatchObject({ produtoId: 'p', categoria: 'Bebidas', par: 60, embalagem: 12, precoVenda: 4.99 });
    // venda do grupo 175 em 70 dias = 17,5/sem; atual 10; necessidade 3 × 17,5 − 10 = 42,5; teto 60 − 10 = 50.
    // 42,5 fica mais perto de 48 (4 × 12) do que de 36 (3 × 12).
    expect(item.quantidadeSugerida).toBe(48);
  });

  it('sem o principal no relatório de estoque, o grupo não vale e os outros são avaliados cada um por si', () => {
    const a = produto('a', 'DOCE DE LEITE MARCAD 400G', 'Mercearia', 8, 20, 0);
    const lista = gerarLista(entrada([a], { a: 30 }, { grupos: [grupo('g1', 'mesmo_produto', ['a', 'sumiu'], 'sumiu')] }));
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['a']);
  });
});

describe('produtos inativos (FR-020 e FR-021)', () => {
  it('um produto inativo nunca recebe sugestão, mesmo vendendo e zerado', () => {
    const p = produto('i', 'LEITE MARCAL 1L', 'Frios', 5.49, 40, 0);
    const lista = gerarLista(entrada([p], { i: 110 }, { inativos: [inativo('i')] }));
    expect(lista.itens).toEqual([]);
    expect(lista.revisar).toEqual([]);
  });

  it('um inativo sem venda e zerado não recebe o alerta de código morto', () => {
    const p = produto('i', 'ESPONJA MARCAO', 'Limpeza', 1.99, 10, 0);
    expect(gerarLista(entrada([p], {}, { inativos: [inativo('i')] })).revisar).toEqual([]);
    expect(gerarLista(entrada([p])).revisar.map((alerta) => alerta.alerta)).toEqual(['codigo_morto']);
  });

  it('um inativo com estoque não recebe o alerta de estoque alto', () => {
    const p = produto('i', 'ESPONJA MARCAO', 'Limpeza', 1.99, 10, 8);
    expect(gerarLista(entrada([p], {}, { inativos: [inativo('i')] })).revisar).toEqual([]);
  });

  it('um inativo dentro de um grupo (o código morto) segue calado, e o grupo vale', () => {
    const morto = produto('k1', 'KITKAT AO LEITE 41,5G', 'Doces', 4.99, 24, 0);
    const vivo = produto('k2', 'NESTLE KITKAT AO LEITE 41,5G', 'Doces', 4.99, 70, 5);
    const lista = gerarLista(
      entrada([morto, vivo], { k2: 80 }, { grupos: [grupo('g1', 'mesmo_produto', ['k1', 'k2'], 'k2')], inativos: [inativo('k1')] }),
    );
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['k2']);
    expect(lista.revisar).toEqual([]);
  });
});

// ---------- RN-19: marcas similares vão juntas, com indicação ----------

describe('RN-19: marcas similares (US3 cenário 3)', () => {
  const VISCONTI = (atual: number) => produto('v', 'PAO DE FORMA VISCONTI 400G', 'Mercearia', 9.99, 20, atual);
  const PULLMAN = (atual: number) => produto('p', 'PAO DE FORMA PULLMAN 400G', 'Mercearia', 9.99, 10, atual);
  const GRUPO = [grupo('g1', 'similar', ['v', 'p'])];
  const VENDAS = { v: 40, p: 10 }; // Visconti vende 4 por semana, Pullman 1

  it('os dois precisam: cada um com a sua sugestão e a sua indicação', () => {
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1)], VENDAS, { grupos: GRUPO }));
    const visconti = lista.itens.find((item) => item.produtoId === 'v')!;
    const pullman = lista.itens.find((item) => item.produtoId === 'p')!;
    expect(visconti.quantidadeSugerida).toBe(9);
    expect(pullman.quantidadeSugerida).toBe(2);
    expect(marcadorSimilar(visconti.similares)).toBe('similar: PAO DE FORMA PULLMAN 400G');
    expect(marcadorSimilar(pullman.similares)).toBe(
      'similar: PAO DE FORMA VISCONTI 400G, que vende mais — pode ser removido',
    );
  });

  it('só o Pullman precisa: ele sai com a indicação do Visconti, mesmo sem o Visconti na lista', () => {
    const lista = gerarLista(entrada([VISCONTI(30), PULLMAN(1)], VENDAS, { grupos: GRUPO }));
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['p']);
    expect(marcadorSimilar(lista.itens[0]!.similares)).toBe(
      'similar: PAO DE FORMA VISCONTI 400G, que vende mais — pode ser removido',
    );
  });

  it('cada produto é avaliado com o seu estoque e as suas vendas, sem somar', () => {
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1)], VENDAS, { grupos: GRUPO }));
    expect(lista.itens.find((item) => item.produtoId === 'v')).toMatchObject({ atual: 3, vendido: 40 });
    expect(lista.itens.find((item) => item.produtoId === 'p')).toMatchObject({ atual: 1, vendido: 10 });
  });

  it('os dados da indicação trazem as vendas e quem vende mais ou igual', () => {
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1)], VENDAS, { grupos: GRUPO }));
    expect(lista.itens.find((item) => item.produtoId === 'p')!.similares).toEqual([
      { produtoId: 'v', descricao: 'PAO DE FORMA VISCONTI 400G', vendido: 40, vendeMais: true, vendeIgual: false },
    ]);
    expect(lista.itens.find((item) => item.produtoId === 'v')!.similares).toEqual([
      { produtoId: 'p', descricao: 'PAO DE FORMA PULLMAN 400G', vendido: 10, vendeMais: false, vendeIgual: false },
    ]);
  });

  it('empate nas vendas: "que vende igual"', () => {
    const lista = gerarLista(entrada([VISCONTI(1), PULLMAN(1)], { v: 10, p: 10 }, { grupos: GRUPO }));
    for (const item of lista.itens) {
      expect(marcadorSimilar(item.similares)).toMatch(/, que vende igual$/);
    }
  });

  it('os similares ficam lado a lado na categoria, mesmo com outro item no meio da ordem alfabética', () => {
    const entre = produto('x', 'PAO DE FORMA SEVEN 400G', 'Mercearia', 9.99, 10, 1);
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1), entre], { ...VENDAS, x: 10 }, { grupos: GRUPO }));
    expect(lista.itens.map((item) => item.produtoId)).toEqual(['p', 'v', 'x']);
    // Sem o grupo, a ordem é a alfabética: Pullman, Seven, Visconti.
    const semGrupo = gerarLista(entrada([VISCONTI(3), PULLMAN(1), entre], { ...VENDAS, x: 10 }));
    expect(semGrupo.itens.map((item) => item.produtoId)).toEqual(['p', 'x', 'v']);
  });

  it('um similar inativo não é citado', () => {
    const lista = gerarLista(entrada([VISCONTI(30), PULLMAN(1)], VENDAS, { grupos: GRUPO, inativos: [inativo('v')] }));
    expect(lista.itens[0]!.similares).toEqual([]);
  });

  it('um item que não tem similar vem com a lista vazia', () => {
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1)], VENDAS));
    for (const item of lista.itens) expect(item.similares).toEqual([]);
  });

  it('os itens que contam para a lista incluem os dois similares', () => {
    const lista = gerarLista(entrada([VISCONTI(3), PULLMAN(1)], VENDAS, { grupos: GRUPO }));
    expect(itensNaLista(lista.itens).map((item) => item.produtoId).sort()).toEqual(['p', 'v']);
  });
});

describe('detalharProdutos: o que o comprador vê de cada código de um par', () => {
  it('traz a venda somada do período e o estoque, inclusive negativo, de cada produto do relatório', () => {
    const produtos = [produto('a', 'PAO A', 'Mercearia', 5, 10, 3), produto('b', 'PAO B', 'Mercearia', 5, 10, -2)];
    const vendas = [
      { id: 'a', vendido: 7 },
      { id: 'a', vendido: 3 },
      { id: 'fora', vendido: 50 },
    ];
    const detalhes = detalharProdutos({ produtos, vendas });
    expect([...detalhes.keys()]).toEqual(['a', 'b']);
    expect(detalhes.get('a')).toEqual({ id: 'a', descricao: 'PAO A', vendido: 10, atual: 3 });
    expect(detalhes.get('b')).toEqual({ id: 'b', descricao: 'PAO B', vendido: 0, atual: -2 });
  });
});
