# Contrato: planilhas de entrada

**Requisitos**: FR-001 a FR-007 · constituição, princípio IV · modelo em [data-model.md](../data-model.md), seção 1.

## Aceitação do arquivo

- Só aceita arquivo `.xlsx` com conteúdo de pasta de trabalho Excel válida.
- Recusa arquivo cujo nome começa com `~$`, que é o arquivo de trava do Excel.
- Recebe dois arquivos por geração, em qualquer ordem, enviados juntos ou um de cada vez.

## Reconhecimento pelo conteúdo (FR-002)

- Em cada aba, a primeira linha não vazia é o cabeçalho.
- Os nomes de coluna são comparados sem diferença de maiúsculas e minúsculas, acentos e espaços sobrando.
- **Relatório de estoque** é a aba que tem a coluna "ID produto" e pelo menos uma entre "Nível de par" e "Quant. atual". Se faltar alguma coluna obrigatória, a mensagem diz qual (ver "Mensagens"), em vez de dizer só que o relatório não foi reconhecido.
- **Relatório de vendas** é a aba que tem as colunas "ID" e "Qtd. vendida", sem as colunas "Nível de par" e "ID produto".
- O nome do arquivo, o nome da aba e a ordem de envio não importam. Se um arquivo tiver mais de uma aba reconhecível, vale a primeira.

## Colunas

| Relatório | Obrigatórias | Usadas se existirem | Ignoradas |
|-----------|--------------|---------------------|-----------|
| Estoque | ID produto, Descrição Produto, Categoria produto, Preço, Nível de par, Quant. atual | — | Seleção, Código Produto, Código de barras, Capacidade mola, Mínimo crítico, Tipo do Produto e qualquer outra |
| Vendas | ID, Qtd. vendida | Descrição, Categoria | Código, Preço de referência, Preço médio, Valor Vendido e qualquer outra |

## Valores

- Linhas em branco são ignoradas. No estoque, também as linhas sem ID produto e sem descrição, que são rodapés de total.
- Textos perdem os espaços nas pontas, e espaços repetidos viram um.
- Números podem vir como número ou como texto com vírgula ou ponto ([research.md](../research.md), D-08, item 9).
- Preço vazio ou zero manda o item para "Revisar" (FR-014).
- Nível de par ou Quant. atual vazios valem 0.
- Texto que não é número em coluna numérica dá erro na linha. Preço, nível de par e quantidade vendida negativos também dão erro. A quantidade atual pode vir negativa: é calculada como 0 e sinalizada (research D-08, item 7).
- No estoque, linha com descrição e sem ID produto, ou com ID e sem descrição, dá erro. No relatório de vendas, linha com quantidade e sem ID é ignorada, com um aviso.
- Categoria segue a FR-006: vazia ou "Sem Categoria" vira "Sem categoria", e categorias que diferem só em maiúsculas e minúsculas viram uma.
- ID repetido no relatório de estoque dá erro com as linhas. ID repetido no relatório de vendas tem as quantidades somadas.

## Lista da semana anterior (opcional)

Um arquivo `lista-compras-*.xlsx` gerado por este app (FR-023, [saida-lista-xlsx.md](./saida-lista-xlsx.md)). Não é um relatório: é lido à parte, no campo "Lista da semana anterior".

- A aba **Detalhe** é obrigatória e precisa das colunas **ID** e **Revisado**. A coluna "Produto" é usada, se existir, para mostrar o nome. O nome da aba e o das colunas não diferenciam maiúsculas, minúsculas e acentos.
- Ficam só as linhas com **Revisado** maior que 0. Um ID repetido tem as quantidades somadas. Uma lista sem nenhuma linha assim também vale: não há o que avisar.
- A data da lista vem da primeira linha da aba "Lista" ("Lista de compras — 13/12/2026"). Sem ela, vem do nome do arquivo (`lista-compras-2026-12-13.xlsx`). Datas que não existem, como 31/02, não valem.
- A ordem das conferências é a aba Detalhe, as colunas e a data.

## Mensagens

Com qualquer erro, nenhuma lista é gerada (FR-003). Avisos aparecem, mas não bloqueiam. Todos os textos são em pt-BR.

| Situação | Tipo | Mensagem (exemplo) |
|----------|------|--------------------|
| Arquivo de trava do Excel | erro | O arquivo "~$Relatório_estoque.xlsx" é um arquivo temporário do Excel. Feche a planilha no Excel e envie o arquivo original. |
| Arquivo que não é .xlsx | erro | O arquivo "estoque.csv" não é uma planilha Excel (.xlsx). |
| Relatório não reconhecido | erro | Não encontrei um relatório de estoque nem de vendas em "planilha.xlsx". O de estoque precisa das colunas ID produto, Nível de par e Quant. atual. O de vendas precisa das colunas ID e Qtd. vendida. |
| Dois relatórios do mesmo tipo | erro | Os dois arquivos são relatórios de estoque. Envie um relatório de estoque e um de vendas. |
| Falta um relatório | erro | Falta o relatório de vendas. |
| Arquivo .xlsx que não abre (corrompido ou com senha) | erro | Não consegui abrir o arquivo "quebrado.xlsx". Confira se é uma planilha Excel (.xlsx) sem senha. |
| Coluna obrigatória faltando | erro | No arquivo "Relatório_estoque.xlsx", aba "Estoque", falta a coluna "Nível de par". |
| Valor que não é número | erro | No arquivo "Relatório_estoque.xlsx", aba "Estoque", linha 12: "abc" na coluna "Quant. atual" não é um número. |
| Célula obrigatória vazia | erro | No arquivo "Relatório_estoque.xlsx", aba "Estoque", linha 12: a coluna "ID produto" está vazia. |
| Valor negativo onde não cabe | erro | No arquivo "Relatório_estoque.xlsx", aba "Estoque", linha 12: "-5" na coluna "Preço" não pode ser negativo. |
| ID repetido no estoque | erro | No arquivo "Relatório_estoque.xlsx", aba "Estoque", o ID produto 337 aparece nas linhas 12 e 87. |
| Vendas sem ID | aviso | No arquivo "Vendas.xlsx", aba "Relatório", 2 linhas com vendas e sem ID foram ignoradas. |
| Lista anterior sem a aba Detalhe | erro | O arquivo "lista-compras-2026-12-13.xlsx" não parece uma lista gerada por este app: falta a aba Detalhe. |
| Lista anterior sem as colunas ID e Revisado | erro | O arquivo "lista-compras-2026-12-13.xlsx" não parece uma lista gerada por este app: a aba Detalhe não tem as colunas ID e Revisado. |
| Lista anterior sem data | erro | O arquivo "lista.xlsx" não parece uma lista gerada por este app: não encontrei a data da lista. |
| Lista anterior que não abre | erro | Não consegui abrir o arquivo "quebrado.xlsx". Confira se é uma planilha Excel (.xlsx) sem senha. |
| Período não informado | erro | Informe a data de início e a de fim das vendas. |
| Fim antes do início | erro | A data de fim (01/12/2026) vem antes da data de início (21/12/2026). |
| Período curto | aviso | O período tem 20 dias. Com menos de 4 semanas, a venda semanal fica menos confiável. |
| Ajuste da semana inválido | erro | O ajuste da semana para "Bebidas" precisa ser um número maior que zero. |
| Ajuste sem categoria | erro | Escolha a categoria do ajuste da semana de 30. |
| Categoria repetida no ajuste | erro | O ajuste da semana para "Bebidas" aparece mais de uma vez. |
