// Gera as planilhas de exemplo, 100% fictícias, usadas nos testes e no quickstart, e as de 1.000 produtos do teste de desempenho.
// Uso: npm run fixtures
//
// Os resultados esperados (lista-esperada.json) foram escritos à mão a partir da spec,
// e NÃO são gerados por este script nem pelo app (research D-11).
// Nenhum dado real do comprador entra aqui.

import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import writeXlsxFile from 'write-excel-file/node';

const aqui = dirname(fileURLToPath(import.meta.url));
const pastaErros = join(aqui, 'erros');

const COLUNAS_ESTOQUE = [
  'Seleção',
  'ID produto',
  'Código Produto',
  'Descrição Produto',
  'Categoria produto',
  'Preço',
  'Código de barras',
  'Capacidade mola',
  'Mínimo crítico',
  'Nível de par',
  'Quant. atual',
  'Tipo do Produto',
];

const COLUNAS_VENDAS = [
  'ID',
  'Código',
  'Descrição',
  'Categoria',
  'Preço de referência',
  'Preço médio',
  'Qtd. vendida',
  'Valor Vendido',
];

// id, descrição, categoria, preço, par, atual, vendido no período (10/10/2026 a 18/12/2026, 70 dias).
// Alguns valores são escritos de forma "suja" de propósito (ver comentários).
export const PRODUTOS = [
  [1001, 'REFRIG. MARCAF COLA LATA 350ML', 'Bebidas', 4.99, 60, 23, 175],
  [1002, 'REFRIG. MARCAF GUARANA LATA 350ML', 'Bebidas', 4.99, 60, 15, 175],
  [1003, 'REFRIG. MARCAF LARANJA LATA 350ML', 'Bebidas', 4.99, 60, 30, 175],
  [1004, 'REFRIG. MARCAF UVA LATA 350ML', 'Bebidas', '3,99', 20, 5, 40], // preço como texto
  [1005, 'REFRIGERANTE MARCAF COLA 2L', 'Bebidas', 9.99, 30, 5, 50],
  [1006, 'REFRIG. MARCAF COLA ZERO 350ML', 'Bebidas', 4.99, 36, 10, 120],
  [1007, 'REFRIGERANTE MARCAF COLA GARRAFA 200ML', 'Bebidas', 3.5, 24, 2, 60],
  [1008, 'ENERGETICO MARCAM 473ML', 'Bebidas', 12.99, 12, 1, 30],
  [1009, 'AGUA MINERAL MARCAG S/ GAS 1,5L', 'Bebidas', 5.99, 20, 4, 40],
  [1010, 'SUCO MARCAS UVA 1L', 'Bebidas', 8.99, 24, 3, 40],
  [1011, 'CERVEJA  MARCAC  LATA 350ML ', 'Bebidas Alcoólicas', 5.99, 40, 10, 100], // espaços sobrando
  [1012, 'CERVEJA MARCAK PURO MALTE LATA 350ML', 'Bebidas Alcoólicas', 7.99, 6, 1, 10],
  [1013, 'BISCOITO MARCAB RECHEADO 100G', 'Mercearia', 3.49, 10, 3, 40],
  [1014, 'FERMENTO MARCAD 100G', 'mercearia', 8, 10, 2, 5], // categoria em minúsculas
  [1015, 'CANELA EM PO MARCAD 30G', 'Mercearia', 8, 10, 3, 5],
  [1016, 'AZEITE EXTRA VIRGEM MARCAE 500ML', 'Mercearia', 26.99, 4, 1, 2],
  [1017, 'QUEIJO PARMESAO RALADO MARCAQ 200G', 'Mercearia', 22, 6, 1, 7],
  null, // linha em branco no meio do relatório
  [1018, 'PAO DE FORMA MARCAA 400G', 'Mercearia', 9.99, 20, 3, 40],
  [1019, 'PAO DE FORMA MARCAB 400G', 'Mercearia', 9.99, 10, 1, 10],
  [1020, 'CHOCOLATE CROCANTE AO LEITE 41,5G', 'Doces', 4.99, 24, 0, 0],
  [1021, 'CHOCOLATE MARCAX CROCANTE AO LEITE 41,5G', 'Doces', 4.99, 70, 20, 80],
  [1022, 'CREME DENTAL MARCAT TRIPLA ACAO 90G', 'Higiene', 6.99, 9, 0, 10],
  [1023, 'CREME DENTAL MARCAT TRIPLA AÇÃO 90G', 'Higiene', 6.99, 8, 12, 0],
  [1024, 'CHOCOLATE BRANCO MARCAY 80G', 'Doces', 13.5, 17, 8, 20],
  [1025, 'CHOC MARCAY 80G BRANCO 20% GRATIS', 'Doces', 13.5, 17, 0, 0],
  [1026, 'CHOCOLATE MARCAZ 85G', 'Doces', 13.9, 17, 0, 0],
  [1027, 'CHOCOLATE MARCAZ AO LEITE 80G', 'Doces', 13.9, 17, 0, 44],
  [1028, 'SABONETE MARCAH 90G', 'Higiene', 2.99, 10, 20, 20], // Mínimo crítico 15: não entra na decisão
  [1029, 'LEITE INTEGRAL MARCAL 1L', 'Frios e Laticínios', 5.49, 40, 0, 110],
  [1030, 'DETERGENTE MARCAN 500ML', '', 2.49, 12, 2, 30], // categoria vazia
  [1031, 'ESPONJA MARCAO', 'Sem Categoria', 1.99, 10, 1, 20],
  [1032, 'PRODUTO SEM PRECO MARCAP', 'Mercearia', null, 10, 0, 30], // preço vazio
  [1033, 'PRODUTO NEGATIVO MARCAR', 'Mercearia', 4, 12, -2, 30], // estoque negativo
  [1034, 'PRODUTO PARADO MARCAU', 'Mercearia', 5, 6, 5, 0],
];

// Vendido só no relatório de vendas, fora do planograma.
export const FORA_DO_PLANOGRAMA = [[9001, 'SALGADINHO MARCAV 50G', 'Salgadinhos', 3, 15]];

function minimoCritico(id) {
  return id === 1028 ? 15 : 5;
}

function linhaEstoque(produto) {
  const [id, descricao, categoria, preco, par, atual] = produto;
  return [
    0,
    id,
    100000 + id,
    descricao,
    categoria === '' ? null : categoria,
    preco,
    7890000000000 + id,
    0,
    minimoCritico(id),
    par,
    atual,
    'Público',
  ];
}

export function montarEstoque() {
  const linhas = [COLUNAS_ESTOQUE];
  for (const produto of PRODUTOS) {
    linhas.push(produto === null ? COLUNAS_ESTOQUE.map(() => null) : linhaEstoque(produto));
  }
  return linhas;
}

function arredondar(valor) {
  return Math.round(valor * 100) / 100;
}

function precoNumerico(preco) {
  if (typeof preco === 'string') return Number(preco.replace(',', '.'));
  return preco ?? 0;
}

export function montarVendas() {
  const linhas = [COLUNAS_VENDAS];
  for (const produto of PRODUTOS) {
    if (produto === null) continue;
    const [id, descricao, categoria, preco, , , vendido] = produto;
    if (vendido === 0) continue;
    const base = precoNumerico(preco);
    const partes = id === 1001 ? [100, 75] : [vendido]; // a 1001 vem em duas linhas e as quantidades se somam
    for (const parte of partes) {
      linhas.push([id, 100000 + id, descricao.trim(), categoria === '' ? null : categoria, 1, base, parte, arredondar(parte * base)]);
    }
  }
  for (const [id, descricao, categoria, preco, vendido] of FORA_DO_PLANOGRAMA) {
    linhas.push([id, 100000 + id, descricao, categoria, 1, preco, vendido, arredondar(vendido * preco)]);
  }
  return linhas;
}

// ---------- 1.000 produtos fictícios, para o teste de desempenho (SC-010) ----------

/** Gerador pseudoaleatório com semente fixa (mulberry32): o mesmo arquivo sai em toda geração. */
function aleatorio(semente) {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Famílias de produtos fictícios: a categoria, o que se vende nela e as faixas de preço e de par.
const FAMILIAS = [
  { categoria: 'Bebidas', tipos: ['REFRIG.', 'SUCO', 'AGUA MINERAL', 'CHA GELADO', 'ENERGETICO'], variedades: ['COLA', 'LARANJA', 'UVA', 'LIMAO', 'GUARANA', 'PESSEGO', 'MARACUJA'], tamanhos: ['350ML', '600ML', '1L', '1,5L', '2L'], preco: [2.5, 14], par: [12, 72] },
  { categoria: 'Bebidas Alcoólicas', tipos: ['CERVEJA', 'VINHO', 'DESTILADO'], variedades: ['PURO MALTE', 'LAGER', 'TINTO', 'BRANCO', 'GIN'], tamanhos: ['269ML', '350ML', '473ML', '750ML'], preco: [4, 60], par: [6, 48] },
  { categoria: 'Mercearia', tipos: ['ARROZ', 'FEIJAO', 'MACARRAO', 'BISCOITO', 'AZEITE', 'MOLHO', 'CAFE', 'ACUCAR'], variedades: ['TRADICIONAL', 'INTEGRAL', 'RECHEADO', 'TOMATE', 'EXTRA FORTE', 'SACHE'], tamanhos: ['100G', '200G', '500G', '1KG', '5KG'], preco: [2, 40], par: [6, 40] },
  { categoria: 'Doces', tipos: ['CHOCOLATE', 'BOMBOM', 'BALA', 'PIRULITO', 'BARRA DE CEREAL'], variedades: ['AO LEITE', 'AMARGO', 'BRANCO', 'MORANGO', 'CROCANTE'], tamanhos: ['20G', '41,5G', '80G', '150G'], preco: [1.5, 18], par: [12, 80] },
  { categoria: 'Salgadinhos', tipos: ['SALGADINHO', 'AMENDOIM', 'BATATA FRITA', 'PIPOCA'], variedades: ['QUEIJO', 'CHURRASCO', 'CEBOLA', 'SALGADA', 'PIMENTA'], tamanhos: ['35G', '50G', '90G', '140G'], preco: [2, 12], par: [10, 60] },
  { categoria: 'Higiene', tipos: ['SABONETE', 'CREME DENTAL', 'SHAMPOO', 'DESODORANTE', 'ABSORVENTE'], variedades: ['NEUTRO', 'TRIPLA ACAO', 'HIDRATANTE', 'ERVAS', 'SUAVE'], tamanhos: ['90G', '180ML', '350ML', '150ML'], preco: [2, 30], par: [6, 36] },
  { categoria: 'Limpeza', tipos: ['DETERGENTE', 'SABAO EM PO', 'AMACIANTE', 'DESINFETANTE', 'ESPONJA'], variedades: ['NEUTRO', 'LAVANDA', 'LIMAO', 'CAMPESTRE', 'MULTIUSO'], tamanhos: ['500ML', '1L', '2L', '800G'], preco: [1.5, 28], par: [6, 30] },
  { categoria: 'Frios e Laticínios', tipos: ['LEITE', 'IOGURTE', 'QUEIJO', 'PRESUNTO', 'MANTEIGA'], variedades: ['INTEGRAL', 'DESNATADO', 'NATURAL', 'MORANGO', 'LIGHT'], tamanhos: ['170G', '200G', '500G', '1L'], preco: [3, 35], par: [10, 50] },
  { categoria: 'Padaria', tipos: ['PAO DE FORMA', 'BOLO', 'TORRADA', 'PAO DE QUEIJO'], variedades: ['TRADICIONAL', 'INTEGRAL', 'CENOURA', 'MULTIGRAOS'], tamanhos: ['300G', '400G', '500G'], preco: [4, 22], par: [6, 24] },
  { categoria: 'Congelados', tipos: ['PIZZA', 'LASANHA', 'HAMBURGUER', 'SORVETE', 'NUGGETS'], variedades: ['QUEIJO', 'CALABRESA', 'FRANGO', 'CHOCOLATE', 'BOLONHESA'], tamanhos: ['300G', '450G', '1L', '600G'], preco: [8, 45], par: [4, 20] },
];
const MARCAS = Array.from({ length: 24 }, (_, i) => `MARCA${String.fromCharCode(65 + i)}`);
const VARIACOES = ['PROMO', 'C/ BRINDE', 'EMBALAGEM ECONOMICA', 'LEVE MAIS'];

/** Os 1.000 produtos fictícios, no mesmo formato de PRODUTOS: [id, descrição, categoria, preço, par, atual, vendido]. */
export function montarProdutosGrandes() {
  const sorteio = aleatorio(20261220);
  const entre = (minimo, maximo) => minimo + sorteio() * (maximo - minimo);
  const inteiro = (minimo, maximo) => Math.floor(entre(minimo, maximo + 1));
  const escolher = (lista) => lista[Math.floor(sorteio() * lista.length)];
  const vistas = new Set();
  const produtos = [];
  for (let n = 0; n < 1000; n++) {
    const familia = escolher(FAMILIAS);
    const base = `${escolher(familia.tipos)} ${escolher(MARCAS)} ${escolher(familia.variedades)} ${escolher(familia.tamanhos)}`;
    let descricao = base;
    // Uma descrição repetida ganha uma variação, como o "20% GRÁTIS" do sistema de gestão: vira candidato a grupo.
    for (let tentativa = 0; vistas.has(descricao); tentativa++) {
      descricao = `${base} ${tentativa < VARIACOES.length ? VARIACOES[tentativa] : `LOTE ${n}`}`;
    }
    vistas.add(descricao);

    const par = inteiro(familia.par[0], familia.par[1]);
    const sorte = sorteio();
    // Cerca de 8% zerados, 1% negativos e 4% acima do par; o resto, entre 0 e o par.
    const atual = sorte < 0.08 ? 0 : sorte < 0.09 ? -inteiro(1, 3) : sorte < 0.13 ? par + inteiro(1, par) : inteiro(0, par);
    const preco = sorteio() < 0.01 ? null : Math.round(entre(familia.preco[0], familia.preco[1]) * 100) / 100;
    const caro = preco !== null && preco > 20;
    const vendido = sorteio() < 0.25 ? 0 : Math.max(1, Math.floor((sorteio() ** 3) * (caro ? 100 : 400)));
    produtos.push([5001 + n, descricao, familia.categoria, preco, par, atual, vendido]);
  }
  return produtos;
}

export function montarEstoqueGrande(produtos = montarProdutosGrandes()) {
  return [COLUNAS_ESTOQUE, ...produtos.map(linhaEstoque)];
}

export function montarVendasGrande(produtos = montarProdutosGrandes()) {
  const sorteio = aleatorio(19122026);
  const linhas = [COLUNAS_VENDAS];
  for (const [id, descricao, categoria, preco, , , vendido] of produtos) {
    if (vendido === 0) continue;
    const base = precoNumerico(preco);
    // Uns 5% vêm em duas linhas, e as quantidades se somam.
    const partes = vendido > 1 && sorteio() < 0.05 ? [Math.ceil(vendido / 2), Math.floor(vendido / 2)] : [vendido];
    for (const parte of partes) linhas.push([id, 100000 + id, descricao, categoria, 1, base, parte, arredondar(parte * base)]);
  }
  // Uns produtos vendidos que não estão no planograma (alerta "fora do planograma").
  for (let n = 0; n < 12; n++) {
    const vendido = 5 + n * 3;
    linhas.push([9001 + n, 109001 + n, `PRODUTO FORA DO PLANOGRAMA ${n + 1}`, 'Salgadinhos', 1, 3, vendido, arredondar(vendido * 3)]);
  }
  return linhas;
}

async function gravar(caminho, nomeAba, linhas) {
  await writeXlsxFile([{ sheet: nomeAba, data: linhas }]).toFile(caminho);
}

async function gerarErros(estoque) {
  await mkdir(pastaErros, { recursive: true });

  // Sem a coluna "Nível de par".
  const semPar = COLUNAS_ESTOQUE.indexOf('Nível de par');
  await gravar(
    join(pastaErros, 'estoque-sem-nivel-de-par.xlsx'),
    'Estoque',
    estoque.map((linha) => linha.filter((_, indice) => indice !== semPar)),
  );

  // "abc" na quantidade atual da linha 12.
  const colunaAtual = COLUNAS_ESTOQUE.indexOf('Quant. atual');
  const comTexto = estoque.map((linha) => [...linha]);
  comTexto[11][colunaAtual] = 'abc';
  await gravar(join(pastaErros, 'estoque-texto-na-quantidade.xlsx'), 'Estoque', comTexto);

  // ID 1013 repetido: linhas 14 e 37.
  const repetido = [...estoque, [...estoque[13]]];
  await gravar(join(pastaErros, 'estoque-id-repetido.xlsx'), 'Estoque', repetido);

  // Planilha que não é nem estoque nem vendas.
  await gravar(join(pastaErros, 'planilha-desconhecida.xlsx'), 'Dados', [
    ['Nome', 'Valor'],
    ['Exemplo', 10],
  ]);

  // Só para o teste manual do quickstart: arquivo de trava do Excel e arquivo que não é .xlsx.
  // Os testes automáticos recusam estes dois pelo nome, sem ler o conteúdo.
  await copyFile(join(aqui, 'estoque-exemplo.xlsx'), join(pastaErros, '~$estoque-exemplo.xlsx'));
  await writeFile(join(pastaErros, 'estoque.csv'), 'ID produto;Descrição Produto\n1001;REFRIG. MARCAF COLA LATA 350ML\n', 'utf8');
}

export async function gerarTudo() {
  const estoque = montarEstoque();
  await gravar(join(aqui, 'estoque-exemplo.xlsx'), 'Estoque', estoque);
  await gravar(join(aqui, 'vendas-exemplo.xlsx'), 'Relatório', montarVendas());
  const grandes = montarProdutosGrandes();
  await gravar(join(aqui, 'estoque-1000.xlsx'), 'Estoque', montarEstoqueGrande(grandes));
  await gravar(join(aqui, 'vendas-1000.xlsx'), 'Relatório', montarVendasGrande(grandes));
  await gerarErros(estoque);
  console.log('Planilhas de exemplo (e as de 1.000 produtos) geradas em tests/fixtures/.');
}

// Roda só quando chamado direto (npm run fixtures), e não quando importado por outro script.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await gerarTudo();
}
