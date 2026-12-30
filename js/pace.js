// Ritmo previsto y crecimiento de cada planta. Puro: recibe «hoy» como clave YYYY-MM-DD.
//  - growth (0..1): cuánto del propósito del año está hecho → tamaño de la planta.
//  - health: cómo va respecto al plan → 'ok' (lozana), 'thirsty' (con sed), 'wilted' (mustia).
import { addDays, diffDays, monthEnd, monthKey, weekStart } from './dates.js';
import { currentValue } from './goals.js';

const clamp = (v) => Math.min(1, Math.max(0, v));
const nf = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
export const fmtNumber = (n) => nf.format(n);
export const fmtShortDay = (key) => `${Number(key.slice(8))}/${Number(key.slice(5, 7))}`;

/** «1 libro», «2 libros»: singulariza lo habitual en castellano. */
export function withUnit(n, unit) {
  if (!unit) return fmtNumber(n);
  let u = unit;
  if (Math.abs(n) === 1) u = u.replace(/(i)ones$/i, '$1ón').replace(/ídas$/i, 'ída').replace(/([aeiouáéó])s$/i, '$1');
  return `${fmtNumber(n)} ${u}`;
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const totalDays = (g) => diffDays(g.end, g.start) + 1;
/** Fracción del periodo transcurrida al terminar `day`. */
const fraction = (g, day) => clamp((diffDays(day, g.start) + 1) / totalDays(g));
const healthByLag = (lagDays, thirstyAfter, wiltedAfter) =>
  lagDays <= thirstyAfter ? 'ok' : lagDays <= wiltedAfter ? 'thirsty' : 'wilted';

// ---------- Hábito ----------

function weekNeed(g, monday) {
  const from = monday < g.start ? g.start : monday;
  const sunday = addDays(monday, 6);
  const to = sunday > g.end ? g.end : sunday;
  const days = diffDays(to, from) + 1;
  return days <= 0 ? 0 : Math.round((g.perWeek * days) / 7);
}

/** Días registrados por semana (clave = lunes). */
function doneByWeek(g) {
  const weeks = new Map();
  for (const e of g.log) weeks.set(weekStart(e.day), (weeks.get(weekStart(e.day)) ?? 0) + 1);
  return weeks;
}

/** Racha actual y mejor racha de semanas cumplidas. La semana en curso solo suma si ya está cumplida. */
export function weekStreaks(g, today) {
  const done = doneByWeek(g);
  const thisWeek = weekStart(today > g.end ? g.end : today);
  let run = 0;
  let best = 0;
  for (let w = weekStart(g.start); w <= thisWeek; w = addDays(w, 7)) {
    const need = weekNeed(g, w);
    if (!need) continue;
    if ((done.get(w) ?? 0) >= need) best = Math.max(best, ++run);
    else if (w !== thisWeek) run = 0;
  }
  return { current: run, best };
}

function habit(g, today) {
  const done = doneByWeek(g);
  let total = 0;
  let credited = 0;
  for (let w = weekStart(g.start); w <= g.end; w = addDays(w, 7)) {
    const need = weekNeed(g, w);
    total += need;
    credited += Math.min(done.get(w) ?? 0, need);
  }

  const monday = weekStart(today);
  const need = weekNeed(g, monday);
  const count = done.get(monday) ?? 0;
  const from = monday < g.start ? g.start : monday;
  const elapsed = Math.max(0, diffDays(today, from)); // días ya cerrados de esta semana
  const expected = Math.min(need, Math.floor((g.perWeek * elapsed) / 7));
  const deficit = expected - count;
  const doneToday = g.log.some((e) => e.day === today);
  let health = deficit <= 0 ? 'ok' : deficit === 1 ? 'thirsty' : 'wilted';

  // Arrastre: una o dos semanas anteriores flojas pesan hasta que se vuelve a regar.
  if (count === 0) {
    const poor = (w) => {
      const n = weekNeed(g, w);
      return n > 0 && (done.get(w) ?? 0) < Math.ceil(n / 2);
    };
    const empty = (w) => weekNeed(g, w) > 0 && !done.get(w);
    const w1 = addDays(monday, -7);
    const w2 = addDays(monday, -14);
    if (empty(w1) && empty(w2)) health = 'wilted';
    else if (poor(w1) && health === 'ok') health = 'thirsty';
  }

  const missing = Math.max(0, need - count);
  const sunday = addDays(monday, 6);
  const last = sunday > g.end ? g.end : sunday;
  const daysLeft = Math.max(0, diffDays(last, today) + 1 - (doneToday ? 1 : 0));
  let tip = '';
  if (!missing) tip = 'Semana cumplida.';
  else if (missing > daysLeft) tip = 'Esta semana ya no llegas al plan, pero cada riego cuenta.';
  else tip = `${missing === 1 ? 'Falta 1' : `Faltan ${missing}`} esta semana y ${daysLeft === 1 ? 'queda 1 día' : `quedan ${daysLeft} días`}.`;

  const streaks = weekStreaks(g, today);
  return {
    growth: total ? clamp(credited / total) : 0,
    health,
    summary: `${count} de ${need} esta semana`,
    tip,
    streak: streaks.current,
    streakText: plural(streaks.current, 'semana seguida', 'semanas seguidas'),
  };
}

// ---------- Meta con cifra ----------

function number(g, today) {
  const span = g.target - g.from;
  const value = currentValue(g, today);
  const progress = (value - g.from) / span;
  const yesterday = addDays(today, -1);
  const planned = yesterday < g.start ? 0 : fraction(g, yesterday);
  const integer = g.mode === 'sum' && Number.isInteger(g.target);
  let plannedValue = g.from + span * planned;
  if (integer) plannedValue = Math.floor(plannedValue + 1e-9);
  const behind = Math.max(0, (plannedValue - value) * Math.sign(span));
  const lagDays = (behind / Math.abs(span)) * totalDays(g);
  const health = healthByLag(lagDays, 7, 45);

  let tip = 'Vas al ritmo previsto.';
  if (health !== 'ok') {
    let deadline = monthEnd(monthKey(today));
    if (diffDays(deadline, today) < 7) deadline = monthEnd(monthKey(addDays(deadline, 1)));
    if (deadline > g.end) deadline = g.end;
    const goalThen = g.from + span * fraction(g, deadline);
    const factor = integer ? 1 : 10;
    const needed = Math.ceil((goalThen - value) * Math.sign(span) * factor - 1e-9) / factor;
    const verb = g.mode === 'sum' ? 'Con' : span < 0 ? 'Bajando' : 'Subiendo';
    tip = `Vas ${withUnit(Math.round(behind * 10) / 10, g.unit)} por detrás. ${verb} ${withUnit(needed, g.unit)} antes del ${fmtShortDay(deadline)} vuelves al plan.`;
  }
  return {
    growth: clamp(progress),
    health,
    summary: g.mode === 'sum' ? `${fmtNumber(value)} de ${withUnit(g.target, g.unit)}` : `${withUnit(value, g.unit)} → ${fmtNumber(g.target)}`,
    tip,
  };
}

// ---------- Hitos ----------

/** Fecha prevista de cada paso: la escrita o, si no la tiene, repartida por igual en el periodo. */
export function stepDue(g, index) {
  return g.steps[index].due ?? addDays(g.start, Math.round(((index + 1) * totalDays(g)) / g.steps.length) - 1);
}

function steps(g, today) {
  const done = g.steps.filter((s) => s.done).length;
  const overdue = g.steps.map((s, i) => ({ ...s, due: stepDue(g, i) })).filter((s) => !s.done && s.due < today);
  overdue.sort((a, b) => (a.due < b.due ? -1 : 1));
  const health = overdue.length ? healthByLag(diffDays(today, overdue[0].due), 0, 30) : 'ok';
  const next = g.steps.find((s) => !s.done);
  let tip = next ? `Siguiente paso: ${next.title}.` : 'Todos los pasos hechos.';
  if (overdue.length) tip = `${plural(overdue.length, 'paso pendiente', 'pasos pendientes')} de fecha. Empieza por: ${overdue[0].title}.`;
  return { growth: done / g.steps.length, health, summary: `${done} de ${g.steps.length} pasos`, tip };
}

// ---------- Dejar de hacer ----------

export function cleanStats(g, today) {
  const last = today > g.end ? g.end : today;
  if (last < g.start) return { current: 0, best: 0, clean: 0 };
  const relapses = g.log.filter((e) => e.day >= g.start && e.day <= last).map((e) => e.day);
  let best = 0;
  let previous = addDays(g.start, -1);
  for (const day of relapses) {
    best = Math.max(best, diffDays(day, previous) - 1);
    previous = day;
  }
  const current = diffDays(last, previous);
  return { current, best: Math.max(best, current), clean: diffDays(last, g.start) + 1 - relapses.length };
}

function quit(g, today) {
  const stats = cleanStats(g, today);
  const recent = (days) => g.log.filter((e) => e.day <= today && diffDays(today, e.day) < days).length;
  const health = recent(14) >= 3 ? 'wilted' : recent(7) >= 1 ? 'thirsty' : 'ok';
  return {
    growth: clamp(stats.clean / totalDays(g)),
    health,
    summary: plural(stats.current, 'día limpio seguido', 'días limpios seguidos'),
    tip: health === 'ok' ? `Llevas ${plural(stats.clean, 'día limpio', 'días limpios')} en total.` : `Una recaída no borra lo andado: ${plural(stats.clean, 'día limpio', 'días limpios')} en total.`,
    streak: stats.current,
    streakText: plural(stats.current, 'día seguido', 'días seguidos'),
  };
}

// ---------- Común ----------

const BY_TYPE = { habit, number, steps, quit };
const LABELS = { ok: 'Al día', thirsty: 'Con sed', wilted: 'Mustia', waiting: 'Semilla en espera', paused: 'En pausa', done: 'Florecida', ended: 'Año cerrado' };

/** Tamaño: 0 semilla, 1 brote, 2 hojas, 3 capullo, 4 flor. */
export function stageOf(growth, type) {
  const bloom = type === 'habit' || type === 'quit' ? 0.9 : 1;
  if (growth >= bloom) return 4;
  if (growth >= 0.6) return 3;
  if (growth >= 0.25) return 2;
  return growth > 0 ? 1 : 0;
}

export function evaluate(g, today) {
  const at = today > g.end ? g.end : today;
  if (today < g.start) {
    const days = diffDays(g.start, today);
    return { state: 'waiting', label: LABELS.waiting, health: 'ok', growth: 0, stage: 0, summary: `Empieza ${days === 1 ? 'mañana' : `en ${days} días`}`, tip: '' };
  }
  const r = BY_TYPE[g.type](g, at);
  const stage = stageOf(r.growth, g.type);
  let state = r.health;
  if ((g.type === 'number' || g.type === 'steps') && r.growth >= 1) state = 'done';
  else if (today > g.end) state = stage === 4 ? 'done' : 'ended';
  if (g.status !== 'active') state = 'paused';
  const calm = state === 'done' || state === 'ended' || state === 'paused';
  return {
    ...r,
    state,
    label: LABELS[state],
    health: calm ? 'ok' : r.health,
    stage,
    tip: state === 'done' ? 'Propósito florecido.' : state === 'paused' ? 'En pausa: no cuenta el ritmo.' : state === 'ended' ? 'El plazo ha terminado.' : r.tip,
  };
}
