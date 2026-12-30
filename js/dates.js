// Fechas como claves de día (YYYY-MM-DD) con aritmética UTC: no les afectan los cambios de horario.
// Semana = lunes a domingo.

const pad = (n) => String(n).padStart(2, '0');

const toUtc = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const fromUtc = (t) => `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;

export const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function isValidKey(key) {
  return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && fromUtc(toUtc(key)) === key;
}

export function addDays(key, n) {
  const t = toUtc(key);
  t.setUTCDate(t.getUTCDate() + n);
  return fromUtc(t);
}

export const diffDays = (later, earlier) => Math.round((toUtc(later) - toUtc(earlier)) / 86400000);
export const isoDow = (key) => toUtc(key).getUTCDay() || 7;
export const weekStart = (key) => addDays(key, 1 - isoDow(key));
export const monthKey = (key) => key.slice(0, 7);

/** Último día del mes `YYYY-MM`. */
export function monthEnd(month) {
  const [y, m] = month.split('-').map(Number);
  return fromUtc(new Date(Date.UTC(y, m, 0)));
}

export const prevMonth = (month) => addDays(`${month}-01`, -1).slice(0, 7);

/** Número de semana ISO. */
export function isoWeek(key) {
  const thursday = addDays(weekStart(key), 3);
  return Math.floor(diffDays(thursday, `${thursday.slice(0, 4)}-01-01`) / 7) + 1;
}
