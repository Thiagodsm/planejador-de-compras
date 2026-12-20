// Normalização de texto usada pelas regras (descrições, categorias e tamanhos) e os textos que o app mostra
// ao comprador (números, motivos e marcadores). Funções puras, sem DOM nem armazenamento.

import { PONTO_PEDIDO_ITEM_BARATO, PONTO_PEDIDO_ITEM_CARO } from './tipos';
import type { AjusteSemana, Canal, CausaCobertura, RegraAplicada, RotuloCanal, SimilarItem } from './tipos';

export const CATEGORIA_SEM_CATEGORIA = 'Sem categoria';

/** Os canais de compra na ordem em que os blocos aparecem na lista e no arquivo, com "Canal a definir" por último (US6). */
export const ORDEM_DOS_CANAIS: readonly RotuloCanal[] = ['fornecedor', 'distribuidor', 'atacadista', 'a_definir'];

/** O título do bloco de cada canal na lista e no arquivo (FR-029). */
export const TITULO_DO_CANAL: Record<RotuloCanal, string> = {
  fornecedor: 'Pedido a fornecedores',
  distribuidor: 'Distribuidor de bebidas',
  atacadista: 'Atacadista',
  a_definir: 'Canal a definir',
};

/** O nome de cada canal na tela de registros por produto, no singular. */
export const NOME_DO_CANAL: Record<Canal, string> = {
  fornecedor: 'Pedido a fornecedor',
  distribuidor: 'Distribuidor de bebidas',
  atacadista: 'Atacadista',
};

/** Tira espaços das pontas e junta espaços repetidos, sem mudar letras nem acentos. */
export function limparEspacos(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/** Maiúsculas, sem acentos e com espaços simples. Serve para comparar textos. */
export function normalizarTexto(texto: string): string {
  return limparEspacos(
    texto
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase(),
  );
}

/**
 * Normaliza as categorias de uma lista de produtos (FR-006).
 * Vazia ou "Sem Categoria" vira "Sem categoria". Categorias que diferem só em maiúsculas,
 * minúsculas ou acentos viram uma, escrita como na primeira ocorrência.
 * Devolve uma categoria para cada posição da lista recebida.
 */
export function normalizarCategorias(categorias: readonly string[]): string[] {
  const primeiraGrafia = new Map<string, string>();
  return categorias.map((categoria) => {
    const limpa = limparEspacos(categoria ?? '');
    const chave = normalizarTexto(limpa);
    if (chave === '' || chave === 'SEM CATEGORIA') return CATEGORIA_SEM_CATEGORIA;
    const existente = primeiraGrafia.get(chave);
    if (existente !== undefined) return existente;
    primeiraGrafia.set(chave, limpa);
    return limpa;
  });
}

/** Chave para comparar categorias sem diferença de maiúsculas, minúsculas e acentos. */
export function chaveCategoria(categoria: string): string {
  return normalizarTexto(categoria);
}

export interface Tamanho {
  /** ML para volumes (litros viram ml) e G para pesos (quilos viram gramas). */
  unidade: 'ML' | 'G';
  valor: number;
}

const REGEX_TAMANHO = /(\d+(?:[.,]\d+)?)\s*(ML|LITROS|LITRO|LTS|LT|L|KG|GR|GM|G)(?![A-Z])/;

/** Dá o primeiro tamanho encontrado na descrição, em qualquer grafia ("2L", "2 LITROS", "1,5L", "NESTLE80G"). */
export function extrairTamanho(descricao: string): Tamanho | null {
  const encontrado = REGEX_TAMANHO.exec(normalizarTexto(descricao));
  if (!encontrado) return null;
  const numero = Number(encontrado[1]!.replace(',', '.'));
  if (!Number.isFinite(numero)) return null;
  switch (encontrado[2]) {
    case 'ML':
      return { unidade: 'ML', valor: numero };
    case 'KG':
      return { unidade: 'G', valor: numero * 1000 };
    case 'GR':
    case 'GM':
    case 'G':
      return { unidade: 'G', valor: numero };
    default:
      // L, LT, LTS, LITRO e LITROS
      return { unidade: 'ML', valor: numero * 1000 };
  }
}

/** A mesma frase com a primeira letra maiúscula: "código promocional" vira "Código promocional". */
export function primeiraMaiuscula(texto: string): string {
  return texto === '' ? texto : texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Tira da descrição (já normalizada) todos os tamanhos, como "350ML" ou "1,5 L". */
export function removerTamanhos(descricaoNormalizada: string): string {
  return descricaoNormalizada.replace(new RegExp(REGEX_TAMANHO.source, 'g'), ' ');
}

// ---------- Números e textos mostrados ao comprador ----------

/**
 * Número com vírgula decimal, no máximo `casas` casas e sem zeros à direita: 17,5 · 18 · 0,3.
 * O meio arredonda para cima, com tolerância ao ponto flutuante (0,35 → 0,4).
 */
export function formatarNumero(valor: number, casas = 1): string {
  const fator = 10 ** casas;
  const absoluto = Math.floor(Math.abs(valor) * fator + 0.5 + 1e-9) / fator;
  let texto = absoluto.toFixed(casas);
  if (texto.includes('.')) texto = texto.replace(/0+$/, '').replace(/\.$/, '');
  texto = texto.replace('.', ',');
  return valor < 0 && absoluto > 0 ? `-${texto}` : texto;
}

/** "36 (3 × 12)" quando a quantidade fecha embalagens inteiras de mais de 1 unidade; senão, só o número. */
export function textoQuantidade(quantidade: number, embalagem: number): string {
  if (embalagem > 1 && quantidade > 0 && Number.isInteger(quantidade / embalagem)) {
    return `${formatarNumero(quantidade, 2)} (${quantidade / embalagem} × ${embalagem})`;
  }
  return formatarNumero(quantidade, 2);
}

/** "passa de 8 semanas", com a causa entre parênteses nos dois casos que a SC-009 explica (arquivo Excel). */
export function marcadorCobertura(causa: CausaCobertura | undefined, semanas: number): string {
  const base = `passa de ${formatarNumero(semanas)} semanas`;
  if (causa === 'embalagem') return `${base} (embalagem)`;
  if (causa === 'minimo_unidade') return `${base} (mínimo de 1)`;
  return base;
}

/**
 * RN-19: marcador do item que tem produto parecido na mesma lista.
 * - vende menos que algum similar: cita o que mais vende e diz que este pode ser removido;
 * - empata no topo: cita os empatados;
 * - vende mais que todos: cita os outros.
 */
export function marcadorSimilar(similares: readonly SimilarItem[]): string {
  if (similares.length === 0) return '';
  const quemVendeMais = similares.filter((similar) => similar.vendeMais);
  if (quemVendeMais.length > 0) {
    const campeao = [...quemVendeMais].sort(
      (a, b) => b.vendido - a.vendido || a.descricao.localeCompare(b.descricao, 'pt-BR'),
    )[0]!;
    return `similar: ${campeao.descricao}, que vende mais — pode ser removido`;
  }
  const empatados = similares.filter((similar) => similar.vendeIgual);
  if (empatados.length > 0) {
    return `similar: ${empatados.map((similar) => similar.descricao).join(', ')}, que vende igual`;
  }
  return `similar: ${similares.map((similar) => similar.descricao).join(', ')}`;
}

export interface DadosMotivo {
  /** A venda semanal que entrou na conta, já com o ajuste da semana. */
  vendaConsiderada: number;
  atual: number;
  quantidade: number;
  embalagem: number;
  /** Pontos percentuais do ajuste da semana para a categoria. 0 quando não há. */
  ajustePercentual: number;
  regra: RegraAplicada;
  limitadoPeloPar: boolean;
  coberturaAcimaDeN: boolean;
  causaCobertura?: CausaCobertura;
  /** N da SC-009. */
  estoqueAltoSemanas: number;
  /** Quantos códigos o estoque e a venda somam, num grupo de mesmo produto. Vale a partir de 2. */
  codigosNoGrupo?: number;
}

/** "tem 20", ou "tem 20 (soma de 2 códigos)" quando o estoque é a soma de um grupo. */
function textoEstoque(atual: number, codigosNoGrupo: number | undefined): string {
  const base = `tem ${formatarNumero(atual)}`;
  return codigosNoGrupo !== undefined && codigosNoGrupo > 1 ? `${base} (soma de ${codigosNoGrupo} códigos)` : base;
}

/**
 * O motivo de cada item, numa linha: "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)",
 * seguido dos trechos que explicam o resultado, nesta ordem: ajuste da semana, giro baixo ou item caro,
 * teto do par e cobertura acima de N semanas.
 */
export function montarMotivo(dados: DadosMotivo): string {
  const partes: string[] = [];
  if (dados.regra === 'incluido') {
    // O comprador decidiu incluir: o motivo só dá o contexto de venda e de estoque.
    partes.push(
      'incluído pelo comprador',
      dados.vendaConsiderada > 0 ? `vende ~${formatarNumero(dados.vendaConsiderada)}/sem` : 'não vendeu no período',
      textoEstoque(dados.atual, dados.codigosNoGrupo),
    );
    return partes.join(' · ');
  } else {
    partes.push(
      `vende ~${formatarNumero(dados.vendaConsiderada)}/sem`,
      textoEstoque(dados.atual, dados.codigosNoGrupo),
      `sugerido ${textoQuantidade(dados.quantidade, dados.embalagem)}`,
    );
  }
  if (dados.ajustePercentual !== 0) partes.push(`+${formatarNumero(dados.ajustePercentual)}% da semana`);
  if (dados.regra === 'RN-16') partes.push(`giro baixo: pede com ${PONTO_PEDIDO_ITEM_BARATO} ou menos`);
  if (dados.regra === 'RN-12') partes.push(`item caro: pede com ${PONTO_PEDIDO_ITEM_CARO}`);
  if (dados.limitadoPeloPar) partes.push('limitado pelo par');
  if (dados.coberturaAcimaDeN) {
    const base = `passa de ${formatarNumero(dados.estoqueAltoSemanas)} semanas`;
    if (dados.causaCobertura === 'embalagem') partes.push(`${base} pela embalagem`);
    else if (dados.causaCobertura === 'minimo_unidade') partes.push(`${base} pelo mínimo de 1 unidade`);
    else partes.push(base);
  }
  return partes.join(' · ');
}

/** "2026-12-20" → "20/12/2026". */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "2026-12-13" → "13/12". */
export function formatarDiaMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** "Bebidas +30%, Doces +10%": como o ajuste da semana aparece na lista e no arquivo. */
export function descreverAjuste(ajuste: AjusteSemana): string {
  return Object.entries(ajuste.percentuais)
    .map(([categoria, percentual]) => `${categoria} +${formatarNumero(percentual)}%`)
    .join(', ');
}
