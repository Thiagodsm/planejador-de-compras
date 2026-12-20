// Configuração do comprador salva no aparelho (contracts/configuracao.md, research D-04).
// O Storage entra como parâmetro, para testar no Node sem localStorage.

import type { ConfiguracaoComprador, DecisaoGrupo, Parametros, RegistroProduto, TipoGrupo, UltimaLista } from '../regras/tipos';
import { PARAMETROS_PADRAO, VERSAO_CONFIGURACAO } from '../regras/tipos';
import { validarConfiguracao, validarGrupos, validarParametros, validarRegistro } from './validacao';

export const CHAVE_ARMAZENAMENTO = 'planejador-compras:v1';

export const MENSAGEM_ILEGIVEL =
  'Não consegui ler as configurações salvas neste aparelho. Importe um backup ou continue com as configurações padrão.';

export const MENSAGEM_INDISPONIVEL =
  'Este navegador não deixa salvar as configurações. Elas valem só até fechar a página. Use "Exportar configurações" para guardar uma cópia.';

export type StorageLeitura = Pick<Storage, 'getItem'>;
export type StorageEscrita = Pick<Storage, 'setItem'>;

export interface ResultadoCarga {
  config: ConfiguracaoComprador;
  /** O que estava salvo existe, mas não pôde ser lido. Nada deve ser gravado por cima até o comprador decidir. */
  ilegivel: boolean;
  erro?: string;
  /** O navegador não deixa usar o armazenamento. */
  indisponivel?: boolean;
}

/** Configuração inicial: parâmetros padrão e listas vazias. */
export function configuracaoPadrao(): ConfiguracaoComprador {
  return {
    versao: VERSAO_CONFIGURACAO,
    parametros: { ...PARAMETROS_PADRAO },
    registros: [],
    grupos: [],
    inativos: [],
    candidatosVistos: [],
  };
}

export function carregarConfiguracao(storage: StorageLeitura): ResultadoCarga {
  let texto: string | null;
  try {
    texto = storage.getItem(CHAVE_ARMAZENAMENTO);
  } catch {
    return { config: configuracaoPadrao(), ilegivel: false, indisponivel: true, erro: MENSAGEM_INDISPONIVEL };
  }
  if (texto === null) return { config: configuracaoPadrao(), ilegivel: false };

  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return { config: configuracaoPadrao(), ilegivel: true, erro: MENSAGEM_ILEGIVEL };
  }
  const validacao = validarConfiguracao(dados);
  if ('erro' in validacao) return { config: configuracaoPadrao(), ilegivel: true, erro: MENSAGEM_ILEGIVEL };
  return { config: validacao.config, ilegivel: false };
}

/** Grava a configuração. Devolve falso quando o navegador não deixa gravar. */
export function salvarConfiguracao(storage: StorageEscrita, config: ConfiguracaoComprador): boolean {
  try {
    storage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

/** Pede ao navegador que não apague os dados do site. Não faz nada quando ele não oferece isso. */
export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Sem armazenamento persistente, o lembrete de backup cobre o risco.
  }
  return false;
}

// ---------- Decisões do comprador sobre grupos e inativos (FR-020, FR-022, FR-023) ----------
// Funções puras: recebem a configuração e devolvem uma nova, ou a mensagem do problema. Cada operação confere as
// invariantes antes de devolver, então a tela só grava o que é válido. Gravar fica com `salvarConfiguracao`.

export type ResultadoOperacao = { config: ConfiguracaoComprador } | { erro: string };

export interface NovaDecisao {
  tipo: TipoGrupo;
  membros: readonly string[];
  /** Obrigatório em "mesmo produto" quando o grupo é novo. Num grupo que já existe, troca o principal. */
  principal?: string;
}

function proximoIdDeGrupo(grupos: readonly DecisaoGrupo[]): string {
  const maior = grupos.reduce((acumulado, grupo) => {
    const numero = /^g(\d+)$/.exec(grupo.id);
    return numero ? Math.max(acumulado, Number(numero[1])) : acumulado;
  }, 0);
  return `g${maior + 1}`;
}

function comGrupos(config: ConfiguracaoComprador, grupos: DecisaoGrupo[]): ResultadoOperacao {
  const erro = validarGrupos(grupos, config.inativos);
  return erro ? { erro } : { config: { ...config, grupos } };
}

/**
 * Registra a decisão do comprador sobre um par ou grupo de produtos.
 * - "não relacionado" só registra a decisão, para o par não voltar a ser perguntado;
 * - "mesmo produto" e "similar" criam um grupo, ou colocam o produto novo no grupo que já existe, se for do mesmo tipo;
 * - um produto fica em um grupo só: quem já está num grupo de outro tipo, ou dois produtos de grupos diferentes, são recusados.
 */
export function decidirGrupo(config: ConfiguracaoComprador, decisao: NovaDecisao, data: string): ResultadoOperacao {
  const membros = [...new Set(decisao.membros.map((membro) => membro.trim()).filter((membro) => membro !== ''))];
  if (membros.length < 2) return { erro: 'Escolha pelo menos 2 produtos diferentes para o grupo.' };

  if (decisao.tipo === 'nao_relacionado') {
    const repetida = config.grupos.some(
      (grupo) => grupo.tipo === 'nao_relacionado' && grupo.membros.length === membros.length && membros.every((membro) => grupo.membros.includes(membro)),
    );
    if (repetida) return { config };
    return comGrupos(config, [...config.grupos, { id: proximoIdDeGrupo(config.grupos), tipo: 'nao_relacionado', membros, decididoEm: data }]);
  }

  const existentes = config.grupos.filter((grupo) => grupo.tipo !== 'nao_relacionado' && grupo.membros.some((membro) => membros.includes(membro)));
  if (existentes.length > 1) {
    return { erro: 'Estes produtos já estão em grupos diferentes. Desfaça um dos grupos em Configurações antes de decidir.' };
  }
  const existente = existentes[0];
  if (existente && existente.tipo !== decisao.tipo) {
    const nome = existente.tipo === 'similar' ? 'similares' : 'mesmo produto';
    return { erro: `Um destes produtos já está num grupo de ${nome}. Desfaça esse grupo em Configurações antes de decidir.` };
  }

  if (existente) {
    const principal = existente.tipo === 'mesmo_produto' ? (decisao.principal ?? existente.principal) : undefined;
    const atualizado: DecisaoGrupo = {
      id: existente.id,
      tipo: existente.tipo,
      membros: [...new Set([...existente.membros, ...membros])],
      ...(principal ? { principal } : {}),
      decididoEm: data,
    };
    return comGrupos(config, config.grupos.map((grupo) => (grupo.id === existente.id ? atualizado : grupo)));
  }

  const novo: DecisaoGrupo = {
    id: proximoIdDeGrupo(config.grupos),
    tipo: decisao.tipo,
    membros,
    ...(decisao.tipo === 'mesmo_produto' && decisao.principal ? { principal: decisao.principal } : {}),
    decididoEm: data,
  };
  return comGrupos(config, [...config.grupos, novo]);
}

/** Desfaz uma decisão. O par volta a aparecer como candidato, se ainda parecer o mesmo produto. */
export function desfazerGrupo(config: ConfiguracaoComprador, grupoId: string): ResultadoOperacao {
  if (!config.grupos.some((grupo) => grupo.id === grupoId)) return { erro: 'Não encontrei esse grupo.' };
  return { config: { ...config, grupos: config.grupos.filter((grupo) => grupo.id !== grupoId) } };
}

/** Marca um produto como inativo: ele nunca recebe sugestão. O principal de um grupo de mesmo produto não pode. */
export function marcarInativo(config: ConfiguracaoComprador, produtoId: string, data: string): ResultadoOperacao {
  const id = produtoId.trim();
  if (id === '') return { erro: 'Escolha o produto que será marcado como inativo.' };
  if (config.inativos.some((inativo) => inativo.produtoId === id)) return { config };
  if (config.grupos.some((grupo) => grupo.tipo === 'mesmo_produto' && grupo.principal === id)) {
    return {
      erro: `O produto ${id} é o principal de um grupo de mesmo produto. Escolha outro principal ou desfaça o grupo antes de marcá-lo como inativo.`,
    };
  }
  return { config: { ...config, inativos: [...config.inativos, { produtoId: id, decididoEm: data }] } };
}

/** O produto volta a receber sugestões. */
export function desfazerInativo(config: ConfiguracaoComprador, produtoId: string): ResultadoOperacao {
  return { config: { ...config, inativos: config.inativos.filter((inativo) => inativo.produtoId !== produtoId) } };
}

/**
 * Grava o registro de um produto (embalagem, reposição e canal): o registro novo vale por inteiro e troca o que
 * existia para o produto. O registro de um produto que saiu do planograma continua guardado: só esta função e
 * `removerRegistro` mexem nos registros, e a geração da lista não mexe.
 */
export function gravarRegistro(config: ConfiguracaoComprador, registro: RegistroProduto): ResultadoOperacao {
  const produtoId = typeof registro.produtoId === 'string' ? registro.produtoId.trim() : registro.produtoId;
  const limpo: RegistroProduto = { produtoId };
  if (registro.embalagem !== undefined) limpo.embalagem = registro.embalagem;
  if (registro.reposicaoSemanas !== undefined) limpo.reposicaoSemanas = registro.reposicaoSemanas;
  if (registro.canal !== undefined) limpo.canal = registro.canal;

  const erro = validarRegistro(limpo);
  if (erro) return { erro };
  if (limpo.embalagem === undefined && limpo.reposicaoSemanas === undefined && limpo.canal === undefined) {
    return { erro: `O registro do produto ${produtoId} está vazio. Preencha a embalagem, a reposição ou o canal, ou remova o registro.` };
  }

  const existe = config.registros.some((candidato) => candidato.produtoId === produtoId);
  const registros = existe
    ? config.registros.map((candidato) => (candidato.produtoId === produtoId ? limpo : candidato))
    : [...config.registros, limpo];
  return { config: { ...config, registros } };
}

/** Remove o registro de um produto: ele volta à embalagem e à reposição padrão. */
export function removerRegistro(config: ConfiguracaoComprador, produtoId: string): ResultadoOperacao {
  if (!config.registros.some((registro) => registro.produtoId === produtoId)) {
    return { erro: `O produto ${produtoId} não tem registro.` };
  }
  return { config: { ...config, registros: config.registros.filter((registro) => registro.produtoId !== produtoId) } };
}

/**
 * Troca os parâmetros das regras (FR-025), depois de conferir os sete: todos maiores que 0, e o percentual de compra
 * entre 0 e 1. Com algum valor inválido, recusa tudo e nada muda.
 */
export function atualizarParametros(config: ConfiguracaoComprador, parametros: Parametros): ResultadoOperacao {
  const erro = validarParametros(parametros);
  if (erro) return { erro };
  return { config: { ...config, parametros: { ...parametros } } };
}

/** Volta os sete parâmetros aos valores padrão. Registros, decisões e a última lista ficam como estão. */
export function restaurarParametrosPadrao(config: ConfiguracaoComprador): ConfiguracaoComprador {
  return { ...config, parametros: { ...PARAMETROS_PADRAO } };
}

/** A lista que o comprador baixou vira a "lista da semana anterior" da próxima geração (RC-11). */
export function guardarUltimaLista(config: ConfiguracaoComprador, ultimaLista: UltimaLista): ConfiguracaoComprador {
  return { ...config, ultimaLista };
}

/** Acrescenta os candidatos que o comprador já viu (FR-022). Devolve a mesma configuração quando não há nada novo. */
export function registrarCandidatosVistos(config: ConfiguracaoComprador, chaves: readonly string[]): ConfiguracaoComprador {
  const novas = chaves.filter((chave) => !config.candidatosVistos.includes(chave));
  if (novas.length === 0) return config;
  return { ...config, candidatosVistos: [...new Set([...config.candidatosVistos, ...novas])] };
}
