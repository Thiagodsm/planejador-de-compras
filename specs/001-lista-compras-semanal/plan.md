# Implementation Plan: Lista de compras semanal do mini mercado autônomo

**Branch**: `001-lista-compras-semanal` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-lista-compras-semanal/spec.md`

## Summary

O comprador envia, pelo celular, o relatório de estoque/planograma e o relatório de vendas do período. Ele recebe a lista de compras da semana: agrupada por categoria, com preço de compra estimado, totais e o motivo de cada sugestão. Depois revisa, ajusta e baixa a lista em Excel.

A abordagem técnica:
- site estático em TypeScript, sem framework de interface, publicado no GitHub Pages;
- as planilhas são lidas e geradas no navegador (`read-excel-file` e `write-excel-file`), sem servidor e sem nenhuma requisição depois do carregamento;
- as regras de negócio (RN e RC da spec) ficam num módulo de funções puras, com um teste por exemplo da spec;
- as decisões do comprador ficam no aparelho, com backup em arquivo: grupos, embalagens, reposições, canais, parâmetros e a última lista.

Os detalhes estão em [research.md](./research.md) (decisões D-01 a D-11), [data-model.md](./data-model.md), [contracts/](./contracts/) e [quickstart.md](./quickstart.md).

## Technical Context

**Language/Version**: TypeScript 5.x em modo estrito, compilado para JavaScript que roda no navegador. Node.js 22 (LTS) para desenvolvimento, testes e CI.

**Primary Dependencies**:
- execução: `read-excel-file` (leitura) e `write-excel-file` (escrita), ambas com licença MIT, usadas só em `src/planilhas/` (D-02);
- desenvolvimento: Vite, para o servidor e o build, e Vitest, para os testes (D-01 e D-03);
- nenhum framework de interface.

**Storage**:
- configuração do comprador em `localStorage`, na chave `planejador-compras:v1`, em JSON;
- backup num arquivo `.json` exportado e importado (D-04, [contracts/configuracao.md](./contracts/configuracao.md));
- as planilhas nunca são guardadas.

**Testing**: Vitest, com testes das regras a partir dos exemplos da spec, testes dos adaptadores de planilha e um teste ponta a ponta com planilhas fictícias (D-03). O roteiro manual está em [quickstart.md](./quickstart.md).

**Target Platform**: navegadores atuais de celular (Safari do iOS 16 ou mais novo e Chrome do Android) e de computador. O site é estático e fica no GitHub Pages.

**Project Type**: aplicação web estática, de página única, sem backend.

**Performance Goals**:
- lista sugerida em até 5 s depois do envio dos arquivos, com até 1.000 produtos, no celular (SC-010);
- subtotais e TOTAL PREVISTO recalculados sem atraso perceptível a cada edição (FR-015).

**Constraints**:
- nada das planilhas sai do aparelho, e não há requisições depois do carregamento (FR-027, SC-008, D-06);
- textos em pt-BR, e o fluxo inteiro funciona numa tela de celular (FR-028);
- o arquivo de saída tem só valores e é legível no celular sem rolagem lateral (FR-017, SC-007);
- dados reais nunca vão para o repositório (D-11).

**Scale/Scope**:
- 1 comprador e 1 aparelho por vez, com uso semanal;
- 364 produtos no planograma hoje, com meta de até 1.000;
- 19 regras validadas, 7 candidatas, 30 requisitos funcionais e 6 histórias de usuário (P1 a P3);
- 3 seções na interface: Gerar, Revisar e Configurações.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como o plano atende | Antes da pesquisa | Depois do design |
|-----------|---------------------|-------------------|------------------|
| I. Regras explícitas e rastreáveis | As regras estão na spec, com ID, entrada, saída e exemplo. O código delas fica em `src/regras/`, em funções puras sem dependência da interface, e cada módulo cita os IDs que implementa ([contracts/motor-de-regras.md](./contracts/motor-de-regras.md)). As interpretações de cálculo estão registradas (D-07 e D-08). | Passa | Passa |
| II. Fidelidade ao comprador | O plano não cria regras. As RC entram como candidatas, com os padrões da spec. As interpretações que mudam números estão registradas e vão para a validação com o comprador (lista abaixo). | Passa | Passa |
| III. 100% no navegador | Site estático, sem backend. As planilhas são lidas e geradas no navegador, e a política de segurança bloqueia conexões (D-06). A publicação é no GitHub Pages (D-05). | Passa | Passa |
| IV. Excel na entrada e na saída, pensado para o celular | A entrada `.xlsx` é reconhecida pelas colunas e validada, com erros em pt-BR que apontam arquivo, aba, coluna e linha ([contracts/entrada-planilhas.md](./contracts/entrada-planilhas.md)). A saída `.xlsx` tem 4 colunas na aba principal, só valores, agrupados por categoria ([contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md)). | Passa | Passa |
| V. Simplicidade | Sem framework de interface. Há 2 dependências de execução, justificadas (D-02), e ferramentas de desenvolvimento padrão. A interface tem três seções, com textos em pt-BR ([contracts/interface-usuario.md](./contracts/interface-usuario.md)). | Passa | Passa |
| VI. Testes das regras primeiro | Um teste por exemplo de regra, com o ID no nome, e um teste ponta a ponta com planilhas fictícias e lista esperada escrita à mão (D-03 e D-11). As tarefas de teste vêm antes das de implementação. | Passa | Passa |
| Restrições técnicas | HTML, CSS e TypeScript estáticos; leitura e escrita de `.xlsx` no cliente; layout para celular com acessibilidade básica; deploy automático a partir da `main` (D-05); dados reais fora do repositório (D-11). | Passa | Passa |
| Fluxo de desenvolvimento | Mudança de regra atualiza a spec e os testes no mesmo commit ([contracts/motor-de-regras.md](./contracts/motor-de-regras.md)). Os pull requests rodam os testes no CI. | Passa | Passa |

**Resultado**: nenhuma violação, então não há nada a justificar em Complexity Tracking.

**Pontos para confirmar com o comprador.** Não bloqueiam a implementação, e os padrões estão documentados:
- pendências G e I da spec: se os 33% valem para todas as categorias e se o alerta de possível item não lançado (RC-11) é útil;
- D-07: as bebidas que ficam por unidade até ele registrar a embalagem (energéticos, águas, sucos e refrigerante de 2,5 L);
- D-08, itens 3 e 4: se o teto do par vale mesmo quando o gatilho dispara, e se "~4 semanas" é arredondado ao inteiro mais próximo;
- D-08, item 6: se o produto sem venda e com estoque deve receber o alerta de estoque alto;
- D-08, item 10: se o item barato de giro baixo que passa de 8 semanas pela própria regra (0,45 por semana, atual 2, sugestão 2, 8,9 semanas) deve ser comprado assim, ou se a sugestão deve cair para 1;
- D-09: o volume de candidatos a grupo na primeira semana (84 pares no planograma de hoje).

## Project Structure

### Documentation (this feature)

```text
specs/001-lista-compras-semanal/
├── spec.md
├── plan.md                  # este arquivo
├── research.md              # Fase 0: decisões D-01 a D-11
├── data-model.md            # Fase 1
├── quickstart.md            # Fase 1: roteiro de validação
├── contracts/               # Fase 1
│   ├── entrada-planilhas.md
│   ├── saida-lista-xlsx.md
│   ├── configuracao.md
│   ├── motor-de-regras.md
│   └── interface-usuario.md
├── checklists/
│   └── requirements.md
└── tasks.md                 # Fase 2, criado pelo /speckit-tasks
```

### Source Code (repository root)

```text
index.html                       # página única
package.json
package-lock.json                # versões fixadas
tsconfig.json
vite.config.ts                   # caminho base do GitHub Pages; política de segurança só no build
.gitignore                       # bloqueia *.xlsx fora de tests/fixtures/
.github/workflows/
└── publicar.yml                 # testes em pull requests; testes, build e publicação na main

src/
├── main.ts                      # inicia o app e liga as seções
├── regras/                      # lógica pura: sem DOM, armazenamento, rede ou relógio
│   ├── tipos.ts                 # tipos do modelo de dados
│   ├── texto.ts                 # normalização de descrições e categorias; motivos em pt-BR
│   ├── venda-semanal.ts         # RC-01, RN-17
│   ├── classificacao.ts         # RN-12: giro baixo e item caro
│   ├── quantidade.ts            # RN-09, RN-10, RN-12, RN-15, RN-16, RN-18, RC-04
│   ├── embalagem.ts             # RN-08 (detecção pela descrição), RN-13
│   ├── precos.ts                # RN-01, RN-02
│   ├── grupos.ts                # RN-06, RN-19 e candidatos a grupo (FR-019, FR-022)
│   ├── alertas.ts               # RC-05, RC-06, RC-07, RC-08, RC-11, FR-014
│   └── lista.ts                 # RN-03, RN-04, RN-05, RN-11: gerarLista e totais
├── planilhas/                   # único lugar que usa as bibliotecas de .xlsx
│   ├── ler.ts                   # leitura e reconhecimento pelas colunas
│   ├── validar.ts               # colunas, números, IDs e mensagens de erro
│   ├── converter.ts             # linhas → modelo; a mesma função no navegador e nos testes
│   └── escrever.ts              # lista → .xlsx, com as abas Lista, Detalhe e Revisar
├── config/
│   ├── armazenamento.ts         # localStorage, versão e migração
│   └── backup.ts                # exportação e importação do .json, com validação
└── ui/
    ├── estado.ts                # estado único em memória
    ├── gerar.ts                 # arquivos, período e ajuste da semana
    ├── revisar.ts               # decisões pendentes, lista editável, incluir produto e rodapé
    ├── configuracoes.ts         # parâmetros, registros por produto, grupos e backup
    ├── anuncios.ts              # regiões vivas fixas: o leitor de tela ouve o total novo, as mensagens e os erros (T086)
    └── estilos.css              # layout de uma coluna, para o celular

tests/
├── regras/                      # um teste por exemplo da spec, com o ID da regra no nome
├── planilhas/                   # leitura, reconhecimento, validação e escrita
├── config/                      # armazenamento, backup e migração
├── e2e/
│   ├── lista-semanal.test.ts    # relatórios de exemplo → .xlsx → releitura → lista esperada
│   └── desempenho.test.ts       # 1.000 produtos: ler, gerar e gravar em menos de 2 s (SC-010)
├── scripts/
│   └── comparar-lista-manual.test.ts  # o script de comparação, com listas fictícias numa pasta temporária
├── constituicao.test.ts         # T088: regras com teste, sem rede no código, sem planilha real no git, interface em pt-BR
├── ui/
│   ├── anuncios.test.ts         # o que o leitor de tela ouve a cada desenho do painel (T086)
│   └── acessibilidade.test.ts   # guardas sobre o código da interface: regiões vivas e nomes acessíveis (T086)
├── apoio/                       # ajudantes dos testes (planilhas em disco, entrada de exemplo, leitura do código-fonte)
└── fixtures/                    # tudo fictício (D-11)
    ├── gerar-fixtures.mjs       # npm run fixtures
    ├── estoque-exemplo.xlsx
    ├── vendas-exemplo.xlsx
    ├── lista-esperada.json      # escrita à mão a partir da spec
    ├── configuracao-exemplo.json
    ├── estoque-1000.xlsx
    ├── vendas-1000.xlsx
    └── erros/

scripts/
└── comparar-lista-manual.mjs    # SC-005: compara a lista do app com a manual, só localmente
```

**Structure Decision**: um projeto único na raiz do repositório, sem separação entre frontend e backend, porque não há backend (princípio III). A separação que importa é entre as regras e o resto:
- `src/regras/` é lógica pura, testada a partir dos exemplos da spec, e não importa nada dos outros módulos;
- `src/planilhas/` concentra as bibliotecas de `.xlsx`;
- `src/config/` concentra o armazenamento no aparelho;
- só `src/ui/` e `src/main.ts` tocam o DOM.

Os nomes do domínio ficam em português, como na spec.

## Complexity Tracking

Nenhuma violação da constituição, então não há nada a justificar.
