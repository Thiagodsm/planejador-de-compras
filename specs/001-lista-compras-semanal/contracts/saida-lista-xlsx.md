# Contrato: arquivo da lista de compras (.xlsx)

**Requisitos**: FR-016, FR-017, FR-018, FR-021, FR-023, FR-029, FR-030, SC-007, SC-009 · constituição, princípio IV · decisão em [research.md](../research.md), D-10.

## Arquivo

- Nome: `lista-compras-AAAA-MM-DD.xlsx`, com a data da geração.
- Só valores: sem fórmulas, macros, abas ocultas ou células mescladas.
- Três abas, nesta ordem: "Lista", "Detalhe" e "Revisar".

## Aba "Lista": a visão principal, pensada para o celular

- **Linha 1**: "Lista de compras — 20/12/2026".
- **Linha 2**: "Vendas de 21/09/2026 a 19/12/2026 (90 dias)". Quando há ajuste da semana, acrescenta " · Ajuste da semana: Bebidas +30%".
- **Linha 3**: em branco.
- **Linha 4**: cabeçalho Produto | Qtd | Preço compra | Total.
- **Blocos de categoria**, em ordem alfabética:
  - uma linha com o nome da categoria, em negrito;
  - os itens: primeiro os de prioridade (vendem e estão zerados), depois em ordem de descrição, com os similares lado a lado;
  - uma linha "Subtotal <categoria>", em negrito.
- **Última linha**: "TOTAL PREVISTO", em negrito.

| Coluna | Conteúdo | Formato |
|--------|----------|---------|
| Produto | descrição e marcadores | texto com quebra de linha; largura de ~30 caracteres |
| Qtd | quantidade; com embalagem, no formato "36 (3 × 12)" | texto quando há embalagem; número quando não há |
| Preço compra | preço de compra estimado (RN-01) | número em R$, com 2 casas |
| Total | total do item, subtotal ou TOTAL PREVISTO (RN-02) | número em R$, com 2 casas |

Os marcadores vão no fim da descrição, separados por " · ":
- "ZERADO": o item vende e está zerado, então é prioridade (RC-06);
- marca similar (RN-19), comparando as vendas do período dentro do grupo:
  - item que vende menos que outro do grupo: "similar: <o que mais vende>, que vende mais — pode ser removido";
  - item que mais vende: "similar: <os outros>", como na US3, cenário 3 ("similar: Pullman");
  - item empatado no topo: "similar: <os outros empatados>, que vende igual";
- "passa de 8 semanas (embalagem)": a embalagem mínima leva o produto acima de N semanas de cobertura (SC-009). O número segue o parâmetro N;
- "passa de 8 semanas (mínimo de 1)": a compra é de 1 unidade e leva o produto acima de N semanas;
- "passa de 8 semanas", sem causa: a quantidade da própria regra passa de N (research D-08, item 10).

A ordem dos marcadores é: ZERADO, similar e passa de N semanas.

Com canais registrados (US6, FR-029), os blocos de categoria ficam dentro de blocos de canal, e a aba "Lista" passa a ter esta ordem:
- um bloco por canal, só dos canais que têm itens, em ordem fixa: "Pedido a fornecedores", "Distribuidor de bebidas", "Atacadista" e "Canal a definir" (os produtos sem canal registrado);
- dentro do canal:
  - uma linha com o nome do canal, em negrito, com as outras colunas em branco;
  - os blocos de categoria, em ordem alfabética, cada um com a linha da categoria, os itens e o "Subtotal <categoria>" (só dos itens daquele canal);
  - uma linha "Subtotal <canal>", em negrito, com o total do canal na coluna Total;
- no fim, o "TOTAL PREVISTO", que continua sendo o total da semana inteira.

A mesma categoria pode aparecer em mais de um canal. As abas "Detalhe" e "Revisar" não mudam. Sem nenhum item com canal, a aba "Lista" é a única de antes.

Exemplo com dados fictícios:

| Produto | Qtd | Preço compra | Total |
|---------|-----|--------------|-------|
| **Bebidas** | | | |
| Refrigerante cola lata 350 ml | 36 (3 × 12) | R$ 3,34 | R$ 120,36 |
| **Subtotal Bebidas** | | | **R$ 120,36** |
| **Mercearia** | | | |
| Pão de forma marca A 400 g · similar: Pão de forma marca B 400 g | 6 | R$ 6,69 | R$ 40,16 |
| Pão de forma marca B 400 g · similar: Pão de forma marca A 400 g, que vende mais — pode ser removido | 2 | R$ 6,69 | R$ 13,39 |
| **Subtotal Mercearia** | | | **R$ 53,55** |
| **TOTAL PREVISTO** | | | **R$ 173,91** |

O preço de venda do refrigerante é R$ 4,99 e o dos pães, R$ 9,99. Os totais são calculados sem arredondar o preço de compra (RN-02).

O mesmo exemplo, com os pães no pedido a fornecedores e o refrigerante no distribuidor de bebidas (preços de compra e totais iguais aos de cima). Como todos os itens têm canal, não há bloco "Canal a definir":

| Produto | Qtd | Preço compra | Total |
|---------|-----|--------------|-------|
| **Pedido a fornecedores** | | | |
| **Mercearia** | | | |
| Pão de forma marca A 400 g · similar: Pão de forma marca B 400 g | 6 | R$ 6,69 | R$ 40,16 |
| Pão de forma marca B 400 g · similar: Pão de forma marca A 400 g, que vende mais — pode ser removido | 2 | R$ 6,69 | R$ 13,39 |
| **Subtotal Mercearia** | | | **R$ 53,55** |
| **Subtotal Pedido a fornecedores** | | | **R$ 53,55** |
| **Distribuidor de bebidas** | | | |
| **Bebidas** | | | |
| Refrigerante cola lata 350 ml | 36 (3 × 12) | R$ 3,34 | R$ 120,36 |
| **Subtotal Bebidas** | | | **R$ 120,36** |
| **Subtotal Distribuidor de bebidas** | | | **R$ 120,36** |
| **TOTAL PREVISTO** | | | **R$ 173,91** |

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
