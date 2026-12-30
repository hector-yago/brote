// Logros: evalúa el catálogo y concede los nuevos. Lo concedido se guarda (solo ids) y no se retira.
import { ACHIEVEMENTS } from './catalog.js';
import { diffDays } from './dates.js';
import { cleanStats, evaluate, weekStreaks } from './pace.js';

export function statsOf(doc, today) {
  const s = { goals: doc.goals.length, waters: 0, comebacks: 0, weekStreak: 0, cleanStreak: 0, bestGrowth: 0, blooms: 0, reviews: Object.keys(doc.reviews).length };
  for (const g of doc.goals) {
    const view = evaluate({ ...g, status: 'active' }, today);
    s.bestGrowth = Math.max(s.bestGrowth, Math.floor(view.growth * 100));
    if (view.stage === 4) s.blooms++;
    if (g.type === 'habit' && today >= g.start) s.weekStreak = Math.max(s.weekStreak, weekStreaks(g, today).best);
    if (g.type === 'quit') {
      s.cleanStreak = Math.max(s.cleanStreak, cleanStats(g, today).best);
      continue; // una recaída no cuenta como avance
    }
    s.waters += g.log.length + (g.steps?.filter((x) => x.done).length ?? 0);
    const days = [...g.log.map((e) => e.day), ...(g.steps?.map((x) => x.done).filter(Boolean) ?? [])].sort();
    if (days.some((d, i) => i > 0 && diffDays(d, days[i - 1]) >= 14)) s.comebacks++;
  }
  return s;
}

/** Añade a `doc.unlocked` los logros recién cumplidos y los devuelve. Idempotente. */
export function grant(doc, today) {
  const stats = statsOf(doc, today);
  const fresh = ACHIEVEMENTS.filter((a) => !doc.unlocked.includes(a.id) && stats[a.stat] >= a.target);
  doc.unlocked.push(...fresh.map((a) => a.id));
  return fresh;
}

/** Catálogo con su estado y progreso, para pintar. */
export function achievementList(doc, today) {
  const stats = statsOf(doc, today);
  return ACHIEVEMENTS.map((a) => ({
    ...a,
    unlocked: doc.unlocked.includes(a.id),
    value: Math.min(stats[a.stat], a.target),
  }));
}
