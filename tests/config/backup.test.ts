import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { configuracaoPadrao } from '../../src/config/armazenamento';
import {
  dataDoArquivoDeBackup,
  exportarConfiguracao,
  importarConfiguracao,
  situacaoDoBackup,
} from '../../src/config/backup';
import { validarConfiguracao } from '../../src/config/validacao';
import { gerarLista } from '../../src/regras/lista';
import type { ConfiguracaoComprador } from '../../src/regras/tipos';
import { PARAMETROS_PADRAO } from '../../src/regras/tipos';
import { lerEntradaDeExemplo } from '../apoio/fixture';
import { caminhoFixture } from '../apoio/xlsx-node';

function configuracaoDeExemplo(): ConfiguracaoComprador {
  const resultado = validarConfiguracao(JSON.parse(readFileSync(caminhoFixture('configuracao-exemplo.json'), 'utf8')));
  if ('erro' in resultado) throw new Error(resultado.erro);
  return resultado.config;
}

/** Uma configuração válida, como objeto JSON, para estragar um campo de cada vez. */
function dadosValidos(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(configuracaoDeExemplo())) as Record<string, unknown>;
}

describe('exportarConfiguracao', () => {
  it('o nome do arquivo leva a data: planejador-compras-config-AAAA-MM-DD.json', () => {
    expect(exportarConfiguracao(configuracaoPadrao(), '2026-12-20').nomeArquivo).toBe('planejador-compras-config-2026-12-20.json');
  });

  it('o conteúdo é a configuração inteira em JSON, com versao 1 e a data do backup', () => {
    const config = configuracaoDeExemplo();
    const arquivo = exportarConfiguracao(config, '2026-12-20');
    const lido = JSON.parse(arquivo.conteudo) as ConfiguracaoComprador;
    expect(lido.versao).toBe(1);
    expect(lido).toEqual({ ...config, ultimoBackupEm: '2026-12-20' });
    expect(lido.registros).toHaveLength(12); // 3 de embalagem ou reposição e 10 de canal (o 1018 tem os dois)
    expect(lido.grupos).toHaveLength(5);
    expect(lido.ultimaLista?.itens).toHaveLength(2);
  });

  it('o JSON sai indentado, para o comprador poder abrir e conferir, e termina com uma quebra de linha', () => {
    const { conteudo } = exportarConfiguracao(configuracaoPadrao(), '2026-12-20');
    expect(conteudo).toContain('\n  "versao": 1,');
    expect(conteudo.endsWith('}\n')).toBe(true);
  });

  it('devolve a configuração com a data do backup, sem alterar a que recebeu', () => {
    const antes = configuracaoDeExemplo();
    const arquivo = exportarConfiguracao(antes, '2026-12-20');
    expect(arquivo.config.ultimoBackupEm).toBe('2026-12-20');
    expect(antes.ultimoBackupEm).toBeUndefined();
  });

  it('exportar de novo troca a data do último backup', () => {
    const primeira = exportarConfiguracao(configuracaoDeExemplo(), '2026-12-13');
    const segunda = exportarConfiguracao(primeira.config, '2026-12-20');
    expect(segunda.config.ultimoBackupEm).toBe('2026-12-20');
    expect(JSON.parse(segunda.conteudo).ultimoBackupEm).toBe('2026-12-20');
  });
});

describe('importarConfiguracao', () => {
  it('uma importação válida devolve exatamente a configuração exportada', () => {
    const arquivo = exportarConfiguracao(configuracaoDeExemplo(), '2026-12-20');
    const resultado = importarConfiguracao(arquivo.conteudo);
    expect('config' in resultado && resultado.config).toEqual(arquivo.config);
  });

  it('substitui tudo, sem misturar: o resultado só tem o que o arquivo tem', () => {
    const arquivo = exportarConfiguracao(configuracaoPadrao(), '2026-12-20');
    const resultado = importarConfiguracao(arquivo.conteudo);
    if ('erro' in resultado) throw new Error(resultado.erro);
    // Mesmo que o aparelho tenha registros, grupos e parâmetros próprios, o importado não herda nada deles.
    expect(resultado.config.registros).toEqual([]);
    expect(resultado.config.grupos).toEqual([]);
    expect(resultado.config.inativos).toEqual([]);
    expect(resultado.config.ultimaLista).toBeUndefined();
    expect(resultado.config.parametros).toEqual(PARAMETROS_PADRAO);
  });

  it('aceita um arquivo salvo com BOM, como alguns editores do Windows fazem', () => {
    const arquivo = exportarConfiguracao(configuracaoDeExemplo(), '2026-12-20');
    const resultado = importarConfiguracao(`﻿${arquivo.conteudo}`);
    expect('config' in resultado).toBe(true);
  });

  it('um arquivo sem os campos opcionais (candidatosVistos, ultimaLista, ultimoBackupEm) também vale', () => {
    const dados = dadosValidos();
    delete dados['candidatosVistos'];
    delete dados['ultimaLista'];
    delete dados['ultimoBackupEm'];
    const resultado = importarConfiguracao(JSON.stringify(dados));
    if ('erro' in resultado) throw new Error(resultado.erro);
    expect(resultado.config.candidatosVistos).toEqual([]);
    expect(resultado.config.ultimaLista).toBeUndefined();
  });

  const e = (alterar: (dados: Record<string, unknown>) => void): string => {
    const dados = dadosValidos();
    alterar(dados);
    return JSON.stringify(dados);
  };
  const parametrosDe = (dados: Record<string, unknown>): Record<string, unknown> => dados['parametros'] as Record<string, unknown>;
  const gruposDe = (dados: Record<string, unknown>): Record<string, unknown>[] => dados['grupos'] as Record<string, unknown>[];

  it.each([
    ['texto que não é JSON', 'isto não é um backup', 'O arquivo não é um JSON válido. Escolha um arquivo de backup exportado por este app.'],
    ['arquivo vazio', '', 'O arquivo não é um JSON válido. Escolha um arquivo de backup exportado por este app.'],
    ['uma lista no lugar do objeto', '[]', 'O arquivo não tem o formato das configurações deste app.'],
    ['sem versão', e((d) => delete d['versao']), 'O arquivo não informa a versão ("versao") das configurações.'],
    ['versão desconhecida', e((d) => (d['versao'] = 2)), 'A versão 2 das configurações não é conhecida por este app.'],
    ['versão em texto', e((d) => (d['versao'] = '1')), 'O arquivo não informa a versão ("versao") das configurações.'],
    ['sem os parâmetros', e((d) => delete d['parametros']), 'Faltam os parâmetros ("parametros") nas configurações.'],
    [
      'parâmetro com texto no lugar do número',
      e((d) => (parametrosDe(d)['coberturaSemanas'] = 'quatro')),
      'O parâmetro "Cobertura alvo (semanas)" precisa ser um número.',
    ],
    [
      'parâmetro igual a 0',
      e((d) => (parametrosDe(d)['gatilhoSemanas'] = 0)),
      'O parâmetro "Gatilho de compra (semanas)" precisa ser maior que zero.',
    ],
    [
      'parâmetro negativo',
      e((d) => (parametrosDe(d)['limiteCaro'] = -5)),
      'O parâmetro "Preço a partir do qual o item é caro (R$)" precisa ser maior que zero.',
    ],
    [
      'percentualCompra fora de 0 a 1',
      e((d) => (parametrosDe(d)['percentualCompra'] = 33)),
      'O parâmetro "Percentual de compra" precisa ficar entre 0 e 1 (por exemplo, 0,33 para 33%).',
    ],
    [
      'registro com embalagem 0',
      e((d) => (d['registros'] = [{ produtoId: '1001', embalagem: 0 }])),
      'Registro do produto 1001: a embalagem precisa ser um número inteiro, de 1 em diante.',
    ],
    [
      'registro com reposição negativa',
      e((d) => (d['registros'] = [{ produtoId: '1001', reposicaoSemanas: -1 }])),
      'Registro do produto 1001: a reposição precisa ser um número maior que zero.',
    ],
    [
      'registros em texto',
      e((d) => (d['registros'] = 'nenhum')),
      'Os registros por produto ("registros") precisam ser uma lista.',
    ],
    [
      'principal que não é membro do grupo',
      e((d) => (gruposDe(d)[0]!['principal'] = '1099')),
      'Grupo "g1": o principal "1099" não é membro do grupo.',
    ],
    [
      'principal marcado como inativo',
      e((d) => (d['inativos'] = [{ produtoId: '1021', decididoEm: '2026-12-13' }])),
      'Grupo "g1": o principal "1021" está marcado como inativo.',
    ],
    [
      'grupo de mesmo produto sem principal',
      e((d) => delete gruposDe(d)[0]!['principal']),
      'Grupo "g1": falta o produto principal.',
    ],
    [
      'data do último backup fora do formato',
      e((d) => (d['ultimoBackupEm'] = '20/12/2026')),
      'A data do último backup ("ultimoBackupEm") precisa estar no formato AAAA-MM-DD.',
    ],
  ])('recusa o arquivo inteiro, dizendo o problema: %s', (_nome, texto, mensagem) => {
    expect(importarConfiguracao(texto)).toEqual({ erro: mensagem });
  });
});

describe('dataDoArquivoDeBackup', () => {
  it('usa a data do último backup gravada no arquivo', () => {
    const config = { ...configuracaoPadrao(), ultimoBackupEm: '2026-12-20' };
    expect(dataDoArquivoDeBackup(config, 'qualquer-nome.json')).toBe('2026-12-20');
  });

  it('sem ela, usa a data do nome do arquivo', () => {
    expect(dataDoArquivoDeBackup(configuracaoPadrao(), 'planejador-compras-config-2026-12-13.json')).toBe('2026-12-13');
  });

  it('sem nenhuma das duas, ou com uma data que não existe, não há data', () => {
    expect(dataDoArquivoDeBackup(configuracaoPadrao(), 'minha-copia.json')).toBeUndefined();
    expect(dataDoArquivoDeBackup(configuracaoPadrao(), 'planejador-compras-config-2026-13-45.json')).toBeUndefined();
  });
});

describe('situacaoDoBackup: o lembrete de 7 dias (research D-04)', () => {
  const comBackupEm = (data: string): ConfiguracaoComprador => ({ ...configuracaoPadrao(), ultimoBackupEm: data });

  it('sem nenhum backup, o app lembra', () => {
    expect(situacaoDoBackup(configuracaoPadrao(), '2026-12-20')).toEqual({ tipo: 'nunca', precisaDeBackup: true });
  });

  it('backup de hoje, de ontem e de 7 dias atrás não precisam de aviso', () => {
    expect(situacaoDoBackup(comBackupEm('2026-12-20'), '2026-12-20')).toEqual({ tipo: 'feito', data: '2026-12-20', dias: 0, precisaDeBackup: false });
    expect(situacaoDoBackup(comBackupEm('2026-12-19'), '2026-12-20')).toMatchObject({ dias: 1, precisaDeBackup: false });
    expect(situacaoDoBackup(comBackupEm('2026-12-13'), '2026-12-20')).toMatchObject({ dias: 7, precisaDeBackup: false });
  });

  it('passou de 7 dias: lembra', () => {
    expect(situacaoDoBackup(comBackupEm('2026-12-12'), '2026-12-20')).toEqual({ tipo: 'feito', data: '2026-12-12', dias: 8, precisaDeBackup: true });
  });

  it('conta os dias certo na virada de mês e de ano', () => {
    expect(situacaoDoBackup(comBackupEm('2026-12-28'), '2027-01-04')).toMatchObject({ dias: 7, precisaDeBackup: false });
    expect(situacaoDoBackup(comBackupEm('2026-12-27'), '2027-01-04')).toMatchObject({ dias: 8, precisaDeBackup: true });
  });

  it('uma data de backup no futuro (relógio mudado) não dá número negativo nem aviso', () => {
    expect(situacaoDoBackup(comBackupEm('2026-12-25'), '2026-12-20')).toMatchObject({ dias: 0, precisaDeBackup: false });
  });
});

describe('US5 cenário 3: exportar, importar e gerar a mesma lista', () => {
  it('com os relatórios de exemplo e configuracao-exemplo.json, a lista importada é igual à original', async () => {
    const original = configuracaoDeExemplo();
    const arquivo = exportarConfiguracao(original, '2026-12-20');
    const importado = importarConfiguracao(arquivo.conteudo);
    if ('erro' in importado) throw new Error(importado.erro);

    const gerar = async (config: ConfiguracaoComprador) =>
      gerarLista(
        await lerEntradaDeExemplo(undefined, {
          parametros: config.parametros,
          registros: config.registros,
          grupos: config.grupos,
          inativos: config.inativos,
          candidatosVistos: config.candidatosVistos,
          ...(config.ultimaLista ? { ultimaLista: config.ultimaLista } : {}),
        }),
      );
    const daOriginal = await gerar(original);
    const daImportada = await gerar(importado.config);
    expect(daImportada).toEqual(daOriginal);
    expect(daImportada.totalPrevisto).toBeCloseTo(1034.3125, 6);
  });

  it('com parâmetros mudados, o backup leva os parâmetros e a lista continua igual', async () => {
    const config: ConfiguracaoComprador = {
      ...configuracaoDeExemplo(),
      parametros: { ...PARAMETROS_PADRAO, coberturaSemanas: 4, percentualCompra: 0.3 },
    };
    const importado = importarConfiguracao(exportarConfiguracao(config, '2026-12-20').conteudo);
    if ('erro' in importado) throw new Error(importado.erro);
    expect(importado.config.parametros).toEqual({ ...PARAMETROS_PADRAO, coberturaSemanas: 4, percentualCompra: 0.3 });
    const lista = (c: ConfiguracaoComprador) => lerEntradaDeExemplo(undefined, { parametros: c.parametros, registros: c.registros });
    expect(gerarLista(await lista(importado.config))).toEqual(gerarLista(await lista(config)));
  });
});
