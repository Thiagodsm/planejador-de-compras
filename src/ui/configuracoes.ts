// Seção "Configurações" (contracts/interface-usuario.md).
// Traz os parâmetros das regras e a restauração dos padrões (US5), os registros por produto (US4: embalagem e
// reposição; US6: canal de compra), as decisões do comprador sobre produtos iguais, similares e inativos (US3), cada
// uma com a opção de desfazer, e o backup das configurações em arquivo (US5).

import {
  atualizarParametros,
  desfazerGrupo,
  desfazerInativo,
  gravarRegistro,
  removerRegistro,
  restaurarParametrosPadrao,
} from '../config/armazenamento';
import type { ResultadoOperacao } from '../config/armazenamento';
import { dataDoArquivoDeBackup, exportarConfiguracao, importarConfiguracao, situacaoDoBackup } from '../config/backup';
import type { SituacaoDoBackup } from '../config/backup';
import { ROTULOS_PARAMETROS, validarParametros } from '../config/validacao';
import { lerNumero } from '../planilhas/celulas';
import { produtosDoEstoque } from '../planilhas/validar';
import { embalagemPadrao } from '../regras/embalagem';
import { buscarProdutos } from '../regras/lista';
import { formatarReais } from '../regras/precos';
import { NOME_DO_CANAL, ORDEM_DOS_CANAIS, formatarData, formatarNumero, primeiraMaiuscula } from '../regras/texto';
import { PARAMETROS_PADRAO } from '../regras/tipos';
import type {
  Canal,
  ConfiguracaoComprador,
  DecisaoGrupo,
  Parametros,
  ProdutoPlanograma,
  RegistroProduto,
  TipoGrupo,
} from '../regras/tipos';
import { anunciar, anunciarNovidadesDe } from './anuncios';
import { anexar, baixarBlob, h, limpar } from './dom';
import { atualizarConfig, atualizarEstado, decidirNaConfig, obterEstado, substituirConfig } from './estado';
import type { EstadoApp } from './estado';
import { dataDeHoje } from './hoje';

type Nomes = ReadonlyMap<string, string>;

// ---------- Estado só desta tela ----------

let mensagemGrupos: string | undefined;
let erroGrupos: string | undefined;

/** O produto que está no formulário de registro. Sem descrição quando o app não o conhece (saiu do planograma). */
interface ProdutoEmEdicao {
  id: string;
  descricao?: string;
  categoria?: string;
}

let buscaDoRegistro = '';
let emEdicao: ProdutoEmEdicao | undefined;
let campoEmbalagem = '';
let campoReposicao = '';
/** O canal escolhido no formulário; vazio é "sem canal". */
let campoCanal: Canal | '' = '';
let mensagemRegistro: string | undefined;
let erroRegistro: string | undefined;

// ---------- Nomes dos produtos ----------

/** O planograma que o app conhece agora: o relatório de estoque enviado na aba Gerar ou, sem ele, o da última lista. */
function planogramaAtual(estado: EstadoApp): readonly ProdutoPlanograma[] | undefined {
  const doRelatorio = produtosDoEstoque(estado.arquivos);
  if (doRelatorio.length > 0) return doRelatorio;
  return estado.entrada?.produtos;
}

/** Os nomes que o app conhece dos produtos: os da última lista baixada e os do planograma atual. */
function nomesConhecidos(estado: EstadoApp, planograma: readonly ProdutoPlanograma[] | undefined): Nomes {
  const nomes = new Map<string, string>();
  for (const item of estado.config.ultimaLista?.itens ?? []) if (item.descricao !== '') nomes.set(item.produtoId, item.descricao);
  for (const produto of planograma ?? []) nomes.set(produto.id, produto.descricao);
  return nomes;
}

function nomeDoProduto(produtoId: string, nomes: Nomes): string {
  const nome = nomes.get(produtoId);
  return nome ? `${nome} (ID ${produtoId})` : `ID ${produtoId}`;
}

function rotuloDoProduto(produto: ProdutoEmEdicao): string {
  return produto.descricao ? `${produto.descricao} (ID ${produto.id})` : `ID ${produto.id}`;
}

/** O nome do produto para a tela: o texto é o de `nomeDoProduto`, mas o "(ID 1010)" não quebra no meio da linha. */
function nomeParaTela(produtoId: string, descricao: string | undefined): (Node | string)[] {
  const id = h('span', { class: 'nao-quebra' }, descricao ? `(ID ${produtoId})` : `ID ${produtoId}`);
  return descricao ? [descricao, ' ', id] : [id];
}

// ---------- Ações dos grupos ----------

/** Desfaz uma decisão: salva na hora e, se houver uma lista aberta, refaz a lista sem ela. */
function desfazer(operacao: (config: ConfiguracaoComprador) => ResultadoOperacao, texto: string): void {
  mensagemGrupos = texto;
  erroGrupos = undefined;
  const erro = decidirNaConfig(operacao);
  if (erro) {
    mensagemGrupos = undefined;
    erroGrupos = erro;
    atualizarEstado({});
    return;
  }
  document.getElementById('titulo-grupos')?.focus();
}

// ---------- Ações dos registros ----------

/** Dentro do formulário do produto, a mensagem não precisa repetir "Registro do produto 1008:". */
function semPrefixoDoRegistro(erro: string): string {
  return primeiraMaiuscula(erro.replace(/^Registro do produto [^:]+: /, ''));
}

/** Vazio vale "sem registro neste campo". O que não é número vira NaN, e a validação recusa com a mensagem do campo. */
function lerCampoNumerico(texto: string): number | undefined {
  const numero = lerNumero(texto);
  return numero === null ? undefined : numero;
}

/** Salva ou remove um registro e refaz a lista aberta com ele. Em caso de recusa, o formulário continua como estava. */
function mudarRegistros(
  operacao: (config: ConfiguracaoComprador) => ResultadoOperacao,
  texto: string,
  fecharFormulario: boolean,
): void {
  const formularioAntes = emEdicao;
  mensagemRegistro = texto;
  erroRegistro = undefined;
  if (fecharFormulario) emEdicao = undefined;
  const erro = decidirNaConfig(operacao);
  if (erro) {
    emEdicao = formularioAntes;
    mensagemRegistro = undefined;
    erroRegistro = semPrefixoDoRegistro(erro);
    atualizarEstado({});
    return;
  }
  document.getElementById('titulo-registros')?.focus();
}

function abrirFormulario(produto: ProdutoEmEdicao): void {
  const registro = obterEstado().config.registros.find((candidato) => candidato.produtoId === produto.id);
  emEdicao = produto;
  campoEmbalagem = registro?.embalagem !== undefined ? String(registro.embalagem) : '';
  campoReposicao = registro?.reposicaoSemanas !== undefined ? formatarNumero(registro.reposicaoSemanas, 2) : '';
  campoCanal = registro?.canal ?? '';
  buscaDoRegistro = '';
  erroRegistro = undefined;
  mensagemRegistro = undefined;
  atualizarEstado({});
  document.getElementById('titulo-form-registro')?.focus();
}

function cancelarFormulario(): void {
  emEdicao = undefined;
  erroRegistro = undefined;
  atualizarEstado({});
  document.getElementById('titulo-registros')?.focus();
}

function salvarDoFormulario(): void {
  const produto = emEdicao;
  if (!produto) return;
  const existente = obterEstado().config.registros.find((candidato) => candidato.produtoId === produto.id);
  const embalagem = lerCampoNumerico(campoEmbalagem);
  const reposicao = lerCampoNumerico(campoReposicao);
  const canal = campoCanal === '' ? undefined : campoCanal;
  const registro: RegistroProduto = {
    produtoId: produto.id,
    ...(embalagem !== undefined ? { embalagem } : {}),
    ...(reposicao !== undefined ? { reposicaoSemanas: reposicao } : {}),
    ...(canal !== undefined ? { canal } : {}),
  };
  if (embalagem === undefined && reposicao === undefined && canal === undefined) {
    mensagemRegistro = undefined;
    erroRegistro = existente
      ? 'Preencha a embalagem, a reposição ou o canal. Para tirar o registro deste produto, use "Remover registro".'
      : 'Preencha a embalagem, a reposição ou o canal.';
    atualizarEstado({});
    return;
  }
  mudarRegistros((config) => gravarRegistro(config, registro), `Registro salvo: ${rotuloDoProduto(produto)}.`, true);
}

function removerDoProduto(produto: ProdutoEmEdicao): void {
  mudarRegistros(
    (config) => removerRegistro(config, produto.id),
    `Registro removido: ${rotuloDoProduto(produto)}. O produto volta à embalagem e à reposição padrão.`,
    emEdicao?.id === produto.id,
  );
}

// ---------- Desenho: registros por produto ----------

function descreverRegistro(registro: RegistroProduto): string {
  const partes: string[] = [];
  if (registro.embalagem !== undefined) partes.push(`embalagem de ${registro.embalagem}`);
  if (registro.reposicaoSemanas !== undefined) {
    partes.push(`reposição de ${formatarNumero(registro.reposicaoSemanas, 2)} ${registro.reposicaoSemanas === 1 ? 'semana' : 'semanas'}`);
  }
  if (registro.canal !== undefined) partes.push(`canal ${NOME_DO_CANAL[registro.canal].toLowerCase()}`);
  return primeiraMaiuscula(partes.join(' · '));
}

function desenharResultadosDoRegistro(planograma: readonly ProdutoPlanograma[], config: ConfiguracaoComprador): HTMLElement {
  const achados = buscarProdutos(planograma, buscaDoRegistro, 10);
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
    achados.map((produto) => {
      const jaTem = config.registros.some((registro) => registro.produtoId === produto.id);
      return h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            onclick: () => abrirFormulario({ id: produto.id, descricao: produto.descricao, categoria: produto.categoria }),
          },
          `${produto.descricao} (ID ${produto.id}) · ${produto.categoria}${jaTem ? ' · já tem registro' : ''}`,
        ),
      );
    }),
  );
}

function desenharSemResultadosDoRegistro(planograma: readonly ProdutoPlanograma[]): HTMLElement {
  const semNada = buscaDoRegistro.trim() !== '' && buscarProdutos(planograma, buscaDoRegistro, 1).length === 0;
  return h('p', { class: 'ajuda', hidden: !semNada, 'data-anuncio': 'mensagem' }, 'Nenhum produto encontrado com esse nome ou ID.');
}

function desenharBuscaDoRegistro(planograma: readonly ProdutoPlanograma[], config: ConfiguracaoComprador): HTMLElement {
  let resultados = desenharResultadosDoRegistro(planograma, config);
  let semResultados = desenharSemResultadosDoRegistro(planograma);
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'busca-registro' }, 'Buscar produto'),
      h('input', {
        id: 'busca-registro',
        type: 'search',
        value: buscaDoRegistro,
        autocomplete: 'off',
        placeholder: 'Nome ou ID do produto',
        'data-foco': 'busca-registro',
        oninput: (evento: Event) => {
          buscaDoRegistro = (evento.target as HTMLInputElement).value;
          // Só os resultados são refeitos, para o campo de busca não perder o foco.
          const novosResultados = desenharResultadosDoRegistro(planograma, config);
          resultados.replaceWith(novosResultados);
          resultados = novosResultados;
          const novoAviso = desenharSemResultadosDoRegistro(planograma);
          semResultados.replaceWith(novoAviso);
          semResultados = novoAviso;
          anunciarNovidadesDe('painel-configuracoes');
        },
      }),
    ),
    resultados,
    semResultados,
  );
}

function desenharFormularioDoRegistro(produto: ProdutoEmEdicao, config: ConfiguracaoComprador): HTMLElement {
  const existente = config.registros.some((registro) => registro.produtoId === produto.id);
  const padrao = produto.descricao !== undefined && produto.categoria !== undefined ? embalagemPadrao(produto.descricao, produto.categoria) : undefined;
  const textoDoPadrao = padrao === undefined ? undefined : padrao === 1 ? 'por unidade' : `${padrao} por embalagem`;
  return h(
    'form',
    {
      class: 'cartao',
      novalidate: true,
      'aria-labelledby': 'titulo-form-registro',
      onsubmit: (evento: Event) => {
        evento.preventDefault();
        salvarDoFormulario();
      },
    },
    h('h4', { id: 'titulo-form-registro', tabindex: '-1' }, nomeParaTela(produto.id, produto.descricao)),
    produto.categoria
      ? h('p', { class: 'ajuda' }, `${produto.categoria}${textoDoPadrao ? ` · embalagem padrão: ${textoDoPadrao}` : ''}`)
      : h('p', { class: 'ajuda' }, 'Este produto não está no planograma atual.'),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'embalagem-registro' }, 'Embalagem de compra'),
      h('input', {
        id: 'embalagem-registro',
        type: 'text',
        inputmode: 'numeric',
        autocomplete: 'off',
        value: campoEmbalagem,
        'aria-describedby': 'ajuda-embalagem-registro',
        'data-foco': 'embalagem-registro',
        oninput: (evento: Event) => {
          campoEmbalagem = (evento.target as HTMLInputElement).value;
        },
      }),
      h(
        'small',
        { class: 'ajuda', id: 'ajuda-embalagem-registro' },
        'Unidades por caixa ou fardo (número inteiro, de 1 em diante). A compra sai em múltiplos dela. Vazio usa a embalagem padrão.',
      ),
    ),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'reposicao-registro' }, 'Reposição (semanas de venda)'),
      h('input', {
        id: 'reposicao-registro',
        type: 'text',
        inputmode: 'decimal',
        autocomplete: 'off',
        value: campoReposicao,
        'aria-describedby': 'ajuda-reposicao-registro',
        'data-foco': 'reposicao-registro',
        oninput: (evento: Event) => {
          campoReposicao = (evento.target as HTMLInputElement).value;
        },
      }),
      h(
        'small',
        { class: 'ajuda', id: 'ajuda-reposicao-registro' },
        'Quantas semanas de venda repor de uma vez, maior que 0 (ex.: 1,5). Serve para itens de validade curta, como pão de forma. Vazio usa a reposição padrão.',
      ),
    ),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'canal-registro' }, 'Canal de compra'),
      h(
        'select',
        {
          id: 'canal-registro',
          'aria-describedby': 'ajuda-canal-registro',
          'data-foco': 'canal-registro',
          onchange: (evento: Event) => {
            campoCanal = (evento.target as HTMLSelectElement).value as Canal | '';
          },
        },
        h('option', { value: '', selected: campoCanal === '' }, 'Sem canal'),
        ORDEM_DOS_CANAIS.filter((canal): canal is Canal => canal !== 'a_definir').map((canal) =>
          h('option', { value: canal, selected: campoCanal === canal }, NOME_DO_CANAL[canal]),
        ),
      ),
      h(
        'small',
        { class: 'ajuda', id: 'ajuda-canal-registro' },
        'Onde este produto é comprado. Com canais registrados, a lista sai separada por canal, com o subtotal de cada um, e os produtos sem canal ficam em "Canal a definir".',
      ),
    ),
    erroRegistro ? h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, erroRegistro) : null,
    h(
      'div',
      { class: 'linha-botoes' },
      h('button', { type: 'submit', class: 'botao botao-primario', 'data-foco': 'salvar-registro' }, 'Salvar registro'),
      h('button', { type: 'button', class: 'botao', onclick: cancelarFormulario }, 'Cancelar'),
      existente ? h('button', { type: 'button', class: 'botao botao-perigo', onclick: () => removerDoProduto(produto) }, 'Remover registro') : null,
    ),
  );
}

function desenharRegistroSalvo(
  registro: RegistroProduto,
  nomes: Nomes,
  planogramaPorId: ReadonlyMap<string, ProdutoPlanograma> | undefined,
): HTMLElement {
  const nome = nomeDoProduto(registro.produtoId, nomes);
  const descricao = nomes.get(registro.produtoId);
  const noPlanograma = planogramaPorId?.get(registro.produtoId);
  const produto: ProdutoEmEdicao = {
    id: registro.produtoId,
    ...(descricao !== undefined ? { descricao } : {}),
    ...(noPlanograma ? { categoria: noPlanograma.categoria } : {}),
  };
  // Só dá para dizer que saiu do planograma quando o app conhece o planograma atual.
  const foraDoPlanograma = planogramaPorId !== undefined && !noPlanograma;
  return h(
    'li',
    { 'data-registro': registro.produtoId },
    h(
      'div',
      {},
      h('strong', {}, nomeParaTela(registro.produtoId, descricao)),
      h('small', { class: 'item-motivo' }, descreverRegistro(registro)),
      foraDoPlanograma ? h('span', { class: 'marca marca-alerta' }, 'fora do planograma atual') : null,
    ),
    h(
      'div',
      { class: 'acoes-do-item' },
      h('button', { type: 'button', class: 'botao', 'aria-label': `Editar o registro de ${nome}`, onclick: () => abrirFormulario(produto) }, 'Editar'),
      h(
        'button',
        { type: 'button', class: 'botao botao-perigo', 'aria-label': `Remover o registro de ${nome}`, onclick: () => removerDoProduto(produto) },
        'Remover',
      ),
    ),
  );
}

function desenharRegistros(estado: EstadoApp, planograma: readonly ProdutoPlanograma[] | undefined, nomes: Nomes): HTMLElement {
  const { config } = estado;
  const planogramaPorId = planograma ? new Map(planograma.map((produto) => [produto.id, produto])) : undefined;
  const coletor = new Intl.Collator('pt-BR', { numeric: true });
  const chave = (registro: RegistroProduto): string => nomes.get(registro.produtoId) ?? registro.produtoId;
  const registros = [...config.registros].sort(
    (a, b) => Number(nomes.has(b.produtoId)) - Number(nomes.has(a.produtoId)) || coletor.compare(chave(a), chave(b)),
  );
  return h(
    'div',
    { class: 'cartao' },
    h('h3', { id: 'titulo-registros', tabindex: '-1' }, 'Registros por produto'),
    h(
      'p',
      { class: 'ajuda' },
      'Registre a embalagem de compra de um produto, uma reposição menor que a padrão (para itens de validade curta) e o canal onde ele é comprado. Os registros ficam salvos neste aparelho e valem em todas as listas.',
    ),
    mensagemRegistro ? h('div', { class: 'caixa caixa-ok', 'data-anuncio': 'mensagem' }, mensagemRegistro) : null,
    erroRegistro && !emEdicao ? h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, erroRegistro) : null,
    planograma
      ? desenharBuscaDoRegistro(planograma, config)
      : h('p', { class: 'ajuda' }, 'Para buscar um produto, envie o relatório de estoque na aba Gerar. Os registros que você já fez aparecem abaixo.'),
    emEdicao ? desenharFormularioDoRegistro(emEdicao, config) : null,
    h('h4', {}, `Registros salvos (${registros.length})`),
    registros.length === 0
      ? h('p', { class: 'ajuda' }, 'Nenhum registro ainda. Sem registro, vale a embalagem padrão e a reposição padrão.')
      : h('ul', { class: 'lista-simples' }, registros.map((registro) => desenharRegistroSalvo(registro, nomes, planogramaPorId))),
  );
}

// ---------- Desenho: grupos e inativos ----------

const ROTULO_DO_TIPO: Readonly<Record<TipoGrupo, string>> = {
  mesmo_produto: 'Mesmo produto',
  similar: 'Similares',
  nao_relacionado: 'Não relacionados',
};

const ORDEM_DOS_TIPOS: readonly TipoGrupo[] = ['mesmo_produto', 'similar', 'nao_relacionado'];

function desenharGrupo(grupo: DecisaoGrupo, nomes: Nomes): HTMLElement {
  const descricaoDosMembros = grupo.membros.map((membro) => nomeDoProduto(membro, nomes)).join(' e ');
  return h(
    'li',
    { 'data-grupo': grupo.id },
    h(
      'div',
      {},
      h('strong', {}, ROTULO_DO_TIPO[grupo.tipo]),
      h('small', { class: 'item-motivo' }, `decidido em ${formatarData(grupo.decididoEm)}`),
      h(
        'ul',
        { class: 'membros-do-grupo' },
        grupo.membros.map((membro) =>
          h('li', {}, nomeParaTela(membro, nomes.get(membro)), grupo.principal === membro ? h('span', { class: 'marca marca-similar' }, 'principal') : null),
        ),
      ),
    ),
    h(
      'button',
      {
        type: 'button',
        class: 'botao botao-perigo',
        'aria-label': `Desfazer: ${ROTULO_DO_TIPO[grupo.tipo]}, ${descricaoDosMembros}`,
        onclick: () => desfazer((config) => desfazerGrupo(config, grupo.id), `Decisão desfeita: ${descricaoDosMembros}.`),
      },
      'Desfazer',
    ),
  );
}

function desenharGrupos(estado: EstadoApp, nomes: Nomes): HTMLElement {
  const { config } = estado;
  const grupos = [...config.grupos].sort((a, b) => ORDEM_DOS_TIPOS.indexOf(a.tipo) - ORDEM_DOS_TIPOS.indexOf(b.tipo));
  return h(
    'div',
    { class: 'cartao' },
    h('h3', { id: 'titulo-grupos', tabindex: '-1' }, 'Grupos'),
    h(
      'p',
      { class: 'ajuda' },
      'São as suas decisões da aba Revisar. Ao desfazer uma delas, o par volta a ser uma dúvida na próxima lista, se ainda parecer o mesmo produto.',
    ),
    mensagemGrupos ? h('div', { class: 'caixa caixa-ok', 'data-anuncio': 'mensagem' }, mensagemGrupos) : null,
    erroGrupos ? h('div', { class: 'caixa caixa-erro', 'data-anuncio': 'erro' }, erroGrupos) : null,
    grupos.length === 0
      ? h('p', { class: 'ajuda' }, 'Nenhuma decisão ainda. As dúvidas aparecem na aba Revisar, quando houver.')
      : h('ul', { class: 'lista-simples' }, grupos.map((grupo) => desenharGrupo(grupo, nomes))),
  );
}

function desenharInativos(estado: EstadoApp, nomes: Nomes): HTMLElement {
  const { config } = estado;
  return h(
    'div',
    { class: 'cartao' },
    h('h3', {}, 'Produtos inativos'),
    h('p', { class: 'ajuda' }, 'Produtos que você marcou como inativos nunca recebem sugestão de compra nem alertas.'),
    config.inativos.length === 0
      ? h('p', { class: 'ajuda' }, 'Nenhum produto inativo.')
      : h(
          'ul',
          { class: 'lista-simples' },
          config.inativos.map((inativo) => {
            const nome = nomeDoProduto(inativo.produtoId, nomes);
            return h(
              'li',
              { 'data-inativo': inativo.produtoId },
              h(
                'div',
                {},
                h('strong', {}, nomeParaTela(inativo.produtoId, nomes.get(inativo.produtoId))),
                h('small', { class: 'item-motivo' }, `marcado em ${formatarData(inativo.decididoEm)}`),
              ),
              h(
                'button',
                {
                  type: 'button',
                  class: 'botao botao-perigo',
                  'aria-label': `Desfazer: ${nome} deixa de ser inativo`,
                  onclick: () => desfazer((atual) => desfazerInativo(atual, inativo.produtoId), `${nome} voltou a receber sugestões.`),
                },
                'Desfazer',
              ),
            );
          }),
        ),
  );
}

// ---------- Parâmetros (US5, FR-025) ----------

type CampoDeParametro = keyof Parametros;

interface DefinicaoDeParametro {
  campo: CampoDeParametro;
  rotulo: string;
  ajuda: string;
}

/** Os sete parâmetros, na ordem da tela. O percentual é digitado em % (33) e guardado como fração (0,33). */
const PARAMETROS_DA_TELA: readonly DefinicaoDeParametro[] = [
  {
    campo: 'percentualCompra',
    rotulo: `${ROTULOS_PARAMETROS.percentualCompra} (%)`,
    ajuda: 'Quanto o preço de compra fica abaixo do preço de venda. Com 33%, um produto vendido a R$ 10,00 custa R$ 6,70 na compra.',
  },
  {
    campo: 'gatilhoSemanas',
    rotulo: ROTULOS_PARAMETROS.gatilhoSemanas,
    ajuda: 'O produto só entra na lista se o estoque cobrir menos semanas de venda do que isto. Com 1,5 e vendas de 10 por semana, só entra com menos de 15 no estoque.',
  },
  {
    campo: 'coberturaSemanas',
    rotulo: ROTULOS_PARAMETROS.coberturaSemanas,
    ajuda: 'Quantas semanas de venda a compra deve cobrir, sem passar do par. Com 3 e vendas de 10 por semana, a compra leva o estoque até 30.',
  },
  {
    campo: 'estoqueAltoSemanas',
    rotulo: ROTULOS_PARAMETROS.estoqueAltoSemanas,
    ajuda: 'Quando o estoque cobre mais semanas de venda do que isto, o produto aparece em Revisar com o alerta de estoque alto. Com 8 e vendas de 10 por semana, o alerta vale acima de 80.',
  },
  {
    campo: 'limiteGiroBaixo',
    rotulo: ROTULOS_PARAMETROS.limiteGiroBaixo,
    ajuda: 'Produto que vende menos que isto por semana é de giro baixo: só é comprado com o estoque quase no fim (2 ou menos, ou 1 ou menos se for caro).',
  },
  {
    campo: 'limiteCaro',
    rotulo: ROTULOS_PARAMETROS.limiteCaro,
    ajuda: 'A partir deste preço de venda, o produto de giro baixo é caro e só é comprado com 1 ou menos no estoque.',
  },
  {
    campo: 'semanasGiroBaixo',
    rotulo: ROTULOS_PARAMETROS.semanasGiroBaixo,
    ajuda: 'Quanto o produto de giro baixo pede de uma vez, em semanas de venda (no mínimo 1 unidade). Com 4 e vendas de 0,5 por semana, pede 2.',
  },
];

const CAMPOS_DOS_PARAMETROS = Object.keys(PARAMETROS_PADRAO) as CampoDeParametro[];

/** O que o comprador digitou num parâmetro e o app recusou: fica no campo, com o motivo, até ele corrigir. */
const parametrosRecusados = new Map<CampoDeParametro, { texto: string; erro: string }>();
let mensagemParametros: string | undefined;

/** O valor como o comprador digita: o percentual em % (33) e os outros como estão. Até 4 casas, sem zeros à direita. */
function textoDoParametro(campo: CampoDeParametro, valor: number): string {
  return formatarNumero(campo === 'percentualCompra' ? valor * 100 : valor, 4);
}

function padraoDoParametro(campo: CampoDeParametro): string {
  const valor = PARAMETROS_PADRAO[campo];
  if (campo === 'percentualCompra') return `${textoDoParametro(campo, valor)}%`;
  return campo === 'limiteCaro' ? formatarReais(valor) : textoDoParametro(campo, valor);
}

/**
 * O texto digitado vira o valor do parâmetro. Vazio e o que não é número viram NaN, e a validação recusa com a mensagem
 * do campo. No percentual, o símbolo % é aceito ("33%" vale 33).
 */
function lerParametro(campo: CampoDeParametro, texto: string): number {
  const emPorcento = campo === 'percentualCompra';
  const numero = lerNumero(emPorcento ? texto.replace(/%/g, '') : texto);
  if (numero === null || Number.isNaN(numero)) return Number.NaN;
  return emPorcento ? Number((numero / 100).toPrecision(12)) : numero;
}

/** Por que o valor não serve, ou `undefined` quando serve. As regras são as mesmas da importação do backup. */
function erroDoParametro(campo: CampoDeParametro, valor: number): string | undefined {
  const erro = validarParametros({ ...obterEstado().config.parametros, [campo]: valor });
  if (erro === null) return undefined;
  // O percentual é digitado em %: a mensagem do app (entre 0 e 1) é trocada por uma na unidade do campo.
  if (campo === 'percentualCompra' && valor >= 1) {
    return `O parâmetro "${ROTULOS_PARAMETROS.percentualCompra}" precisa ficar abaixo de 100% (por exemplo, 33 para 33%).`;
  }
  return erro;
}

/**
 * Mostra (ou tira) o motivo da recusa junto ao campo, sem refazer a tela: refazer recria o botão em que o comprador
 * acabou de tocar, e o toque se perde.
 */
function mostrarErroDoCampo(campo: CampoDeParametro, erro: string | undefined): void {
  const entrada = document.getElementById(`parametro-${campo}`);
  const aviso = document.getElementById(`erro-parametro-${campo}`);
  if (entrada) {
    if (erro) entrada.setAttribute('aria-invalid', 'true');
    else entrada.removeAttribute('aria-invalid');
  }
  if (aviso) {
    aviso.textContent = erro ?? '';
    aviso.hidden = erro === undefined;
  }
  if (erro !== undefined) anunciar(erro, true);
}

function definirMensagemDosParametros(texto: string | undefined): void {
  mensagemParametros = texto;
  const regiao = document.getElementById('status-parametros');
  if (!regiao) return;
  limpar(regiao);
  if (texto) {
    regiao.appendChild(h('div', { class: 'caixa caixa-ok' }, texto));
    anunciar(texto); // cada salvamento é um fato novo, mesmo com o texto igual ao anterior
  }
}

function recusarParametro(campo: CampoDeParametro, texto: string, erro: string): void {
  parametrosRecusados.set(campo, { texto, erro });
  definirMensagemDosParametros(undefined);
  mostrarErroDoCampo(campo, erro);
}

function textoDaListaAberta(): string {
  return obterEstado().lista ? 'A lista aberta já usa o novo valor.' : 'Vale para as próximas listas.';
}

/** O comprador saiu do campo (ou apertou Enter): um valor que serve é salvo na hora e refaz a lista aberta. */
function aoMudarParametro(campo: CampoDeParametro, entrada: HTMLInputElement): void {
  const texto = entrada.value;
  const valor = lerParametro(campo, texto);
  const erro = erroDoParametro(campo, valor);
  if (erro !== undefined) {
    recusarParametro(campo, texto, erro);
    return;
  }
  parametrosRecusados.delete(campo);
  mostrarErroDoCampo(campo, undefined);
  if (valor === obterEstado().config.parametros[campo]) return; // o mesmo valor que já estava salvo
  const falha = decidirNaConfig((config) => atualizarParametros(config, { ...config.parametros, [campo]: valor }), undefined, true);
  if (falha !== undefined) {
    recusarParametro(campo, texto, falha);
    return;
  }
  definirMensagemDosParametros(`Parâmetro salvo. ${textoDaListaAberta()}`);
}

function restaurarPadroes(): void {
  const parametros = obterEstado().config.parametros;
  const jaEstavam = CAMPOS_DOS_PARAMETROS.every((campo) => parametros[campo] === PARAMETROS_PADRAO[campo]);
  parametrosRecusados.clear();
  mensagemParametros = jaEstavam
    ? 'Os parâmetros já estavam nos valores padrão.'
    : `Parâmetros restaurados para os valores padrão. ${obterEstado().lista ? 'A lista aberta já usa esses valores.' : 'Valem para as próximas listas.'}`;
  decidirNaConfig((config) => ({ config: restaurarParametrosPadrao(config) }));
  document.getElementById('titulo-parametros')?.focus();
  anunciar(mensagemParametros);
}

function desenharCampoDeParametro(definicao: DefinicaoDeParametro, parametros: Parametros): HTMLElement {
  const { campo, rotulo, ajuda } = definicao;
  const id = `parametro-${campo}`;
  const recusado = parametrosRecusados.get(campo);
  return h(
    'div',
    { class: 'campo' },
    h('label', { for: id }, rotulo),
    h('input', {
      id,
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      value: recusado?.texto ?? textoDoParametro(campo, parametros[campo]),
      'aria-describedby': `erro-${id} ajuda-${id}`,
      'aria-invalid': recusado ? 'true' : null,
      'data-foco': id,
      onchange: (evento: Event) => aoMudarParametro(campo, evento.target as HTMLInputElement),
    }),
    h('small', { class: 'erro-campo', id: `erro-${id}`, hidden: !recusado }, recusado?.erro),
    h('small', { class: 'ajuda', id: `ajuda-${id}` }, h('strong', {}, `Padrão: ${padraoDoParametro(campo)}.`), ' ', ajuda),
  );
}

function desenharParametros(estado: EstadoApp): HTMLElement {
  const { parametros } = estado.config;
  return h(
    'div',
    { class: 'cartao' },
    h('h3', { id: 'titulo-parametros', tabindex: '-1' }, 'Parâmetros'),
    h(
      'p',
      { class: 'ajuda' },
      'Os valores padrão bastam para começar. Ajuste depois de algumas semanas de uso. Cada valor é salvo ao sair do campo e vale para todas as listas.',
    ),
    PARAMETROS_DA_TELA.map((definicao) => desenharCampoDeParametro(definicao, parametros)),
    h('div', { id: 'status-parametros' }, mensagemParametros ? h('div', { class: 'caixa caixa-ok' }, mensagemParametros) : null),
    h('div', { class: 'linha-botoes' }, h('button', { type: 'button', class: 'botao', onclick: restaurarPadroes }, 'Restaurar padrões')),
  );
}

// ---------- Backup (US5, FR-026) ----------

/** Um arquivo de backup que passou na conferência e espera o comprador confirmar a troca das configurações. */
interface ImportacaoPendente {
  config: ConfiguracaoComprador;
  nomeArquivo: string;
  /** A data do backup, quando o arquivo a informa. */
  data: string | undefined;
}

/** Um backup é um JSON de dezenas de KB. Bem acima disso, o arquivo escolhido não é um backup. */
const TAMANHO_MAXIMO_DO_BACKUP = 5 * 1024 * 1024;

let mensagemBackup: string | undefined;
let erroBackup: string | undefined;
let importacaoPendente: ImportacaoPendente | undefined;

function exportar(): void {
  const arquivo = exportarConfiguracao(obterEstado().config, dataDeHoje());
  baixarBlob(new Blob([arquivo.conteudo], { type: 'application/json' }), arquivo.nomeArquivo);
  mensagemBackup = `Configurações exportadas no arquivo ${arquivo.nomeArquivo}. Guarde o arquivo fora deste aparelho, por exemplo no e-mail ou na nuvem.`;
  erroBackup = undefined;
  atualizarConfig(() => arquivo.config);
  document.getElementById('titulo-backup')?.focus();
}

/** Lê o arquivo escolhido e confere tudo. Se algo estiver errado, recusa o arquivo inteiro e nada muda. */
async function aoEscolherBackup(campo: HTMLInputElement): Promise<void> {
  const arquivo = campo.files?.[0];
  if (!arquivo) return;
  mensagemBackup = undefined;
  erroBackup = undefined;
  importacaoPendente = undefined;
  // O aviso do arquivo anterior sai já: enquanto este é lido, a tela não pode mostrar um resultado que não é dele.
  atualizarEstado({});
  const recusar = (motivo: string): void => {
    erroBackup = `Não importei o arquivo "${arquivo.name}". ${motivo} Nada foi alterado neste aparelho.`;
  };
  if (!/\.json$/i.test(arquivo.name)) {
    recusar('Escolha o arquivo .json que o app gerou em "Exportar configurações".');
  } else if (arquivo.size > TAMANHO_MAXIMO_DO_BACKUP) {
    recusar('O arquivo é grande demais para ser um backup deste app.');
  } else {
    let texto: string | undefined;
    try {
      texto = await arquivo.text();
    } catch {
      recusar('Não consegui ler o arquivo.');
    }
    if (texto !== undefined) {
      const resultado = importarConfiguracao(texto);
      if ('erro' in resultado) recusar(resultado.erro);
      else importacaoPendente = { config: resultado.config, nomeArquivo: arquivo.name, data: dataDoArquivoDeBackup(resultado.config, arquivo.name) };
    }
  }
  atualizarEstado({});
  document.getElementById(importacaoPendente ? 'confirmar-importacao' : 'erro-backup')?.focus();
}

function confirmarImportacao(): void {
  const pendente = importacaoPendente;
  if (!pendente) return;
  importacaoPendente = undefined;
  erroBackup = undefined;
  mensagemBackup = pendente.data
    ? `Configurações importadas do arquivo de ${formatarData(pendente.data)}.`
    : `Configurações importadas do arquivo "${pendente.nomeArquivo}".`;
  // O que o comprador estava digitando nas outras seções se refere às configurações antigas.
  parametrosRecusados.clear();
  mensagemParametros = undefined;
  emEdicao = undefined;
  mensagemRegistro = undefined;
  erroRegistro = undefined;
  mensagemGrupos = undefined;
  erroGrupos = undefined;
  substituirConfig(pendente.config);
  document.getElementById('titulo-backup')?.focus();
}

function cancelarImportacao(): void {
  importacaoPendente = undefined;
  atualizarEstado({});
  document.getElementById('campo-importar')?.focus();
}

function irParaOBackup(): void {
  document.getElementById('titulo-backup')?.focus();
}

function contar(quantidade: number, singular: string, plural: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

function resumoDoBackup(config: ConfiguracaoComprador): string {
  const registros = contar(config.registros.length, 'registro por produto', 'registros por produto');
  const grupos = contar(config.grupos.length, 'decisão de grupo', 'decisões de grupo');
  const inativos = contar(config.inativos.length, 'produto inativo', 'produtos inativos');
  return `${registros}, ${grupos} e ${inativos}, além dos parâmetros`;
}

function descreverDias(dias: number): string {
  if (dias === 0) return 'hoje';
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

function desenharImportacaoPendente(pendente: ImportacaoPendente): HTMLElement {
  const pergunta = pendente.data
    ? `Isso vai substituir as configurações deste aparelho pelas do arquivo de ${formatarData(pendente.data)}. Continuar?`
    : 'Isso vai substituir as configurações deste aparelho pelas do arquivo. Continuar?';
  return h(
    'div',
    { class: 'caixa caixa-aviso', role: 'group', 'aria-labelledby': 'confirmar-importacao' },
    h('p', { id: 'confirmar-importacao', tabindex: '-1' }, h('strong', {}, pergunta)),
    h('p', {}, `No arquivo "${pendente.nomeArquivo}": ${resumoDoBackup(pendente.config)}.`),
    h(
      'div',
      { class: 'linha-botoes' },
      h('button', { type: 'button', class: 'botao botao-primario', onclick: confirmarImportacao }, 'Continuar'),
      h('button', { type: 'button', class: 'botao', onclick: cancelarImportacao }, 'Cancelar'),
    ),
  );
}

/** O aviso no alto da tela: só aparece quando nunca houve backup ou o último passou de 7 dias (research D-04). */
function desenharAvisoDeBackup(situacao: SituacaoDoBackup): HTMLElement | null {
  if (!situacao.precisaDeBackup) return null;
  const texto =
    situacao.tipo === 'nunca'
      ? 'Você ainda não exportou as configurações. Se o navegador apagar os dados do site, os registros e as decisões se perdem.'
      : `Faz ${situacao.dias} dias que você não exporta as configurações. Exporte de novo para não perder o que mudou desde então.`;
  return h(
    'div',
    { class: 'caixa caixa-aviso', id: 'aviso-backup' },
    h('p', {}, texto),
    h('button', { type: 'button', class: 'botao', onclick: irParaOBackup }, 'Ir para o backup'),
  );
}

function desenharBackup(situacao: SituacaoDoBackup): HTMLElement {
  const ultimoBackup =
    situacao.tipo === 'nunca' ? 'Você ainda não exportou as configurações.' : `Último backup: ${formatarData(situacao.data)} (${descreverDias(situacao.dias)}).`;
  const marca = situacao.precisaDeBackup
    ? h('span', { class: 'marca marca-alerta' }, situacao.tipo === 'nunca' ? 'faça o primeiro backup' : 'hora de exportar de novo')
    : null;
  return h(
    'div',
    { class: 'cartao' },
    h('h3', { id: 'titulo-backup', tabindex: '-1' }, 'Backup'),
    h(
      'p',
      { class: 'ajuda' },
      'Guarde os parâmetros, os registros, as decisões e a última lista em um arquivo. Use o arquivo para trocar de aparelho ou se o navegador apagar os dados do site.',
    ),
    h('p', { id: 'ultimo-backup' }, ultimoBackup, ' ', marca),
    mensagemBackup ? h('div', { class: 'caixa caixa-ok', 'data-anuncio': 'mensagem' }, mensagemBackup) : null,
    h('div', { class: 'linha-botoes' }, h('button', { type: 'button', class: 'botao botao-primario', onclick: exportar }, 'Exportar configurações')),
    h('h4', {}, 'Importar configurações'),
    h(
      'div',
      { class: 'campo' },
      h('label', { for: 'campo-importar' }, 'Arquivo de backup (.json)'),
      h('input', {
        id: 'campo-importar',
        type: 'file',
        accept: '.json,application/json',
        onchange: (evento: Event) => {
          void aoEscolherBackup(evento.target as HTMLInputElement);
        },
      }),
    ),
    erroBackup ? h('div', { class: 'caixa caixa-erro', role: 'alert', id: 'erro-backup', tabindex: '-1' }, erroBackup) : null,
    importacaoPendente ? desenharImportacaoPendente(importacaoPendente) : null,
    h(
      'p',
      { class: 'ajuda' },
      'Dica para iPhone: no Safari, toque em Compartilhar e em "Adicionar à Tela de Início". O Safari pode apagar os dados de um site que fica uns dias sem ser aberto, e o app na tela inicial corre menos esse risco.',
    ),
  );
}

export function renderizarConfiguracoes(container: HTMLElement): void {
  const estado = obterEstado();
  const planograma = planogramaAtual(estado);
  const nomes = nomesConhecidos(estado, planograma);
  const situacao = situacaoDoBackup(estado.config, dataDeHoje());
  anexar(container, [
    h('h2', {}, 'Configurações'),
    desenharAvisoDeBackup(situacao),
    desenharParametros(estado),
    desenharRegistros(estado, planograma, nomes),
    desenharGrupos(estado, nomes),
    desenharInativos(estado, nomes),
    desenharBackup(situacao),
  ]);
}
