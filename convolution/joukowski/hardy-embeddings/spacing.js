/* Axis separations on the actual confocal ellipses, in complex-plane units. */
(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const fmt = value => Number(value.toPrecision(4)).toString();

  function ruler(svg, axis, from, to, centre) {
    const path = document.createElementNS(ns, 'path');
    const tick = 4;
    const segment = axis === 'right'
      ? 'M' + from + ',' + centre + 'H' + to + ' M' + from + ',' + (centre - tick) + 'v8 M' + to + ',' + (centre - tick) + 'v8'
      : 'M' + centre + ',' + from + 'V' + to + ' M' + (centre - tick) + ',' + from + 'h8 M' + (centre - tick) + ',' + to + 'h8';
    path.setAttribute('d', segment);
    path.setAttribute('data-spacing-ruler', axis);
    path.setAttribute('aria-hidden', 'true');
    path.setAttribute('pointer-events', 'none');
    svg.append(path);
  }

  function mount(anchor, threeEllipses, redraw) {
    const detail = document.createElement('details');
    detail.id = 'ellipse-spacing';
    detail.className = 'ellipse-spacing';
    const pairs = threeEllipses
      ? ['\\(E_{r_\\tau(\\rho)}\\subset E_r\\)', '\\(E_r\\subset E_\\rho\\)']
      : ['\\(E_r\\subset E_R\\)'];
    detail.innerHTML = '<summary>Measure the ellipse spacing</summary>' +
      '<p>The readings give distances in thesis coordinates, where the foci are −1 and 1. Choose True scale to compare these lengths directly on the drawing. The shortest crossing joins the real tips. The vertical ruler measures the distance between the tops. The radius ratio compares the two circles before the Joukowski map.</p>' +
      '<div class="ellipse-spacing-values">' + pairs.map(pair =>
        '<section><strong class="math">' + pair + '</strong><dl>' +
        '<div><dt class="spacing-right">Right tips</dt><dd></dd></div>' +
        '<div><dt class="spacing-top">Tops</dt><dd></dd></div>' +
        '<div><dt>Inner / outer radius</dt><dd></dd></div></dl></section>'
      ).join('') + '</div>';
    anchor.after(detail);
    const readouts = Array.from(detail.querySelectorAll('dl'), row => Array.from(row.querySelectorAll('dd')));
    detail.addEventListener('toggle', redraw);
    function followLink() {
      if (location.hash === '#ellipse-spacing') {
        detail.open = true;
        requestAnimationFrame(() => detail.scrollIntoView({block: 'center'}));
      }
    }
    followLink();
    window.addEventListener('hashchange', followLink);

    return function drawSpacing(svg, geo, radii) {
      if (!detail.open) return;
      for (let i = 0; i < readouts.length; i++) {
        const inner = radii[i], outer = radii[i + 1];
        // Differences of (s ± 1/s)/2 at the two radii.
        const halfGap = (outer - inner) / 2;
        const reciprocal = 1 / (outer * inner);
        const values = [halfGap * (1 - reciprocal), halfGap * (1 + reciprocal), inner / outer];
        values.forEach((value, j) => {
          const text = '≈ ' + fmt(value);
          if (readouts[i][j].textContent !== text) readouts[i][j].textContent = text;
        });
        const [a, b] = geo.axes(inner), [A, B] = geo.axes(outer);
        ruler(svg, 'right', geo.cx + a, geo.cx + A, geo.cy);
        ruler(svg, 'top', geo.cy - b, geo.cy - B, geo.cx);
      }
    };
  }
  window.HardySpacing = {mount};
})();
