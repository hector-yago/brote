// Catálogo de logros: solo datos y condiciones puras sobre las estadísticas. Los ids no se reutilizan ni renombran.
export const ACHIEVEMENTS = [
  { id: 'first-seed', group: 'Jardín', name: 'Primera semilla', text: 'Planta tu primer propósito.', stat: 'goals', target: 1 },
  { id: 'garden-3', group: 'Jardín', name: 'Parterre', text: 'Ten tres propósitos plantados.', stat: 'goals', target: 3 },
  { id: 'first-water', group: 'Riegos', name: 'Primer riego', text: 'Anota tu primer avance.', stat: 'waters', target: 1 },
  { id: 'water-50', group: 'Riegos', name: 'Regadera', text: 'Suma 50 avances.', stat: 'waters', target: 50 },
  { id: 'water-200', group: 'Riegos', name: 'Aspersor', text: 'Suma 200 avances.', stat: 'waters', target: 200 },
  { id: 'comeback', group: 'Riegos', name: 'Vuelta al riego', text: 'Retoma un propósito tras dos semanas sin anotar.', stat: 'comebacks', target: 1 },
  { id: 'streak-4', group: 'Constancia', name: 'Un mes redondo', text: 'Cumple un hábito 4 semanas seguidas.', stat: 'weekStreak', target: 4 },
  { id: 'streak-12', group: 'Constancia', name: 'Raíces', text: 'Cumple un hábito 12 semanas seguidas.', stat: 'weekStreak', target: 12 },
  { id: 'clean-7', group: 'Constancia', name: 'Semana limpia', text: '7 días seguidos sin recaer.', stat: 'cleanStreak', target: 7 },
  { id: 'clean-30', group: 'Constancia', name: 'Mes limpio', text: '30 días seguidos sin recaer.', stat: 'cleanStreak', target: 30 },
  { id: 'clean-100', group: 'Constancia', name: 'Cien días', text: '100 días seguidos sin recaer.', stat: 'cleanStreak', target: 100 },
  { id: 'halfway', group: 'Cosecha', name: 'Media ladera', text: 'Lleva un propósito a la mitad.', stat: 'bestGrowth', target: 50 },
  { id: 'bloom', group: 'Cosecha', name: 'Floración', text: 'Haz florecer un propósito.', stat: 'blooms', target: 1 },
  { id: 'review-1', group: 'Revisión', name: 'Parar y mirar', text: 'Guarda tu primera revisión mensual.', stat: 'reviews', target: 1 },
  { id: 'review-6', group: 'Revisión', name: 'Buen jardinero', text: 'Guarda 6 revisiones mensuales.', stat: 'reviews', target: 6 },
];
