/* The transfer lesson owns the radii and controls. This plot reads that
   model and sends pointer selections through its native radius slider. */
(() => {
  'use strict';

  const app = document.querySelector('#hardy-app[data-kind="transfer"]');
  const explorer = app?.querySelector('#gap-explorer');
  const radiusControl = app?.querySelector('#hardy-hardy');
  const resultHeading = app?.querySelector('#hardy-results .hardy-result-heading');
  if (!explorer || !radiusControl || !resultHeading || !app.dataset.model) return;

  const plot = explorer.querySelector('.gap-explorer-plot');
  const content = plot.querySelector('[data-gap-plot]');
  const outputs = {
    current: explorer.querySelector('[data-gap-current]'),
    balanced: explorer.querySelector('[data-gap-balanced]'),
    factor: explorer.querySelector('[data-gap-factor]'),
    balancedFactor: explorer.querySelector('[data-gap-balanced-factor]')
  };
  const namespace = 'http://www.w3.org/2000/svg';
  const inputColour = 'var(--hardy-image)';
  const outputColour = 'var(--hardy-response)';
  let drawKey = '';
  let xLimits;
  let activePointer;

  function add(tag, attributes, text) {
    const element = document.createElementNS(namespace, tag);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    if (text !== undefined) element.textContent = text;
    content.append(element);
    return element;
  }

  function line(x1, y1, x2, y2, attributes) {
    add('line', { x1, y1, x2, y2, ...attributes });
  }

  function render() {
    const { radii, ratios } = JSON.parse(app.dataset.model);
    const { N, focus } = JSON.parse(app.dataset.state);
    const leg = focus === 'response' || focus === 'output' ? 'output' : 'input';
    const { s, r, rho } = radii;
    const { balancedRadius, qgap, qout, qstar } = ratios;
    const width = Math.round(plot.getBoundingClientRect().width);
    if (width < 180) return;

    const key = [s, r, rho, N, width, leg, window.ConfocalView.mode].join('/');
    if (drawKey === key) return;
    drawKey = key;

    for (const button of explorer.querySelectorAll('[data-gap-leg]')) {
      button.setAttribute('aria-pressed', String(button.dataset.gapLeg === leg));
    }
    for (const detail of explorer.querySelectorAll('[data-gap-detail]')) {
      detail.hidden = detail.dataset.gapDetail !== leg;
    }
    const regime = rho===1 ? 'segment' : Math.abs(qgap - qout) <= 8 * Number.EPSILON
      ? 'balanced' : qgap > qout ? 'input' : 'output';
    explorer.querySelector('[data-gap-strict]').hidden = regime === 'segment';
    for (const description of explorer.querySelectorAll('[data-gap-regime]')) {
      description.hidden = description.dataset.gapRegime !== regime;
    }
    for (const [key, numerator, denominator] of [['input', s, r], ['output', r, rho]]) {
      explorer.querySelector('[data-gap-division="' + key + '"]').textContent =
        '≈ ' + numerator.toFixed(3) + ' ÷ ' + denominator.toFixed(3) + ' ≈ ' + (numerator / denominator).toFixed(5);
    }

    const unit=window.ConfocalView.create({scale:1,compact:false});
    const [outerA,outerB]=unit.axes(rho);
    const view=window.ConfocalView.create({scale:Math.min(110/outerA,65/outerB),transitionRadius:rho,radii:[s,r,rho]});
    const geometry=explorer.querySelector('.gap-ellipses');
    geometry.dataset.leg=leg;
    for (const [boundary,parameter] of [['outer',rho],['hardy',r],['image',s]]) {
      const ellipse=geometry.querySelector('[data-gap-ellipse="'+boundary+'"]');
      const [a,b]=view.axes(parameter);
      ellipse.setAttribute('rx',a);
      ellipse.setAttribute('ry',b);
    }
    const foci=geometry.querySelector('[data-gap-foci]');
    foci.replaceChildren();
    window.ConfocalView.drawFocalGuide(foci,{cx:0,cy:0,focal:view.focal},'#ff6678');

    const height = width < 450 ? 210 : 245;
    const left = 46;
    const right = width - 18;
    const top = 23;
    const bottom = height - 37;
    const minRatio = s / rho;
    const x = value => left + (right - left) * (value - s) / (rho - s);
    const y = ratio => bottom - (bottom - top) * (ratio - minRatio) / (1 - minRatio);
    const fixedBounds = window.HardyMath.affineRadiusRanges(radii).r;
    xLimits = rho===1 ? null : {left,right,width,s,rho,fixedBounds};
    plot.setAttribute('viewBox', `0 0 ${width} ${height}`);
    plot.setAttribute('height', height);
    content.replaceChildren();

    if (rho===1) {
      add('text',{x:width/2,y:height/2,'text-anchor':'middle'},'Raise a radius to compare the two gaps.');
      for(const output of Object.values(outputs)) output.textContent='1';
      return;
    }
    const limits=fixedBounds.map(value=>(value-s)/(rho-s));
    // The continuous curves span the open mathematical interval. The visible
    // edge bands mark the tighter limits of the demonstration's slider.
    for (const [start, end] of [[0, limits[0]], [limits[1], 1]]) {
      add('rect', {
        x: left + (right - left) * start,
        width: (right - left) * (end - start),
        y: top,
        height: bottom - top,
        fill: 'var(--raised)'
      });
    }
    for (const ratio of [minRatio, (1 + minRatio) / 2, 1]) {
      line(left, y(ratio), right, y(ratio), { stroke: 'var(--line)' });
      add('text', { x: left - 7, y: y(ratio) + 4, 'text-anchor': 'end' }, ratio.toFixed(3));
    }
    add('text', { x: left, y: 13 }, 'Ratio');
    add('text', { x: left, y: bottom + 18, 'text-anchor': 'middle' }, s.toFixed(3));
    add('text', { x: right, y: bottom + 18, 'text-anchor': 'middle' }, rho.toFixed(3));
    add('text', { x: (left + right) / 2, y: height - 6, 'text-anchor': 'middle' }, 'Hardy radius');

    function curve(ratioAt, attributes) {
      const points = Array.from({ length: 81 }, (_, index) => s + (rho - s) * index / 80);
      // Include the exact crossing as a vertex of the maximum curve.
      points.push(balancedRadius);
      points.sort((a, b) => a - b);
      const coordinates = points.map(radius => `${x(radius)},${y(ratioAt(radius))}`).join(' ');
      add('polyline', { points: coordinates, fill: 'none', ...attributes });
    }

    const inputRatio = radius => s / radius;
    const outputRatio = radius => radius / rho;
    curve(radius => Math.max(inputRatio(radius), outputRatio(radius)), {
      stroke: 'var(--line)', 'stroke-width': 8, 'stroke-linejoin': 'round', 'data-gap-curve': 'maximum'
    });
    curve(inputRatio, { stroke: inputColour, 'stroke-width': leg === 'input' ? 3.5 : 1.8, 'data-gap-curve': 'input' });
    curve(outputRatio, {
      stroke: outputColour, 'stroke-width': leg === 'output' ? 3.5 : 1.8, 'stroke-dasharray': '6 3', 'data-gap-curve': 'output'
    });

    const balanceX = x(balancedRadius);
    const balancedRatio = Math.sqrt(minRatio);
    const balanceY = y(balancedRatio);
    line(x(r), top, x(r), bottom, { stroke: 'var(--ink)', 'stroke-dasharray': '3 4', opacity: 0.65 });
    add('circle', { cx: x(r), cy: y(qgap), r: leg === 'input' ? 6 : 4,
      stroke: inputColour, 'stroke-width': 2, fill: 'var(--panel)' });
    const side = leg === 'output' ? 11 : 8;
    add('rect', { x: x(r) - side / 2, y: y(qout) - side / 2, width: side, height: side,
      stroke: outputColour, 'stroke-width': 2, fill: 'var(--panel)' });
    add('path', {
      d: `M${balanceX} ${balanceY - 6} l6 6 -6 6 -6 -6 z`,
      fill: 'var(--hardy-output)',
      stroke: 'var(--panel)',
      'stroke-width': 1,
      'data-gap-marker': 'balance'
    });
    add('rect', {
      x: left, y: top, width: right - left, height: bottom - top,
      fill: 'transparent', 'data-gap-hit': ''
    });

    outputs.current.textContent = r.toFixed(5);
    outputs.balanced.textContent = balancedRadius.toFixed(5);
    outputs.factor.textContent = (qstar ** N).toPrecision(5);
    outputs.balancedFactor.textContent = (balancedRatio ** N).toPrecision(5);
  }

  function setRadius(event) {
    if (!xLimits) return;
    const bounds = plot.getBoundingClientRect();
    const position = (event.clientX - bounds.left) * xLimits.width / bounds.width;
    const fraction = (position - xLimits.left) / (xLimits.right - xLimits.left);
    const {s,rho,fixedBounds}=xLimits;
    const value=Math.min(fixedBounds[1],Math.max(fixedBounds[0],s+fraction*(rho-s)));
    const previous = radiusControl.value;
    radiusControl.value = value;
    if (radiusControl.value !== previous) {
      radiusControl.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  plot.addEventListener('pointerdown', event => {
    if (!xLimits || !event.target.hasAttribute('data-gap-hit') || event.button !== 0 || activePointer !== undefined) return;
    activePointer = event.pointerId;
    plot.setPointerCapture(activePointer);
    setRadius(event);
  });
  plot.addEventListener('pointermove', event => {
    if (event.pointerId === activePointer) setRadius(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    plot.addEventListener(type, event => {
      if (event.pointerId === activePointer) activePointer = undefined;
    });
  }

  explorer.querySelector('.gap-explorer-key').addEventListener('click', event => {
    const button = event.target.closest('[data-gap-leg]');
    if (!button) return;
    const key = button.dataset.gapLeg === 'input' ? 'image' : 'output';
    app.querySelector('[data-focus="' + key + '"]').click();
  });

  resultHeading.after(explorer);
  explorer.hidden = false;
  app.dataset.gapExplorerReady = 'true';
  new MutationObserver(render).observe(app, { attributes: true, attributeFilter: ['data-model', 'data-state'] });
  new ResizeObserver(render).observe(plot);
  window.addEventListener('confocal-view-change',render);
  render();
})();
