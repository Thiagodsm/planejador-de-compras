// Um calculador mínimo das fórmulas que a aba "Lista" usa (+, −, ×, parênteses, referências de célula e SUM),
// para os testes conferirem que a planilha, ao ser aberta, chega aos mesmos valores que o app.

import type { AbaEscrita, CelulaEscrita } from '../../src/regras/tipos';

function letraDaColuna(indice: number): string {
  return String.fromCharCode(65 + indice); // as abas de teste têm menos de 26 colunas
}

function enderecoDe(linha: number, coluna: number): string {
  return `${letraDaColuna(coluna)}${linha + 1}`;
}

/** Calcula todas as fórmulas da aba a partir dos valores digitados (ignora o resultado em cache). */
export function calcularFormulas(aba: AbaEscrita): Map<string, number> {
  const celulas = new Map<string, CelulaEscrita>();
  aba.linhas.forEach((linha, i) => linha.forEach((celula, j) => celulas.set(enderecoDe(i, j), celula)));
  const resultados = new Map<string, number>();

  const valorDe = (endereco: string): number => {
    const jaCalculado = resultados.get(endereco);
    if (jaCalculado !== undefined) return jaCalculado;
    const celula = celulas.get(endereco);
    const valor = celula?.formula !== undefined ? avaliar(celula.formula) : typeof celula?.valor === 'number' ? celula.valor : 0;
    if (celula?.formula !== undefined) resultados.set(endereco, valor);
    return valor;
  };

  const expandir = (argumento: string): number[] => {
    const faixa = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(argumento);
    if (!faixa) return [valorDe(argumento)];
    if (faixa[1] !== faixa[3]) throw new Error(`Faixa em mais de uma coluna: ${argumento}`);
    const valores: number[] = [];
    for (let linha = Number(faixa[2]); linha <= Number(faixa[4]); linha++) valores.push(valorDe(`${faixa[1]}${linha}`));
    return valores;
  };

  function avaliar(formula: string): number {
    if (formula.startsWith('=')) throw new Error(`A fórmula não deve começar com "=": ${formula}`);
    const semSoma = formula.replace(/SUM\(([^()]*)\)/g, (_inteiro, argumentos: string) =>
      String(argumentos.split(',').flatMap(expandir).reduce((soma, valor) => soma + valor, 0)),
    );
    const numerica = semSoma.replace(/[A-Z]+\d+/g, (endereco) => `(${valorDe(endereco)})`);
    if (!/^[\d.+\-*/() e]+$/.test(numerica)) throw new Error(`Fórmula fora do que o teste calcula: ${formula}`);
    return Function(`"use strict"; return (${numerica});`)() as number;
  }

  celulas.forEach((celula, endereco) => {
    if (celula.formula !== undefined) valorDe(endereco);
  });
  return resultados;
}

/** O valor de cada célula da aba depois de recalcular as fórmulas: o que o comprador veria ao abrir no Excel. */
export function valoresRecalculados(aba: AbaEscrita): (string | number | null)[][] {
  const resultados = calcularFormulas(aba);
  return aba.linhas.map((linha, i) => linha.map((celula, j) => resultados.get(enderecoDe(i, j)) ?? celula.valor));
}
