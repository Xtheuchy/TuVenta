/**
 * Normaliza y formatea fechas para su almacenamiento y consultas en SQLite.
 * SQLite almacena las fechas como texto en formato 'YYYY-MM-DD HH:mm:ss'.
 */

/**
 * Formatea un objeto Date en el formato de cadena requerido por SQLite: 'YYYY-MM-DD HH:mm:ss'
 * @param date Objeto de fecha
 * @param isEnd Si es true, ajusta la hora al final del día (23:59:59), de lo contrario al inicio (00:00:00)
 */
export function formatFechaDB(date: Date, isEnd = false): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const time = isEnd ? '23:59:59' : '00:00:00';
  return `${yyyy}-${mm}-${dd} ${time}`;
}

/**
 * Normaliza una cadena de fecha a formato estándar 'YYYY-MM-DD HH:mm:ss'
 * Soporta cadenas simples de fecha (YYYY-MM-DD), formato con hora, y formato ISO.
 * @param fecha Cadena de entrada
 * @param esFin Si es true, los formatos sin hora se ajustarán a fin de día
 */
export function normalizarFecha(fecha: string, esFin = false): string {
  if (!fecha) return '';
  const trimmed = fecha.trim();
  
  // Formato YYYY-MM-DD HH:mm:ss
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  
  // Formato YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return esFin ? `${trimmed} 23:59:59` : `${trimmed} 00:00:00`;
  }
  
  // Formato ISO (ej: YYYY-MM-DDT...Z)
  if (trimmed.includes('T')) {
    const parts = trimmed.split('T');
    const datePart = parts[0];
    let timePart = parts[1].split('.')[0].split('Z')[0]; // remover milisegundos y Z
    if (timePart.length === 5) {
      timePart += ':00';
    }
    return `${datePart} ${timePart}`;
  }
  return trimmed;
}

// ============================================================
//  CONVERSIÓN BIDIRECCIONAL DE HORA — 24H ↔ 12H (AM/PM)
//  Persistencia interna: siempre "HH:MM" (24h) para SQLite
//  Presentación en UI: siempre "hh:mm AM/PM" (12h)
// ============================================================

/**
 * Convierte una cadena de hora en formato 24h ("HH:MM") a formato 12h con sufijo AM/PM.
 * Ejemplos:
 *   "00:00" → "12:00 AM"
 *   "12:00" → "12:00 PM"
 *   "18:30" → "06:30 PM"
 *   "09:05" → "09:05 AM"
 * @param hora24h Cadena en formato "HH:MM" (ej: "16:45")
 */
export function convertirA12Horas(hora24h: string): string {
  const [horasStr, minutosStr] = hora24h.split(':');
  let horas = parseInt(horasStr, 10);
  const minutos = parseInt(minutosStr, 10);

  if (isNaN(horas) || isNaN(minutos)) {
    return hora24h; // Retornar sin cambios si el formato es inválido
  }

  const sufijo = horas >= 12 ? 'PM' : 'AM';

  // Conversión: 0 → 12, 13-23 → 1-11, 12 → 12
  if (horas === 0) {
    horas = 12;
  } else if (horas > 12) {
    horas -= 12;
  }

  const horasFormateadas = String(horas).padStart(2, '0');
  const minutosFormateados = String(minutos).padStart(2, '0');

  return `${horasFormateadas}:${minutosFormateados} ${sufijo}`;
}

/**
 * Extrae la hora y minutos de un objeto Date nativo (entregado por el DateTimePicker)
 * y devuelve la cadena en formato 24h ("HH:MM") lista para inyectar en el DTO de SQLite.
 * @param date Objeto Date del selector nativo de hora
 */
export function convertirA24Horas(date: Date): string {
  const horas = String(date.getHours()).padStart(2, '0');
  const minutos = String(date.getMinutes()).padStart(2, '0');
  return `${horas}:${minutos}`;
}

/**
 * Obtiene la fecha actual en formato UTC 'YYYY-MM-DD' para comparar con fecha_ultimo_cumplimiento.
 */
export function fechaActualFormatoISO(): string {
  return new Date().toISOString().split('T')[0];
}
