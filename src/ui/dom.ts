// Ajudantes pequenos para montar o DOM sem framework (research D-01).
// A interface nunca usa o atributo `style` (política de segurança do build, D-06): só classes.

export type ValorAtributo = string | number | boolean | null | undefined | ((evento: Event) => void);
export type Filho = Node | string | number | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  atributos: Record<string, ValorAtributo> = {},
  ...filhos: (Filho | Filho[])[]
): HTMLElementTagNameMap[K] {
  const elemento = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (nome.startsWith('on') && typeof valor === 'function') {
      elemento.addEventListener(nome.slice(2).toLowerCase(), valor as EventListener);
    } else if (nome === 'class') {
      elemento.className = String(valor);
    } else if (nome === 'for') {
      elemento.setAttribute('for', String(valor));
    } else if (valor === true) {
      elemento.setAttribute(nome, '');
    } else {
      elemento.setAttribute(nome, String(valor));
    }
  }
  anexar(elemento, filhos);
  return elemento;
}

export function anexar(pai: Node, filhos: (Filho | Filho[])[]): void {
  for (const filho of filhos) {
    if (Array.isArray(filho)) {
      anexar(pai, filho);
    } else if (filho === null || filho === undefined || filho === false) {
      continue;
    } else if (typeof filho === 'string' || typeof filho === 'number') {
      pai.appendChild(document.createTextNode(String(filho)));
    } else {
      pai.appendChild(filho);
    }
  }
}

export function limpar(elemento: Element): void {
  while (elemento.firstChild) elemento.removeChild(elemento.firstChild);
}

/**
 * Refaz o conteúdo de um painel mantendo o foco no mesmo campo.
 * Os campos que precisam manter o foco levam o atributo `data-foco` com um nome único.
 */
export function renderizarPreservandoFoco(container: HTMLElement, montar: () => void): void {
  const ativo = document.activeElement as HTMLInputElement | null;
  const nomeFoco = ativo && container.contains(ativo) ? ativo.dataset['foco'] : undefined;
  const inicio = nomeFoco ? ativo?.selectionStart ?? null : null;
  const fim = nomeFoco ? ativo?.selectionEnd ?? null : null;
  limpar(container);
  montar();
  if (nomeFoco) {
    // O nome pode trazer o ID do produto, que é texto livre do relatório: CSS.escape evita um seletor quebrado.
    const novo = container.querySelector<HTMLElement>(`[data-foco="${CSS.escape(nomeFoco)}"]`);
    if (novo) {
      novo.focus();
      if (inicio !== null && fim !== null && novo instanceof HTMLInputElement) {
        try {
          novo.setSelectionRange(inicio, fim);
        } catch {
          // Campos como number e date não aceitam seleção.
        }
      }
    }
  }
}

/** Baixa um Blob como arquivo, pelo método do navegador (nada vai para a rede). */
export function baixarBlob(blob: Blob, nomeArquivo: string): void {
  const endereco = URL.createObjectURL(blob);
  const link = h('a', { href: endereco, download: nomeArquivo, class: 'invisivel' });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(endereco), 10_000);
}
