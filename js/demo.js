// Jardín de ejemplo: 10 propósitos ficticios con historial hasta DEMO_TODAY. Puro y determinista.
import { addDays, diffDays, isoDow } from './dates.js';
import { addEntry, createGoal } from './goals.js';
import { emptyDoc } from './migrations.js';

export const DEMO_TODAY = '2027-03-18'; // jueves de la semana 11
export const DEMO_LAST = '2028-01-01';

const year = { start: '2027-01-01', end: '2027-12-31' };

export function demoDoc() {
  let n = 0;
  const goal = (fields) => createGoal({ ...year, ...fields, steps: fields.steps?.map((s, i) => ({ id: `demo-step-${n}-${i}`, ...s })) }, { id: `demo-${n++}`, now: 1 });
  const add = (g, day, extra = {}) => addEntry(g, { day, ...extra }, `${g.id}-${day}`);
  /** Riega los días de la semana indicados (1 = lunes) entre dos fechas. */
  const routine = (g, weekdays, from = year.start, to = addDays(DEMO_TODAY, -1)) => {
    for (let i = 0; i <= diffDays(to, from); i++) {
      const day = addDays(from, i);
      if (weekdays.includes(isoDow(day))) add(g, day);
    }
  };

  const gym = goal({ type: 'habit', title: 'Gimnasio', perWeek: 3, why: 'Quiero llegar al verano con energía', minimum: '10 minutos de estiramientos' });
  routine(gym, [1, 3, 5]);
  const meditate = goal({ type: 'habit', title: 'Meditar', perWeek: 7, why: 'Dormir mejor', minimum: '3 respiraciones antes de acostarme' });
  routine(meditate, [1, 2, 3, 4, 5, 6, 7], year.start, '2027-02-20');
  const family = goal({ type: 'habit', title: 'Llamar a la familia', perWeek: 1 });
  routine(family, [7]);

  const books = goal({ type: 'number', title: 'Leer', target: 12, unit: 'libros', why: 'Menos pantalla antes de dormir', minimum: 'Leer 2 páginas' });
  for (const day of ['2027-01-24', '2027-02-19', '2027-03-12']) add(books, day, { value: 1 });
  const savings = goal({ type: 'number', title: 'Ahorrar para el viaje', target: 3000, unit: '€', why: 'Japón en otoño' });
  add(savings, '2027-01-31', { value: 180 });
  add(savings, '2027-02-28', { value: 120 });
  const weight = goal({ type: 'number', mode: 'measure', title: 'Peso', from: 82, target: 76, unit: 'kg', minimum: 'Cenar ligero' });
  for (const [day, value] of [['2027-01-15', 81.2], ['2027-02-01', 80.4], ['2027-02-15', 79.9], ['2027-03-01', 80.1], ['2027-03-15', 79.3]]) add(weight, day, { value });

  const licence = goal({ type: 'steps', title: 'Carné de moto', steps: [
    { title: 'Apuntarme a la autoescuela', due: '2027-01-31', done: '2027-01-20' },
    { title: 'Aprobar el teórico', due: '2027-03-10' },
    { title: 'Prácticas en pista', due: '2027-05-15' },
    { title: 'Examen de circulación', due: '2027-07-01' },
  ] });
  const tidy = goal({ type: 'steps', title: 'Ordenar la casa', steps: [
    { title: 'Armarios', done: '2027-01-10' },
    { title: 'Cocina', done: '2027-02-07' },
    { title: 'Trastero', done: '2027-03-06' },
  ] });

  const smoke = goal({ type: 'quit', title: 'No fumar', why: 'Respirar al subir escaleras', minimum: 'Salir a andar 10 minutos' });
  for (const day of ['2027-01-09', '2027-02-13', '2027-03-14']) add(smoke, day);
  const sodas = goal({ type: 'quit', title: 'Sin refrescos', minimum: 'Un vaso de agua con limón' });
  add(sodas, '2027-01-05');

  return {
    ...emptyDoc(),
    goals: [gym, meditate, family, books, savings, weight, licence, tidy, smoke, sodas],
    reviews: { '2027-01': { good: 'Buen arranque en el gimnasio', bad: 'Ahorré menos de lo previsto' } },
  };
}
