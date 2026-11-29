(() => {
  'use strict';
  const root = document.getElementById('pair-proof');
  const math = window.CoefficientMath;
  if (!root || !math) return;

  root.innerHTML = String.raw`
    <p>Index the retained waves by \(j=0,\ldots,L-1\). Wave \(j\) has frequency \(-k_j\) and amplitude \(c_j\) on the outer ellipse \(\partial E_R\).</p>
    <div class="pp-formula">\(\displaystyle k_j=n+1+2j,\quad c_j=\sigma_{n,k_j}R^{-k_j},\quad Q_{n,L}(\Gamma_R(\theta))=\sum_{j=0}^{L-1}c_j e^{-ik_j\theta}.\)</div>
    <div class="pp-controls">
      <label>Outer radius \(R\) <output id="pp-radius-out" for="pp-radius"></output><input id="pp-radius" type="range" min="1.15" max="2.5" step=".01" value="1.50"></label>
      <label>Degree \(n\)<select id="pp-degree"><option>0</option><option>1</option><option selected>2</option><option>3</option><option>4</option></select></label>
      <label>Retained waves \(L\)<select id="pp-count"><option>1</option><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label>
    </div>
    <div class="pp-grid">
      <div class="pp-figure">
        <h4>Choose a pair</h4>
        <p>Multiply a row wave by the conjugate of a column wave. Each cell shows the mean geometric factor for those two mode indices.</p>
        <div id="pp-matrix"></div>
        <p class="pp-key"><b class="pp-pos">A</b> same frequency · <b class="pp-neg">−¼</b> neighbours · <b>0</b> farther apart</p>
        <div class="pp-formula">\(\displaystyle W(\theta)=|\Gamma'_R(\theta)|^2=A-\tfrac14e^{2i\theta}-\tfrac14e^{-2i\theta},\quad A=\tfrac{R^2+R^{-2}}4.\)</div>
      </div>
      <div class="pp-figure">
        <h4>Follow the selected pair for one turn</h4>
        <p id="pp-frequencies"></p>
        <div class="pp-formula">\(\displaystyle g_{jh}(\theta)=c_jc_h\,W(\theta)e^{i(k_h-k_j)\theta}.\)</div>
        <svg id="pp-trace" viewBox="0 0 360 150" role="img" aria-label="Real and imaginary contributions over one full turn, with the selected angle and the real full-turn mean"></svg>
        <p class="pp-key"><span class="pp-re">━ Real</span> <span class="pp-im">━ Imaginary</span> <span class="pp-mean">┄ Real mean</span></p>
        <label class="pp-angle">Boundary angle <output id="pp-angle-out" for="pp-angle"></output><input id="pp-angle" type="range" min="0" max="360" step="1" value="45"></label>
        <p id="pp-local" class="pp-numbers"></p>
      </div>
    </div>
    <div class="pp-figure pp-track">
      <h4>Which oscillation becomes constant?</h4>
      <p>Let \(d=k_h-k_j\). The three terms of \(W\) shift the pair to frequencies \(d\), \(d+2\) and \(d-2\). A full turn keeps exactly a zero frequency.</p>
      <div class="pp-shifts" id="pp-shifts"></div>
      <div class="pp-formula">\(\displaystyle \frac1{2\pi}\int_0^{2\pi} e^{ib\theta}\,d\theta=\begin{cases}1& b=0,\\0& b\in\mathbb Z\setminus\{0\}.\end{cases}\)</div>
      <p id="pp-mean-value" class="pp-numbers" aria-live="polite"></p>
    </div>
    <div class="pp-grid">
      <div class="pp-figure">
        <h4>Add the retained cells</h4>
        <p>Each diagonal cell contributes \(Ac_j^2\). Both orders of each neighbouring pair contribute \(-c_jc_{j+1}/4\) apiece.</p>
        <div class="pp-formula">\(\displaystyle q_L=\underbrace{A\sum_{j=0}^{L-1}c_j^2}_{D_L}-\underbrace{\frac12\sum_{j=0}^{L-2}c_jc_{j+1}}_{C_L}.\)</div>
        <p id="pp-sums" class="pp-numbers"></p>
      </div>
      <div class="pp-figure">
        <h4>Bound the infinite sum</h4>
        <p>Absolute convergence allows all pairs to be summed. Every \(c_j\) is nonnegative, so dropping the subtracted neighbours gives an upper bound. Use \(\sigma_{n,k_j}\le 2\) in each diagonal square.</p>
        <div class="pp-formula">\(\displaystyle q_{n,R}\le 4A R^{-2(n+1)}\sum_{j=0}^{\infty}(R^{-4})^j=C_2(R)^2 R^{-2n}.\)</div>
        <p>Two extra powers in the frequency become four in the squared amplitude. The strip splits this upper bound into its first \(L\) terms and everything after them.</p>
        <div id="pp-majorant" role="img"></div>
        <p id="pp-bound" class="pp-numbers"></p>
      </div>
    </div>`;

  const get = name => document.getElementById('pp-' + name);
  const format = x => {
    if (Math.abs(x) < 1e-300) return '0';
    return Math.abs(x) < .0001 ? x.toExponential(3) : Number(x.toPrecision(4)).toString();
  };
  const turns = 2 * Math.PI;
  let row = 0, col = 1;
  let terms, radius, degree, A, energy;
  function pairData() {
    const first = terms[row], second = terms[col];
    const d = second.k - first.k;
    const product = first.amplitude * second.amplitude;
    const mean = product * (d === 0 ? A : Math.abs(d) === 2 ? -.25 : 0);
    return {first, second, d, product, mean};
  }
  function sample(theta, pair) {
    const magnitude = pair.product * (A - .5 * Math.cos(2 * theta));
    return [magnitude * Math.cos(pair.d * theta), magnitude * Math.sin(pair.d * theta)];
  }
  function buildMatrix() {
    const cells = terms.map((first, j) => '<tr><th scope="row">' + first.k + '</th>' +
      terms.map((second, h) => {
        const distance = Math.abs(j - h);
        const mark = distance === 0 ? 'A' : distance === 1 ? '−¼' : '0';
        const kind = distance === 0 ? 'diag' : distance === 1 ? 'near' : 'zero';
        return '<td><button type="button" data-row="' + j + '" data-col="' + h + '" class="' + kind +
          '" aria-label="Row mode index ' + first.k + ', column mode index ' + second.k + ', mean factor ' + mark + '">' + mark + '</button></td>';
      }).join('') + '</tr>').join('');
    get('matrix').innerHTML = '<table><caption>Row index kⱼ · column index kₕ</caption><thead><tr><th scope="col">kⱼ ∖ kₕ</th>' +
      terms.map(term => '<th scope="col">' + term.k + '</th>').join('') + '</tr></thead><tbody>' + cells + '</tbody></table>';
  }
  function drawTrace(pair) {
    const left = 55, width = 290, centre = 68, spread = 51;
    const peak = pair.product * (A + .5);
    const x = theta => left + theta / turns * width;
    const y = value => centre - spread * value / peak;
    const lines = [[], []];
    for (let i = 0; i <= 256; i++) {
      const theta = i * turns / 256;
      sample(theta, pair).forEach((value, component) => lines[component].push(
        (i ? 'L' : 'M') + x(theta).toFixed(2) + ',' + y(value).toFixed(2)));
    }
    get('trace').innerHTML =
      '<g class="pp-guides"><path d="M55 12V123 M55 68H345"/></g>' +
      '<g class="pp-ticks"><text x="50" y="20" text-anchor="end">' + format(peak) + '</text><text x="50" y="72" text-anchor="end">0</text>' +
      '<text x="50" y="122" text-anchor="end">−' + format(peak) + '</text><text x="55" y="142">0</text><text x="345" y="142" text-anchor="end">2π</text></g>' +
      '<path class="pp-mean-stroke" d="M55 ' + y(pair.mean) + 'H345"/>' +
      '<path class="pp-im-stroke" d="' + lines[1].join(' ') + '"/><path class="pp-re-stroke" d="' + lines[0].join(' ') + '"/>' +
      '<path id="pp-cross" class="pp-cross"/><circle id="pp-im-dot" class="pp-im-dot" r="4"/><circle id="pp-re-dot" class="pp-re-dot" r="4"/>';
  }
  function movePoint() {
    const pair = pairData();
    const deg = Number(get('angle').value);
    const theta = deg * Math.PI / 180;
    const [real, imaginary] = sample(theta, pair);
    const x = 55 + 290 * deg / 360;
    const peak = pair.product * (A + .5);
    get('angle-out').value = deg + '°';
    get('cross').setAttribute('d', 'M' + x + ' 12V123');
    [real, imaginary].forEach((value, component) => {
      const dot = get(component === 0 ? 're-dot' : 'im-dot');
      dot.setAttribute('cx', x);
      dot.setAttribute('cy', 68 - 51 * value / peak);
    });
    const shown = value => format(Math.abs(value) < 1e-12 * peak ? 0 : value);
    get('local').textContent = 'At ' + deg + '° · real ' + shown(real) + ' · imaginary ' + shown(imaginary) + '.';
  }
  function inspect() {
    const pair = pairData();
    get('matrix').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed',
      Number(button.dataset.row) === row && Number(button.dataset.col) === col ? 'true' : 'false'));
    get('frequencies').textContent = 'Waves of frequency −' + pair.first.k + ' and −' + pair.second.k + ' have amplitudes ' +
      format(pair.first.amplitude) + ' and ' + format(pair.second.amplitude) + '. Their product is ' + format(pair.product) + '.';
    get('shifts').innerHTML = [0, 2, -2].map(shift => {
      const b = pair.d + shift;
      const label = shift === 0 ? 'd' : shift === 2 ? 'd + 2' : 'd − 2';
      return '<div class="' + (b === 0 ? 'pp-survives' : '') + '"><strong>' + label + ' = ' + b +
        '</strong><span>' + (b === 0 ? 'Constant · keep ' + (shift === 0 ? 'A' : '−¼') : Math.abs(b) +
        (Math.abs(b) === 1 ? ' turn' : ' turns') + ' · mean 0') + '</span></div>';
    }).join('');
    const factor = pair.d === 0 ? 'A ≈ ' + format(A) : Math.abs(pair.d) === 2 ? '−¼' : '0';
    get('mean-value').textContent = 'Difference ' + pair.d + ' · mean geometric factor ' + factor +
      ' · mean of this weighted pair ' + (pair.mean === 0 ? '= 0' : '≈ ' + format(pair.mean)) + '.';
    drawTrace(pair);
    movePoint();
  }
  function render() {
    degree = Number(get('degree').value);
    radius = Number(get('radius').value);
    const count = Number(get('count').value);
    const previousLength = terms && terms.length;
    const firstFrequency = terms && terms[0].k;
    terms = math.qTerms(degree, radius, count);
    A = (radius ** 2 + radius ** -2) / 4;
    energy = math.qEnergy(degree, radius, count);
    get('radius-out').value = radius.toFixed(2);
    row = Math.min(row, count - 1); col = Math.min(col, count - 1);
    if (previousLength !== count || firstFrequency !== terms[0].k) buildMatrix();
    inspect();
    get('sums').textContent = 'Retained energy ≈ ' + format(energy.diagonal) + ' − ' + format(energy.neighbour) +
      ' ≈ ' + format(energy.approx) + '.';
    const ratio = radius ** -4, tail = ratio ** count;
    const strip = get('majorant');
    strip.innerHTML = Array.from({length: count}, (_, j) =>
      '<span style="width:' + (100 * (1 - ratio) * ratio ** j) + '%" title="Majorant term ' + (j + 1) + '"></span>').join('') +
      '<span class="pp-rest" style="width:' + (100 * tail) + '%" title="Remaining majorant tail"></span>';
    strip.setAttribute('aria-label','Split of the infinite geometric bound. First ' + count + ' terms occupy ' +
      format(100 * (1 - tail)) + ' percent. The striped tail occupies ' + format(100 * tail) + ' percent.');
    get('bound').textContent = 'Ratio ≈ ' + format(ratio) + ' · full energy ceiling ≈ ' + format(energy.upper) +
      ' · striped remainder of this ceiling ≈ ' + format(energy.upper * tail) + '.';
  }
  get('matrix').addEventListener('click', event => {
    const button = event.target.closest('button[data-row]');
    if (!button) return;
    row = Number(button.dataset.row); col = Number(button.dataset.col);
    inspect();
  });
  get('radius').addEventListener('input', render);
  get('degree').addEventListener('change', render);
  get('count').addEventListener('change', render);
  get('angle').addEventListener('input', movePoint);
  render();
})();
