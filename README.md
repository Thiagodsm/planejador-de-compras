# Planejador de compras

Gera a lista de compras da semana de um mini mercado autônomo a partir de duas planilhas do Excel: o relatório de estoque (com o nível de par de cada produto) e o relatório de vendas por produto. O app mostra a lista para revisar, deixa o comprador ajustar as quantidades e entrega um arquivo `.xlsx` pensado para abrir no celular, no mercado.

É um site estático, sem servidor. Tudo roda no navegador.

## Seus arquivos não saem do aparelho

- As planilhas são lidas e processadas no próprio navegador. Nada é enviado a nenhum servidor ou serviço externo.
- O site publicado leva uma política de segurança (`connect-src 'none'`) que impede o código de abrir qualquer conexão. Para conferir, abra a aba Rede das ferramentas do navegador: depois do carregamento da página, ela não mostra nenhuma requisição, nem ao gerar a lista.
- Os parâmetros, os registros por produto e as decisões ficam guardados só neste aparelho, no armazenamento do navegador. A aba Configurações exporta e importa uma cópia de segurança (`.json`).
- Dados reais do comprador nunca entram neste repositório: `.gitignore` bloqueia `*.xlsx`, `*.xls` e `*.csv`, exceto as planilhas fictícias de `tests/fixtures/`.

## Como usar na semana

1. No dia da lista, exporte do sistema de gestão o relatório de estoque e o relatório de vendas por produto, os dois em `.xlsx`.
2. Aba **Gerar**: envie os dois arquivos (juntos ou um de cada vez, em qualquer ordem) e informe a data de início e a de fim das vendas. As duas datas contam. Se quiser, preencha o ajuste da semana (percentual por categoria) e envie a lista da semana anterior.
3. Toque em **Gerar lista**. A aba **Revisar** mostra primeiro as decisões pendentes (produtos que parecem o mesmo, itens que merecem atenção) e depois a lista por categoria, com o **TOTAL PREVISTO** sempre à vista.
4. Confira o estoque na prateleira e ajuste as quantidades, inclua produtos ou zere itens. O total acompanha cada mudança.
5. Toque em **Baixar Excel**. O arquivo `lista-compras-AAAA-MM-DD.xlsx` tem as abas "Lista" (a que se usa no celular), "Detalhe" e "Revisar". Na "Lista", o nome do produto é o do planograma e os avisos do app ficam na última coluna, "Observações", que você pode ocultar. O preço de compra, o total de cada item, os subtotais e o TOTAL PREVISTO são fórmulas: se você corrigir uma quantidade no Excel depois da compra, os totais acompanham.

Os cenários completos, com os arquivos de exemplo e o resultado esperado de cada passo, estão em [`specs/001-lista-compras-semanal/quickstart.md`](specs/001-lista-compras-semanal/quickstart.md).

A aba **Configurações** guarda o que vale para todas as listas: os parâmetros (cobertura alvo, gatilho de compra, percentual de compra e outros), a embalagem de compra, a reposição e o canal de cada produto, os grupos de produtos decididos e a cópia de segurança.

## Comandos

Precisa de Node.js 22 ou mais novo.

| Comando | O que faz |
|---------|-----------|
| `npm install` | instala as dependências |
| `npm run dev` | abre o app em modo de desenvolvimento |
| `npm run dev -- --host` | o mesmo, acessível pelo celular na rede local |
| `npm run build` | confere os tipos e gera o site em `dist/`, com a política de segurança |
| `npm run preview` | serve o `dist/` localmente, como será publicado |
| `npm test` | roda todos os testes automatizados |
| `npm run typecheck` | confere os tipos do app, dos scripts e dos testes |
| `npm run fixtures` | recria as planilhas fictícias de `tests/fixtures/` |
| `npm run comparar -- <lista do app> <lista manual>` | compara a lista do app com a lista que o comprador fez à mão (veja abaixo) |

`npm run comparar` só lê os dois arquivos e escreve o resultado no terminal. Nada sai do computador. Use arquivos guardados **fora** do repositório: o script avisa se algum estiver dentro dele. A ajuda completa sai com `npm run comparar -- --ajuda`.

## Publicação

O site é publicado no GitHub Pages pelo workflow [`.github/workflows/publicar.yml`](.github/workflows/publicar.yml):

- em todo pull request e em todo push na `main`, o job **Testes** confere os tipos e roda os testes;
- só num push na `main`, e só se os testes passaram, o job **Publicar** gera o site e o publica;
- com algum teste falhando, nada é publicado.

Para ativar uma vez: no repositório, em **Settings → Pages**, escolha a origem **GitHub Actions**. O site fica em `https://<usuário>.github.io/planejador-de-compras/`.

## Onde ficam as regras e como mudá-las

- As regras de negócio estão em [`specs/001-lista-compras-semanal/spec.md`](specs/001-lista-compras-semanal/spec.md), cada uma com um ID (RN-01, RC-07 e assim por diante) e exemplos com números.
- O código das regras fica em `src/regras/`, sem nada de interface. Cada exemplo da spec tem um teste em `tests/regras/` com o ID da regra no nome.
- Os formatos dos arquivos de entrada e de saída, da configuração e da interface estão em [`specs/001-lista-compras-semanal/contracts/`](specs/001-lista-compras-semanal/contracts/).
- O plano, as decisões técnicas e o modelo de dados estão em [`plan.md`](specs/001-lista-compras-semanal/plan.md), [`research.md`](specs/001-lista-compras-semanal/research.md) e [`data-model.md`](specs/001-lista-compras-semanal/data-model.md).

Para mudar uma regra, altere **a spec e o teste no mesmo commit**: a constituição do projeto ([`.specify/memory/constitution.md`](.specify/memory/constitution.md)) exige a documentação e os testes juntos. Nenhuma regra muda sem a confirmação do comprador, porque elas vêm do processo que ele já validou.
