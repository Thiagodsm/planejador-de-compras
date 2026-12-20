// T086: guardas sobre o código da interface. O painel é refeito inteiro a cada mudança, então uma região "viva" dentro
// dele nasce de novo e o leitor de tela leria de novo o que já leu (um erro que continua na tela seria repetido a cada
// clique). Quem fala é o anunciador (src/ui/anuncios.ts); os painéis só marcam o que deve ser lido com `data-anuncio`.
// O comportamento no navegador (o que o leitor de tela ouve, foco, contraste, teclado) é conferido no quickstart.

import { describe, expect, it } from 'vitest';
import { lerFontes } from '../apoio/fontes';

const fontes = lerFontes('src');

function linhasQue(regex: RegExp): { caminho: string; numero: number; linha: string }[] {
  const achadas: { caminho: string; numero: number; linha: string }[] = [];
  for (const { caminho, texto } of fontes) {
    texto.split('\n').forEach((linha, indice) => {
      if (regex.test(linha)) achadas.push({ caminho, numero: indice + 1, linha: linha.trim() });
    });
  }
  return achadas;
}

describe('T086: regiões vivas e mensagens para o leitor de tela', () => {
  it('as fontes foram encontradas (a varredura não passa por estar vazia)', () => {
    expect(fontes.length).toBeGreaterThan(20);
    expect(fontes.map((fonte) => fonte.caminho)).toContain('src/ui/anuncios.ts');
  });

  it('role="alert", role="status" e aria-live só existem no anunciador e na caixa de erro do backup, que recebe o foco', () => {
    const usos = linhasQue(/role:\s*'(alert|status)'|'aria-live'|aria-live=|role="(alert|status)"/);
    const fora = usos.filter((uso) => uso.caminho !== 'src/ui/anuncios.ts' && !uso.linha.includes("id: 'erro-backup'"));
    expect(fora, fora.map((uso) => `${uso.caminho}:${uso.numero} ${uso.linha}`).join('\n')).toEqual([]);
    // As duas regiões fixas existem: educada e urgente.
    const doAnunciador = usos.filter((uso) => uso.caminho === 'src/ui/anuncios.ts' && uso.linha.includes('aria-live'));
    expect(doAnunciador.map((uso) => uso.linha.match(/'aria-live': '(\w+)'/)?.[1]).sort()).toEqual(['assertive', 'polite']);
  });

  it('data-anuncio usa só os tipos conhecidos: erro (urgente), aviso, mensagem e total (educados)', () => {
    const permitidos = new Set(['erro', 'aviso', 'mensagem', 'total']);
    const usados = new Set<string>();
    for (const { caminho, texto } of fontes) {
      if (caminho === 'src/ui/anuncios.ts') continue;
      for (const achado of texto.matchAll(/'data-anuncio':\s*([^,}\n]+)/g)) {
        for (const valor of (achado[1] ?? '').matchAll(/'(\w+)'/g)) usados.add(valor[1] as string);
      }
    }
    expect([...usados].filter((valor) => !permitidos.has(valor))).toEqual([]);
    expect([...usados].sort()).toEqual(['aviso', 'erro', 'mensagem', 'total']);
  });

  it('o nome acessível dos botões começa pelo texto que aparece neles (WCAG 2.5.3): "Marcar como inativo: <produto>"', () => {
    const rotulos = linhasQue(/'aria-label':\s*`Marcar /);
    expect(rotulos.length).toBeGreaterThan(0);
    for (const rotulo of rotulos) expect(rotulo.linha, `${rotulo.caminho}:${rotulo.numero}`).toContain('`Marcar como inativo: ');
  });

  it('o aviso de um campo recusado fica ligado ao campo (aria-describedby e aria-invalid), já que ele não é uma região viva', () => {
    const configuracoes = fontes.find((fonte) => fonte.caminho === 'src/ui/configuracoes.ts')?.texto ?? '';
    expect(configuracoes).toContain("'aria-describedby': `erro-${id} ajuda-${id}`");
    expect(configuracoes).toContain("'aria-invalid': recusado ? 'true' : null");
  });
});
