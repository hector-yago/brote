// Propósitos: creación, saneado y registro. Puro: sin DOM ni reloj («hoy» llega como clave YYYY-MM-DD).
import { isValidKey } from './dates.js';

export const TYPES = ['habit', 'number', 'steps', 'quit'];
export const STATUSES = ['active', 'paused', 'archived'];
const LOG_LIMIT = 3000;

const text = (v, max) => String(v ?? '').trim().slice(0, max);
const num = (v, fallback = 0) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return Number.isFinite(n) ? n : fallback;
};
const round = (v) => Math.round(v * 100) / 100;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** En diciembre se planta para el año siguiente; el resto del año, desde hoy. */
export function defaultPeriod(today) {
  const [y, m] = today.split('-').map(Number);
  const start = m === 12 ? `${y + 1}-01-01` : today;
  return { start, end: `${start.slice(0, 4)}-12-31` };
}

/** Devuelve un propósito limpio, o null si no se puede recuperar. */
export function normalizeGoal(g) {
  const title = text(g?.title, 60);
  if (!g?.id || !title || !TYPES.includes(g.type) || !isValidKey(g.start) || !isValidKey(g.end) || g.end < g.start) return null;
  const goal = {
    id: String(g.id),
    type: g.type,
    title,
    why: text(g.why, 300),
    minimum: text(g.minimum, 140),
    start: g.start,
    end: g.end,
    status: STATUSES.includes(g.status) ? g.status : 'active',
    createdAt: Number.isFinite(g.createdAt) ? g.createdAt : 0,
    log: (Array.isArray(g.log) ? g.log : [])
      .filter((e) => e?.id && isValidKey(e.day))
      .map((e) => ({
        id: String(e.id),
        day: e.day,
        ...(Number.isFinite(e.value) ? { value: e.value } : {}),
        ...(e.min ? { min: true } : {}),
      }))
      .slice(-LOG_LIMIT),
  };
  if (goal.type === 'habit') goal.perWeek = Math.min(7, Math.max(1, Math.round(num(g.perWeek, 3))));
  if (goal.type === 'number') {
    goal.mode = g.mode === 'measure' ? 'measure' : 'sum';
    goal.unit = text(g.unit, 20);
    goal.from = goal.mode === 'measure' ? round(num(g.from)) : 0;
    goal.target = round(num(g.target));
    if (goal.target === goal.from || (goal.mode === 'sum' && goal.target <= 0)) return null;
  }
  if (goal.type === 'steps') {
    goal.steps = (Array.isArray(g.steps) ? g.steps : [])
      .map((s) => ({
        id: String(s?.id || ''),
        title: text(s?.title, 100),
        ...(isValidKey(s?.due) ? { due: s.due } : {}),
        ...(isValidKey(s?.done) ? { done: s.done } : {}),
      }))
      .filter((s) => s.id && s.title)
      .slice(0, 50);
    if (!goal.steps.length) return null;
  }
  return goal;
}

export function createGoal(fields, { id = newId(), now = 0 } = {}) {
  const steps = fields.steps?.map((s) => ({ ...s, id: s.id || newId() }));
  const goal = normalizeGoal({ ...fields, steps, id, createdAt: now, log: fields.log ?? [] });
  if (!goal) throw new Error('Revisa el nombre, las fechas y la cifra del propósito.');
  return goal;
}

/** ¿Se puede registrar ese día? Ni antes del inicio, ni después del fin, ni en el futuro. */
export const canLog = (goal, day, today) => day >= goal.start && day <= goal.end && day <= today;

export const entriesOn = (goal, day) => goal.log.filter((e) => e.day === day);

/**
 * Añade un registro. Hábito y «dejar de hacer» admiten uno por día.
 * En metas con cifra, `value` es lo que se suma (modo sum) o la medida (modo measure);
 * la versión mínima cuenta como riego pero no mueve la cifra.
 */
export function addEntry(goal, { day, value, min = false }, id = newId()) {
  if (goal.type === 'steps') return false;
  if (goal.type !== 'number' && entriesOn(goal, day).length) return false;
  const entry = { id, day };
  if (min) entry.min = true;
  else if (goal.type === 'number') {
    const v = num(value, NaN);
    if (!Number.isFinite(v)) return false;
    entry.value = round(v);
  }
  goal.log.push(entry);
  goal.log.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  return true;
}

export function removeEntry(goal, entryId) {
  goal.log = goal.log.filter((e) => e.id !== entryId);
}

export function toggleStep(goal, stepId, today) {
  const step = goal.steps?.find((s) => s.id === stepId);
  if (!step) return false;
  if (step.done) delete step.done;
  else step.done = today;
  return true;
}

/** Valor actual de una meta con cifra, hasta el día indicado. */
export function currentValue(goal, upTo = goal.end) {
  const values = goal.log.filter((e) => e.day <= upTo && Number.isFinite(e.value));
  if (goal.mode === 'measure') return values.length ? values[values.length - 1].value : goal.from;
  return round(values.reduce((a, e) => a + e.value, 0));
}
