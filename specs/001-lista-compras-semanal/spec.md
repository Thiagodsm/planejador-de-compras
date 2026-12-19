# Feature Specification: Lista de compras semanal do mini mercado autônomo

**Feature Branch**: `001-lista-compras-semanal` *(identificador da feature; nenhuma branch foi criada)*

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "Gerar a lista de compras semanal do mini mercado autônomo a partir do relatório de estoque/planograma e do relatório de vendas, reproduzindo as regras validadas pelo comprador e evitando compras duplicadas ou desnecessárias. Descrição completa em `docs/prompt-especificacao.md`."

## Clarifications

### Session 2026-12-19

- As respostas anteriores do negócio foram incorporadas a partir de `docs/prompt-especificacao.md` (seção 15.1): depósito, mercadoria em trânsito, giro baixo, embalagens das bebidas e setor de pedidos.
- Q: Quais são os limites de "giro baixo" e de "relativamente caro", e quanto se pede quando o item caro chega a 1 unidade? → A: giro baixo = menos de 1 venda por semana; caro = preço de venda a partir de R$ 20. Quando o item caro chega a 1 unidade, pede cerca de 4 semanas de venda, com mínimo de 1 unidade.
- Observação do negócio junto com essa resposta: "muitas vezes o valor mínimo vai estar errado, por isso é importante a planilha de histórico". → As decisões usam o histórico de vendas como referência, e os valores mínimos cadastrados no planograma (Mínimo crítico) não entram na decisão (RN-14). Isso resolve a pendência E.
- Q: Para que lado arredondar para a embalagem, e quais embalagens usar como padrão? → A: para o múltiplo mais próximo, com mínimo de 1 embalagem. Cerveja usa 12 por padrão. Fora das bebidas, compra por unidade até o comprador registrar a embalagem.
- Q: A lista deve sair separada por canal de compra? → A: lista única nesta versão. A separação por canal (pedido a fornecedores, distribuidor de bebidas, atacadista) entra como melhoria futura de prioridade baixa (US6), com o canal de cada produto registrado uma vez e lembrado.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Gerar a lista de compras sugerida (Priority: P1)

Todo domingo o comprador abre a página no celular e faz quatro coisas:

1. Envia o relatório de estoque/planograma.
2. Envia o relatório de vendas.
3. Informa o período das vendas.
4. Recebe a lista sugerida.

A lista traz só os produtos que precisam ser comprados. Para cada um mostra:
- a quantidade, já na embalagem de compra;
- o preço de compra estimado;
- o total do item;
- o motivo da sugestão.

Também traz os subtotais por categoria e o TOTAL PREVISTO. O que ficou fora da compra mas merece atenção vai para uma parte separada, "Revisar". O comprador baixa tudo em Excel.

**Why this priority**: é o núcleo do produto. Hoje o comprador lê cerca de 360 linhas, uma a uma. Seguir só "par − atual" pediria cerca de 300 itens, e cerca de 40% do valor iria para produtos que não venderam nada em 90 dias. Sozinha, esta história já entrega uma lista utilizável e elimina as compras às cegas.

**Independent Test**: teste ponta a ponta com um par de planilhas fictícias. Elas contêm casos conhecidos: giro alto, giro baixo, item caro, código morto, item sem venda e item vendido fora do planograma. O teste gera a lista e compara com a lista esperada.

**Acceptance Scenarios**:

1. **Given** dois relatórios válidos e o período informado, **When** o comprador gera a lista, **Then** só aparecem produtos com quantidade sugerida maior que zero. Eles vêm agrupados por categoria, com quantidade, preço de compra estimado, total, subtotais e TOTAL PREVISTO.
2. **Given** a Coca-Cola lata, que vende ~18 por semana, tem par 60 e fardo de 12:
   - **When** a quantidade atual é 15, **Then** a sugestão é 36 (3 × 12), com o motivo "vende ~18/sem · tem 15 · sugerido 36 (3 × 12)".
   - **When** a quantidade atual é 32, **Then** o item não entra na lista.
3. **Given** um item com par 10, atual 3, que vende ~4 por semana e não tem embalagem, **When** a lista é gerada, **Then** a sugestão é 7: o lote de 2 semanas seria 8, mas o teto é par − atual.
4. **Given** um item com par 10, atual 3, que vende ~1 por mês, **When** a lista é gerada, **Then** o item não é sugerido, porque não se completa o par.
5. **Given** itens de giro baixo que custam R$ 20 ou mais:
   - **Azeite de R$ 26,99 que vende ~1 por mês.** **When** a quantidade atual é 2, **Then** não há sugestão. **When** a quantidade atual é 1, **Then** a sugestão é 1 unidade: 4 semanas de venda dão ~0,9, e o mínimo é 1 (RN-12).
   - **Item de R$ 22 que vende ~3 por mês.** **When** a quantidade atual é 1, **Then** a sugestão é 3, cerca de 4 semanas de venda.
6. **Given** três necessidades — refrigerante 2 L com ~10, lata de refrigerante com ~31 e lata de cerveja com ~20 — **When** a lista é gerada, **Then** as sugestões são 12 (2 × 6), 36 (3 × 12) e 24 (2 × 12).
7. **Given** um código com quantidade atual 0 e nenhuma venda no período (por exemplo, o código antigo do KitKat ou do Snickers 42 g), **When** a lista é gerada, **Then** ele não é sugerido e aparece em "Revisar" como possível código inativo ou duplicado.
8. **Given** um produto vendido no período que não está no relatório de estoque, **When** a lista é gerada, **Then** ele aparece em "Revisar" e não é sugerido.
9. **Given** um item com preço de venda de R$ 3,99 e sugestão de 12 unidades, **When** a lista é gerada, **Then**:
   - o preço de compra exibido é R$ 2,67;
   - o total é R$ 32,08;
   - o TOTAL PREVISTO é a soma dos totais dos itens.
10. **Given** sugestões em várias categorias, **When** a lista é gerada, **Then** todas as categorias com sugestão aparecem; nenhuma é excluída por padrão.
11. **Given** um destes problemas de entrada:
    - falta a coluna "Nível de par";
    - o relatório de vendas foi enviado no lugar do de estoque;
    - o período não foi informado;
    - foi enviado um arquivo `~$`.

    **When** o comprador tenta gerar a lista, **Then** aparece uma mensagem em português indicando arquivo, aba, coluna ou linha, e nenhuma lista é gerada.

---

### User Story 2 - Revisar e ajustar a lista antes de baixar (Priority: P1)

Antes de baixar, o comprador revê a lista com o motivo de cada item. É aqui que entram o "feeling" e a conferência física. Ele pode:
- mudar quantidades;
- remover itens (por exemplo, quando acha mercadoria não lançada);
- incluir qualquer produto do planograma.

Os totais mudam na hora, e o arquivo baixado reflete exatamente a lista revisada.

**Why this priority**: a conferência física é uma etapa validada do processo (RN-07). Além disso, a saída não tem fórmulas: um ajuste feito no Excel depois do download deixaria os totais errados.

**Independent Test**: gerar uma lista e então alterar, remover e incluir itens. Conferir que o arquivo baixado tem as quantidades e os totais revisados.

**Acceptance Scenarios**:

1. **Given** uma lista sugerida, **When** o comprador altera a quantidade de um item, **Then** o total do item, o subtotal da categoria e o TOTAL PREVISTO são recalculados imediatamente.
2. **Given** um item sugerido do qual o comprador achou mercadoria não lançada, **When** ele zera ou remove o item, **Then** o item sai da lista e os totais são recalculados.
3. **Given** um produto do planograma que não foi sugerido, **When** o comprador o inclui com uma quantidade, **Then** ele aparece na sua categoria, com preço de compra e total calculados.
4. **Given** uma lista revisada, **When** o comprador baixa o arquivo, **Then** o arquivo traz exatamente as quantidades e os totais revisados, só com valores.
5. **Given** a lista em revisão, **When** o comprador consulta um item, **Then** ele vê o motivo da sugestão em linguagem simples.

---

### User Story 3 - Proteção contra produto "invisível": duplicados e item não lançado (Priority: P2)

O sistema aponta grupos de cadastros que parecem ser o mesmo produto e diz o motivo de cada suspeita. Os casos são:
- código antigo × código novo;
- código promocional;
- marca substituta;
- estoque registrado num código e venda no outro.

O comprador decide cada grupo. As decisões valem nas semanas seguintes. A partir daí, a necessidade é avaliada por grupo, e a compra sai só no código principal.

O sistema também avisa quando um item da lista da semana anterior continua zerado. Isso pode indicar mercadoria que chegou mas não foi lançada no sistema.

**Why this priority**: ataca o erro mais caro do processo atual, o estoque de mais de 150 KitKats comprados porque o sistema mostrava zero. A P1 já tira do automático os códigos mortos mais óbvios (RC-05). Esta história cobre os casos que dependem de decisão do comprador.

**Independent Test**: usar planilhas fictícias com pares conhecidos e confirmar os grupos. Depois, gerar a lista da semana seguinte com arquivos novos e verificar que as decisões foram reaproveitadas e que não há sugestão em dobro.

**Acceptance Scenarios**:

1. **Given** o KitKat com dois códigos — A (par 24, atual 0, sem vendas) e B (par 70, atual ~20, ~8 vendas por semana):
   - **When** o sistema sugere os dois como grupo e o comprador confirma "mesmo produto" com B como principal, **Then** a avaliação usa o grupo e qualquer sugestão sai só em B. A regra cega pediria 24 + ~50.
2. **Given** a Colgate com dois códigos — A (atual 0, ~1 venda por semana) e B (atual 12, sem vendas) — confirmados como mesmo produto, **When** a lista é gerada, **Then** o grupo soma 12 unidades e não há sugestão.
3. **Given** água 1,5 L Crystal (par 20, quase sem venda) e Minalba (par 8, 4–5 vendas por semana), ambas zeradas e confirmadas como substitutas com Minalba como principal, **When** a lista é gerada, **Then** os pares não são somados e a sugestão sai só na Minalba.
4. **Given** "Galak 80g 20% grátis" × Galak 80 g e Alpino 85 g × 80 g confirmados como mesmo produto, **When** a lista é gerada, **Then** o código promocional ou antigo nunca recebe sugestão separada.
5. **Given** Fanta Laranja e Fanta Uva, as duas vendendo, **When** a lista é gerada, **Then** não são apontadas como duplicadas e são avaliadas separadamente.
6. **Given** grupos confirmados numa semana, **When** o comprador gera a lista da semana seguinte com relatórios novos, **Then** as decisões são reaproveitadas sem nova pergunta, e só os candidatos novos são apresentados.
7. **Given** um produto que estava na lista da semana anterior e continua com quantidade atual 0, **When** a lista é gerada, **Then** aparece o alerta "confira se a compra foi lançada no sistema", e o item só entra com confirmação do comprador.

---

### User Story 4 - Embalagens de compra por produto (Priority: P3)

O comprador registra a embalagem de compra de produtos específicos. Pode ser uma exceção ao padrão das bebidas (o Monster 473 ml vem em 6) ou a embalagem de produtos de outras categorias. As próximas sugestões já saem arredondadas por essas embalagens.

**Why this priority**: o padrão das bebidas (P1) já cobre a maior parte dos itens principais. O restante o comprador ajusta na revisão.

**Independent Test**: registrar a embalagem de um produto, gerar a lista e verificar o arredondamento. Depois, gerar de novo com arquivos novos e verificar que o registro foi lembrado.

**Acceptance Scenarios**:

1. **Given** o Monster 473 ml registrado com embalagem 6 e necessidade de ~8, **When** a lista é gerada, **Then** a sugestão é 6.
2. **Given** uma embalagem registrada numa semana, **When** a lista da semana seguinte é gerada, **Then** o registro continua valendo.
3. **Given** um produto sem embalagem conhecida, **When** a lista é gerada, **Then** a sugestão é em unidades.

---

### User Story 5 - Parâmetros ajustáveis e cópia de segurança (Priority: P3)

O comprador ajusta os parâmetros das regras:
- o percentual do preço de compra;
- as semanas de gatilho e de lote;
- o limite de estoque alto;
- os limites de giro baixo e de item caro;
- a cobertura do item caro de giro baixo.

Também exporta e importa suas configurações em arquivo, para backup ou troca de aparelho.

**Why this priority**: os valores padrão bastam para começar. A calibragem vem depois de algumas semanas de uso.

**Independent Test**: mudar um parâmetro e conferir o efeito na lista. Depois, exportar as configurações, importá-las em outro aparelho e obter o mesmo resultado.

**Acceptance Scenarios**:

1. **Given** o percentual alterado de 33% para 30%, **When** a lista é gerada, **Then** um item de R$ 3,99 passa a ter preço de compra de R$ 2,79, e os totais acompanham.
2. **Given** o lote alterado de 2 para 3 semanas, **When** a lista é gerada, **Then** as quantidades sugeridas aumentam de acordo, sempre respeitando o teto e as embalagens.
3. **Given** configurações exportadas num aparelho, **When** elas são importadas em outro aparelho, **Then** equivalências, embalagens e parâmetros são os mesmos, e a lista gerada com os mesmos arquivos é idêntica.

---

### User Story 6 - Separar a lista por canal de compra (Priority: P3)

O usuário registra uma vez onde cada produto é comprado: pedido a fornecedor, distribuidor de bebidas ou atacadista. A partir daí, a lista sai separada por canal, com subtotais. O setor de pedidos deixa de apagar linhas à mão, e o comprador vê quanto vai gastar em cada lugar.

**Why this priority**: em 19/12/2026 o negócio escolheu tratar isto como melhoria futura. A primeira versão segue o processo de hoje, com lista única (FR-018).

**Independent Test**: registrar o canal de alguns produtos, gerar a lista e conferir as partes por canal, os subtotais e a parte "canal a definir".

**Acceptance Scenarios**:

1. **Given** produtos com canal registrado, **When** a lista é gerada, **Then** ela sai separada em "pedido a fornecedores", "distribuidor de bebidas" e "atacadista", cada parte com subtotal, e o TOTAL PREVISTO continua sendo o total da semana.
2. **Given** um produto sem canal registrado, **When** a lista é gerada, **Then** ele aparece em "canal a definir".
3. **Given** canais registrados numa semana, **When** a lista da semana seguinte é gerada, **Then** os registros continuam valendo.

---

### Edge Cases

- **Quantidade atual maior que o par**: não há sugestão. Se passar de N semanas de venda, gera alerta de estoque alto.
- **Necessidade menor que a menor embalagem** (precisa de 2, o fardo é de 12): a sugestão é 1 embalagem (12), pelo mínimo da RN-13, e o item é sinalizado.
- **Empate no arredondamento** (precisa de 9, o fardo é de 6): arredonda para cima (ver Assumptions).
- **Preço zerado ou ausente**: o item vai para "Revisar" sem custo calculado. Nunca entra na lista com total zero.
- **Período com menos de 4 semanas**: aviso. **Fim antes do início**: erro.
- **Arquivo vazio, aba com outro nome ou coluna renomeada**: o relatório é reconhecido pelas colunas. Se faltar coluna obrigatória, há erro claro.
- **ID produto repetido no relatório de estoque**: erro, apontando as linhas.
- **Números com vírgula ou com ponto decimal**: interpretados corretamente.
- **Produto novo com histórico parcial, ou ruptura durante o período**: a venda semanal fica subestimada. Se o produto vende e está zerado, o sistema marca prioridade (RC-06).
- **Mesma descrição em dois IDs** (ex.: doce de leite Frimesa 400 g a R$ 12,50 e a R$ 14,90, os dois vendendo): vira candidato a grupo, e só o comprador decide.
- **Categoria vazia ou "Sem Categoria"**: agrupada como "Sem categoria". **Categorias que diferem só em maiúsculas e minúsculas** são unificadas.
- **Linhas em branco e espaços sobrando**: ignorados.
- **Mercadoria em trânsito na hora da lista**: é rara. O comprador ajusta na revisão.
- **Os dois arquivos do mesmo tipo**, ou um arquivo `~$`: erro claro.
- **Planograma com mais de 1.000 produtos**: a lista continua rápida no celular (SC-010).

## Requirements *(mandatory)*

### Functional Requirements

**Entrada e validação**

- **FR-001**: O usuário MUST poder enviar o relatório de estoque/planograma e o relatório "Total de vendas por produto", ambos em Excel (.xlsx).
- **FR-002**: O sistema MUST:
  - identificar cada relatório pelas colunas, e não pelo nome do arquivo, pelo nome da aba ou pela ordem de envio;
  - recusar arquivos de trava do Excel (nome iniciado por `~$`);
  - recusar arquivos que não sejam .xlsx;
  - recusar o envio de dois relatórios do mesmo tipo.
- **FR-003**: O sistema MUST validar as colunas obrigatórias:
  - estoque: ID produto, Descrição Produto, Categoria produto, Preço, Nível de par e Quant. atual;
  - vendas: ID e Qtd. vendida.

  Os erros MUST aparecer em português, indicando arquivo, aba, coluna e (quando houver) linha. Com erro, nenhuma lista é gerada.
- **FR-004**: O sistema MUST:
  - exigir a data de início e a de fim do período do relatório de vendas;
  - recusar período em que o fim vem antes do início;
  - avisar quando o período tiver menos de 4 semanas.
- **FR-005**: O sistema MUST ligar vendas e estoque pelo ID do produto. Um produto do estoque sem linha de vendas conta como zero vendas no período.
- **FR-006**: O sistema MUST:
  - ignorar linhas em branco e espaços sobrando;
  - aceitar números com vírgula ou ponto decimal;
  - unificar categorias que diferem só em maiúsculas e minúsculas;
  - reunir as categorias vazias ou "Sem Categoria" em "Sem categoria".
- **FR-007**: O sistema MUST NOT usar o "Preço de referência" do relatório de vendas como custo. As colunas não usadas (Seleção, Código Produto, Código de barras, Capacidade mola, Tipo do Produto e Mínimo crítico) MUST ser ignoradas sem gerar erro.

**Cálculo da sugestão**

- **FR-008**: O sistema MUST calcular a sugestão de cada produto pelas regras de negócio desta spec. Cada sugestão MUST trazer o motivo em linguagem simples: venda semanal, quantidade atual, quantidade sugerida e embalagem.
- **FR-009**: Itens de giro baixo (menos de 1 venda por semana no histórico) MUST NOT ser completados até o par (RN-09). Itens de giro baixo com preço de venda a partir de R$ 20 MUST só ser sugeridos quando a quantidade atual chegar a 1 unidade. Nesse caso, a sugestão MUST ser de cerca de 4 semanas de venda, com mínimo de 1 unidade (RN-10 e RN-12).
- **FR-010**: As quantidades sugeridas MUST ser arredondadas para o múltiplo mais próximo da embalagem de compra, com mínimo de 1 embalagem (RN-08 e RN-13):
  - refrigerante de 2 L ou 1,5 L: múltiplo de 6;
  - lata: múltiplo de 12;
  - cerveja: múltiplo de 12, por padrão;
  - produto sem embalagem conhecida: comprado por unidade.
- **FR-011**: O sistema MUST NOT sugerir automaticamente:
  - produto com quantidade atual 0 e nenhuma venda no período (RC-05);
  - produto vendido no período que não está no relatório de estoque (RC-08).

  Os dois MUST aparecer em "Revisar", com o motivo.
- **FR-012**: O sistema MUST marcar como prioridade os produtos que vendem e estão com quantidade atual 0 (RC-06). MUST também alertar quando o estoque passar de N semanas de venda (RC-07).
- **FR-013**: O sistema MUST calcular o preço de compra estimado (RN-01), o total por item (RN-02), o subtotal por categoria e o TOTAL PREVISTO, exibindo os valores em R$ com 2 casas decimais.
- **FR-014**: Um produto com preço zerado ou ausente MUST ir para "Revisar", sem custo calculado. Ele MUST NOT entrar na lista com total zero.

**Revisão**

- **FR-015**: Antes do download, o comprador MUST poder alterar a quantidade de qualquer item, remover itens e incluir qualquer produto do planograma, vendo o motivo de cada sugestão. Os subtotais e o TOTAL PREVISTO MUST ser recalculados imediatamente.

**Saída**

- **FR-016**: O sistema MUST gerar um arquivo Excel com três partes:
  1. a lista agrupada por categoria, com as colunas Produto, Quantidade (com a embalagem quando houver, ex.: "36 (3 × 12)"), Preço de compra estimado e Total, mais o subtotal de cada categoria e o TOTAL PREVISTO;
  2. uma aba de detalhe com quantidade atual, nível de par, venda semanal e motivo;
  3. uma aba "Revisar" com os itens que ficaram fora da compra e o motivo de cada um.
- **FR-017**: O arquivo MUST:
  - conter só valores, sem fórmulas nem macros;
  - ser legível em apps de planilha de celular, sem rolagem lateral na visão principal;
  - ter a data da lista no nome.
- **FR-018**: Até a entrega da US6, a lista MUST ser única e completa, sem excluir categorias por padrão (RN-11), como no processo de hoje. O TOTAL PREVISTO MUST representar o investimento da semana inteira.

**Proteção contra produto invisível**

- **FR-019**: O sistema MUST sugerir grupos candidatos de cadastros equivalentes, sempre com o motivo:
  - descrição idêntica;
  - nome parecido na mesma categoria;
  - código sem venda e sem estoque ao lado de um código ativo;
  - termos promocionais como "grátis";
  - variação de gramatura.

  O sistema MUST NOT agrupar produtos sem decisão do comprador.
- **FR-020**: O comprador MUST poder classificar cada grupo como mesmo produto, substituto, não relacionado ou inativo, e escolher o código principal. As decisões MUST valer nas semanas seguintes, no mesmo aparelho.
- **FR-021**: Para grupos confirmados como mesmo produto ou substituto, o sistema MUST avaliar a necessidade somando a quantidade atual e as vendas de todos os códigos, e MUST sugerir compra só no código principal. Produtos marcados como inativos MUST NOT receber sugestão.
- **FR-022**: A cada geração, o sistema MUST apresentar os candidatos novos, isto é, cadastros que surgiram depois da última decisão.
- **FR-023**: O sistema MUST alertar quando um produto da lista da semana anterior continuar com quantidade atual 0. Esse produto só entra com confirmação do comprador (RC-11). A lista anterior pode ser a lembrada pelo sistema ou uma reenviada pelo comprador.

**Embalagens, parâmetros e backup**

- **FR-024**: O comprador MUST poder registrar a embalagem de compra de qualquer produto, no lugar do padrão por tipo. O registro MUST ser lembrado.
- **FR-025**: O comprador MUST poder ajustar:
  - o percentual do preço de compra (padrão 33%);
  - o gatilho X (padrão 1 semana de venda);
  - o lote Y (padrão 2 semanas);
  - o limite de estoque alto N (padrão 8 semanas);
  - o limite de giro baixo (padrão: menos de 1 venda por semana);
  - o limite de item caro (padrão: a partir de R$ 20);
  - a cobertura do item caro de giro baixo (padrão: 4 semanas de venda).
- **FR-026**: O comprador MUST poder exportar e importar as configurações em arquivo: equivalências, embalagens, parâmetros, canais de compra e a última lista.

**Privacidade e interface**

- **FR-027**: O conteúdo dos arquivos MUST ser processado só no aparelho do usuário e MUST NOT ser enviado a nenhum servidor ou serviço externo.
- **FR-028**: Todos os textos e mensagens MUST estar em português do Brasil. O fluxo inteiro MUST ser utilizável em tela de celular.

**Canal de compra (US6)**

- **FR-029**: O usuário MUST poder registrar o canal de compra de cada produto (pedido a fornecedor, distribuidor de bebidas ou atacadista), e o registro MUST ser lembrado. Com canais registrados, a lista MUST sair separada por canal, com subtotal por canal. Produtos sem canal MUST aparecer em "canal a definir".

### Regras de Negócio

**Formato e status**
- Cada regra tem identificador, descrição, entrada, saída e exemplo (constituição, princípio I).
- **RN** = validada pelo comprador ou pelo negócio.
- **RC** = candidata, que só passa a ser definitiva depois de confirmada pelo comprador (princípio II).
- Os parâmetros entre parênteses são ajustáveis (FR-025).

#### Validadas

- **RN-01 — Preço de compra estimado** · origem: comprador e listas manuais
  - Entrada: preço de venda e percentual (padrão 33%).
  - Saída: preço de compra = preço de venda × (1 − percentual).
  - Exemplo: R$ 3,99 → R$ 2,6733, exibido como R$ 2,67.
- **RN-02 — Totais** · origem: comprador e listas manuais
  - Entrada: quantidade e preço de compra, sem arredondar.
  - Saída: total do item = quantidade × preço de compra; TOTAL PREVISTO = soma dos itens.
  - Exemplo: 12 × 2,6733 = R$ 32,08.
- **RN-03 — Só entra o que precisa comprar** · origem: comprador
  - Entrada: quantidade sugerida ou revisada.
  - Saída: o item fica na lista apenas se a quantidade for maior que 0.
  - Exemplo: um item com sugestão 0 não aparece na lista.
- **RN-04 — Base da decisão: par × atual** · origem: comprador
  - Entrada: nível de par e quantidade atual.
  - Saída: necessidade bruta = par − atual, que serve de referência e de teto (RC-04).
  - Exemplo: par 10, atual 3 → necessidade bruta de 7.
- **RN-05 — Par é venda mensal; a compra é semanal** · origem: comprador
  - Entrada: par e venda do item.
  - Saída: em itens de giro alto, a sugestão fica abaixo de par − atual (RC-02 e RC-03).
  - Exemplo: Coca-Cola lata (vende ~78 por mês), atual 15 → 36, e não 45.
- **RN-06 — Sem pedido em dobro nem pelo código zerado** · origem: comprador
  - Entrada: grupos de cadastros equivalentes.
  - Saída: no máximo uma sugestão por grupo, no código principal.
  - Exemplo: KitKat ao leite com código A morto e código B ativo → só B pode receber sugestão.
- **RN-07 — Conferência física antes de fechar** · origem: comprador e respostas de 19/12/2026
  - Entrada: lista sugerida e conferência do comprador. A quantidade atual já inclui o depósito.
  - Saída: quantidades ajustadas pelo comprador na revisão.
  - Exemplo: ele acha mercadoria não lançada de um item sugerido e zera a sugestão.
- **RN-08 — Embalagens padrão das bebidas** · origem: respostas de 19/12/2026
  - Entrada: tipo da bebida, identificado pela descrição.
  - Saída: múltiplo de compra — refrigerante de 2 L ou 1,5 L → 6; lata → 12; cerveja → 12 por padrão. Exceções por produto podem ser registradas (US4).
  - Exemplo: refrigerante 2 L com necessidade de ~10 → 12 (2 × 6).
- **RN-09 — Giro baixo não completa o par** · origem: respostas de 19/12/2026
  - Entrada: venda semanal, par e atual.
  - Saída: a sugestão segue a venda, nunca a intenção de completar o par. O limite de giro baixo está na RN-12.
  - Exemplo: par 10, atual 3, vende ~1 por mês → sem sugestão.
- **RN-10 — Item caro de giro baixo só com 1 unidade** · origem: respostas de 19/12/2026
  - Entrada: preço de venda, venda semanal e atual.
  - Saída: só há sugestão quando a quantidade atual chega a 1 unidade. A quantidade e os limites estão na RN-12.
  - Exemplo: azeite de R$ 26,99 que vende ~1 por mês. Com atual 2, sem sugestão; com atual 1, há sugestão.
- **RN-11 — Lista completa para o setor de pedidos** · origem: respostas de 19/12/2026
  - Entrada: todas as sugestões.
  - Saída: lista com todas as categorias. O setor de pedidos retira o que é pedido direto aos fornecedores, e o comprador busca o restante no distribuidor de bebidas e no atacadista.
  - Exemplo: itens de todas as categorias com sugestão aparecem, e o TOTAL PREVISTO cobre a semana inteira.
- **RN-12 — Limites e quantidade do item caro de giro baixo** · origem: decisão de 19/12/2026 (Clarifications)
  - Entrada: venda semanal do histórico, preço de venda e quantidade atual.
  - Saída:
    - giro baixo = menos de 1 venda por semana;
    - caro = preço a partir de R$ 20;
    - quando um item caro de giro baixo chega a 1 unidade, a sugestão é de cerca de 4 semanas de venda, com mínimo de 1 unidade.
  - Exemplos:
    - azeite de R$ 26,99 que vende ~1 por mês, com atual 1 → 1 unidade;
    - item de R$ 22 que vende ~3 por mês, com atual 1 → 3 unidades.
- **RN-13 — Arredondamento para a embalagem** · origem: decisão de 19/12/2026, que reproduz as listas de março/2026
  - Entrada: necessidade e embalagem.
  - Saída: o múltiplo mais próximo, com mínimo de 1 embalagem. Cerveja usa 12 por padrão. Fora das bebidas, um produto sem embalagem registrada é comprado por unidade.
  - Exemplos: 9 → 12 e 16 → 12 (embalagem 12); 8 → 6 (embalagem 6); 4 → 12 (embalagem 12).
- **RN-14 — O histórico de vendas é a referência** · origem: observação do negócio em 19/12/2026
  - Entrada: histórico de vendas do período e os valores mínimos cadastrados no planograma.
  - Saída: as decisões usam a venda do período. O Mínimo crítico não entra na decisão, porque muitas vezes está errado.
  - Exemplo: um item com Mínimo crítico 15 que vende 2 por semana é avaliado pelas 2 vendas por semana, e não pelo mínimo.

#### Candidatas (a confirmar)

- **RC-01 — Venda semanal** · origem: dados e pedido de usar o histórico
  - Entrada: quantidade vendida (somada no grupo, quando houver) e dias do período.
  - Saída: venda semanal = quantidade vendida ÷ (dias ÷ 7).
  - Exemplo: 180 vendidos em 70 dias → 18 por semana.
- **RC-02 — Gatilho** · origem: dados e regra da Coca
  - Entrada: estoque do grupo, venda semanal e X (padrão 1).
  - Saída: só há compra se o estoque for menor que X × a venda semanal. Isso cobre até a entrega da semana.
  - Exemplo: um item que vende 18 por semana. Com atual 15, compra; com atual 32, não compra.
- **RC-03 — Lote** · origem: dados e regra da Coca
  - Entrada: venda semanal, Y (padrão 2) e embalagem.
  - Saída: lote = Y × a venda semanal, arredondado para a embalagem (FR-010). Uma fração sobe para pelo menos 1 unidade quando o gatilho dispara. O lote cobre até a entrega da semana seguinte.
  - Exemplo: 18 por semana × 2 = 36 → 3 × 12.
- **RC-04 — Teto** · origem: inferência das listas manuais
  - Entrada: par, atual e lote.
  - Saída: a sugestão fica limitada a par − atual, salvo o arredondamento de embalagem.
  - Exemplo: par 10, atual 3, vende ~4 por semana. O lote seria 8; a sugestão é 7.
- **RC-05 — Sem venda e zerado vai para "Revisar"** · origem: dados (código antigo do KitKat)
  - Entrada: atual e vendas do período.
  - Saída: com atual 0 e nenhuma venda, não há sugestão automática e o item vai para "Revisar".
  - Exemplo: código antigo do KitKat (par 24, atual 0, sem vendas) → não é sugerido.
- **RC-06 — Ruptura é prioridade** · origem: dados
  - Entrada: vendas maiores que 0 e atual 0.
  - Saída: o item é marcado como prioridade, respeitando RC-11.
  - Exemplo: leite que vende ~11 por semana e está com atual 0 → prioridade.
- **RC-07 — Estoque alto** · origem: dados (caso KitKat)
  - Entrada: atual, venda semanal e N (padrão 8).
  - Saída: alerta quando o atual passa de N × a venda semanal.
  - Exemplo: vende 2 por semana e tem 20 → alerta.
- **RC-08 — Vendido fora do planograma** · origem: dados
  - Entrada: produto com vendas no período e ausente do relatório de estoque.
  - Saída: vai para "Revisar", sem sugestão.
  - Exemplo: salgadinho vendido no período que saiu do planograma.
- **RC-09 e RC-10** · confirmadas em 19/12/2026 (Clarifications). Viraram RN-12 (limites de giro baixo e de item caro) e RN-13 (arredondamento).
- **RC-11 — Possível item não lançado** · origem: causa provável do caso KitKat (respostas de 19/12/2026)
  - Entrada: lista da semana anterior e quantidade atual.
  - Saída: alerta e confirmação obrigatória antes de incluir o item.
  - Exemplo: um item comprado na semana passada continua com atual 0 → "confira se a compra foi lançada no sistema".

### Key Entities *(include if feature involves data)*

- **Produto do planograma**: ID, descrição, categoria, preço de venda, nível de par e quantidade atual (inclui o depósito).
- **Venda do período**: ID do produto e quantidade vendida. Pertence a um **Período** de vendas (início, fim e número de dias).
- **Grupo de equivalência**:
  - os produtos que fazem parte dele;
  - o tipo (mesmo produto, substituto, não relacionado ou inativo);
  - o código principal;
  - a data da decisão do comprador.
- **Embalagem de compra**: o múltiplo de compra de um tipo de bebida ou de um produto específico. O registro do produto vale no lugar do padrão.
- **Parâmetros**: percentual do preço de compra, X, Y, N, os limites de giro baixo e de item caro, e a cobertura do item caro de giro baixo.
- **Canal de compra**: pedido a fornecedor, distribuidor de bebidas ou atacadista. É registrado por produto e lembrado (US6).
- **Sugestão de compra**:
  - o produto ou grupo;
  - a venda semanal;
  - a quantidade sugerida e a quantidade revisada;
  - a embalagem;
  - o preço de compra e o total;
  - o motivo e a prioridade.
- **Lista de compras**: data, período usado, sugestões revisadas, subtotais por categoria e TOTAL PREVISTO.
- **Item para revisar**: produto, tipo de alerta (código morto, fora do planograma, estoque alto, sem preço, possível item não lançado, candidato a duplicado) e motivo.
- **Configuração do comprador**: equivalências, embalagens, parâmetros, canais de compra e a última lista. É lembrada no aparelho e pode ser exportada e importada.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O comprador vai dos dois relatórios até a lista final, revisada e baixada, em até 15 minutos, usando o celular.
- **SC-002**: Nenhuma lista tem mais de uma sugestão para o mesmo grupo de equivalência confirmado.
- **SC-003**: Nenhum produto sem venda no período entra na lista sem uma decisão explícita do comprador.
- **SC-004**: Nenhum item de giro baixo é sugerido para completar o par.
- **SC-005**: Numa validação local, com pelo menos 3 semanas reais comparadas com a lista que o comprador faria à mão:
  - pelo menos 80% das quantidades sugeridas são aceitas sem edição ou ficam a no máximo 1 embalagem de diferença;
  - o TOTAL PREVISTO fica dentro de ±15% do total manual.
- **SC-006**: 100% dos erros de entrada indicam em português o arquivo e a aba, e a coluna ou a linha quando houver.
- **SC-007**: A lista baixada abre nos apps de planilha de celular mais comuns sem fórmulas e sem rolagem lateral na visão principal.
- **SC-008**: Nenhum conteúdo dos relatórios sai do aparelho do usuário.
- **SC-009**: Nenhuma sugestão leva um produto a mais de N semanas de cobertura. A exceção é quando a menor embalagem já passa disso, e nesse caso o item é sinalizado.
- **SC-010**: Com um planograma de até 1.000 produtos, a lista sugerida aparece em até 5 segundos depois do envio dos arquivos.
- **SC-011**: Num teste com o comprador, ele entende por que cada item foi sugerido só lendo o motivo exibido, em pelo menos 9 de 10 itens escolhidos ao acaso.
- **SC-012**: Depois de 4 semanas de uso, o comprador deixa de montar a lista linha a linha na planilha exportada.
- **SC-013**: Com os canais registrados (US6), o setor de pedidos separa o que vai para os fornecedores sem apagar nenhuma linha à mão.

## Assumptions

**Como os dados chegam e são interpretados**
- A quantidade atual do relatório de estoque inclui o depósito (confirmado em 19/12/2026). As divergências vêm de mercadoria não lançada ou lançada no cadastro errado.
- Os relatórios são exportados à mão do sistema de gestão no dia da lista, geralmente no domingo. Os pedidos aos fornecedores saem na segunda ou terça. A mercadoria é inventariada, abastecida e lançada antes da lista seguinte.
- O período de vendas recomendado é o maior que o sistema de gestão exporta (hoje, 90 dias).
- A venda semanal é a média do período. A v1 não ajusta sazonalidade nem corrige vendas subestimadas por ruptura ou por produto novo.
- O "Mínimo crítico" não entra na decisão, porque os mínimos cadastrados muitas vezes estão errados (RN-14).
- As embalagens das bebidas seguem os padrões da RN-08 e da RN-13, com cerveja em 12. Os demais produtos são comprados por unidade até o comprador registrar uma embalagem (US4).
- Em caso de empate no arredondamento (ex.: precisa de 9 e o fardo é de 6), a quantidade sobe para o múltiplo de cima. Esse padrão vale até o comprador dizer o contrário.

**Uso e dados**
- Uma pessoa por vez usa o sistema, num aparelho. As configurações ficam nesse aparelho, e o backup é feito pela exportação em arquivo.
- Os exemplos e testes automatizados usam dados fictícios ou anonimizados. A validação com dados reais é feita só localmente, e as planilhas reais nunca são versionadas.

**Fora de escopo nesta versão**
- Integração automática com o sistema de gestão.
- Fazer pedidos a fornecedores e cotar preços.
- Login, contas e armazenamento em servidor.
- Corrigir cadastros ou lançamentos no sistema de gestão: o sistema só aponta os problemas.
- Controle de mercadoria em trânsito.
- Previsão estatística avançada e sazonalidade automática.
- Controle de validade e de perdas.

**Pendências com o comprador** (resolver no `/speckit-clarify`, antes do `/speckit-plan`)
- **D**: o gatilho X ≈ 1 semana e o lote Y ≈ 2 semanas conferem? Esses valores variam por categoria (perecíveis, congelados, sorvetes)? E o que o comprador faz com a Coca quando ela está entre 20 e 30?
- **E**: resolvida em 19/12/2026. O Mínimo crítico não entra na decisão (RN-14).
- **F**: marcas substitutas (água Crystal × Minalba) contam como um item só?
- **G**: os 33% valem para todas as categorias? Bebidas e cervejas costumam ter margem menor.
- **H**: o histórico de setembro a dezembro serve para o verão e para datas especiais, ou precisa de ajuste manual?
- **I**: o alerta de possível item não lançado (RC-11) é útil para o negócio?
