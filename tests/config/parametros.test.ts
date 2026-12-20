import { describe, expect, it } from 'vitest';
import { atualizarParametros, configuracaoPadrao, restaurarParametrosPadrao } from '../../src/config/armazenamento';
import { ROTULOS_PARAMETROS, validarParametros } from '../../src/config/validacao';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import type { ConfiguracaoComprador, Parametros } from '../../src/regras/tipos';

const CAMPOS = Object.keys(PARAMETROS_PADRAO) as (keyof Parametros)[];

describe('Parâmetros (data-model): todos os valores precisam ser maiores que 0', () => {
  it('são 7, com rótulo próprio, e os padrões são válidos', () => {
    expect(CAMPOS).toHaveLength(7);
    for (const campo of CAMPOS) expect(ROTULOS_PARAMETROS[campo], campo).toBeTruthy();
    expect(validarParametros(PARAMETROS_PADRAO)).toBeNull();
  });

  it('os padrões são os da FR-025', () => {
    expect(PARAMETROS_PADRAO).toEqual({
      percentualCompra: 0.33,
      gatilhoSemanas: 1.5,
      coberturaSemanas: 3,
      estoqueAltoSemanas: 8,
      limiteGiroBaixo: 1,
      limiteCaro: 20,
      semanasGiroBaixo: 4,
    });
  });

  it.each(CAMPOS)('%s: zero e negativo são recusados, com o nome do parâmetro na mensagem', (campo) => {
    for (const valor of [0, -1, -0.01]) {
      expect(validarParametros({ ...PARAMETROS_PADRAO, [campo]: valor }), `${campo} = ${valor}`).toBe(
        `O parâmetro "${ROTULOS_PARAMETROS[campo]}" precisa ser maior que zero.`,
      );
    }
  });

  it.each(CAMPOS)('%s: o que não é número é recusado', (campo) => {
    for (const valor of [Number.NaN, Number.POSITIVE_INFINITY, '3', null, undefined]) {
      expect(validarParametros({ ...PARAMETROS_PADRAO, [campo]: valor }), `${campo} = ${String(valor)}`).toBe(
        `O parâmetro "${ROTULOS_PARAMETROS[campo]}" precisa ser um número.`,
      );
    }
  });

  it('valores pequenos, mas maiores que zero, valem', () => {
    for (const campo of CAMPOS) expect(validarParametros({ ...PARAMETROS_PADRAO, [campo]: 0.01 }), campo).toBeNull();
  });
});

describe('percentualCompra: entre 0 e 1', () => {
  it('1 e acima são recusados, porque o preço de compra seria zero ou negativo', () => {
    for (const valor of [1, 1.5, 33]) {
      expect(validarParametros({ ...PARAMETROS_PADRAO, percentualCompra: valor }), String(valor)).toBe(
        'O parâmetro "Percentual de compra" precisa ficar entre 0 e 1 (por exemplo, 0,33 para 33%).',
      );
    }
  });

  it('0,01 e 0,99 valem', () => {
    expect(validarParametros({ ...PARAMETROS_PADRAO, percentualCompra: 0.01 })).toBeNull();
    expect(validarParametros({ ...PARAMETROS_PADRAO, percentualCompra: 0.99 })).toBeNull();
  });
});

describe('atualizarParametros e restaurarParametrosPadrao', () => {
  function configuracaoComDecisoes(): ConfiguracaoComprador {
    return {
      ...configuracaoPadrao(),
      registros: [{ produtoId: '1008', embalagem: 6 }],
      grupos: [{ id: 'g1', tipo: 'similar', membros: ['1018', '1019'], decididoEm: '2026-12-13' }],
      inativos: [{ produtoId: '1026', decididoEm: '2026-12-13' }],
      candidatosVistos: ['1018|1019'],
      ultimaLista: { geradaEm: '2026-12-13', itens: [{ produtoId: '1001', descricao: 'REFRIG. COLA', quantidade: 24 }] },
      ultimoBackupEm: '2026-12-13',
    };
  }

  it('atualiza os parâmetros e deixa o resto da configuração como estava', () => {
    const antes = configuracaoComDecisoes();
    const resultado = atualizarParametros(antes, { ...PARAMETROS_PADRAO, coberturaSemanas: 4, percentualCompra: 0.3 });
    if ('erro' in resultado) throw new Error(resultado.erro);
    expect(resultado.config.parametros).toEqual({ ...PARAMETROS_PADRAO, coberturaSemanas: 4, percentualCompra: 0.3 });
    expect({ ...resultado.config, parametros: antes.parametros }).toEqual(antes);
  });

  it('não altera a configuração recebida nem guarda o mesmo objeto dos parâmetros', () => {
    const antes = configuracaoComDecisoes();
    const novos = { ...PARAMETROS_PADRAO, gatilhoSemanas: 2 };
    const resultado = atualizarParametros(antes, novos);
    if ('erro' in resultado) throw new Error(resultado.erro);
    expect(antes.parametros).toEqual(PARAMETROS_PADRAO);
    expect(resultado.config.parametros).not.toBe(novos);
  });

  it('recusa parâmetros inválidos com a mensagem, e nada muda', () => {
    const antes = configuracaoComDecisoes();
    expect(atualizarParametros(antes, { ...PARAMETROS_PADRAO, coberturaSemanas: 0 })).toEqual({
      erro: 'O parâmetro "Cobertura alvo (semanas)" precisa ser maior que zero.',
    });
    expect(atualizarParametros(antes, { ...PARAMETROS_PADRAO, percentualCompra: 1.2 })).toEqual({
      erro: 'O parâmetro "Percentual de compra" precisa ficar entre 0 e 1 (por exemplo, 0,33 para 33%).',
    });
    expect(antes.parametros).toEqual(PARAMETROS_PADRAO);
  });

  it('restaurar os padrões volta a PARAMETROS_PADRAO, sem mexer nas decisões, nos registros e na última lista', () => {
    const antes: ConfiguracaoComprador = {
      ...configuracaoComDecisoes(),
      parametros: { ...PARAMETROS_PADRAO, coberturaSemanas: 5, percentualCompra: 0.25, limiteCaro: 50 },
    };
    const restaurada = restaurarParametrosPadrao(antes);
    expect(restaurada.parametros).toEqual(PARAMETROS_PADRAO);
    expect({ ...restaurada, parametros: antes.parametros }).toEqual(antes);
    expect(antes.parametros.coberturaSemanas).toBe(5);
  });

  it('a configuração restaurada não compartilha o objeto congelado dos padrões', () => {
    const restaurada = restaurarParametrosPadrao(configuracaoPadrao());
    expect(restaurada.parametros).not.toBe(PARAMETROS_PADRAO);
    expect(Object.isFrozen(restaurada.parametros)).toBe(false);
  });
});
