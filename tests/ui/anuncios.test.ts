// T086: o app refaz o painel inteiro a cada mudança, então o que o leitor de tela precisa ouvir (o total novo, uma mensagem)
// vai para uma região fixa. Esta parte pura decide o que há de novo desde o último desenho do painel.

import { describe, expect, it } from 'vitest';
import { textosNovos } from '../../src/ui/anuncios';

const TOTAL_1 = 'TOTAL PREVISTO R$ 1.209,24';
const TOTAL_2 = 'TOTAL PREVISTO R$ 1.249,36';

describe('T086: o que o leitor de tela ouve depois de cada desenho do painel', () => {
  it('no primeiro desenho, tudo o que é anunciável é novo, na ordem da tela', () => {
    const { novos, lidos } = textosNovos(new Set(), ['Lista gerada.', TOTAL_1]);
    expect(novos).toEqual(['Lista gerada.', TOTAL_1]);
    expect([...lidos]).toEqual(['Lista gerada.', TOTAL_1]);
  });

  it('o texto que já estava no desenho anterior não é lido de novo', () => {
    const primeiro = textosNovos(new Set(), [TOTAL_1]);
    const segundo = textosNovos(primeiro.lidos, [TOTAL_1]);
    expect(segundo.novos).toEqual([]);
  });

  it('o total que mudou é lido, e o antigo deixa de contar como lido', () => {
    const primeiro = textosNovos(new Set(), [TOTAL_1]);
    const segundo = textosNovos(primeiro.lidos, [TOTAL_2]);
    expect(segundo.novos).toEqual([TOTAL_2]);
    expect(segundo.lidos.has(TOTAL_1)).toBe(false);
    // Voltar ao valor anterior também é uma mudança, e é lida.
    expect(textosNovos(segundo.lidos, [TOTAL_1]).novos).toEqual([TOTAL_1]);
  });

  it('uma mensagem nova aparece ao lado do total que não mudou, e só ela é lida', () => {
    const antes = textosNovos(new Set(), [TOTAL_1]).lidos;
    const { novos } = textosNovos(antes, [TOTAL_1, 'Registro salvo.']);
    expect(novos).toEqual(['Registro salvo.']);
  });

  it('a mensagem que some do painel pode ser lida de novo quando voltar', () => {
    const comMensagem = textosNovos(new Set(), ['Registro salvo.']).lidos;
    const semMensagem = textosNovos(comMensagem, []).lidos;
    expect(textosNovos(semMensagem, ['Registro salvo.']).novos).toEqual(['Registro salvo.']);
  });

  it('espaços sobrando e quebras de linha não criam texto novo, e o repetido no mesmo desenho vale uma vez', () => {
    const { novos, lidos } = textosNovos(new Set(['Parâmetros salvos.']), ['  Parâmetros   salvos.\n', 'Erro  no\narquivo', 'Erro no arquivo']);
    expect(novos).toEqual(['Erro no arquivo']);
    expect([...lidos]).toEqual(['Parâmetros salvos.', 'Erro no arquivo']);
  });

  it('texto vazio não é anunciado', () => {
    expect(textosNovos(new Set(), ['', '   ', '\n']).novos).toEqual([]);
  });
});
