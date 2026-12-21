# Research: Lista de compras semanal do mini mercado autônomo

**Data**: 2026-12-19 · **Plano**: [plan.md](./plan.md) · **Spec**: [spec.md](./spec.md)

Cada decisão segue o formato Decisão / Motivo / Alternativas. As decisões D-07 e D-08 são interpretações de cálculo: não mudam nenhuma regra de negócio, mas afetam números, então ficam registradas para auditoria (constituição, princípio II).

Nenhum item do Technical Context ficou como NEEDS CLARIFICATION.

## D-01 — Linguagem, build e interface

- **Decisão**: TypeScript em modo estrito, com Vite para desenvolvimento e build. A interface não usa framework: um estado único em memória e funções de renderização por seção, manipulando o DOM direto.
- **Motivo**:
  - os tipos protegem o cálculo (quantidades, unidades, IDs) e documentam as entradas e saídas das regras;
  - o Vite gera o site estático com o caminho base do GitHub Pages e serve o app na rede local, para testar no celular;
  - a interface tem três seções e uma lista editável, e um framework não traria ganho que justifique a dependência (princípio V).
- **Alternativas**:
  - JavaScript sem build: sem tipos, e os testes ficam mais trabalhosos;
  - React, Vue ou Svelte: dependência de runtime sem necessidade comprovada;
  - Preact: pequeno, e fica como saída se a tela de revisão crescer demais.

## D-02 — Leitura e escrita de .xlsx

- **Decisão**: `read-excel-file` para ler os relatórios e `write-excel-file` para gerar a lista, as duas com licença MIT. Só os módulos de `src/planilhas/` importam essas bibliotecas, e as versões ficam fixadas no `package-lock.json`.
- **Motivo**:
  - são pequenas, mantidas e focadas em uma tarefa;
  - a escrita aceita estilos simples (negrito, largura de coluna, quebra de texto), que ajudam a ler a lista no celular (princípio IV);
  - as APIs mudam entre versões maiores: na versão 9 da leitura, a entrada do navegador é `read-excel-file/browser`, e a função `readSheetNames` saiu na versão 8; na versão 4 da escrita, a entrada do navegador é `write-excel-file/browser` e usa Web Worker. Isolar o uso nos adaptadores e cobri-los com testes de fixtures limita o impacto dessas mudanças.
- **Alternativas**:
  - SheetJS Community Edition: completa, mas o pacote do npm parou na 0.18.5, com falhas de segurança conhecidas (CVE-2023-30533 e CVE-2024-22363). As versões corrigidas saem só pelo CDN da SheetJS, e a edição gratuita não grava estilos;
  - ExcelJS: grava estilos, mas é bem maior e voltada a Node;
  - leitor e gravador próprios (zip + XML): menos dependências, porém mais código para manter e testar.
- **Ponto de atenção**: confirmar no primeiro protótipo que a geração e o download do arquivo funcionam no Safari do iOS e no Chrome do Android ([quickstart.md](./quickstart.md), cenário 3).
- **Confirmado na implementação (T002, versões `read-excel-file` 9.3.30 e `write-excel-file` 4.1.21)**:
  - leitura: `import lerXlsx from 'read-excel-file/browser'` (ou `/node`, nos testes) devolve todas as abas como `[{ sheet, data }]`, com células `string | number | boolean | Date | null`. A opção `worker: false` desliga o Web Worker;
  - escrita: `writeXlsxFile([{ sheet, data, columns: [{ width }] }], { worker: false })`, com `.toBlob()` no navegador e `.toBuffer()` no Node. Cada célula pode ser um objeto com `value`, `format`, `fontWeight: 'bold'` e `wrap: true`;
  - decisão: o app usa `worker: false` na leitura e na escrita. Os arquivos têm centenas de linhas, então o worker não traz ganho, e a política de segurança (D-06) não precisa liberar `blob:` para workers.

## D-03 — Testes

- **Decisão**: Vitest, em três níveis:
  1. regras: um teste por exemplo da spec, com o ID da regra no nome do teste;
  2. adaptadores de planilha: leitura, reconhecimento, validação e escrita, com fixtures fictícias;
  3. ponta a ponta: fixtures de entrada → lista → `.xlsx` gerado → releitura do arquivo e comparação com a lista esperada.
- **Motivo**:
  - integra com Vite e TypeScript sem configuração extra;
  - os níveis 1 e 3 atendem ao princípio VI: testes a partir dos exemplos e ao menos um teste ponta a ponta com Excel de exemplo;
  - os testes rodam em Node, com a entrada Node das mesmas bibliotecas. A conversão das linhas da planilha em modelo é a mesma função usada no navegador.
- **Alternativas**:
  - Jest: mais configuração para TypeScript e módulos ES;
  - Playwright, para testar no navegador: pesado, e as regras não dependem da interface. Reavaliar se a interface crescer.

## D-04 — Armazenamento no aparelho

- **Decisão**:
  - a Configuração do comprador fica em `localStorage`, numa única chave versionada (`planejador-compras:v1`), em JSON;
  - backup e troca de aparelho usam um arquivo `.json` exportado e importado (FR-026);
  - ao abrir, o app pede ao navegador armazenamento persistente, quando ele oferece isso;
  - a tela mostra a data do último backup e lembra o comprador de exportar se ela passar de 7 dias.
- **Motivo**:
  - o volume é pequeno (dezenas de KB) e a API é simples;
  - o lembrete existe porque navegadores podem apagar dados de sites pouco usados. O Safari, por exemplo, pode limpar os dados de um site que fica 7 dias de uso do navegador sem ser aberto, e a lista é semanal. Adicionar o site à tela inicial do iPhone reduz esse risco.
- **Cuidados**:
  - no GitHub Pages, a origem `usuario.github.io` é compartilhada com outros sites do mesmo usuário, e a chave com prefixo próprio evita conflito;
  - o conteúdo das planilhas não é guardado. Ficam só decisões, registros, parâmetros e a última lista (ID, descrição e quantidade).
- **Alternativas**:
  - IndexedDB: assíncrono e mais complexo, sem ganho para esse volume;
  - só arquivo: o comprador teria de importar a configuração toda semana.

## D-05 — Publicação

- **Decisão**: GitHub Pages, com um workflow do GitHub Actions. Em pull requests, o workflow roda os testes. Em push na `main`, ele instala as dependências, roda os testes, faz o build e publica; testes falhando bloqueiam a publicação. O caminho base do Vite é `/planejador-de-compras/`.
- **Motivo**: exigência da constituição (princípio III e restrições técnicas), com custo zero.
- **Alternativas**: Netlify e Vercel, aceitos só se o GitHub Pages for inviável, o que não é o caso.

## D-06 — Privacidade técnica

- **Decisão**: nenhuma chamada de rede depois que a página carrega:
  - sem analytics;
  - sem fontes ou scripts de CDN (usa a fonte do sistema);
  - uma Content-Security-Policy no build publicado, que só permite recursos do próprio site (`default-src 'self'`) e bloqueia conexões abertas pelo código (`connect-src 'none'`). A política final é `default-src 'self'; connect-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'`.
  - **Conferido no navegador (T043)**: não foi preciso nenhuma exceção. As duas bibliotecas rodam com `worker: false`, então não há Web Worker nem `blob:` em `script-src` ou `worker-src`. A leitura, a geração e o download do Excel funcionam com a política ativa, sem erro no console e sem nenhuma requisição de rede depois do carregamento.
  - O ícone da página é um `data:` embutido no `index.html` (permitido por `img-src`), para o navegador não pedir `/favicon.ico` e receber 404.
  - O app não usa o atributo `style`, que `style-src 'self'` bloquearia.
- **Motivo**: o princípio III exige que os arquivos nunca saiam do aparelho. A política de segurança impede, por construção, que um código acidental envie dados (FR-027, SC-008).
- **Cuidado**: a política fica fora do modo de desenvolvimento, porque o Vite injeta estilos e uma conexão de recarga que ela bloquearia.
- **Alternativas**: confiar só na revisão de código, sem barreira técnica.

## D-07 — Embalagens padrão das bebidas (RN-08) pela descrição

- **Decisão**: a descrição é normalizada (maiúsculas, sem acentos, espaços simples). Os volumes são lidos em qualquer grafia: "2L", "2 L", "2 LITROS", "1,5L", "1.5L", "350ML" e "350 ml". A embalagem sai da primeira condição que valer, nesta ordem:
  1. registro do comprador para o produto (US4), que sempre vence;
  2. produto fora das categorias de bebidas (o nome da categoria não contém "BEBIDA") → unidade (RN-13);
  3. cerveja (`CERVEJA`) → 12;
  4. refrigerante (`REFRIG`, que cobre "REFRIG." e "REFRIGERANTE") de 2 L ou 1,5 L → 6;
  5. lata → 12: a palavra `LATA`, ou um refrigerante com volume de lata (269 ml ou 350 ml) e sem `GARRAFA` nem `PET` na descrição;
  6. qualquer outra bebida → unidade.
- **Motivo**:
  - segue a RN-08 e a RN-13: os padrões valem só para bebidas, e o resto é comprado por unidade até o comprador registrar a embalagem;
  - as grafias foram conferidas localmente no planograma real. Há latas de refrigerante sem a palavra LATA na descrição (ex.: Coca-Cola Zero 350 ml, comprada em múltiplos de 12 na lista manual de 10/03/2026), por isso o volume de lata conta;
  - ficam por unidade até o comprador registrar a embalagem: energéticos, garrafinhas de 200 ml, água e suco de qualquer tamanho, refrigerante de 2,5 L e refrigerante cuja descrição não diz "refrigerante" (ex.: algumas marcas de 2 L);
  - na dúvida, a unidade é o padrão mais seguro: um fardo de 12 aplicado por engano a um item de par 3 compraria 4 vezes o necessário;
  - o motivo da sugestão sempre mostra a embalagem usada, e a validação local lista as bebidas que ficaram por unidade, para o comprador conferir ([quickstart.md](./quickstart.md), cenário 8).
- **Alternativas**:
  - uma coluna de embalagem no planograma: não existe no relatório atual;
  - cadastro manual de todas as bebidas: trabalhoso, e fica só para as exceções.

## D-08 — Interpretações de cálculo, registradas para auditoria

1. **Dias do período** = fim − início + 1, porque o relatório inclui os dois dias. De 21/09 a 19/12 são 90 dias.
2. **Venda semanal** = vendido ÷ (dias ÷ 7), sem arredondar. Só a quantidade final é arredondada.
3. **Ordem do cálculo** de um item que vende 1 ou mais por semana:
   1. venda considerada: a venda semanal, com o ajuste da semana quando houver (RN-17);
   2. gatilho: 1,5 semana (RN-15), ou o menor entre esse valor e a reposição registrada (RN-18). Com o estoque no gatilho ou acima dele, não há sugestão;
   3. necessidade = semanas de reposição × venda considerada − estoque, no mínimo 1;
   4. teto par − atual (RC-04). Se o teto for 0 ou menos, não há sugestão (RN-04), mesmo com o gatilho disparado. Isso só acontece quando o par é menor que 1,5 semana de venda;
   5. arredondamento para a embalagem (RN-13): o múltiplo mais próximo, com empate para cima e no mínimo 1 embalagem.

   Essa ordem reproduz todos os exemplos da spec. Exemplo: Coca com +30% e 23 unidades → 36.
4. **Giro baixo** (RN-12 e RN-16): "~4 semanas" = 4 × venda semanal (ou a reposição registrada), arredondado ao inteiro mais próximo, no mínimo 1. Depois vêm o teto e a embalagem.
5. **Grupo de mesmo produto** (RN-06): estoque e vendas são somados. Par, preço, categoria, embalagem e registros vêm do código principal, porque somar os pares levaria à "regra cega" do exemplo do KitKat (US3).
6. **Produto sem venda no período**: com estoque, nenhuma regra de compra dispara e não há sugestão. Ele recebe o alerta de estoque alto, porque o atual passa de N × 0 (RC-07 aplicada ao pé da letra). Sem estoque, vai para "Revisar" como código sem venda (RC-05).
7. **Quantidade atual negativa**: não ocorre na planilha atual, mas o sistema de gestão pode exportar. É tratada como 0 e sinalizada em "Revisar".
8. **Valores em reais**: o cálculo não arredonda, e a exibição usa 2 casas (RN-02).
9. **Números escritos como texto** (FR-006):
   - com vírgula e ponto, o ponto é separador de milhar e a vírgula é decimal ("1.234,56");
   - só com vírgula, a vírgula é decimal;
   - só com ponto, o ponto é decimal.
10. **Cobertura acima de N semanas** (SC-009): quando a embalagem mínima ou o mínimo de 1 unidade leva o produto a mais de N semanas de cobertura, a sugestão é mantida e o motivo sinaliza isso.
    - A cobertura é (atual + quantidade) ÷ venda semanal do histórico, sem o ajuste da semana. Passar de N é estritamente maior, com tolerância de 1e-9 contra erro de ponto flutuante.
    - A causa segue a quantidade sugerida: 1 embalagem de mais de 1 unidade → "pela embalagem"; 1 unidade → "pelo mínimo de 1 unidade"; qualquer outra → só "passa de N semanas".
    - **Caso estreito da RN-16**: item barato que vende 0,45 por semana, com atual 2, recebe 2 unidades (4 × 0,45 = 1,8, arredondado para 2). Isso leva o estoque a 4 unidades, ou 8,9 semanas. A SC-009 só previa passar de N quando a menor compra já passa, mas a RN-16 literal passa neste caso. A quantidade da regra é mantida e o item recebe só "passa de 8 semanas", sem causa. Está nos pontos para confirmar de `plan.md`.
11. **Grupos e decisões** (RN-06, RN-19, RC-11 e FR-019 a FR-023): o que a spec deixa em aberto fica assim.
    - Um grupo de mesmo produto só vale quando o principal está no relatório de estoque. Sem ele, os outros membros presentes são avaliados cada um por si, e a decisão continua guardada e volta a valer se o principal voltar.
    - O grupo soma o estoque (cada código com no mínimo 0, só os que estão no relatório) e as vendas de todos os códigos, até os que saíram do relatório. Um código que saiu do relatório e vendeu, mas está num grupo válido, não gera o alerta de "vendido fora do planograma", porque o principal já conta a venda.
    - Produto inativo não recebe sugestão nem alerta nenhum. Membro não principal não recebe sugestão nem os alertas de código morto e de estoque alto, que saem no principal com os números do grupo. Estoque negativo continua sendo avisado nos membros não principais, porque é erro de dado.
    - Num grupo de mesmo produto, o motivo do principal diz "soma de N códigos" ao lado do estoque, para o comprador entender por que o número difere do relatório.
    - RC-11 vale para o grupo: se qualquer membro estava na lista anterior e o estoque somado é 0, a sugestão do principal fica aguardando confirmação. A dúvida só aparece quando há sugestão, e a prioridade da RC-06 só vale depois da confirmação. A confirmação vale só para a lista em revisão.
    - Os similares do item são os outros produtos do grupo que estão no relatório e não são inativos, tenham ou não sugestão. "Vende mais" compara a quantidade vendida no período.
    - Um produto novo de uma família já agrupada entra no grupo existente, do mesmo tipo. Um par com um produto em grupo de similares não vira "mesmo produto" sem desfazer o grupo antes.
    - Não são sugeridos os pares já decididos (inclusive "não relacionado"), os com produto inativo e os formados por dois produtos que já estão em grupos diferentes, porque não há como unir grupos.

## D-09 — Candidatos a grupo (FR-019 e FR-022)

- **Decisão**: comparar pares de produtos da mesma categoria pelas descrições normalizadas. A normalização:
  - expande abreviações ("CHOC." → chocolate, "REFRIG." → refrigerante);
  - separa o tamanho do resto da descrição;
  - deixa de lado palavras de embalagem (lata, garrafa, pote) e palavras neutras (original, tradicional);
  - mantém "com" e "sem" (e "C/" e "S/") ligados à palavra seguinte, porque "com sal" e "sem sal" são produtos diferentes.

  O par vira candidato, sempre com o motivo, quando há:
  - descrição idêntica;
  - código promocional ("GRÁTIS", "LEVE", "%") ao lado do produto normal;
  - variação de gramatura de até 20% ("85G" × "80G");
  - nome contido no outro, típico de código antigo × novo ("KITKAT AO LEITE" × "NESTLE KITKAT AO LEITE");
  - possível marca similar: uma palavra diferente de cada lado, que não seja sabor nem versão (pão de forma Visconti × Bauducco).

  Nunca vira candidato:
  - o par com tamanhos muito diferentes (2 L × lata);
  - o par que difere por sabor ou versão (Fanta Laranja × Uva, Coca × Coca Zero, com sal × sem sal), como pede a US3, cenário 5.

  Os candidatos aparecem em pares, e não em cadeias, com os que têm venda ou estoque nos dois códigos primeiro. Decisões já tomadas não voltam a ser perguntadas, e produtos que surgiram depois da última decisão geram candidatos novos. As listas de palavras (abreviações, sabores, versões e embalagens) ficam no módulo de grupos, com testes para os casos da spec.
- **Motivo**:
  - o critério foi medido localmente no planograma real (364 produtos). A primeira ideia, a semelhança de palavras de pelo menos 0,5, gerava 157 pares e juntava sabores. O critério refinado gera 84, sendo 48 com venda ou estoque nos dois códigos;
  - ele pega todos os casos citados pelo comprador (KitKat, Snickers, Alpino, Galak, Colgate e o doce de leite com dois preços) e encontrou duplicados reais, com estoque nos dois códigos;
  - ainda sobram pares de linhas de sabor com palavras fora da lista. O comprador marca "não são relacionados" uma vez, e a decisão fica salva;
  - os candidatos não bloqueiam a lista: o comprador decide quando puder, sem estourar os 15 minutos da SC-001;
  - o critério só sugere. O agrupamento sempre depende do comprador (FR-019).
- **Alternativas**:
  - só a semelhança de palavras: gera ruído e contraria a US3, cenário 5;
  - código de barras: não ajuda, porque os códigos são diferentes por definição;
  - distância de edição entre textos: sensível à ordem das palavras e a abreviações.

## D-10 — Excel de saída

- **Decisão**: arquivo `lista-compras-AAAA-MM-DD.xlsx` com três abas: "Lista", com 7 colunas (Produto, Par, Qtd, Preço venda, Preço compra, Total e Observações); "Detalhe"; e "Revisar". O nome do produto é a descrição original; os marcadores (ZERADO, similar, passa de N semanas, embalagem) ficam na coluna G, que o comprador pode ocultar. Larguras de coluna pensadas para a tela do celular e negrito nas linhas de categoria e de totais. Na aba "Lista", o preço de compra, o total do item, os subtotais e o TOTAL PREVISTO são fórmulas (2026-12-20, pedido do comprador: a "LISTA FINAL pós compra" dele já é assim). A biblioteca de escrita grava só a fórmula, sem o resultado, e alguns visualizadores de celular e leitores simples não calculam e mostrariam a célula vazia. Por isso um complemento da gravação (`complementoDeResultados`) acrescenta o resultado calculado, em `<v>`, a cada fórmula. O formato está em [contracts/saida-lista-xlsx.md](./contracts/saida-lista-xlsx.md).
- **Motivo**: FR-016, FR-017 e princípio IV.
- **Alternativas**:
  - CSV: sem abas e sem formatação;
  - PDF: o setor de pedidos não consegue remover linhas, e esse é o processo atual.

## D-11 — Dados reais fora do repositório

- **Decisão**:
  - as planilhas de exemplo são fictícias, geradas por um script versionado (`npm run fixtures`) e commitadas em `tests/fixtures/`;
  - elas imitam o formato real: cabeçalhos, nome da aba, espaços sobrando, categorias com maiúsculas diferentes e as grafias de bebidas da D-07;
  - cada regra da spec tem pelo menos um produto fictício que reproduz um exemplo dela, e há pares de produtos para os casos de grupo da US3, inclusive o par de sabores que não pode virar candidato;
  - a lista esperada (`lista-esperada.json`) é escrita à mão a partir dos exemplos da spec, e não gerada pelo app. Assim, o teste ponta a ponta não confirma o próprio resultado;
  - o `.gitignore` bloqueia `*.xlsx` fora de `tests/fixtures/`, como rede de segurança;
  - a validação com dados reais (SC-005) roda localmente, com as planilhas e os resultados em pastas fora do repositório. Um script (`npm run comparar`) compara a lista gerada com a lista manual do comprador e calcula as metas da SC-005.
- **Motivo**: restrição da constituição. Gerar as fixtures por script deixa claro que elas não vêm de dados reais, e os arquivos commitados servem também para testar o app no navegador.
- **Alternativas**: anonimizar a planilha real, com risco de vazar nomes, preços e volumes reais.

## Fontes consultadas

- [README do read-excel-file 9.3.17](https://cdn.jsdelivr.net/npm/read-excel-file@9.3.17/README.md)
- [README do write-excel-file 4.1.1](https://cdn.jsdelivr.net/npm/write-excel-file@4.1.1/README.md)
- [Alertas de segurança do pacote xlsx, incluindo o CVE-2023-30533 (GitLab)](https://advisories.gitlab.com/pkg/npm/xlsx/)
- [CVE-2024-22363 (SheetJS)](https://advisories.gitlab.com/npm/xlsx/CVE-2024-22363/)
- [Pacote xlsx do npm parado na 0.18.5 (issue da SheetJS)](https://git.sheetjs.com/sheetjs/sheetjs/issues/3048)
