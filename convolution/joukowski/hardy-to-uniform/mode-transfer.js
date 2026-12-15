/* The measured example drives the same sliders, polynomial and probes as the diagram. */
(() => {
  'use strict';
  const root = document.querySelector('#hardy-app');
  const panel = root.querySelector('#mode-transfer');
  const maths = window.HardyMath;
  const field = name => panel.querySelector('[data-read="' + name + '"]');
  const action = name => panel.querySelector('[data-measure="' + name + '"]');
  const number = value => Number(value.toPrecision(4)).toString();

  function change(key, value) {
    const input = root.querySelector('#hardy-' + key);
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
  }

  action('example').addEventListener('click', () => {
    change('family','packet');
    for (const [key,value] of Object.entries({R:2, r:1.25, N:2, angle:120, amplitude:1})) change(key,value);
    root.querySelector('[data-embedding-part="tail"]').click();
  });
  for (const [name, step] of [['keep',1],['return',-1]]) {
    action(name).addEventListener('click', () => change('N',Number(root.querySelector('#hardy-N').value) + step));
  }
  // Both preset radii lie inside the worked example's outer R = 2.
  action('radius').addEventListener('click', () => {
    change('R',2);
    change('r',1.60);
  });

  root.addEventListener('hardy:update', ({detail:{state,model}}) => {
    const {N,r,R} = state;
    const {q} = model.ratios;
    const count = model.coefficients.length;
    action('keep').disabled = N >= count;
    action('return').disabled = N === 0;
    action('keep').textContent = N<count ? 'Keep degree ' + N : 'All degrees retained';
    action('return').textContent = N>0 ? 'Return degree ' + (N-1) + ' to the tail' : 'Return a degree to the tail';
    action('radius').disabled = Math.abs(R-2)<1e-8 && Math.abs(r-1.60)<1e-8;
    field('energy').textContent = number(model.sourceNorm**2);
    field('prefix').textContent = number(model.parts.prefix);
    field('tail').textContent = number(model.parts.tail);
    field('radii').textContent = 'R = ' + number(R) + ', r = ' + number(r) + ', q = ' + number(q) + ', N = ' + N;
    if (N>=count) {
      field('next').textContent = 'All nine slots are retained. The example residual is zero. The operator tail estimate still covers all unit-norm inputs.';
      return;
    }
    const term = model.coefficients.slice(0,N+1).map((z,n) => n===N ? z : [0,0]);
    const [re,im] = maths.evaluate(term, maths.gamma(r,model.gauges[1].angle));
    const vector = number(re) + (im<0 ? ' − ' : ' + ') + number(Math.abs(im)) + 'i';
    const budget = (2*N+1)*q**N;
    field('next').textContent = 'Keeping degree ' + N + ' adds ' + vector +
      ' to the retained value and subtracts it from the residual at this inner probe. The scalar sum transfers ' +
      number(budget) + ' from the tail to the retained budget before multiplication by the common factor.';
  });
})();
