# Quickstart: validação da lista de compras semanal

**Data**: 2026-12-19 · **Plano**: [plan.md](./plan.md) · **Spec**: [spec.md](./spec.md)

Roteiro para provar, de ponta a ponta, que a feature funciona. Os formatos e as regras estão nos [contratos](./contracts/) e no [modelo de dados](./data-model.md). Aqui ficam só os passos e os resultados esperados.

## Pré-requisitos

- Node.js 22 (LTS) ou mais novo, com npm.
- Um navegador de computador atual.
- Para os cenários 3, 8 e 9:
  - um celular (iPhone com Safari ou Android com Chrome) na mesma rede Wi-Fi do computador;
  - um app de planilha no celular: Excel, Google Planilhas ou Numbers.
- Para o cenário 8: as planilhas reais e as listas manuais do comprador numa pasta **fora** do repositório.
- Para o cenário 10: GitHub Pages ativado no repositório, com a origem "GitHub Actions".

## Comandos

| Comando | O que faz |
|---------|-----------|
| `npm install` | instala as dependências |
| `npm test` | roda todos os testes automatizados |
| `npm run dev` | abre o app em modo de desenvolvimento |
| `npm run dev -- --host` | o mesmo, acessível pelo celular na rede local |
| `npm run build` e `npm run preview` | gera o site como será publicado, com a política de segurança, e o serve localmente |
| `npm run fixtures` | recria as planilhas fictícias de `tests/fixtures/` |
| `npm run comparar -- <lista do app> <lista manual>` | compara as duas listas e calcula as metas da SC-005 |

## Arquivos de exemplo (`tests/fixtures/`)

Todos são fictícios ([research.md](./research.md), D-11).

| Arquivo | Uso |
|---------|-----|
| `estoque-exemplo.xlsx` e `vendas-exemplo.xlsx` | Relatórios de exemplo. Cada regra da spec tem pelo menos um produto que reproduz um exemplo dela. Período das vendas: 10/10/2026 a 18/12/2026 (70 dias). |
| `lista-esperada.json` | A lista que esses relatórios devem gerar, sem edição, escrita à mão a partir da spec. |
| `configuracao-exemplo.json` | Configuração com grupos decididos, registros por produto e canais. |
| `erros/` | Um arquivo por erro de entrada: trava do Excel, CSV, coluna faltando, texto em coluna numérica e ID repetido. |
| `estoque-1000.xlsx` e `vendas-1000.xlsx` | Planograma com 1.000 produtos, para o teste de desempenho. |

## Cenários

### 1. Testes automatizados (princípio VI)

Rode `npm test`.

Esperado:
- todos os testes passam;
- cada exemplo de regra (RN e RC) aparece pelo ID no nome de um teste;
- o teste ponta a ponta lê os relatórios de exemplo, gera o `.xlsx`, relê o arquivo e confere o resultado com `lista-esperada.json`.

### 2. Lista a partir dos relatórios de exemplo (US1 e US2)

1. Rode `npm run dev` e abra o endereço mostrado.
2. Em **Gerar**, envie `estoque-exemplo.xlsx` e `vendas-exemplo.xlsx`, em qualquer ordem, e informe o período de 10/10/2026 a 18/12/2026.
3. Toque em **Gerar lista**.

Esperado:
- a lista é igual a `lista-esperada.json`, com o motivo em cada item;
- o produto que reproduz a RN-15 (17,5 por semana, par 60, atual 23, fardo de 12) sai com 24 (2 × 12);
- o item barato de giro baixo (0,5 por semana) sai com 2 quando o atual é 2 e não aparece quando o atual é 3 (RN-16);
- os códigos sem venda e zerados ficam em "Para revisar", sem sugestão (RC-05).

4. Gere de novo com o ajuste da semana de +30% em Bebidas.

Esperado:
- o produto da RN-15 sai com 36 (3 × 12), e o motivo mostra "+30% da semana";
- os produtos das outras categorias não mudam (RN-17);
- depois de baixar, uma lista nova começa sem ajuste (FR-030).

### 3. No celular: gerar, revisar e baixar (SC-007)

1. Rode `npm run dev -- --host` e abra no celular o endereço de rede mostrado.
2. Repita o cenário 2 pelo celular, mude a quantidade de um item e toque em **Baixar Excel**. No iPhone, o arquivo vai para o app Arquivos.
3. Abra o arquivo no app de planilha.

Esperado:
- todas as telas cabem na largura do celular, sem zoom nem rolagem lateral;
- o arquivo `lista-compras-AAAA-MM-DD.xlsx` abre com as abas "Lista", "Detalhe" e "Revisar";
- a aba "Lista" cabe na largura da tela, traz a quantidade alterada e mostra os totais (preço de compra, total do item, subtotais e TOTAL PREVISTO são fórmulas: ao mudar uma quantidade no Excel, os totais acompanham) ([contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md)).

Acessibilidade (T086), no computador, com os mesmos arquivos de exemplo:
1. Percorra cada aba só com o teclado (Tab, Shift+Tab, Enter, Espaço e as setas nas abas). Todo botão e todo campo é alcançado, o foco aparece em todos (anel azul), nada prende o foco e as setas trocam de aba.
2. Estreite a janela até 320 px e aumente o zoom para 200%: nenhuma tela exige rolagem lateral e nenhum texto some.
3. No Chrome, rode a auditoria de acessibilidade do Lighthouse (DevTools) ou a extensão axe DevTools em cada aba, com a lista aberta. Esperado: nenhuma violação. Os avisos "a revisar" dos botões − e + são esperados: o texto visível é só um símbolo, e o nome acessível diz a ação e o produto.
4. Com um leitor de tela (NVDA no Windows ou VoiceOver no iPhone), na aba Revisar: mude a quantidade de um item e ouça "TOTAL PREVISTO R$ …" com o valor novo, sem sair do campo. Em Gerar, envie um relatório errado: o erro é lido uma vez, e continua só na tela quando você troca de aba e volta. Em Configurações, digite um valor inválido num parâmetro e ouça o erro na hora.

### 4. Erros de entrada (FR-002 a FR-004, SC-006)

Envie os arquivos de `tests/fixtures/erros/`, um por vez. Teste também estes casos:
- dois relatórios de estoque juntos;
- um período com a data de fim antes da de início;
- um período de 20 dias.

Esperado:
- cada caso mostra a mensagem da tabela de [contracts/entrada-planilhas.md](./contracts/entrada-planilhas.md), em português, com o arquivo, a aba e a coluna ou a linha;
- nos erros, nenhuma lista é gerada;
- o período curto só gera um aviso, e a lista sai normalmente.

### 5. Revisão e lista anterior (FR-015 e FR-023)

1. Na lista do cenário 2, altere a quantidade de um item, zere outro e inclua, pela busca, um produto do planograma que não foi sugerido.

Esperado:
- os subtotais e o TOTAL PREVISTO mudam na hora;
- o item zerado sai da lista;
- o produto incluído aparece na sua categoria, com preço de compra e total.

2. Baixe a lista e gere outra com os mesmos relatórios.

Esperado: os itens baixados que continuam zerados no estoque aparecem como "possível item não lançado" e só entram com a confirmação do comprador (RC-11). Os que não forem confirmados ficam fora do arquivo e vão para "Revisar".

### 6. Grupos e similares (US3 e SC-002)

1. Gere a lista do cenário 2 com a configuração padrão.

Esperado:
- em "Decisões pendentes" aparecem os pares fictícios dos casos da US3: código antigo × novo, estoque num código e venda no outro, código promocional, variação de gramatura e marcas similares de pão de forma;
- o par de sabores (laranja × uva), com os dois vendendo, não aparece (US3, cenário 5);
- dá para revisar e baixar a lista sem decidir nada.

2. Decida "Mesmo produto" nos quatro primeiros pares, com o código ativo como principal, e "Similares" nos pães.

Esperado:
- cada grupo de mesmo produto tem no máximo uma sugestão, no código principal, calculada com o estoque e as vendas somados (RN-06);
- os pães aparecem lado a lado: o que vende menos leva "similar: …, que vende mais — pode ser removido", e o outro leva "similar: …" (RN-19);
- gerando de novo, as decisões são reaproveitadas, e só aparecem candidatos novos (FR-022).

### 7. Configurações e backup (US4, US5, US6 e FR-026)

1. Em **Configurações**, faça estes registros (a busca do produto funciona assim que o relatório de estoque é enviado na aba **Gerar**):
   - a embalagem de 6 para um suco;
   - uma reposição de 1,5 semana para o pão de forma que vende 4 por semana;
   - um canal de compra para dois produtos (em "Canal de compra", Pedido a fornecedor para um e Distribuidor de bebidas para o outro).
2. Recarregue a página e gere de novo.

Esperado:
- os registros continuam valendo;
- o suco sai em múltiplos de 6;
- o pão de forma, com par 20 e atual 3, passa de 9 para 3 (RN-18);
- a lista sai separada por canal, com subtotal por canal e um bloco "Canal a definir" para os produtos sem canal, e o TOTAL PREVISTO não muda (US6);
- no arquivo baixado, a aba Lista traz os mesmos blocos de canal, com "Subtotal <canal>" em negrito;
- com a configuração de exemplo importada (`tests/fixtures/configuracao-exemplo.json`), os subtotais por canal são R$ 489,56 no distribuidor de bebidas, R$ 49,83 nos fornecedores, R$ 11,68 no atacadista e R$ 483,24 em "Canal a definir", e o TOTAL PREVISTO fica R$ 1.034,31.

3. Mude a cobertura alvo de 3 para 4 semanas (o campo salva ao sair dele; com a lista aberta, ela é refeita na hora) e gere de novo.

Esperado:
- as quantidades dos itens que vendem 1 ou mais por semana aumentam, respeitando o teto do par (US5);
- "Restaurar padrões" volta aos valores da FR-025.

4. Exporte as configurações. Limpe os dados do site no navegador e importe o arquivo.

Esperado:
- a importação pede confirmação, com a data do arquivo;
- com os mesmos relatórios, a lista sai igual à de antes (US5);
- um arquivo de configuração alterado à mão com um valor inválido é recusado inteiro, com uma mensagem clara ([contracts/configuracao.md](./contracts/configuracao.md)).

### 8. Validação local com dados reais (SC-001, SC-005, SC-008 e SC-011)

Só no computador do comprador ou do desenvolvedor. As planilhas reais e os resultados ficam fora do repositório, e nada disso é commitado.

1. Abra o build local (`npm run preview`) ou o site publicado, com as ferramentas do navegador abertas na aba **Rede**.
2. Repita estes passos por pelo menos 3 semanas:
   1. exporte os dois relatórios do sistema de gestão no dia da lista;
   2. gere a lista no app, sem editar, e baixe o arquivo numa pasta fora do repositório;
   3. o comprador faz a lista à mão, como hoje, no próprio relatório de estoque, com uma coluna a mais para a quantidade comprada (em geral chamada `Un`);
   4. rode `npm run comparar -- <lista do app> <lista manual>`. O script só lê os arquivos e escreve no terminal, e avisa se algum deles estiver dentro do repositório. Se a coluna da quantidade tiver outro nome, use `--coluna` com o nome, a letra ou o número dela. Se você mudou o desconto de compra em Configurações, passe o mesmo valor em `--percentual-compra`. `npm run comparar -- --ajuda` mostra todas as opções.
3. Numa dessas semanas, o comprador revisa e baixa a lista real pelo celular. Cronometre e peça que ele explique o motivo de 10 itens sorteados.

Esperado:
- a comparação mostra:
  - em pelo menos 80% dos itens sugeridos pelo app, a quantidade igual à manual ou a no máximo 1 embalagem dela (o que o comprador não comprou conta como 0). O relatório mostra também a conta que inclui o que o comprador comprou e o app não sugeriu;
  - o TOTAL PREVISTO a até 15% do total manual, para mais ou para menos (SC-005);
  - os itens em que a lista manual usa múltiplos de 6 ou 12 e o app comprou por unidade. O comprador registra essas embalagens ([research.md](./research.md), D-07);
- a aba Rede não mostra nenhuma requisição depois do carregamento da página (SC-008);
- o comprador vai dos relatórios à lista baixada em até 15 minutos (SC-001) e entende o motivo de pelo menos 9 dos 10 itens (SC-011);
- as diferenças viram pendências na spec, com data e motivo, antes de qualquer mudança de regra (constituição, princípio II).

### 9. Desempenho (SC-010)

No celular, envie `estoque-1000.xlsx` e `vendas-1000.xlsx`.

Esperado: a lista aparece em até 5 segundos depois do envio.

### 10. Publicação ([research.md](./research.md), D-05)

1. Faça o merge na `main`.
2. Acompanhe o workflow na aba **Actions** do repositório.

Esperado:
- os testes passam, e o site é publicado em `https://<usuário>.github.io/planejador-de-compras/`;
- com algum teste falhando, nada é publicado;
- no site publicado, a aba Rede continua sem requisições depois do carregamento.
