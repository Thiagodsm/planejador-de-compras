// Backup das configurações em arquivo (contracts/configuracao.md, "Arquivo de backup" e "Importação").
// Tudo aqui é puro: quem baixa o arquivo, lê o arquivo escolhido e grava no aparelho é a interface.

import type { ConfiguracaoComprador } from '../regras/tipos';
import { ehDataIso, validarConfiguracao } from './validacao';

/** Depois de quantos dias sem backup o app lembra o comprador de exportar (research D-04). */
export const DIAS_PARA_LEMBRAR_BACKUP = 7;

export const MENSAGEM_JSON_INVALIDO = 'O arquivo não é um JSON válido. Escolha um arquivo de backup exportado por este app.';

export interface ArquivoDeBackup {
  /** planejador-compras-config-AAAA-MM-DD.json */
  nomeArquivo: string;
  /** A configuração inteira, em JSON, com a data do backup. */
  conteudo: string;
  /** A configuração com `ultimoBackupEm` atualizado, para o app guardar no aparelho. */
  config: ConfiguracaoComprador;
}

/** Gera o arquivo de backup da configuração inteira e marca `data` como a data do último backup. */
export function exportarConfiguracao(config: ConfiguracaoComprador, data: string): ArquivoDeBackup {
  const comData: ConfiguracaoComprador = { ...config, ultimoBackupEm: data };
  return {
    nomeArquivo: `planejador-compras-config-${data}.json`,
    conteudo: `${JSON.stringify(comData, null, 2)}\n`,
    config: comData,
  };
}

export type ResultadoImportacao = { config: ConfiguracaoComprador } | { erro: string };

/**
 * Lê e confere o texto de um arquivo de backup. Qualquer problema recusa o arquivo inteiro, com a mensagem do que
 * está errado. A configuração devolvida substitui a do aparelho, sem misturar.
 *
 * Quando o formato mudar, os backups antigos entram pelo ponto de conversão de versões, `converterParaVersaoAtual`
 * (validacao.ts), que `validarConfiguracao` chama antes de conferir o resto.
 */
export function importarConfiguracao(texto: string): ResultadoImportacao {
  let dados: unknown;
  try {
    dados = JSON.parse(texto.replace(/^﻿/, ''));
  } catch {
    return { erro: MENSAGEM_JSON_INVALIDO };
  }
  return validarConfiguracao(dados);
}

/** A data que o arquivo importado informa: a do último backup gravada nele ou, sem ela, a do nome do arquivo. */
export function dataDoArquivoDeBackup(config: ConfiguracaoComprador, nomeArquivo: string): string | undefined {
  if (config.ultimoBackupEm) return config.ultimoBackupEm;
  const doNome = /(\d{4}-\d{2}-\d{2})/.exec(nomeArquivo)?.[1];
  return doNome && ehDataIso(doNome) ? doNome : undefined;
}

export type SituacaoDoBackup =
  | { tipo: 'nunca'; precisaDeBackup: true }
  | {
      tipo: 'feito';
      /** Data do último backup, AAAA-MM-DD. */
      data: string;
      /** Dias desde o backup. Nunca negativo, mesmo que o relógio do aparelho tenha sido mudado. */
      dias: number;
      precisaDeBackup: boolean;
    };

function diasEntre(inicio: string, fim: string): number {
  const [anoI, mesI, diaI] = inicio.split('-').map(Number) as [number, number, number];
  const [anoF, mesF, diaF] = fim.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(anoF, mesF - 1, diaF) - Date.UTC(anoI, mesI - 1, diaI)) / 86_400_000);
}

/** Quando foi o último backup e se já está na hora de lembrar o comprador: nunca houve, ou passou de 7 dias. */
export function situacaoDoBackup(config: ConfiguracaoComprador, hoje: string): SituacaoDoBackup {
  if (!config.ultimoBackupEm) return { tipo: 'nunca', precisaDeBackup: true };
  const dias = Math.max(diasEntre(config.ultimoBackupEm, hoje), 0);
  return { tipo: 'feito', data: config.ultimoBackupEm, dias, precisaDeBackup: dias > DIAS_PARA_LEMBRAR_BACKUP };
}
