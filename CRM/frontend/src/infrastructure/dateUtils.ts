/**
 * Convierte string "DD/MM/YYYY" a objeto Date en medianoche local (GMT-3)
 */
export function parseDDMMYYYY(dateStr: string): Date {
  const [day, month, year] = dateStr.split('/').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

/**
 * Convierte un Date a string "DD/MM/YYYY"
 */
export function formatDDMMYYYY(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Calcula la siguiente fecha de envío basada en startDate e intervalDays
 */
export function computeNextSendDate(startDateStr: string, intervalDays: number): string {
  if (intervalDays < 1) intervalDays = 1;
  const startDate = parseDDMMYYYY(startDateStr);
  
  // Obtener fecha y hora actual en GMT-3
  const now = new Date();
  const nowGMT3 = new Date(now.toLocaleString('en-US', { timeZone: 'America/Argentina/Buenos_Aires' }));
  
  const todayMidnight = new Date(nowGMT3.getFullYear(), nowGMT3.getMonth(), nowGMT3.getDate(), 0, 0, 0, 0);
  const isPast6AM = nowGMT3.getHours() >= 6;

  let candidate = new Date(startDate.getTime());

  if (candidate > todayMidnight) {
    return formatDDMMYYYY(candidate);
  }

  if (candidate.getTime() === todayMidnight.getTime()) {
    if (!isPast6AM) {
      return formatDDMMYYYY(candidate);
    } else {
      candidate.setDate(candidate.getDate() + intervalDays);
      return formatDDMMYYYY(candidate);
    }
  }

  // Si la fecha inicial es anterior a hoy, iterar hasta la próxima fecha válida
  while (candidate < todayMidnight || (candidate.getTime() === todayMidnight.getTime() && isPast6AM)) {
    candidate.setDate(candidate.getDate() + intervalDays);
  }

  return formatDDMMYYYY(candidate);
}

/**
 * Avanza la fecha exactamente intervalDays tras un envío exitoso
 */
export function advanceNextSendDate(currentNextSendDateStr: string, intervalDays: number): string {
  const date = parseDDMMYYYY(currentNextSendDateStr);
  date.setDate(date.getDate() + intervalDays);
  return formatDDMMYYYY(date);
}
