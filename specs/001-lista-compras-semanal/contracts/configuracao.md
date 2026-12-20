# Contrato: configuração do comprador

**Requisitos**: FR-020, FR-024, FR-025, FR-026, FR-029, US5 · decisão em [research.md](../research.md), D-04 · modelo em [data-model.md](../data-model.md), seção 2.

## No aparelho

- Fica em `localStorage`, na chave `planejador-compras:v1`, como a ConfiguracaoComprador em JSON.
- É gravada a cada mudança: decisão de grupo, registro de produto, parâmetro ou lista baixada.
- Sem a chave, o app usa a configuração padrão: parâmetros padrão e listas vazias.
- Se o conteúdo salvo não puder ser lido, o app não grava nada por cima e mostra: "Não consegui ler as configurações salvas neste aparelho. Importe um backup ou continue com as configurações padrão."

## Arquivo de backup

- Nome: `planejador-compras-config-AAAA-MM-DD.json`.
- Conteúdo: a ConfiguracaoComprador inteira.

Exemplo com dados fictícios:

```json
{
  "versao": 1,
  "parametros": {
    "percentualCompra": 0.33,
    "gatilhoSemanas": 1.5,
    "coberturaSemanas": 3,
    "estoqueAltoSemanas": 8,
    "limiteGiroBaixo": 1,
    "limiteCaro": 20,
    "semanasGiroBaixo": 4
  },
  "registros": [
    { "produtoId": "1001", "embalagem": 6 },
    { "produtoId": "2002", "reposicaoSemanas": 1.5, "canal": "fornecedor" }
  ],
  "grupos": [
    { "id": "g1", "tipo": "mesmo_produto", "membros": ["3001", "3002"], "principal": "3002", "decididoEm": "2026-12-20" },
    { "id": "g2", "tipo": "similar", "membros": ["2002", "2003"], "decididoEm": "2026-12-20" }
  ],
  "inativos": [{ "produtoId": "3001", "decididoEm": "2026-12-20" }],
  "candidatosVistos": ["2002|2003", "3001|3002"],
  "ultimaLista": {
    "geradaEm": "2026-12-20",
    "itens": [{ "produtoId": "1001", "descricao": "Refrigerante cola lata 350 ml", "quantidade": 36 }]
  },
  "ultimoBackupEm": "2026-12-20"
}
```

## Candidatos já vistos

- `candidatosVistos` é uma lista de chaves "idA|idB", com o menor ID primeiro. Não é obrigatória: sem ela, vale a lista vazia.
- A cada geração, o app acrescenta as chaves dos candidatos que mostrou, para destacar só os novos na semana seguinte (FR-022).
- Desfazer uma decisão não apaga a chave: o par volta como candidato, mas sem o destaque de novo.

## Importação

- Aceita só arquivo `.json` (de até 5 MB, um tamanho muito acima do de um backup) com uma `versao` conhecida (hoje, 1). Um BOM no começo do arquivo, como alguns editores do Windows gravam, é ignorado.
- Valida o arquivo inteiro pelas regras do modelo de dados: tipos, valores maiores que 0, principal que é membro do grupo e não está inativo. Qualquer problema recusa o arquivo todo, com uma mensagem que diz o que está errado, e nada muda. A tela mostra: `Não importei o arquivo "x.json". <problema> Nada foi alterado neste aparelho.`
- Antes de substituir, pede confirmação: "Isso vai substituir as configurações deste aparelho pelas do arquivo de 20/12/2026. Continuar?" A data é a de `ultimoBackupEm` dentro do arquivo ou, sem ela, a do nome do arquivo. Sem nenhuma das duas, a frase fica sem data.
- Substitui a configuração inteira, sem misturar com a atual.
- A mesma configuração com os mesmos relatórios gera a mesma lista (US5, cenário 3).

## Evolução do formato

Uma mudança incompatível cria uma nova versão (2). O app converte a versão 1 automaticamente ao abrir e ao importar.
