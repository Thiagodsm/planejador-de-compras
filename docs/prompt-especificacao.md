# Prompt para `/speckit-specify`: lista de compras semanal do mini mercado autônomo

> **Como usar:**
> 1. Rode `/speckit-specify Use o conteúdo de docs/prompt-especificacao.md como descrição da feature`.
> 2. As respostas do negócio de 19/12/2026 já estão na seção 15.1.
> 3. As pendências da seção 15.2 podem ser resolvidas depois, com `/speckit-clarify`, antes do `/speckit-plan`.
>
> **Fontes:**
> - relato do comprador (transcrição de áudio);
> - respostas do negócio em 19/12/2026;
> - três listas de compra montadas à mão em março/2026;
> - relatórios reais de estoque e de vendas exportados em 19/12/2026.
>
> Os exemplos vêm de casos reais, com números arredondados. As planilhas reais **não** são versionadas (constituição).

---

## 1. O que queremos

Uma página web simples, feita primeiro para o celular. Ela recebe dois relatórios exportados do sistema de gestão do mini mercado autônomo e gera a **lista de compras da semana** em Excel, com:

- o que comprar e quanto;
- o preço de compra estimado;
- o total investido por item, por categoria e no geral.

O sistema substitui o processo manual de hoje. Ele precisa reproduzir as regras que o comprador já validou na prática e evitar os erros que esse processo causa:

- **comprar o mesmo produto duas vezes** (cadastros duplicados);
- **comprar de novo o que já chegou** mas não aparece no sistema (mercadoria não lançada);
- **comprar além do necessário** por seguir o nível de par às cegas.

O histórico de vendas serve de guia para não errar a quantidade nem para mais nem para menos.

## 2. Contexto do negócio

- **O mini mercado:** é autônomo, o cliente se serve e paga sozinho. Um sistema de gestão mantém o planograma, com preço de venda, mínimo crítico, nível de par e quantidade atual de cada produto. O sistema só exporta relatórios em Excel; não há integração.
- **A quantidade atual inclui o depósito.** O que foi comprado, recebido e lançado aparece no sistema.
- **Ciclo semanal:**
  1. No **domingo**, o comprador monta a lista.
  2. A lista vai para o **setor de pedidos**, que retira o que pode ser pedido direto aos fornecedores (com entrega) e faz esses pedidos na segunda ou terça.
  3. O comprador busca o restante no **distribuidor de bebidas** e no **atacadista**, com a lista no celular.
  4. Quando a mercadoria chega, a **equipe da loja** faz o inventário, abastece e atualiza o sistema antes da lista seguinte. Mercadoria ainda em trânsito na hora da lista é rara, mas acontece.
- **O sócio** usa o total da lista para saber quanto será investido na semana.
- **Custo estimado:** a margem costuma ser de 50% sobre o custo, então o custo é estimado como preço de venda menos 33% (1 ÷ 1,5 ≈ 0,67).
- **Tamanho atual:**
  - cerca de 360 produtos no planograma, em 14 categorias;
  - cerca de 250 deles venderam nos últimos 90 dias;
  - bebidas são os itens principais.

## 3. Quem usa

- **Comprador** (usuário principal, não técnico): gera, revisa e baixa a lista toda semana. Conhece os produtos e as embalagens de compra.
- **Setor de pedidos:** recebe a lista completa e retira o que é pedido direto aos fornecedores.
- **Sócio/gestor:** confere o total investido.
- **Equipe da loja** (não usa o sistema): lança no sistema de gestão o que chega. É desse lançamento que depende a confiabilidade da "quantidade atual".

## 4. Como a compra é feita hoje (regras validadas)

1. Baixa do sistema o relatório do planograma/estoque em Excel.
2. Apaga as colunas que não usa. Mantém descrição, categoria, preço, nível de par e quantidade atual.
3. Lê linha por linha e compara **nível de par** com **quantidade atual** para decidir se compra. Exemplo dele: par 10 e atual 3 dão compra de 7.
4. Se precisa, escreve a quantidade por cima da coluna "quantidade atual". Se não precisa, apaga a linha.
5. Cria duas colunas e uma linha de total:
   - **preço de compra** = preço × 0,67 (venda − 33%; R$ 3,99 vira R$ 2,6733);
   - **total investido** = quantidade × preço de compra;
   - linha final "TOTAL PREVISTO".
6. Antes de fechar, faz uma **conferência física**, principalmente nos doces: "se a gente for cego no nível de par e na quantidade atual, a gente faz várias compras desnecessárias".
   - O depósito já entra na quantidade atual.
   - A conferência existe porque mercadoria não lançada, ou lançada no cadastro errado, fica invisível no sistema.
7. O nível de par corresponde à **venda mensal**. Como a compra é semanal, ele **nunca pede o total**.
   - Exemplo: a Coca-Cola vende cerca de 78 unidades por mês; abaixo de ~20 ele pede 36, e com 30–35 não pede.
8. **Item de giro baixo não é completado até o par**, porque viraria estoque parado.
   - Se, além de vender pouco, o item é relativamente caro (por exemplo, azeite), só é pedido quando o estoque chega a 1 unidade.
9. **As embalagens dependem do produto.**
   - Bebidas: refrigerante de 2 L e 1,5 L vem em fardo de 6; lata em fardo de 12; cerveja em 6 ou 12.
   - As listas de março confirmam quantidades em múltiplos de embalagem: precisava de 9, comprou 12; precisava de 16, comprou 12.
   - Também há exceções: o energético Monster 473 ml é lata, mas foi comprado em múltiplos de 6.
10. As listas manuais de março/2026 confirmam o formato e mostram que, nos itens de giro alto, ele compra bem menos que par − atual (par 72 e atual 13 viraram compra de 30).
    - Formato: Descrição | Categoria | Preço de compra | Preço | Nível de par | Quantidade | Total investido.
    - Itens em ordem de categoria e total no final.

## 5. Arquivos de entrada (estrutura real)

Os nomes variam:

- `Relatorio_planograma <data>.xlsx`
- `Relatório_estoque.xlsx`
- `Total de vendas por produto <data>.xlsx`

O sistema **reconhece cada arquivo pelas colunas**, e não pelo nome. Arquivos de trava do Excel (`~$...`) devem ser recusados com mensagem clara.

### 5.1 Relatório de estoque/planograma (aba "Estoque")

`Seleção | ID produto | Código Produto | Descrição Produto | Categoria produto | Preço | Código de barras | Capacidade mola | Mínimo crítico | Nível de par | Quant. atual | Tipo do Produto`

- **Colunas usadas:** ID produto (é a chave), Descrição Produto, Categoria produto, Preço (venda), Nível de par e Quant. atual (inclui o depósito). O papel do Mínimo crítico está nas pendências.
- **Colunas ignoradas:** Seleção, Capacidade mola (sempre 0), Tipo do Produto (sempre "Público"), Código Produto e Código de barras.
- **Problemas de qualidade nos dados reais:**
  - espaços sobrando em códigos e descrições;
  - a mesma categoria escrita de formas diferentes ("Congelados" e "congelados"), além de categorias vazias ou "Sem Categoria";
  - Código Produto às vezes diferente do código de barras (prefixo "P_", zero à esquerda, ID no lugar do EAN). Por isso a chave é o **ID produto**;
  - duas linhas com a mesma descrição, mas IDs e preços diferentes.

### 5.2 Relatório "Total de vendas por produto" (aba "Relatório")

`ID | Código | Descrição | Categoria | Preço de referência | Preço médio | Qtd. vendida | Valor Vendido`

- **Uma linha por produto vendido no período.** A ligação com o estoque é **ID = ID produto**. No arquivo real, todo produto vendido que ainda está no planograma casou pelo ID.
- **O arquivo não informa o período.** O sistema MUST pedir as datas de início e fim. No exemplo real, 21/09/2026 a 19/12/2026 (90 dias), o máximo que o sistema de gestão exporta.
- **Linhas em branco** podem aparecer no final.
- **"Preço de referência" não é confiável** (muitos 0 e 1) e não deve ser usado como custo.
- **Produtos vendidos que saíram do planograma** podem aparecer. No arquivo real há uma linha de salgadinhos e uma cerveja nessa situação.
- **Produto do planograma sem linha de vendas** conta como zero vendas no período.

## 6. Saída: lista de compras em Excel

- **Lista completa**, com todas as categorias. Quem retira o que vai por pedido a fornecedor é o setor de pedidos, depois. Por isso:
  - a lista precisa ser fácil de editar (uma linha por item);
  - o **total geral representa o investimento da semana inteira**.
- **Legível no celular:** poucas colunas, texto curto, sem fórmulas nem macros (os valores já vêm calculados).
- **Itens agrupados por categoria**, com subtotal por categoria e **TOTAL PREVISTO**.
- **Colunas da lista principal:** Produto | Quantidade (com a embalagem quando houver, ex.: "36 (3 × 12)") | Preço de compra estimado | Total.
- **Aba de detalhe:** atual, par, venda semanal e motivo da sugestão.
- **Valores** em R$ com 2 casas. O total do item é calculado com o preço de compra sem arredondar, como na planilha manual: 12 × 2,6733 = R$ 32,08.
- **Aba "Revisar":** o que ficou fora da compra mas merece atenção, cada item com o motivo:
  - duplicados suspeitos;
  - itens sem venda no período;
  - possível mercadoria não lançada;
  - itens vendidos fora do planograma;
  - itens com estoque alto.
- O **nome do arquivo** leva a data da lista.
- Como a saída não tem fórmulas, os ajustes do comprador precisam ser feitos **antes do download**. Se ele editar o Excel depois, os totais ficam errados.

## 7. Regras de negócio

### 7.1 Validadas (relato do comprador, respostas do negócio e listas manuais)

- **RN-01** Preço de compra estimado = preço de venda × (1 − 33%). O percentual é ajustável; o padrão é 33%.
- **RN-02** Total do item = quantidade × preço de compra. Total geral = soma dos itens.
- **RN-03** Só entram na lista os itens com quantidade a comprar maior que zero.
- **RN-04** A decisão parte da comparação entre nível de par e quantidade atual (par 10, atual 3 → 7).
- **RN-05** O par equivale à venda mensal, e a compra é semanal. Por isso não se pede o total nos itens de giro alto (caso Coca-Cola).
- **RN-06** Um produto com mais de um cadastro não pode gerar pedido em dobro. Também não pode gerar pedido baseado no código que fica sempre zerado (ver seção 8).
- **RN-07** A quantidade atual já inclui o depósito. A conferência física antes de fechar serve para pegar mercadoria não lançada ou lançada no cadastro errado.
- **RN-08** As embalagens dependem do produto. Nas bebidas: refrigerante de 2 L e 1,5 L em fardo de 6, lata em fardo de 12, cerveja em 6 ou 12, conforme o produto.
- **RN-09** Item de giro baixo não é completado até o par, para não virar estoque parado.
- **RN-10** Item de giro baixo e relativamente caro (ex.: azeite) só é pedido quando o estoque chega a 1 unidade.
- **RN-11** A lista gerada é completa. O setor de pedidos retira o que é pedido direto aos fornecedores, e o comprador busca o restante no distribuidor de bebidas e no atacadista.

### 7.2 Candidatas, que MUST ser confirmadas

Estas regras saem dos dados e do pedido de usar o histórico de vendas como guia. Pela constituição (princípio II), elas ficam marcadas **"a confirmar"** até o comprador validar, e os parâmetros são ajustáveis.

- **RC-01 (venda semanal):** Qtd. vendida ÷ (dias do período ÷ 7), somando os códigos equivalentes.
- **RC-02 (gatilho):** só compra quando o estoque do grupo (somando os códigos equivalentes) fica abaixo de **X semanas** de venda.
  - Hipótese: X ≈ 1, o suficiente para chegar até a entrega desta semana.
  - Confere com a Coca: ela vende ~18 por semana, e o comprador pede abaixo de ~20.
- **RC-03 (quantidade):** um lote de cerca de **Y semanas** de venda, arredondado para a embalagem.
  - Hipótese: Y ≈ 2, o suficiente para chegar até a entrega da semana seguinte. Confere com a Coca: 2 × 18 ≈ 36.
  - Com RN-09, essa regra também vale para os itens de giro baixo, que não são completados até o par.
- **RC-04 (teto):** a sugestão não passa de par − atual, a não ser pelo arredondamento da embalagem.
- **RC-05 (sem venda):** produto com atual 0 e nenhuma venda no período não entra automaticamente. Vai para "Revisar", porque pode ser código inativo, duplicado ou uma ruptura longa.
- **RC-06 (ruptura):** produto que vende e está com atual 0 aparece com prioridade, respeitando RC-11.
- **RC-07 (estoque alto):** estoque acima de **N semanas** de venda gera alerta. Hipótese: N = 8.
- **RC-08 (fora do planograma):** produto vendido no período mas fora do planograma vai para "Revisar" e nunca é comprado automaticamente.
- **RC-09 (limites de RN-09 e RN-10):**
  - "giro baixo" = vende **menos de 1 por semana**;
  - "relativamente caro" = preço de venda **a partir de R$ 20**;
  - a quantidade a pedir quando um item caro de giro baixo chega a 1 unidade ainda está em aberto.

  Nos dados: ~100 itens vendem menos de 1 por semana; 22 custam R$ 20 ou mais, e 21 desses vendem menos de 1 por semana.
- **RC-10 (arredondamento):** para o múltiplo de embalagem **mais próximo, com mínimo de 1 embalagem**.
  - Isso reproduz as listas de março: 9 → 12, 16 → 12, 8 → 6 e 4 → 12.
  - Produto sem embalagem conhecida é comprado por unidade.
  - As embalagens padrão das bebidas vêm da RN-08, e o comprador pode registrar exceções por produto (ex.: Monster 473 ml = 6).
- **RC-11 (possível item não lançado):** se um produto estava na lista da semana anterior e continua com atual 0, o sistema avisa "confira se a compra foi lançada no sistema" e só o inclui com confirmação do comprador.
  - Ataca a causa provável do caso KitKat.
  - Precisa da lista anterior: a lembrada pelo sistema ou a reenviada pelo comprador.

Toda sugestão mostra o motivo em linguagem simples, por exemplo: "vende ~18/sem · tem 4 · sugerido 36 (3 × 12)". Assim o comprador confere e ajusta rápido.

## 8. O ponto mais crítico: produto que existe, mas o sistema mostra zerado

**O incidente:** o comprador pedia KitKat toda semana porque o sistema mostrava zero. O estoque passou de 150 unidades.

**Causas:**
- **Causa provável, segundo o negócio:** mercadoria não lançada ou não cadastrada, sem visibilidade no sistema.
- **Nos dados de hoje:** há dois cadastros de KitKat ao leite. O antigo está sempre zerado e sem venda; o novo é o que vende.

As duas causas têm o mesmo sintoma, e o sistema precisa se proteger das duas (RN-06, RN-07, RC-05 e RC-11).

**Tipos de cadastro problemático que existem nos dados de hoje:**

| Tipo | Exemplos |
|---|---|
| Código antigo e código novo do mesmo produto (troca de embalagem ou gramatura, recadastro) | KitKat ao leite; Snickers 42 g/45 g × 40 g; Alpino 85 g × 80 g; Café Melitta 250 g; Veja Multiuso; lasanhas Seara |
| Código promocional | "Galak 80g 20% grátis" × Galak 80 g |
| Marca substituta para a mesma necessidade | água 1,5 L Crystal × Minalba |
| Estoque em um código e venda no outro | creme dental Colgate Tripla Ação 90 g: somando os dois, não há necessidade |
| Item descontinuado que continua no planograma com par > 0 | sabores e tamanhos que saíram de linha; pela regra cega, geram compra toda semana |

**Não são duplicados:**

- sabores e tamanhos diferentes que vendem de verdade: Fanta Laranja × Uva, Coca × Coca Zero, lata × 2 L;
- mesma descrição com preços diferentes e os dois códigos vendendo (doce de leite Frimesa 400 g a R$ 12,50 e a R$ 14,90). Só o comprador pode classificar esses casos.

**O que o sistema precisa fazer:**

1. **Sugerir grupos candidatos**, com o motivo de cada um:
   - nome parecido na mesma categoria;
   - um código sem venda e sem estoque ao lado de um ativo;
   - termos promocionais;
   - variação de gramatura.
2. **Deixar o comprador decidir** cada grupo: mesmo produto, substituto, não relacionado ou inativo.
3. **Lembrar as decisões** nas semanas seguintes.
4. **Avaliar a necessidade por grupo**, somando estoque e vendas de todos os códigos.
5. **Sugerir a compra só no código principal.**
6. **Detectar casos novos toda semana**, porque os recadastros continuam acontecendo.

## 9. O que os dados reais de 19/12/2026 mostram (agregados)

- **~58% dos produtos** estão com quantidade atual 0.
- **~110 produtos** estão com atual 0 e nenhuma venda em 90 dias:
  - mais de uma dezena são códigos antigos de produtos que hoje vendem por outro código;
  - o restante são itens descontinuados ou fora de época que continuam no planograma com par > 0.
- A regra "par − atual para tudo abaixo do par" pediria **~300 itens**, e **~40% do valor** iria para produtos que não venderam nada em 90 dias.
- O par fica perto da venda mensal sobretudo nos itens de maior giro. Na mediana, o par é ~2× a venda mensal; em 1/4 dos itens, é 5× ou mais. Sozinho, o par superestima a compra.
- **~100 itens vendem menos de 1 por semana.** Dos 22 que custam R$ 20 ou mais, 21 vendem menos de 1 por semana: o caso do azeite é a regra, não a exceção.
- **Bebidas:** ~19 garrafas de 1,5 a 2,5 L, ~12 latas sem álcool e ~11 latas de cerveja ou drinks. As embalagens padrão da RN-08 cobrem a maior parte das bebidas.

## 10. Casos de aceitação obrigatórios

Os números são arredondados de casos reais. Os testes automatizados usam versões fictícias equivalentes. Os casos 1a, 2, 5 e 7 dependem das regras candidatas e mudam se elas mudarem.

1. **Par como teto:** par 10, atual 3, vende ~4 por semana → sugere 7. O lote de 2 semanas daria 8, mas o teto é par − atual.
1b. **Giro baixo:** par 10, atual 3, vende ~1 por mês → sugere 0. Não completa o par (RN-09).
2. **Coca-Cola lata:** vende ~18 por semana, fardo de 12.
   - atual 15 → sugere 36 (3 × 12);
   - atual 32 → sugere 0;
   - atual entre 20 e 30 → comportamento a confirmar.
3. **Azeite** (R$ 26,99, vende ~1 por mês):
   - atual 2 → sugere 0;
   - atual 1 → sugere a quantidade mínima definida pelo comprador (RN-10).
4. **Embalagens:** cada caso abaixo, assumindo arredondamento para o mais próximo, com mínimo de 1 embalagem (a confirmar):

   | Produto | Precisa | Sugere |
   |---|---|---|
   | Refrigerante 2 L | ~10 | 12 (2 × 6) |
   | Lata de refrigerante | ~31 | 36 (3 × 12) |
   | Monster 473 ml, com exceção registrada | ~8 | 6 |
5. **KitKat:** o código A (par 24, atual 0, sem vendas) e o código B (par 70, atual ~20, ~8 vendas por semana) são o mesmo produto.
   - O código A nunca gera compra.
   - A avaliação usa o grupo e, se houver compra, ela sai no código B.
   - A regra cega pediria 24 + ~50.
6. **Snickers:** três códigos antigos (atual 0, sem vendas, par 20–40) e três novos ativos. Nenhum pedido sai nos antigos (a regra cega pediria ~80 unidades a mais só neles).
7. **Item possivelmente não lançado:** estava na lista da semana anterior e continua com atual 0 → aparece com alerta e só entra com confirmação do comprador (RC-11).
8. **Galak promocional e Alpino 85 g × 80 g:** o código promocional ou antigo não gera pedido separado.
9. **Água 1,5 L:**
   - Crystal: par 20, quase sem venda;
   - Minalba: par 8, 4 a 5 vendas por semana;
   - as duas estão zeradas.

   O sistema não soma os dois pares. Sugere só a marca ativa, se o comprador confirmar que são substitutas.
10. **Colgate:** como são o mesmo produto, o grupo tem 12 unidades e não há compra.
    - código A: atual 0, vende ~1 por semana;
    - código B: atual 12, nenhuma venda.
11. **Variações:** Fanta Laranja e Fanta Uva são avaliadas separadamente, sem alerta de duplicado.
12. **Preço:** venda R$ 3,99 → compra R$ 2,67. Doze unidades → R$ 32,08. O total geral é a soma dos itens.
13. **Descontinuado:** atual 0, sem vendas e sem "irmão" ativo → fica fora da compra e aparece em "Revisar".
14. **Vendido fora do planograma:** aparece em "Revisar" e não é comprado.
15. **Conferência física:** o comprador zera um item sugerido porque achou mercadoria não lançada → os totais são recalculados na hora.
16. **Lista completa:** itens de todas as categorias aparecem, inclusive os que o setor de pedidos depois retira para pedir direto ao fornecedor. Nenhuma categoria fica de fora por padrão.
17. **Erros de entrada:** coluna "Nível de par" ausente, arquivo de vendas enviado no lugar do de estoque, período não informado ou arquivo `~$`. Em todos os casos aparece uma mensagem em português dizendo arquivo, aba, coluna ou linha, e nenhuma lista é gerada.

## 11. Funcionalidades (base para histórias independentes e priorizadas)

- **P1 — Gerar a lista sugerida:**
  - enviar os dois arquivos e informar o período;
  - validar a estrutura;
  - calcular as sugestões pelas regras e com o motivo de cada uma;
  - arredondar as bebidas pelas embalagens padrão da RN-08;
  - deixar de fora os códigos mortos (RC-05);
  - baixar o Excel com a lista completa e a aba "Revisar".
- **P1 — Revisar antes de baixar:**
  - editar a quantidade, remover um item ou incluir um item do planograma;
  - ver os totais recalculados na hora.

  É aqui que acontecem o "feeling" e a conferência física (RN-07). A revisão é necessária porque a saída não tem fórmulas.
- **P2 — Proteção contra produto invisível:**
  - equivalências com memória: confirmar ou recusar grupos de duplicados e substitutos e marcar inativos, com as decisões valendo nas semanas seguintes;
  - alerta de possível item não lançado (RC-11).
- **P3 — Embalagens por produto:** exceções às embalagens padrão das bebidas (ex.: Monster = 6) e embalagens de outras categorias, lembradas entre semanas.
- **P3 — Parâmetros e backup:** ajustar 33%, X, Y, N e os limites de giro baixo e de item caro. Exportar e importar as configurações em arquivo.
- **P3, a confirmar — Separar por canal de compra:** abas "pedido a fornecedores", "distribuidor de bebidas" e "atacadista", com subtotais. Isso dispensaria o setor de pedidos de apagar linhas à mão (ver pendência 15.2-C).

## 12. Casos de borda

- Atual maior que o par.
- Necessidade menor que a menor embalagem (ex.: precisa de 2 e o fardo é de 12). Segue a regra de arredondamento e o item é sinalizado.
- Preço zerado ou ausente: não dá para calcular o custo, então o item vai para "Revisar".
- Período com menos de 4 semanas ou datas incoerentes geram aviso.
- Arquivo vazio, aba com outro nome ou coluna renomeada.
- Números com vírgula ou com ponto.
- Produto novo com histórico parcial e ruptura durante o período: as vendas ficam subestimadas, e o sistema deve sinalizar quando conseguir perceber.
- Mesma descrição em dois IDs.
- Categoria vazia.
- Linhas em branco.
- Mercadoria em trânsito na hora da lista. É rara; o comprador ajusta na revisão.
- Planograma com mais de 1.000 produtos: a lista continua rápida no celular.

## 13. Critérios de sucesso

- O comprador vai dos dois relatórios até a lista final **em até 15 minutos** no celular.
- **Nenhum** pedido sai em dobro para um grupo confirmado.
- **Nenhum** item sem venda no período é incluído sem decisão explícita do comprador.
- **Nenhum** item de giro baixo é sugerido só para completar o par.
- Em validação local, com pelo menos 3 semanas reais comparadas com a lista que o comprador faria à mão:
  - **pelo menos 80%** das quantidades sugeridas são aceitas sem edição ou ficam a no máximo 1 embalagem de diferença;
  - o total fica dentro de **±15%**.
- **100%** dos erros de entrada indicam em português o arquivo, a aba, a coluna ou a linha.
- A lista abre nos apps de planilha de celular mais comuns, sem fórmulas e sem rolagem lateral na visão principal.
- Nenhum conteúdo dos arquivos sai do aparelho do usuário.
- Nenhuma sugestão leva um produto a mais de N semanas de cobertura. A exceção é quando a menor embalagem já passa disso, e nesse caso o item é sinalizado. O objetivo é não repetir o caso dos 150 KitKats.

## 14. Fora de escopo

- Integração automática com o sistema de gestão (os relatórios continuam sendo baixados à mão).
- Fazer os pedidos aos fornecedores e cotar preços.
- Login, contas, servidor e banco de dados.
- Corrigir cadastros ou lançamentos no sistema de gestão: o sistema só aponta os problemas.
- Controle de mercadoria em trânsito.
- Previsão estatística avançada e sazonalidade automática (a v1 usa a média do período).
- Controle de validade e de perdas.

## 15. Respostas e pendências

### 15.1 Respostas do negócio (19/12/2026)

1. **Depósito:** aparece na quantidade atual. O caso do KitKat provavelmente foi mercadoria não lançada ou não cadastrada, sem visibilidade no sistema.
2. **Mercadoria em trânsito:** não é comum, mas acontece.
   - A lista é feita no domingo e os pedidos aos fornecedores na segunda ou terça.
   - Quando a mercadoria chega, a equipe faz inventário e abastecimento e atualiza o sistema antes da próxima lista.
3. **Giro baixo:** não se completa o par, para não ficar com estoque parado. Se o item é de giro baixo e relativamente caro (ex.: azeite), só é pedido quando chega a 1 unidade.
4. **Embalagens:** dependem do produto. Nas bebidas, que são os itens principais:
   - refrigerante de 2 L ou 1,5 L: fardo de 6;
   - latas: 12;
   - cervejas: 6 ou 12.
5. **Fornecedores:** depois de gerada, a lista vai para outro setor, que retira tudo o que pode ser pedido ao fornecedor. O comprador só busca no distribuidor de bebidas e no atacadista o que for necessário.

### 15.2 Pendências (podem ser resolvidas no `/speckit-clarify`)

- **A.** Quais são os limites de "giro baixo" e de "relativamente caro"? A proposta é menos de 1 venda por semana e a partir de R$ 20. E quando o item caro chega a 1 unidade, quanto se pede: 1 unidade, a menor embalagem ou algumas semanas de venda?
- **B.** Arredondamento de embalagem: para cima, para baixo ou para o mais próximo (proposta: mais próximo, mínimo 1 embalagem)? Fora das bebidas, quais produtos têm embalagem? As listas de março sugerem leite 12, Toddynho 27, Trident 21 e bala de goma 30.
- **C.** Ajudaria se o sistema já separasse a lista por canal de compra (pedido a fornecedor, distribuidor de bebidas, atacadista)? Quem sabe o canal de cada produto? Hoje o setor de pedidos apaga as linhas à mão.
- **D.** Gatilho (X) e lote (Y) em semanas: X ≈ 1 e Y ≈ 2 conferem? Variam por categoria (perecíveis, congelados, sorvetes)?
- **E.** O "Mínimo crítico" tem algum papel na decisão?
- **F.** Marcas substitutas (água Crystal × Minalba) contam como um item só?
- **G.** Os 33% valem para todas as categorias? Bebidas e cervejas costumam ter margem menor.
- **H.** O histórico de setembro a dezembro serve para o verão e para datas especiais, ou precisa de ajuste manual?
- **I.** O alerta de possível item não lançado (RC-11) é útil? Ele exige que o sistema conheça a lista da semana anterior.

## 16. Instruções para quem escrever a spec

- **Nome curto da feature:** `lista-compras-semanal`.
- **Campo "Input" do template:** um resumo de uma linha e a referência a este arquivo, não o texto inteiro.
- **Idioma e escopo:** escrever em português do Brasil, mantendo os títulos e a ordem do template. Foco no quê e no porquê: nada de tecnologia, frameworks ou bibliotecas.
- **Constituição** (`.specify/memory/constitution.md`):
  - **I** — cada regra com ID, descrição, entrada, saída e exemplo;
  - **II** — não inventar nem "melhorar" regras; toda dúvida vira pendência;
  - **III** — processamento só no navegador, os arquivos nunca saem do aparelho;
  - **IV** — Excel de entrada e de saída, pensado para o celular, com erros claros em português;
  - **V** — simplicidade: cada recurso além de enviar, processar, revisar e baixar precisa de justificativa (duplicados e item não lançado já têm o caso KitKat);
  - **VI** — testes a partir dos exemplos.
- **Regras:** incluir uma subseção de regras de negócio com as RN (validadas) e as RC (a confirmar), cada uma com origem e status.
- **Marcadores de dúvida:** no máximo 3 `[NEEDS CLARIFICATION]`, para as pendências 15.2-A, 15.2-B e 15.2-C. As demais entram em Assumptions como "Pendências com o comprador".
- **Cenários de aceitação:** incluir todos os casos da seção 10.
- **Histórias:** independentes e priorizadas; a P1 sozinha já precisa ser utilizável.
- **Dados:** exemplos e testes usam dados fictícios ou anonimizados. A validação com dados reais é feita só localmente.
