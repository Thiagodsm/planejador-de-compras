// Armazenamento falso em memória, para testar a configuração no Node (sem localStorage).

export class StorageFalso implements Storage {
  private dados = new Map<string, string>();
  gravacoes = 0;

  get length(): number {
    return this.dados.size;
  }

  clear(): void {
    this.dados.clear();
  }

  getItem(chave: string): string | null {
    return this.dados.get(chave) ?? null;
  }

  key(indice: number): string | null {
    return [...this.dados.keys()][indice] ?? null;
  }

  removeItem(chave: string): void {
    this.dados.delete(chave);
  }

  setItem(chave: string, valor: string): void {
    this.gravacoes += 1;
    this.dados.set(chave, valor);
  }
}
