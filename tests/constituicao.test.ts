// T088: a conferência da constituição que dá para fazer por máquina, para valer em todo pull request:
// - princípios I e VI: toda regra da spec que traz exemplo tem um teste com o ID no nome;
// - princípio III: o código do app não abre conexão de rede;
// - princípio IV e research D-11: nenhuma planilha real no repositório, só as fictícias de tests/fixtures/;
// - a interface fala português do Brasil.
// O que depende de gente (a lista bate com a do comprador, por exemplo) está no quickstart, cenário 8.

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAIZ_DO_REPOSITORIO, lerFontes } from './apoio/fontes';

// ---------- princípios I e VI: toda regra com exemplo tem teste ----------

interface Regra {
  ids: string[];
  titulo: string;
  temExemplo: boolean;
}

function regrasDaSpec(): Regra[] {
  const spec = readFileSync(join(RAIZ_DO_REPOSITORIO, 'specs/001-lista-compras-semanal/spec.md'), 'utf8').replace(/\r\n/g, '\n');
  const inicio = spec.indexOf('### Regras de Negócio');
  const fim = spec.indexOf('### Key Entities');
  if (inicio < 0 || fim < inicio) throw new Error('a seção "Regras de Negócio" não foi encontrada na spec');
  // Cada regra começa na margem, com o ID em negrito: "- **RN-01 — Preço de compra estimado** · origem: ...".
  return spec
    .slice(inicio, fim)
    .split(/\n(?=- \*\*R[NC]-\d+)/)
    .slice(1)
    .map((bloco) => {
      const titulo = /^- \*\*(.*?)\*\*/.exec(bloco)?.[1] ?? '';
      return { ids: titulo.match(/R[NC]-\d+/g) ?? [], titulo, temExemplo: /^\s+- Exemplos?\b/m.test(bloco) };
    });
}

/** Os títulos de describe, it e test de todos os arquivos de teste. */
function titulosDeTeste(): string[] {
  const titulos: string[] = [];
  for (const { texto } of lerFontes('tests', ['.test.ts'])) {
    for (const achado of texto.matchAll(/\b(?:it|test|describe)(?:\.\w+)?\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g)) titulos.push(achado[2] as string);
  }
  return titulos;
}

describe('princípios I e VI: as regras da spec têm teste com o ID no nome', () => {
  const regras = regrasDaSpec();

  it('a leitura da spec achou as regras RN-01 a RN-19 e RC-01 a RC-11', () => {
    const ids = new Set(regras.flatMap((regra) => regra.ids));
    for (let n = 1; n <= 19; n++) expect(ids.has(`RN-${String(n).padStart(2, '0')}`), `RN-${n}`).toBe(true);
    for (let n = 1; n <= 11; n++) expect(ids.has(`RC-${String(n).padStart(2, '0')}`), `RC-${n}`).toBe(true);
    expect(regras.filter((regra) => regra.temExemplo).length).toBeGreaterThanOrEqual(20);
  });

  it('toda regra que traz exemplo na spec aparece no nome de pelo menos um teste', () => {
    const citados = new Set(titulosDeTeste().flatMap((titulo) => titulo.match(/R[NC]-\d+/g) ?? []));
    const semTeste = regras.filter((regra) => regra.temExemplo && regra.ids.some((id) => !citados.has(id))).map((regra) => regra.titulo);
    expect(semTeste, `regras com exemplo e sem teste com o ID no nome:\n${semTeste.join('\n')}`).toEqual([]);
  });

  it('nenhum teste cita uma regra que não existe na spec', () => {
    const existentes = new Set(regras.flatMap((regra) => regra.ids));
    const citados = new Set(titulosDeTeste().flatMap((titulo) => titulo.match(/R[NC]-\d+/g) ?? []));
    expect([...citados].filter((id) => !existentes.has(id))).toEqual([]);
  });
});

// ---------- princípio III: nada de rede no código do app ----------

/** Tira os comentários, para as palavras que só aparecem em explicações não contarem. O "//" de um endereço dentro de texto fica. */
function semComentarios(texto: string): string {
  return texto.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

describe('princípio III: o app não transmite os arquivos', () => {
  const fontes = lerFontes('src');

  it('src/ não usa fetch, XMLHttpRequest, WebSocket, EventSource nem sendBeacon', () => {
    const proibidos = /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|\bsendBeacon\b/;
    const achados = fontes.filter(({ texto }) => proibidos.test(semComentarios(texto))).map(({ caminho }) => caminho);
    expect(achados).toEqual([]);
  });

  it('src/ não tem endereço de internet no código', () => {
    const achados = fontes.filter(({ texto }) => /https?:\/\//.test(semComentarios(texto))).map(({ caminho }) => caminho);
    expect(achados).toEqual([]);
  });

  it('o build publicado traz a política de segurança que fecha as conexões (connect-src none)', () => {
    const config = readFileSync(join(RAIZ_DO_REPOSITORIO, 'vite.config.ts'), 'utf8');
    expect(config).toContain(`"connect-src 'none'"`);
    expect(config).toContain(`"default-src 'self'"`);
  });
});

// ---------- princípio IV e D-11: nenhuma planilha real no repositório ----------

/** Planilhas e CSVs versionados ou prestes a ser (não ignorados). Nulo quando não há git ou isto não é um repositório. */
function planilhasNoGit(): string[] | null {
  try {
    const saida = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.xlsx', '*.xls', '*.csv'], {
      cwd: RAIZ_DO_REPOSITORIO,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return saida.split('\0').filter((caminho) => caminho !== '');
  } catch {
    return null;
  }
}

const noGit = planilhasNoGit();

describe('princípio IV e D-11: dados reais do comprador ficam fora do repositório', () => {
  it.skipIf(noGit === null)('as únicas planilhas e CSVs versionados (ou não ignorados) estão em tests/fixtures/', () => {
    const fora = (noGit ?? []).filter((caminho) => !caminho.startsWith('tests/fixtures/'));
    expect(fora, `arquivos de dados fora de tests/fixtures/: ${fora.join(', ')}`).toEqual([]);
    expect(noGit?.length ?? 0).toBeGreaterThan(0); // as planilhas fictícias existem
  });

  it('o .gitignore barra planilhas, CSVs e os arquivos de trava do Excel, menos os de tests/fixtures/', () => {
    const linhas = readFileSync(join(RAIZ_DO_REPOSITORIO, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((linha) => linha.trim());
    for (const padrao of ['*.xlsx', '*.xls', '*.csv', '~$*', '!tests/fixtures/**/*.xlsx', '!tests/fixtures/**/*.csv']) {
      expect(linhas, padrao).toContain(padrao);
    }
  });
});

// ---------- a interface fala português do Brasil ----------

describe('a interface está em português do Brasil', () => {
  it('index.html declara lang="pt-BR" e o título em português', () => {
    const html = readFileSync(join(RAIZ_DO_REPOSITORIO, 'index.html'), 'utf8');
    expect(html).toMatch(/<html[^>]*\blang="pt-BR"/);
    expect(html).toMatch(/<title>Planejador de compras<\/title>/);
  });

  it('nenhum texto do app tem palavras de interface em inglês (conferência por lista de palavras)', () => {
    // Heurística: textos com 2 palavras ou mais que contenham alguma destas. Nenhuma existe em português.
    const inglesas = /\b(the|and|with|your|you|please|click|this|that|are|was|were|failed|loading|invalid|error|errors|warning|success|cancel|save|delete|remove|upload|download|search|submit|select|choose|close|next|back|file|files|not found|try again)\b/i;
    const textos = /'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g;
    const achados: string[] = [];
    for (const { caminho, texto } of lerFontes('src')) {
      for (const achado of semComentarios(texto).matchAll(textos)) {
        const literal = achado[1] ?? achado[2] ?? achado[3] ?? '';
        if (literal.trim().split(/\s+/).length < 2) continue;
        if (inglesas.test(literal)) achados.push(`${caminho}: ${literal.slice(0, 90)}`);
      }
    }
    expect(achados).toEqual([]);
  });
});
