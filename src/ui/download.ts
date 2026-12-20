// Download do arquivo da lista. A gravação e o download acontecem no próprio navegador: nada vai para a rede.

import { gerarBlobXlsx, montarArquivoLista } from '../planilhas/escrever';
import type { ListaCompras } from '../regras/tipos';
import { baixarBlob } from './dom';

/** Monta o arquivo da lista, grava e baixa. Devolve o nome do arquivo baixado. */
export async function baixarLista(lista: ListaCompras): Promise<string> {
  const arquivo = montarArquivoLista(lista);
  const blob = await gerarBlobXlsx(arquivo);
  baixarBlob(blob, arquivo.nomeArquivo);
  return arquivo.nomeArquivo;
}
