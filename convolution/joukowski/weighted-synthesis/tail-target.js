/* Lesson 9 follows the same coefficients and cutoff as the ellipse laboratory. */
(() => {
  'use strict';

  const activity = document.getElementById('tail-target');
  const lab = document.getElementById('hardy-app');
  const math = window.HardyMath;
  if (!activity || !lab || !math || lab.dataset.ready !== 'true') return;

  const tolerance = document.getElementById('tail-tolerance');
  const apply = document.getElementById('tail-apply');
  const comparisonButtons = [...activity.querySelectorAll('[data-target-radius]')];
  const radiusSlider = document.getElementById('hardy-r');
  const countSlider = document.getElementById('hardy-N');
  const cutoff = Number(countSlider.max);
  const cut = document.getElementById('synthesis-cut');
  const format = number => Number(number.toPrecision(5)).toString();
  let model = math.compute('synthesis', JSON.parse(lab.dataset.state));
  let requiredCount;
  let lastTarget;
  let lastExample;

  function minimumCount(q, target) {
    const tail = n => math.sums(q, n).T;
    if (tail(0) <= target) return 0;
    let below = 0;
    let above = 1;
    while (tail(above) > target) {
      below = above;
      above *= 2;
    }
    while (above - below > 1) {
      const middle = Math.floor((below + above) / 2);
      if (tail(middle) <= target) above = middle;
      else below = middle;
    }
    return above;
  }

  function renderTarget() {
    const state = model.state;
    const target = Number(tolerance.value);
    const q = state.r / state.R;
    requiredCount = minimumCount(q, target);
    const counts = comparisonButtons.map(button =>
      minimumCount(Number(button.dataset.targetRadius) / state.R, target));
    const scale = Math.max(...counts, 1);
    comparisonButtons.forEach((button, index) => {
      button.querySelector('[data-count]').textContent = counts[index] + ' modes';
      button.querySelector('.tail-bar i').style.width = 100 * counts[index] / scale + '%';
      button.setAttribute('aria-pressed', String(Math.abs(Number(button.dataset.targetRadius) - state.r) < 1e-9));
    });

    document.getElementById('tail-current-radius').textContent =
      'Outer R = ' + format(state.R) + '  ·  Inner r = ' + state.r.toFixed(2) + '  ·  q = ' + format(q);
    document.getElementById('tail-minimum').textContent =
      requiredCount + ' modes reach ' + format(target);

    const previous = requiredCount > 0 ? math.sums(q, requiredCount - 1).T : null;
    const accepted = math.sums(q, requiredCount).T;
    const maximum = Math.max(previous ?? target, target);
    const threshold = activity.querySelector('.tail-threshold');
    threshold.style.setProperty('--tail-marker', 100 * target / maximum + '%');
    for (const [name, n, value] of [['previous', requiredCount - 1, previous], ['accepted', requiredCount, accepted]]) {
      const row = threshold.querySelector('[data-attempt="' + name + '"]');
      row.hidden = value === null;
      if (value === null) continue;
      row.querySelector('span').textContent = 'N = ' + n;
      row.querySelector('i').style.width = 100 * value / maximum + '%';
      row.querySelector('output').textContent = format(value);
    }
    document.getElementById('tail-bracket').textContent = previous === null
      ? 'The full scalar sum is already within tolerance.'
      : 'The first tail exceeds the target. Keeping degree ' + (requiredCount - 1) + ' brings the second tail within tolerance.';
    apply.textContent = requiredCount > cutoff ? 'Compare with all ' + cutoff + ' example modes'
      : 'Try ' + requiredCount + ' modes in the example';
  }

  function printCoefficient(n) {
    const [re, im] = model.coefficients[n];
    const tiny = 1e-12 * Math.hypot(re, im);
    if (Math.abs(im) <= tiny) return format(re);
    if (Math.abs(re) <= tiny) return format(im) + 'i';
    return format(re) + (im < 0 ? ' − ' : ' + ') + format(Math.abs(im)) + 'i';
  }

  function update() {
    const state = model.state;
    const targetKey = [state.R, state.r, tolerance.value].join('/');
    if (targetKey !== lastTarget) {
      renderTarget();
      lastTarget = targetKey;
    }
    const exampleKey = [state.N, state.r, state.amplitude, state.phase, state.family, model.parts.tail].join('/');
    if (exampleKey === lastExample) return;
    const n = state.N;
    document.getElementById('synthesis-last').textContent =
      n === 0 ? 'None · zero polynomial' : 'Degree ' + (n - 1) + '  ·  ' + printCoefficient(n - 1);
    document.getElementById('synthesis-first').textContent =
      n === cutoff ? 'Degree ' + n + '  ·  0' : 'Degree ' + n + '  ·  ' + printCoefficient(n);
    document.getElementById('synthesis-cut-note').textContent = n === 0
      ? 'At N = 0 the retained polynomial vanishes and the entire example remains in the tail.'
      : n === cutoff ? 'All ' + cutoff + ' example coefficients are retained. The scalar budget still sums infinitely many positive terms.'
      : 'At N = ' + n + ' the polynomial keeps degrees 0 through ' + (n - 1) +
        '. Increasing N by one moves degree ' + n + ' into the retained sum.';
    const exact = state.phase === 0 || state.phase === 360 || n === cutoff || state.amplitude === 0;
    document.getElementById('tail-example').textContent =
      'Example at N = ' + n + ' · ' + (exact ? 'residual supremum' : 'sampled residual maximum') +
      ' ≈ ' + format(model.parts.tail) + ' · A times the infinite tail ≈ ' + format(model.bounds.tail) + '.';
    lastExample = exampleKey;
  }

  function changeSlider(slider, value) {
    slider.value = value;
    slider.dispatchEvent(new Event('input', { bubbles: true }));
  }

  comparisonButtons.forEach(button => button.addEventListener('click', () => {
    changeSlider(radiusSlider, button.dataset.targetRadius);
  }));
  tolerance.addEventListener('change', update);
  apply.addEventListener('click', () => {
    changeSlider(countSlider, Math.min(requiredCount, cutoff));
    lab.querySelector('[data-stage="2"]').click();
  });
  document.getElementById('synthesis-small-example').addEventListener('click', () => {
    changeSlider(countSlider, 2);
    lab.querySelector('[data-stage="1"]').click();
  });
  lab.addEventListener('hardy:update', event => {
    model = event.detail.model;
    update();
  });
  cut.hidden = false;
  activity.hidden = false;
  update();
})();
