/* The contour and energy plots share the same angular quadrature and endpoint. */
(() => {
  'use strict';
  const root = document.getElementById('het-proof');
  const nav = root.querySelector('.het-proof-nav');
  const tabs = [...nav.querySelectorAll('button')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  function select(i) {
    tabs.forEach((tab, j) => {
      tab.setAttribute('aria-selected', String(i === j));
      tab.tabIndex = i === j ? 0 : -1;
      panels[j].hidden = i !== j;
    });
  }
  function followHash() {
    const i = panels.findIndex(panel => '#' + panel.id === location.hash);
    if (i >= 0) select(i);
  }
  tabs.forEach((tab, i) => {
    tab.setAttribute('role', 'tab');
    panels[i].setAttribute('role', 'tabpanel');
    panels[i].tabIndex = 0;
    tab.addEventListener('click', () => {
      select(i);
      history.replaceState(null, '', '#' + panels[i].id);
    });
    tab.addEventListener('keydown', event => {
      const target = {ArrowLeft:(i + 2) % 3, ArrowRight:(i + 1) % 3, Home:0, End:2}[event.key];
      if (target === undefined) return;
      event.preventDefault();
      tabs[target].focus();
      tabs[target].click();
    });
  });
  nav.setAttribute('role', 'tablist');
  nav.hidden = false;
  select(0);
  followHash();
  window.addEventListener('hashchange', followHash);

  const M = window.CoefficientMath, plot = window.d3;
  const radius = 1.5, degree = 2, steps = 720;
  const gold = '#ffd16e', cyan = '#5de5ef', pink = '#fa8acf', muted = '#917a9e';
  const format = value => Math.abs(value) < 1e-12 ? '0' : Number(value.toPrecision(5)).toString();
  const samples = Array.from({length:steps + 1}, (_, i) => {
    const theta = M.TAU * i / steps;
    const w = M.gamma(radius, theta);
    const f = M.example('square', w);
    const g = M.mul(M.Qintegral(degree, w, 96), M.tangent(radius, theta));
    const fg = M.mul(f, g);
    return {angle: 360 * i / steps, real:5 * fg.im, imag:-5 * fg.re, F:M.abs2(f), K:M.abs2(g)};
  });
  const keys = ['real','imag','F','K'];
  const sums = [{angle:0, real:0, imag:0, F:0, K:0}];
  for (let i = 1; i <= steps; i++) {
    const next = {angle:samples[i].angle};
    for (const key of keys) next[key] = sums[i-1][key] + (samples[i-1][key] + samples[i][key]) / (2 * steps);
    sums.push(next);
  }
  function trace(svg, points, line, color, width) {
    return svg.append('path').datum(points).attr('d',line).attr('fill','none')
      .attr('stroke',color).attr('stroke-width',width).attr('stroke-linejoin','round');
  }
  function segment(svg, x1, y1, x2, y2, stroke, dash='') {
    return svg.append('line').attr('x1',x1).attr('y1',y1).attr('x2',x2).attr('y2',y2)
      .attr('stroke',stroke).attr('stroke-dasharray',dash);
  }
  function note(svg, x, y, text, fill, anchor='start') {
    return svg.append('text').attr('x',x).attr('y',y).attr('fill',fill)
      .attr('text-anchor',anchor).text(text);
  }
  const pathSvg = plot.select('#cs-path');
  const [left, right] = plot.extent(sums, d => d.real);
  const [bottom, top] = plot.extent(sums, d => d.imag);
  const scale = Math.min(268 / (right - left), 132 / (top - bottom));
  const x = v => 166 + scale * (v - (left + right) / 2);
  const y = v => 103 - scale * (v - (top + bottom) / 2);
  const line = plot.line().x(d => x(d.real)).y(d => y(d.imag));
  segment(pathSvg, 13, y(0), 344, y(0), muted);
  segment(pathSvg, x(0), 18, x(0), 178, muted);
  note(pathSvg, 344, y(0) - 6, 'Re', '#d6c6df','end');
  note(pathSvg, x(0) + 6, 20, 'Im', '#d6c6df');
  trace(pathSvg, sums, line, '#755875', 1.5);
  const displacement = segment(pathSvg,x(0),y(0),x(0),y(0),gold,'4 4');
  const currentPath = trace(pathSvg, [], line, gold, 3);
  pathSvg.append('circle').attr('cx',x(0)).attr('cy',y(0)).attr('r',3).attr('fill','#fff');
  const tip = pathSvg.append('circle').attr('r',4.5).attr('fill',gold).attr('stroke','#21102c').attr('stroke-width',1.6);

  const svg = plot.select('#cs-energies');
  const ax = plot.scaleLinear([0,360],[16,340]);
  const tracks = [{key:'F',base:83,color:cyan,name:'Input  |f|²'},
    {key:'K',base:163,color:pink,name:'Kernel  |Q₂ Γ′|²'}].map(track => {
    const yy = plot.scaleLinear([0,plot.max(samples,d=>d[track.key])],[track.base,track.base-43]);
    const ridge = plot.line().x(d=>ax(d.angle)).y(d=>yy(d[track.key]));
    const area = plot.area().x(d=>ax(d.angle)).y0(track.base).y1(d=>yy(d[track.key]));
    note(svg,16,track.base-52,track.name,track.color);
    segment(svg,16,track.base,340,track.base,muted);
    const fill = svg.append('path').attr('fill',track.color).attr('fill-opacity',0.23);
    trace(svg,samples,ridge,track.color,2.3);
    const dot = svg.append('circle').attr('r',4).attr('fill',track.color);
    return {...track, yy, area, fill, dot};
  });
  for (const angle of [0,180,360]) note(svg,ax(angle),185,angle+'°','#d6c6df',angle===0?'start':angle===360?'end':'middle');
  const crosshair = segment(svg,0,32,0,164,gold,'3 4');
  const slider = document.getElementById('cs-angle');
  const presets = [...root.querySelectorAll('[data-cs-angle]')];
  function showAngle() {
    const angle = Number(slider.value), i = Math.round(angle * steps / 360);
    const sum = sums[i], value = samples[i];
    document.getElementById('cs-angle-out').value = angle + '°';
    for (const button of presets) button.setAttribute('aria-pressed',String(angle===Number(button.dataset.csAngle)));
    currentPath.datum(sums.slice(0,i+1)).attr('d',line);
    displacement.attr('x2',x(sum.real)).attr('y2',y(sum.imag));
    tip.attr('cx',x(sum.real)).attr('cy',y(sum.imag));
    crosshair.attr('x1',ax(angle)).attr('x2',ax(angle));
    for (const track of tracks) {
      track.fill.datum(samples.slice(0,i+1)).attr('d',track.area);
      track.dot.attr('cx',ax(angle)).attr('cy',track.yy(value[track.key]));
    }
    const squared = sum.real**2 + sum.imag**2;
    document.getElementById('cs-compare').textContent = format(squared) + '  ≤  25 × ' + format(sum.F) + ' × ' + format(sum.K) + '  ≈  ' + format(25*sum.F*sum.K);
    const imag = Math.abs(sum.imag)<1e-12 ? '' : (sum.imag<0?' − ':' + ') + format(Math.abs(sum.imag)) + 'i';
    document.getElementById('cs-values').textContent = 'Accumulated coefficient ≈ ' + format(sum.real) + imag + (angle===360?'  ·  One complete contour.':'');
  }
  slider.addEventListener('input',showAngle);
  for (const button of presets) button.addEventListener('click', () => { slider.value=button.dataset.csAngle; showAngle(); });
  showAngle();
})();
