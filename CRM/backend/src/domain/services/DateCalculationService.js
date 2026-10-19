/**
 * Convierte string "DD/MM/YYYY" a objeto Date en medianoche local (UTC-agnóstico)
 * @param {string} dateStr 
 * @returns {Date}
 */
export function parseDDMMYYYY(dateStr) {
  const [day, month, year] = dateStr.split('/').map(Number);
  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

/**
 * Convierte un Date a string "DD/MM/YYYY"
 * @param {Date} date 
 * @returns {string}
 */
export function formatDDMMYYYY(date) {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Calcula la siguiente fecha de envío basada en startDate e intervalDays
 * @param {string} startDateStr 
 * @param {number} intervalDays 
 * @param {Date} [mockNow] - Optional parameter for dependency injection during testing
 * @returns {string}
 */
export function computeNextSendDate(startDateStr, intervalDays, mockNow = null) {
  if (intervalDays < 1) intervalDays = 1;
  const startDate = parseDDMMYYYY(startDateStr);
  
  // Obtener fecha y hora actual
  const now = mockNow || new Date();
  
  // Convertir a hora de Buenos Aires (GMT-3)
  const formatter = new Intl.DateTimeFormat('en-US', { 
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
    hour12: false
  });
  
  // Parse the formatted string to get a Date object representing the local time in GMT-3
  // en-US with hour12: false produces: "8/24/2026, 13:26:53"
  const nowGMT3Str = formatter.format(now);
  const nowGMT3 = new Date(nowGMT3Str);
  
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
 * @param {string} currentNextSendDateStr 
 * @param {number} intervalDays 
 * @returns {string}
 */
export function advanceNextSendDate(currentNextSendDateStr, intervalDays) {
  const date = parseDDMMYYYY(currentNextSendDateStr);
  date.setDate(date.getDate() + intervalDays);
  return formatDDMMYYYY(date);
}
