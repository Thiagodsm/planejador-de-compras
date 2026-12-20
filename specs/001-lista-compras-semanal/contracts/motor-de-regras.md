# Contrato: motor de regras (lógica pura)

**Requisitos**: constituição, princípios I e VI · FR-008 a FR-014, FR-019 a FR-023, FR-030 · modelo em [data-model.md](../data-model.md).

## Garantias

- O motor é feito de funções puras em `src/regras/`. Elas não usam DOM, armazenamento, rede, arquivos nem relógio; a data da geração entra como parâmetro.
- É determinístico: a mesma entrada gera a mesma saída, na mesma ordem.
- Todo item calculado traz a regra aplicada e o motivo em linguagem simples.
- Erros de entrada são tratados antes, em `src/planilhas/` ([entrada-planilhas.md](./entrada-planilhas.md)). O motor recebe dados já validados e não falha em casos de negócio.

## Operações

| Operação | Entrada | Saída | Requisitos |
|----------|---------|-------|------------|
| gerarLista | EntradaCalculo | ResultadoCalculo | FR-008 a FR-014, FR-021, FR-023, FR-030 |
| recalcularTotais | itens revisados e parâmetros | subtotais e TOTAL PREVISTO | FR-013, FR-015 |
| sugerirCandidatos | produtos, vendas, decisões e inativos | candidatos a grupo, cada um com o motivo | FR-019, FR-022 |
| incluirProduto | produto do planograma, quantidade e contexto do cálculo | ItemLista com origem `incluido` | FR-015 |

**EntradaCalculo** reúne:
- produtos e vendas;
- período e parâmetros;
- registros por produto, grupos e inativos;
- a última lista e o ajuste da semana, quando houver;
- a data da geração.

**ResultadoCalculo** reúne:
- os itens da lista e os itens para revisar;
- os candidatos a grupo pendentes;
- as confirmações pendentes de possível item não lançado (RC-11);
- os subtotais e o TOTAL PREVISTO.

## Regras por módulo

| Regras | Módulo em `src/regras/` |
|--------|-------------------------|
| RC-01 (venda semanal), RN-17 (ajuste da semana) | venda-semanal |
| RN-12 (classificação: giro baixo e item caro) | classificacao |
| RN-09, RN-10, RN-12, RN-15, RN-16, RN-18, RC-04 | quantidade |
| RN-08, RN-13 | embalagem |
| RN-01, RN-02 | precos |
| RN-06, RN-19, FR-019, FR-022 | grupos |
| RC-05, RC-06, RC-07, RC-08, RC-11, FR-014 | alertas |
| RN-03, RN-04, RN-05, RN-11 e a montagem da lista com totais | lista |

Duas regras não têm cálculo próprio no motor:
- a RN-07, conferência física, acontece na tela de revisão;
- a RN-14 é cumprida porque o Mínimo crítico é ignorado na leitura e a decisão usa a venda do período.

## Testes obrigatórios (princípio VI)

- Cada exemplo de regra RN ou RC da spec vira um teste, com o ID da regra no nome. Exemplo: "RN-15: Coca 17,5/sem, atual 23 → 24".
- Os cenários de aceitação das histórias de usuário que envolvem cálculo viram testes do motor.
- Quando o comprador muda uma regra candidata (RC), a spec e o teste mudam no mesmo commit.
