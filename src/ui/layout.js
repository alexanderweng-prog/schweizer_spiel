// Fenster dürfen sich nicht überdecken: Die Fenster am linken Rand (Waren, Forschung, Routen …) enden über der
// Bauleiste und links vom Gebäudefenster; das Gebäudefenster endet über «Hilfe und Legende» (zugeklappt).
// Die Werte stehen als CSS-Variablen an <main> und werden bei jeder Grössenänderung neu gemessen.
const GAP = 12;

export function watchLayout() {
  const main = document.querySelector('main');
  const bar = document.getElementById('build-bar');
  const info = document.getElementById('building-info');
  const legend = document.getElementById('legend-panel');
  let legendClosed = 40;
  const update = () => {
    if (!legend.open) legendClosed = legend.offsetHeight || legendClosed;
    const height = main.clientHeight;
    main.style.setProperty('--left-max', `${Math.max(120, bar.offsetTop - 2 * GAP)}px`);
    main.style.setProperty('--right-max', `${Math.max(160, height - legendClosed - 3 * GAP)}px`);
    const infoWidth = info.hidden ? 0 : info.offsetWidth + GAP;
    main.style.setProperty('--left-width', `${Math.max(240, main.clientWidth - 2 * GAP - infoWidth)}px`);
  };
  const observer = new ResizeObserver(update);
  for (const node of [main, bar, info, legend]) observer.observe(node);
  // Ein- und Ausblenden des Gebäudefensters ändert nicht immer seine Grösse.
  new MutationObserver(update).observe(info, { attributes: true, attributeFilter: ['hidden'] });
  legend.addEventListener('toggle', update);
  update();
}
