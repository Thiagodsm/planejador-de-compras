import { describe, expect, it } from 'vitest';
import { calcularQuantidade } from '../../src/regras/quantidade';
import type { EntradaQuantidade } from '../../src/regras/quantidade';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';

/** Coca-Cola lata do enunciado da RN-15: 17,5 por semana, par 60, fardo de 12. */
function coca(extras: Partial<EntradaQuantidade> = {}): EntradaQuantidade {
  return {
    vendaSemanal: 17.5,
    vendaConsiderada: 17.5,
    atual: 23,
    par: 60,
    preco: 4.99,
    embalagem: 12,
    parametros: PARAMETROS_PADRAO,
    ...extras,
  };
}

describe('RN-15: quando comprar e quanto (itens que vendem 1 ou mais por semana)', () => {
  it.each([
    [15, 36],
    [19, 36],
    [23, 24],
    [30, 0],
  ])('RN-15: Coca 17,5/sem, atual %i → %i', (atual, esperado) => {
    const resultado = calcularQuantidade(coca({ atual }));
    expect(resultado.quantidade).toBe(esperado);
    expect(resultado.regra).toBe(esperado > 0 ? 'RN-15' : null);
  });

  it('RN-15: o gatilho é estrito: atual igual a 1,5 semana de venda não compra', () => {
    expect(calcularQuantidade(coca({ atual: 26.25 })).quantidade).toBe(0);
    expect(calcularQuantidade(coca({ atual: 26 })).quantidade).toBe(24);
  });

  it('RN-05: vende ~78 por mês e tem 15 → 36, e não 45 (o par é teto, não meta)', () => {
    const resultado = calcularQuantidade(coca({ atual: 15 }));
    expect(resultado.quantidade).toBe(36);
    expect(resultado.quantidade).not.toBe(60 - 15);
  });

  it('RN-15: necessidade fracionária sobe para pelo menos 1 unidade', () => {
    // Com cobertura de 1,5 semana (igual ao gatilho), a necessidade pode ficar abaixo de 1: 3 − 2,9 = 0,1.
    const resultado = calcularQuantidade(
      coca({
        vendaSemanal: 2,
        vendaConsiderada: 2,
        atual: 2.9,
        par: 20,
        embalagem: 1,
        parametros: { ...PARAMETROS_PADRAO, coberturaSemanas: 1.5 },
      }),
    );
    expect(resultado.quantidade).toBe(1);
  });

  it('o gatilho e a cobertura vêm dos parâmetros', () => {
    const parametros = { ...PARAMETROS_PADRAO, coberturaSemanas: 4 };
    // 4 × 17,5 − 23 = 47 → teto 37 → 36
    expect(calcularQuantidade(coca({ parametros })).quantidade).toBe(36);
  });
});

describe('RN-04 e RC-04: necessidade bruta (par − atual) e o teto', () => {
  it('RN-04: par 10, atual 3 → necessidade bruta de 7, que é o teto da compra mesmo quando a venda pede muito mais (20 por semana)', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 20,
      vendaConsiderada: 20,
      atual: 3,
      par: 10,
      preco: 3.49,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    // Repor até 3 semanas pediria 3 × 20 − 3 = 57, mas a necessidade bruta par − atual = 10 − 3 = 7 limita a compra.
    expect(resultado.quantidade).toBe(7);
    expect(resultado.limitadoPeloPar).toBe(true);
  });

  it('RC-04: par 10, atual 3, vende 4 por semana, sem embalagem → 7 (repor até 3 semanas daria 9)', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 4,
      vendaConsiderada: 4,
      atual: 3,
      par: 10,
      preco: 3.49,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(7);
    expect(resultado.limitadoPeloPar).toBe(true);
  });

  it('D-08 item 3: teto de 0 ou menos → nada, mesmo com o gatilho disparado (par 10, atual 10, 8/sem)', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 8,
      vendaConsiderada: 8,
      atual: 10,
      par: 10,
      preco: 3,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(0);
    expect(resultado.regra).toBeNull();
  });

  it('atual acima do par → nada', () => {
    expect(calcularQuantidade(coca({ atual: 70, vendaSemanal: 80, vendaConsiderada: 80 })).quantidade).toBe(0);
  });
});

describe('RN-09, RN-10, RN-12 e RN-16: giro baixo', () => {
  const barato = (extras: Partial<EntradaQuantidade>): EntradaQuantidade => ({
    vendaSemanal: 0.5,
    vendaConsiderada: 0.5,
    atual: 3,
    par: 10,
    preco: 8,
    embalagem: 1,
    parametros: PARAMETROS_PADRAO,
    ...extras,
  });

  it('RN-09: par 10, atual 3, vende ~1 por mês → nada (não completa o par)', () => {
    const umPorMes = 1 / (30 / 7);
    expect(calcularQuantidade(barato({ vendaSemanal: umPorMes, vendaConsiderada: umPorMes })).quantidade).toBe(0);
    expect(
      calcularQuantidade(barato({ vendaSemanal: umPorMes, vendaConsiderada: umPorMes, preco: 26.99 })).quantidade,
    ).toBe(0);
  });

  it.each([
    [3, 0],
    [2, 2],
    [1, 2],
  ])('RN-16: item de R$ 8, par 10, 0,5/sem, atual %i → %i', (atual, esperado) => {
    const resultado = calcularQuantidade(barato({ atual }));
    expect(resultado.quantidade).toBe(esperado);
    expect(resultado.regra).toBe(esperado > 0 ? 'RN-16' : null);
  });

  it('RN-10 e RN-12: azeite de R$ 26,99 com 3 vendas em 90 dias, atual 2 → nada e atual 1 → 1', () => {
    const venda = (3 * 7) / 90;
    const azeite = (atual: number) =>
      calcularQuantidade({
        vendaSemanal: venda,
        vendaConsiderada: venda,
        atual,
        par: 4,
        preco: 26.99,
        embalagem: 1,
        parametros: PARAMETROS_PADRAO,
      });
    expect(azeite(2).quantidade).toBe(0);
    const comUm = azeite(1);
    expect(comUm.quantidade).toBe(1);
    expect(comUm.regra).toBe('RN-12');
  });

  it('RN-12: item de R$ 22 que vende ~3 por mês, com atual 1 → 3 unidades', () => {
    const venda = 0.7;
    const resultado = calcularQuantidade({
      vendaSemanal: venda,
      vendaConsiderada: venda,
      atual: 1,
      par: 6,
      preco: 22,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(3);
    expect(resultado.regra).toBe('RN-12');
  });

  it('RN-16: sem vendas no período, não há sugestão', () => {
    expect(calcularQuantidade(barato({ vendaSemanal: 0, vendaConsiderada: 0, atual: 0 })).quantidade).toBe(0);
  });

  it('giro baixo também respeita o teto do par e a embalagem', () => {
    // 4 semanas × 0,9 = 3,6 → 4; teto 10 − 1 = 9 → 4; embalagem 6 → 6
    const resultado = calcularQuantidade(barato({ vendaSemanal: 0.9, vendaConsiderada: 0.9, atual: 1, embalagem: 6 }));
    expect(resultado.quantidade).toBe(6);
    const limitado = calcularQuantidade(barato({ vendaSemanal: 0.9, vendaConsiderada: 0.9, atual: 1, par: 3 }));
    expect(limitado.quantidade).toBe(2);
    expect(limitado.limitadoPeloPar).toBe(true);
  });
});

describe('RN-17: ajuste da semana', () => {
  it('RN-17: Coca com +30% (22,75/sem) e atual 23 → 36, porque o teto é 37 (sem o ajuste seriam 24)', () => {
    const resultado = calcularQuantidade(coca({ vendaConsiderada: 22.75 }));
    expect(resultado.quantidade).toBe(36);
    expect(resultado.limitadoPeloPar).toBe(true);
    expect(calcularQuantidade(coca()).quantidade).toBe(24);
  });

  it('FR-009: a classificação de giro baixo usa a venda do histórico, e não a ajustada', () => {
    // Histórico 0,9/sem (giro baixo). Com +30% seriam 1,17/sem, mas a regra continua sendo a do giro baixo.
    const resultado = calcularQuantidade({
      vendaSemanal: 0.9,
      vendaConsiderada: 1.17,
      atual: 1,
      par: 10,
      preco: 8,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.regra).toBe('RN-16');
    expect(resultado.quantidade).toBe(5); // 4 semanas × 1,17 = 4,68 → 5
  });
});

describe('RN-18: reposição por produto', () => {
  const pao = (extras: Partial<EntradaQuantidade>): EntradaQuantidade => ({
    vendaSemanal: 4,
    vendaConsiderada: 4,
    atual: 3,
    par: 20,
    preco: 9.99,
    embalagem: 1,
    parametros: PARAMETROS_PADRAO,
    ...extras,
  });

  it('RN-18: pão de forma 4/sem, par 20, reposição 1,5: atual 3 → 3 (e não 9)', () => {
    expect(calcularQuantidade(pao({ reposicaoSemanas: 1.5 })).quantidade).toBe(3);
    expect(calcularQuantidade(pao({})).quantidade).toBe(9);
  });

  it('RN-18: atual 6 → nada, porque o gatilho vira 1,5 semana', () => {
    expect(calcularQuantidade(pao({ atual: 6, reposicaoSemanas: 1.5 })).quantidade).toBe(0);
  });

  it('RN-18: o gatilho é o menor entre 1,5 semana e a reposição', () => {
    // reposição 1 → gatilho 1 semana = 4: atual 4 não compra, atual 3 compra (repõe até 4 → 1)
    expect(calcularQuantidade(pao({ atual: 4, reposicaoSemanas: 1 })).quantidade).toBe(0);
    expect(calcularQuantidade(pao({ atual: 3, reposicaoSemanas: 1 })).quantidade).toBe(1);
  });

  it('RN-18: a reposição substitui as 4 semanas do giro baixo (0,5/sem, atual 2, reposição 2 → 1)', () => {
    const resultado = calcularQuantidade(
      pao({ vendaSemanal: 0.5, vendaConsiderada: 0.5, atual: 2, par: 10, preco: 8, reposicaoSemanas: 2 }),
    );
    expect(resultado.quantidade).toBe(1);
    expect(resultado.regra).toBe('RN-16');
  });

  it('RN-18: necessidade fracionária sobe para 1 (reposição 1, 1,2/sem, atual 1 → 1)', () => {
    const resultado = calcularQuantidade(
      pao({ vendaSemanal: 1.2, vendaConsiderada: 1.2, atual: 1, reposicaoSemanas: 1 }),
    );
    expect(resultado.quantidade).toBe(1);
  });
});

describe('SC-009: cobertura acima de N semanas', () => {
  it('SC-009: necessidade 2 com embalagem 12, 1/sem e atual 1 → 12, sinalizado pela embalagem', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 1,
      vendaConsiderada: 1,
      atual: 1,
      par: 6,
      preco: 7.99,
      embalagem: 12,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(12);
    expect(resultado.coberturaAcimaDeN).toBe(true);
    expect(resultado.causaCobertura).toBe('embalagem');
  });

  it('SC-009: azeite (0,2/sem, atual 1) → 1, sinalizado pelo mínimo de 1 unidade', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 0.2,
      vendaConsiderada: 0.2,
      atual: 1,
      par: 4,
      preco: 26.99,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(1);
    expect(resultado.coberturaAcimaDeN).toBe(true);
    expect(resultado.causaCobertura).toBe('minimo_unidade');
  });

  it('SC-009: fermento (0,5/sem, atual 2 → 2) fica em exatamente 8 semanas, sem marca', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 0.5,
      vendaConsiderada: 0.5,
      atual: 2,
      par: 10,
      preco: 8,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(2);
    expect(resultado.coberturaAcimaDeN).toBe(false);
  });

  it('SC-009: item barato com 0,45/sem e atual 2 → 2 passa de 8 semanas (8,9), pela regra e não pela embalagem', () => {
    const resultado = calcularQuantidade({
      vendaSemanal: 0.45,
      vendaConsiderada: 0.45,
      atual: 2,
      par: 10,
      preco: 8,
      embalagem: 1,
      parametros: PARAMETROS_PADRAO,
    });
    expect(resultado.quantidade).toBe(2);
    expect(resultado.coberturaAcimaDeN).toBe(true);
    expect(resultado.causaCobertura).toBe('regra');
  });

  it('uma sugestão normal de 3 semanas não é sinalizada', () => {
    const resultado = calcularQuantidade(coca({ atual: 15 }));
    expect(resultado.coberturaAcimaDeN).toBe(false);
  });
});
