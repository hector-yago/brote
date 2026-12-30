// Aplica el tema elegido antes de pintar, para evitar parpadeos.
try {
  const t = localStorage.getItem('brote-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {
  // Sin localStorage manda el tema del sistema.
}
