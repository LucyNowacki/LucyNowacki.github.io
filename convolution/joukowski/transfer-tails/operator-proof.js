/* Proof of the Galerkin bound. All controls use the transfer laboratory's
   admissible, coupled radius model; changing either view updates both. */
(() => {
  'use strict';
  const panel = document.querySelector('#operator-tail');
  const app = document.querySelector('#hardy-app');
  if (!panel || !app) return;
  const scene = panel.querySelector('#tail-scene');
  const controls = [...panel.querySelectorAll('[data-tail-control]')];
  const tabs = [...panel.querySelectorAll('[data-tail-tab]')];
  const format = new Intl.NumberFormat('en', {maximumSignificantDigits: 7});
  let active = 'input';
  let model;
  function valueString(number) {
    if (number >= 1e6 || (number > 0 && number < .0001)) return number.toExponential(3);
    return format.format(number);
  }
  function setNative(key, value) {
    const input = app.querySelector('#hardy-' + key);
    if (!input) return;
    input.value = value;
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }
  function ceilings() {
    const {s, r, rho} = model.radii;
    const {qgap, qout} = model.ratios;
    const N = model.state.N;
    if (!(1 < s && s < r && r < rho && model.branchContainment)) return null;
    const inputPower = qgap ** N;
    const input = (1 + s ** (-2 * N)) * inputPower / Math.sqrt((1 - qgap) * (1 + qgap));
    let finiteResponseSquared = 1;
    for (let m = 1; m < N; ++m) {
      const packetSquared = qgap ** (2 * m) * (1 + s ** (-2 * m)) ** 2 / (1 + r ** (-4 * m));
      finiteResponseSquared += packetSquared;
    }
    const perimeterBound = (rho + 1 / rho) / (rho - 1 / rho);
    const output = Math.sqrt(finiteResponseSquared) * perimeterBound * window.HardyMath.sums(qout, N).T;
    return {input, output, inputPower, outputPower: qout ** N, total: Math.hypot(input, output)};
  }
  function updateSplit(bounds) {
    const split = panel.querySelector('#tail-split');
    split.hidden = active !== 'combine' || !bounds;
    if (split.hidden) return;
    const angle = split.querySelector('#tail-split-angle').valueAsNumber * Math.PI / 180;
    const resolved = Math.cos(angle), omitted = Math.sin(angle);
    const bestX = bounds.output / bounds.total, bestY = bounds.input / bounds.total;
    const x = 28 + 104 * resolved, y = 124 - 104 * omitted;
    const bx = 28 + 104 * bestX, by = 124 - 104 * bestY;
    split.querySelector('[data-split-radius]').setAttribute('d', 'M28 124 L' + x + ' ' + y);
    split.querySelector('[data-split-proj]').setAttribute('d', 'M28 ' + y + ' H' + x + ' V124');
    split.querySelector('[data-split-max]').setAttribute('d', 'M28 124 L' + bx + ' ' + by);
    for (const [name, cx, cy] of [['point',x,y], ['best',bx,by]]) {
      const marker = split.querySelector('[data-split-' + name + ']');
      marker.setAttribute('cx', cx); marker.setAttribute('cy', cy);
    }
    const weighted = bounds.output * resolved + bounds.input * omitted;
    split.querySelector('[data-split-progress]').value = Math.min(1, weighted / bounds.total);
    for (const [name,v] of Object.entries({resolved,omitted,weighted,maximum:bounds.total})) {
      split.querySelector('[data-split="' + name + '"]').textContent = valueString(Math.abs(v)<1e-12 ? 0 : v);
    }
    split.querySelector('#tail-split-angle').setAttribute('aria-valuetext', valueString(resolved) + ' resolved, ' + valueString(omitted) + ' omitted');
  }
  // L(T_m) in the Chebyshev basis for the two equally weighted affine branches.
  const affineModes = [[1], [0,1/2], [-1/4,0,1/4], [0,3/8,0,1/8], [3/16,0,3/4,0,1/16]];
  function affineResponse(c) {
    const result = Array(5).fill(0);
    c.forEach((v,m) => affineModes[m].forEach((w,k) => {result[k] += v*w;}));
    return result;
  }
  function chebyshevPacket(c, radius) {
    // T_m(J(z)) = (z^m+z^(-m))/2. The m=0 frequencies coincide.
    const degree = c.length-1;
    const b = Array.from({length:2*degree+1}, () => [0,0]);
    c.forEach((v,m) => {
      b[degree+m][0] += v*radius**m/2;
      b[degree-m][0] += v*radius**(-m)/2;
    });
    return {coefficients:b, offset:degree, degree, positive:b.every(z=>z[0]>=0)};
  }
  function workedCut(bounds) {
    const math = window.HardyMath;
    const {r,s,rho} = model.radii;
    const {N,amplitude} = model.state;
    const c = affineModes.map((_,m)=>amplitude*2**(-m));
    const retained = c.map((v,m)=>m<N ? v : 0);
    const omitted = c.map((v,m)=>m<N ? 0 : v);
    const response = affineResponse(retained);
    const components = [omitted,omitted,response,response];
    const labels = ['Omitted input on the middle ellipse','Omitted input on the inner ellipse',
      'Transfer of the retained input on the outer ellipse','Transfer of the retained input on the middle ellipse'];
    const gauges = model.gauges.map((g,i) => {
      const p = chebyshevPacket(components[i], g.radius);
      const measureAt = angle => {
        const value = Math.hypot(...math.packetValue(p, angle));
        return g.energy ? value*value : value;
      };
      return {...g,label:labels[i], measureAt, local:measureAt(g.angle),
        whole:g.energy ? math.energy(p) : math.supremum(p), profile:measureAt,
        wholeMethod:g.energy ? 'Finite Laurent Parseval mean' : 'Positive Laurent weights align at the right vertex'};
    });
    const Xnorm = coeffs => Math.sqrt(math.energy(chebyshevPacket(coeffs,r)));
    const error = Xnorm(affineResponse(omitted));
    const numbers = {omitted:Xnorm(omitted), resolved:Xnorm(retained), error,
      relative: Xnorm(c)>0 ? error/Xnorm(c) : null,
      inner:gauges[1].local, outer:gauges[2].local};
    panel.querySelectorAll('[data-cut-reading]').forEach(node=>{
      const value=numbers[node.dataset.cutReading];
      node.textContent = bounds && value!==null ? valueString(value) : '—';
    });
    panel.querySelectorAll('[data-cut-mode]').forEach(node=>{
      const m=Number(node.dataset.cutMode);
      node.dataset.side = m<N ? 'retained' : 'tail';
      node.querySelector('small').textContent = m<N ? 'retained' : 'omitted';
    });
    panel.querySelector('#tail-cut-previous').disabled = N<=Number(app.querySelector('#hardy-N').min);
    panel.querySelector('#tail-cut-next').disabled = N>=5;
    panel.querySelector('#tail-cut-next').textContent = N<5 ? 'Keep degree '+N : 'All five modes retained';
    panel.querySelector('#tail-cut-previous').textContent = 'Return degree '+(N-1)+' to the tail';
    panel.querySelector('#tail-cut-caption').textContent = N<5 ?
        'Degree '+N+' is the next term to cross. It adds to the retained polynomial and subtracts from the tail at every point.'
        : 'All five example modes are retained. The operator bound still allows input of every higher degree.';
    return {...model,gauges};
  }
  function render() {
    if (!model) return;
    panel.dataset.leg = active;
    tabs.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tailTab === active)));
    panel.querySelectorAll('[data-tail-copy]').forEach(article => {article.hidden = article.dataset.tailCopy !== active;});
    controls.forEach(control => {
      const key = control.dataset.tailControl;
      const native = app.querySelector('#hardy-' + key);
      for (const attr of ['min', 'max', 'step']) control.setAttribute(attr, native.getAttribute(attr));
      control.value = native.value;
      const readout = control.previousElementSibling;
      readout.textContent = key === 'angle' ? Math.round(native.valueAsNumber) + '°' : valueString(native.valueAsNumber);
      control.setAttribute('aria-valuetext', readout.textContent);
    });
    const bounds = ceilings();
    updateSplit(bounds);
    panel.querySelector('#tail-balance').disabled = !bounds;
    panel.querySelector('#tail-status').textContent = bounds
      ? 'Input ratio ' + valueString(model.ratios.qgap) + ' · Output ratio ' + valueString(model.ratios.qout) + '. Both branch images lie inside the inner ellipse.'
      : 'At radius 1 the three ellipses collapse onto [−1, 1]. Raise a radius or load the film’s ellipses to apply the strict-gap estimate.';
    panel.querySelectorAll('[data-tail-number]').forEach(node => {
      node.textContent = bounds ? valueString(bounds[node.dataset.tailNumber]) : '—';
    });
    let shown = workedCut(bounds);
    if (bounds && active !== 'combine') {
      const output = active === 'output';
      const keys = output ? ['response', 'output'] : ['input', 'image'];
      const gauges = keys.map((key, i) => ({...shown.gauges.find(g => g.key === key), key: i ? 'target' : 'source'}));
      const ellipses = model.ellipses.map(e => e.key === 'hardy' && output ? {...e, colorKey: 'output'} : e);
      shown = {...shown, gauges, ellipses, kind: output ? 'jinf' : 'j2', branches: []};
    }
    window.HardyScenes.render(scene, shown, {labels: false, drawingScale: .9,
      focus: active === 'combine' ? 'input' : 'source', onAngle: angle => setNative('angle', Math.round(angle))});
  }
  controls.forEach(control => control.addEventListener('input', () => setNative(control.dataset.tailControl, control.value)));
  tabs.forEach(button => button.addEventListener('click', () => {active = button.dataset.tailTab; render();}));
  panel.querySelector('#tail-example').addEventListener('click', () => {
    app.querySelector('[data-action="example"]').click();
    setNative('rho', 2);
    setNative('hardy', 1.85);
    setNative('image', 1.8);
    setNative('N', 12);
  });
  panel.querySelector('#tail-cut-start').addEventListener('click', () => {
    panel.querySelector('#tail-example').click();
    setNative('angle',135); setNative('amplitude',1); setNative('N',2);
    active='combine'; render();
    const target=panel.querySelector('.tail-grid'); target.scrollIntoView({block:'start'});
  });
  panel.querySelector('#tail-cut-next').addEventListener('click',()=>setNative('N',model.state.N+1));
  panel.querySelector('#tail-cut-previous').addEventListener('click',()=>setNative('N',model.state.N-1));
  panel.querySelector('#tail-balance').addEventListener('click', () => app.querySelector('[data-action="balance"]').click());
  panel.querySelector('#tail-split-angle').addEventListener('input', () => updateSplit(ceilings()));
  panel.querySelector('#tail-split-align').addEventListener('click', () => {
    const b = ceilings();
    if (!b) return;
    panel.querySelector('#tail-split-angle').value = Math.atan2(b.input, b.output) * 180 / Math.PI;
    updateSplit(b);
  });
  window.addEventListener('confocal-view-change', render);
  app.addEventListener('hardy:update', event => {model = event.detail.model; render();});
})();
