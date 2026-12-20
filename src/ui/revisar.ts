// Seção "Revisar" (contracts/interface-usuario.md): as decisões pendentes, a lista por categoria (ou, com canais
// registrados, por canal e categoria, US6) com quantidades editáveis, a inclusão de produtos, os itens "Para revisar"
// e o rodapé fixo com o TOTAL PREVISTO e o botão "Baixar Excel".

import { decidirGrupo, guardarUltimaLista, marcarInativo } from '../config/armazenamento';
import type { ResultadoOperacao } from '../config/armazenamento';
import { TEXTO_ALERTA } from '../regras/alertas';
import type { DetalheDoCandidato } from '../regras/alertas';
import { embalagemDoProduto } from '../regras/embalagem';
import { chaveDoPar, detalharProdutos } from '../regras/grupos';
import { ajustarQuantidade, buscarProdutos, canalDoItem, itensDoCanalNaCategoria, ultimaListaDe } from '../regras/lista';
import { formatarReais } from '../regras/precos';
import {
  ORDEM_DOS_CANAIS,
  TITULO_DO_CANAL,
  descreverAjuste,
  formatarData,
  formatarNumero,
  marcadorCobertura,
  marcadorSimilar,
  primeiraMaiuscula,
  textoQuantidade,
} from '../regras/texto';
import type {
  CandidatoGrupo,
  ConfiguracaoComprador,
  EntradaCalculo,
  ItemLista,
  ItemRevisar,
  ListaCompras,
  ProdutoPlanograma,
} from '../regras/tipos';
import { anunciarNovidadesDe } from './anuncios';
import { h } from './dom';
import { baixarLista } from './download';
import {
  atualizarConfig,
  atualizarEstado,
  confirmarItem,
  decidirNaConfig,
  definirQuantidade,
  incluirProdutoNaLista,
  obterEstado,
} from './estado';
import { dataDeHoje } from './hoje';

// ---------- Estado só desta tela (não vai para o estado do app) ----------

/** Quantos candidatos a grupo aparecem de cada vez: a primeira geração com um relatório real traz dezenas. */
const LOTE_DE_CANDIDATOS = 10;

let produtosDaTela: readonly ProdutoPlanograma[] | undefined;
let textoDaBusca = '';
let produtoEscolhido: ProdutoPlanograma | undefined;
let quantidadeDaInclusao = '';
let erroDaInclusao: string | undefined;
/** A chave "a|b" do par que está escolhendo o principal depois de "Mesmo produto". */
let parEscolhendoPrincipal: string | undefined;
/** A recusa de uma decisão, mostrada no cartão do par (chave "a|b") ou do produto (ID). */
let erroDaDecisao: { chave: string; texto: string } | undefined;
let candidatosVisiveis = LOTE_DE_CANDIDATOS;

function limparBusca(): void {
  textoDaBusca = '';
  produtoEscolhido = undefined;
  quantidadeDaInclusao = '';
  erroDaInclusao = undefined;
}

/** O que vale para uma lista só (a busca e as dúvidas em andamento) recomeça quando sai uma lista nova. */
function sincronizarTela(entrada: EntradaCalculo | undefined): void {
  if (entrada?.produtos === produtosDaTela) return;
  produtosDaTela = entrada?.produtos;
  limparBusca();
  parEscolhendoPrincipal = undefined;
  erroDaDecisao = undefined;
  candidatosVisiveis = LOTE_DE_CANDIDATOS;
}

// ---------- Ações ----------

async function baixar(): Promise<void> {
  const { lista } = obterEstado();
  if (!lista) return;
  try {
    const nomeArquivo = await baixarLista(lista);
    // RC-11: a lista baixada é a "lista da semana anterior" da próxima geração. Ela vale no lugar de uma enviada à mão.
    atualizarConfig((config) => guardarUltimaLista(config, ultimaListaDe(lista)));
    // FR-030: o ajuste da semana vale para uma lista só, então volta vazio depois do download.
    atualizarEstado({
      ajuste: [],
      listaAnteriorEnviada: undefined,
      mensagem: `Arquivo ${nomeArquivo} baixado.`,
      mensagemErro: undefined,
    });
  } catch {
    atualizarEstado({ mensagem: undefined, mensagemErro: 'Não consegui gerar o arquivo Excel. Tente de novo.' });
  }
}

function escolherProduto(produto: ProdutoPlanograma, entrada: EntradaCalculo): void {
  const registro = entrada.registros.find((candidato) => candidato.produtoId === produto.id);
  produtoEscolhido = produto;
  quantidadeDaInclusao = String(Math.max(embalagemDoProduto(produto.descricao, produto.categoria, registro), 1));
  erroDaInclusao = undefined;
  atualizarEstado({});
}

function incluirEscolhido(): void {
  const produto = produtoEscolhido;
  if (!produto) return;
  const erro = incluirProdutoNaLista(produto.id, Number(quantidadeDaInclusao));
  if (erro) {
    erroDaInclusao = erro;
    atualizarEstado({});
    return;
  }
  const descricao = produto.descricao;
  limparBusca();
  atualizarEstado({ mensagem: `${descricao} incluído na lista.`, mensagemErro: undefined });
}

/** Depois de uma decisão o botão apertado some da tela: o foco vai para o título das decisões, para não se perder. */
function focarDecisoes(): void {
  const alvo = document.getElementById('titulo-decisoes') ?? document.getElementById('painel-revisar');
  alvo?.focus();
}

/**
 * Salva a decisão do comprador sobre grupos ou inativos e refaz a lista. Se a decisão for recusada
 * (por exemplo, o produto já está num grupo de outro tipo), a mensagem aparece no cartão de `chave`.
 */
function decidir(chave: string, operacao: (config: ConfiguracaoComprador) => ResultadoOperacao, mensagemOk: string): void {
  parEscolhendoPrincipal = undefined;
  erroDaDecisao = undefined;
  const erro = decidirNaConfig(operacao, mensagemOk);
  if (erro) {
    erroDaDecisao = { chave, texto: erro };
    atualizarEstado({});
    return;
  }
  focarDecisoes();
}

function decidirNaoLancado(item: ItemLista, incluir: boolean): void {
  confirmarItem(
    item.produtoId,
    incluir,
    incluir ? `${item.descricao} incluído na lista.` : `${item.descricao} ficou fora da lista.`,
  );
  focarDecisoes();
}

// ---------- Desenho da lista ----------

function marcasDoItem(item: ItemLista, semanasN: number): HTMLElement[] {
  const marcas: HTMLElement[] = [];
  if (item.prioridade) marcas.push(h('span', { class: 'marca marca-zerado' }, 'ZERADO'));
  const similar = marcadorSimilar(item.similares);
  if (similar !== '') marcas.push(h('span', { class: 'marca marca-similar' }, similar));
  if (item.coberturaAcimaDeN) {
    marcas.push(h('span', { class: 'marca marca-cobertura' }, marcadorCobertura(item.causaCobertura, semanasN)));
  }
  return marcas;
}

function desenharQuantidade(item: ItemLista): HTMLElement {
  const id = `quantidade-${item.produtoId}`;
  const mudar = (nova: number): void => definirQuantidade(item.produtoId, nova);
  return h(
    'div',
    { class: 'quantidade' },
    h('label', { class: 'invisivel', for: id }, `Quantidade de ${item.descricao}`),
    h(
      'button',
      {
        type: 'button',
        class: 'botao',
        'aria-label': `Diminuir a quantidade de ${item.descricao}`,
        'data-foco': `menos-${item.produtoId}`,
        onclick: () => mudar(ajustarQuantidade(item.quantidadeRevisada, item.embalagem, -1)),
      },
      '−',
    ),
    h('input', {
      id,
      type: 'number',
      inputmode: 'numeric',
      min: '0',
      step: '1',
      value: String(item.quantidadeRevisada),
      'data-foco': id,
      onchange: (evento: Event) => mudar(Number((evento.target as HTMLInputElement).value)),
    }),
    h(
      'button',
      {
        type: 'button',
        class: 'botao',
        'aria-label': `Aumentar a quantidade de ${item.descricao}`,
        'data-foco': `mais-${item.produtoId}`,
        onclick: () => mudar(ajustarQuantidade(item.quantidadeRevisada, item.embalagem, 1)),
      },
      '+',
    ),
  );
}

function desenharItem(item: ItemLista, semanasN: number): HTMLElement {
  const fora = item.quantidadeRevisada === 0;
  const mudou = item.origem === 'sugerido' && item.quantidadeRevisada !== item.quantidadeSugerida;
  return h(
    'div',
    { class: fora ? 'item item-zerado' : 'item' },
    h('div', { class: 'item-topo' }, item.descricao, ' ', marcasDoItem(item, semanasN)),
    h('p', { class: 'item-motivo' }, item.motivo),
    h(
      'div',
      { class: 'item-base' },
      h(
        'div',
        {},
        desenharQuantidade(item),
        item.embalagem > 1 && !fora
          ? h('small', { class: 'item-motivo' }, textoQuantidade(item.quantidadeRevisada, item.embalagem))
          : null,
        mudou ? h('small', { class: 'item-motivo' }, `sugerido: ${formatarNumero(item.quantidadeSugerida)}`) : null,
        fora ? h('small', { class: 'item-motivo' }, 'fora da compra') : null,
      ),
      h('div', { class: 'valores' }, formatarReais(item.total), h('small', {}, `${formatarReais(item.precoCompra)} cada`)),
    ),
  );
}

/** O título de uma categoria, os itens dela e o subtotal. O título é h3 na lista única e h4 dentro de um canal. */
function desenharCategoria(
  titulo: 'h3' | 'h4',
  categoria: string,
  itens: readonly ItemLista[],
  total: number,
  semanasN: number,
): HTMLElement[] {
  return [
    h(titulo, { class: 'categoria' }, categoria),
    ...itens.map((item) => desenharItem(item, semanasN)),
    h('div', { class: 'subtotal' }, h('span', {}, `Subtotal ${categoria}`), h('span', {}, formatarReais(total))),
  ];
}

/**
 * US6 (FR-029): um bloco por canal, na ordem do contrato, com as categorias dentro e o subtotal do canal no fim.
 * O item que o comprador zerou continua no canal e na categoria dele, para poder voltar à compra; o subtotal só soma
 * o que conta.
 */
function desenharCanais(lista: ListaCompras, itens: readonly ItemLista[], semanasN: number): HTMLElement[] {
  const blocos: HTMLElement[] = [];
  for (const canal of ORDEM_DOS_CANAIS) {
    const doCanal = itens.filter((item) => canalDoItem(item) === canal);
    if (doCanal.length === 0) continue;
    const somas = lista.blocosCanal?.find((bloco) => bloco.canal === canal);
    const titulo = TITULO_DO_CANAL[canal];
    blocos.push(h('h3', { class: 'titulo-canal' }, titulo));
    for (const categoria of new Set(doCanal.map((item) => item.categoria))) {
      const total = somas?.categorias.find((subtotal) => subtotal.categoria === categoria)?.total ?? 0;
      blocos.push(...desenharCategoria('h4', categoria, itensDoCanalNaCategoria(itens, canal, categoria), total, semanasN));
    }
    blocos.push(
      h('div', { class: 'subtotal subtotal-canal' }, h('span', {}, `Subtotal ${titulo}`), h('span', {}, formatarReais(somas?.subtotal ?? 0))),
    );
  }
  return blocos;
}

function desenharCategorias(lista: ListaCompras): HTMLElement[] {
  const itens = lista.itens.filter((item) => !item.aguardandoConfirmacao);
  const semanasN = lista.parametros.estoqueAltoSemanas;
  if (lista.blocosCanal) return desenharCanais(lista, itens, semanasN);
  const blocos: HTMLElement[] = [];
  for (const categoria of new Set(itens.map((item) => item.categoria))) {
    const total = lista.subtotais.find((subtotal) => subtotal.categoria === categoria)?.total ?? 0;
    blocos.push(...desenharCategoria('h3', categoria, itens.filter((item) => item.categoria === categoria), total, semanasN));
  }
  return blocos;
}

// ---------- Decisões pendentes (FR-019, FR-020, FR-022, RC-11) ----------

function caixaDeErro(texto: string): HTMLElement {
  return h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, texto);
}

function desenharProdutoDoPar(produto: DetalheDoCandidato, chave: string): HTMLElement {
  return h(
    'div',
    { class: 'produto-do-par' },
    h('strong', {}, produto.descricao),
    h(
      'small',
      {},
      `ID ${produto.id} · vendeu ${formatarNumero(produto.vendido)} · tem ${formatarNumero(Math.max(produto.atual, 0))}`,
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'botao botao-texto',
        'aria-label': `Marcar como inativo: ${produto.descricao}`,
        onclick: () =>
          decidir(
            chave,
            (config) => marcarInativo(config, produto.id, dataDeHoje()),
            `${produto.descricao} marcado como inativo. Ele não recebe mais sugestões.`,
          ),
      },
      'Marcar como inativo',
    ),
  );
}

function desenharEscolhaDoPrincipal(a: DetalheDoCandidato, b: DetalheDoCandidato, chave: string): HTMLElement {
  const botaoPrincipal = (produto: DetalheDoCandidato): HTMLElement =>
    h(
      'button',
      {
        type: 'button',
        class: 'botao botao-primario',
        'aria-label': `Principal: ${produto.descricao}, ID ${produto.id}`,
        'data-foco': `par-${chave}`,
        onclick: () =>
          decidir(
            chave,
            (config) => decidirGrupo(config, { tipo: 'mesmo_produto', membros: [a.id, b.id], principal: produto.id }, dataDeHoje()),
            `${a.descricao} e ${b.descricao} agora são o mesmo produto. A compra sai em ${produto.descricao}.`,
          ),
      },
      `${produto.descricao} (ID ${produto.id})`,
    );
  return h(
    'div',
    {},
    h(
      'p',
      { class: 'ajuda' },
      'Qual é o código principal? A sugestão de compra sai nele, com o par, o preço e a embalagem dele. O outro código só soma o estoque e as vendas.',
    ),
    h(
      'div',
      { class: 'linha-botoes' },
      botaoPrincipal(a),
      botaoPrincipal(b),
      h(
        'button',
        {
          type: 'button',
          class: 'botao botao-texto',
          'data-foco': `par-${chave}`,
          onclick: () => {
            parEscolhendoPrincipal = undefined;
            atualizarEstado({});
          },
        },
        'Voltar',
      ),
    ),
  );
}

function desenharAcoesDoPar(a: DetalheDoCandidato, b: DetalheDoCandidato, chave: string): HTMLElement {
  const nomes = `${a.descricao} e ${b.descricao}`;
  return h(
    'div',
    { class: 'linha-botoes' },
    h(
      'button',
      {
        type: 'button',
        class: 'botao botao-primario',
        'aria-label': `Mesmo produto: ${nomes}`,
        'data-foco': `par-${chave}`,
        onclick: () => {
          parEscolhendoPrincipal = chave;
          erroDaDecisao = undefined;
          atualizarEstado({});
        },
      },
      'Mesmo produto',
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'botao',
        'aria-label': `Similares: ${nomes}`,
        onclick: () =>
          decidir(
            chave,
            (config) => decidirGrupo(config, { tipo: 'similar', membros: [a.id, b.id] }, dataDeHoje()),
            `${nomes} ficam como similares, lado a lado na lista.`,
          ),
      },
      'Similares',
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'botao',
        'aria-label': `Não são relacionados: ${nomes}`,
        onclick: () =>
          decidir(
            chave,
            (config) => decidirGrupo(config, { tipo: 'nao_relacionado', membros: [a.id, b.id] }, dataDeHoje()),
            `${nomes} não são relacionados. Essa dúvida não volta.`,
          ),
      },
      'Não são relacionados',
    ),
  );
}

function desenharCandidato(candidato: CandidatoGrupo, detalhes: ReadonlyMap<string, DetalheDoCandidato>): HTMLElement | null {
  const a = detalhes.get(candidato.a);
  const b = detalhes.get(candidato.b);
  if (!a || !b) return null;
  const chave = chaveDoPar(candidato.a, candidato.b);
  const erro = erroDaDecisao?.chave === chave ? erroDaDecisao.texto : undefined;
  return h(
    'div',
    { class: candidato.novo ? 'cartao decisao decisao-nova' : 'cartao decisao', 'data-par': chave },
    h(
      'div',
      { class: 'item-topo' },
      'Possível mesmo produto ',
      candidato.novo ? h('span', { class: 'marca marca-novo' }, 'NOVO') : null,
      h('span', { class: 'marca marca-alerta' }, primeiraMaiuscula(candidato.texto)),
    ),
    h('div', { class: 'par-produtos' }, desenharProdutoDoPar(a, chave), desenharProdutoDoPar(b, chave)),
    erro ? caixaDeErro(erro) : null,
    parEscolhendoPrincipal === chave ? desenharEscolhaDoPrincipal(a, b, chave) : desenharAcoesDoPar(a, b, chave),
  );
}

function desenharNaoLancado(item: ItemLista, lista: ListaCompras): HTMLElement {
  const alerta = lista.revisar.find((candidato) => candidato.alerta === 'possivel_nao_lancado' && candidato.produtoId === item.produtoId);
  return h(
    'div',
    { class: 'cartao decisao', 'data-item': item.produtoId },
    h('div', { class: 'item-topo' }, item.descricao, ' ', h('span', { class: 'marca marca-alerta' }, TEXTO_ALERTA.possivel_nao_lancado)),
    alerta ? h('p', { class: 'item-motivo' }, alerta.motivo) : null,
    h(
      'p',
      { class: 'item-motivo' },
      `Sugestão: ${textoQuantidade(item.quantidadeSugerida, item.embalagem)} · ${formatarReais(item.total)}`,
    ),
    h(
      'div',
      { class: 'linha-botoes' },
      h(
        'button',
        {
          type: 'button',
          class: 'botao botao-primario',
          'aria-label': `Incluir mesmo assim: ${item.descricao}`,
          onclick: () => decidirNaoLancado(item, true),
        },
        'Incluir mesmo assim',
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'botao',
          'aria-label': `Não incluir: ${item.descricao}`,
          onclick: () => decidirNaoLancado(item, false),
        },
        'Não incluir',
      ),
    ),
  );
}

function desenharDecisoes(lista: ListaCompras, entrada: EntradaCalculo): HTMLElement[] {
  const pendentes = lista.itens.filter((item) => item.aguardandoConfirmacao);
  const candidatos = lista.candidatos;
  const total = pendentes.length + candidatos.length;
  if (total === 0) return [];

  const detalhes = detalharProdutos(entrada);
  const visiveis = candidatos.slice(0, candidatosVisiveis);
  const restantes = candidatos.length - visiveis.length;
  return [
    h('h3', { class: 'categoria', id: 'titulo-decisoes', tabindex: '-1' }, `Decisões pendentes (${total})`),
    h(
      'p',
      { class: 'ajuda' },
      'Estas dúvidas não bloqueiam a lista: você pode revisar e baixar sem decidir. Um par sem decisão volta na próxima semana, e um item que pode não ter sido lançado fica fora da lista até você confirmar. As decisões ficam salvas neste aparelho.',
    ),
    candidatos.length > 0
      ? h(
          'details',
          { class: 'opcional' },
          h('summary', {}, 'O que cada opção faz'),
          h(
            'ul',
            { class: 'ajuda' },
            h('li', {}, 'Mesmo produto: os dois códigos são o mesmo item. O estoque e as vendas somam, e a compra sai só no código principal.'),
            h('li', {}, 'Similares: itens parecidos que se substituem, como duas marcas de pão de forma. Continuam separados, lado a lado na lista.'),
            h('li', {}, 'Não são relacionados: os dois são produtos diferentes, e a dúvida não volta.'),
            h('li', {}, 'Marcar como inativo: o produto não recebe mais sugestões nem alertas. Dá para desfazer em Configurações.'),
          ),
        )
      : null,
    ...pendentes.map((item) => desenharNaoLancado(item, lista)),
    ...visiveis.map((candidato) => desenharCandidato(candidato, detalhes)),
    restantes > 0
      ? h(
          'button',
          {
            type: 'button',
            class: 'botao botao-largo',
            'data-foco': 'mais-candidatos',
            onclick: () => {
              candidatosVisiveis += LOTE_DE_CANDIDATOS;
              atualizarEstado({});
            },
          },
          `Mostrar mais ${Math.min(LOTE_DE_CANDIDATOS, restantes)} (restam ${restantes})`,
        )
      : null,
  ].filter((bloco): bloco is HTMLElement => bloco !== null);
}

// ---------- Incluir produto ----------

function desenharResultadosDaBusca(entrada: EntradaCalculo): HTMLElement {
  const achados = buscarProdutos(entrada.produtos, textoDaBusca);
  return h(
    'ul',
    {
      class: 'resultados-busca',
      hidden: achados.length === 0,
      'aria-label': 'Produtos encontrados',
      // O resultado da busca é uma mensagem de status (WCAG 4.1.3): o leitor de tela ouve quantos produtos apareceram.
      'data-anuncio': 'mensagem',
      'data-anuncio-texto': achados.length === 1 ? '1 produto encontrado' : `${achados.length} produtos encontrados`,
    },
    achados.map((produto) =>
      h(
        'li',
        {},
        h(
          'button',
          { type: 'button', onclick: () => escolherProduto(produto, entrada) },
          `${produto.descricao} · ${produto.categoria} · tem ${formatarNumero(Math.max(produto.atual, 0))}`,
        ),
      ),
    ),
  );
}

function desenharSemResultados(entrada: EntradaCalculo): HTMLElement {
  const semNada = textoDaBusca.trim() !== '' && buscarProdutos(entrada.produtos, textoDaBusca).length === 0;
  return h('p', { class: 'ajuda', hidden: !semNada, 'data-anuncio': 'mensagem' }, 'Nenhum produto encontrado com esse nome.');
}

function desenharInclusao(entrada: EntradaCalculo): HTMLElement {
  let resultados = desenharResultadosDaBusca(entrada);
  let semResultados = desenharSemResultados(entrada);
  return h(
    'details',
    { class: 'cartao opcional', open: textoDaBusca !== '' || produtoEscolhido !== undefined },
    h('summary', {}, 'Incluir produto'),
    h('p', { class: 'ajuda' }, 'Busque no relatório de estoque pelo nome ou pelo ID e informe a quantidade.'),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'busca-produto' }, 'Buscar produto'),
      h('input', {
        id: 'busca-produto',
        type: 'search',
        value: textoDaBusca,
        autocomplete: 'off',
        'data-foco': 'busca-produto',
        oninput: (evento: Event) => {
          textoDaBusca = (evento.target as HTMLInputElement).value;
          // Só os resultados são refeitos, para o campo de busca não perder o foco.
          const novosResultados = desenharResultadosDaBusca(entrada);
          resultados.replaceWith(novosResultados);
          resultados = novosResultados;
          const novoAviso = desenharSemResultados(entrada);
          semResultados.replaceWith(novoAviso);
          semResultados = novoAviso;
          anunciarNovidadesDe('painel-revisar');
        },
      }),
    ),
    resultados,
    semResultados,
    produtoEscolhido
      ? h(
          'div',
          { class: 'cartao' },
          h('p', {}, h('strong', {}, produtoEscolhido.descricao), ` · ${produtoEscolhido.categoria}`),
          h(
            'div',
            { class: 'campo' },
            h('label', { for: 'quantidade-inclusao' }, 'Quantidade'),
            h('input', {
              id: 'quantidade-inclusao',
              type: 'number',
              inputmode: 'numeric',
              min: '1',
              step: '1',
              value: quantidadeDaInclusao,
              'data-foco': 'quantidade-inclusao',
              oninput: (evento: Event) => {
                quantidadeDaInclusao = (evento.target as HTMLInputElement).value;
              },
            }),
          ),
          erroDaInclusao ? h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, erroDaInclusao) : null,
          h(
            'div',
            { class: 'linha-botoes' },
            h('button', { type: 'button', class: 'botao botao-primario', onclick: incluirEscolhido }, 'Incluir na lista'),
            h(
              'button',
              {
                type: 'button',
                class: 'botao',
                onclick: () => {
                  produtoEscolhido = undefined;
                  erroDaInclusao = undefined;
                  atualizarEstado({});
                },
              },
              'Cancelar',
            ),
          ),
        )
      : null,
  );
}

// ---------- Para revisar e rodapé ----------

/** As dúvidas que têm cartão próprio em "Decisões pendentes" não se repetem em "Para revisar". */
const ALERTAS_COM_DECISAO: ReadonlySet<ItemRevisar['alerta']> = new Set(['candidato_grupo', 'possivel_nao_lancado']);

/** O principal de um grupo de mesmo produto não pode ser inativo: o alerta dele é o do grupo todo. */
function ehPrincipalDeGrupo(config: ConfiguracaoComprador, produtoId: string): boolean {
  return config.grupos.some((grupo) => grupo.tipo === 'mesmo_produto' && grupo.principal === produtoId);
}

function desenharAlerta(alerta: ItemRevisar, config: ConfiguracaoComprador): HTMLElement {
  const produtoId = alerta.produtoId;
  const podeInativar = alerta.alerta === 'codigo_morto' && produtoId !== undefined && !ehPrincipalDeGrupo(config, produtoId);
  const erro = produtoId !== undefined && erroDaDecisao?.chave === produtoId ? erroDaDecisao.texto : undefined;
  return h(
    'div',
    { class: 'cartao' },
    h('div', { class: 'item-topo' }, alerta.descricao, ' ', h('span', { class: 'marca marca-alerta' }, TEXTO_ALERTA[alerta.alerta])),
    h('p', { class: 'item-motivo' }, alerta.motivo),
    erro ? caixaDeErro(erro) : null,
    podeInativar
      ? h(
          'div',
          { class: 'linha-botoes' },
          h(
            'button',
            {
              type: 'button',
              class: 'botao',
              'aria-label': `Marcar como inativo: ${alerta.descricao}`,
              onclick: () =>
                decidir(
                  produtoId,
                  (atual) => marcarInativo(atual, produtoId, dataDeHoje()),
                  `${alerta.descricao} marcado como inativo. Ele não recebe mais sugestões.`,
                ),
            },
            'Marcar como inativo',
          ),
        )
      : null,
  );
}

function desenharParaRevisar(lista: ListaCompras, config: ConfiguracaoComprador): HTMLElement[] {
  const alertas = lista.revisar.filter((alerta) => !ALERTAS_COM_DECISAO.has(alerta.alerta));
  if (alertas.length === 0) return [];
  return [
    h('h3', { class: 'categoria' }, `Para revisar (${alertas.length})`),
    h('p', { class: 'ajuda' }, 'Estes produtos ficaram fora da compra. O arquivo traz a mesma relação, e as decisões pendentes, na aba Revisar.'),
    ...alertas.map((alerta) => desenharAlerta(alerta, config)),
  ];
}

function desenharRodape(lista: ListaCompras): HTMLElement {
  return h(
    'div',
    { class: 'rodape-fixo' },
    h(
      'div',
      { class: 'rodape-conteudo' },
      h(
        'div',
        // O leitor de tela ouve o total novo pela região fixa do casco (anuncios.ts), não por este elemento, que é refeito a cada mudança.
        { class: 'total-previsto', 'data-anuncio': 'total', 'data-anuncio-texto': `TOTAL PREVISTO ${formatarReais(lista.totalPrevisto)}` },
        h('small', {}, 'TOTAL PREVISTO'),
        h('strong', {}, formatarReais(lista.totalPrevisto)),
      ),
      h('button', { type: 'button', class: 'botao botao-primario', onclick: () => void baixar() }, 'Baixar Excel'),
    ),
  );
}

export function renderizarRevisar(container: HTMLElement): void {
  const estado = obterEstado();
  const { lista, entrada } = estado;
  sincronizarTela(entrada);
  container.appendChild(h('h2', {}, 'Revisar a lista'));
  if (!lista || !entrada) {
    container.appendChild(h('p', { class: 'vazio' }, 'Gere uma lista na aba Gerar.'));
    return;
  }

  const { periodo, ajusteSemana } = lista;
  container.appendChild(
    h(
      'p',
      { class: 'ajuda' },
      `Vendas de ${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)} (${periodo.dias} dias)`,
      ajusteSemana ? ` · Ajuste da semana: ${descreverAjuste(ajusteSemana)}` : '',
    ),
  );
  if (estado.avisos.length > 0) {
    container.appendChild(
      h(
        'div',
        { class: 'caixa caixa-aviso', 'data-anuncio': 'aviso', 'data-anuncio-texto': estado.avisos.join(' ') },
        h('ul', {}, estado.avisos.map((aviso) => h('li', {}, aviso))),
      ),
    );
  }
  if (estado.mensagem) container.appendChild(h('div', { class: 'caixa caixa-ok', 'data-anuncio': 'mensagem' }, estado.mensagem));
  if (estado.mensagemErro) container.appendChild(h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, estado.mensagemErro));

  for (const bloco of desenharDecisoes(lista, entrada)) container.appendChild(bloco);

  const blocos = desenharCategorias(lista);
  if (blocos.length === 0) {
    container.appendChild(h('p', { class: 'vazio' }, 'Nenhum produto precisa de compra nesta semana.'));
  } else {
    for (const bloco of blocos) container.appendChild(bloco);
  }
  container.appendChild(desenharInclusao(entrada));
  for (const bloco of desenharParaRevisar(lista, estado.config)) container.appendChild(bloco);
  container.appendChild(desenharRodape(lista));
}
