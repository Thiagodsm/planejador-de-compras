# Data Model: Lista de compras semanal do mini mercado autônomo

**Data**: 2026-12-19 · **Plano**: [plan.md](./plan.md) · **Spec**: [spec.md](./spec.md)

Os nomes dos campos são de referência para a implementação. Os IDs de produto são o texto da coluna "ID produto". As regras citadas (RN, RC, FR, SC) estão na spec.

## 1. Entrada: lida das planilhas a cada geração, nunca salva

### ProdutoPlanograma (relatório de estoque/planograma)

| Campo | Tipo | Coluna de origem | Regras |
|-------|------|------------------|--------|
| id | texto | ID produto | Obrigatório. Espaços nas pontas são removidos. Único no arquivo: se repetir, a geração para com erro indicando as linhas. |
| descricao | texto | Descrição Produto | Obrigatória. Espaços repetidos viram um. |
| categoria | texto | Categoria produto | Vazia ou "Sem Categoria" vira "Sem categoria". Categorias que diferem só em maiúsculas e minúsculas viram uma (FR-006). |
| preco | número ≥ 0 | Preço | Preço de venda. Zero ou vazio manda o item para "Revisar", sem custo (FR-014). |
| par | número ≥ 0 | Nível de par | Usado como teto (RC-04). |
| atual | número | Quant. atual | Inclui o depósito. Negativo é tratado como 0 e sinalizado (research D-08). |
| linha | inteiro | — | Linha da planilha, usada nas mensagens de erro. |

As colunas Seleção, Código Produto, Código de barras, Capacidade mola, Tipo do Produto e Mínimo crítico são ignoradas sem erro (FR-007, RN-14).

### VendaPeriodo (relatório "Total de vendas por produto")

| Campo | Tipo | Coluna de origem | Regras |
|-------|------|------------------|--------|
| id | texto | ID | Obrigatório. Liga a venda ao ProdutoPlanograma (FR-005). |
| vendido | número ≥ 0 | Qtd. vendida | Se o mesmo ID aparecer mais de uma vez, as quantidades são somadas. |
| descricao, categoria | texto | Descrição, Categoria | Usadas só para exibir itens vendidos fora do planograma (RC-08). |

O "Preço de referência" nunca é usado como custo (FR-007). Um produto do planograma sem linha de vendas tem 0 vendas.

### Periodo

| Campo | Tipo | Origem | Regras |
|-------|------|--------|--------|
| inicio, fim | data | informados na tela | Obrigatórios. Fim antes do início dá erro (FR-004). |
| dias | inteiro | calculado | fim − início + 1 (research D-08). Menos de 28 dias gera um aviso. |

### AjusteSemana (vale para uma geração só; FR-030, RN-17)

| Campo | Tipo | Regras |
|-------|------|--------|
| percentuais | mapa categoria → número | Opcional. Cada percentual precisa ser maior que 0. Vazio, zero, negativo ou não numérico gera mensagem, e a lista não é gerada. |

Não é salvo na configuração. Fica registrado na ListaCompras gerada.

## 2. Configuração do comprador: salva no aparelho e exportável (FR-026)

### Parametros (FR-025)

| Campo | Padrão | Regra |
|-------|--------|-------|
| percentualCompra | 0,33 | RN-01. Entre 0 e 1. |
| gatilhoSemanas | 1,5 | RN-15 |
| coberturaSemanas | 3 | RN-15 |
| estoqueAltoSemanas (N) | 8 | RC-07, SC-009 |
| limiteGiroBaixo | 1 venda por semana | RN-12 |
| limiteCaro | R$ 20 | RN-12 |
| semanasGiroBaixo | 4 | RN-12, RN-16 |

Todos os valores precisam ser maiores que 0. Os pontos de pedido do giro baixo não são parâmetros: 1 unidade para o item caro (RN-10, RN-12) e 2 para o barato (RN-16).

### RegistroProduto (por ID; FR-024, FR-029)

| Campo | Tipo | Regras |
|-------|------|--------|
| produtoId | texto | — |
| embalagem | inteiro ≥ 1, opcional | Vale no lugar do padrão da RN-08. |
| reposicaoSemanas | número > 0, opcional | RN-18. |
| canal | `fornecedor`, `distribuidor` ou `atacadista`, opcional | US6. |

O registro de um produto que sai do planograma continua guardado e volta a valer se o produto voltar.

### DecisaoGrupo (FR-020)

| Campo | Tipo | Regras |
|-------|------|--------|
| id | texto | — |
| tipo | `mesmo_produto`, `similar` ou `nao_relacionado` | — |
| membros | lista de produtoId | Pelo menos 2. |
| principal | produtoId | Obrigatório em `mesmo_produto`, e precisa ser membro. Não se aplica aos outros tipos. |
| decididoEm | data | — |

Invariantes:
- um produto está em no máximo um grupo de `mesmo_produto` ou `similar`; um produto novo de uma família já agrupada entra no grupo existente;
- `nao_relacionado` só registra a decisão, para o candidato não voltar a ser perguntado;
- o principal de um grupo de `mesmo_produto` não pode estar inativo.

### ProdutoInativo (FR-020, FR-021)

| Campo | Tipo |
|-------|------|
| produtoId | texto |
| decididoEm | data |

O tipo "inativo" da spec (FR-020) é registrado por produto, e não por grupo: num grupo, só o código morto fica inativo. A marcação é feita na decisão de um candidato a grupo ou a partir de "Revisar" (código morto). Um produto inativo nunca recebe sugestão.

### UltimaLista (RC-11, FR-023)

| Campo | Tipo |
|-------|------|
| geradaEm | data |
| itens | lista de { produtoId, descricao, quantidade } |

Guarda só os itens com quantidade maior que 0 e é substituída sempre que o comprador baixa uma lista nova. Também pode ser carregada de um arquivo de lista anterior, pela aba "Detalhe", que traz o ID do produto. Nesse caso, entram só as linhas com "Revisado" maior que 0.

### ConfiguracaoComprador (raiz salva e exportada)

| Campo | Tipo |
|-------|------|
| versao | inteiro (1) |
| parametros | Parametros |
| registros | lista de RegistroProduto |
| grupos | lista de DecisaoGrupo |
| inativos | lista de ProdutoInativo |
| candidatosVistos | lista de chaves "idA|idB" |
| ultimaLista | UltimaLista, opcional |
| ultimoBackupEm | data, opcional |

`candidatosVistos` guarda os candidatos a grupo que o comprador já viu (FR-022). A chave de um par é "idA|idB", com o menor ID primeiro, e o par é o mesmo em qualquer ordem. A cada geração, o app acrescenta os candidatos que mostrou. Na semana seguinte, só os pares que não estão na lista aparecem destacados como novos.

O formato do arquivo e as regras de importação estão em [contracts/configuracao.md](./contracts/configuracao.md).

## 3. Resultado: calculado a cada geração

### ItemLista (sugestão de compra)

| Campo | Tipo | Regras |
|-------|------|--------|
| produtoId | texto | No caso de grupo de mesmo produto, é o principal. |
| descricao, categoria, canal | texto | Do principal. O canal é opcional (US6). |
| vendaSemanal | número | Soma do grupo, quando houver (RC-01). |
| vendaConsiderada | número | Com o ajuste da semana (RN-17). |
| atual | número | Soma do grupo. |
| par | número | Do principal. |
| embalagem | inteiro | Registro do produto, senão padrão da RN-08, senão 1. |
| regraAplicada | `RN-15`, `RN-12`, `RN-16` ou `incluido` | — |
| quantidadeSugerida | inteiro ≥ 0 | — |
| quantidadeRevisada | inteiro ≥ 0 | Começa igual à sugerida. Zero tira o item da lista (RN-03). |
| precoCompra | número | RN-01, sem arredondar. |
| total | número | RN-02 = quantidadeRevisada × precoCompra. |
| motivo | texto | Ex.: "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)". |
| prioridade | booleano | Vende e está zerado (RC-06). |
| similares | lista de { produtoId, descricao, vendido, vendeMais, vendeIgual } | RN-19. Os outros produtos do grupo de similares que estão no relatório de estoque e não são inativos, tenham ou não sugestão. |
| aguardandoConfirmacao | booleano | Possível item não lançado (RC-11). Fica fora da lista e do arquivo até o comprador confirmar. |
| listaAnteriorEm | data, opcional | Só nos itens que aguardam confirmação: a data da lista anterior em que o produto estava. |
| origem | `sugerido` ou `incluido` | `incluido` quando o comprador acrescenta o produto (FR-015). |

### ItemRevisar

| Campo | Tipo | Regras |
|-------|------|--------|
| produtoId | texto, opcional | Um produto vendido fora do planograma pode não ter cadastro. |
| descricao | texto | — |
| alerta | ver lista abaixo | — |
| motivo | texto | Em linguagem simples. |
| par | dois produtoId, opcional | Só nos candidatos a grupo (`candidato_grupo`): os dois produtos do par. A descrição fica "A × B". |

Tipos de alerta:
- `codigo_morto`: atual 0 e nenhuma venda (RC-05);
- `fora_do_planograma`: vendido, mas ausente do relatório de estoque (RC-08);
- `estoque_alto`: mais de N semanas de cobertura (RC-07);
- `sem_preco`: preço zerado ou vazio (FR-014);
- `possivel_nao_lancado`: estava na lista anterior e continua zerado (RC-11);
- `candidato_grupo`: possível duplicado ou similar (FR-019);
- `quantidade_negativa`: estoque negativo no sistema (research D-08).

### ListaCompras

| Campo | Tipo |
|-------|------|
| data | data da geração |
| periodo | Periodo |
| ajusteSemana | AjusteSemana, opcional |
| itens | ItemLista com quantidadeRevisada > 0 e sem confirmação pendente |
| subtotais | por categoria, da semana inteira |
| blocosCanal | só quando algum item da lista tem canal (US6): um `BlocoCanal` por canal que tem itens, na ordem "Pedido a fornecedores", "Distribuidor de bebidas", "Atacadista" e "Canal a definir". Cada bloco traz o título, o subtotal do canal e o subtotal por categoria dentro dele. Quem não tem canal registrado fica em "Canal a definir". |
| totalPrevisto | soma dos totais dos itens |
| revisar | lista de ItemRevisar |
| candidatos | lista de CandidatoGrupo |

### CandidatoGrupo (FR-019, FR-022)

| Campo | Tipo | Regras |
|-------|------|--------|
| a, b | produtoId | O par, com o menor ID em `a`. Da mesma categoria. |
| motivo | `descricao_identica`, `codigo_promocional`, `variacao_gramatura`, `nome_contido` ou `marca_similar` | [research.md](./research.md), D-09. |
| texto | texto | O motivo em linguagem simples, como "nome contido no outro, com gramatura diferente". |
| ativosNosDois | booleano | Os dois códigos têm venda ou estoque. Esses pares aparecem primeiro. |
| novo | booleano | O par não está em `candidatosVistos`. |

Um candidato é só uma sugestão. O sistema nunca agrupa produtos sem a decisão do comprador.

## 4. Relacionamentos

- ProdutoPlanograma 1 — 0..1 VendaPeriodo, pelo ID. Sem linha de vendas, o produto tem 0 vendas.
- ProdutoPlanograma 1 — 0..1 RegistroProduto.
- ProdutoPlanograma N — 0..1 DecisaoGrupo do tipo `mesmo_produto` ou `similar`.
- ListaCompras 1 — N ItemLista e 1 — N ItemRevisar.
- ConfiguracaoComprador 1 — 1 Parametros e 1 — N RegistroProduto, DecisaoGrupo e ProdutoInativo; 1 — 0..1 UltimaLista; 1 — N candidatos já vistos.

## 5. Estados

- **Candidato a grupo**: é calculado a cada geração. Com a decisão do comprador, vira uma DecisaoGrupo ou um ProdutoInativo. A decisão pode ser desfeita em Configurações.
- **Item da lista**: sugerido → revisado (quantidade alterada; removido = 0) → incluído no arquivo baixado.
- **Possível item não lançado**: aguardando confirmação → confirmado ("Incluir mesmo assim", entra na lista) ou descartado ("Não incluir", fica fora). A confirmação vale só para a lista em revisão: na semana seguinte a pergunta volta, se o produto continuar zerado e na lista anterior.
- **Lista**: gerada → em revisão → baixada. Ao baixar, vira a UltimaLista. Registros e decisões feitos durante a revisão são salvos na hora.
