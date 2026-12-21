# Contrato: arquivo da lista de compras (.xlsx)

**Requisitos**: FR-016, FR-017, FR-018, FR-021, FR-023, FR-029, FR-030, SC-007, SC-009 · constituição, princípio IV · decisão em [research.md](../research.md), D-10.

## Arquivo

- Nome: `lista-compras-AAAA-MM-DD.xlsx`, com a data da geração.
- Fórmulas só na aba "Lista" (preço de compra, total do item, subtotais e TOTAL PREVISTO). Sem macros, abas ocultas ou células mescladas. As abas "Detalhe" e "Revisar" têm só valores.
- Cada fórmula é gravada com o resultado já calculado (o app calcula e guarda junto, em `<v>`). Assim o total aparece também em visualizadores que não calculam, como a prévia de arquivo do celular. Ao abrir no Excel, a planilha recalcula.
- As fórmulas não começam com "=" no arquivo (é o formato do .xlsx; o Excel mostra o "=").
- Três abas, nesta ordem: "Lista", "Detalhe" e "Revisar".

## Aba "Lista": a visão principal, pensada para o celular

- **Linha 1**: "Lista de compras — 20/12/2026".
- **Linha 2**: "Vendas de 21/09/2026 a 19/12/2026 (90 dias)". Quando há ajuste da semana, acrescenta " · Ajuste da semana: Bebidas +30%".
- **Linha 3**: em branco.
- **Linha 4**: cabeçalho Produto | Par | Qtd | Preço venda | Preço compra | Total | Observações.
- **Blocos de categoria**, em ordem alfabética:
  - uma linha com o nome da categoria, em negrito;
  - os itens: primeiro os de prioridade (vendem e estão zerados), depois em ordem de descrição, com os similares lado a lado;
  - uma linha "Subtotal <categoria>", em negrito.
- **Última linha**: "TOTAL PREVISTO", em negrito.

| Coluna | Conteúdo | Formato |
|--------|----------|---------|
| Produto | a descrição original do planograma, sem nada acrescentado | texto com quebra de linha; largura de ~30 caracteres |
| Par | nível de par do produto no planograma | número |
| Qtd | quantidade a comprar (a que o comprador revisou) | sempre número |
| Preço venda | preço de venda do planograma | número em R$, com 2 casas |
| Preço compra | preço de compra estimado (RN-01) | fórmula `<Preço venda> × (1 − percentual de compra)`, por exemplo `D7*(1-0.33)`; R$ com 2 casas |
| Total | total do item, subtotal ou TOTAL PREVISTO (RN-02) | fórmula, R$ com 2 casas (abaixo) |
| Observações | tudo o que o app acrescenta sobre o item (abaixo) | texto com quebra de linha; largura de ~40 caracteres |

A coluna G, "Observações", é sempre a última e nenhuma fórmula depende dela. O comprador pode ocultá-la (ou apagá-la) sem mudar nenhum total, e o nome do produto continua exatamente como no planograma.

As fórmulas, sem arredondar o preço de compra (RN-02):
- total do item: `<Qtd> × <Preço compra>`, por exemplo `C7*E7`;
- subtotal da categoria: `SUM` dos totais dos itens dela, por exemplo `SUM(F6:F14)`;
- subtotal do canal (US6): `SUM` das linhas de subtotal das categorias dele, por exemplo `SUM(F15,F20)`;
- TOTAL PREVISTO: `SUM` das linhas de subtotal (das categorias, ou dos canais quando há canais), por exemplo `SUM(F15,F19,F22)`. Sem nenhum item, o TOTAL PREVISTO é só o número 0.

Como a Qtd é sempre um número, a embalagem vai nas observações, quando a quantidade fecha embalagens inteiras de mais de 1 unidade: "3 × 12" (3 embalagens de 12). Antes ela ficava na coluna Qtd, como "36 (3 × 12)".

As observações vão na coluna G, separadas por " · ", e a coluna fica em branco quando o item não tem nenhuma:
- "ZERADO": o item vende e está zerado, então é prioridade (RC-06);
- marca similar (RN-19), comparando as vendas do período dentro do grupo:
  - item que vende menos que outro do grupo: "similar: <o que mais vende>, que vende mais — pode ser removido";
  - item que mais vende: "similar: <os outros>", como na US3, cenário 3 ("similar: Pullman");
  - item empatado no topo: "similar: <os outros empatados>, que vende igual";
- "passa de 8 semanas (embalagem)": a embalagem mínima leva o produto acima de N semanas de cobertura (SC-009). O número segue o parâmetro N;
- "passa de 8 semanas (mínimo de 1)": a compra é de 1 unidade e leva o produto acima de N semanas;
- "passa de 8 semanas", sem causa: a quantidade da própria regra passa de N (research D-08, item 10).

A ordem das observações é: ZERADO, similar, passa de N semanas e a embalagem.
- embalagem: "3 × 12", só quando a quantidade fecha embalagens inteiras de mais de 1 unidade.

Com canais registrados (US6, FR-029), os blocos de categoria ficam dentro de blocos de canal, e a aba "Lista" passa a ter esta ordem:
- um bloco por canal, só dos canais que têm itens, em ordem fixa: "Pedido a fornecedores", "Distribuidor de bebidas", "Atacadista" e "Canal a definir" (os produtos sem canal registrado);
- dentro do canal:
  - uma linha com o nome do canal, em negrito, com as outras colunas em branco;
  - os blocos de categoria, em ordem alfabética, cada um com a linha da categoria, os itens e o "Subtotal <categoria>" (só dos itens daquele canal);
  - uma linha "Subtotal <canal>", em negrito, com o total do canal na coluna Total;
- no fim, o "TOTAL PREVISTO", que continua sendo o total da semana inteira.

A mesma categoria pode aparecer em mais de um canal. As abas "Detalhe" e "Revisar" não mudam. Sem nenhum item com canal, a aba "Lista" é a única de antes.

Exemplo com dados fictícios:

| Produto | Par | Qtd | Preço venda | Preço compra | Total | Observações |
|---------|-----|-----|-------------|--------------|-------|-------------|
| **Bebidas** | | | | | | |
| Refrigerante cola lata 350 ml | 60 | 36 | R$ 4,99 | R$ 3,34 | R$ 120,36 | 3 × 12 |
| **Subtotal Bebidas** | | | | | **R$ 120,36** | |
| **Mercearia** | | | | | | |
| Pão de forma marca A 400 g | 20 | 6 | R$ 9,99 | R$ 6,69 | R$ 40,16 | similar: Pão de forma marca B 400 g |
| Pão de forma marca B 400 g | 20 | 2 | R$ 9,99 | R$ 6,69 | R$ 13,39 | similar: Pão de forma marca A 400 g, que vende mais — pode ser removido |
| **Subtotal Mercearia** | | | | | **R$ 53,55** | |
| **TOTAL PREVISTO** | | | | | **R$ 173,91** | |

O preço de venda do refrigerante é R$ 4,99 e o dos pães, R$ 9,99. Os totais são calculados sem arredondar o preço de compra (RN-02).

O mesmo exemplo, com os pães no pedido a fornecedores e o refrigerante no distribuidor de bebidas (preços de compra e totais iguais aos de cima). Como todos os itens têm canal, não há bloco "Canal a definir":

| Produto | Par | Qtd | Preço venda | Preço compra | Total | Observações |
|---------|-----|-----|-------------|--------------|-------|-------------|
| **Pedido a fornecedores** | | | | | | |
| **Mercearia** | | | | | | |
| Pão de forma marca A 400 g | 20 | 6 | R$ 9,99 | R$ 6,69 | R$ 40,16 | similar: Pão de forma marca B 400 g |
| Pão de forma marca B 400 g | 20 | 2 | R$ 9,99 | R$ 6,69 | R$ 13,39 | similar: Pão de forma marca A 400 g, que vende mais — pode ser removido |
| **Subtotal Mercearia** | | | | | **R$ 53,55** | |
| **Subtotal Pedido a fornecedores** | | | | | **R$ 53,55** | |
| **Distribuidor de bebidas** | | | | | | |
| **Bebidas** | | | | | | |
| Refrigerante cola lata 350 ml | 60 | 36 | R$ 4,99 | R$ 3,34 | R$ 120,36 | 3 × 12 |
| **Subtotal Bebidas** | | | | | **R$ 120,36** | |
| **Subtotal Distribuidor de bebidas** | | | | | **R$ 120,36** | |
| **TOTAL PREVISTO** | | | | | **R$ 173,91** | |

## Aba "Detalhe"

| ID | Produto | Categoria | Atual | Par | Venda/sem | Sugerido | Revisado | Embalagem | Regra | Motivo |
|----|---------|-----------|-------|-----|-----------|----------|----------|-----------|-------|--------|

- Tem uma linha por item sugerido ou incluído, inclusive os que o comprador zerou na revisão. Isso permite medir quanto da sugestão foi aceito (SC-005).
- "Venda/sem" usa 1 casa decimal.
- "Regra" é RN-15, RN-12, RN-16 ou "incluído".
- A coluna ID permite recarregar este arquivo como lista anterior (FR-023).

## Aba "Revisar"

| ID | Produto | Alerta | Motivo |
|----|---------|--------|--------|

O alerta é um destes textos curtos:
- "Código sem venda e zerado";
- "Vendido fora do planograma";
- "Estoque alto";
- "Sem preço";
- "Possível item não lançado";
- "Possível duplicado ou similar";
- "Estoque negativo".
