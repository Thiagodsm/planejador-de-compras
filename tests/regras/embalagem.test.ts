import { describe, expect, it } from 'vitest';
import { arredondarParaEmbalagem, embalagemDoProduto, embalagemPadrao } from '../../src/regras/embalagem';

describe('RN-08: embalagens padrão das bebidas (research D-07)', () => {
  it.each([
    ['REFRIG. MARCAF COLA LATA 350ML', 'Bebidas', 12],
    ['REFRIGERANTE MARCAF COLA 2L', 'Bebidas', 6],
    ['REFRIG. MARCAP BLACK 1.5L', 'Bebidas', 6],
    ['REFRIGERANTE MARCAI 2 LITROS GUARANA', 'Bebidas', 6],
    ['REFRIG. MARCAF COLA ZERO 350ml', 'Bebidas', 12],
    ['CERVEJA MARCAK 350 ML', 'Bebidas Alcoólicas', 12],
    ['BEBIDA ICE MARCAV LATA 269ML', 'Bebidas Alcoólicas', 12],
  ])('RN-08: "%s" (%s) → %i', (descricao, categoria, esperado) => {
    expect(embalagemPadrao(descricao, categoria)).toBe(esperado);
  });

  it.each([
    ['REFRIGERANTE MARCAF COLA GARRAFA 200ML', 'Bebidas'],
    ['REFRIG. MARCAH LIMONETO 500ML', 'Bebidas'],
    ['ENERGETICO MARCAM 473ML', 'Bebidas'],
    ['AGUA MINERAL MARCAG S/ GAS 1,5L', 'Bebidas'],
    ['SUCO MARCAS UVA 1L', 'Bebidas'],
    ['GUARANA MARCAA 2,5L ZERO', 'Bebidas'],
    ['MARCAD GUARANA PET 2L', 'Bebidas'],
    ['REFRIG. MARCAF COLA PET 350ML', 'Bebidas'],
  ])('RN-08: "%s" (%s) fica por unidade', (descricao, categoria) => {
    expect(embalagemPadrao(descricao, categoria)).toBe(1);
  });

  it('RN-13: fora das bebidas, o produto sem embalagem registrada é comprado por unidade', () => {
    expect(embalagemPadrao('MILHO VERDE MARCAM LATA 200G', 'Mercearia')).toBe(1);
    expect(embalagemPadrao('CERVEJA FALSA NA MERCEARIA 350ML', 'Mercearia')).toBe(1);
  });
});

describe('US4: a embalagem registrada pelo comprador vence o padrão (D-07, passo 1)', () => {
  it('US4 cenário 1: energético 473 ml registrado com 6 e necessidade de ~8 → 6', () => {
    const embalagem = embalagemDoProduto('ENERGETICO MARCAM 473ML', 'Bebidas', { produtoId: '1008', embalagem: 6 });
    expect(embalagem).toBe(6);
    expect(arredondarParaEmbalagem(8, embalagem)).toBe(6);
  });

  it('o registro vence também quando o padrão seria outro (refrigerante de 2 L: padrão 6, registrado 4)', () => {
    expect(embalagemPadrao('REFRIGERANTE MARCAF COLA 2L', 'Bebidas')).toBe(6);
    expect(embalagemDoProduto('REFRIGERANTE MARCAF COLA 2L', 'Bebidas', { produtoId: '1005', embalagem: 4 })).toBe(4);
  });

  it('US4 cenário 3: produto sem embalagem conhecida sai em unidades', () => {
    expect(embalagemDoProduto('ENERGETICO MARCAM 473ML', 'Bebidas')).toBe(1);
    expect(embalagemDoProduto('ENERGETICO MARCAM 473ML', 'Bebidas', undefined)).toBe(1);
  });

  it('um registro sem embalagem (só reposição ou canal) não muda a embalagem padrão', () => {
    expect(embalagemDoProduto('PAO DE FORMA MARCAA 400G', 'Mercearia', { produtoId: '1018', reposicaoSemanas: 1.5 })).toBe(1);
    expect(embalagemDoProduto('CERVEJA MARCAC LATA 350ML', 'Bebidas Alcoólicas', { produtoId: '1011', canal: 'distribuidor' })).toBe(12);
  });

  it('a embalagem registrada vale também fora das bebidas', () => {
    expect(embalagemDoProduto('BISCOITO MARCAB RECHEADO 100G', 'Mercearia', { produtoId: '1013', embalagem: 10 })).toBe(10);
    expect(arredondarParaEmbalagem(7, 10)).toBe(10);
  });
});

describe('RN-13: arredondamento para a embalagem', () => {
  it('RN-13: embalagem 12 → 9 vira 12, 16 vira 12 e 4 vira 12', () => {
    expect(arredondarParaEmbalagem(9, 12)).toBe(12);
    expect(arredondarParaEmbalagem(16, 12)).toBe(12);
    expect(arredondarParaEmbalagem(4, 12)).toBe(12);
  });

  it('RN-13: embalagem 6 → 8 vira 6', () => {
    expect(arredondarParaEmbalagem(8, 6)).toBe(6);
  });

  it('RN-13: no empate sobe para o múltiplo de cima (9 com embalagem 6 → 12)', () => {
    expect(arredondarParaEmbalagem(9, 6)).toBe(12);
  });

  it('RN-13: mínimo de 1 embalagem (2 com embalagem 12 → 12)', () => {
    expect(arredondarParaEmbalagem(2, 12)).toBe(12);
    expect(arredondarParaEmbalagem(0.2, 12)).toBe(12);
  });

  it('RN-13: sem embalagem, arredonda para o inteiro mais próximo (7,4 → 7 e 7,5 → 8)', () => {
    expect(arredondarParaEmbalagem(7.4, 1)).toBe(7);
    expect(arredondarParaEmbalagem(7.5, 1)).toBe(8);
    expect(arredondarParaEmbalagem(0.3, 1)).toBe(1);
  });

  it('US1 cenário 6: refrigerante 2 L com ~10 → 12, lata com ~31 → 36, cerveja com ~20 → 24', () => {
    expect(arredondarParaEmbalagem(10, 6)).toBe(12);
    expect(arredondarParaEmbalagem(31, 12)).toBe(36);
    expect(arredondarParaEmbalagem(20, 12)).toBe(24);
  });
});
