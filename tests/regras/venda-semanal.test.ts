import { describe, expect, it } from 'vitest';
import { diasDoPeriodo, somarVendasPorId, vendaConsiderada, vendaSemanal } from '../../src/regras/venda-semanal';

describe('RC-01: venda semanal', () => {
  it('RC-01: 180 vendidos em 70 dias → 18 por semana', () => {
    expect(vendaSemanal(180, 70)).toBe(18);
  });

  it('RC-01: 175 vendidos em 70 dias → 17,5 por semana', () => {
    expect(vendaSemanal(175, 70)).toBe(17.5);
  });

  it('RC-01: 90 vendidos em 90 dias → 7 por semana', () => {
    expect(vendaSemanal(90, 90)).toBe(7);
  });

  it('RC-01: sem vendas, a venda semanal é 0', () => {
    expect(vendaSemanal(0, 70)).toBe(0);
  });
});

describe('dias do período (início e fim contam)', () => {
  it('21/09/2026 a 19/12/2026 → 90 dias', () => {
    expect(diasDoPeriodo('2026-09-21', '2026-12-19')).toBe(90);
  });

  it('10/10/2026 a 18/12/2026 → 70 dias', () => {
    expect(diasDoPeriodo('2026-10-10', '2026-12-18')).toBe(70);
  });

  it('um dia só vale 1 dia', () => {
    expect(diasDoPeriodo('2026-12-19', '2026-12-19')).toBe(1);
  });

  it('atravessa a mudança de ano', () => {
    expect(diasDoPeriodo('2026-12-25', '2027-01-07')).toBe(14);
  });
});

describe('RN-17: ajuste da semana', () => {
  const ajuste = { percentuais: { Bebidas: 30 } };

  it('RN-17: +30% em Bebidas → 17,5 vira 22,75 só nessa categoria', () => {
    expect(vendaConsiderada(17.5, 'Bebidas', ajuste)).toBe(22.75);
    expect(vendaConsiderada(17.5, 'Limpeza', ajuste)).toBe(17.5);
  });

  it('sem ajuste, a venda considerada é a do histórico', () => {
    expect(vendaConsiderada(17.5, 'Bebidas')).toBe(17.5);
    expect(vendaConsiderada(17.5, 'Bebidas', { percentuais: {} })).toBe(17.5);
  });

  it('compara a categoria sem diferença de maiúsculas, minúsculas e acentos', () => {
    const comAcento = { percentuais: { 'Bebidas Alcoólicas': 20 } };
    expect(vendaConsiderada(10, 'bebidas alcoolicas', comAcento)).toBe(12);
  });
});

describe('quantidade vendida por produto', () => {
  it('soma as linhas de um mesmo ID e deixa de fora quem não vendeu', () => {
    const vendido = somarVendasPorId([
      { id: '1001', vendido: 10 },
      { id: '1002', vendido: 4 },
      { id: '1001', vendido: 2.5 },
    ]);
    expect(Object.fromEntries(vendido)).toEqual({ '1001': 12.5, '1002': 4 });
    expect(vendido.get('9999')).toBeUndefined();
  });

  it('sem vendas, não há nada', () => {
    expect(somarVendasPorId([]).size).toBe(0);
  });
});
