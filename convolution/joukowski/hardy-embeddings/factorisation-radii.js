/* Three linked radii share the focal-segment endpoint. */
(() => {
  'use strict';
  const math = window.HardyMath;
  const format = value => String(Number(value.toFixed(9)));

  function mount(panel, initial, changed) {
    const fields = [...panel.querySelectorAll('input[data-ellipse-control]')];
    let radii = math.repairAffineRadii(initial);
    const lesson = panel.closest('#embedding-landscape, #hardy-moving-landscape');

    function refresh() {
      const ranges = math.mappedSliderRanges();
      const collapsed = radii.rho === 1;
      lesson.dataset.radiusRegime = collapsed ? 'segment' : 'inside';
      panel.querySelector('[data-radius-status]').textContent = collapsed
        ? 'All three radii are 1. The inner boundary is the focal segment [−1, 1]. The strict factorisation applies as soon as the three ellipses open.'
        : 'Both affine inverse branches map the whole closed outer ellipse strictly inside the inner ellipse.';
      panel.querySelector('[data-image-threshold]').textContent = format(math.affineImageThreshold(radii.rho));
      for (const field of fields) {
        const key = field.dataset.ellipseControl;
        const [low, high] = ranges[key];
        field.min = low;
        field.max = high;
        field.disabled = high - low < 1e-10;
        field.value = radii[key];
        field.setAttribute('aria-valuetext', format(radii[key]));
        field.labels[0].querySelector('output').value = format(radii[key]);
        panel.querySelector('[data-range-for="'+key+'"]').textContent = format(low) + ' – ' + format(high);
      }
    }
    for (const field of fields) {
      field.addEventListener('input', () => {
        radii = math.coupledAffineRadii(radii, field.dataset.ellipseControl, field.valueAsNumber);
        refresh();
        changed({...radii});
      });
    }
    panel.querySelector('[data-reset-radii]').addEventListener('click', () => {
      radii = math.affineExampleRadii();
      refresh();
      changed({...radii});
    });
    refresh();
  }
  window.FactorisationRadii = {mount};
})();
