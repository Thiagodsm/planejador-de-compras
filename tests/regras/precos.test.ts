import { describe, expect, it } from 'vitest';
import { arredondarCentavos, formatarReais, precoCompra, totalItem } from '../../src/regras/precos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';

describe('RN-01: preço de compra estimado', () => {
  it('RN-01: R$ 3,99 → 2,6733, exibido como R$ 2,67', () => {
    const pc = precoCompra(3.99, PARAMETROS_PADRAO);
    expect(pc).toBeCloseTo(2.6733, 10);
    expect(formatarReais(pc)).toBe('R$ 2,67');
  });

  it('o percentual vem dos parâmetros (30% → R$ 3,99 vira R$ 2,79)', () => {
    const pc = precoCompra(3.99, { ...PARAMETROS_PADRAO, percentualCompra: 0.3 });
    expect(formatarReais(pc)).toBe('R$ 2,79');
  });
});

describe('RN-02: totais', () => {
  it('RN-02: 12 × 2,6733 = R$ 32,08 (o preço de compra não é arredondado antes)', () => {
    const total = totalItem(12, precoCompra(3.99, PARAMETROS_PADRAO));
    expect(total).toBeCloseTo(32.0796, 10);
    expect(formatarReais(total)).toBe('R$ 32,08');
  });
});

describe('exibição em reais', () => {
  it('usa vírgula nos centavos e ponto no milhar', () => {
    expect(formatarReais(1209.2428)).toBe('R$ 1.209,24');
    expect(formatarReais(0)).toBe('R$ 0,00');
    expect(formatarReais(1234567.8)).toBe('R$ 1.234.567,80');
  });

  it('arredonda meio centavo para cima, sem erro de ponto flutuante', () => {
    expect(formatarReais(1.005)).toBe('R$ 1,01');
    expect(formatarReais(117.585)).toBe('R$ 117,59');
    expect(arredondarCentavos(1.005)).toBe(1.01);
    expect(arredondarCentavos(2.675)).toBe(2.68);
  });

  it('valores abaixo de meio centavo arredondam para baixo', () => {
    expect(arredondarCentavos(2.6733)).toBe(2.67);
    expect(arredondarCentavos(1.0049)).toBe(1);
  });
});
