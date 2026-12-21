// SC-005: compara a lista que o app gerou com a lista que o comprador faz à mão.
//
// Só para uso local, no computador do comprador ou do desenvolvedor, com os dois arquivos FORA do repositório:
// as planilhas reais nunca entram no repositório (constituição, princípio IV). O script só lê os arquivos e escreve
// no terminal; não grava nada em lugar nenhum.
//
// Uso: npm run comparar -- <lista do app.xlsx> <lista manual.xlsx> [opções]   (veja --ajuda)
//
// A lista do app é o arquivo baixado do app (abas "Lista" e "Detalhe"). A lista manual é o relatório de estoque,
// o mesmo que o app lê, com uma coluna a mais: a quantidade que o comprador comprou, em geral chamada "Un".

import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import lerXlsx from 'read-excel-file/node';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizDoRepositorio = resolve(aqui, '..');

// As metas da SC-005.
const META_ACEITOS = 80;
const LIMITE_DO_TOTAL = 15;

const PERCENTUAL_COMPRA_PADRAO = 0.33;
const LINHAS_PARA_ACHAR_O_CABECALHO = 30;
const MAXIMO_PADRAO = 25;

// Nomes que o comprador costuma dar à coluna da quantidade comprada (comparados sem acentos nem pontuação).
const NOMES_DA_QUANTIDADE = new Set([
  'UN',
  'UNID',
  'UNIDADE',
  'UNIDADES',
  'QTD',
  'QTDE',
  'QUANTIDADE',
  'COMPRAR',
  'A COMPRAR',
  'QTD COMPRAR',
  'QTD A COMPRAR',
  'QUANT COMPRAR',
  'QUANT A COMPRAR',
  'PEDIDO',
  'COMPRA',
]);

const USO = `Uso: npm run comparar -- <lista do app.xlsx> <lista manual.xlsx> [opções]`;

const AJUDA = `Compara a lista de compras gerada pelo app com a lista que o comprador faz à mão (SC-005).

${USO}

  <lista do app.xlsx>     o arquivo baixado do app (abas Lista e Detalhe), sem edições
  <lista manual.xlsx>     o relatório de estoque com a coluna da quantidade que o comprador comprou

Opções:
  --coluna <nome|letra|número>   coluna da quantidade na lista manual. Sem esta opção, o script procura uma coluna
                                 chamada Un, Unidades, Qtd, Comprar, Pedido etc., e pede --coluna se não achar uma só
  --aba <nome>                   aba da lista manual (padrão: a primeira que tem a coluna "ID produto")
  --percentual-compra <valor>    desconto do preço de compra sobre o preço de venda, como no app. Padrão: 0,33
                                 (aceita 0,33 ou 33). Use o mesmo valor de Configurações, se você o mudou
  --max <n>                      quantos itens mostrar em cada lista do relatório (padrão: ${MAXIMO_PADRAO})
  --json                         imprime o resultado em JSON, em vez do relatório
  --ajuda                        mostra esta ajuda

As metas da SC-005:
  - pelo menos ${META_ACEITOS}% das quantidades sugeridas iguais à manual ou a até 1 embalagem dela;
  - TOTAL PREVISTO a até ±${LIMITE_DO_TOTAL}% do total da lista manual (quantidade × preço × (1 − desconto de compra)).

Os arquivos devem ficar fora do repositório. O script só lê: não grava nada.`;

class ErroDeUso extends Error {}

// ---------- Texto e números ----------

/** Maiúsculas, sem acentos e sem pontuação: "Quant. atual" vira "QUANT ATUAL". */
function normalizar(valor) {
  return String(valor ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function textoDaCelula(celula) {
  if (typeof celula === 'string') return celula.replace(/\s+/g, ' ').trim();
  if (typeof celula === 'number' && Number.isFinite(celula)) return String(celula);
  return '';
}

function idDaCelula(celula) {
  return textoDaCelula(celula);
}

/** Um número que pode vir como número ou como texto ("3,99", "1.234,56", "R$ 4,99"). `null`: vazio. `NaN`: não é número. */
function lerNumero(celula) {
  if (celula === null || celula === undefined) return null;
  if (typeof celula === 'number') return Number.isFinite(celula) ? celula : Number.NaN;
  if (typeof celula !== 'string') return Number.NaN;
  const texto = celula.replace(/R\$/gi, '').replace(/[\s ]/g, '');
  if (texto === '') return null;
  let normalizado;
  if (texto.includes(',') && texto.includes('.')) {
    if (!/^[+-]?\d{1,3}(\.\d{3})*,\d+$/.test(texto)) return Number.NaN;
    normalizado = texto.replace(/\./g, '').replace(',', '.');
  } else {
    normalizado = texto.replace(',', '.');
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(normalizado)) return Number.NaN;
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : Number.NaN;
}

const compararIds = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });

function formatarNumero(numero, casas = 0) {
  return numero.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

const formatarReais = (valor) => `R$ ${formatarNumero(valor, 2)}`;
const formatarPercentual = (valor) => `${formatarNumero(valor, 1)}%`;

function formatarDiferenca(valor) {
  const arredondado = Math.round(valor * 10) / 10;
  if (arredondado === 0) return '0,0%';
  return `${arredondado > 0 ? '+' : ''}${formatarNumero(arredondado, 1)}%`;
}

function nomesDasAbas(abas) {
  return abas.map((aba) => `"${aba.sheet}"`).join(', ') || 'nenhuma';
}

// ---------- Opções da linha de comando ----------

function lerArgumentos(argv) {
  const opcoes = {
    arquivos: [],
    coluna: undefined,
    aba: undefined,
    percentualCompra: PERCENTUAL_COMPRA_PADRAO,
    max: MAXIMO_PADRAO,
    json: false,
    ajuda: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const argumento = argv[i];
    if (!argumento.startsWith('--') && argumento !== '-h') {
      opcoes.arquivos.push(argumento);
      continue;
    }
    const [nome, ...resto] = argumento.split('=');
    const embutido = resto.length > 0 ? resto.join('=') : undefined;
    const valorDe = () => {
      const valor = embutido ?? argv[++i];
      if (valor === undefined || (embutido === undefined && valor.startsWith('--'))) {
        throw new ErroDeUso(`A opção ${nome} precisa de um valor.`);
      }
      return valor;
    };
    switch (nome) {
      case '--ajuda':
      case '--help':
      case '-h':
        opcoes.ajuda = true;
        break;
      case '--json':
        opcoes.json = true;
        break;
      case '--coluna':
        opcoes.coluna = valorDe();
        break;
      case '--aba':
        opcoes.aba = valorDe();
        break;
      case '--percentual-compra': {
        const numero = lerNumero(valorDe());
        if (numero === null || Number.isNaN(numero) || numero < 0 || numero >= 100) {
          throw new ErroDeUso('A opção --percentual-compra aceita um valor de 0 a 100, por exemplo 0,33 ou 33.');
        }
        opcoes.percentualCompra = numero < 1 ? numero : numero / 100;
        break;
      }
      case '--max': {
        const numero = lerNumero(valorDe());
        if (numero === null || !Number.isInteger(numero) || numero < 1) throw new ErroDeUso('A opção --max aceita um número inteiro a partir de 1.');
        opcoes.max = numero;
        break;
      }
      default:
        throw new ErroDeUso(`Opção desconhecida: ${nome}. Use --ajuda para ver as opções.`);
    }
  }
  return opcoes;
}

// ---------- Arquivos ----------

function caminhoParaComparar(caminho) {
  return process.platform === 'win32' ? caminho.toLowerCase() : caminho;
}

/** Aviso quando o arquivo está dentro do repositório, fora das planilhas fictícias de tests/fixtures. */
function avisoDeLocal(caminho) {
  const alvo = caminhoParaComparar(caminho);
  const raiz = caminhoParaComparar(raizDoRepositorio) + sep;
  const fixtures = caminhoParaComparar(join(raizDoRepositorio, 'tests', 'fixtures')) + sep;
  if (!alvo.startsWith(raiz) || alvo.startsWith(fixtures)) return [];
  return [
    `"${basename(caminho)}" está dentro do repositório. As planilhas reais do comprador não podem ser commitadas (constituição, princípio IV): guarde-as numa pasta fora dele.`,
  ];
}

async function abrirPlanilha(caminho) {
  const nome = basename(caminho);
  if (nome.startsWith('~$')) {
    throw new ErroDeUso(`"${nome}" é o arquivo de trava que o Excel cria enquanto o arquivo está aberto. Use o arquivo com o mesmo nome, sem o "~$".`);
  }
  if (!/\.xlsx$/i.test(nome)) throw new ErroDeUso(`"${nome}" não é um arquivo .xlsx.`);
  if (!existsSync(caminho)) throw new ErroDeUso(`Não encontrei o arquivo "${caminho}".`);
  try {
    return await lerXlsx(caminho);
  } catch (erro) {
    throw new ErroDeUso(`Não consegui abrir "${nome}": ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

// ---------- A lista do app ----------

/** Posição de cada coluna do cabeçalho, pelo nome normalizado (vale a primeira com o mesmo nome). */
function colunasPorNome(cabecalho) {
  const colunas = {};
  cabecalho.forEach((celula, indice) => {
    const chave = normalizar(textoDaCelula(celula));
    if (chave !== '' && !(chave in colunas)) colunas[chave] = indice;
  });
  return colunas;
}

function lerListaDoApp(abas, nomeArquivo) {
  const detalhe = abas.find((aba) => normalizar(aba.sheet) === 'DETALHE');
  if (!detalhe) {
    throw new ErroDeUso(
      `"${nomeArquivo}" não parece uma lista baixada do app: não tem a aba "Detalhe". Abas encontradas: ${nomesDasAbas(abas)}. ` +
        'Informe primeiro a lista do app e depois a lista manual.',
    );
  }
  const colunas = colunasPorNome(detalhe.data[0] ?? []);
  for (const [chave, nome] of [['ID', 'ID'], ['SUGERIDO', 'Sugerido'], ['EMBALAGEM', 'Embalagem']]) {
    if (!(chave in colunas)) throw new ErroDeUso(`A aba "Detalhe" de "${nomeArquivo}" não tem a coluna "${nome}".`);
  }

  const itens = new Map();
  let editados = 0;
  for (const linha of detalhe.data.slice(1)) {
    const id = idDaCelula(linha[colunas.ID]);
    if (id === '') continue;
    const sugerido = lerNumero(linha[colunas.SUGERIDO]);
    const embalagem = lerNumero(linha[colunas.EMBALAGEM]);
    const revisado = colunas.REVISADO === undefined ? null : lerNumero(linha[colunas.REVISADO]);
    const item = {
      id,
      produto: colunas.PRODUTO === undefined ? '' : textoDaCelula(linha[colunas.PRODUTO]),
      sugerido: Number.isFinite(sugerido) ? sugerido : 0,
      embalagem: Number.isFinite(embalagem) && embalagem >= 1 ? embalagem : 1,
    };
    itens.set(id, item);
    if (Number.isFinite(revisado) && revisado !== item.sugerido) editados++;
  }

  const lista = abas.find((aba) => normalizar(aba.sheet) === 'LISTA');
  const linhaDoTotal = lista?.data.find((linha) => normalizar(textoDaCelula(linha[0])) === 'TOTAL PREVISTO');
  const total = linhaDoTotal?.slice(1).find((celula) => typeof celula === 'number' && Number.isFinite(celula));
  if (total === undefined) throw new ErroDeUso(`Não achei o "TOTAL PREVISTO" na aba "Lista" de "${nomeArquivo}".`);
  // O arquivo guarda o total sem arredondar (é uma fórmula); a comparação usa o valor em reais, com centavos.
  return { itens, total: Math.round(total * 100) / 100, editados };
}

// ---------- A lista manual ----------

/** O cabeçalho é a linha, entre as primeiras, que tem a coluna "ID produto" (ou, na falta dela, "ID"). */
function acharCabecalho(linhas) {
  const ate = Math.min(linhas.length, LINHAS_PARA_ACHAR_O_CABECALHO);
  for (const nome of ['ID PRODUTO', 'ID']) {
    for (let indice = 0; indice < ate; indice++) {
      const colunas = colunasPorNome(linhas[indice] ?? []);
      if (nome in colunas) return { indice, colunas, idColuna: colunas[nome] };
    }
  }
  return undefined;
}

function letraParaIndice(letras) {
  let indice = 0;
  for (const letra of letras.toUpperCase()) indice = indice * 26 + (letra.charCodeAt(0) - 64);
  return indice - 1;
}

function listarColunas(cabecalho) {
  const nomes = cabecalho.map((celula) => textoDaCelula(celula)).filter((nome) => nome !== '');
  return nomes.length > 0 ? nomes.join(', ') : 'nenhuma';
}

/** Acha a coluna da quantidade comprada: pelo nome, pela letra ou pelo número (a partir de 1), ou pelos nomes de sempre. */
function resolverColunaDaQuantidade(cabecalho, colunas, opcao) {
  const nomeDaColuna = (indice) => textoDaCelula(cabecalho[indice]) || `coluna ${indice + 1}`;
  if (opcao !== undefined) {
    const chave = normalizar(opcao);
    if (chave in colunas) return { indice: colunas[chave], nome: nomeDaColuna(colunas[chave]) };
    const indice = /^[A-Za-z]{1,3}$/.test(opcao) ? letraParaIndice(opcao) : /^\d+$/.test(opcao) ? Number(opcao) - 1 : -1;
    if (indice >= 0 && indice < cabecalho.length) return { indice, nome: nomeDaColuna(indice) };
    throw new ErroDeUso(`A lista manual não tem a coluna "${opcao}". Colunas encontradas: ${listarColunas(cabecalho)}.`);
  }
  const candidatas = Object.entries(colunas).filter(([chave]) => NOMES_DA_QUANTIDADE.has(chave));
  if (candidatas.length === 1) {
    const indice = candidatas[0][1];
    return { indice, nome: nomeDaColuna(indice) };
  }
  const motivo =
    candidatas.length === 0
      ? 'Não achei uma coluna com o nome de sempre (Un, Unidades, Qtd, Comprar, Pedido).'
      : `Achei mais de uma coluna que pode ser a da quantidade (${candidatas.map(([, indice]) => nomeDaColuna(indice)).join(', ')}).`;
  throw new ErroDeUso(
    `${motivo} Use --coluna com o nome ou a letra da coluna da quantidade comprada. Colunas encontradas: ${listarColunas(cabecalho)}.`,
  );
}

function lerListaManual(abas, nomeArquivo, { aba, coluna }) {
  const nomes = abas.map((candidata) => normalizar(candidata.sheet));
  if (nomes.includes('LISTA') && nomes.includes('DETALHE')) {
    throw new ErroDeUso(
      `"${nomeArquivo}" parece uma lista baixada do app (tem as abas Lista e Detalhe), e não a lista manual do comprador. ` +
        'Informe primeiro a lista do app e depois a lista manual.',
    );
  }
  let candidatas = abas;
  if (aba !== undefined) {
    candidatas = abas.filter((planilha) => normalizar(planilha.sheet) === normalizar(aba));
    if (candidatas.length === 0) throw new ErroDeUso(`A lista manual não tem a aba "${aba}". Abas encontradas: ${nomesDasAbas(abas)}.`);
  }
  for (const planilha of candidatas) {
    const cabecalho = acharCabecalho(planilha.data);
    if (cabecalho) return lerAbaManual(planilha, cabecalho, coluna, nomeArquivo);
  }
  throw new ErroDeUso(
    `Não achei a coluna "ID produto" na lista manual "${nomeArquivo}" (procurei nas primeiras ${LINHAS_PARA_ACHAR_O_CABECALHO} linhas ` +
      `${aba === undefined ? 'de cada aba' : `da aba "${aba}"`}). Abas encontradas: ${nomesDasAbas(abas)}.`,
  );
}

function lerAbaManual(planilha, { indice: linhaDoCabecalho, colunas, idColuna }, opcaoDaColuna, nomeArquivo) {
  const cabecalho = planilha.data[linhaDoCabecalho];
  const colunaDoPreco = colunas['PRECO'] ?? colunas['PRECO DE VENDA'] ?? colunas['PRECO VENDA'];
  if (colunaDoPreco === undefined) {
    throw new ErroDeUso(
      `A lista manual "${nomeArquivo}" precisa da coluna "Preço" (preço de venda) para calcular o total. Colunas encontradas: ${listarColunas(cabecalho)}.`,
    );
  }
  const colunaDaDescricao = colunas['DESCRICAO PRODUTO'] ?? colunas['DESCRICAO'] ?? colunas['PRODUTO'];
  const { indice: colunaDaQuantidade, nome: nomeDaColuna } = resolverColunaDaQuantidade(cabecalho, colunas, opcaoDaColuna);

  const itens = new Map();
  const repetidos = new Set();
  const naoNumericos = [];
  for (const linha of planilha.data.slice(linhaDoCabecalho + 1)) {
    const id = idDaCelula(linha[idColuna]);
    if (id === '') continue;
    const bruto = linha[colunaDaQuantidade];
    let quantidade = lerNumero(bruto);
    if (quantidade === null) quantidade = 0;
    else if (Number.isNaN(quantidade) || quantidade < 0) {
      naoNumericos.push({ id, valor: textoDaCelula(bruto) });
      quantidade = 0;
    }
    const preco = lerNumero(linha[colunaDoPreco]);
    const existente = itens.get(id);
    if (existente) {
      repetidos.add(id);
      existente.quantidade += quantidade;
      if (existente.preco === null && Number.isFinite(preco)) existente.preco = preco;
      continue;
    }
    itens.set(id, {
      id,
      produto: colunaDaDescricao === undefined ? '' : textoDaCelula(linha[colunaDaDescricao]),
      quantidade,
      preco: Number.isFinite(preco) ? preco : null,
    });
  }
  return { itens, nomeDaAba: planilha.sheet, nomeDaColuna, repetidos: [...repetidos], naoNumericos };
}

// ---------- A comparação ----------

function situacaoDe(sugerido, comprado, embalagem) {
  const diferenca = sugerido - comprado;
  if (diferenca === 0) return 'igual';
  return Math.abs(diferenca) <= embalagem ? 'ate_uma_embalagem' : 'fora';
}

function percentualDe(parte, todo) {
  return todo === 0 ? null : (100 * parte) / todo;
}

function listaDeIds(ids, limite = 10) {
  const mostrados = ids.slice(0, limite).join(', ');
  return ids.length > limite ? `${mostrados} e mais ${ids.length - limite}` : mostrados;
}

function comparar(app, manual, { percentualCompra }, nomes, avisosDeLocal) {
  const avisos = [...avisosDeLocal];
  if (app.editados > 0) {
    avisos.push(
      `${app.editados} ${app.editados === 1 ? 'item foi editado' : 'itens foram editados'} no app (Revisado diferente de Sugerido): ` +
        'a comparação usa a quantidade Sugerida, mas o TOTAL PREVISTO do arquivo já traz as edições.',
    );
  }
  if (manual.repetidos.length > 0) {
    avisos.push(`ID repetido na lista manual: ${listaDeIds(manual.repetidos)} (as quantidades foram somadas).`);
  }
  if (manual.naoNumericos.length > 0) {
    const exemplos = manual.naoNumericos.slice(0, 5).map(({ id, valor }) => `${id} = "${valor}"`);
    const resto = manual.naoNumericos.length - exemplos.length;
    avisos.push(
      `Valores que não são quantidade na coluna "${manual.nomeDaColuna}", tratados como 0: ${exemplos.join('; ')}${resto > 0 ? ` e mais ${resto}` : ''}.`,
    );
  }

  const linhas = [];
  for (const id of new Set([...app.itens.keys(), ...manual.itens.keys()])) {
    const doApp = app.itens.get(id);
    const manualmente = manual.itens.get(id);
    const sugerido = doApp?.sugerido ?? 0;
    const comprado = manualmente?.quantidade ?? 0;
    if (sugerido <= 0 && comprado <= 0) continue;
    const embalagem = doApp?.embalagem ?? 1;
    linhas.push({
      id,
      produto: doApp?.produto || manualmente?.produto || '',
      sugerido,
      comprado,
      embalagem,
      diferenca: sugerido - comprado,
      situacao: situacaoDe(sugerido, comprado, embalagem),
    });
  }
  linhas.sort((a, b) => compararIds(a.id, b.id));

  const sugeridos = linhas.filter((linha) => linha.sugerido > 0);
  const iguais = sugeridos.filter((linha) => linha.situacao === 'igual').length;
  const ateUmaEmbalagem = sugeridos.filter((linha) => linha.situacao === 'ate_uma_embalagem').length;
  const aceitos = iguais + ateUmaEmbalagem;
  const percentualAceito = percentualDe(aceitos, sugeridos.length);
  const aceitosEmTodos = linhas.filter((linha) => linha.situacao !== 'fora').length;

  const totalManual = [...manual.itens.values()].reduce(
    (soma, item) => (item.quantidade > 0 && item.preco !== null ? soma + item.quantidade * item.preco * (1 - percentualCompra) : soma),
    0,
  );
  const semPreco = [...manual.itens.values()].filter((item) => item.quantidade > 0 && item.preco === null).map((item) => item.id);
  if (semPreco.length > 0) {
    avisos.push(`Itens comprados sem preço na lista manual, que ficaram fora do total manual: ${listaDeIds(semPreco)}.`);
  }
  const diferencaPercentual = totalManual > 0 ? ((app.total - totalManual) / totalManual) * 100 : null;

  return {
    arquivoDoApp: nomes.app,
    arquivoManual: nomes.manual,
    abaManual: manual.nomeDaAba,
    colunaDaQuantidade: manual.nomeDaColuna,
    percentualCompra,
    itensComprados: [...manual.itens.values()].filter((item) => item.quantidade > 0).length,
    quantidades: {
      sugeridos: sugeridos.length,
      iguais,
      ateUmaEmbalagem,
      aceitos,
      percentualAceito,
      metaPercentual: META_ACEITOS,
      atingiuMeta: percentualAceito !== null && percentualAceito >= META_ACEITOS,
      todosOsItens: { total: linhas.length, aceitos: aceitosEmTodos, percentualAceito: percentualDe(aceitosEmTodos, linhas.length) },
    },
    total: {
      app: app.total,
      manual: totalManual,
      diferencaPercentual,
      limitePercentual: LIMITE_DO_TOTAL,
      atingiuMeta: diferencaPercentual !== null && Math.abs(diferencaPercentual) <= LIMITE_DO_TOTAL,
    },
    foraDaTolerancia: sugeridos
      .filter((linha) => linha.situacao === 'fora')
      .sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca) || compararIds(a.id, b.id)),
    compradosSemSugestao: linhas.filter((linha) => linha.sugerido <= 0 && linha.comprado > 0),
    sugeridosNaoComprados: linhas.filter((linha) => linha.sugerido > 0 && linha.comprado <= 0),
    // D-07: o comprador compra em caixas de 6 ou 12 e o app comprou por unidade. Vale conferir e registrar a embalagem.
    multiplosPorUnidade: linhas
      .filter((linha) => linha.sugerido > 0 && linha.embalagem === 1 && linha.comprado >= 6 && linha.comprado % 6 === 0)
      .map((linha) => ({ ...linha, multiplo: linha.comprado % 12 === 0 ? 12 : 6 })),
    avisos,
  };
}

// ---------- O relatório em texto ----------

function cortar(texto, largura) {
  return texto.length > largura ? `${texto.slice(0, largura - 1)}…` : texto;
}

/** Uma lista do relatório: o título com a contagem, as primeiras `max` linhas e quantas ficaram de fora. */
function secao(titulo, itens, max, colunas, nota) {
  if (itens.length === 0) return [];
  const linhas = ['', `${titulo} (${itens.length}):`];
  const largura = (coluna) => Math.max(coluna.titulo.length, ...itens.slice(0, max).map((item) => coluna.valor(item).length));
  const medidas = colunas.map(largura);
  const celula = (coluna, indice, texto) => (coluna.direita ? texto.padStart(medidas[indice]) : texto.padEnd(medidas[indice]));
  linhas.push(`  ${colunas.map((coluna, indice) => celula(coluna, indice, coluna.titulo)).join('  ')}`);
  for (const item of itens.slice(0, max)) {
    linhas.push(`  ${colunas.map((coluna, indice) => celula(coluna, indice, coluna.valor(item))).join('  ')}`);
  }
  if (itens.length > max) {
    const restantes = itens.length - max;
    linhas.push(`  ... e mais ${restantes} ${restantes === 1 ? 'item' : 'itens'} (use --max para ver mais)`);
  }
  if (nota) linhas.push(`  ${nota}`);
  return linhas;
}

const COLUNA_ID = { titulo: 'ID', valor: (item) => item.id };
const COLUNA_PRODUTO = { titulo: 'Produto', valor: (item) => cortar(item.produto, 36) };
const COLUNA_APP = { titulo: 'App', valor: (item) => formatarNumero(item.sugerido), direita: true };
const COLUNA_MANUAL = { titulo: 'Manual', valor: (item) => formatarNumero(item.comprado), direita: true };
const COLUNA_EMBALAGEM = { titulo: 'Emb.', valor: (item) => formatarNumero(item.embalagem), direita: true };
const COLUNA_DIFERENCA = { titulo: 'App − manual', valor: (item) => `${item.diferenca > 0 ? '+' : ''}${formatarNumero(item.diferenca)}`, direita: true };

function montarTexto(r, max) {
  const q = r.quantidades;
  const t = r.total;
  const saida = [
    'Comparação da lista do app com a lista manual (SC-005)',
    '',
    `  Lista do app:     ${r.arquivoDoApp} (${formatarNumero(q.sugeridos)} itens sugeridos)`,
    `  Lista manual:     ${r.arquivoManual}, aba "${r.abaManual}", coluna "${r.colunaDaQuantidade}" (${formatarNumero(r.itensComprados)} itens comprados)`,
    `  Preço de compra:  preço de venda − ${formatarNumero(Math.round(r.percentualCompra * 1000) / 10, Number.isInteger(Math.round(r.percentualCompra * 1000) / 10) ? 0 : 1)}%`,
    '',
    `Quantidades (meta: pelo menos ${q.metaPercentual}% iguais ou a até 1 embalagem da lista manual)`,
  ];
  if (q.sugeridos === 0) {
    saida.push('  O app não sugeriu nenhum item.');
  } else {
    saida.push(
      `  Iguais à lista manual:        ${formatarNumero(q.iguais)}`,
      `  A até 1 embalagem da manual:  ${formatarNumero(q.ateUmaEmbalagem)}`,
      `  Aceitos:                      ${q.aceitos} de ${q.sugeridos} = ${formatarPercentual(q.percentualAceito)}  ` +
        (q.atingiuMeta ? `atingiu a meta de ${q.metaPercentual}%` : `abaixo da meta de ${q.metaPercentual}%`),
      `  Contando também o que o comprador comprou e o app não sugeriu: ${q.todosOsItens.aceitos} de ${q.todosOsItens.total} = ${formatarPercentual(q.todosOsItens.percentualAceito)}`,
    );
  }
  saida.push('', `Total (meta: dentro de ±${t.limitePercentual}% do total da lista manual)`);
  saida.push(`  TOTAL PREVISTO do app:  ${formatarReais(t.app)}`);
  saida.push(`  Total da lista manual:  ${formatarReais(t.manual)}`);
  saida.push(
    t.diferencaPercentual === null
      ? '  Diferença:              não dá para calcular, porque o total da lista manual é zero'
      : `  Diferença:              ${formatarDiferenca(t.diferencaPercentual)}  ` +
          (t.atingiuMeta ? `dentro da meta de ±${t.limitePercentual}%` : `fora da meta de ±${t.limitePercentual}%`),
  );

  saida.push(
    ...secao('Itens sugeridos pelo app que ficaram fora da tolerância', r.foraDaTolerancia, max, [
      COLUNA_ID,
      COLUNA_PRODUTO,
      COLUNA_APP,
      COLUNA_MANUAL,
      COLUNA_EMBALAGEM,
      COLUNA_DIFERENCA,
    ]),
    ...secao('Itens que o comprador comprou e o app não sugeriu', r.compradosSemSugestao, max, [COLUNA_ID, COLUNA_PRODUTO, COLUNA_MANUAL]),
    ...secao('Itens que o app sugeriu e o comprador não comprou', r.sugeridosNaoComprados, max, [COLUNA_ID, COLUNA_PRODUTO, COLUNA_APP, COLUNA_EMBALAGEM]),
    ...secao(
      'Itens em que a lista manual usa múltiplos de 6 ou 12 e o app comprou por unidade',
      r.multiplosPorUnidade,
      max,
      [COLUNA_ID, COLUNA_PRODUTO, COLUNA_APP, COLUNA_MANUAL, { titulo: 'Múltiplo de', valor: (item) => String(item.multiplo), direita: true }],
      'Se forem caixas fechadas, registre a embalagem em Configurações > Registros por produto: o app passa a comprar por embalagem (D-07).',
    ),
  );
  if (r.avisos.length > 0) saida.push('', 'Avisos:', ...r.avisos.map((aviso) => `  - ${aviso}`));
  return saida.join('\n');
}

// ---------- Execução ----------

async function executar(argv) {
  const opcoes = lerArgumentos(argv);
  if (opcoes.ajuda) {
    console.log(AJUDA);
    return;
  }
  if (opcoes.arquivos.length !== 2) {
    throw new ErroDeUso(`Informe a lista do app e a lista manual.\n${USO}\nPara ver todas as opções: npm run comparar -- --ajuda`);
  }
  const [caminhoDoApp, caminhoManual] = opcoes.arquivos.map((arquivo) => resolve(arquivo));
  const abasDoApp = await abrirPlanilha(caminhoDoApp);
  const abasManual = await abrirPlanilha(caminhoManual);
  const app = lerListaDoApp(abasDoApp, basename(caminhoDoApp));
  const manual = lerListaManual(abasManual, basename(caminhoManual), opcoes);
  const resultado = comparar(
    app,
    manual,
    opcoes,
    { app: basename(caminhoDoApp), manual: basename(caminhoManual) },
    [...avisoDeLocal(caminhoDoApp), ...avisoDeLocal(caminhoManual)],
  );
  console.log(opcoes.json ? JSON.stringify(resultado, null, 2) : montarTexto(resultado, opcoes.max));
}

// Roda só quando chamado direto (npm run comparar), e não quando importado por outro script.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    await executar(process.argv.slice(2));
  } catch (erro) {
    console.error(erro instanceof ErroDeUso ? `Erro: ${erro.message}` : erro);
    process.exitCode = 1;
  }
}
