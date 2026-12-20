import { describe, expect, it } from 'vitest';
import {
  NOME_DO_CANAL,
  ORDEM_DOS_CANAIS,
  TITULO_DO_CANAL,
  extrairTamanho,
  normalizarCategorias,
  normalizarTexto,
  primeiraMaiuscula,
  removerTamanhos,
} from '../../src/regras/texto';

describe('normalizarTexto', () => {
  it('põe em maiúsculas, tira acentos e deixa espaços simples', () => {
    expect(normalizarTexto('  Chocolate  Nestlé ')).toBe('CHOCOLATE NESTLE');
  });

  it('trata texto vazio', () => {
    expect(normalizarTexto('')).toBe('');
    expect(normalizarTexto('   ')).toBe('');
  });
});

describe('normalizarCategorias (FR-006)', () => {
  it('FR-006: categoria vazia ou "Sem Categoria" vira "Sem categoria"', () => {
    expect(normalizarCategorias(['', 'Sem Categoria', 'sem categoria', '  '])).toEqual([
      'Sem categoria',
      'Sem categoria',
      'Sem categoria',
      'Sem categoria',
    ]);
  });

  it('FR-006: categorias que diferem só em maiúsculas e minúsculas viram uma, com a primeira grafia', () => {
    expect(normalizarCategorias(['Mercearia', 'mercearia', 'MERCEARIA', 'Doces'])).toEqual([
      'Mercearia',
      'Mercearia',
      'Mercearia',
      'Doces',
    ]);
  });

  it('FR-006: a primeira grafia vale mesmo quando a variante vem antes', () => {
    expect(normalizarCategorias(['bebidas', 'Bebidas'])).toEqual(['bebidas', 'bebidas']);
  });

  it('remove espaços repetidos e sobrando', () => {
    expect(normalizarCategorias(['  Frios   e  Laticínios '])).toEqual(['Frios e Laticínios']);
  });

  it('acentos também são ignorados na comparação', () => {
    expect(normalizarCategorias(['Bebidas Alcoólicas', 'Bebidas Alcoolicas'])).toEqual([
      'Bebidas Alcoólicas',
      'Bebidas Alcoólicas',
    ]);
  });
});

describe('extrairTamanho', () => {
  it('lê volumes em qualquer grafia', () => {
    expect(extrairTamanho('REFRIGERANTE COLA 2L')).toEqual({ unidade: 'ML', valor: 2000 });
    expect(extrairTamanho('REFRIGERANTE COLA 2 L')).toEqual({ unidade: 'ML', valor: 2000 });
    expect(extrairTamanho('REFRIGERANTE COLA 2 LITROS')).toEqual({ unidade: 'ML', valor: 2000 });
    expect(extrairTamanho('REFRIG. PRETO 1,5L')).toEqual({ unidade: 'ML', valor: 1500 });
    expect(extrairTamanho('REFRIG. PRETO 1.5L')).toEqual({ unidade: 'ML', valor: 1500 });
    expect(extrairTamanho('REFRIG LATA 350ML')).toEqual({ unidade: 'ML', valor: 350 });
    expect(extrairTamanho('REFRIG LATA 350 ml')).toEqual({ unidade: 'ML', valor: 350 });
  });

  it('lê pesos em qualquer grafia', () => {
    expect(extrairTamanho('CHOCOLATE AO LEITE 41,5G')).toEqual({ unidade: 'G', valor: 41.5 });
    expect(extrairTamanho('CHOCOLATE NESTLE80G')).toEqual({ unidade: 'G', valor: 80 });
    expect(extrairTamanho('BISCOITO 50 GM')).toEqual({ unidade: 'G', valor: 50 });
    expect(extrairTamanho('BISCOITO 50GR')).toEqual({ unidade: 'G', valor: 50 });
    expect(extrairTamanho('ARROZ 1KG')).toEqual({ unidade: 'G', valor: 1000 });
  });

  it('devolve nulo quando não há tamanho', () => {
    expect(extrairTamanho('AGUA MINERAL S/ GAS')).toBeNull();
    expect(extrairTamanho('ESPONJA MARCAO')).toBeNull();
    expect(extrairTamanho('H2OH LIMAO')).toBeNull();
  });

  it('não confunde a letra seguinte com unidade', () => {
    expect(extrairTamanho('PAO 2 LARANJA')).toBeNull();
  });

  it('usa o primeiro tamanho da descrição', () => {
    expect(extrairTamanho('SUCO 1L CAIXA 200ML')).toEqual({ unidade: 'ML', valor: 1000 });
  });
});

describe('removerTamanhos', () => {
  it('tira todos os tamanhos da descrição normalizada, em qualquer posição', () => {
    expect(removerTamanhos('REFRIG. COLA LATA 350ML').replace(/\s+/g, ' ').trim()).toBe('REFRIG. COLA LATA');
    expect(removerTamanhos('AGUA 1,5 L COM GAS 500ML').replace(/\s+/g, ' ').trim()).toBe('AGUA COM GAS');
    expect(removerTamanhos('ARROZ 5KG TIPO 1 2KG').replace(/\s+/g, ' ').trim()).toBe('ARROZ TIPO 1');
  });

  it('não mexe em descrição sem tamanho, nem em números que não são tamanho', () => {
    expect(removerTamanhos('PAO DE FORMA 7 GRAOS')).toBe('PAO DE FORMA 7 GRAOS');
  });
});

describe('primeiraMaiuscula', () => {
  it('põe a primeira letra em maiúscula e deixa o resto como está', () => {
    expect(primeiraMaiuscula('código promocional')).toBe('Código promocional');
    expect(primeiraMaiuscula('Já maiúscula')).toBe('Já maiúscula');
    expect(primeiraMaiuscula('')).toBe('');
  });
});

describe('US6: nomes dos canais de compra', () => {
  it('os blocos da lista seguem a ordem do contrato, com "Canal a definir" por último', () => {
    expect(ORDEM_DOS_CANAIS).toEqual(['fornecedor', 'distribuidor', 'atacadista', 'a_definir']);
    expect(ORDEM_DOS_CANAIS.map((canal) => TITULO_DO_CANAL[canal])).toEqual([
      'Pedido a fornecedores',
      'Distribuidor de bebidas',
      'Atacadista',
      'Canal a definir',
    ]);
  });

  it('na tela de registros, cada canal tem o nome no singular', () => {
    expect(NOME_DO_CANAL).toEqual({
      fornecedor: 'Pedido a fornecedor',
      distribuidor: 'Distribuidor de bebidas',
      atacadista: 'Atacadista',
    });
  });
});
