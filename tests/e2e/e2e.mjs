// Extremo a extremo en Edge/Chrome sin cabeza (CDP por WebSocket de Node 22, sin dependencias).
// Uso: node tests/e2e/e2e.mjs [--shots=carpeta]
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
];
const browser = BROWSERS.find((p) => existsSync(p));
if (!browser) throw new Error('No hay Edge ni Chrome instalados.');
const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });

const PORT = 8198;
const CDP = 9334;
const profile = mkdtempSync(join(tmpdir(), 'brote-e2e-'));
const server = spawn(process.execPath, ['serve.mjs', String(PORT)], { stdio: 'ignore' });
const proc = spawn(browser, [`--remote-debugging-port=${CDP}`, `--user-data-dir=${profile}`, '--headless=new', '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cleanup = () => { proc.kill(); server.kill(); try { rmSync(profile, { recursive: true, force: true }); } catch { /* en uso */ } };
process.on('exit', cleanup);

async function connect() {
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* aún arrancando */ }
    await sleep(250);
  }
  throw new Error('No se pudo conectar con el navegador.');
}

const ws = new WebSocket(await connect());
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
const problems = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.exceptionThrown') problems.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') problems.push(msg.params.entry.text);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const i = ++id;
  pending.set(i, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result)));
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const goto = async (url) => { await send('Page.navigate', { url }); await sleep(900); };
const shot = async (name) => {
  if (!shots) return;
  await sleep(350);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
};
const click = async (sel) => { await evaluate(`document.querySelector(${JSON.stringify(sel)}).click()`); await sleep(200); };
const submit = async (form, values, submitter) => {
  await evaluate(`(() => { const f = document.querySelector(${JSON.stringify(form)});
    for (const [k, v] of Object.entries(${JSON.stringify(values)})) f.elements[k].value = v;
    f.requestSubmit(${submitter ? `f.querySelector(${JSON.stringify(submitter)})` : ''}); })()`);
  await sleep(250);
};
const text = () => evaluate('document.body.innerText');
const goals = () => evaluate('window.__store().state.goals');
/** Ni scroll horizontal ni controles de menos de 44 px. */
const checkLayout = async (where) => {
  assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `scroll horizontal en ${where}`);
  const small = await evaluate(`[...document.querySelectorAll('button, select, textarea, input:not([type=file])')]
    .filter((e) => e.offsetParent && (e.getBoundingClientRect().height < 43.5 || e.getBoundingClientRect().width < 43.5))
    .map((e) => e.outerHTML.slice(0, 80))`);
  assert.deepEqual(small, [], `controles pequeños en ${where}`);
};

async function plant(type, step2, step3 = {}) {
  await click('[data-action=new]');
  await click(`[data-action=type][data-v=${type}]`);
  await submit('#wizard-form', step2);
  await submit('#wizard-form', step3);
}

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const base = `http://localhost:${PORT}/`;

  // Antes de enero: vacío, cuenta atrás y planta en espera
  await goto(`${base}?hoy=2026-12-30`);
  assert.match(await text(), /Tu jardín está vacío/);
  assert.match(await text(), /Faltan 2 días para empezar/);
  await shot('01-vacio');
  await click('[data-action=new]');
  await shot('02-tipos');
  await click('[data-action=type][data-v=habit]');
  await submit('#wizard-form', { title: '' });
  assert.match(await text(), /Ponle un nombre/);
  await submit('#wizard-form', { title: 'Gimnasio', perWeek: '3' });
  await submit('#wizard-form', { why: 'Quiero dormir mejor', minimum: '10 minutos de estiramientos' });
  assert.match(await text(), /Empieza en 2 días/);
  assert.match(await text(), /Logro: Primera semilla/);

  await plant('number', { title: 'Leer', target: '12', unit: 'libros' });
  await click('[data-action=new]');
  await click('[data-action=type][data-v=steps]');
  await click('[data-action=add-step]');
  await evaluate(`(() => { const t = document.querySelectorAll('[name=step-title]'); t[0].value = 'Apuntarme'; t[1].value = 'Examen'; document.querySelector('#wizard-form [name=title]').value = 'Sacar el carné'; })()`);
  await shot('03-hitos');
  await submit('#wizard-form', {});
  await submit('#wizard-form', {});
  await plant('quit', { title: 'Refrescos' }, { minimum: 'Beber un vaso de agua' });
  assert.equal((await goals()).length, 4);

  // En marzo: atrasos, riego y registro
  await evaluate(`window.__setToday('2027-03-10')`);
  assert.match(await text(), /Con sed|Mustia/);
  await checkLayout('jardín');
  await shot('04-jardin-atrasado');
  await click('.card [data-action=water]');
  assert.match(await text(), /Regada hoy/);
  await click('#toast [data-toast=undo]');
  assert.equal((await goals())[0].log.length, 0, 'deshacer no quitó el riego');
  await click('.card [data-action=water]');

  const [habit, number, steps, quit] = await goals();
  await click(`[data-action=detail][data-id="${number.id}"]`);
  await submit('#log-form', { value: '2', day: '2027-03-05' });
  assert.match(await text(), /2 de 12 libros/);
  await checkLayout('detalle');
  await shot('05-detalle-meta');
  await click('[data-action=close]');
  await click(`[data-action=detail][data-id="${steps.id}"]`);
  await click('[data-action=step]');
  assert.match(await text(), /Hecho el 10\/3\/2027/);
  await click('[data-action=close]');
  await click(`[data-action=detail][data-id="${quit.id}"]`);
  await submit('#log-form', { day: '2027-03-08' });
  assert.match(await text(), /2 días limpios seguidos/);
  await click('[data-action=close]');
  await click(`[data-action=detail][data-id="${habit.id}"]`);
  assert.match(await text(), /Quiero dormir mejor/);
  await shot('06-detalle-habito');

  // Editar conserva el registro
  await click(`[data-action=edit][data-id="${habit.id}"]`);
  await checkLayout('asistente');
  await submit('#wizard-form', { title: 'Gimnasio o correr' });
  await submit('#wizard-form', {});
  const edited = (await goals())[0];
  assert.deepEqual([edited.title, edited.log.length], ['Gimnasio o correr', 1]);

  // Persistencia tras recargar
  await goto(`${base}?hoy=2027-03-10`);
  assert.equal((await goals()).length, 4);
  assert.match(await text(), /Gimnasio o correr/);
  await shot('07-jardin');

  // Revisión, logros y ajustes
  await click('nav [data-v=review]');
  await submit('#review-form', { good: 'He vuelto a leer', bad: 'Poco gimnasio' });
  assert.match(await text(), /Revisión guardada/);
  assert.equal(await evaluate(`window.__store().state.reviews['2027-02'].good`), 'He vuelto a leer');
  await checkLayout('revisión');
  await shot('08-revision');
  await click('nav [data-v=garden]');
  await click('[data-action=screen][data-v=achievements]');
  assert.match(await text(), /Primer riego/);
  await checkLayout('logros');
  await shot('09-logros');
  await click('nav [data-v=settings]');
  await checkLayout('ajustes');
  await click('[data-action=theme][data-v=dark]');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  await shot('10-ajustes-oscuro');
  await click('nav [data-v=garden]');
  await shot('11-jardin-oscuro');

  // Exportar, borrar con deshacer e importar
  const exported = await evaluate(`window.__store().exportJson()`);
  assert.equal(JSON.parse(exported).data.goals.length, 4);
  await click(`[data-action=detail][data-id="${quit.id}"]`);
  await click('[data-action=delete]');
  assert.equal((await goals()).length, 3);
  await click('#toast [data-toast=undo]');
  assert.equal((await goals()).length, 4);
  await evaluate(`window.__store().importJson(${JSON.stringify(exported)}, 'replace')`);
  assert.equal((await goals()).length, 4);

  // El texto del usuario no se interpreta como HTML
  await plant('habit', { title: '<img src=x onerror=alert(1)>' });
  assert.equal(await evaluate('document.querySelectorAll("#app img").length'), 0);

  // Modo ejemplo: 10 propósitos, avanzar el tiempo y salir sin tocar los datos reales
  const mine = await goals();
  await click('nav [data-v=settings]');
  await click('[data-action=demo]');
  assert.equal((await goals()).length, 10);
  assert.match(await text(), /Ejemplo · jueves 18\/3\/2027/);
  await checkLayout('ejemplo');
  await shot('12-ejemplo');
  await click('.card [data-action=water]');
  await click('[data-action=advance][data-v="7"]');
  assert.match(await text(), /jueves 25\/3\/2027/);
  await click('[data-action=advance][data-v="30"]');
  await shot('13-ejemplo-abril');
  await click('[data-action=demo-exit]');
  assert.deepEqual(await goals(), mine, 'el ejemplo tocó los datos reales');
  await goto(`${base}?demo`);
  assert.equal((await goals()).length, 10, 'el enlace ?demo no abre el ejemplo');
  await goto(`${base}?hoy=2027-03-10`);

  // Sin conexión: el service worker sirve la app
  assert.equal(await evaluate(`navigator.serviceWorker.ready.then(r => !!r.active)`), true);
  assert.deepEqual(problems, [], 'errores en la consola');
  server.kill();
  await sleep(300);
  await goto(`${base}?hoy=2027-03-10`);
  assert.match(await text(), /Gimnasio o correr/, 'no arranca sin red');
  console.log('E2E correcto');
} finally {
  cleanup();
}
process.exit(0);
