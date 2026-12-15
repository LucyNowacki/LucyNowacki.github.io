/* Follow one Lesson 11 input through both restriction measurements. */
(() => {
  'use strict';
  const panel = document.getElementById('two-measurements');
  const lab = document.getElementById('hardy-app');
  const math = window.HardyMath;
  const scenes = window.HardyScenes;
  if (!panel || !lab || !math || !scenes) return;

  const diagram = panel.querySelector('#measure-diagram');
  const linked = [...panel.querySelectorAll('[data-linked-control]')];
  let mode = 'jinf';

  const rounded = value => {
    if (value === 0) return '0';
    if (Math.abs(value) < .001 || Math.abs(value) >= 10000) return value.toExponential(3);
    return Number(value.toPrecision(5)).toString();
  };

  function setControl(name, value) {
    const field = lab.querySelector('#hardy-' + name);
    field.value = value;
    field.dispatchEvent(new Event('input', {bubbles: true}));
  }

  function selectPart(part) {
    lab.querySelector('[data-embedding-part="' + part + '"]').click();
  }

  for (const input of linked) {
    input.addEventListener('input', () => setControl(input.dataset.linkedControl, input.value));
  }
  for (const button of panel.querySelectorAll('[data-measure-mode]')) {
    button.addEventListener('click', () => {
      mode = button.dataset.measureMode;
      selectPart('full');
    });
  }
  for (const button of panel.querySelectorAll('[data-proof-part]')) {
    button.addEventListener('click', () => {
      mode = 'jinf';
      selectPart(button.dataset.proofPart);
    });
  }
  for (const button of panel.querySelectorAll('[data-example]')) {
    button.addEventListener('click', () => {
      lab.querySelector('[data-action="' + button.dataset.example + '"]').click();
    });
  }

  const transfer = panel.querySelector('.measure-transfer');
  const degrees = transfer.querySelector('.transfer-degrees');
  for (let n = 0; n < 9; n++) {
    const marker = document.createElement('span');
    marker.textContent = String(n);
    degrees.append(marker);
  }
  let latestState;
  transfer.querySelector('[data-transfer-example]').addEventListener('click', () => {
    lab.querySelector('[data-action="packet"]').click();
    setControl('R', 2);
    setControl('r', 1.2);
    setControl('amplitude', 1);
    setControl('angle', 120);
    setControl('N', 2);
    selectPart('tail');
  });
  for (const button of transfer.querySelectorAll('[data-transfer-radius]')) {
    button.addEventListener('click', () => setControl('r', Number(button.dataset.transferRadius)));
  }
  for (const button of transfer.querySelectorAll('[data-transfer-step]')) {
    button.addEventListener('click', () => {
      if (latestState.part === 'full') selectPart('tail');
      setControl('N', latestState.N + Number(button.dataset.transferStep));
    });
  }
  for (const button of transfer.querySelectorAll('[data-transfer-display]')) {
    button.addEventListener('click', () => selectPart(button.dataset.transferDisplay));
  }
  function showTransfer(model) {
    transfer.hidden = mode !== 'jinf';
    if (transfer.hidden) return;
    const {N, r, R, part} = model.state;
    latestState = model.state;
    transfer.querySelector('[data-transfer-cut]').textContent = 'N = ' + N;
    for (const button of transfer.querySelectorAll('[data-transfer-radius]')) {
      const value = Number(button.dataset.transferRadius);
      button.disabled = value > R - math.limits.radiusGap;
      button.setAttribute('aria-pressed', String(Math.abs(r-value) < 1e-8));
    }
    for (const button of transfer.querySelectorAll('[data-transfer-display]')) {
      button.setAttribute('aria-pressed', String(part === button.dataset.transferDisplay));
    }
    transfer.querySelector('[data-transfer-step="-1"]').disabled = N === 0;
    transfer.querySelector('[data-transfer-step="1"]').disabled = N === 9;
    [...degrees.children].forEach((marker, n) => {
      const held = n < N;
      marker.dataset.part = held ? 'prefix' : 'tail';
      marker.textContent = (held ? '✓ ' : '· ') + n;
      marker.setAttribute('aria-label', 'Degree ' + n + (held ? ' retained' : ' omitted'));
    });
    for (const key of ['prefix', 'tail']) {
      transfer.querySelector('[data-transfer-' + key + ']').textContent =
        'Hardy norm ' + rounded(model.parts[key]) + ' · bound ≈ ' + rounded(model.bounds[key]);
    }
    const weight = (2*N+1)*model.ratios.q**N;
    transfer.querySelector('[data-transfer-weight]').textContent = N === 9
      ? 'All nine example modes are retained. The example has zero error. The infinite scalar tail still bounds inputs with higher coefficients.'
      : 'Degree ' + N + ' is the first omitted. Its coefficient in this input is ' +
        rounded(model.coefficients[N][0]) + '. Its scalar weight at r/R = ' + rounded(model.ratios.q) +
        ' is ' + rounded(weight) + '.';
  }

  function describeHump(model, gauge) {
    const {family, amplitude, part, N} = model.state;
    if (amplitude === 0) return 'At zero amplitude every energy sample is zero.';
    if (gauge.whole === 0) {
      return part === 'prefix' ? 'At N = 0 the projection is empty, so all inner bars have height zero.'
        : 'Every nonzero term of this input is retained. Its omitted tail has zero energy at every angle.';
    }
    if (family === 'constant') {
      return 'Each angle on both ellipses has energy ' + rounded(gauge.local) +
        '. Change the amplitude to change the bar heights. Choose nine terms to see them vary around the rim.';
    }
    if (part === 'prefix' && N === 1) {
      return 'Only degree zero is retained. Its energy is ' + rounded(gauge.local) +
        ' everywhere on the inner rim. Raise N to include a varying mode.';
    }
    return gauge.key === 'source'
      ? 'Turn the probe to see the outer Hardy bars change. Moving the inner radius changes only the inner cone.'
      : 'Turn the probe or move the inner radius to sample the polynomial at new points. At a fixed radius, turning the probe preserves the full-turn mean.';
  }

  function updateMeters(model) {
    for (const gauge of model.gauges) {
      const container = panel.querySelector('[data-meter="' + gauge.key + '"]');
      const local = gauge.energy ? 'Local energy' : 'Local modulus';
      const guide = gauge.energy ? 'Full-turn mean energy' : 'Boundary maximum';
      const norm = gauge.energy ? Math.sqrt(gauge.whole) : gauge.whole;
      const angle = (Math.round(gauge.angle * 180 / Math.PI) + 360) % 360;
      const name = gauge.energy ? 'Hardy histogram' : 'Supremum cone';
      container.querySelector('[data-meter-name]').textContent = name;
      panel.querySelector('[data-radius-meter="' + gauge.key + '"]').textContent = name + ' on this rim';
      if (gauge.energy) panel.querySelector('#measure-hump-response').textContent = describeHump(model, gauge);
      container.querySelector('[data-meter-local]').textContent = local + ' at ' + angle + '° ≈ ' + rounded(gauge.local);
      container.querySelector('[data-meter-guide]').textContent = guide + ' ≈ ' + rounded(gauge.whole);
      container.querySelector('[data-meter-norm]').textContent = (gauge.energy ? 'Hardy norm' : 'Uniform norm') + ' ≈ ' + rounded(norm);
    }
  }

  function updateProof(model) {
    const part = model.state.part;
    const proof = mode === 'jinf' ? part : '';
    for (const article of panel.querySelectorAll('[data-proof-copy]')) {
      article.hidden = article.dataset.proofCopy !== proof;
    }
    for (const button of panel.querySelectorAll('[data-proof-part]')) {
      button.setAttribute('aria-pressed', String(button.dataset.proofPart === proof));
    }
    panel.querySelector('.measure-cut').hidden = proof !== 'prefix' && proof !== 'tail';
    const evidence = panel.querySelector('[data-proof-reading]');
    evidence.hidden = !proof;
    if (proof === 'full') {
      evidence.textContent = model.sourceNorm === 0
        ? 'The zero input has source and target norms equal to zero. Their ratio is undefined.'
        : 'Target norm ÷ source norm ≈ ' + rounded(model.parts.full / model.sourceNorm) +
          (model.state.family === 'constant' ? '. This constant input attains the operator norm.' : '. Select the unit constant to attain equality.');
    }
    if (proof === 'prefix' || proof === 'tail') {
      const name = proof === 'prefix' ? 'Retained polynomial' : 'Omitted tail';
      evidence.textContent = name + ' at N = ' + model.state.N + ' · example Hardy norm ≈ ' + rounded(model.parts[proof]) +
        ' · upper bound for this input ≈ ' + rounded(model.bounds[proof]) + '.';
    }
    if (proof === 'tail') {
      for (const entry of panel.querySelectorAll('[data-tail-at]')) {
        const tail = math.sums(model.ratios.q, Number(entry.dataset.tailAt)).T;
        entry.textContent = '≈ ' + rounded(model.constants.Cinf * tail);
      }
    }
  }

  lab.addEventListener('hardy:update', event => {
    const original = event.detail.model;
    const state = original.state;
    // Prefix and tail selections refer to the three Lesson 11 lemmas.
    if (state.part !== 'full') mode = 'jinf';
    let model = original;
    if (mode === 'j2') {
      // The standard j2 model normalises the family by its outer Hardy norm.
      // Supply the Hardy norm of the EXISTING polynomial as its amplitude.
      // Both models then have the same Legendre coefficients at every radius.
      const outer = math.packet(original.coefficients, state.R);
      const amplitude = Math.sqrt(math.energy(outer));
      model = math.compute('j2', {...state, amplitude, part: 'full'});
    }
    const title = mode === 'j2' ? mode : state.part;
    panel.dataset.mode = mode;
    panel.dataset.part = state.part;
    for (const item of panel.querySelectorAll('[data-map-title]')) item.hidden = item.dataset.mapTitle !== title;
    for (const button of panel.querySelectorAll('[data-measure-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.measureMode === mode));
    }
    for (const item of panel.querySelectorAll('[data-family-copy]')) item.hidden = item.dataset.familyCopy !== state.family;
    for (const input of linked) {
      const key = input.dataset.linkedControl;
      if (key === 'r') input.max = (state.R - math.limits.radiusGap).toFixed(2);
      input.value = state[key];
      const reading = key === 'angle' ? Math.round(state.angle) + '°' : rounded(state[key]);
      input.labels[0].querySelector('output').textContent = reading;
      input.setAttribute('aria-valuetext', reading);
    }
    for (const label of panel.querySelectorAll('[data-rim-radius]')) {
      label.textContent = rounded(state[label.dataset.rimRadius]);
    }
    const commonValue = math.evaluate(original.coefficients, [0, 0])[0];
    panel.querySelector('[data-fixed-value]').textContent = 'For this input, A = ' + rounded(state.amplitude) +
      ' and f(0) ≈ ' + rounded(commonValue) + '. Switching lessons preserves every coefficient.';
    scenes.render(diagram, model, {mode: '1', drawingScale: .92, labels: false, onAngle: value => setControl('angle', Math.round(value))});
    diagram.setAttribute('aria-label', (mode === 'j2' ? 'Lesson 10. Outer Hardy hump and inner supremum cone.' :
      'Lesson 11. Outer supremum cone and inner Hardy hump.') + ' The inner gauge measures the ' +
      {full: 'full restriction', prefix: 'retained polynomial', tail: 'omitted tail'}[state.part] + '.');
    updateMeters(model);
    updateProof(model);
    showTransfer(model);
  });
})();
