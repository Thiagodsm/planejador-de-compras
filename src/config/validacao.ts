// Validação da configuração do comprador (data-model.md, seção 2).
// Usada ao ler o que está salvo no aparelho e ao importar um backup.
// Tudo ou nada: qualquer problema recusa a configuração inteira, com uma mensagem em pt-BR.

import type {
  Canal,
  ConfiguracaoComprador,
  DecisaoGrupo,
  Parametros,
  ProdutoInativo,
  RegistroProduto,
  TipoGrupo,
  UltimaLista,
} from '../regras/tipos';
import { VERSAO_CONFIGURACAO } from '../regras/tipos';

export type ResultadoValidacao = { config: ConfiguracaoComprador } | { erro: string };

export const ROTULOS_PARAMETROS: Record<keyof Parametros, string> = {
  percentualCompra: 'Percentual de compra',
  gatilhoSemanas: 'Gatilho de compra (semanas)',
  coberturaSemanas: 'Cobertura alvo (semanas)',
  estoqueAltoSemanas: 'Estoque alto (semanas)',
  limiteGiroBaixo: 'Limite de giro baixo (vendas por semana)',
  limiteCaro: 'Preço a partir do qual o item é caro (R$)',
  semanasGiroBaixo: 'Semanas de venda pedidas no giro baixo',
};

export const CANAIS_VALIDOS: readonly Canal[] = ['fornecedor', 'distribuidor', 'atacadista'];
const TIPOS_GRUPO: readonly TipoGrupo[] = ['mesmo_produto', 'similar', 'nao_relacionado'];

type Objeto = Record<string, unknown>;

function ehObjeto(valor: unknown): valor is Objeto {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function ehTextoNaoVazio(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.trim() !== '';
}

function ehNumero(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}

export function ehDataIso(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split('-').map(Number) as [number, number, number];
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
}

/**
 * Valida os parâmetros e devolve a mensagem do primeiro problema, ou nulo.
 * Todos os valores precisam ser maiores que 0, e o percentual de compra fica entre 0 e 1.
 */
export function validarParametros(parametros: Partial<Record<keyof Parametros, unknown>>): string | null {
  for (const campo of Object.keys(ROTULOS_PARAMETROS) as (keyof Parametros)[]) {
    const valor = parametros[campo];
    if (!ehNumero(valor)) {
      return `O parâmetro "${ROTULOS_PARAMETROS[campo]}" precisa ser um número.`;
    }
    if (valor <= 0) {
      return `O parâmetro "${ROTULOS_PARAMETROS[campo]}" precisa ser maior que zero.`;
    }
  }
  const percentual = parametros.percentualCompra as number;
  if (percentual >= 1) {
    return `O parâmetro "${ROTULOS_PARAMETROS.percentualCompra}" precisa ficar entre 0 e 1 (por exemplo, 0,33 para 33%).`;
  }
  return null;
}

function lerParametros(valor: unknown): { parametros: Parametros } | { erro: string } {
  if (!ehObjeto(valor)) return { erro: 'Faltam os parâmetros ("parametros") nas configurações.' };
  const erro = validarParametros(valor);
  if (erro) return { erro };
  return {
    parametros: {
      percentualCompra: valor.percentualCompra as number,
      gatilhoSemanas: valor.gatilhoSemanas as number,
      coberturaSemanas: valor.coberturaSemanas as number,
      estoqueAltoSemanas: valor.estoqueAltoSemanas as number,
      limiteGiroBaixo: valor.limiteGiroBaixo as number,
      limiteCaro: valor.limiteCaro as number,
      semanasGiroBaixo: valor.semanasGiroBaixo as number,
    },
  };
}

/** Valida um registro por produto e devolve a mensagem do primeiro problema, ou nulo. */
export function validarRegistro(registro: Partial<Record<keyof RegistroProduto, unknown>>): string | null {
  const id = registro.produtoId;
  if (!ehTextoNaoVazio(id)) return 'Todo registro por produto precisa ter o ID do produto.';
  const { embalagem, reposicaoSemanas, canal } = registro;
  if (embalagem !== undefined && (!ehNumero(embalagem) || !Number.isInteger(embalagem) || embalagem < 1)) {
    return `Registro do produto ${id}: a embalagem precisa ser um número inteiro, de 1 em diante.`;
  }
  if (reposicaoSemanas !== undefined && (!ehNumero(reposicaoSemanas) || reposicaoSemanas <= 0)) {
    return `Registro do produto ${id}: a reposição precisa ser um número maior que zero.`;
  }
  if (canal !== undefined && !CANAIS_VALIDOS.includes(canal as Canal)) {
    return `Registro do produto ${id}: o canal precisa ser fornecedor, distribuidor ou atacadista.`;
  }
  return null;
}

function lerRegistros(valor: unknown): { registros: RegistroProduto[] } | { erro: string } {
  if (valor === undefined) return { registros: [] };
  if (!Array.isArray(valor)) return { erro: 'Os registros por produto ("registros") precisam ser uma lista.' };
  const vistos = new Set<string>();
  const registros: RegistroProduto[] = [];
  for (const item of valor) {
    if (!ehObjeto(item)) return { erro: 'Todo registro por produto precisa ser um objeto.' };
    const erro = validarRegistro(item);
    if (erro) return { erro };
    const produtoId = (item.produtoId as string).trim();
    if (vistos.has(produtoId)) return { erro: `O produto ${produtoId} aparece em mais de um registro.` };
    vistos.add(produtoId);
    const registro: RegistroProduto = { produtoId };
    if (item.embalagem !== undefined) registro.embalagem = item.embalagem as number;
    if (item.reposicaoSemanas !== undefined) registro.reposicaoSemanas = item.reposicaoSemanas as number;
    if (item.canal !== undefined) registro.canal = item.canal as Canal;
    registros.push(registro);
  }
  return { registros };
}

function lerInativos(valor: unknown): { inativos: ProdutoInativo[] } | { erro: string } {
  if (valor === undefined) return { inativos: [] };
  if (!Array.isArray(valor)) return { erro: 'Os produtos inativos ("inativos") precisam ser uma lista.' };
  const vistos = new Set<string>();
  const inativos: ProdutoInativo[] = [];
  for (const item of valor) {
    if (!ehObjeto(item) || !ehTextoNaoVazio(item.produtoId)) {
      return { erro: 'Todo produto inativo precisa ter o ID do produto.' };
    }
    if (!ehDataIso(item.decididoEm)) {
      return { erro: `Produto inativo ${item.produtoId}: a data da decisão precisa estar no formato AAAA-MM-DD.` };
    }
    const produtoId = item.produtoId.trim();
    if (vistos.has(produtoId)) return { erro: `O produto ${produtoId} aparece mais de uma vez em inativos.` };
    vistos.add(produtoId);
    inativos.push({ produtoId, decididoEm: item.decididoEm });
  }
  return { inativos };
}

/** Confere as invariantes de um conjunto de grupos. Devolve a mensagem do primeiro problema, ou nulo. */
export function validarGrupos(grupos: readonly DecisaoGrupo[], inativos: readonly ProdutoInativo[]): string | null {
  const inativosIds = new Set(inativos.map((inativo) => inativo.produtoId));
  const idsDeGrupo = new Set<string>();
  const emGrupo = new Map<string, string>();
  for (const grupo of grupos) {
    if (idsDeGrupo.has(grupo.id)) return `O grupo "${grupo.id}" aparece mais de uma vez.`;
    idsDeGrupo.add(grupo.id);
    if (!TIPOS_GRUPO.includes(grupo.tipo)) {
      return `Grupo "${grupo.id}": o tipo precisa ser mesmo_produto, similar ou nao_relacionado.`;
    }
    if (grupo.membros.length < 2 || new Set(grupo.membros).size !== grupo.membros.length) {
      return `Grupo "${grupo.id}": precisa ter pelo menos 2 produtos diferentes.`;
    }
    if (grupo.tipo === 'mesmo_produto') {
      if (!grupo.principal) return `Grupo "${grupo.id}": falta o produto principal.`;
      if (!grupo.membros.includes(grupo.principal)) {
        return `Grupo "${grupo.id}": o principal "${grupo.principal}" não é membro do grupo.`;
      }
      if (inativosIds.has(grupo.principal)) {
        return `Grupo "${grupo.id}": o principal "${grupo.principal}" está marcado como inativo.`;
      }
    } else if (grupo.principal !== undefined) {
      return `Grupo "${grupo.id}": só grupos de mesmo produto têm principal.`;
    }
    if (grupo.tipo !== 'nao_relacionado') {
      for (const membro of grupo.membros) {
        const outro = emGrupo.get(membro);
        if (outro !== undefined) {
          return `O produto ${membro} está nos grupos "${outro}" e "${grupo.id}". Um produto fica em um grupo só.`;
        }
        emGrupo.set(membro, grupo.id);
      }
    }
  }
  return null;
}

function lerGrupos(valor: unknown): { grupos: DecisaoGrupo[] } | { erro: string } {
  if (valor === undefined) return { grupos: [] };
  if (!Array.isArray(valor)) return { erro: 'Os grupos ("grupos") precisam ser uma lista.' };
  const grupos: DecisaoGrupo[] = [];
  for (const item of valor) {
    if (!ehObjeto(item) || !ehTextoNaoVazio(item.id)) return { erro: 'Todo grupo precisa ter um "id".' };
    if (!TIPOS_GRUPO.includes(item.tipo as TipoGrupo)) {
      return { erro: `Grupo "${item.id}": o tipo precisa ser mesmo_produto, similar ou nao_relacionado.` };
    }
    if (!Array.isArray(item.membros) || !item.membros.every(ehTextoNaoVazio)) {
      return { erro: `Grupo "${item.id}": os membros precisam ser uma lista de IDs de produto.` };
    }
    if (!ehDataIso(item.decididoEm)) {
      return { erro: `Grupo "${item.id}": a data da decisão precisa estar no formato AAAA-MM-DD.` };
    }
    if (item.principal !== undefined && !ehTextoNaoVazio(item.principal)) {
      return { erro: `Grupo "${item.id}": o principal precisa ser o ID de um dos membros.` };
    }
    const grupo: DecisaoGrupo = {
      id: item.id,
      tipo: item.tipo as TipoGrupo,
      membros: (item.membros as string[]).map((membro) => membro.trim()),
      decididoEm: item.decididoEm,
    };
    if (item.principal !== undefined) grupo.principal = (item.principal as string).trim();
    grupos.push(grupo);
  }
  return { grupos };
}

function lerUltimaLista(valor: unknown): { ultimaLista?: UltimaLista } | { erro: string } {
  if (valor === undefined) return {};
  if (!ehObjeto(valor) || !ehDataIso(valor.geradaEm) || !Array.isArray(valor.itens)) {
    return { erro: 'A última lista ("ultimaLista") precisa ter a data ("geradaEm") e os itens ("itens").' };
  }
  const itens: UltimaLista['itens'] = [];
  for (const item of valor.itens) {
    if (!ehObjeto(item) || !ehTextoNaoVazio(item.produtoId) || typeof item.descricao !== 'string') {
      return { erro: 'Cada item da última lista precisa ter ID e descrição do produto.' };
    }
    if (!ehNumero(item.quantidade) || item.quantidade <= 0) {
      return { erro: `Última lista, produto ${item.produtoId}: a quantidade precisa ser maior que zero.` };
    }
    itens.push({ produtoId: item.produtoId.trim(), descricao: item.descricao, quantidade: item.quantidade });
  }
  return { ultimaLista: { geradaEm: valor.geradaEm, itens } };
}

/**
 * Ponto de conversão de versões (contracts/configuracao.md, "Evolução do formato").
 * Hoje só existe a versão 1, então não há o que converter.
 */
export function converterParaVersaoAtual(dados: Objeto): Objeto {
  return dados;
}

/** Valida uma configuração vinda do aparelho ou de um arquivo de backup. */
export function validarConfiguracao(dados: unknown): ResultadoValidacao {
  if (!ehObjeto(dados)) return { erro: 'O arquivo não tem o formato das configurações deste app.' };
  if (!ehNumero(dados.versao) || !Number.isInteger(dados.versao)) {
    return { erro: 'O arquivo não informa a versão ("versao") das configurações.' };
  }
  if (dados.versao !== VERSAO_CONFIGURACAO) {
    return { erro: `A versão ${dados.versao} das configurações não é conhecida por este app.` };
  }
  const atual = converterParaVersaoAtual(dados);

  const parametros = lerParametros(atual.parametros);
  if ('erro' in parametros) return parametros;
  const registros = lerRegistros(atual.registros);
  if ('erro' in registros) return registros;
  const inativos = lerInativos(atual.inativos);
  if ('erro' in inativos) return inativos;
  const grupos = lerGrupos(atual.grupos);
  if ('erro' in grupos) return grupos;
  const erroGrupos = validarGrupos(grupos.grupos, inativos.inativos);
  if (erroGrupos) return { erro: erroGrupos };
  const ultimaLista = lerUltimaLista(atual.ultimaLista);
  if ('erro' in ultimaLista) return ultimaLista;

  let candidatosVistos: string[] = [];
  if (atual.candidatosVistos !== undefined) {
    if (!Array.isArray(atual.candidatosVistos) || !atual.candidatosVistos.every(ehTextoNaoVazio)) {
      return { erro: 'Os candidatos já vistos ("candidatosVistos") precisam ser uma lista de textos.' };
    }
    candidatosVistos = [...atual.candidatosVistos] as string[];
  }
  if (atual.ultimoBackupEm !== undefined && !ehDataIso(atual.ultimoBackupEm)) {
    return { erro: 'A data do último backup ("ultimoBackupEm") precisa estar no formato AAAA-MM-DD.' };
  }

  const config: ConfiguracaoComprador = {
    versao: VERSAO_CONFIGURACAO,
    parametros: parametros.parametros,
    registros: registros.registros,
    grupos: grupos.grupos,
    inativos: inativos.inativos,
    candidatosVistos,
  };
  if (ultimaLista.ultimaLista) config.ultimaLista = ultimaLista.ultimaLista;
  if (typeof atual.ultimoBackupEm === 'string') config.ultimoBackupEm = atual.ultimoBackupEm;
  return { config };
}
