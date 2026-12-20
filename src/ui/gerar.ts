// Seção "Gerar" (contracts/interface-usuario.md): relatórios, período das vendas, ajuste da semana e o botão "Gerar lista".

import { registrarCandidatosVistos } from '../config/armazenamento';
import { lerArquivoNavegador } from '../planilhas/ler';
import { categoriasDoEstoque, lerListaAnteriorEnviada, resumirArquivo, validarEntrada } from '../planilhas/validar';
import { chaveDoPar } from '../regras/grupos';
import { gerarListaLembrada } from '../regras/lista';
import { formatarData } from '../regras/texto';
import type { EntradaCalculo, UltimaLista } from '../regras/tipos';
import { esquecerAnuncios } from './anuncios';
import { h } from './dom';
import { atualizarConfig, atualizarEstado, guardarSemRedesenhar, obterEstado } from './estado';
import type { LinhaAjuste } from './estado';
import { dataDeHoje } from './hoje';

// ---------- Estado só desta tela ----------

/** Por que o arquivo escolhido em "Lista da semana anterior" não serviu. */
let erroListaAnterior: string | undefined;

// ---------- Ações ----------

/** Lê os arquivos escolhidos e junta aos que já estavam na tela. Um arquivo com o mesmo nome substitui o antigo. */
async function aoEscolherArquivos(campo: HTMLInputElement): Promise<void> {
  const escolhidos = Array.from(campo.files ?? []);
  if (escolhidos.length === 0) return;
  const lidos = await Promise.all(escolhidos.map((arquivo) => lerArquivoNavegador(arquivo)));
  const mantidos = obterEstado().arquivos.filter((antigo) => !lidos.some((novo) => novo.nomeArquivo === antigo.nomeArquivo));
  atualizarEstado({ arquivos: [...mantidos, ...lidos], erros: [], avisos: [] });
}

/** FR-023: o arquivo `lista-compras-*.xlsx` escolhido vale no lugar da lista que o app lembra. */
async function aoEscolherListaAnterior(campo: HTMLInputElement): Promise<void> {
  const escolhido = campo.files?.[0];
  if (!escolhido) return;
  const resultado = lerListaAnteriorEnviada(await lerArquivoNavegador(escolhido));
  if ('erro' in resultado) {
    erroListaAnterior = resultado.erro;
    atualizarEstado({});
    return;
  }
  erroListaAnterior = undefined;
  atualizarEstado({ listaAnteriorEnviada: resultado.ultimaLista });
}

function removerListaAnterior(): void {
  erroListaAnterior = undefined;
  atualizarEstado({ listaAnteriorEnviada: undefined });
}

function removerArquivo(nomeArquivo: string): void {
  atualizarEstado({
    arquivos: obterEstado().arquivos.filter((arquivo) => arquivo.nomeArquivo !== nomeArquivo),
    erros: [],
    avisos: [],
  });
}

function mudarAjuste(mudar: (linhas: LinhaAjuste[]) => LinhaAjuste[]): void {
  atualizarEstado({ ajuste: mudar(obterEstado().ajuste.map((linha) => ({ ...linha }))) });
}

function gerar(): void {
  const estado = obterEstado();
  const resultado = validarEntrada({
    arquivos: estado.arquivos,
    inicio: estado.inicio,
    fim: estado.fim,
    ajuste: estado.ajuste,
  });
  if (!resultado.dados) {
    atualizarEstado({ erros: resultado.erros, avisos: resultado.avisos });
    return;
  }

  const { dados } = resultado;
  const { config } = estado;
  const anterior = estado.listaAnteriorEnviada ?? config.ultimaLista;
  const entrada: EntradaCalculo = {
    produtos: dados.produtos,
    vendas: dados.vendas,
    periodo: dados.periodo,
    parametros: config.parametros,
    registros: config.registros,
    grupos: config.grupos,
    inativos: config.inativos,
    candidatosVistos: config.candidatosVistos,
    ...(anterior ? { ultimaLista: anterior } : {}),
    ...(dados.ajusteSemana ? { ajusteSemana: dados.ajusteSemana } : {}),
    data: dataDeHoje(),
  };
  // Lembrada por entrada: as próximas edições de quantidade só refazem as revisões, sem recalcular a semana (SC-010).
  const lista = gerarListaLembrada(entrada);
  // FR-022: os pares desta lista passam a ser "já vistos", e na próxima só os novos aparecem destacados.
  atualizarConfig((atual) =>
    registrarCandidatosVistos(
      atual,
      lista.candidatos.map((candidato) => chaveDoPar(candidato.a, candidato.b)),
    ),
  );
  // Uma lista nova começa do zero para o leitor de tela: o total é lido mesmo que seja igual ao da lista anterior.
  esquecerAnuncios('painel-revisar');
  atualizarEstado({
    entrada,
    lista,
    erros: [],
    avisos: resultado.avisos,
    revisoes: {},
    incluidos: {},
    confirmacoes: {},
    mensagem: undefined,
    mensagemErro: undefined,
    aba: 'revisar',
  });
}

// ---------- Desenho ----------

function desenharArquivos(): HTMLElement {
  const estado = obterEstado();
  const itens = estado.arquivos.map((arquivo) => {
    const resumo = resumirArquivo(arquivo);
    return h(
      'li',
      {},
      h('span', { class: resumo.reconhecido ? 'arquivo-reconhecido' : 'arquivo-problema' }, resumo.texto),
      h(
        'button',
        {
          type: 'button',
          class: 'botao botao-texto',
          'aria-label': `Remover o arquivo ${arquivo.nomeArquivo}`,
          onclick: () => removerArquivo(arquivo.nomeArquivo),
        },
        'Remover',
      ),
    );
  });

  return h(
    'div',
    { class: 'cartao' },
    h('h3', {}, 'Relatórios'),
    h(
      'p',
      { class: 'ajuda' },
      'Envie o relatório de estoque e o de vendas, juntos ou um de cada vez, em qualquer ordem. Os arquivos são lidos neste aparelho e não saem dele.',
    ),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'campo-arquivos' }, 'Planilhas do Excel (.xlsx)'),
      h('input', {
        id: 'campo-arquivos',
        type: 'file',
        accept: '.xlsx',
        multiple: true,
        onchange: (evento: Event) => {
          void aoEscolherArquivos(evento.target as HTMLInputElement);
        },
      }),
    ),
    itens.length > 0 ? h('ul', { class: 'lista-simples lista-arquivos' }, itens) : null,
  );
}

function campoData(id: string, rotulo: string, valor: string, aoMudar: (novo: string) => void): HTMLElement {
  return h(
    'div',
    { class: 'campo' },
    h('label', { for: id }, rotulo),
    h('input', {
      id,
      type: 'date',
      value: valor,
      'data-foco': id,
      onchange: (evento: Event) => aoMudar((evento.target as HTMLInputElement).value),
    }),
  );
}

function desenharPeriodo(): HTMLElement {
  const estado = obterEstado();
  return h(
    'div',
    { class: 'cartao' },
    h('h3', {}, 'Período das vendas'),
    h('p', { class: 'ajuda' }, 'As datas de início e de fim do relatório de vendas, as duas contam.'),
    h(
      'div',
      { class: 'campo-linha' },
      campoData('campo-inicio', 'Início das vendas', estado.inicio, (inicio) => guardarSemRedesenhar({ inicio })),
      campoData('campo-fim', 'Fim das vendas', estado.fim, (fim) => guardarSemRedesenhar({ fim })),
    ),
  );
}

/** "Lista anterior: 13/12/2026 · 12 itens" */
function resumoDaListaAnterior(lista: UltimaLista): string {
  const quantos = lista.itens.length;
  return `Lista anterior: ${formatarData(lista.geradaEm)} · ${quantos} ${quantos === 1 ? 'item' : 'itens'}`;
}

function desenharListaAnterior(): HTMLElement {
  const estado = obterEstado();
  const enviada = estado.listaAnteriorEnviada;
  const lembrada = estado.config.ultimaLista;
  return h(
    'div',
    { class: 'cartao' },
    h('h3', {}, 'Lista da semana anterior (opcional)'),
    h(
      'p',
      { class: 'ajuda' },
      'Serve para avisar dos itens que você pediu e continuam zerados, porque a compra pode não ter sido lançada no sistema. O app lembra a última lista que você baixou neste aparelho. Se baixou em outro aparelho, envie o arquivo aqui.',
    ),
    enviada
      ? h(
          'ul',
          { class: 'lista-simples' },
          h(
            'li',
            {},
            h('span', { class: 'arquivo-reconhecido' }, resumoDaListaAnterior(enviada)),
            h(
              'button',
              {
                type: 'button',
                class: 'botao botao-texto',
                'aria-label': 'Remover a lista anterior enviada',
                onclick: removerListaAnterior,
              },
              'Remover',
            ),
          ),
        )
      : lembrada
        ? h('p', { class: 'ajuda' }, `${resumoDaListaAnterior(lembrada)} (lembrada neste aparelho)`)
        : h('p', { class: 'ajuda' }, 'Nenhuma lista anterior por enquanto.'),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'campo-lista-anterior' }, 'Arquivo da lista anterior (.xlsx)'),
      h('input', {
        id: 'campo-lista-anterior',
        type: 'file',
        accept: '.xlsx',
        onchange: (evento: Event) => {
          void aoEscolherListaAnterior(evento.target as HTMLInputElement);
        },
      }),
    ),
    erroListaAnterior ? h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, erroListaAnterior) : null,
  );
}

function desenharLinhaDeAjuste(linha: LinhaAjuste, indice: number, categorias: readonly string[]): HTMLElement {
  const opcoes = categorias.includes(linha.categoria) || linha.categoria === '' ? categorias : [...categorias, linha.categoria];
  return h(
    'div',
    { class: 'campo-linha' },
    h(
      'div',
      { class: 'campo' },
      h('label', { for: `ajuste-categoria-${indice}` }, 'Categoria'),
      h(
        'select',
        {
          id: `ajuste-categoria-${indice}`,
          onchange: (evento: Event) => {
            const categoria = (evento.target as HTMLSelectElement).value;
            guardarSemRedesenhar({
              ajuste: obterEstado().ajuste.map((atual, posicao) => (posicao === indice ? { ...atual, categoria } : atual)),
            });
          },
        },
        h('option', { value: '', selected: linha.categoria === '' }, 'Escolha…'),
        opcoes.map((categoria) => h('option', { value: categoria, selected: categoria === linha.categoria }, categoria)),
      ),
    ),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: `ajuste-percentual-${indice}` }, 'Aumento da venda (%)'),
      h('input', {
        id: `ajuste-percentual-${indice}`,
        type: 'text',
        inputmode: 'decimal',
        placeholder: 'Ex.: 30',
        value: linha.percentual,
        'data-foco': `ajuste-percentual-${indice}`,
        oninput: (evento: Event) => {
          const percentual = (evento.target as HTMLInputElement).value;
          guardarSemRedesenhar({
            ajuste: obterEstado().ajuste.map((atual, posicao) => (posicao === indice ? { ...atual, percentual } : atual)),
          });
        },
      }),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'botao botao-texto',
        'aria-label': `Remover o ajuste da linha ${indice + 1}`,
        onclick: () => mudarAjuste((linhas) => linhas.filter((_, posicao) => posicao !== indice)),
      },
      'Remover',
    ),
  );
}

function desenharAjuste(): HTMLElement {
  const estado = obterEstado();
  const categorias = categoriasDoEstoque(estado.arquivos);
  return h(
    'details',
    { class: 'cartao opcional', open: estado.ajuste.length > 0 },
    h('summary', {}, 'Ajuste da semana (opcional)'),
    h(
      'p',
      { class: 'ajuda' },
      'Aumenta a venda semanal de uma categoria só nesta lista, por exemplo +30% em Bebidas numa semana de calor. Não fica salvo para as próximas listas.',
    ),
    categorias.length === 0 ? h('p', { class: 'ajuda' }, 'Envie o relatório de estoque para escolher a categoria.') : null,
    estado.ajuste.map((linha, indice) => desenharLinhaDeAjuste(linha, indice, categorias)),
    h(
      'button',
      {
        type: 'button',
        class: 'botao',
        disabled: categorias.length === 0,
        onclick: () => mudarAjuste((linhas) => [...linhas, { categoria: '', percentual: '' }]),
      },
      estado.ajuste.length === 0 ? 'Acrescentar categoria' : 'Acrescentar outra categoria',
    ),
  );
}

function desenharMensagens(): (HTMLElement | null)[] {
  const { erros, avisos } = obterEstado();
  return [
    erros.length > 0
      ? h(
          'div',
          { class: 'caixa caixa-erro', 'data-anuncio': 'erro', 'data-anuncio-texto': ['Não consegui gerar a lista:', ...erros].join(' ') },
          h('strong', {}, 'Não consegui gerar a lista:'),
          h('ul', {}, erros.map((erro) => h('li', {}, erro))),
        )
      : null,
    avisos.length > 0
      ? h(
          'div',
          { class: 'caixa caixa-aviso', 'data-anuncio': 'aviso', 'data-anuncio-texto': avisos.join(' ') },
          h('ul', {}, avisos.map((aviso) => h('li', {}, aviso))),
        )
      : null,
  ];
}

export function renderizarGerar(container: HTMLElement): void {
  container.appendChild(h('h2', {}, 'Gerar lista de compras'));
  container.appendChild(desenharArquivos());
  container.appendChild(desenharPeriodo());
  container.appendChild(desenharListaAnterior());
  container.appendChild(desenharAjuste());
  for (const caixa of desenharMensagens()) if (caixa) container.appendChild(caixa);
  container.appendChild(
    h('button', { type: 'button', class: 'botao botao-primario botao-largo', onclick: gerar }, 'Gerar lista'),
  );
}
