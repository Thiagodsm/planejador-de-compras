import { describe, expect, it } from 'vitest';
import { ehCaro, ehGiroBaixo } from '../../src/regras/classificacao';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';

describe('RN-12: classificação', () => {
  it('RN-12: giro baixo é menos de 1 venda por semana (0,99 é; 1,0 não é)', () => {
    expect(ehGiroBaixo(0.99, PARAMETROS_PADRAO)).toBe(true);
    expect(ehGiroBaixo(1, PARAMETROS_PADRAO)).toBe(false);
    expect(ehGiroBaixo(17.5, PARAMETROS_PADRAO)).toBe(false);
  });

  it('RN-12: item caro tem preço a partir de R$ 20 (19,99 não é; 20,00 é)', () => {
    expect(ehCaro(19.99, PARAMETROS_PADRAO)).toBe(false);
    expect(ehCaro(20, PARAMETROS_PADRAO)).toBe(true);
    expect(ehCaro(26.99, PARAMETROS_PADRAO)).toBe(true);
  });

  it('os limites vêm dos parâmetros', () => {
    const parametros = { ...PARAMETROS_PADRAO, limiteGiroBaixo: 2, limiteCaro: 10 };
    expect(ehGiroBaixo(1.5, parametros)).toBe(true);
    expect(ehGiroBaixo(2, parametros)).toBe(false);
    expect(ehCaro(10, parametros)).toBe(true);
    expect(ehCaro(9.99, parametros)).toBe(false);
  });
});
