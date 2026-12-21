---

description: "Lista de tarefas da feature 001-lista-compras-semanal"
---

# Tasks: Lista de compras semanal do mini mercado autônomo

**Input**: documentos de design em `specs/001-lista-compras-semanal/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/) e [quickstart.md](./quickstart.md)

**Tests**: obrigatórios. A constituição (princípio VI) exige um teste por exemplo de regra e pelo menos um teste ponta a ponta com planilhas de exemplo. Em cada história, os testes vêm antes da implementação e precisam falhar antes dela.

**Organization**: as tarefas estão agrupadas por história de usuário, para cada uma ser implementada e testada por si.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem depender de tarefa incompleta)
- **[Story]**: a história a que a tarefa pertence (US1 a US6)
- Os caminhos são relativos à raiz do repositório e seguem a estrutura do [plan.md](./plan.md)

## Convenções para todas as tarefas

- Tudo que o usuário lê fica em pt-BR. Os nomes do domínio ficam em português, como na spec.
- `src/regras/` só tem funções puras: sem DOM, armazenamento, rede ou relógio. A data da geração entra como parâmetro, no formato `AAAA-MM-DD`. O módulo não importa nada de `src/planilhas/`, `src/config/` ou `src/ui/`.
- Só `src/planilhas/` importa `read-excel-file` e `write-excel-file`, e só pela entrada do navegador. A entrada Node aparece apenas em `tests/` e nos scripts `.mjs`.
- O nome de cada teste de regra começa pelo ID da regra (ex.: `RN-15: Coca 17,5/sem, atual 23 → 24`).
- O cálculo não arredonda valores em reais. A exibição e o arquivo usam 2 casas, com arredondamento "meio para cima" (RN-02).
- A interface usa classes CSS e nunca o atributo `style`, por causa da política de segurança (D-06).
- Os dados de teste são fictícios. Planilhas reais nunca entram no repositório (D-11).
- A fixture de exemplo e os resultados esperados estão na seção [Fixture de exemplo](#fixture-de-exemplo), no fim deste arquivo. Os valores foram conferidos por um cálculo independente do app.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: criar o projeto TypeScript com Vite e Vitest, fixar as dependências e preparar o CI e a publicação.

- [X] T001 Criar `package.json` (`"private": true`, `"type": "module"`, nome `planejador-de-compras`) com os scripts `dev` (`vite`), `build` (`npm run typecheck && vite build`), `preview` (`vite preview`), `test` (`vitest run`), `typecheck` (`tsc --noEmit && tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tests`), `fixtures` (`node tests/fixtures/gerar-fixtures.mjs`) e `comparar` (`node scripts/comparar-lista-manual.mjs`). Instalar com versões exatas (`--save-exact`) as dependências `read-excel-file` e `write-excel-file` e as de desenvolvimento `typescript`, `vite`, `vitest` e `@types/node`, gerando o `package-lock.json`
- [X] T002 [P] Ler os READMEs das versões instaladas em `node_modules/read-excel-file/` e `node_modules/write-excel-file/` e confirmar cinco pontos: as entradas do navegador e do Node; como ler todas as abas com o nome de cada uma; se as linhas vazias do meio da aba são mantidas, para o número da linha nas mensagens bater com o do Excel; como gravar várias abas com largura de coluna, negrito e quebra de texto; e como obter o arquivo como `Blob` no navegador e como `Buffer` ou arquivo no Node. Registrar em `specs/001-lista-compras-semanal/research.md` (D-02) o que for diferente do previsto
- [X] T003 [P] Criar `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`, `skipLibCheck`, `target` ES2022, `lib` ES2022 e DOM, `module` ESNext, `moduleResolution` bundler, `noEmit`, `types: ["vite/client"]`, `include` só de `src`), `tsconfig.node.json` (só `vite.config.ts`, com `types: ["node"]`) e `tests/tsconfig.json`, que estende o da raiz, inclui `tests` e `src` e acrescenta `types: ["vite/client", "node"]`. O `vite.config.ts` fica fora do programa de `src` porque os tipos do Vite puxam os do Node. Assim, `src/` não enxerga as APIs do Node
- [X] T004 [P] Criar `vite.config.ts` com `defineConfig` de `vitest/config`, `base: '/planejador-de-compras/'`, `build.modulePreload.polyfill: false` (o polyfill usa `fetch`, que a política de segurança da T043 bloqueia) e o Vitest com `environment: 'node'` e `include: ['tests/**/*.test.ts']`
- [X] T005 [P] Criar `index.html` com `<html lang="pt-BR">`, `meta charset`, `meta viewport` (`width=device-width, initial-scale=1`), título "Planejador de compras", `<main id="app"></main>` e `<script type="module" src="/src/main.ts"></script>`, sem nenhum recurso externo (fontes, scripts ou analytics)
- [X] T006 [P] Criar `.gitignore` com `node_modules/`, `dist/`, `coverage/`, `.env*`, `*.xlsx` e `*.csv`, liberando só `!tests/fixtures/**/*.xlsx` e `!tests/fixtures/erros/*.csv`, para planilhas reais nunca entrarem no repositório (D-11)
- [X] T007 [P] Criar `.github/workflows/publicar.yml` (D-05):
  - em `pull_request` e em `push` na `main`, o job `testes` faz checkout, configura Node 22 com cache do npm (`actions/setup-node`) e roda `npm ci`, `npm run typecheck` e `npm test`;
  - só em `push` na `main`, o job `publicar` (depende de `testes`) roda `npm ci` e `npm run build`, envia `dist/` com `actions/upload-pages-artifact` e publica com `actions/deploy-pages`, no ambiente `github-pages`. No repositório, a origem do Pages precisa ser "GitHub Actions" (pré-requisito do cenário 10 do quickstart);
  - `permissions`: `contents: read`, `pages: write` e `id-token: write`; `concurrency`: `pages`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: tipos do modelo, normalização de texto, armazenamento no aparelho e a casca da interface, que todas as histórias usam.

**⚠️ CRITICAL**: nenhuma história começa antes desta fase terminar.

- [X] T008 Criar `src/regras/tipos.ts` com os tipos de [data-model.md](./data-model.md), sem lógica além das constantes:
  - entrada: `ProdutoPlanograma` (`id`, `descricao`, `categoria`, `preco`, `par`, `atual`, `linha`), `VendaPeriodo` (`id`, `vendido`, `descricao?`, `categoria?`), `Periodo` (`inicio` e `fim` em `AAAA-MM-DD`, `dias`) e `AjusteSemana` (`percentuais`: categoria → pontos percentuais, com 30 = +30%);
  - configuração: `Parametros` e `PARAMETROS_PADRAO` (`percentualCompra` 0,33; `gatilhoSemanas` 1,5; `coberturaSemanas` 3; `estoqueAltoSemanas` 8; `limiteGiroBaixo` 1; `limiteCaro` 20; `semanasGiroBaixo` 4), `RegistroProduto` (`canal`: "`fornecedor`, `distribuidor` ou `atacadista`, opcional"), `DecisaoGrupo` (`tipo`: "`mesmo_produto`, `similar` ou `nao_relacionado`"), `ProdutoInativo`, `UltimaLista` e `ConfiguracaoComprador` (`versao`: "inteiro (1)");
  - resultado: `ItemLista` (`regraAplicada`: "`RN-15`, `RN-12`, `RN-16` ou `incluido`"; `origem`: "`sugerido` ou `incluido`"; mais `coberturaAcimaDeN: boolean`, para o marcador da SC-009), `ItemRevisar` (`alerta`: `codigo_morto`, `fora_do_planograma`, `estoque_alto`, `sem_preco`, `possivel_nao_lancado`, `candidato_grupo` ou `quantidade_negativa`), `CandidatoGrupo` (`a`, `b`, `motivo`, `novo`), `ListaCompras`, `EntradaCalculo` e `ResultadoCalculo` ([contracts/motor-de-regras.md](./contracts/motor-de-regras.md));
  - planilhas: `PlanilhaLida` (`nomeArquivo` e `abas`, cada uma com `nome` e `linhas` de células `string | number | boolean | Date | null`) e `ArquivoPlanilha` (`nomeArquivo` e `abas`, cada uma com `nome`, larguras das colunas e linhas de células com `valor`, `negrito?`, `quebraTexto?` e `formato?`: `reais`, `texto` ou `decimal1`)
- [X] T009 [P] Escrever `tests/regras/texto.test.ts`, que deve falhar antes da T011:
  - `normalizarTexto("  Chocolate  Nestlé ")` → `"CHOCOLATE NESTLE"` (maiúsculas, sem acentos, espaços simples, sem espaços nas pontas);
  - `normalizarCategorias`: vazia, "Sem Categoria" e "sem categoria" viram "Sem categoria"; "Mercearia" e "mercearia" viram uma só, exibida com a primeira grafia encontrada (FR-006);
  - `extrairTamanho`: "2L", "2 L" e "2 LITROS" → 2000 ml; "1,5L" e "1.5L" → 1500 ml; "350ML" e "350 ml" → 350 ml; "41,5G" → 41,5 g; "NESTLE80G" → 80 g; "50 GM" e "50GR" → 50 g; "1KG" → 1000 g; "H2OH" e "S/ GAS" → sem tamanho
- [X] T010 [P] Escrever `tests/config/armazenamento.test.ts` com um `Storage` falso em memória, que deve falhar antes da T012:
  - sem a chave `planejador-compras:v1`, carrega a configuração padrão (`versao` 1, `PARAMETROS_PADRAO` e listas vazias);
  - salvar e carregar devolve a mesma configuração;
  - JSON corrompido ou `versao` desconhecida devolve a mensagem "Não consegui ler as configurações salvas neste aparelho. Importe um backup ou continue com as configurações padrão." e não grava nada por cima ([contracts/configuracao.md](./contracts/configuracao.md))
- [X] T011 Implementar `normalizarTexto`, `normalizarCategorias` e `extrairTamanho` em `src/regras/texto.ts` (depende da T008 e da T009)
- [X] T012 Implementar `src/config/armazenamento.ts` (depende da T008 e da T010):
  - `CHAVE = 'planejador-compras:v1'` e `configuracaoPadrao()`;
  - `carregarConfiguracao(storage)` e `salvarConfiguracao(storage, config)`, com o `Storage` recebido como parâmetro;
  - `pedirArmazenamentoPersistente()`, que chama `navigator.storage.persist()` quando existe (D-04)
- [X] T013 [P] Criar `src/ui/estado.ts`: um estado único em memória (arquivos reconhecidos, período, ajuste da semana, resultado do cálculo, configuração, aba ativa, erros e avisos), com `obterEstado()`, `atualizarEstado(parcial)` e `assinar(ouvinte)`, sem tocar no DOM
- [X] T014 [P] Criar `src/ui/estilos.css`, primeiro para o celular: uma coluna (largura máxima de ~40rem), fonte do sistema, texto base de 16 px, áreas de toque de pelo menos 44 px, foco visível com `:focus-visible`, contraste de pelo menos 4,5:1, abas fixas no topo e rodapé fixo para o total e o botão de download
- [X] T015 Criar `src/main.ts` e os módulos `src/ui/gerar.ts`, `src/ui/revisar.ts` e `src/ui/configuracoes.ts`, cada um com um `renderizar(container)` provisório (depende das T012 a T014). O `main.ts`:
  - importa `estilos.css`;
  - carrega a configuração e, se ela não puder ser lida, mostra a mensagem com o botão "Continuar com as configurações padrão";
  - chama `pedirArmazenamentoPersistente()`;
  - monta as abas **Gerar**, **Revisar** e **Configurações** com `role="tablist"`, `role="tab"`, `aria-selected` e `role="tabpanel"` ([contracts/interface-usuario.md](./contracts/interface-usuario.md))

**Checkpoint**: `npm test` passa os testes de texto e de armazenamento, e `npm run dev` mostra as três abas.

---

## Phase 3: User Story 1 - Gerar a lista de compras sugerida (Priority: P1) 🎯 MVP

**Goal**: a partir dos dois relatórios, do período e de um ajuste da semana opcional, gerar a lista sugerida por categoria, com a quantidade na embalagem, o preço de compra, o total e o motivo. Gerar também a parte "Revisar" e o Excel para baixar.

**Independent Test**: o teste ponta a ponta com a fixture de exemplo bate com `tests/fixtures/lista-esperada.json` (TOTAL PREVISTO R$ 1.209,24). Também os cenários 2 e 4 do [quickstart.md](./quickstart.md).

### Tests for User Story 1 ⚠️

> Escreva estes testes primeiro e confirme que falham antes da implementação.

- [X] T016 [P] [US1] Criar `tests/fixtures/gerar-fixtures.mjs` (com `write-excel-file` pela entrada Node) e gerar os arquivos com `npm run fixtures`:
  - `tests/fixtures/estoque-exemplo.xlsx`, aba "Estoque", com as colunas na ordem real (Seleção, ID produto, Código Produto, Descrição Produto, Categoria produto, Preço, Código de barras, Capacidade mola, Mínimo crítico, Nível de par, Quant. atual, Tipo do Produto) e os produtos 1001 a 1034 da [Fixture de exemplo](#fixture-de-exemplo), com as particularidades indicadas lá;
  - `tests/fixtures/vendas-exemplo.xlsx`, aba "Relatório", com as colunas ID, Código, Descrição, Categoria, Preço de referência (sempre 1), Preço médio, Qtd. vendida e Valor Vendido. Há uma linha por produto com venda (a 1001 em duas linhas, 100 + 75), nenhuma linha para quem não vendeu e uma linha para a 9001, que só existe aqui;
  - em `tests/fixtures/erros/`: `estoque-sem-nivel-de-par.xlsx` (sem a coluna "Nível de par"), `estoque-texto-na-quantidade.xlsx` ("abc" em "Quant. atual" na linha 12), `estoque-id-repetido.xlsx` (a linha da 1013 repetida no fim, nas linhas 14 e 37) e `planilha-desconhecida.xlsx` (só as colunas "Nome" e "Valor");
  - para o teste manual do quickstart, também `tests/fixtures/erros/~$estoque-exemplo.xlsx` (cópia do estoque) e `tests/fixtures/erros/estoque.csv`. Os testes automáticos não dependem desses dois arquivos, porque recusam pelo nome
- [X] T017 [P] [US1] Escrever à mão, a partir da [Fixture de exemplo](#fixture-de-exemplo), `tests/fixtures/lista-esperada.json`, sem gerá-lo pelo app. O arquivo traz:
  - os itens, com `produtoId`, `quantidade`, `embalagem`, `regra`, `total` (4 casas) e `prioridade`;
  - os subtotais por categoria e o `totalPrevisto` (1209.2428);
  - as linhas de "Revisar", com `produtoId` e o texto do alerta
- [X] T018 [P] [US1] Criar `tests/apoio/xlsx-node.ts` com duas funções: uma lê um `.xlsx` com `read-excel-file` (entrada Node) e devolve um `PlanilhaLida`; a outra grava um `ArquivoPlanilha` com `write-excel-file` (entrada Node) num `Buffer`. Assim, os testes usam as mesmas funções puras do navegador
- [X] T019 [P] [US1] Escrever `tests/regras/venda-semanal.test.ts`:
  - RC-01: "180 vendidos em 70 dias → 18 por semana";
  - dias com início e fim incluídos: 21/09/2026 a 19/12/2026 → 90; 10/10/2026 a 18/12/2026 → 70;
  - RN-17: com +30% em Bebidas, 17,5 → 22,75 só nessa categoria, e as outras categorias não mudam
- [X] T020 [P] [US1] Escrever `tests/regras/classificacao.test.ts` (RN-12):
  - giro baixo é venda semanal menor que 1 (0,99 é; 1,0 não é);
  - caro é preço a partir de R$ 20 (19,99 não é; 20,00 é);
  - os limites vêm dos parâmetros;
  - a classificação usa a venda do histórico, sem o ajuste da semana (FR-009)
- [X] T021 [P] [US1] Escrever `tests/regras/embalagem.test.ts`:
  - D-07, descrição e categoria → embalagem:
    - em Bebidas: "REFRIG. MARCAF COLA LATA 350ML" → 12; "REFRIGERANTE MARCAF COLA 2L" → 6; "REFRIG. MARCAP BLACK 1.5L" → 6; "REFRIGERANTE MARCAI 2 LITROS GUARANA" → 6; "REFRIG. MARCAF COLA ZERO 350ml" (sem LATA) → 12;
    - em Bebidas Alcoólicas: "CERVEJA MARCAK 350 ML" → 12; "BEBIDA ICE MARCAV LATA 269ML" → 12;
    - por unidade em Bebidas: "REFRIGERANTE MARCAF COLA GARRAFA 200ML", "REFRIG. MARCAH LIMONETO 500ML", "ENERGETICO MARCAM 473ML", "AGUA MINERAL MARCAG S/ GAS 1,5L", "SUCO MARCAS UVA 1L", "GUARANA MARCAA 2,5L ZERO" e "MARCAD GUARANA PET 2L" (sem REFRIG) → 1;
    - fora das bebidas: "MILHO VERDE MARCAM LATA 200G" em Mercearia → 1;
  - RN-13: com embalagem 12, 9 → 12, 16 → 12 e 4 → 12; com embalagem 6, 8 → 6 e 9 → 12 (empate sobe); 2 com embalagem 12 → 12 (mínimo de 1 embalagem); com embalagem 1, 7,4 → 7 e 7,5 → 8;
  - US1 cenário 6: refrigerante 2 L com ~10 → 12; lata com ~31 → 36; cerveja com ~20 → 24
- [X] T022 [P] [US1] Escrever `tests/regras/precos.test.ts`:
  - RN-01: R$ 3,99 → 2,6733, exibido "R$ 2,67";
  - RN-02: 12 × 2,6733 = 32,0796, exibido "R$ 32,08";
  - totais somados sem arredondar, com formato "R$ 1.209,24";
  - arredondamento meio para cima sem erro de ponto flutuante: 1,005 → "R$ 1,01"; 117,585 → "R$ 117,59"
- [X] T023 [P] [US1] Escrever `tests/regras/quantidade.test.ts`:
  - RN-15 (Coca 17,5/sem, par 60, embalagem 12): atual 15 → 36; 19 → 36; 23 → 24; 30 → nada;
  - RN-05: vende ~78 por mês e tem 15 → 36, e não 45;
  - RC-04: par 10, atual 3, 4/sem, sem embalagem → 7;
  - RN-09: par 10, atual 3, ~1 por mês → nada;
  - RN-16 (R$ 8, par 10, 0,5/sem): atual 3 → nada; 2 → 2; 1 → 2;
  - RN-10 e RN-12: azeite de R$ 26,99 com 3 vendas em 90 dias, atual 2 → nada e atual 1 → 1; item de R$ 22 com 0,7/sem e atual 1 → 3;
  - RN-17: Coca com +30% e atual 23 → 36 (teto 37);
  - D-08, item 3: teto par − atual de 0 ou menos → nada, mesmo com o gatilho disparado (par 10, atual 10, 8/sem);
  - SC-009 (D-08, item 10): necessidade 2 com embalagem 12, 1/sem e atual 1 → 12 com `coberturaAcimaDeN`; o azeite → 1 com `coberturaAcimaDeN`; o fermento (0,5/sem, atual 2 → 2) sem a marca, porque 8 semanas não passam de 8; item barato com 0,45/sem e atual 2 → 2 com `coberturaAcimaDeN` (caso da T033, 8,9 semanas)
- [X] T024 [P] [US1] Escrever `tests/regras/alertas.test.ts`:
  - RC-05: atual 0 e sem venda → `codigo_morto`, sem sugestão;
  - RC-06: vende e atual 0 → prioridade;
  - RC-07: 2/sem e atual 20 → `estoque_alto`; atual 16 → sem alerta;
  - D-08, item 6: sem venda e atual 5 → `estoque_alto`;
  - RC-08: vendido fora do planograma → `fora_do_planograma`;
  - FR-014: preço 0 ou vazio com necessidade → `sem_preco`, fora da lista;
  - D-08, item 7: atual −2 é calculado como 0 e gera `quantidade_negativa`
- [X] T025 [P] [US1] Escrever `tests/regras/lista.test.ts` para `gerarLista`:
  - RN-03: só entra quantidade maior que 0;
  - categorias em ordem alfabética; dentro de cada uma, as prioridades primeiro e depois a ordem da descrição;
  - RN-11 e FR-018: todas as categorias com sugestão aparecem;
  - RN-02: subtotais e TOTAL PREVISTO somados sem arredondar;
  - o motivo exato "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)" (US1 cenário 2), com "+30% da semana" quando há ajuste;
  - RN-17: +30% em Bebidas muda só Bebidas (cenário 12), e a mesma entrada sem ajuste volta a 24 (cenário 13);
  - a mesma entrada gera a mesma saída, na mesma ordem
- [X] T026 [P] [US1] Escrever `tests/planilhas/entrada.test.ts` com as fixtures e `tests/apoio/xlsx-node.ts`, conferindo os textos de [contracts/entrada-planilhas.md](./contracts/entrada-planilhas.md):
  - FR-002: o reconhecimento é pelas colunas, com qualquer ordem e qualquer nome de arquivo ou aba;
  - erros: nome iniciado por `~$`; arquivo `.csv`; dois relatórios de estoque; só o relatório de vendas ("Falta o relatório de estoque."); coluna "Nível de par" faltando (arquivo, aba e coluna); "abc" em "Quant. atual" (linha 12); ID 1013 repetido (linhas 14 e 37); planilha desconhecida; período sem datas; fim antes do início; ajuste da semana vazio, zero, negativo ou não numérico;
  - aviso, com a lista gerada mesmo assim, para um período de 20 dias;
  - conversão (FR-005 a FR-007):
    - produto sem linha de vendas vale 0, e as vendas da 1001 são somadas (175);
    - linha em branco ignorada e espaços removidos;
    - "3,99" → 3,99; "1.234,56", "1234,56" e "1234.56" → 1234,56;
    - categorias normalizadas;
    - "Preço de referência" e "Mínimo crítico" nunca usados
- [X] T027 [P] [US1] Escrever `tests/planilhas/escrever.test.ts`, que monta o arquivo de uma lista pequena e confere com [contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md):
  - nome `lista-compras-AAAA-MM-DD.xlsx` e abas "Lista", "Detalhe" e "Revisar", nessa ordem;
  - linhas iniciais:
    - linha 1: "Lista de compras — 20/12/2026";
    - linha 2: "Vendas de 10/10/2026 a 18/12/2026 (70 dias)", com " · Ajuste da semana: Bebidas +30%" quando houver;
    - linha 4: o cabeçalho Produto | Qtd | Preço compra | Total;
  - formatação:
    - categoria, "Subtotal <categoria>" e "TOTAL PREVISTO" em negrito;
    - Qtd sempre número; nome do produto sem acréscimos; marcadores e embalagem ("3 × 12") na coluna G, "Observações" (mudou em 20/12/2026, a pedido do comprador);
    - valores em R$ com 2 casas, iguais aos do app;
  - marcadores "ZERADO", "passa de 8 semanas (embalagem)" e "passa de 8 semanas (mínimo de 1)";
  - "Detalhe" com as 11 colunas do contrato e "Revisar" com as 4 colunas e os textos de alerta do contrato;
  - fórmulas só na aba "Lista" (mudou em 20/12/2026, a pedido do comprador: preço de compra, total do item, subtotais e TOTAL PREVISTO, com o resultado em cache; `tests/apoio/formulas.ts` recalcula tudo do zero). Gravar com `tests/apoio/xlsx-node.ts` e reler o arquivo para conferir
- [X] T028 [US1] Escrever `tests/e2e/lista-semanal.test.ts` (depende das T016 a T018):
  - fluxo: ler as fixtures, validar, converter, rodar `gerarLista` (data 2026-12-20, período de 10/10/2026 a 18/12/2026, parâmetros padrão), montar e gravar o arquivo e relê-lo;
  - o arquivo relido bate com `lista-esperada.json`:
    - aba "Detalhe": ID, Sugerido, Revisado, Embalagem e Regra;
    - aba "Lista": subtotais e TOTAL PREVISTO de R$ 1.209,24;
    - aba "Revisar": ID e alerta, comparados como conjunto;
  - segundo caso, com +30% em Bebidas:
    - 1001 → 36, 1002 → 48, 1003 entra com 36, 1007 → 21, 1008 → 11, 1009 → 12 e 1010 → 13;
    - as outras categorias não mudam;
    - TOTAL PREVISTO de R$ 1.487,82

### Implementation for User Story 1

- [X] T029 [P] [US1] Implementar `src/regras/venda-semanal.ts`:
  - `diasDoPeriodo(inicio, fim)` = fim − início + 1, com datas `AAAA-MM-DD` sem fuso;
  - `vendaSemanal(vendido, dias)` = vendido ÷ (dias ÷ 7), sem arredondar (RC-01);
  - `vendaConsiderada(vendaSemanal, categoria, ajuste?)`, que multiplica por (1 + percentual ÷ 100) nas categorias do ajuste (RN-17)
- [X] T030 [P] [US1] Implementar `src/regras/classificacao.ts` (RN-12): `ehGiroBaixo(vendaSemanalDoHistorico, parametros)` (menor que `limiteGiroBaixo`) e `ehCaro(preco, parametros)` (a partir de `limiteCaro`)
- [X] T031 [P] [US1] Implementar `src/regras/embalagem.ts`:
  - `embalagemPadrao(descricao, categoria)`, com os passos 2 a 6 da D-07, usando `normalizarTexto` e `extrairTamanho` de `src/regras/texto.ts`;
  - `arredondarParaEmbalagem(necessidade, embalagem)` (RN-13): o múltiplo mais próximo, com empate para cima e no mínimo 1 embalagem
- [X] T032 [P] [US1] Implementar `src/regras/precos.ts`:
  - `precoCompra(precoVenda, parametros)` = preço × (1 − `percentualCompra`) (RN-01);
  - `totalItem(quantidade, precoCompra)`, sem arredondar (RN-02);
  - `arredondarCentavos(valor)`, meio para cima, com tolerância a ponto flutuante (ex.: `Math.round(valor * 100 + 1e-9) / 100`);
  - `formatarReais(valor)` → "R$ 1.209,24"
- [X] T033 [US1] Implementar `src/regras/quantidade.ts` (depende das T029 a T031), na ordem da D-08:
  - quem vende 1 ou mais por semana (RN-15, RC-04, RN-13 e RN-05): gatilho; necessidade = cobertura × venda considerada − estoque, no mínimo 1; teto par − atual, sem sugestão se for 0 ou menos; arredondamento para a embalagem;
  - giro baixo (RN-09, RN-10, RN-12 e RN-16): ponto de pedido fixo em 1 unidade para item caro e em 2 para barato; quantidade = 4 × venda, arredondada ao inteiro mais próximo e no mínimo 1; depois teto e embalagem;
  - devolver quantidade, regra, embalagem, `coberturaAcimaDeN` ((atual + quantidade) ÷ venda semanal maior que N) e os dados do motivo. A SC-009 só admite passar de N quando a menor compra (1 embalagem ou 1 unidade) já passa. Mas a RN-16 literal também passa num caso estreito: 0,45/sem, item barato, atual 2 → 2, com 8,9 semanas. Nesse caso, manter a quantidade da regra e sinalizar só com "passa de 8 semanas", sem a causa entre parênteses. Registrar o caso em `research.md` (D-08, item 10) e a dúvida nos pontos a confirmar de `plan.md` (princípio II)
- [X] T034 [P] [US1] Implementar `src/regras/alertas.ts` (depende da T029) com as regras RC-05, RC-06, RC-07 (atual maior que N × venda semanal, inclusive com venda 0), RC-08 e FR-014 e com o estoque negativo ("Negativo é tratado como 0 e sinalizado"). A função devolve `ItemRevisar` com o motivo em linguagem simples e a marca de prioridade
- [X] T035 [US1] Acrescentar a `src/regras/texto.ts` a montagem dos motivos:
  - formato base "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)", com a venda em 1 casa decimal e sem ",0" ("~18/sem");
  - trechos "+30% da semana", "giro baixo: pede com 2 ou menos", "item caro: pede com 1", "limitado pelo par", "passa de 8 semanas pela embalagem", "passa de 8 semanas pelo mínimo de 1 unidade" e "passa de 8 semanas";
  - a causa segue a quantidade: 1 embalagem maior que 1 → "pela embalagem"; 1 unidade → "pelo mínimo de 1 unidade"; outro caso (T033) → só "passa de 8 semanas";
  - registrar os dois últimos trechos em `contracts/interface-usuario.md`
- [X] T036 [US1] Implementar `gerarLista(entrada)` em `src/regras/lista.ts` (depende das T032 a T035):
  - cada produto com sugestão vira um `ItemLista`:
    - `origem` `sugerido`;
    - `quantidadeRevisada` igual à sugerida ("Zero tira o item da lista (RN-03)");
    - `precoCompra` "RN-01, sem arredondar";
    - `total` "RN-02 = quantidadeRevisada × precoCompra";
  - os alertas e as vendas fora do planograma vão para "Revisar";
  - agrupar por categoria, em ordem alfabética pt-BR, com as prioridades primeiro e depois a descrição;
  - calcular subtotais e TOTAL PREVISTO sem arredondar;
  - a saída é determinística
- [X] T037 [US1] Implementar `src/planilhas/ler.ts`:
  - `lerArquivoNavegador(file)` com `read-excel-file` pela entrada do navegador → `PlanilhaLida`;
  - `reconhecerRelatorio(planilha)` (FR-002):
    - recusa nome iniciado por `~$` e o que não for `.xlsx`;
    - usa a primeira linha não vazia de cada aba como cabeçalho e compara nomes sem diferença de maiúsculas, acentos e espaços;
    - reconhece o estoque ("ID produto", "Nível de par" e "Quant. atual") e as vendas ("ID" e "Qtd. vendida", sem "Nível de par");
    - vale a primeira aba reconhecível
- [X] T038 [P] [US1] Implementar `src/planilhas/validar.ts` (depende da T037), com as mensagens exatas de [contracts/entrada-planilhas.md](./contracts/entrada-planilhas.md):
  - colunas obrigatórias: no estoque, ID produto, Descrição Produto, Categoria produto, Preço, Nível de par e Quant. atual; nas vendas, ID e Qtd. vendida;
  - "Texto que não é número em coluna numérica dá erro na linha";
  - ID repetido no estoque, dois relatórios do mesmo tipo e relatório faltando;
  - período (FR-004): datas "Obrigatórios. Fim antes do início dá erro (FR-004)."; "Menos de 28 dias gera um aviso.";
  - ajuste da semana: "Cada percentual precisa ser maior que 0. Vazio, zero, negativo ou não numérico gera mensagem, e a lista não é gerada.";
  - devolver `{ erros, avisos }`; com qualquer erro, nenhuma lista é gerada (FR-003)
- [X] T039 [P] [US1] Implementar `src/planilhas/converter.ts` (depende da T037), que transforma as linhas em `ProdutoPlanograma[]` e `VendaPeriodo[]`, guardando o número da linha:
  - id: "Obrigatório. Espaços nas pontas são removidos.";
  - descrição: "Obrigatória. Espaços repetidos viram um.";
  - categoria por `normalizarCategorias`;
  - preço vazio vale 0 e o item vai para "Revisar" (FR-014);
  - "Nível de par ou Quant. atual vazios valem 0.";
  - vendas do mesmo ID são somadas, e linhas em branco são ignoradas;
  - Mínimo crítico, Preço de referência e demais colunas são ignorados (FR-007, RN-14);
  - `lerNumero` segue a D-08, item 9
- [X] T040 [P] [US1] Implementar `src/planilhas/escrever.ts`:
  - `montarArquivoLista(lista)` (a data da geração vem de `lista.data`), pura, monta um `ArquivoPlanilha` com as abas "Lista", "Detalhe" e "Revisar" de [contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md):
    - só valores, com os valores em reais já arredondados por `arredondarCentavos`, iguais aos do app;
    - negrito em categoria, subtotal e total; quebra de texto em Produto; larguras para o celular;
  - `gerarBlobXlsx(arquivo)` usa `write-excel-file` pela entrada do navegador;
  - registrar em `contracts/saida-lista-xlsx.md` os marcadores "passa de 8 semanas (mínimo de 1)", de item comprado em 1 unidade, e "passa de 8 semanas", do caso da T033, com a regra de causa da T035
- [X] T041 [US1] Implementar a seção Gerar em `src/ui/gerar.ts` ([contracts/interface-usuario.md](./contracts/interface-usuario.md)):
  - campo de arquivo com rótulo, `accept=".xlsx"` e `multiple`. Aceita os relatórios juntos ou um de cada vez e mostra o que reconheceu ("Estoque: Relatório_estoque.xlsx · 364 produtos");
  - datas de início e fim com `<input type="date">` rotulados;
  - "Ajuste da semana" num `<details>` fechado, com a categoria (das que estão no relatório de estoque) e o percentual, podendo acrescentar categorias;
  - botão "Gerar lista":
    - valida;
    - mostra os erros acima do botão, um por linha e com `aria-live`, e também os avisos;
    - roda `gerarLista` com a data de hoje e abre a aba Revisar
- [X] T042 [US1] Implementar a lista em `src/ui/revisar.ts` e o download em `src/ui/download.ts`:
  - nesta história, a lista é só de leitura;
  - a lista mostra os itens por categoria. Cada item traz descrição, marcadores ("zerado" e "passa de N semanas"), o motivo numa linha curta sempre visível, quantidade com embalagem, preço de compra e total. Cada categoria traz o seu subtotal;
  - a seção "Para revisar" lista os alertas com o motivo;
  - rodapé fixo com o TOTAL PREVISTO e o botão **Baixar Excel**, que chama `montarArquivoLista`, `gerarBlobXlsx` e `baixarBlob(blob, nomeArquivo)`;
  - depois do download, o ajuste da semana volta vazio (FR-030);
  - sem lista gerada, a aba mostra "Gere uma lista na aba Gerar."
- [X] T043 [US1] Acrescentar a `vite.config.ts` um plugin com `apply: 'build'`:
  - o plugin insere no `index.html` a Content-Security-Policy da D-06: `default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'` (as bibliotecas rodam com `worker: false`, então não precisam de `blob:`);
  - conferir com `npm run build` e `npm run preview` que gerar e baixar o Excel continua funcionando e que a aba Rede fica sem requisições depois do carregamento;
  - registrar na D-06 de `research.md` qualquer exceção que a escrita do arquivo exigir

**Checkpoint**: `npm test` passa (regras, planilhas e ponta a ponta), e os cenários 2 e 4 do quickstart funcionam. Esta é a entrega mínima (MVP).

---

## Phase 4: User Story 2 - Revisar e ajustar a lista antes de baixar (Priority: P1)

**Goal**: o comprador muda quantidades, zera itens e inclui produtos do planograma, vê os totais mudarem na hora, e o arquivo baixado reflete exatamente a lista revisada.

**Independent Test**: gerar a lista da fixture e revisar: 1001 → 36, 1013 → 0 e 1003 incluído com 12. O arquivo relido tem esses valores e o TOTAL PREVISTO de R$ 1.273,11. Também os cenários 3 e 5 (passo 1) do quickstart.

### Tests for User Story 2 ⚠️

- [X] T044 [P] [US2] Acrescentar a `tests/regras/lista.test.ts`:
  - `recalcularTotais`: mudar a quantidade recalcula o total do item, o subtotal e o TOTAL PREVISTO (US2 cenário 1); zerar tira o item da lista e recalcula (cenário 2);
  - `incluirProduto` (cenário 3):
    - o item entra na sua categoria, com `origem` e regra `incluido`, preço de compra, total e motivo "incluído pelo comprador";
    - um produto que já está na lista tem a quantidade ajustada, sem duplicar;
    - um produto sem preço é recusado com "Este produto está sem preço no relatório de estoque. Corrija o preço antes de incluir." (FR-014);
  - `ajustarQuantidade`: os botões andam de uma embalagem, sem passar de 0
- [X] T045 [P] [US2] Acrescentar a `tests/planilhas/escrever.test.ts`:
  - a aba "Lista" só tem itens com Revisado maior que 0;
  - a aba "Detalhe" mantém todos os itens sugeridos ou incluídos, com Sugerido e Revisado, inclusive os zerados;
  - o item incluído aparece com a regra "incluído"
- [X] T046 [US2] Acrescentar a `tests/e2e/lista-semanal.test.ts` o caso revisado: sobre a lista padrão, 1001 → 36, 1013 → 0 e 1003 incluído com 12. O arquivo relido tem esses valores e o TOTAL PREVISTO de R$ 1.273,11

### Implementation for User Story 2

- [X] T047 [US2] Implementar `recalcularTotais`, `incluirProduto` e `ajustarQuantidade` em `src/regras/lista.ts`. Registrar em `contracts/interface-usuario.md` a recusa de produto sem preço e o motivo "incluído pelo comprador", usados nos testes da T044
- [X] T048 [US2] Guardar a revisão em `src/ui/estado.ts`: a quantidade revisada de cada item e os itens incluídos, mantendo a sugestão original, com recálculo a cada mudança (FR-015)
- [X] T049 [US2] Tornar a lista editável em `src/ui/revisar.ts`:
  - a quantidade fica num campo numérico rotulado (`inputmode="numeric"`), com botões − e + que andam de uma embalagem;
  - quantidade zerada tira o item da lista;
  - subtotais e TOTAL PREVISTO são atualizados na hora;
  - "Incluir produto" busca no planograma pela descrição, sem diferença de acentos e maiúsculas, e inclui com uma quantidade;
  - o download usa a lista revisada

**Checkpoint**: a lista revisada sai no Excel exatamente como na tela (cenários 3 e 5, passo 1, do quickstart).

---

## Phase 5: User Story 3 - Proteção contra produto "invisível": duplicados e item não lançado (Priority: P2)

**Goal**: esta história cobre cinco pontos:
- apontar pares candidatos com o motivo (D-09);
- guardar as decisões do comprador;
- avaliar juntos os grupos de mesmo produto, com sugestão só no principal;
- indicar os similares;
- pedir confirmação para o possível item não lançado (RC-11).

**Independent Test**:
- a fixture gera exatamente os 5 pares esperados;
- com `tests/fixtures/configuracao-exemplo.json` (grupos decididos e lista anterior), a lista sai igual a `lista-esperada-configuracao.json`, com TOTAL PREVISTO de R$ 1.073,81. Esse é o total sem os registros da US4: a T066 acrescenta os registros ao mesmo arquivo, o total passa a R$ 1.034,31, e o de R$ 1.073,81 continua conferido no bloco `semRegistros` do JSON esperado;
- os cenários 5 (passo 2) e 6 do quickstart funcionam.

### Tests for User Story 3 ⚠️

> A T050 prepara tipos e contratos usados pelos testes desta história e vem antes deles.

- [X] T050 [US3] Preparar os tipos e os contratos desta história (FR-022 e FR-023):
  - acrescentar `candidatosVistos: string[]` (chaves "idA|idB", com o menor ID primeiro) a `ConfiguracaoComprador` em `src/regras/tipos.ts`, e registrar o campo em `data-model.md` e em `contracts/configuracao.md`;
  - registrar o campo opcional "Lista da semana anterior" em `contracts/interface-usuario.md`;
  - registrar em `contracts/entrada-planilhas.md` a seção "Lista da semana anterior (opcional)" e as mensagens "O arquivo "<nome>" não parece uma lista gerada por este app: falta a aba Detalhe.", "…: a aba Detalhe não tem as colunas ID e Revisado." e "…: não encontrei a data da lista.";
  - registrar em `research.md` (D-08, item 11) as decisões sobre grupos que o texto das tarefas não cobria: só vale o grupo de mesmo produto cujo principal está no relatório, o estoque e as vendas somam todos os códigos do grupo, o alerta de código morto e o de estoque alto do grupo ficam no principal, e a confirmação do RC-11 vale só para a lista em revisão
- [X] T051 [P] [US3] Escrever `tests/regras/grupos.test.ts`:
  - candidatos (D-09):
    - na fixture, saem exatamente estes 5 pares: 1018 × 1019 ("possível marca similar"), 1020 × 1021 ("nome contido no outro"), 1022 × 1023 ("descrição idêntica"), 1024 × 1025 ("código promocional") e 1026 × 1027 ("nome contido no outro, com gramatura diferente");
    - nenhum par sai entre 1001 a 1004 e 1006, que diferem só por sabor ou versão (US3 cenário 5);
  - não são candidatos:
    - "MARGARINA MARCAQ C/ SAL 500G" × "MARGARINA MARCAQ S/ SAL 500G";
    - "REFRIGERANTE MARCAF COLA 2L" × "REFRIG. MARCAF COLA LATA 350ML";
    - "PAO DE FORMA MARCAA TRADICIONAL 400G" × "PAO DE FORMA MARCAA INTEGRAL 400G";
  - são "descrição idêntica": "MARGARINA MARCAQ COM SAL 250 G" × "MARGARINA MARCAQ C/SAL POTE 250G"; e dois IDs de "DOCE DE LEITE MARCAD 400G" com preços diferentes;
  - forma dos candidatos:
    - só pares da mesma categoria, nunca cadeias;
    - primeiro os pares com venda ou estoque nos dois códigos;
    - pares já decididos (inclusive `nao_relacionado`) e produtos inativos ficam de fora;
    - `novo` quando o par não está em `candidatosVistos` (FR-022);
  - RN-06:
    - KitKat (cenário 1): A tem par 24, atual 0 e nenhuma venda; B tem par 70, atual 20 e 8/sem; principal B. A nunca tem sugestão, e com B em 5 a sugestão sai só em B;
    - Colgate (cenário 2): A tem atual 0 e 1/sem; B tem atual 12 e nenhuma venda; principal A. O grupo soma 12, não tem sugestão e recebe o alerta de estoque alto;
    - código promocional ou antigo nunca tem sugestão separada (cenário 4);
    - membros não principais e inativos não têm sugestão nem alerta de código morto;
  - RN-19 (cenário 3):
    - com os dois pães precisando, os dois saem lado a lado: o que vende menos leva "similar: <o outro>, que vende mais — pode ser removido", e o que vende mais, "similar: <o outro>";
    - se só o que vende menos precisa, ele sai com a indicação;
    - em caso de empate, "que vende igual";
  - invariantes de `DecisaoGrupo`:
    - membros: "Pelo menos 2.";
    - principal: "Obrigatório em `mesmo_produto`, e precisa ser membro. Não se aplica aos outros tipos.";
    - "um produto está em no máximo um grupo de `mesmo_produto` ou `similar`; um produto novo de uma família já agrupada entra no grupo existente";
    - "o principal de um grupo de `mesmo_produto` não pode estar inativo."
- [X] T052 [P] [US3] Acrescentar a `tests/regras/alertas.test.ts` a RC-11:
  - um produto da lista anterior com atual 0 (do grupo, quando houver) fica `aguardandoConfirmacao`, fora da lista e do arquivo, e vai para "Revisar" com "Estava na lista de 13/12 e continua zerado. Confira se a compra foi lançada no sistema.";
  - confirmado, entra normalmente;
  - a prioridade da RC-06 só aparece depois da confirmação
- [X] T053 [P] [US3] Escrever `tests/planilhas/lista-anterior.test.ts`: ler um arquivo gerado pelo app (aba "Detalhe") gera uma `UltimaLista` só com as linhas de Revisado maior que 0 (FR-023); um arquivo sem a aba "Detalhe" é recusado com a mensagem registrada na T050
- [X] T054 [US3] Criar dois arquivos à mão e o caso ponta a ponta com configuração:
  - `tests/fixtures/configuracao-exemplo.json`:
    - `versao` 1 e parâmetros padrão;
    - `mesmo_produto`: {1020, 1021}, principal 1021; {1022, 1023}, principal 1022; {1024, 1025}, principal 1024; {1026, 1027}, principal 1027;
    - `similar`: {1018, 1019};
    - `ultimaLista` de 2026-12-13, com 1001 (24) e 1029 (33);
  - `tests/fixtures/lista-esperada-configuracao.json`:
    - a 1022 sai da lista, e a 1029 fica aguardando confirmação;
    - a 1018 leva "similar: PAO DE FORMA MARCAB 400G", e a 1019, "similar: PAO DE FORMA MARCAA 400G, que vende mais — pode ser removido";
    - "Revisar": 1022 Estoque alto (do grupo), 1028 Estoque alto, 1029 Possível item não lançado, 1032 Sem preço, 1033 Estoque negativo, 1034 Estoque alto e 9001 Vendido fora do planograma;
    - nenhum candidato pendente;
    - TOTAL PREVISTO de R$ 1.073,81 (sem arredondar, 1.073,8090), enquanto o arquivo não tem registros;
  - acrescentar o caso com essa configuração a `tests/e2e/lista-semanal.test.ts`;
  - em `lista-esperada.json`, acrescentar as 5 linhas "Possível duplicado ou similar" que o caso padrão passa a ter

### Implementation for User Story 3

- [X] T055 [US3] Implementar `src/regras/grupos.ts`:
  - `tokensDescricao`, com a normalização da D-09:
    - abreviações expandidas: CHOC → CHOCOLATE; REFRIG e REFRI → REFRIGERANTE; ENERG → ENERGETICO;
    - tamanho separado da descrição;
    - COM, C/, SEM e S/ ligados à palavra seguinte ("COM:SAL" e "SEM:SAL"); COMPOTA e SEMENTE não são ligadas;
    - palavras descartadas: genéricas (DE, DA, DO, DAS, DOS, E, AO, A, O, EM, P, PARA, NO, NA, UN, UND, UNID e UNIDADES), de embalagem (LATA, GARRAFA, PET, POTE, GALAO, PACOTE, PCT, CAIXA, CX, SACHE, FARDO, LONG e NECK) e neutras (ORIGINAL, TRADICIONAL, TRAD e CLASSICO);
    - palavras promocionais (GRATIS, LEVE, PAGUE, PROMO, PROMOCIONAL, BRINDE e qualquer termo com %) são descartadas e marcam o código como promocional;
  - `sugerirCandidatos`, com os 5 motivos e as exclusões da D-09:
    - não é candidato o par com tamanhos de dimensões diferentes ou mais de 20% distantes;
    - não é candidato o par que difere por uma palavra de versão (ZERO, DIET, LIGHT, INTEGRAL, INTEGRAIS, LACTOSE, ACUCAR, SUGAR, FREE, DESNATADO e SEMIDESNATADO) ou por palavra ligada a COM ou SEM;
    - marca similar exige uma palavra diferente de cada lado, pelo menos 2 em comum e nenhuma das diferentes na lista de sabores (a constante `SABORES` de `src/regras/grupos.ts`, com 67 palavras): LARANJA, UVA, LIMAO, MORANGO, CHOCOLATE, BAUNILHA, COCO, MARACUJA, MANGA, ABACAXI, PESSEGO, MACA, BANANA, GUARANA, COLA, LIMONADA, FRAMBOESA, CEREJA, MENTA, CAFE, CARAMELO, LEITE, BRANCO, WHITE, DARK, AMARGO, MEIO, ACAI, MELANCIA, TANGERINA, FLOCOS, CREME, QUEIJO, CEBOLA, CHURRASCO, PIMENTA, GALINHA, CARNE, BACON, PRESUNTO, FRANGO, TOMATE, NATURAL, MISTO, AVELA, AMENDOIM, BLACK, RED, BLUE, VERDE, ROSA, AZEDINHO, MANGO, LOCO, VIOLET, GINSENG, CAIPIRA, MOR, MARAC, LIMONETO, SODA, ABACATE, GOIABA, ERVA, DOCE, SALGADO e PICANTE;
    - nome contido no outro exige pelo menos 2 palavras em comum;
    - código promocional exige o mesmo tamanho e pelo menos metade das palavras em comum;
  - `aplicarGrupos`, conforme a D-08, item 5;
  - `marcadorSimilar`, com os textos de [contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md), que fica em `src/regras/texto.ts` junto dos outros marcadores;
  - `detalharProdutos`, com a venda do período e o estoque de cada produto, para a tela mostrar os dois lados de um par;
  - `validarDecisao`, com as invariantes da T051
- [X] T056 [P] [US3] Acrescentar a `src/regras/alertas.ts` a RC-11 (`possivelNaoLancado`). Membros não principais e produtos inativos deixam de receber o alerta de código morto
- [X] T057 [US3] Integrar grupos, candidatos e RC-11 em `gerarLista` (`src/regras/lista.ts`):
  - avaliar por grupo, com os similares lado a lado na categoria e os marcadores nos itens. O `ItemLista` do principal de um grupo de mesmo produto leva o atual e a venda somados do grupo, que aparecem no motivo e na aba "Detalhe";
  - pôr os candidatos pendentes no resultado e em "Revisar", uma linha por par ("A × B", alerta `candidato_grupo`);
  - deixar os itens `aguardandoConfirmacao` fora da lista, com `confirmarNaoLancado(id, incluir)`
- [X] T058 [P] [US3] Implementar `lerListaAnterior(planilha)` em `src/planilhas/ler.ts`: lê a aba "Detalhe" (colunas ID e Revisado) e fica só com as linhas de Revisado maior que 0
- [X] T059 [US3] Acrescentar a `src/config/armazenamento.ts` as operações de grupos, inativos, `ultimaLista` e `candidatosVistos`, validando as invariantes antes de salvar
- [X] T060 [US3] Acrescentar a `src/ui/revisar.ts` as decisões pendentes, conforme [contracts/interface-usuario.md](./contracts/interface-usuario.md):
  - cada par mostra a venda e o estoque de cada produto e o motivo, com os novos destacados. As opções são "Mesmo produto" (com a escolha do principal), "Similares", "Não são relacionados" (um toque) e "Marcar como inativo";
  - o possível item não lançado tem as opções "Incluir mesmo assim" e "Não incluir";
  - as decisões são salvas na hora e a lista é recalculada, sem bloquear o download;
  - "Para revisar" ganha um atalho para marcar código morto como inativo;
  - ao baixar, salvar a `UltimaLista` (só quantidade maior que 0); a cada geração, atualizar `candidatosVistos`
- [X] T061 [P] [US3] Acrescentar a `src/ui/gerar.ts` o campo opcional "Lista da semana anterior". Ele aceita um `lista-compras-*.xlsx`, substitui a lista lembrada e mostra "Lista anterior: 13/12/2026 · N itens"
- [X] T062 [P] [US3] Implementar a seção Grupos em `src/ui/configuracoes.ts`: a lista dos grupos (tipo, membros e principal) e dos produtos inativos, cada um com "Desfazer"

**Checkpoint**: o caso com configuração passa no ponta a ponta, e os cenários 5 (passo 2) e 6 do quickstart funcionam.

---

## Phase 6: User Story 4 - Embalagem e reposição por produto (Priority: P3)

**Goal**: o comprador registra a embalagem e a reposição de produtos específicos. Os registros ficam lembrados, e as sugestões passam a usá-los.

**Independent Test**: com os registros na configuração de exemplo, 1008 → 6 (1 × 6), 1010 → 12 (2 × 6) e 1018 → 3, com TOTAL PREVISTO de R$ 1.034,31. Também os passos 1 e 2 do cenário 7 do quickstart.

### Tests for User Story 4 ⚠️

- [X] T063 [P] [US4] Acrescentar a `tests/regras/embalagem.test.ts`:
  - a embalagem registrada vence o padrão: energético 473 ml registrado com 6 e necessidade de ~8 → 6 (US4 cenário 1);
  - produto sem embalagem conhecida sai em unidades (cenário 3);
  - a embalagem registrada vale também fora das bebidas
- [X] T064 [P] [US4] Acrescentar a `tests/regras/quantidade.test.ts` a RN-18:
  - pão de forma (4/sem, par 20, reposição 1,5): atual 3 → 3, e não 9; atual 6 → nada (cenário 4);
  - o gatilho é o menor entre 1,5 e a reposição;
  - a reposição substitui as 4 semanas da RN-12 e da RN-16 (0,5/sem, atual 2, reposição 2 → 1);
  - necessidade fracionária sobe para 1 (reposição 1, 1,2/sem, atual 1 → 1)
- [X] T065 [P] [US4] Escrever `tests/config/registros.test.ts`:
  - validação de `RegistroProduto`: embalagem "inteiro ≥ 1, opcional"; reposicaoSemanas "número > 0, opcional";
  - o registro continua valendo na semana seguinte (cenário 2);
  - "O registro de um produto que sai do planograma continua guardado e volta a valer se o produto voltar."
- [X] T066 [US4] Acrescentar a `tests/fixtures/configuracao-exemplo.json` os registros 1008 (embalagem 6), 1010 (embalagem 6) e 1018 (reposição 1,5). Atualizar `lista-esperada-configuracao.json`:
  - 1008 → 6 (1 × 6), R$ 52,22;
  - 1010 → 12 (2 × 6), R$ 72,28;
  - 1018 → 3, R$ 20,08;
  - TOTAL PREVISTO de R$ 1.034,31 (sem arredondar, 1.034,3125);
  - guardar no bloco `semRegistros` do mesmo JSON o total do caso sem os registros (R$ 1.073,81, que a US3 conferia sozinha) e as quantidades que os registros mudam (1008: 8, 1010: 9, 1018: 9), para o ponta a ponta continuar conferindo o número da US3;
  - acrescentar ao `tests/e2e/lista-semanal.test.ts` o bloco do caso com registros

### Implementation for User Story 4

- [X] T067 [P] [US4] Fazer a embalagem registrada vencer o padrão em `src/regras/embalagem.ts` (passo 1 da D-07)
- [X] T068 [US4] Implementar a RN-18 em `src/regras/quantidade.ts` e passar os registros por `gerarLista` em `src/regras/lista.ts`:
  - a reposição substitui a cobertura da RN-15 e as 4 semanas da RN-12 e da RN-16;
  - o gatilho é o menor entre o padrão e a reposição;
  - cobrir com testes em `tests/regras/lista.test.ts` que a embalagem e a reposição registradas chegam às sugestões, ao produto incluído pelo comprador e que o registro de um produto ausente é ignorado
- [X] T069 [P] [US4] Acrescentar a `src/config/armazenamento.ts` a gravação e a remoção de `RegistroProduto` (`gravarRegistro` e `removerRegistro`), com validação, mantendo o registro mesmo quando o produto sai do planograma:
  - o registro novo vale por inteiro e troca o que existia para o produto;
  - um registro sem embalagem, reposição nem canal é recusado, com a orientação de remover o registro
- [X] T070 [US4] Implementar "Registros por produto" em `src/ui/configuracoes.ts`:
  - busca do produto, pelo nome ou pelo ID, no relatório de estoque enviado na aba Gerar (`produtosDoEstoque` em `src/planilhas/validar.ts`), mesmo antes de gerar a lista, ou no da última lista gerada;
  - campos rotulados "Embalagem de compra" (inteiro ≥ 1) e "Reposição (semanas de venda)" (maior que 0), com salvar e remover; a vírgula vale como decimal, e campo vazio usa o padrão;
  - a lista dos registros, marcando os que estão "fora do planograma atual", e a opção de editar;
  - com uma lista aberta, salvar ou remover um registro refaz a lista na hora (`decidirNaConfig`)

**Checkpoint**: os registros são lembrados entre gerações e aplicados nas sugestões (passos 1 e 2 do cenário 7 do quickstart).

---

## Phase 7: User Story 5 - Parâmetros ajustáveis e cópia de segurança (Priority: P3)

**Goal**: o comprador ajusta os 7 parâmetros, restaura os padrões e exporta ou importa as configurações em arquivo.

**Independent Test**:
- com 30%, o preço de compra da 1004 passa a R$ 2,79;
- com cobertura de 4 semanas, as quantidades sobem, respeitando par e embalagem;
- exportar, limpar os dados e importar gera a mesma lista;
- os passos 3 e 4 do cenário 7 do quickstart funcionam.

### Tests for User Story 5 ⚠️

- [X] T071 [P] [US5] Acrescentar a `tests/regras/lista.test.ts`:
  - com `percentualCompra` 0,30, um item de R$ 3,99 tem preço de compra de R$ 2,79, e os totais acompanham (US5 cenário 1);
  - com `coberturaSemanas` 4, na fixture, 1001 vai de 24 para 36, 1005 de 12 para 18, 1018 de 9 para 13 e 1029 de 33 para 40, limitado pelo par (cenário 2), e todas as quantidades de RN-15 batem com o calculador independente;
  - na fixture, 30% só muda os preços e os totais, não as quantidades; o gatilho, o item caro, as semanas e o limite do giro baixo também vêm dos parâmetros
- [X] T072 [P] [US5] Escrever `tests/config/backup.test.ts`:
  - a exportação gera `planejador-compras-config-AAAA-MM-DD.json`, com a configuração inteira e `versao` 1;
  - a importação válida substitui tudo, sem misturar;
  - a importação inválida é recusada inteira, com mensagem que diz o problema, e nada muda. Casos: `versao` desconhecida, tipos errados, valor 0 ou negativo, `percentualCompra` fora de 0 a 1, principal fora do grupo e principal inativo;
  - exportar, importar e gerar a lista com as fixtures e `configuracao-exemplo.json` dá o mesmo resultado (cenário 3);
  - o arquivo com BOM é aceito, e a data do arquivo (`dataDoArquivoDeBackup`: a de dentro, senão a do nome) e o lembrete de 7 dias (`situacaoDoBackup`) estão cobertos
- [X] T073 [P] [US5] Escrever `tests/config/parametros.test.ts`: "Todos os valores precisam ser maiores que 0."; `percentualCompra` "Entre 0 e 1."; restaurar os padrões volta a `PARAMETROS_PADRAO` sem mexer no resto da configuração (`atualizarParametros` e `restaurarParametrosPadrao`)

### Implementation for User Story 5

- [X] T074 [US5] Implementar `src/config/backup.ts` ([contracts/configuracao.md](./contracts/configuracao.md)):
  - `exportarConfiguracao(config, data)` → `{ nomeArquivo, conteudo, config }`, com `ultimoBackupEm` atualizado também na `config` devolvida;
  - `importarConfiguracao(texto)` → `{ config }` ou `{ erro }`, validando tudo pelas regras do [data-model.md](./data-model.md);
  - um ponto de conversão de versões, para formatos futuros (`converterParaVersaoAtual`, em `validacao.ts`, que a importação já usa);
  - `dataDoArquivoDeBackup` e `situacaoDoBackup` (nunca houve backup, ou passou de 7 dias): as regras puras que a tela usa
- [X] T075 [US5] Acrescentar a `src/config/armazenamento.ts` a validação e a atualização dos parâmetros (`atualizarParametros`) e a restauração dos padrões (`restaurarParametrosPadrao`)
- [X] T076 [US5] Implementar "Parâmetros" e "Backup" em `src/ui/configuracoes.ts`:
  - os 7 campos rotulados, cada um com o padrão ao lado e as mensagens de validação, e o botão "Restaurar padrões". O percentual é digitado em %, e cada valor válido é salvo ao sair do campo, sem redesenhar a tela (`decidirNaConfig` com `semRedesenhar`), refazendo a lista aberta;
  - "Exportar configurações", que baixa o JSON;
  - "Importar configurações" (`.json`), com a confirmação "Isso vai substituir as configurações deste aparelho pelas do arquivo de 20/12/2026. Continuar?", usando a data do arquivo;
  - a data do último backup, com aviso se passar de 7 dias ou se nunca houver backup (também no alto da tela), e a dica de adicionar o site à tela inicial do iPhone (D-04);
  - a importação recusa arquivo que não é `.json` ou passa de 5 MB, e uma importação confirmada refaz a lista aberta (`substituirConfig`)

**Checkpoint**: parâmetros e backup funcionam (passos 3 e 4 do cenário 7 do quickstart).

---

## Phase 8: User Story 6 - Separar a lista por canal de compra (Priority: P3)

**Goal**: com o canal registrado por produto, a lista sai separada por canal, com subtotais. Os produtos sem canal vão para "Canal a definir".

**Independent Test**: com os canais da configuração de exemplo, os subtotais são:
- Distribuidor de bebidas: R$ 489,56;
- Pedido a fornecedores: R$ 49,83;
- Atacadista: R$ 11,68;
- Canal a definir: R$ 483,24.

O TOTAL PREVISTO continua R$ 1.034,31.

### Tests for User Story 6 ⚠️

- [X] T077 [P] [US6] Acrescentar a `tests/regras/lista.test.ts`:
  - com canais registrados, a lista fica por canal ("Pedido a fornecedores", "Distribuidor de bebidas", "Atacadista" e "Canal a definir", nessa ordem) e, dentro de cada canal, por categoria;
  - há subtotal por canal e por categoria, e o TOTAL PREVISTO é o da semana (US6 cenário 1);
  - produto sem canal vai para "Canal a definir" (cenário 2);
  - sem nenhum canal registrado, a lista é única, como antes (FR-018);
  - o canal não muda o que se compra, só como a lista é dividida; o canal de um grupo de mesmo produto é o do principal; um produto incluído pelo comprador entra no canal do registro dele; zerar na revisão tira o item do canal, e o canal que fica sem itens some;
  - um canal registrado num produto que não está na lista não divide a lista, e o item que aguarda confirmação (RC-11) não entra nos subtotais do canal
- [X] T078 [P] [US6] Acrescentar a `tests/planilhas/escrever.test.ts` os blocos de canal da aba "Lista" ([contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md)): a linha do canal em negrito, as categorias dentro dele e "Subtotal <canal>", com o mesmo TOTAL PREVISTO; as abas "Detalhe" e "Revisar" não mudam; sem canal, a aba "Lista" é a de sempre; o arquivo gravado e relido traz os mesmos blocos
- [X] T079 [US6] Acrescentar a `tests/fixtures/configuracao-exemplo.json` os canais:
  - `distribuidor`: 1001, 1002, 1004, 1005, 1006 e 1011;
  - `fornecedor`: 1013, 1018 e 1019;
  - `atacadista`: 1030.

  Atualizar `lista-esperada-configuracao.json` com os subtotais por canal: Distribuidor de bebidas R$ 489,56; Pedido a fornecedores R$ 49,83; Atacadista R$ 11,68; Canal a definir R$ 483,24; TOTAL PREVISTO R$ 1.034,31. O JSON esperado (`canais` e `blocosCanal`, com os itens e os subtotais por categoria de cada canal) sai do mesmo calculador independente das outras fixtures, sem usar o app. Acrescentar a `tests/e2e/lista-semanal.test.ts` os três cenários da US6 com a configuração de exemplo (o canal é lembrado ao salvar e carregar a configuração) e a `tests/config/registros.test.ts` a validação e a gravação do canal.

### Implementation for User Story 6

- [X] T080 [US6] Implementar em `src/regras/lista.ts` o agrupamento e os subtotais por canal, só quando algum produto tiver canal (FR-029): `recalcularTotais` passa a trazer `blocosCanal`, e `canalDoItem` e `itensDoCanalNaCategoria` servem ao arquivo e à tela. Os nomes e a ordem dos canais ficam em `src/regras/texto.ts`
- [X] T081 [P] [US6] Implementar os blocos de canal da aba "Lista" em `src/planilhas/escrever.ts`
- [X] T082 [P] [US6] Acrescentar aos registros por produto em `src/ui/configuracoes.ts` o campo "Canal de compra", com as opções Pedido a fornecedor, Distribuidor de bebidas, Atacadista e sem canal; a lista "Registros salvos" mostra o canal, e salvar sem embalagem, reposição nem canal é recusado
- [X] T083 [US6] Mostrar em `src/ui/revisar.ts` a lista por canal e categoria, com os subtotais por canal (o item zerado fica no canal dele, para poder voltar)

**Checkpoint**: a lista sai por canal no app e no Excel, e os registros são lembrados entre gerações (US6 cenário 3).

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: desempenho, ferramenta de validação com dados reais, acessibilidade, documentação e a validação final.

- [X] T084 [P] Gerar `tests/fixtures/estoque-1000.xlsx` e `tests/fixtures/vendas-1000.xlsx` em `tests/fixtures/gerar-fixtures.mjs` (1.000 produtos fictícios, com valores pseudoaleatórios de semente fixa). Escrever `tests/e2e/desempenho.test.ts`, que lê os arquivos, gera a lista e monta o arquivo em menos de 2 s no Node, como referência para a SC-010:
  - a fixture traz zerados, negativos, sem preço, acima do par, fora do planograma e centenas de candidatos a grupo (para a tela mostrar em lotes de 10);
  - o resultado é o mesmo em toda geração (determinismo) e os totais fecham;
  - no navegador, com a CPU 4 vezes mais lenta, a lista aparece em até 5 s depois do envio; "Mostrar mais" e a edição de uma quantidade refazem a tela sem travar e sem saltar a rolagem;
  - para isso, o cálculo da semana fica lembrado enquanto a entrada é a mesma (`gerarListaLembrada` em `src/regras/lista.ts`), e uma edição de quantidade só refaz as revisões
- [X] T085 [P] Criar `scripts/comparar-lista-manual.mjs` (`npm run comparar -- <lista do app> <lista manual>`), só para uso local e com os arquivos fora do repositório (SC-005), com o teste `tests/scripts/comparar-lista-manual.test.ts` (listas fictícias numa pasta temporária):
  - lê a aba "Detalhe" da lista do app (ID, Sugerido e Embalagem), o TOTAL PREVISTO da aba "Lista" e a lista manual (ID produto, Preço e a coluna da quantidade do comprador, achada pelo nome — Un, Unidades, Qtd, Comprar, Pedido — ou indicada por `--coluna` com o nome, a letra ou o número); aceita título acima do cabeçalho, `--aba`, ID repetido (soma) e número escrito como texto;
  - mostra a porcentagem dos itens sugeridos que ficam iguais ou a até 1 embalagem (meta: 80%), a diferença entre o TOTAL PREVISTO e o total manual, calculado com o mesmo preço de compra do app, preço × (1 − 33%), ou o de `--percentual-compra` (meta: até ±15%), os itens fora da tolerância, o que o comprador comprou e o app não sugeriu (e o contrário) e os itens em que a lista manual usa múltiplos de 6 ou 12 e o app comprou por unidade; `--json` imprime o mesmo resultado em JSON;
  - recusa em português o arquivo de trava (`~$`), o que não é .xlsx, as listas trocadas e a coluna que não existe, e avisa quando o arquivo está dentro do repositório;
  - não grava nada: só lê os arquivos e escreve no terminal
- [X] T086 [P] Revisar a acessibilidade em `src/ui/gerar.ts`, `src/ui/revisar.ts`, `src/ui/configuracoes.ts` e `src/ui/estilos.css`: rótulos em todos os campos, contraste, navegação por teclado com foco visível, áreas de toque de 44 px e `aria-live` nos totais e nas mensagens
  - `src/ui/anuncios.ts` (novo): duas regiões vivas fixas no casco do app, fora dos painéis (educada `role="status"` e urgente `role="alert"`). Os painéis marcam o que deve ser lido com `data-anuncio` (`erro`, `aviso`, `mensagem`, `total`), e só o que mudou desde o último desenho do painel é anunciado (`textosNovos`, testado em `tests/ui/anuncios.test.ts`). Motivo: o painel é refeito inteiro a cada mudança, e um `role="alert"` recriado junto repetiria o erro a cada clique. Os parâmetros, que mudam direto no DOM, anunciam na hora do evento.
  - O TOTAL PREVISTO é anunciado quando muda, e a busca de produtos diz quantos achou (WCAG 4.1.3). `tests/ui/acessibilidade.test.ts` impede `role="alert"`/`role="status"`/`aria-live` fora do anunciador.
  - Corrigido na auditoria com axe-core: nome acessível "Marcar como inativo: <produto>" (o texto visível vem primeiro, WCAG 2.5.3); itens zerados deixam de usar `opacity` (o texto ficava com 2,97:1) e passam a usar fundo e borda tracejada; anel de foco no campo de data inteiro (`:focus-within`).
  - Conferido em 18 estados reais no Chrome (axe-core 4.14.1, só fora do repositório): 0 violações; 0 alvos de toque abaixo de 44 px; Tab alcança todos os elementos, fecha o ciclo e todo foco tem anel com contraste de 3:1 ou mais (menor: 5,99:1); sem rolagem lateral em 320 px; contraste de todo texto de 4,5:1 ou mais (cálculo próprio, por causa dos "a revisar" do axe em elementos sob o cabeçalho e o rodapé fixos); bordas dos campos com 3:1 ou mais. Passos manuais no [quickstart](./quickstart.md), cenário 3.
- [X] T087 [P] Atualizar `README.md`:
  - o que o app faz;
  - a garantia de que os arquivos não saem do aparelho;
  - o uso semanal, com link para o quickstart;
  - os comandos e a publicação;
  - onde ficam as regras (na spec) e como mudá-las (spec e teste no mesmo commit)
- [X] T088 Conferir a constituição antes do pull request:
  - todo exemplo de RN e RC da spec tem um teste com o ID no nome;
  - `src/` não usa `fetch`, `XMLHttpRequest`, `WebSocket` nem `sendBeacon`;
  - `git ls-files "*.xlsx" "*.csv"` só lista arquivos de `tests/fixtures/`;
  - todos os textos da interface estão em pt-BR
  - Feito como teste, para valer em todo pull request (o workflow já roda `npm test`): `tests/constituicao.test.ts`, com o ajudante `tests/apoio/fontes.ts`. Lê as regras de `spec.md` (RN-01 a RN-19 e RC-01 a RC-11) e exige o ID no nome de algum teste para toda regra que traz exemplo; `src/` sem `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `sendBeacon` nem endereço de internet (comentários não contam); `git ls-files --cached --others --exclude-standard` só com planilhas e CSVs de `tests/fixtures/`, mais o `.gitignore` com os padrões que barram dados reais e a política `connect-src 'none'` do build; `lang="pt-BR"` e nenhuma palavra de interface em inglês nos textos de `src/` (heurística por lista de palavras).
  - A primeira leitura achou três regras com exemplo na spec e sem teste com o ID no nome: RN-04, RN-07 e RN-14. Os testes que já cobriam RN-04 e RN-07 ganharam o ID no nome (e um caso novo para a RN-04: a venda pede 57 e o teto é 7), e a RN-14 ganhou um teste ponta a ponta: com Mínimo crítico 15, 0 ou 9999 em todos os produtos do relatório de exemplo, a lista é igual à do caso padrão.
  - Conferido com violações plantadas num arquivo temporário (removido): `fetch`, endereço de internet e texto em inglês fazem o teste falhar.
- [X] T089 Rodar os cenários 1 a 7, 9 e 10 de `specs/001-lista-compras-semanal/quickstart.md` e corrigir o que falhar
  - Cenário 1: `npm test` com 550 testes em 22 arquivos, incluindo o ponta a ponta e a conferência da constituição (T088).
  - Cenários 2 e 4 a 7: no Chrome, pela tela, com os arquivos de exemplo, tanto em `npm run dev` (286 conferências) quanto no build servido por `vite preview` (287), todas passando. O cenário 4 confere cada mensagem com a tabela de [contracts/entrada-planilhas.md](./contracts/entrada-planilhas.md): trava do Excel, `.csv`, relatório não reconhecido, coluna faltando, texto no lugar de número, ID repetido, dois relatórios de estoque, falta do de vendas, período não informado, fim antes do início e o aviso do período de 20 dias. O roteiro do navegador (protocolo DevTools do Chrome) fica fora do repositório.
  - Cenário 3: só emulado (tela de 390 × 844 pontos, áreas de toque de 44 px ou mais, sem rolagem lateral, nenhuma requisição de rede). **Falta o teste no celular de verdade** (iPhone com Safari ou Android com Chrome), com o arquivo aberto no app de planilha.
  - Cenário 9 (SC-010): com os arquivos de 1.000 produtos, a lista aparece em cerca de 2 s no Chrome com a CPU 4 vezes mais lenta (limite de 5 s). Em Node, o caminho todo (ler, gerar e gravar) leva 0,45 s.
  - Cenário 10: o workflow só roda no GitHub. Simulado numa cópia limpa do que o git versionaria (arquivos não ignorados): `npm ci`, `npm run typecheck`, `npm test` e `npm run build` passam, e o JavaScript gerado tem o mesmo hash do build local. O YAML foi conferido a olho; o Actions o valida no primeiro push. **Falta conferir a publicação de verdade** depois do merge na `main` (aba Actions e aba Rede do site publicado).
  - Nada falhou no app. A única falha foi do meu roteiro em modo dev: ele clicava antes de a página terminar de recarregar.
- [ ] T090 Fazer com o comprador o cenário 8 de `specs/001-lista-compras-semanal/quickstart.md` (SC-001, SC-005, SC-008 e SC-011):
  - registrar em `specs/001-lista-compras-semanal/spec.md`, com data e motivo, as diferenças encontradas;
  - registrar também as respostas aos pontos a confirmar do plano: pendências G e I, D-07, D-08, D-09 e o caso da SC-009 com a RN-16 (T033);
  - não mudar nenhuma regra sem a confirmação dele (princípio II)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: não depende de nada. As T002 a T007 vêm depois da T001.
- **Foundational (Phase 2)**: depende do Setup e bloqueia todas as histórias.
- **US1 (Phase 3)**: depende da Foundational. É o MVP.
- **US2 (Phase 4)**: depende da US1, porque revisa a lista que ela gera.
- **US3 (Phase 5)**: depende da US1. As tarefas de interface (T060 a T062) vêm depois da US2, que também mexe em `src/ui/revisar.ts`.
- **US4, US5 e US6 (Phases 6 a 8)**: dependem da US1. Algumas tarefas usam `configuracao-exemplo.json` e por isso dependem da T054 (US3): a T066, a T072 e a T079.
- **Polish (Phase 9)**: depende das histórias que se quer entregar.

### User Story Dependencies

- **US1 (P1)**: só da Foundational.
- **US2 (P1)**: da US1.
- **US3 (P2)**: da US1, e da US2 só para a interface.
- **US4, US5 e US6 (P3)**: da US1 e, nas fixtures de configuração, da T054. Não dependem umas das outras. Mas mexem nos mesmos arquivos (`src/regras/lista.ts`, `src/config/armazenamento.ts`, `src/ui/configuracoes.ts` e as fixtures de configuração), então é mais seguro fazer uma de cada vez.

### Within Each User Story

- Os testes vêm primeiro e precisam falhar antes da implementação (princípio VI).
- As regras puras (`src/regras/`) vêm antes dos adaptadores (`src/planilhas/` e `src/config/`) e da interface (`src/ui/`).
- Cada história é concluída e tem o checkpoint validado antes da próxima.

### Parallel Opportunities

- **Setup**: T003 a T007 em paralelo, depois da T001.
- **Foundational**: T009, T010, T013 e T014 em paralelo, depois da T008.
- **US1**:
  - os testes T016 a T027 podem rodar em paralelo;
  - em seguida, T029 a T032;
  - depois, T033 e T034;
  - T038 a T040 em paralelo, depois da T037.
- **US2**: T044 e T045 em paralelo.
- **US3**:
  - T051 a T053 em paralelo, depois da T050;
  - T056 e T058 em paralelo com a T055;
  - T061 e T062 em paralelo.
- **US4 a US6**: dentro de cada história, os testes marcados com [P] rodam em paralelo. Entre as histórias, o paralelismo é limitado pelos arquivos compartilhados.

---

## Parallel Example: User Story 1

```bash
# Testes das regras da US1, juntos (arquivos diferentes):
Task: "T019 Escrever tests/regras/venda-semanal.test.ts"
Task: "T020 Escrever tests/regras/classificacao.test.ts"
Task: "T021 Escrever tests/regras/embalagem.test.ts"
Task: "T022 Escrever tests/regras/precos.test.ts"
Task: "T023 Escrever tests/regras/quantidade.test.ts"
Task: "T024 Escrever tests/regras/alertas.test.ts"

# Depois, as regras básicas, juntas:
Task: "T029 Implementar src/regras/venda-semanal.ts"
Task: "T030 Implementar src/regras/classificacao.ts"
Task: "T031 Implementar src/regras/embalagem.ts"
Task: "T032 Implementar src/regras/precos.ts"

# Com a leitura (T037) pronta, os adaptadores de planilha, juntos:
Task: "T038 Implementar src/planilhas/validar.ts"
Task: "T039 Implementar src/planilhas/converter.ts"
Task: "T040 Implementar src/planilhas/escrever.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Fazer o Setup (Phase 1).
2. Fazer a Foundational (Phase 2), que bloqueia as histórias.
3. Fazer a US1 (Phase 3).
4. **Parar e validar**: rodar `npm test` e os cenários 2 e 4 do quickstart.
5. Publicar, se estiver pronto: o merge na `main` publica no GitHub Pages.

### Incremental Delivery

1. Setup e Foundational.
2. US1, validar e publicar. É o MVP: a lista sugerida e o Excel.
3. US2, validar e publicar. Fecha as histórias P1, com a revisão antes de baixar.
4. US3, validar e publicar: duplicados, similares e item não lançado.
5. US4, US5 e US6, uma de cada vez.
6. Polish e validação com o comprador (T090).

### Parallel Team Strategy

Com mais de uma pessoa, depois da Foundational, uma pessoa faz a US1, e outra escreve os testes de regras da US3 e da US4, que só dependem de tipos e de regras puras. A interface e as fixtures de configuração seguem a ordem acima.

---

## Notes

- [P] = arquivos diferentes, sem dependência de tarefa incompleta.
- [USn] liga a tarefa à história, para rastreabilidade.
- Mudança de regra atualiza a spec e o teste no mesmo commit (constituição).
- Os textos esperados nos testes vêm dos contratos. Quando um texto muda, o contrato muda junto.
- Commits a cada tarefa ou grupo lógico, só quando o usuário pedir.

---

## Fixture de exemplo

Dados 100% fictícios, usados a partir das tarefas T016, T017 e T028. O período das vendas é de 10/10/2026 a 18/12/2026 (70 dias), então a venda semanal é o vendido ÷ 10. Os resultados seguem as regras da spec e as interpretações das decisões D-07 e D-08 do [research.md](./research.md). Foram calculados fora do app e conferidos por um script independente.

**Particularidades do arquivo de estoque**:
- uma linha em branco entre a 1017 e a 1018;
- a 1011 tem espaços duplos entre as palavras e um espaço no fim da descrição;
- o preço da 1004 é o texto "3,99";
- a categoria da 1014 está em minúsculas ("mercearia"), a da 1030 está vazia e a da 1031 é "Sem Categoria";
- o preço da 1032 está vazio;
- o Mínimo crítico da 1028 é 15. Nos outros produtos, ele pode ser qualquer valor, porque não entra no cálculo;
- Seleção é sempre 0, Capacidade mola é sempre 0, Tipo do Produto é sempre "Público", e os códigos são números fictícios de 13 dígitos.

Com essa disposição, a 1001 fica na linha 2, a 1011 na 12, a 1013 na 14 e a 1034 na 36.

| ID | Descrição | Categoria | Preço | Par | Atual | Vendido | Esperado (configuração padrão) |
|----|-----------|-----------|-------|-----|-------|---------|--------------------------------|
| 1001 | REFRIG. MARCAF COLA LATA 350ML | Bebidas | 4,99 | 60 | 23 | 175 (100 + 75) | 24 (2 × 12), RN-15, R$ 80,24 |
| 1002 | REFRIG. MARCAF GUARANA LATA 350ML | Bebidas | 4,99 | 60 | 15 | 175 | 36 (3 × 12), RN-15, R$ 120,36 |
| 1003 | REFRIG. MARCAF LARANJA LATA 350ML | Bebidas | 4,99 | 60 | 30 | 175 | fora da lista (gatilho de 26,25) |
| 1004 | REFRIG. MARCAF UVA LATA 350ML | Bebidas | "3,99" | 20 | 5 | 40 | 12 (1 × 12), RN-15, preço de compra R$ 2,67, R$ 32,08 |
| 1005 | REFRIGERANTE MARCAF COLA 2L | Bebidas | 9,99 | 30 | 5 | 50 | 12 (2 × 6), RN-15, R$ 80,32 |
| 1006 | REFRIG. MARCAF COLA ZERO 350ML | Bebidas | 4,99 | 36 | 10 | 120 | 24 (2 × 12), RN-15, R$ 80,24 (lata sem a palavra LATA) |
| 1007 | REFRIGERANTE MARCAF COLA GARRAFA 200ML | Bebidas | 3,50 | 24 | 2 | 60 | 16, RN-15, R$ 37,52 |
| 1008 | ENERGETICO MARCAM 473ML | Bebidas | 12,99 | 12 | 1 | 30 | 8, RN-15, R$ 69,63 |
| 1009 | AGUA MINERAL MARCAG S/ GAS 1,5L | Bebidas | 5,99 | 20 | 4 | 40 | 8, RN-15, R$ 32,11 |
| 1010 | SUCO MARCAS UVA 1L | Bebidas | 8,99 | 24 | 3 | 40 | 9, RN-15, R$ 54,21 |
| 1011 | CERVEJA MARCAC LATA 350ML (com espaços sobrando) | Bebidas Alcoólicas | 5,99 | 40 | 10 | 100 | 24 (2 × 12), RN-15, R$ 96,32 |
| 1012 | CERVEJA MARCAK PURO MALTE LATA 350ML | Bebidas Alcoólicas | 7,99 | 6 | 1 | 10 | 12 (1 × 12), RN-15, R$ 64,24, "passa de 8 semanas (embalagem)" |
| 1013 | BISCOITO MARCAB RECHEADO 100G | Mercearia | 3,49 | 10 | 3 | 40 | 7, RN-15 limitada pelo par (RC-04), R$ 16,37 |
| 1014 | FERMENTO MARCAD 100G | mercearia | 8,00 | 10 | 2 | 5 | 2, RN-16, R$ 10,72 |
| 1015 | CANELA EM PO MARCAD 30G | Mercearia | 8,00 | 10 | 3 | 5 | fora da lista (giro baixo barato só pede com 2 ou menos) |
| 1016 | AZEITE EXTRA VIRGEM MARCAE 500ML | Mercearia | 26,99 | 4 | 1 | 2 | 1, RN-12, R$ 18,08, "passa de 8 semanas (mínimo de 1)" |
| 1017 | QUEIJO PARMESAO RALADO MARCAQ 200G | Mercearia | 22,00 | 6 | 1 | 7 | 3, RN-12, R$ 44,22 |
| 1018 | PAO DE FORMA MARCAA 400G | Mercearia | 9,99 | 20 | 3 | 40 | 9, RN-15, R$ 60,24 |
| 1019 | PAO DE FORMA MARCAB 400G | Mercearia | 9,99 | 10 | 1 | 10 | 2, RN-15, R$ 13,39 |
| 1020 | CHOCOLATE CROCANTE AO LEITE 41,5G | Doces | 4,99 | 24 | 0 | 0 | Revisar: Código sem venda e zerado |
| 1021 | CHOCOLATE MARCAX CROCANTE AO LEITE 41,5G | Doces | 4,99 | 70 | 20 | 80 | fora da lista |
| 1022 | CREME DENTAL MARCAT TRIPLA ACAO 90G | Higiene | 6,99 | 9 | 0 | 10 | 3, RN-15, R$ 14,05, ZERADO |
| 1023 | CREME DENTAL MARCAT TRIPLA AÇÃO 90G | Higiene | 6,99 | 8 | 12 | 0 | Revisar: Estoque alto (sem venda e com estoque) |
| 1024 | CHOCOLATE BRANCO MARCAY 80G | Doces | 13,50 | 17 | 8 | 20 | fora da lista |
| 1025 | CHOC MARCAY 80G BRANCO 20% GRATIS | Doces | 13,50 | 17 | 0 | 0 | Revisar: Código sem venda e zerado |
| 1026 | CHOCOLATE MARCAZ 85G | Doces | 13,90 | 17 | 0 | 0 | Revisar: Código sem venda e zerado |
| 1027 | CHOCOLATE MARCAZ AO LEITE 80G | Doces | 13,90 | 17 | 0 | 44 | 13, RN-15, R$ 121,07, ZERADO |
| 1028 | SABONETE MARCAH 90G | Higiene | 2,99 | 10 | 20 | 20 | Revisar: Estoque alto |
| 1029 | LEITE INTEGRAL MARCAL 1L | Frios e Laticínios | 5,49 | 40 | 0 | 110 | 33, RN-15, R$ 121,38, ZERADO |
| 1030 | DETERGENTE MARCAN 500ML | (vazia) | 2,49 | 12 | 2 | 30 | 7, RN-15, R$ 11,68, em "Sem categoria" |
| 1031 | ESPONJA MARCAO | Sem Categoria | 1,99 | 10 | 1 | 20 | 5, RN-15, R$ 6,67, em "Sem categoria" |
| 1032 | PRODUTO SEM PRECO MARCAP | Mercearia | (vazio) | 10 | 0 | 30 | Revisar: Sem preço |
| 1033 | PRODUTO NEGATIVO MARCAR | Mercearia | 4,00 | 12 | −2 | 30 | 9, RN-15, R$ 24,12, ZERADO; Revisar: Estoque negativo |
| 1034 | PRODUTO PARADO MARCAU | Mercearia | 5,00 | 6 | 5 | 0 | Revisar: Estoque alto (sem venda e com estoque) |
| 9001 | SALGADINHO MARCAV 50G (só no relatório de vendas, categoria Salgadinhos) | — | — | — | — | 15 | Revisar: Vendido fora do planograma |

**Resultado esperado com a configuração padrão, sem ajuste**:
- subtotais:

  | Categoria | Subtotal |
  |-----------|----------|
  | Bebidas | R$ 586,70 |
  | Bebidas Alcoólicas | R$ 160,56 |
  | Doces | R$ 121,07 |
  | Frios e Laticínios | R$ 121,38 |
  | Higiene | R$ 14,05 |
  | Mercearia | R$ 187,14 |
  | Sem categoria | R$ 18,34 |

- TOTAL PREVISTO: R$ 1.209,24 (sem arredondar, 1.209,2428);
- prioridades (ZERADO): 1022, 1027, 1029 e 1033;
- cobertura acima de N semanas: 1012, pela embalagem, e 1016, pelo mínimo de 1 unidade;
- candidatos a grupo, a partir da US3: 1018 × 1019, 1020 × 1021, 1022 × 1023, 1024 × 1025 e 1026 × 1027. Os sabores e a versão zero (1001 a 1004 e 1006) não formam pares.

**Variações**:

| Caso | Mudanças em relação ao padrão | TOTAL PREVISTO |
|------|-------------------------------|----------------|
| +30% em Bebidas (US1) | Só Bebidas muda: 1001 → 36; 1002 → 48; 1003 entra com 36; 1007 → 21; 1008 → 11; 1009 → 12; 1010 → 13. O subtotal de Bebidas fica em R$ 865,28 | R$ 1.487,82 |
| Revisão (US2) | 1001 → 36; 1013 → 0; 1003 incluído com 12 | R$ 1.273,11 |
| Configuração de exemplo: grupos e lista anterior (US3) | A 1022 sai (o grupo soma 12 e tem estoque alto). A 1029 aguarda confirmação (RC-11). Os pães levam os marcadores de similar | R$ 1.073,81 |
| Mais os registros (US4) | 1008 → 6 (1 × 6); 1010 → 12 (2 × 6); 1018 → 3 | R$ 1.034,31 |
| Mais os canais (US6) | Subtotais: Distribuidor de bebidas R$ 489,56; Pedido a fornecedores R$ 49,83; Atacadista R$ 11,68; Canal a definir R$ 483,24 | R$ 1.034,31 |
| Cobertura de 4 semanas (US5) | 1001 → 36; 1005 → 18; 1018 → 13; 1029 → 40, limitado pelo par | — |
