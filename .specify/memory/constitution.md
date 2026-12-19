# Planejador de Compras Constitution

## Core Principles

### I. Regras de Negócio Explícitas e Rastreáveis (NON-NEGOTIABLE)
Toda regra que transforma os arquivos Excel de entrada em lista de compras MUST estar
documentada em linguagem clara (em `docs/regras-de-negocio.md` ou na spec da feature) e
implementada em um módulo isolado de lógica pura, sem dependência de interface. Cada regra
MUST ter identificador, descrição, entrada, saída e ao menos um exemplo. Nenhuma regra pode
existir apenas no código.
Rationale: as regras foram validadas empiricamente por um comprador durante meses; elas são o
ativo central do projeto e precisam ser auditáveis e revisáveis por quem não programa.

### II. Fidelidade ao Comprador (Regras Validadas)
Uma regra MUST NOT ser inventada, "melhorada" ou alterada sem confirmação do comprador que a
validou. Dúvidas sobre comportamento MUST ser registradas como pendência na spec, nunca
resolvidas por suposição. Mudanças de regra MUST ser registradas com data e motivo.
Rationale: o valor do sistema vem de reproduzir fielmente um processo comprovado.

### III. Processamento 100% no Navegador (Privacidade e Hospedagem Estática)
O app MUST ser um site estático, sem backend. Os arquivos Excel enviados MUST ser lidos e
processados localmente no navegador e MUST NOT ser transmitidos a nenhum servidor ou serviço
externo. O build MUST ser publicável no GitHub Pages; Netlify ou Vercel são alternativas
aceitas apenas se o GitHub Pages se mostrar inviável, e isso MUST ser justificado.
Rationale: simplicidade, custo zero de hospedagem e privacidade dos dados de compra.

### IV. Entrada e Saída em Excel, Saída Pensada para o Celular
A entrada MUST ser arquivos Excel (`.xlsx`) e a saída MUST ser uma lista de compras em Excel.
A saída MUST ser legível em tela de celular: poucas colunas, texto curto, itens agrupados de
forma útil para a compra e sem dependência de fórmulas, macros ou recursos que não abram em
apps móveis. A estrutura esperada dos arquivos de entrada MUST ser validada, e erros MUST
apontar claramente o problema (arquivo, aba, coluna ou linha) em português.
Rationale: o consumidor final abre o arquivo no celular, no mercado.

### V. Simplicidade (YAGNI)
A interface MUST ser uma página web responsiva e simples: enviar arquivos, processar, baixar a
lista. Dependências MUST ser mínimas e justificadas; frameworks e recursos além do fluxo
principal MUST NOT ser adicionados sem necessidade comprovada. Todo texto voltado ao usuário
MUST estar em português do Brasil.
Rationale: o público é leigo e o escopo é pequeno; complexidade só gera risco.

### VI. Testes das Regras Primeiro
Toda regra de negócio MUST ter testes automatizados escritos a partir dos exemplos da
documentação, antes ou junto da implementação. Deve haver pelo menos um teste ponta a ponta com
arquivos Excel de exemplo que gere uma lista de saída esperada. Uma regra sem teste MUST NOT ser
considerada concluída.
Rationale: erros em uma lista de compras têm custo real; regressões precisam ser detectadas
antes de chegar ao comprador.

## Restrições Técnicas e de Entrega

- Aplicação estática (HTML/CSS/JavaScript ou TypeScript), com leitura e escrita de `.xlsx` feita
  por biblioteca client-side.
- Layout responsivo, com prioridade para uso em celular; acessibilidade básica (contraste,
  rótulos, navegação por teclado).
- Deploy automatizado e reprodutível (por exemplo, GitHub Actions para GitHub Pages) a partir da
  branch `main`.
- Dados reais do comprador (planilhas) MUST NOT ser commitados no repositório; apenas arquivos de
  exemplo fictícios ou anonimizados.

## Fluxo de Desenvolvimento

- O trabalho segue o fluxo do Spec Kit: constitution, specify, clarify, plan, tasks, implement.
- Mudanças em regras de negócio MUST atualizar a documentação das regras e os testes no mesmo
  commit ou PR.
- Todo PR MUST verificar conformidade com esta constituição; desvios MUST ser justificados no PR.
- Commits seguem mensagens descritivas; a branch principal é `main`.

## Governance

Esta constituição prevalece sobre outras práticas do projeto. Emendas MUST ser feitas por
alteração deste arquivo, com justificativa e atualização da versão. Versionamento semântico:
MAJOR para remoção ou redefinição incompatível de princípios; MINOR para novo princípio ou seção
ou expansão relevante; PATCH para esclarecimentos e correções de redação. A conformidade MUST
ser verificada na revisão de cada spec, plano e PR.

**Version**: 1.0.0 | **Ratified**: 2026-12-19 | **Last Amended**: 2026-12-19
