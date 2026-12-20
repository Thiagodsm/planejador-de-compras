// Grupos de equivalência (US3): os candidatos a grupo (D-09, FR-019 e FR-022), a visão dos grupos que o
// comprador decidiu (D-08, itens 5 e 11) e as invariantes das decisões (FR-020). Funções puras.
// O sistema só sugere: nada vira grupo sem a decisão do comprador.

import { validarGrupos } from '../config/validacao';
import type { DetalheDoCandidato } from './alertas';
import { chaveCategoria, extrairTamanho, normalizarTexto, removerTamanhos } from './texto';
import type { Tamanho } from './texto';
import { somarVendasPorId } from './venda-semanal';
import type {
  CandidatoGrupo,
  DecisaoGrupo,
  EntradaCalculo,
  MotivoCandidato,
  ProdutoInativo,
  ProdutoPlanograma,
} from './tipos';

// ---------- Listas de palavras (D-09) ----------
// Valem para descrições já normalizadas: maiúsculas e sem acentos.

const ABREVIACOES: Readonly<Record<string, string>> = {
  CHOC: 'CHOCOLATE',
  REFRIG: 'REFRIGERANTE',
  REFRI: 'REFRIGERANTE',
  ENERG: 'ENERGETICO',
};

/** Palavras que não distinguem um produto do outro. */
const PALAVRAS_GENERICAS: ReadonlySet<string> = new Set([
  'DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'AO', 'A', 'O', 'EM', 'P', 'PARA', 'NO', 'NA', 'UN', 'UND', 'UNID', 'UNIDADES',
]);

const PALAVRAS_DE_EMBALAGEM: ReadonlySet<string> = new Set([
  'LATA', 'GARRAFA', 'PET', 'POTE', 'GALAO', 'PACOTE', 'PCT', 'CAIXA', 'CX', 'SACHE', 'FARDO', 'LONG', 'NECK',
]);

const PALAVRAS_NEUTRAS: ReadonlySet<string> = new Set(['ORIGINAL', 'TRADICIONAL', 'TRAD', 'CLASSICO']);

/** Marcam o código como promocional. O "%" também marca. */
const PALAVRAS_PROMOCIONAIS: ReadonlySet<string> = new Set(['GRATIS', 'LEVE', 'PAGUE', 'PROMO', 'PROMOCIONAL', 'BRINDE']);

/** Quem difere por uma destas palavras é outra versão do produto, e não o mesmo produto. */
const VERSOES: ReadonlySet<string> = new Set([
  'ZERO', 'DIET', 'LIGHT', 'INTEGRAL', 'INTEGRAIS', 'LACTOSE', 'ACUCAR', 'SUGAR', 'FREE', 'DESNATADO', 'SEMIDESNATADO',
]);

/** Uma palavra de sabor diferente separa produtos: Fanta Laranja e Fanta Uva não são candidatas. */
const SABORES: ReadonlySet<string> = new Set([
  'LARANJA', 'UVA', 'LIMAO', 'MORANGO', 'CHOCOLATE', 'BAUNILHA', 'COCO', 'MARACUJA', 'MANGA', 'ABACAXI', 'PESSEGO', 'MACA',
  'BANANA', 'GUARANA', 'COLA', 'LIMONADA', 'FRAMBOESA', 'CEREJA', 'MENTA', 'CAFE', 'CARAMELO', 'LEITE', 'BRANCO', 'WHITE',
  'DARK', 'AMARGO', 'MEIO', 'ACAI', 'MELANCIA', 'TANGERINA', 'FLOCOS', 'CREME', 'QUEIJO', 'CEBOLA', 'CHURRASCO', 'PIMENTA',
  'GALINHA', 'CARNE', 'BACON', 'PRESUNTO', 'FRANGO', 'TOMATE', 'NATURAL', 'MISTO', 'AVELA', 'AMENDOIM', 'BLACK', 'RED',
  'BLUE', 'VERDE', 'ROSA', 'AZEDINHO', 'MANGO', 'LOCO', 'VIOLET', 'GINSENG', 'CAIPIRA', 'MOR', 'MARAC', 'LIMONETO', 'SODA',
  'ABACATE', 'GOIABA', 'ERVA', 'DOCE', 'SALGADO', 'PICANTE',
]);

/** Até esta diferença relativa, dois tamanhos da mesma dimensão ainda são "variação de gramatura". */
const DIFERENCA_MAXIMA_DE_TAMANHO = 0.2;
const FOLGA_DE_PONTO_FLUTUANTE = 1e-9;

/** "COM", "SEM", "C/" e "S/" ligados à palavra seguinte: "COM:SAL", "SEM:SAL". */
const REGEX_COM_SEM = /\b(?:(COM|SEM)(?![A-Z0-9])|(C|S)\/)\s*([A-Z]+)/g;

const COLETOR_DE_IDS = new Intl.Collator('pt-BR', { numeric: true });

// ---------- A descrição normalizada ----------

export interface DescricaoAnalisada {
  /** A descrição inteira, em maiúsculas, sem acentos e com espaços simples. */
  normalizada: string;
  tamanho: Tamanho | null;
  /** As palavras que distinguem o produto, sem tamanho, sem genéricas, de embalagem e neutras. */
  palavras: ReadonlySet<string>;
  /** Tem termo promocional ("GRÁTIS", "LEVE", "PAGUE", "%"...). */
  promocional: boolean;
}

/**
 * Normaliza a descrição para comparar produtos (D-09):
 * - expande as abreviações (CHOC, REFRIG, REFRI, ENERG);
 * - separa o tamanho do resto da descrição;
 * - liga COM, C/, SEM e S/ à palavra seguinte, porque "com sal" e "sem sal" são produtos diferentes;
 * - deixa de lado as palavras genéricas, de embalagem e neutras;
 * - tira as palavras promocionais, e marca o código como promocional.
 */
export function tokensDescricao(descricao: string): DescricaoAnalisada {
  const normalizada = normalizarTexto(descricao);
  const tamanho = extrairTamanho(normalizada);
  const semTamanho = removerTamanhos(normalizada);
  const ligada = semTamanho.replace(
    REGEX_COM_SEM,
    (_trecho, palavra: string | undefined, letra: string | undefined, seguinte: string) =>
      ` ${palavra ?? (letra === 'C' ? 'COM' : 'SEM')}:${seguinte} `,
  );

  let promocional = ligada.includes('%');
  const palavras = new Set<string>();
  for (const trecho of ligada.split(/[^A-Z0-9%:]+/)) {
    for (const parte of trecho.match(/[A-Z]+:[A-Z]+|[A-Z]+|[0-9%]+/g) ?? []) {
      const palavra = ABREVIACOES[parte] ?? parte;
      if (PALAVRAS_PROMOCIONAIS.has(palavra)) {
        promocional = true;
        continue;
      }
      const soNumero = /^\d+$/.test(palavra) || palavra.includes('%');
      if (soNumero || PALAVRAS_GENERICAS.has(palavra) || PALAVRAS_DE_EMBALAGEM.has(palavra) || PALAVRAS_NEUTRAS.has(palavra)) {
        continue;
      }
      palavras.add(palavra);
    }
  }
  return { normalizada, tamanho, palavras, promocional };
}

// ---------- Chave do par ----------

/** A chave de um par, "idA|idB", com o menor ID primeiro. É a mesma em qualquer ordem. */
export function chaveDoPar(idA: string, idB: string): string {
  return COLETOR_DE_IDS.compare(idA, idB) <= 0 ? `${idA}|${idB}` : `${idB}|${idA}`;
}

// ---------- Por que dois produtos são candidatos ----------

export interface MotivoDoPar {
  motivo: MotivoCandidato;
  /** O motivo em linguagem simples, para a tela. */
  texto: string;
}

const TEXTO_DO_MOTIVO: Readonly<Record<MotivoCandidato, string>> = {
  descricao_identica: 'descrição idêntica',
  codigo_promocional: 'código promocional',
  variacao_gramatura: 'variação de gramatura',
  nome_contido: 'nome contido no outro',
  marca_similar: 'possível marca similar',
};

function tamanhosIguais(a: Tamanho | null, b: Tamanho | null): boolean {
  if (a === null || b === null) return a === b;
  return a.unidade === b.unidade && a.valor === b.valor;
}

/** Sem tamanho em um dos lados, não há o que comparar. Com tamanhos, têm de ser da mesma dimensão e até 20% distantes. */
function tamanhosCompativeis(a: Tamanho | null, b: Tamanho | null): boolean {
  if (a === null || b === null) return true;
  if (a.unidade !== b.unidade) return false;
  const maior = Math.max(a.valor, b.valor);
  const menor = Math.min(a.valor, b.valor);
  return maior === 0 || (maior - menor) / maior <= DIFERENCA_MAXIMA_DE_TAMANHO + FOLGA_DE_PONTO_FLUTUANTE;
}

function resultado(motivo: MotivoCandidato, complemento = ''): MotivoDoPar {
  return { motivo, texto: TEXTO_DO_MOTIVO[motivo] + complemento };
}

/**
 * Diz se dois produtos da mesma categoria parecem o mesmo produto e por quê (D-09). Devolve `null` quando não são candidatos.
 * Nunca são candidatos os pares com tamanhos de dimensões diferentes ou mais de 20% distantes, os que diferem por
 * uma palavra de versão ou por "com" e "sem", e os que diferem por sabor.
 */
export function motivoDoPar(a: DescricaoAnalisada, b: DescricaoAnalisada): MotivoDoPar | null {
  const mesmoTamanho = tamanhosIguais(a.tamanho, b.tamanho);
  const mesmasPalavras = a.palavras.size === b.palavras.size && [...a.palavras].every((palavra) => b.palavras.has(palavra));
  if (a.normalizada === b.normalizada || (mesmasPalavras && mesmoTamanho && !a.promocional && !b.promocional)) {
    return resultado('descricao_identica');
  }
  if (!tamanhosCompativeis(a.tamanho, b.tamanho)) return null;
  if (a.palavras.size === 0 || b.palavras.size === 0) return null;

  const soEmA = [...a.palavras].filter((palavra) => !b.palavras.has(palavra));
  const soEmB = [...b.palavras].filter((palavra) => !a.palavras.has(palavra));
  const emComum = a.palavras.size - soEmA.length;
  const total = emComum + soEmA.length + soEmB.length;
  const diferentes = [...soEmA, ...soEmB];

  if (diferentes.some((palavra) => VERSOES.has(palavra) || palavra.startsWith('COM:') || palavra.startsWith('SEM:'))) return null;
  if (a.promocional !== b.promocional && emComum / total >= 0.5 && mesmoTamanho) return resultado('codigo_promocional');
  if (soEmA.length === 0 && soEmB.length === 0) {
    return mesmoTamanho ? resultado('descricao_identica') : resultado('variacao_gramatura');
  }
  if ((soEmA.length === 0 || soEmB.length === 0) && emComum >= 2) {
    return resultado('nome_contido', mesmoTamanho ? '' : ', com gramatura diferente');
  }
  if (soEmA.length === 1 && soEmB.length === 1 && emComum >= 2 && !diferentes.some((palavra) => SABORES.has(palavra))) {
    return resultado('marca_similar');
  }
  return null;
}

// ---------- Os candidatos de uma geração ----------

type EntradaDeCandidatos = Pick<EntradaCalculo, 'produtos' | 'vendas' | 'grupos' | 'inativos' | 'candidatosVistos'>;

interface ProdutoAnalisado {
  produto: ProdutoPlanograma;
  descricao: DescricaoAnalisada;
  ativo: boolean;
}

/**
 * Sugere pares de cadastros que parecem o mesmo produto, sempre com o motivo (FR-019). Só pares da mesma categoria,
 * nunca cadeias. Ficam de fora os produtos inativos, os pares já decididos (inclusive "não relacionado") e os pares
 * de dois produtos que já estão em grupos (não há como unir grupos). Primeiro vêm os pares com venda ou estoque nos
 * dois códigos, e entre eles os novos (FR-022).
 */
export function sugerirCandidatos(entrada: EntradaDeCandidatos): CandidatoGrupo[] {
  const inativos = new Set(entrada.inativos.map((inativo) => inativo.produtoId));
  const vistos = new Set(entrada.candidatosVistos);

  const vendido = somarVendasPorId(entrada.vendas);

  const decididos = new Set<string>();
  const emGrupo = new Set<string>();
  for (const grupo of entrada.grupos) {
    for (let i = 0; i < grupo.membros.length; i += 1) {
      for (let j = i + 1; j < grupo.membros.length; j += 1) decididos.add(chaveDoPar(grupo.membros[i]!, grupo.membros[j]!));
    }
    if (grupo.tipo !== 'nao_relacionado') for (const membro of grupo.membros) emGrupo.add(membro);
  }

  const porCategoria = new Map<string, ProdutoAnalisado[]>();
  for (const produto of entrada.produtos) {
    if (inativos.has(produto.id)) continue;
    const chave = chaveCategoria(produto.categoria);
    const analisado: ProdutoAnalisado = {
      produto,
      descricao: tokensDescricao(produto.descricao),
      ativo: (vendido.get(produto.id) ?? 0) > 0 || produto.atual > 0,
    };
    const lista = porCategoria.get(chave);
    if (lista) lista.push(analisado);
    else porCategoria.set(chave, [analisado]);
  }

  const achados: { candidato: CandidatoGrupo; categoria: string; descricao: string }[] = [];
  for (const lista of porCategoria.values()) {
    for (let i = 0; i < lista.length; i += 1) {
      for (let j = i + 1; j < lista.length; j += 1) {
        const [primeiro, segundo] =
          COLETOR_DE_IDS.compare(lista[i]!.produto.id, lista[j]!.produto.id) <= 0 ? [lista[i]!, lista[j]!] : [lista[j]!, lista[i]!];
        const chave = chaveDoPar(primeiro.produto.id, segundo.produto.id);
        if (decididos.has(chave)) continue;
        if (emGrupo.has(primeiro.produto.id) && emGrupo.has(segundo.produto.id)) continue;
        const motivo = motivoDoPar(primeiro.descricao, segundo.descricao);
        if (!motivo) continue;
        achados.push({
          candidato: {
            a: primeiro.produto.id,
            b: segundo.produto.id,
            motivo: motivo.motivo,
            texto: motivo.texto,
            ativosNosDois: primeiro.ativo && segundo.ativo,
            novo: !vistos.has(chave),
          },
          categoria: primeiro.produto.categoria,
          descricao: primeiro.produto.descricao,
        });
      }
    }
  }

  const coletor = new Intl.Collator('pt-BR');
  achados.sort(
    (x, y) =>
      Number(y.candidato.ativosNosDois) - Number(x.candidato.ativosNosDois) ||
      Number(y.candidato.novo) - Number(x.candidato.novo) ||
      coletor.compare(x.categoria, y.categoria) ||
      coletor.compare(x.descricao, y.descricao) ||
      COLETOR_DE_IDS.compare(x.candidato.a, y.candidato.a) ||
      COLETOR_DE_IDS.compare(x.candidato.b, y.candidato.b),
  );
  return achados.map((achado) => achado.candidato);
}

/** A venda do período e o estoque de cada produto do relatório: o que o comprador precisa ver para decidir sobre um par. */
export function detalharProdutos(entrada: Pick<EntradaCalculo, 'produtos' | 'vendas'>): Map<string, DetalheDoCandidato> {
  const vendido = somarVendasPorId(entrada.vendas);
  return new Map(
    entrada.produtos.map((produto) => [
      produto.id,
      { id: produto.id, descricao: produto.descricao, vendido: vendido.get(produto.id) ?? 0, atual: produto.atual },
    ]),
  );
}

// ---------- Os grupos decididos num cálculo ----------

export type PapelNoGrupo = 'normal' | 'principal' | 'membro' | 'inativo';

export interface VisaoDosGrupos {
  /**
   * - `inativo`: nunca recebe sugestão nem alerta;
   * - `principal`: o código que recebe a sugestão do grupo de mesmo produto;
   * - `membro`: outro código do grupo de mesmo produto, que só soma estoque e vendas;
   * - `normal`: os demais, inclusive os similares, que são avaliados cada um por si.
   */
  papel(produtoId: string): PapelNoGrupo;
  /** Todos os códigos do grupo de mesmo produto do principal, o principal inclusive, estejam ou não no relatório. */
  membrosDoGrupo(principalId: string): string[];
  /** Os outros produtos do grupo de similares que estão no relatório e não são inativos. */
  similaresDe(produtoId: string): string[];
  /** A venda deste código já entra na soma de um grupo de mesmo produto válido. */
  vendaJaContada(produtoId: string): boolean;
}

/**
 * Aplica as decisões do comprador sobre o relatório de estoque (D-08, itens 5 e 11).
 * Um grupo de mesmo produto só vale quando o principal está no relatório e não é inativo. Sem isso, os outros
 * códigos presentes ficam normais, e a decisão continua guardada para quando o principal voltar.
 */
export function aplicarGrupos(
  produtos: readonly ProdutoPlanograma[],
  grupos: readonly DecisaoGrupo[],
  inativos: readonly ProdutoInativo[],
): VisaoDosGrupos {
  const noRelatorio = new Set(produtos.map((produto) => produto.id));
  const inativosIds = new Set(inativos.map((inativo) => inativo.produtoId));
  const papeis = new Map<string, PapelNoGrupo>();
  const membrosPorPrincipal = new Map<string, string[]>();
  const similares = new Map<string, string[]>();
  const vendasContadas = new Set<string>();

  for (const grupo of grupos) {
    if (grupo.tipo === 'mesmo_produto') {
      const principal = grupo.principal;
      if (principal === undefined || !noRelatorio.has(principal) || inativosIds.has(principal)) continue;
      membrosPorPrincipal.set(principal, [...grupo.membros]);
      for (const membro of grupo.membros) {
        vendasContadas.add(membro);
        if (membro !== principal && noRelatorio.has(membro)) papeis.set(membro, 'membro');
      }
      papeis.set(principal, 'principal');
    } else if (grupo.tipo === 'similar') {
      const presentes = grupo.membros.filter((membro) => noRelatorio.has(membro) && !inativosIds.has(membro));
      for (const membro of presentes) similares.set(membro, presentes.filter((outro) => outro !== membro));
    }
  }
  for (const id of inativosIds) if (noRelatorio.has(id)) papeis.set(id, 'inativo');

  return {
    papel: (produtoId) => papeis.get(produtoId) ?? 'normal',
    membrosDoGrupo: (principalId) => [...(membrosPorPrincipal.get(principalId) ?? [principalId])],
    similaresDe: (produtoId) => [...(similares.get(produtoId) ?? [])],
    vendaJaContada: (produtoId) => vendasContadas.has(produtoId),
  };
}

// ---------- As invariantes das decisões ----------

/**
 * Confere uma decisão nova contra as que já existem (FR-020). Devolve a mensagem do primeiro problema, ou `null`.
 * - o grupo tem pelo menos 2 produtos diferentes;
 * - o principal é obrigatório em "mesmo produto", precisa ser membro e não pode estar inativo;
 * - só "mesmo produto" tem principal;
 * - um produto está em no máximo um grupo de "mesmo produto" ou "similar";
 * - "não relacionado" só registra a decisão e pode conviver com os outros.
 */
export function validarDecisao(
  decisao: DecisaoGrupo,
  existentes: readonly DecisaoGrupo[],
  inativos: readonly ProdutoInativo[],
): string | null {
  return validarGrupos([...existentes, decisao], inativos);
}
