# Contrato: interface do usuário

**Requisitos**: FR-001, FR-004, FR-015, FR-020 a FR-030, SC-001, SC-011 · constituição, princípios IV e V.

## Estrutura

- Página única, em pt-BR, com três abas fixas no topo: **Gerar**, **Revisar** e **Configurações**.
- Layout de uma coluna, pensado para o celular.
- Botões e campos com área de toque de pelo menos 44 px.

## Gerar

1. **Arquivos**: aceita os dois relatórios juntos ou um de cada vez, em qualquer ordem. Mostra o que foi reconhecido, por exemplo "Estoque: Relatório_estoque.xlsx · 364 produtos".
2. **Período das vendas**: data de início e data de fim.
   - **Lista da semana anterior** (opcional): aceita um `lista-compras-*.xlsx` gerado por este app. Ela substitui a lista que o sistema lembra e serve para avisar de itens que continuam zerados (RC-11). Depois de lida, mostra "Lista anterior: 13/12/2026 · 12 itens". Sem esse arquivo, vale a lista lembrada no aparelho, se houver.
3. **Ajuste da semana**: opcional e fechado por padrão. O comprador escolhe uma categoria, entre as do relatório de estoque, e um percentual, e pode acrescentar outras categorias.
4. **Botão "Gerar lista"**: os erros aparecem acima do botão, em português, um por linha ([entrada-planilhas.md](./entrada-planilhas.md)). Os avisos aparecem, mas não bloqueiam.

## Revisar

1. **Decisões pendentes**, no topo, quando houver. Elas não bloqueiam a lista: o comprador pode revisar e baixar sem decidir. Um candidato sem decisão volta na semana seguinte, e um possível item não lançado sem confirmação fica fora da lista.
   - **candidatos a grupo**, em pares, primeiro os que têm venda ou estoque nos dois códigos, com os novos destacados. Cada par mostra os dois produtos, a venda e o estoque de cada um e o motivo, com as opções:
     - "Mesmo produto", com a escolha do principal;
     - "Similares";
     - "Não são relacionados", em um toque;
     - "Marcar como inativo", por produto;
   - **possível item não lançado** (RC-11): "Estava na lista de 13/12 e continua zerado. Confira se a compra foi lançada no sistema.", com as opções "Incluir mesmo assim" e "Não incluir".

   As decisões são salvas na hora, e a lista é recalculada.
2. **Lista**, por categoria, ou por canal e categoria quando há canais (US6). Cada item mostra:
   - a descrição e os marcadores ("zerado", "similar");
   - o motivo, numa linha curta abaixo da descrição, sempre visível (SC-011);
   - a quantidade editável, num campo numérico com botões − e + que andam de uma embalagem;
   - o preço de compra e o total.

   Remover um item é zerar a quantidade.

   Com canais registrados (US6, FR-029), a lista sai por canal, nesta ordem: "Pedido a fornecedores", "Distribuidor de bebidas", "Atacadista" e "Canal a definir" (os produtos sem canal).
   - Cada canal é uma barra com o nome, as categorias dentro dele em ordem alfabética, o subtotal de cada categoria e, no fim, o "Subtotal <canal>" em destaque. Um canal sem item não aparece.
   - O item que o comprador zerou continua no canal e na categoria dele, para poder voltar. Um canal que só tem itens zerados continua na tela, com o subtotal R$ 0,00, mas não vai para o arquivo.
   - O TOTAL PREVISTO do rodapé é sempre o da semana inteira.
   - Se nenhum item da lista tiver canal, a lista é única, por categoria, como antes (FR-018).
3. **Incluir produto**: busca no planograma pela descrição ou pelo ID, sem diferença de acentos e maiúsculas, e inclui o produto com uma quantidade (por padrão, uma embalagem).
   - O item incluído mostra o motivo "incluído pelo comprador · vende ~X/sem · tem N", tem a regra "incluído" no arquivo e sugestão 0 na aba Detalhe.
   - Um produto que já está na lista só tem a quantidade ajustada, sem duplicar.
   - Produto sem preço no relatório de estoque é recusado: "Este produto está sem preço no relatório de estoque. Corrija o preço antes de incluir." (FR-014).
   - Quantidade zero ou inválida é recusada: "Informe uma quantidade maior que zero."
   - Um item que o comprador zerou continua na lista, esmaecido e com "fora da compra", para poder voltar. Só o produto incluído e depois zerado some.
4. **Para revisar**: os itens que ficaram fora da compra, com o alerta e o motivo, e um atalho para marcar código morto como inativo.
5. **Rodapé fixo**: o TOTAL PREVISTO, atualizado a cada mudança, e o botão **Baixar Excel**.

## Configurações

- **Parâmetros**: os sete valores, cada um com o padrão ao lado e uma explicação curta, e o botão "Restaurar padrões".
  - O percentual de compra é digitado em % ("33" ou "33%") e guardado como fração (0,33). Todos os campos aceitam vírgula.
  - Cada valor é salvo ao sair do campo, ou com Enter, se for válido, e a lista aberta é refeita na hora. A tela não é redesenhada nessa hora, para o toque seguinte (por exemplo, em "Restaurar padrões") não se perder.
  - Um valor inválido não é salvo: o texto digitado fica no campo, com a borda de erro e a mensagem junto dele, por exemplo "O parâmetro "Cobertura alvo (semanas)" precisa ser maior que zero.". Todos precisam ser maiores que 0, e o percentual de compra precisa ficar abaixo de 100%.
  - "Restaurar padrões" volta os 7 valores aos da FR-025 e não mexe nos registros, nas decisões nem na última lista.
- **Registros por produto**: buscar o produto e definir a embalagem, a reposição em semanas e o canal.
  - A busca é pelo nome ou pelo ID e usa o relatório de estoque enviado na aba Gerar, mesmo antes de gerar a lista. Sem relatório, a tela diz como buscar, e os registros já feitos continuam aparecendo.
  - Escolher o produto abre o formulário, com o nome, a categoria e a embalagem padrão dele. Os campos são "Embalagem de compra" (número inteiro, de 1 em diante), "Reposição (semanas de venda)" (maior que 0, aceita vírgula) e "Canal de compra" (Sem canal, Pedido a fornecedor, Distribuidor de bebidas ou Atacadista; US6). Campo vazio usa o padrão, "Sem canal" deixa o produto em "Canal a definir", e salvar com tudo vazio é recusado: "Preencha a embalagem, a reposição ou o canal."
  - Salvar ou remover refaz a lista aberta na hora. Enter nos campos salva.
  - A lista "Registros salvos" mostra a embalagem, a reposição e o canal de cada produto, com "Editar" e "Remover". O registro de um produto que não está no planograma atual continua guardado e leva a marca "fora do planograma atual".
- **Grupos**: a lista de grupos e de produtos inativos, com a opção de desfazer.
- **Backup**: "Exportar configurações", "Importar configurações" e a data do último backup, com aviso quando passar de 7 dias.
  - Quando nunca houve backup ou o último passou de 7 dias, um aviso no alto da tela lembra de exportar, com o atalho "Ir para o backup". O cartão mostra "Último backup: 20/12/2026 (hoje)" e a dica de adicionar o site à tela inicial do iPhone (research D-04).
  - Exportar baixa `planejador-compras-config-AAAA-MM-DD.json` e grava a data do backup no aparelho e no arquivo.
  - Importar aceita só arquivos `.json`, de até 5 MB. O arquivo é conferido inteiro: qualquer problema o recusa, com a mensagem do problema e "Nada foi alterado neste aparelho.".
  - Um arquivo válido pede confirmação antes de qualquer mudança: "Isso vai substituir as configurações deste aparelho pelas do arquivo de 20/12/2026. Continuar?", com "Continuar", "Cancelar" e um resumo do que o arquivo tem. A data é a do backup gravada no arquivo ou, sem ela, a do nome do arquivo. Sem nenhuma das duas, a frase não cita data.
  - Importar substitui tudo, sem misturar, e refaz a lista aberta com os parâmetros, os registros e as decisões do arquivo.

A ordem dos cartões é: Parâmetros, Registros por produto, Grupos, Produtos inativos e Backup.

## Textos

- Linguagem simples, sem jargão técnico.
- O motivo segue o formato "vende ~17,5/sem · tem 15 · sugerido 36 (3 × 12)". Quando se aplicam, entram trechos como:
  - "+30% da semana";
  - "giro baixo: pede com 2 ou menos";
  - "item caro: pede com 1";
  - "limitado pelo par";
  - "passa de 8 semanas pela embalagem";
  - "passa de 8 semanas pelo mínimo de 1 unidade", quando a compra é de 1 unidade;
  - "passa de 8 semanas", sem causa, quando a quantidade da própria regra passa de N (D-08, item 10).
- O número de semanas segue o parâmetro N, e a causa segue a quantidade sugerida.

## Acessibilidade

- Todo campo tem rótulo.
- O contraste é adequado.
- Dá para navegar pelo teclado, com o foco visível.
