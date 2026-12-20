// A data de hoje, no fuso do aparelho. Só a interface lê o relógio: o motor de regras recebe a data como parâmetro.

/** "2026-12-20" */
export function dataDeHoje(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}
