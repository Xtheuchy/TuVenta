/**
 * Formatea un número como moneda local (Soles peruanos - S/)
 * @param amount Cantidad a formatear
 * @returns Cadena de texto formateada
 */
export function formatCurrency(amount: number): string {
  return `S/ ${amount.toFixed(2)}`;
}
