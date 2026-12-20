import './ui/estilos.css';
import { configuracaoPadrao, pedirArmazenamentoPersistente } from './config/armazenamento';
import { anunciarNovidades, criarRegiaoDeAnuncios } from './ui/anuncios';
import { renderizarConfiguracoes } from './ui/configuracoes';
import { h, limpar, renderizarPreservandoFoco } from './ui/dom';
import { assinar, atualizarEstado, obterEstado, substituirConfig } from './ui/estado';
import type { Aba } from './ui/estado';
import { renderizarGerar } from './ui/gerar';
import { renderizarRevisar } from './ui/revisar';

const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'gerar', rotulo: 'Gerar' },
  { id: 'revisar', rotulo: 'Revisar' },
  { id: 'configuracoes', rotulo: 'Configurações' },
];

function montarCasca(raiz: HTMLElement): { painel: (id: Aba) => HTMLElement; avisos: HTMLElement; abas: HTMLElement } {
  const avisos = h('div', { id: 'avisos-config' });
  const abas = h('div', { class: 'abas', role: 'tablist', 'aria-label': 'Seções do app' });
  const paineis = new Map<Aba, HTMLElement>();
  for (const aba of ABAS) {
    paineis.set(
      aba.id,
      h('section', {
        id: `painel-${aba.id}`,
        class: 'painel',
        role: 'tabpanel',
        'aria-labelledby': `aba-${aba.id}`,
        tabindex: '-1',
      }),
    );
  }
  raiz.appendChild(
    h(
      'div',
      { class: 'app' },
      h('header', { class: 'topo' }, h('h1', { class: 'titulo-app' }, 'Planejador de compras'), abas),
      h('main', {}, avisos, ...ABAS.map((aba) => paineis.get(aba.id) as HTMLElement)),
      // Fora dos painéis, que são refeitos a cada mudança: é aqui que o leitor de tela ouve o total novo e as mensagens.
      criarRegiaoDeAnuncios(),
    ),
  );
  return { painel: (id) => paineis.get(id) as HTMLElement, avisos, abas };
}

function desenharAbas(abas: HTMLElement): void {
  const estado = obterEstado();
  limpar(abas);
  ABAS.forEach((aba, indice) => {
    const selecionada = estado.aba === aba.id;
    abas.appendChild(
      h(
        'button',
        {
          id: `aba-${aba.id}`,
          class: 'aba',
          type: 'button',
          role: 'tab',
          'aria-selected': selecionada ? 'true' : 'false',
          'aria-controls': `painel-${aba.id}`,
          tabindex: selecionada ? '0' : '-1',
          onclick: () => atualizarEstado({ aba: aba.id }),
          onkeydown: (evento: Event) => {
            const tecla = (evento as KeyboardEvent).key;
            if (tecla !== 'ArrowRight' && tecla !== 'ArrowLeft') return;
            const proxima = ABAS[(indice + (tecla === 'ArrowRight' ? 1 : ABAS.length - 1)) % ABAS.length] as (typeof ABAS)[number];
            atualizarEstado({ aba: proxima.id });
            document.getElementById(`aba-${proxima.id}`)?.focus();
          },
        },
        aba.rotulo,
      ),
    );
  });
}

function desenharAvisoConfig(container: HTMLElement): void {
  const estado = obterEstado();
  limpar(container);
  if (!estado.avisoConfig) return;
  const ilegivel = estado.configIlegivel;
  container.appendChild(
    h(
      'div',
      { class: ilegivel ? 'caixa caixa-erro' : 'caixa caixa-aviso', 'data-anuncio': ilegivel ? 'erro' : 'aviso' },
      h('p', {}, estado.avisoConfig),
      ilegivel
        ? h(
            'button',
            {
              type: 'button',
              class: 'botao',
              onclick: () => substituirConfig(configuracaoPadrao()),
            },
            'Continuar com as configurações padrão',
          )
        : null,
    ),
  );
}

function iniciar(): void {
  const raiz = document.getElementById('app');
  if (!raiz) return;
  const casca = montarCasca(raiz);

  const desenhar = (): void => {
    const estado = obterEstado();
    desenharAbas(casca.abas);
    desenharAvisoConfig(casca.avisos);
    anunciarNovidades(casca.avisos);
    for (const aba of ABAS) {
      const painel = casca.painel(aba.id);
      const ativo = estado.aba === aba.id;
      painel.hidden = !ativo;
      if (!ativo) continue;
      renderizarPreservandoFoco(painel, () => {
        if (aba.id === 'gerar') renderizarGerar(painel);
        else if (aba.id === 'revisar') renderizarRevisar(painel);
        else renderizarConfiguracoes(painel);
      });
      anunciarNovidades(painel);
    }
  };

  assinar(desenhar);
  desenhar();
  void pedirArmazenamentoPersistente();
}

iniciar();
