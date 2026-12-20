// Anúncios para leitores de tela (T086).
//
// O app refaz o painel inteiro a cada mudança. Um `role="alert"` ou `role="status"` dentro dele nasce de novo junto,
// e os leitores de tela leem de novo o que já tinham lido (um erro que continua na tela seria repetido a cada clique).
// Por isso as regiões "vivas" são duas, fixas, fora dos painéis (educada e urgente), e o texto vai para elas.
//
// O que deve ser lido leva o atributo `data-anuncio` (`erro` é urgente; `aviso`, `mensagem` e `total` são educados).
// O texto vem de `data-anuncio-texto` ou, se faltar, do próprio conteúdo. Depois de cada desenho, e depois de cada
// atualização feita direto no DOM, só o que mudou desde a última vez no mesmo painel é anunciado: o total que mudou,
// uma mensagem nova, um erro novo. O que continua na tela não é lido de novo.

import { h } from './dom';

const ID_EDUCADA = 'anuncios';
const ID_URGENTE = 'anuncios-urgentes';
/** Esvaziar a região e escrever só depois faz o leitor ler de novo um texto igual ao anterior. */
const ATRASO_EM_MS = 80;

const lidoPorPainel = new Map<string, ReadonlySet<string>>();
const pendentes = new Map<string, number>();

/** As duas regiões fixas, escondidas só da vista (continuam na árvore de acessibilidade). Ficam no casco do app. */
export function criarRegiaoDeAnuncios(): HTMLElement {
  return h(
    'div',
    { class: 'invisivel' },
    h('div', { id: ID_EDUCADA, role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }),
    h('div', { id: ID_URGENTE, role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' }),
  );
}

export function anunciar(texto: string, urgente = false): void {
  const id = urgente ? ID_URGENTE : ID_EDUCADA;
  const regiao = document.getElementById(id);
  if (!regiao) return;
  regiao.textContent = '';
  const anterior = pendentes.get(id);
  if (anterior !== undefined) window.clearTimeout(anterior);
  pendentes.set(
    id,
    window.setTimeout(() => {
      regiao.textContent = texto;
      pendentes.delete(id);
    }, ATRASO_EM_MS),
  );
}

function limparTexto(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim();
}

/**
 * O que há de novo para o leitor de tela: os textos de agora que não estavam na vez anterior, na ordem da tela.
 * `lidos` é o que passa a valer como "já lido", e um texto que sumiu pode ser lido de novo quando voltar.
 */
export function textosNovos(antes: ReadonlySet<string>, textos: readonly string[]): { novos: string[]; lidos: Set<string> } {
  const lidos = new Set<string>();
  const novos: string[] = [];
  for (const bruto of textos) {
    const texto = limparTexto(bruto);
    if (texto === '' || lidos.has(texto)) continue;
    lidos.add(texto);
    if (!antes.has(texto)) novos.push(texto);
  }
  return { novos, lidos };
}

/**
 * Chamada depois de desenhar um painel (ou de mexer nele direto): anuncia o que tem `data-anuncio`, está à vista e é
 * novo desde a última vez. O painel precisa ter um `id`, que é a chave do que já foi lido.
 */
export function anunciarNovidades(painel: HTMLElement): void {
  const marcados = Array.from(painel.querySelectorAll<HTMLElement>('[data-anuncio]')).filter((elemento) => !elemento.closest('[hidden]'));
  for (const urgente of [false, true]) {
    const textos = marcados
      .filter((elemento) => (elemento.dataset['anuncio'] === 'erro') === urgente)
      .map((elemento) => elemento.dataset['anuncioTexto'] ?? elemento.textContent ?? '');
    const chave = `${painel.id}${urgente ? ':urgente' : ''}`;
    const { novos, lidos } = textosNovos(lidoPorPainel.get(chave) ?? new Set(), textos);
    lidoPorPainel.set(chave, lidos);
    if (novos.length > 0) anunciar(novos.join('. '), urgente);
  }
}

/** Para quem mexe no painel direto no DOM (sem refazer tudo): anuncia o que mudou nele. */
export function anunciarNovidadesDe(idDoPainel: string): void {
  const painel = document.getElementById(idDoPainel);
  if (painel) anunciarNovidades(painel);
}

/** Uma lista nova começa do zero: o total igual ao da lista anterior também deve ser lido. */
export function esquecerAnuncios(idDoPainel: string): void {
  lidoPorPainel.delete(idDoPainel);
  lidoPorPainel.delete(`${idDoPainel}:urgente`);
}
