// Interfaz: pinta las pantallas y traduce los toques en cambios del almacén. La lógica vive en los módulos puros.
import { achievementList, grant } from './achievements.js';
import { addDays, dayKey, diffDays, isoWeek, isValidKey, isoDow, monthEnd, monthKey, prevMonth } from './dates.js';
import { addEntry, canLog, createGoal, currentValue, defaultPeriod, entriesOn, newId, removeEntry, toggleStep } from './goals.js';
import { DEMO_LAST, DEMO_TODAY, demoDoc } from './demo.js';
import { icon } from './icons.js';
import { evaluate, fmtNumber, fmtShortDay, stepDue, withUnit } from './pace.js';
import { plantSvg } from './plant.js';
import { createStore, indexedDbAdapter, memoryAdapter } from './store.js';
import { VERSION } from './version.js';

const root = document.querySelector('#app');
const sheet = document.querySelector('#sheet');
const toastBox = document.querySelector('#toast');
const LOCAL = location.hostname === 'localhost';

let store;
let today = (LOCAL && new URLSearchParams(location.search).get('hoy')) || dayKey(new Date());
if (!isValidKey(today)) today = dayKey(new Date());
const fixedDay = LOCAL && new URLSearchParams(location.search).has('hoy');

const ui = { screen: 'garden', sheet: null, persisted: null, backups: [], watered: null };
/** En modo ejemplo guarda el almacén y el día reales para volver a ellos. */
let demo = null;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmtDay = (key) => `${fmtShortDay(key)}/${key.slice(0, 4)}`;
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthName = (month) => `${MONTHS[Number(month.slice(5)) - 1]} de ${month.slice(0, 4)}`;
const doc = () => store.state;
const goalById = (id) => doc().goals.find((g) => g.id === id);

const TYPE_INFO = {
  habit: { name: 'Hábito', text: 'Algo que repites cada semana.', example: 'Ir al gimnasio 3 días' },
  number: { name: 'Meta con cifra', text: 'Llegar a un número.', example: 'Leer 12 libros, ahorrar 3.000 €' },
  steps: { name: 'Hitos', text: 'Un proyecto por pasos.', example: 'Sacarme el carné' },
  quit: { name: 'Dejar de hacer', text: 'Días limpios, sin culpa.', example: 'No fumar' },
};
const STATE_ICON = { ok: 'check', thirsty: 'alert', wilted: 'alert', waiting: 'clock', paused: 'clock', done: 'star', ended: 'clock' };

// ---------- Cambios ----------

/** Aplica un cambio, concede logros y avisa; si hay `message`, ofrece deshacer. */
async function change(fn, message) {
  const before = structuredClone(doc());
  let fresh = [];
  try {
    await store.update((d) => {
      fn(d);
      fresh = grant(d, today);
    });
  } catch {
    toast('No se ha podido guardar. Inténtalo de nuevo.', { sticky: true });
    return;
  }
  render();
  const won = fresh.length ? ` Logro: ${fresh.map((a) => a.name).join(', ')}.` : '';
  if (message || won) {
    toast(`${message ?? ''}${won}`.trim(), message ? { undo: () => store.update((d) => Object.assign(d, before)).then(render) } : {});
  }
}

const changeGoal = (id, fn, message) => change((d) => fn(d.goals.find((g) => g.id === id), d), message);

function water(id, { day = today, value, min = false } = {}) {
  const goal = goalById(id);
  if (!goal || !canLog(goal, day, today)) return toast('Ese día queda fuera del propósito.', { sticky: true });
  if (goal.type !== 'number' && entriesOn(goal, day).length) return toast('Ese día ya estaba anotado.');
  if (goal.type === 'number' && !min && !Number.isFinite(Number(String(value ?? '').replace(',', '.') || NaN))) {
    return toast('Escribe una cifra.', { sticky: true });
  }
  ui.watered = id;
  return changeGoal(id, (g) => addEntry(g, { day, value, min }), goal.type === 'quit' ? 'Recaída anotada. Mañana se sigue.' : min ? 'Versión mínima anotada.' : 'Regado.');
}

// ---------- Pantallas ----------

function header(title, subtitle, extra = '') {
  return `<header class="top"><div class="titles"><h1>${title}</h1>${subtitle ? `<p class="sub">${subtitle}</p>` : ''}</div>${extra}</header>`;
}

function weekLabel() {
  const starts = doc().goals.map((g) => g.start).sort();
  const first = starts[0] ?? defaultPeriod(today).start;
  if (today < first) {
    const days = diffDays(first, today);
    return `${days === 1 ? 'Falta 1 día' : `Faltan ${days} días`} para empezar`;
  }
  return `Semana ${isoWeek(today)} · ${today.slice(0, 4)}`;
}

function badge(view) {
  return `<span class="badge is-${view.state}">${icon(STATE_ICON[view.state])}${view.label}</span>`;
}

function quickAction(g, view) {
  if (view.state === 'waiting' || view.state === 'paused' || today > g.end) return `<button class="btn" data-action="detail" data-id="${g.id}">Ver</button>`;
  if (g.type === 'habit') {
    const done = entriesOn(g, today).length > 0;
    return done
      ? `<button class="btn done" data-action="unwater" data-id="${g.id}" aria-pressed="true">${icon('check')}Regada hoy</button>`
      : `<button class="btn primary" data-action="water" data-id="${g.id}" aria-pressed="false">Regar</button>`;
  }
  const label = { number: 'Anotar', steps: 'Ver pasos', quit: 'Ver' }[g.type];
  return `<button class="btn${g.type === 'quit' ? '' : ' primary'}" data-action="detail" data-id="${g.id}">${label}</button>`;
}

function card(g) {
  const view = evaluate(g, today);
  const nudge = (view.state === 'thirsty' || view.state === 'wilted') && g.minimum;
  return `<li class="card state-${view.state}">
<button class="open" data-action="detail" data-id="${g.id}" aria-label="Abrir ${esc(g.title)}">
${plantSvg({ stage: view.stage, health: view.health, type: g.type }, ui.watered === g.id ? 'just-watered' : '')}
<span class="name">${esc(g.title)}</span>
<span class="summary">${esc(view.summary)}</span>
${badge(view)}
${nudge ? `<span class="nudge">Mínimo: ${esc(g.minimum)}</span>` : ''}
</button>
${quickAction(g, view)}
</li>`;
}

function gardenScreen() {
  const goals = doc().goals.filter((g) => g.status !== 'archived');
  const got = doc().unlocked.length;
  const total = achievementList(doc(), today).length;
  const link = `<button class="chip" data-action="screen" data-v="achievements" aria-label="Logros: ${got} de ${total}">${icon('crown')}${got}/${total}</button>`;
  const banners = [];
  if (pendingReview()) banners.push(`<button class="banner" data-action="screen" data-v="review">${icon('book')}Toca revisar ${monthName(pendingReview())}</button>`);
  if (!demo && store.backupDue()) banners.push(`<button class="banner" data-action="screen" data-v="settings">${icon('download')}Toca guardar una copia de tus datos</button>`);
  const empty = `<div class="empty">${plantSvg({ stage: 1 }, 'big')}<p>Tu jardín está vacío. Cada propósito será una planta.</p>
<button class="btn primary" data-action="new">Plantar mi primer propósito</button>
${demo ? '' : '<button class="btn" data-action="demo">Ver un ejemplo</button>'}</div>`;
  return `${header('Brote', weekLabel(), link)}
<main>${banners.join('')}
${goals.length ? `<ul class="garden">${goals.map(card).join('')}</ul>` : empty}
</main>
${goals.length ? `<button class="fab" data-action="new" aria-label="Plantar propósito">${icon('plus')}</button>` : ''}`;
}

// ---------- Revisión ----------

/** Mes que toca revisar: desde el día 25, el actual; antes, el anterior. Null si no hay nada que revisar. */
function reviewMonth() {
  const month = Number(today.slice(8)) >= 25 ? monthKey(today) : prevMonth(monthKey(today));
  return doc().goals.some((g) => g.status !== 'archived' && g.start <= monthEnd(month) && g.start <= today) ? month : null;
}
const pendingReview = () => (reviewMonth() && !doc().reviews[reviewMonth()] ? reviewMonth() : null);

function reviewScreen() {
  const month = reviewMonth();
  const past = Object.keys(doc().reviews).filter((m) => m !== month).sort().reverse();
  let body = `<div class="empty">${plantSvg({ stage: 0 }, 'big')}<p>Aún no hay nada que revisar. La primera revisión llega a finales del primer mes.</p></div>`;
  if (month) {
    const saved = doc().reviews[month] ?? { good: '', bad: '' };
    const rows = doc().goals.filter((g) => g.status !== 'archived').map((g) => {
      const view = evaluate(g, today);
      const inMonth = g.log.filter((e) => monthKey(e.day) === month).length + (g.steps?.filter((s) => s.done && monthKey(s.done) === month).length ?? 0);
      const what = withUnit(inMonth, g.type === 'quit' ? 'recaídas' : 'avances');
      return `<li class="row">${plantSvg({ stage: view.stage, health: view.health, type: g.type }, 'mini')}
<div class="grow"><strong>${esc(g.title)}</strong><span class="sub">${what} · ${esc(view.summary)}</span>${badge(view)}</div>
<div class="row-actions">
<button class="icon-btn" data-action="edit" data-id="${g.id}" aria-label="Ajustar ${esc(g.title)}">${icon('edit')}</button>
<button class="icon-btn" data-action="pause" data-id="${g.id}" aria-label="${g.status === 'paused' ? 'Reanudar' : 'Pausar'} ${esc(g.title)}">${icon(g.status === 'paused' ? 'play' : 'stop')}</button>
<button class="icon-btn" data-action="archive" data-id="${g.id}" aria-label="Archivar ${esc(g.title)}">${icon('download')}</button>
</div></li>`;
    }).join('');
    body = `<section class="panel"><h2>Tu ${MONTHS[Number(month.slice(5)) - 1]}</h2><ul class="rows">${rows}</ul></section>
<form id="review-form" class="panel" data-month="${month}">
<label for="r-good">Qué ha ido bien</label><textarea id="r-good" name="good" maxlength="1000" rows="3">${esc(saved.good)}</textarea>
<label for="r-bad">Qué te ha frenado y qué cambiarás</label><textarea id="r-bad" name="bad" maxlength="1000" rows="3">${esc(saved.bad)}</textarea>
<button class="btn primary" type="submit">Guardar revisión</button>
</form>`;
  }
  const history = past.length
    ? `<section class="panel"><h2>Revisiones anteriores</h2>${past.map((m) => `<details><summary>${monthName(m)}</summary><p><strong>Bien:</strong> ${esc(doc().reviews[m].good) || '—'}</p><p><strong>Freno y cambios:</strong> ${esc(doc().reviews[m].bad) || '—'}</p></details>`).join('')}</section>`
    : '';
  return `${header('Revisión', month ? monthName(month) : '')}<main>${body}${history}</main>`;
}

// ---------- Logros ----------

function achievementsScreen() {
  const list = achievementList(doc(), today);
  const groups = [...new Set(list.map((a) => a.group))];
  const back = `<button class="chip" data-action="screen" data-v="garden">${icon('left')}Jardín</button>`;
  return `${header('Logros', `${list.filter((a) => a.unlocked).length} de ${list.length}`, back)}<main>
${groups.map((group) => `<section class="panel"><h2>${group}</h2><ul class="rows">${list.filter((a) => a.group === group).map((a) => `
<li class="row achievement${a.unlocked ? ' unlocked' : ''}"><span class="medal">${icon(a.unlocked ? 'star' : 'target')}</span>
<div class="grow"><strong>${a.name}</strong><span class="sub">${a.text}</span>
${a.unlocked ? '<span class="sub">Conseguido</span>' : `<progress max="${a.target}" value="${a.value}" aria-label="${a.value} de ${a.target}"></progress><span class="sub">${a.value} de ${a.target}</span>`}
</div></li>`).join('')}</ul></section>`).join('')}
</main>`;
}

// ---------- Ajustes ----------

function settingsScreen() {
  const { theme } = doc().settings;
  const archived = doc().goals.filter((g) => g.status === 'archived');
  const storage = ui.persisted === null ? 'No se puede comprobar en este navegador.' : ui.persisted ? 'El teléfono conservará tus datos.' : 'El teléfono podría borrar los datos si la app no está instalada.';
  return `${header('Ajustes', `Brote ${VERSION}`)}<main>
<section class="panel"><h2>Apariencia</h2>
<div class="segmented" role="group" aria-label="Tema">${[['system', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([v, l]) => `<button data-action="theme" data-v="${v}" aria-pressed="${theme === v}">${l}</button>`).join('')}</div></section>
<section class="panel"><h2>Jardín de ejemplo</h2><p class="sub">Diez propósitos inventados para ver cómo se comporta Brote. No toca tus datos.</p>
<button class="btn" data-action="demo">${demo ? 'Reiniciar el ejemplo' : 'Probar el ejemplo'}</button></section>
${demo ? '' : `<section class="panel"><h2>Tus datos</h2><p class="sub">Solo están en este dispositivo. ${storage}</p>
<button class="btn primary" data-action="export">${icon('download')}Guardar copia</button>
<label class="btn file">${icon('upload')}Añadir desde una copia<input type="file" accept="application/json,.json" data-import="merge"></label>
<label class="btn file">${icon('upload')}Sustituir todo por una copia<input type="file" accept="application/json,.json" data-import="replace"></label>
${ui.backups.length ? `<details><summary>Copias automáticas</summary><ul class="rows">${ui.backups.map((b) => `<li class="row"><div class="grow"><strong>${new Date(b.createdAt).toLocaleString('es-ES')}</strong><span class="sub">${esc(b.reason)} · ${b.goals} propósitos</span></div><button class="btn" data-action="restore" data-key="${esc(b.key)}">Restaurar</button></li>`).join('')}</ul></details>` : ''}
</section>`}
${archived.length ? `<section class="panel"><h2>Archivados</h2><ul class="rows">${archived.map((g) => `<li class="row"><div class="grow"><strong>${esc(g.title)}</strong></div><button class="btn" data-action="detail" data-id="${g.id}">Ver</button></li>`).join('')}</ul></section>` : ''}
<section class="panel"><h2>Instalar en el iPhone</h2><p class="sub">Abre Brote en Safari, toca Compartir y elige «Añadir a pantalla de inicio».</p></section>
</main>`;
}

// ---------- Hoja: detalle ----------

function historyItems(g) {
  const label = (e) => {
    if (e.min) return 'Versión mínima';
    if (g.type === 'quit') return 'Recaída';
    if (g.type === 'habit') return 'Regado';
    return g.mode === 'measure' ? withUnit(e.value, g.unit) : `+${withUnit(e.value, g.unit)}`;
  };
  return [...g.log].reverse().slice(0, 30).map((e) => `<li class="row"><div class="grow"><strong>${fmtDay(e.day)}</strong><span class="sub">${label(e)}</span></div>
<button class="icon-btn" data-action="remove-entry" data-id="${g.id}" data-entry="${esc(e.id)}" aria-label="Borrar el registro del ${fmtDay(e.day)}">${icon('trash')}</button></li>`).join('');
}

function logForm(g, view) {
  if (view.state === 'waiting') return `<p class="sub">Se podrá anotar a partir del ${fmtDay(g.start)}.</p>`;
  if (g.type === 'steps' || g.status !== 'active') return '';
  const max = today < g.end ? today : g.end;
  const day = `<label for="f-day">Día</label><input id="f-day" name="day" type="date" min="${g.start}" max="${max}" value="${max}" required>`;
  const value = g.type === 'number'
    ? `<label for="f-value">${g.mode === 'sum' ? 'Cuánto sumas' : 'Medida de ese día'}${g.unit ? ` (${esc(g.unit)})` : ''}</label><input id="f-value" name="value" inputmode="decimal" autocomplete="off" placeholder="${g.mode === 'sum' ? '1' : fmtNumber(currentValue(g, today))}">`
    : '';
  const main = g.type === 'habit' ? 'Regar' : g.type === 'quit' ? 'Anotar recaída' : g.mode === 'sum' ? 'Sumar' : 'Anotar';
  const min = g.type !== 'quit' && g.minimum ? '<button class="btn" type="submit" name="min" value="1">Hice la versión mínima</button>' : '';
  return `<form id="log-form" data-id="${g.id}">${value}${day}<button class="btn primary" type="submit">${main}</button>${min}</form>`;
}

function detailSheet(g) {
  const view = evaluate(g, today);
  const stepList = g.type === 'steps'
    ? `<ul class="rows">${g.steps.map((s, i) => `<li class="row"><button class="check" role="checkbox" aria-checked="${Boolean(s.done)}" data-action="step" data-id="${g.id}" data-step="${esc(s.id)}" ${today < g.start ? 'disabled' : ''} aria-label="${esc(s.title)}">${s.done ? icon('check') : ''}</button>
<div class="grow"><strong>${esc(s.title)}</strong><span class="sub">${s.done ? `Hecho el ${fmtDay(s.done)}` : `Previsto para el ${fmtDay(stepDue(g, i))}`}</span></div></li>`).join('')}</ul>`
    : '';
  const history = g.log.length ? `<details><summary>Historial</summary><ul class="rows">${historyItems(g)}</ul></details>` : '';
  return `${sheetHead(esc(g.title))}
<div class="hero">${plantSvg({ stage: view.stage, health: view.health, type: g.type }, 'big')}<p class="summary">${esc(view.summary)}</p>${badge(view)}
${view.tip ? `<p>${esc(view.tip)}</p>` : ''}${view.streak ? `<p class="sub">Racha: ${view.streakText}.</p>` : ''}</div>
${g.why ? `<div class="why"><h3>Por qué te importa</h3><p>${esc(g.why)}</p></div>` : ''}
${g.minimum ? `<div class="why"><h3>Versión mínima</h3><p>${esc(g.minimum)}</p></div>` : ''}
${stepList}${logForm(g, view)}${history}
<p class="sub">Del ${fmtDay(g.start)} al ${fmtDay(g.end)}.</p>
<div class="actions">
<button class="btn" data-action="edit" data-id="${g.id}">${icon('edit')}Editar</button>
${g.status === 'archived' ? '' : `<button class="btn" data-action="pause" data-id="${g.id}">${icon(g.status === 'paused' ? 'play' : 'stop')}${g.status === 'paused' ? 'Reanudar' : 'Pausar'}</button>`}
<button class="btn" data-action="archive" data-id="${g.id}">${icon('download')}${g.status === 'archived' ? 'Recuperar' : 'Archivar'}</button>
<button class="btn danger" data-action="delete" data-id="${g.id}">${icon('trash')}Eliminar</button>
</div>`;
}

const sheetHead = (title) => `<div class="sheet-head"><h2 id="sheet-title">${title}</h2><button class="icon-btn" data-action="close" aria-label="Cerrar">${icon('x')}</button></div>`;

// ---------- Hoja: plantar / editar ----------

function newDraft(type) {
  return { type, title: '', why: '', minimum: '', ...defaultPeriod(today), perWeek: 3, mode: 'sum', unit: '', from: '', target: '', steps: [{ id: '', title: '', due: '' }] };
}

function wizardSheet(w) {
  const d = w.draft;
  if (w.step === 1) {
    return `${sheetHead('¿Qué quieres plantar?')}<ul class="types">${Object.entries(TYPE_INFO).map(([type, t]) => `<li><button data-action="type" data-v="${type}">${plantSvg({ stage: 4, type }, 'mini')}<span><strong>${t.name}</strong><span class="sub">${t.text} Ej.: ${t.example}.</span></span></button></li>`).join('')}</ul>`;
  }
  const field = (name, label, value, attrs = '') => `<label for="w-${name}">${label}</label><input id="w-${name}" name="${name}" value="${esc(value)}" autocomplete="off" ${attrs}>`;
  let body = '';
  if (w.step === 2) {
    body = field('title', 'Nombre', d.title, `maxlength="60" required placeholder="${esc(TYPE_INFO[d.type].example.split(',')[0])}"`);
    if (d.type === 'habit') {
      body += `<label for="w-perWeek">Días por semana</label><select id="w-perWeek" name="perWeek">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option value="${n}" ${Number(d.perWeek) === n ? 'selected' : ''}>${n === 7 ? 'Todos los días' : n}</option>`).join('')}</select>`;
    }
    if (d.type === 'number') {
      body += `<label for="w-mode">Cómo se cuenta</label><select id="w-mode" name="mode">
<option value="sum" ${d.mode === 'sum' ? 'selected' : ''}>Voy sumando (libros, dinero)</option>
<option value="measure" ${d.mode === 'measure' ? 'selected' : ''}>Mido dónde estoy (peso, tiempo)</option></select>
<div class="only-measure">${field('from', 'Punto de partida', d.from, 'inputmode="decimal"')}</div>
${field('target', 'Objetivo', d.target, 'inputmode="decimal" required')}
${field('unit', 'Unidad', d.unit, 'maxlength="20" placeholder="libros, €, kg"')}`;
    }
    if (d.type === 'steps') {
      body += `<fieldset><legend>Pasos (la fecha es opcional)</legend>${d.steps.map((s, i) => `<div class="step-row">
<input name="step-title" value="${esc(s.title)}" data-step-id="${esc(s.id)}" maxlength="100" aria-label="Paso ${i + 1}" placeholder="Paso ${i + 1}">
<input name="step-due" type="date" value="${s.due ?? ''}" aria-label="Fecha del paso ${i + 1}">
<button type="button" class="icon-btn" data-action="drop-step" data-i="${i}" aria-label="Quitar el paso ${i + 1}">${icon('x')}</button></div>`).join('')}
<button type="button" class="btn" data-action="add-step">${icon('plus')}Añadir paso</button></fieldset>`;
    }
  } else {
    body = `<label for="w-why">¿Por qué te importa? (opcional)</label><textarea id="w-why" name="why" maxlength="300" rows="2">${esc(d.why)}</textarea>
${d.type === 'quit'
    ? field('minimum', 'Qué harás cuando tengas ganas (opcional)', d.minimum, 'maxlength="140" placeholder="Salir a andar 10 minutos"')
    : field('minimum', 'Versión mínima para días malos (opcional)', d.minimum, 'maxlength="140" placeholder="Si no puedo 1 h, 10 minutos"')}
${field('start', 'Empieza', d.start, 'type="date" required')}
${field('end', 'Termina', d.end, 'type="date" required')}`;
  }
  const back = w.step === 2 && w.editId ? '' : `<button type="button" class="btn" data-action="back">${icon('left')}Atrás</button>`;
  return `${sheetHead(w.editId ? 'Ajustar propósito' : TYPE_INFO[d.type].name)}
<p class="sub">Paso ${w.step} de 3</p>
<form id="wizard-form" novalidate>${body}<p class="error" role="alert">${esc(w.error ?? '')}</p>
<div class="actions">${back}<button class="btn primary" type="submit">${w.step === 2 ? 'Siguiente' : w.editId ? 'Guardar' : 'Plantar'}</button></div></form>`;
}

function readDraft() {
  const form = sheet.querySelector('#wizard-form');
  const w = ui.sheet;
  if (!form || w?.kind !== 'wizard') return;
  for (const el of form.elements) {
    if (el.name && !el.name.startsWith('step-')) w.draft[el.name] = el.value;
  }
  if (form.querySelector('[name=step-title]')) {
    w.draft.steps = [...form.querySelectorAll('.step-row')].map((row) => ({
      id: row.querySelector('[name=step-title]').dataset.stepId,
      title: row.querySelector('[name=step-title]').value,
      due: row.querySelector('[name=step-due]').value,
    }));
  }
}

function stepError(d) {
  const n = (v) => Number(String(v).replace(',', '.'));
  if (!d.title.trim()) return 'Ponle un nombre.';
  if (d.type === 'number') {
    if (!String(d.target).trim() || !Number.isFinite(n(d.target))) return 'Escribe el objetivo con un número.';
    if (d.mode === 'measure' && (!String(d.from).trim() || !Number.isFinite(n(d.from)))) return 'Escribe tu punto de partida.';
    if (d.mode === 'measure' && n(d.from) === n(d.target)) return 'El objetivo tiene que ser distinto del punto de partida.';
    if (d.mode === 'sum' && n(d.target) <= 0) return 'El objetivo tiene que ser mayor que cero.';
  }
  if (d.type === 'steps' && !d.steps.some((s) => s.title.trim())) return 'Escribe al menos un paso.';
  return '';
}

async function submitWizard() {
  readDraft();
  const w = ui.sheet;
  const d = w.draft;
  if (w.step === 2) {
    w.error = stepError(d);
    if (!w.error) w.step = 3;
    return renderSheet();
  }
  if (!isValidKey(d.start) || !isValidKey(d.end) || d.end < d.start) {
    w.error = 'La fecha final tiene que ser posterior a la de inicio.';
    return renderSheet();
  }
  const old = w.editId ? goalById(w.editId) : null;
  const done = new Map((old?.steps ?? []).map((s) => [s.id, s.done]));
  const steps = d.steps.filter((s) => s.title.trim()).map((s) => ({ ...s, id: s.id || newId(), done: done.get(s.id) }));
  let goal;
  try {
    goal = createGoal({ ...old, ...d, steps, log: old?.log ?? [], status: old?.status ?? 'active' }, old ? { id: old.id, now: old.createdAt } : { now: Date.now() });
  } catch (e) {
    w.error = e.message;
    return renderSheet();
  }
  closeSheet();
  ui.screen = 'garden';
  await change((dd) => {
    const i = dd.goals.findIndex((g) => g.id === goal.id);
    if (i < 0) dd.goals.push(goal);
    else dd.goals[i] = goal;
  }, old ? 'Propósito ajustado.' : 'Propósito plantado.');
}

// ---------- Pintado ----------

const SCREENS = { garden: gardenScreen, review: reviewScreen, achievements: achievementsScreen, settings: settingsScreen };

function tabs() {
  const current = ui.screen === 'achievements' ? 'garden' : ui.screen;
  return `<nav class="tabs" aria-label="Principal">${[['garden', 'home', 'Jardín'], ['review', 'book', 'Revisión'], ['settings', 'sliders', 'Ajustes']]
    .map(([v, i, label]) => `<button data-action="screen" data-v="${v}" ${current === v ? 'aria-current="page"' : ''}>${icon(i)}<span>${label}</span>${v === 'review' && pendingReview() ? '<span class="dot" aria-label="pendiente"></span>' : ''}</button>`).join('')}</nav>`;
}

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

function demoBar() {
  if (!demo) return '';
  const end = today >= DEMO_LAST ? 'disabled' : '';
  return `<aside class="demo" aria-label="Modo ejemplo">
<div class="demo-head"><strong>Ejemplo · ${WEEKDAYS[isoDow(today) - 1]} ${fmtDay(today)}</strong><button class="btn" data-action="demo-exit">Salir</button></div>
<div class="demo-steps">${[[1, '+1 día'], [7, '+1 semana'], [30, '+1 mes']].map(([n, l]) => `<button class="btn" data-action="advance" data-v="${n}" ${end}>${l}</button>`).join('')}</div>
</aside>`;
}

async function startDemo() {
  const real = demo ?? { store, today };
  const sample = createStore(memoryAdapter());
  await sample.load();
  await sample.update((d) => {
    Object.assign(d, demoDoc());
    d.settings.theme = real.store.state.settings.theme;
    grant(d, DEMO_TODAY);
  });
  demo = real;
  store = sample;
  today = DEMO_TODAY;
  closeSheet();
  hideToast();
  await goTo('garden');
}

async function exitDemo() {
  ({ store, today } = demo);
  demo = null;
  closeSheet();
  hideToast();
  applyTheme();
  await goTo('garden');
  refreshDay();
}

/** Avanza el calendario del ejemplo y concede lo que se cumpla solo con el paso del tiempo. */
function advance(days) {
  const next = addDays(today, days);
  today = next > DEMO_LAST ? DEMO_LAST : next;
  hideToast();
  return change(() => {});
}

function render() {
  root.innerHTML = demoBar() + SCREENS[ui.screen]() + tabs();
  ui.watered = null;
  if (ui.sheet) renderSheet();
}

function renderSheet() {
  const s = ui.sheet;
  if (!s) return;
  const goal = s.kind === 'detail' ? goalById(s.id) : null;
  if (s.kind === 'detail' && !goal) return closeSheet();
  const scroll = sheet.scrollTop;
  const openDetails = Boolean(sheet.querySelector('details[open]'));
  sheet.innerHTML = s.kind === 'detail' ? detailSheet(goal) : wizardSheet(s);
  if (openDetails) sheet.querySelector('details')?.setAttribute('open', '');
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = scroll;
}

function openSheet(state) {
  ui.sheet = state;
  sheet.innerHTML = '';
  renderSheet();
  sheet.scrollTop = 0;
}
function closeSheet() {
  ui.sheet = null;
  if (sheet.open) sheet.close();
}

let toastTimer;
function toast(message, { undo, sticky = false } = {}) {
  clearTimeout(toastTimer);
  toastBox.innerHTML = `<p>${esc(message)}</p>${undo ? '<button data-toast="undo">Deshacer</button>' : ''}${sticky ? '<button data-toast="close">Cerrar</button>' : ''}`;
  toastBox.classList.add('show');
  toastBox.undo = undo;
  // Un diálogo modal tapa lo que esté fuera de él: el aviso viaja dentro mientras está abierto.
  (sheet.open ? sheet : document.body).append(toastBox);
  if (!sticky) toastTimer = setTimeout(hideToast, 8000);
}
function hideToast() {
  toastBox.classList.remove('show');
  toastBox.innerHTML = '';
}

function applyTheme() {
  const { theme } = doc().settings;
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('brote-theme', theme);
  } catch {
    // Sin localStorage solo se pierde el tema antes de cargar.
  }
}

async function goTo(screen) {
  ui.screen = screen;
  if (screen === 'settings') ui.backups = await store.listBackups();
  render();
  window.scrollTo(0, 0);
}

async function exportData() {
  const file = new File([store.exportJson()], `brote-${today}.json`, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('No se ha podido guardar la copia.', { sticky: true });
    return;
  }
  await store.markExported();
  render();
  toast('Copia guardada.');
}

async function importData(input) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    await store.importJson(await file.text(), input.dataset.import);
  } catch (e) {
    toast(e.message, { sticky: true });
    return;
  }
  applyTheme();
  await goTo('settings');
  toast('Copia importada.');
}

// ---------- Eventos ----------

const ACTIONS = {
  demo: () => startDemo(),
  'demo-exit': () => exitDemo(),
  advance: (b) => advance(Number(b.dataset.v)),
  screen: (b) => goTo(b.dataset.v),
  new: () => openSheet({ kind: 'wizard', step: 1, draft: newDraft('habit') }),
  type: (b) => openSheet({ kind: 'wizard', step: 2, draft: newDraft(b.dataset.v) }),
  detail: (b) => openSheet({ kind: 'detail', id: b.dataset.id }),
  close: () => closeSheet(),
  back: () => {
    readDraft();
    ui.sheet.step -= 1;
    ui.sheet.error = '';
    renderSheet();
  },
  edit: (b) => {
    const g = goalById(b.dataset.id);
    const steps = (g.steps ?? []).map((s) => ({ id: s.id, title: s.title, due: s.due ?? '' }));
    openSheet({ kind: 'wizard', step: 2, editId: g.id, draft: { ...newDraft(g.type), ...structuredClone(g), steps } });
  },
  'add-step': () => {
    readDraft();
    ui.sheet.draft.steps.push({ id: '', title: '', due: '' });
    renderSheet();
    [...sheet.querySelectorAll('[name=step-title]')].at(-1)?.focus();
  },
  'drop-step': (b) => {
    readDraft();
    ui.sheet.draft.steps.splice(Number(b.dataset.i), 1);
    renderSheet();
  },
  water: (b) => water(b.dataset.id),
  unwater: (b) => changeGoal(b.dataset.id, (g) => entriesOn(g, today).forEach((e) => removeEntry(g, e.id)), 'Riego de hoy quitado.'),
  'remove-entry': (b) => changeGoal(b.dataset.id, (g) => removeEntry(g, b.dataset.entry), 'Registro borrado.'),
  step: (b) => changeGoal(b.dataset.id, (g) => toggleStep(g, b.dataset.step, today)),
  pause: (b) => {
    const paused = goalById(b.dataset.id).status === 'paused';
    return changeGoal(b.dataset.id, (g) => { g.status = paused ? 'active' : 'paused'; }, paused ? 'Propósito reanudado.' : 'Propósito en pausa.');
  },
  archive: (b) => {
    const archived = goalById(b.dataset.id).status === 'archived';
    closeSheet();
    return changeGoal(b.dataset.id, (g) => { g.status = archived ? 'active' : 'archived'; }, archived ? 'Propósito recuperado.' : 'Propósito archivado.');
  },
  delete: (b) => {
    const title = goalById(b.dataset.id).title;
    closeSheet();
    return change((d) => { d.goals = d.goals.filter((g) => g.id !== b.dataset.id); }, `«${title}» eliminado.`);
  },
  theme: async (b) => {
    await change((d) => { d.settings.theme = b.dataset.v; });
    applyTheme();
  },
  export: () => exportData(),
  restore: async (b) => {
    try {
      await store.restoreBackup(b.dataset.key);
    } catch (e) {
      return toast(e.message, { sticky: true });
    }
    applyTheme();
    await goTo('settings');
    toast('Copia restaurada.');
  },
};

document.addEventListener('click', (e) => {
  const toastButton = e.target.closest('[data-toast]');
  if (toastButton) {
    const { undo } = toastBox;
    hideToast();
    if (toastButton.dataset.toast === 'undo') undo?.();
    return;
  }
  if (e.target === sheet) return closeSheet(); // toque fuera de la hoja
  const button = e.target.closest('[data-action]');
  if (button && !button.disabled) ACTIONS[button.dataset.action]?.(button);
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === 'wizard-form') return submitWizard();
  if (form.id === 'log-form') {
    const min = e.submitter?.name === 'min';
    return water(form.dataset.id, { day: form.elements.day.value, value: form.elements.value?.value, min });
  }
  if (form.id === 'review-form') {
    const { good, bad } = form.elements;
    return change((d) => { d.reviews[form.dataset.month] = { good: good.value.trim(), bad: bad.value.trim() }; }, 'Revisión guardada.');
  }
});

document.addEventListener('change', (e) => {
  if (e.target.dataset.import) importData(e.target);
});

sheet.addEventListener('close', () => {
  // Esc o el botón de cerrar: se olvida la hoja y el aviso vuelve a la página.
  if (!sheet.open) ui.sheet = null;
  if (toastBox.parentElement === sheet) document.body.append(toastBox);
});

function refreshDay() {
  if (fixedDay || demo || !store) return;
  const now = dayKey(new Date());
  if (now !== today) {
    today = now;
    render();
  }
}
document.addEventListener('visibilitychange', () => !document.hidden && refreshDay());

// ---------- Arranque ----------

async function start() {
  let adapter;
  let volatile = false;
  try {
    adapter = indexedDbAdapter();
    await adapter.keys();
  } catch {
    adapter = memoryAdapter();
    volatile = true;
  }
  const s = createStore(adapter);
  try {
    await s.load();
  } catch (e) {
    root.innerHTML = `<p class="fatal">${esc(e.message)}</p>`;
    return;
  }
  store = s;
  applyTheme();
  await store.autoBackup();
  try {
    ui.persisted = (await navigator.storage?.persist?.()) ?? null;
  } catch {
    ui.persisted = null;
  }
  render();
  if (new URLSearchParams(location.search).has('demo')) await startDemo();
  if (volatile) toast('Este navegador no deja guardar datos: se perderán al cerrar.', { sticky: true });
  if (LOCAL) {
    window.__store = () => store;
    window.__setToday = (key) => {
      today = key;
      render();
    };
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Sin modo sin conexión:', e.message));
}

start();
