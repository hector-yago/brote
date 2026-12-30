// Versionado del esquema de datos (docs/datos-y-migraciones.md). Un paso publicado nunca se edita: se añade otro.
import { normalizeGoal } from './goals.js';

export const CURRENT_SCHEMA = 1;
export const APP_ID = 'brote';

export const DEFAULT_SETTINGS = Object.freeze({ theme: 'system', backupReminderDays: 14 });

export function emptyDoc() {
  return { schemaVersion: CURRENT_SCHEMA, goals: [], reviews: {}, unlocked: [], settings: { ...DEFAULT_SETTINGS }, meta: {} };
}

// Cada clave N convierte un documento de versión N en versión N+1.
const steps = {
  // 0 → 1: documento sin versión (p. ej. editado a mano); el saneado final hace el trabajo.
  0: (doc) => ({ ...doc, schemaVersion: 1 }),
};

export function migrate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('El documento de datos no es válido.');
  let doc = { ...input };
  const from = Number.isInteger(doc.schemaVersion) ? doc.schemaVersion : 0;
  if (from > CURRENT_SCHEMA) throw new Error('Los datos son de una versión más nueva de Brote. Actualiza la app antes de abrirlos.');
  doc.schemaVersion = from;
  for (let v = from; v < CURRENT_SCHEMA; v++) doc = steps[v](doc);
  return { doc: sanitize(doc), from, to: CURRENT_SCHEMA };
}

/** Descarta solo lo irrecuperable. Se aplica también a las importaciones. */
export function sanitize(doc) {
  const seen = new Set();
  const goals = [];
  for (const raw of Array.isArray(doc.goals) ? doc.goals : []) {
    const goal = normalizeGoal(raw);
    if (!goal || seen.has(goal.id)) continue;
    seen.add(goal.id);
    goals.push(goal);
  }
  const reviews = {};
  for (const [month, r] of Object.entries(doc.reviews ?? {})) {
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    reviews[month] = { good: String(r?.good ?? '').slice(0, 1000), bad: String(r?.bad ?? '').slice(0, 1000) };
  }
  const unlocked = [...new Set((Array.isArray(doc.unlocked) ? doc.unlocked : []).filter((id) => typeof id === 'string'))];
  const settings = { ...DEFAULT_SETTINGS, ...(doc.settings ?? {}) };
  if (!['system', 'light', 'dark'].includes(settings.theme)) settings.theme = 'system';
  if (!(Number.isInteger(settings.backupReminderDays) && settings.backupReminderDays > 0)) settings.backupReminderDays = 14;
  const meta = {};
  for (const k of ['lastExport', 'lastAutoBackup']) if (Number.isFinite(doc.meta?.[k])) meta[k] = doc.meta[k];
  return { schemaVersion: CURRENT_SCHEMA, goals, reviews, unlocked, settings, meta };
}
