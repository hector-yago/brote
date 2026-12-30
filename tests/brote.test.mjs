// Lógica pura: ritmo, registro, logros, almacén y shell sin conexión. Datos ficticios y fechas fijas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { grant, achievementList } from '../js/achievements.js';
import { ACHIEVEMENTS } from '../js/catalog.js';
import { isoWeek, prevMonth, monthEnd } from '../js/dates.js';
import { DEMO_TODAY, demoDoc } from '../js/demo.js';
import { addEntry, createGoal, currentValue, defaultPeriod, removeEntry, toggleStep } from '../js/goals.js';
import { emptyDoc, migrate } from '../js/migrations.js';
import { cleanStats, evaluate, stageOf, stepDue, weekStreaks, withUnit } from '../js/pace.js';
import { createStore, memoryAdapter } from '../js/store.js';

const year = { start: '2027-01-01', end: '2027-12-31' };
const make = (fields) => createGoal({ title: 'Ejemplo', ...year, ...fields }, { id: fields.id ?? 'g1' });
const log = (goal, ...days) => days.forEach((day) => addEntry(goal, { day }));

test('fechas: semana ISO, mes anterior y fin de mes', () => {
  assert.equal(isoWeek('2027-01-01'), 53);
  assert.equal(isoWeek('2027-01-04'), 1);
  assert.equal(prevMonth('2027-01'), '2026-12');
  assert.equal(monthEnd('2028-02'), '2028-02-29');
});

test('periodo por defecto: en diciembre, el año siguiente', () => {
  assert.deepEqual(defaultPeriod('2026-12-30'), year);
  assert.deepEqual(defaultPeriod('2027-03-10'), { start: '2027-03-10', end: '2027-12-31' });
});

test('antes del inicio es una semilla en espera', () => {
  const v = evaluate(make({ type: 'habit', perWeek: 3 }), '2026-12-30');
  assert.equal(v.state, 'waiting');
  assert.equal(v.stage, 0);
  assert.equal(v.summary, 'Empieza en 2 días');
});

test('hábito: el lunes sin historial previo está al día y la sed llega con el retraso', () => {
  const g = make({ type: 'habit', perWeek: 7, start: '2027-03-01' });
  assert.equal(evaluate(g, '2027-03-01').health, 'ok');
  assert.equal(evaluate(g, '2027-03-02').health, 'thirsty');
  assert.equal(evaluate(g, '2027-03-03').health, 'wilted');
  log(g, '2027-03-01', '2027-03-02');
  assert.equal(evaluate(g, '2027-03-03').health, 'ok');
});

test('hábito: semana a medias al empezar el año pide la parte proporcional', () => {
  const g = make({ type: 'habit', perWeek: 3 }); // 2027 empieza en viernes
  assert.equal(evaluate(g, '2027-01-01').summary, '0 de 1 esta semana');
});

test('hábito: avisa cuando la semana ya no llega y arrastra las semanas vacías', () => {
  const g = make({ type: 'habit', perWeek: 5, start: '2027-03-01' });
  assert.match(evaluate(g, '2027-03-05').tip, /ya no llegas/);
  assert.equal(evaluate(g, '2027-03-15').health, 'wilted');
  log(g, '2027-03-15');
  assert.equal(evaluate(g, '2027-03-15').health, 'ok'); // al regar se recupera
});

test('hábito: rachas de semanas', () => {
  const g = make({ type: 'habit', perWeek: 1, start: '2027-03-01' });
  log(g, '2027-03-02', '2027-03-09', '2027-03-23');
  assert.deepEqual(weekStreaks(g, '2027-03-24'), { current: 1, best: 2 });
});

test('meta de suma: ritmo en línea recta y consejo para volver al plan', () => {
  const g = make({ type: 'number', mode: 'sum', target: 12, unit: 'libros' });
  assert.equal(evaluate(g, '2027-01-15').health, 'ok');
  const behind = evaluate(g, '2027-04-15');
  assert.equal(behind.health, 'wilted');
  assert.match(behind.tip, /Vas 3 libros por detrás\. Con 4 libros antes del 30\/4/);
  addEntry(g, { day: '2027-04-15', value: 3 });
  assert.equal(evaluate(g, '2027-04-15').health, 'ok');
  assert.equal(evaluate(g, '2027-04-15').summary, '3 de 12 libros');
});

test('meta de medida descendente', () => {
  const g = make({ type: 'number', mode: 'measure', from: 80, target: 74, unit: 'kg' });
  addEntry(g, { day: '2027-03-01', value: '79,5' });
  assert.equal(currentValue(g), 79.5);
  const v = evaluate(g, '2027-07-01');
  assert.equal(v.health, 'wilted');
  assert.match(v.tip, /Bajando .* kg antes del 31\/7/);
  addEntry(g, { day: '2027-07-01', value: 74 });
  assert.equal(evaluate(g, '2027-07-01').state, 'done');
  assert.equal(evaluate(g, '2027-07-01').stage, 4);
});

test('la versión mínima cuenta como riego pero no mueve la cifra', () => {
  const g = make({ type: 'number', target: 10 });
  assert.equal(addEntry(g, { day: '2027-01-02', min: true }), true);
  assert.equal(currentValue(g), 0);
  assert.equal(g.log.length, 1);
});

test('hitos: fechas repartidas, pasos vencidos y flor al terminar', () => {
  const g = make({ type: 'steps', steps: [{ title: 'Uno' }, { title: 'Dos', due: '2027-12-01' }] });
  assert.equal(stepDue(g, 0), '2027-07-02');
  assert.equal(evaluate(g, '2027-07-02').health, 'ok');
  assert.equal(evaluate(g, '2027-07-03').health, 'thirsty');
  g.steps.forEach((s) => toggleStep(g, s.id, '2027-07-03'));
  assert.equal(evaluate(g, '2027-07-03').state, 'done');
});

test('dejar de hacer: la recaída corta la racha pero conserva la mejor', () => {
  const g = make({ type: 'quit' });
  addEntry(g, { day: '2027-01-11' });
  assert.deepEqual(cleanStats(g, '2027-01-15'), { current: 4, best: 10, clean: 14 });
  assert.equal(evaluate(g, '2027-01-15').health, 'thirsty');
});

test('un registro por día en hábitos, y se puede borrar', () => {
  const g = make({ type: 'habit' });
  assert.equal(addEntry(g, { day: '2027-01-02' }, 'e1'), true);
  assert.equal(addEntry(g, { day: '2027-01-02' }), false);
  removeEntry(g, 'e1');
  assert.equal(g.log.length, 0);
});

test('datos imposibles se rechazan', () => {
  assert.throws(() => make({ type: 'number', target: 0 }));
  assert.throws(() => make({ type: 'steps', steps: [] }));
  assert.throws(() => make({ type: 'habit', end: '2026-01-01' }));
});

test('etapas y singulares', () => {
  assert.deepEqual([0, 0.1, 0.3, 0.7, 1].map((g) => stageOf(g, 'number')), [0, 1, 2, 3, 4]);
  assert.equal(withUnit(1, 'libros'), '1 libro');
  assert.equal(withUnit(1, 'sesiones'), '1 sesión');
  assert.equal(withUnit(1, 'recaídas'), '1 recaída');
});

test('logros: desbloqueo una sola vez y sin retirada', () => {
  const doc = emptyDoc();
  doc.goals.push(make({ type: 'habit' }));
  assert.deepEqual(grant(doc, '2027-01-02').map((a) => a.id), ['first-seed']);
  assert.deepEqual(grant(doc, '2027-01-02'), []);
  doc.goals = [];
  grant(doc, '2027-01-03');
  assert.deepEqual(doc.unlocked, ['first-seed']);
});

test('logros: cada uno tiene id único y no se concede sin cumplirlo', () => {
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
  assert.deepEqual(grant(emptyDoc(), '2027-01-01'), []);
  assert.ok(achievementList(emptyDoc(), '2027-01-01').every((a) => !a.unlocked && a.value === 0));
});

test('migración: documento sin versión, ids desconocidos y versión futura', () => {
  const { doc } = migrate({ goals: [make({ type: 'habit' })], unlocked: ['no-existe'] });
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.goals.length, 1);
  assert.doesNotThrow(() => achievementList(doc, '2027-01-01'));
  assert.throws(() => migrate({ schemaVersion: 99 }), /más nueva/);
});

test('fixture del esquema 1 se carga sin perder nada', () => {
  const raw = JSON.parse(readFileSync(new URL('fixtures/v1.json', import.meta.url), 'utf8'));
  const { doc } = migrate(raw);
  assert.deepEqual(doc, raw);
});

test('almacén: exporta, importa (añadir y sustituir) y guarda copia', async () => {
  let clock = 1_000_000_000_000;
  const store = createStore(memoryAdapter(), { now: () => clock++ });
  await store.load();
  await store.update((d) => { d.goals.push(make({ type: 'habit', id: 'a' })); });
  const copy = store.exportJson();
  await store.update((d) => { d.goals = [make({ type: 'quit', id: 'b' })]; });
  await store.importJson(copy, 'merge');
  assert.deepEqual(store.state.goals.map((g) => g.id), ['b', 'a']);
  await store.importJson(copy, 'replace');
  assert.deepEqual(store.state.goals.map((g) => g.id), ['a']);
  assert.ok((await store.listBackups()).length >= 2);
  await assert.rejects(() => store.importJson('{"app":"otra"}'), /no es una copia/);
});

test('el service worker precachea todo lo que publica la app', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  for (const dir of ['js', 'css', 'icons']) {
    for (const file of readdirSync(new URL(`../${dir}/`, import.meta.url))) assert.ok(sw.includes(`'${dir}/${file}'`), `falta ${dir}/${file}`);
  }
});

test('ejemplo: diez propósitos de los cuatro tipos, con estados variados y sin registros futuros', () => {
  const { doc } = migrate(demoDoc());
  assert.equal(doc.goals.length, 10);
  assert.equal(new Set(doc.goals.map((g) => g.type)).size, 4);
  const states = new Set(doc.goals.map((g) => evaluate(g, DEMO_TODAY).state));
  for (const s of ['ok', 'thirsty', 'wilted', 'done']) assert.ok(states.has(s), `falta el estado ${s}`);
  assert.ok(doc.goals.every((g) => g.log.every((e) => e.day < DEMO_TODAY)));
});
