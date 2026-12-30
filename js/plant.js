// Ilustración SVG original: una maceta con cara y una planta que crece (stage 0..4) y muestra su ánimo (health).
// Decorativa: el estado siempre se dice además con texto.

const leaf = (x, y, angle, size = 1) =>
  `<path class="leaf" d="M0 0 C 6 -9 18 -9 23 0 C 18 9 6 9 0 0 Z" transform="translate(${x} ${y}) rotate(${angle}) scale(${size})"/>`;

const PLANTS = [
  () => '<ellipse class="seed" cx="50" cy="68" rx="7" ry="5"/>',
  () => `<path class="stem" d="M50 71 V54"/>${leaf(50, 56, -35, 0.8)}${leaf(50, 56, -145, 0.8)}`,
  () => `<path class="stem" d="M50 71 V40"/>${leaf(50, 60, -20)}${leaf(50, 60, -160)}${leaf(50, 43, -45, 0.85)}${leaf(50, 43, -135, 0.85)}`,
  () => `<path class="stem" d="M50 71 V30"/>${leaf(50, 62, -20)}${leaf(50, 62, -160)}${leaf(50, 47, -35)}${leaf(50, 47, -145)}<path class="bloom" d="M50 14 C 62 22 60 36 50 36 C 40 36 38 22 50 14 Z"/>`,
  () => {
    const petals = [0, 60, 120, 180, 240, 300].map((a) => `<ellipse class="bloom" cx="50" cy="14" rx="7" ry="11" transform="rotate(${a} 50 26)"/>`).join('');
    return `<path class="stem" d="M50 71 V30"/>${leaf(50, 62, -20)}${leaf(50, 62, -160)}${leaf(50, 48, -35)}${leaf(50, 48, -145)}${petals}<circle class="heart" cx="50" cy="26" r="8"/>`;
  },
];

const MOUTHS = {
  ok: 'M45 87 Q50 92 55 87',
  thirsty: 'M45 89 H55',
  wilted: 'M45 91 Q50 86 55 91',
};

export function plantSvg({ stage, health = 'ok', type = 'habit' }, className = '') {
  return `<svg class="plant ${className} health-${health} kind-${type}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
<g class="growth">${PLANTS[stage]()}</g>
<path class="pot" d="M27 74 H73 L67 97 H33 Z"/>
<rect class="rim" x="24" y="69" width="52" height="9" rx="4"/>
<circle class="eye" cx="42" cy="84" r="2.2"/><circle class="eye" cx="58" cy="84" r="2.2"/>
<path class="mouth" d="${MOUTHS[health]}"/>
${health === 'ok' ? '' : '<path class="drop" d="M82 30 C 88 39 89 43 86 46 C 83 49 78 47 78 43 C 78 39 80 35 82 30 Z"/>'}
</svg>`;
}
