// Tipos do modelo de dados (specs/001-lista-compras-semanal/data-model.md).
// Este arquivo não tem lógica além das constantes: as regras ficam nos outros módulos de src/regras/.

// ---------- 1. Entrada: lida das planilhas a cada geração, nunca salva ----------

export interface ProdutoPlanograma {
  /** Obrigatório. Espaços nas pontas são removidos. Único no arquivo. */
  id: string;
  /** Obrigatória. Espaços repetidos viram um. */
  descricao: string;
  /** Vazia ou "Sem Categoria" vira "Sem categoria" (FR-006). */
  categoria: string;
  /** Preço de venda. Zero ou vazio manda o item para "Revisar", sem custo (FR-014). */
  preco: number;
  /** Nível de par. Usado como teto (RC-04). */
  par: number;
  /** Quantidade atual, com o depósito. Negativo é tratado como 0 e sinalizado. */
  atual: number;
  /** Linha da planilha, usada nas mensagens de erro. */
  linha: number;
}

export interface VendaPeriodo {
  id: string;
  /** Se o mesmo ID aparecer mais de uma vez, as quantidades são somadas. */
  vendido: number;
  /** Usadas só para exibir itens vendidos fora do planograma (RC-08). */
  descricao?: string;
  categoria?: string;
}

export interface Periodo {
  /** Data no formato AAAA-MM-DD. */
  inicio: string;
  /** Data no formato AAAA-MM-DD. */
  fim: string;
  /** fim − início + 1. */
  dias: number;
}

/** Vale para uma geração só (FR-030, RN-17). Chave: categoria. Valor: pontos percentuais (30 = +30%). */
export interface AjusteSemana {
  percentuais: Record<string, number>;
}

// ---------- 2. Configuração do comprador: salva no aparelho e exportável ----------

export interface Parametros {
  /** RN-01. Entre 0 e 1. */
  percentualCompra: number;
  /** RN-15, em semanas de venda. */
  gatilhoSemanas: number;
  /** RN-15, em semanas de venda. */
  coberturaSemanas: number;
  /** N: RC-07 e SC-009, em semanas de venda. */
  estoqueAltoSemanas: number;
  /** RN-12: vendas por semana abaixo disso são giro baixo. */
  limiteGiroBaixo: number;
  /** RN-12: preço de venda a partir disso é item caro, em reais. */
  limiteCaro: number;
  /** RN-12 e RN-16, em semanas de venda. */
  semanasGiroBaixo: number;
}

export const PARAMETROS_PADRAO: Readonly<Parametros> = Object.freeze({
  percentualCompra: 0.33,
  gatilhoSemanas: 1.5,
  coberturaSemanas: 3,
  estoqueAltoSemanas: 8,
  limiteGiroBaixo: 1,
  limiteCaro: 20,
  semanasGiroBaixo: 4,
});

/** Pontos de pedido do giro baixo: não são parâmetros (RN-10, RN-12 e RN-16). */
export const PONTO_PEDIDO_ITEM_CARO = 1;
export const PONTO_PEDIDO_ITEM_BARATO = 2;

export type Canal = 'fornecedor' | 'distribuidor' | 'atacadista';

export interface RegistroProduto {
  produtoId: string;
  /** Inteiro ≥ 1. Vale no lugar do padrão da RN-08. */
  embalagem?: number;
  /** Número > 0 (RN-18). */
  reposicaoSemanas?: number;
  canal?: Canal;
}

export type TipoGrupo = 'mesmo_produto' | 'similar' | 'nao_relacionado';

export interface DecisaoGrupo {
  id: string;
  tipo: TipoGrupo;
  /** Pelo menos 2. */
  membros: string[];
  /** Obrigatório em `mesmo_produto`, e precisa ser membro. Não se aplica aos outros tipos. */
  principal?: string;
  /** Data no formato AAAA-MM-DD. */
  decididoEm: string;
}

export interface ProdutoInativo {
  produtoId: string;
  decididoEm: string;
}

export interface ItemUltimaLista {
  produtoId: string;
  descricao: string;
  quantidade: number;
}

export interface UltimaLista {
  /** Data no formato AAAA-MM-DD. */
  geradaEm: string;
  /** Só os itens com quantidade maior que 0. */
  itens: ItemUltimaLista[];
}

export interface ConfiguracaoComprador {
  versao: number;
  parametros: Parametros;
  registros: RegistroProduto[];
  grupos: DecisaoGrupo[];
  inativos: ProdutoInativo[];
  /** Chaves "idA|idB" (menor ID primeiro) dos candidatos a grupo que o comprador já viu (FR-022). */
  candidatosVistos: string[];
  ultimaLista?: UltimaLista;
  ultimoBackupEm?: string;
}

export const VERSAO_CONFIGURACAO = 1;

// ---------- 3. Resultado: calculado a cada geração ----------

export type RegraAplicada = 'RN-15' | 'RN-12' | 'RN-16' | 'incluido';
export type OrigemItem = 'sugerido' | 'incluido';

/** O que explica a marca "passa de N semanas" (SC-009). */
export type CausaCobertura = 'embalagem' | 'minimo_unidade' | 'regra';

export interface SimilarItem {
  produtoId: string;
  descricao: string;
  /** Quantidade vendida no período. */
  vendido: number;
  /** O similar vende mais que este item. */
  vendeMais: boolean;
  /** O similar vende igual a este item. */
  vendeIgual: boolean;
}

export interface ItemLista {
  /** No caso de grupo de mesmo produto, é o principal. */
  produtoId: string;
  descricao: string;
  categoria: string;
  canal?: Canal;
  /** Soma do grupo, quando houver (RC-01). Sem o ajuste da semana. */
  vendaSemanal: number;
  /** Com o ajuste da semana (RN-17). */
  vendaConsiderada: number;
  /** Quantidade vendida no período (soma do grupo). */
  vendido: number;
  /** Soma do grupo. Nunca negativo. */
  atual: number;
  par: number;
  /** Registro do produto, senão padrão da RN-08, senão 1. */
  embalagem: number;
  regraAplicada: RegraAplicada;
  quantidadeSugerida: number;
  /** Começa igual à sugerida. Zero tira o item da lista (RN-03). */
  quantidadeRevisada: number;
  precoVenda: number;
  /** RN-01, sem arredondar. */
  precoCompra: number;
  /** RN-02: quantidadeRevisada × precoCompra. */
  total: number;
  motivo: string;
  /** Vende e está zerado (RC-06). */
  prioridade: boolean;
  /** (atual + quantidade) ÷ venda semanal passa de N (SC-009). */
  coberturaAcimaDeN: boolean;
  causaCobertura?: CausaCobertura;
  /** RN-19. */
  similares: SimilarItem[];
  /** Possível item não lançado (RC-11). Fica fora da lista e do arquivo até o comprador confirmar. */
  aguardandoConfirmacao: boolean;
  /** Data da lista anterior que originou a dúvida (RC-11), AAAA-MM-DD. */
  listaAnteriorEm?: string;
  origem: OrigemItem;
}

export type TipoAlerta =
  | 'codigo_morto'
  | 'fora_do_planograma'
  | 'estoque_alto'
  | 'sem_preco'
  | 'possivel_nao_lancado'
  | 'candidato_grupo'
  | 'quantidade_negativa';

export interface ItemRevisar {
  /** Um produto vendido fora do planograma pode não ter cadastro. */
  produtoId?: string;
  descricao: string;
  alerta: TipoAlerta;
  /** Em linguagem simples. */
  motivo: string;
  /** Só nos candidatos a grupo: os dois produtos do par. */
  par?: [string, string];
}

export type MotivoCandidato =
  | 'descricao_identica'
  | 'codigo_promocional'
  | 'variacao_gramatura'
  | 'nome_contido'
  | 'marca_similar';

export interface CandidatoGrupo {
  a: string;
  b: string;
  motivo: MotivoCandidato;
  /** Texto para a tela, ex.: "nome contido no outro, com gramatura diferente". */
  texto: string;
  /** Os dois códigos têm venda ou estoque. */
  ativosNosDois: boolean;
  /** O par ainda não estava em `candidatosVistos` (FR-022). */
  novo: boolean;
}

export interface SubtotalCategoria {
  categoria: string;
  total: number;
}

export type RotuloCanal = Canal | 'a_definir';

export interface BlocoCanal {
  canal: RotuloCanal;
  titulo: string;
  subtotal: number;
  categorias: SubtotalCategoria[];
}

export interface Totais {
  /** Por categoria, em ordem alfabética. Só entram os itens que contam (quantidade maior que 0). */
  subtotais: SubtotalCategoria[];
  /** Presente só quando algum item tem canal de compra (FR-029). */
  blocosCanal?: BlocoCanal[];
  /** Soma dos totais dos itens, sem arredondar. */
  totalPrevisto: number;
}

export interface ListaCompras extends Totais {
  /** Data da geração, AAAA-MM-DD. */
  data: string;
  periodo: Periodo;
  ajusteSemana?: AjusteSemana;
  parametros: Parametros;
  /**
   * Todos os itens sugeridos ou incluídos, inclusive os que o comprador zerou.
   * Os que contam para a lista são os de `itensNaLista`.
   */
  itens: ItemLista[];
  revisar: ItemRevisar[];
  candidatos: CandidatoGrupo[];
}

// ---------- Motor de regras ----------

export interface EntradaCalculo {
  produtos: ProdutoPlanograma[];
  vendas: VendaPeriodo[];
  periodo: Periodo;
  parametros: Parametros;
  registros: RegistroProduto[];
  grupos: DecisaoGrupo[];
  inativos: ProdutoInativo[];
  candidatosVistos: string[];
  ultimaLista?: UltimaLista;
  ajusteSemana?: AjusteSemana;
  /** Data da geração, AAAA-MM-DD. O motor não lê o relógio. */
  data: string;
}

// ---------- Planilhas ----------

export type CelulaLida = string | number | boolean | Date | null;

export interface AbaLida {
  nome: string;
  /** Linhas da aba. O índice 0 é a linha 1 da planilha. */
  linhas: CelulaLida[][];
}

export interface PlanilhaLida {
  nomeArquivo: string;
  abas: AbaLida[];
}

/** Um arquivo que o comprador enviou na tela Gerar, já lido (ou com o motivo de não ter sido). */
export interface ArquivoEnviado {
  nomeArquivo: string;
  /** Ausente quando o arquivo não foi lido (trava do Excel, outro formato ou arquivo com defeito). */
  planilha?: PlanilhaLida;
  /** Mensagem técnica da biblioteca, quando a leitura falhou. */
  erroLeitura?: string;
}

export type FormatoCelula = 'reais' | 'texto' | 'decimal1';

export interface CelulaEscrita {
  /** O valor da célula. Numa célula com `formula`, é o resultado já calculado (o valor em cache). */
  valor: string | number | null;
  /** Fórmula da célula, sem o "=" no começo (por exemplo "C7*E7"). Só as abas com totais usam. */
  formula?: string;
  negrito?: boolean;
  quebraTexto?: boolean;
  formato?: FormatoCelula;
}

export interface AbaEscrita {
  nome: string;
  /** Largura de cada coluna, em caracteres. */
  larguras: number[];
  /** Quantas linhas do topo ficam fixas ao rolar. */
  congelarLinhas?: number;
  linhas: CelulaEscrita[][];
}

export interface ArquivoPlanilha {
  nomeArquivo: string;
  abas: AbaEscrita[];
}
