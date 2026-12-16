(() => {
  'use strict';
  const panel = document.getElementById('extension-proof');
  if (!panel) return;
  const radius = 1.5;
  const math = window.CoefficientMath;
  const shape = math.constants(radius).C2;
  panel.innerHTML = String.raw`
    <section class="ext-part">
      <h4>Approach one coefficient from two sides</h4>
      <p>Keep the outer ellipse fixed at \(R=1.50\). Take the same input as in the contour experiment, \(f(\omega)=\omega^2\). Its degree-two coefficient is \(2/3\) because \(x^2=\tfrac13P_0(x)+\tfrac23P_2(x)\). Try two polynomial approximants \(g_m^\pm=(1\pm2^{-m})f\). Each time \(m\) increases by one, both Hardy distances to \(f\) halve.</p>
      <div class="proof-sweep"><label for="ext-m">Approximation step \(m\) <output for="ext-m" id="ext-m-value"></output></label>
        <input id="ext-m" type="range" min="1" max="10" value="2" step="1"></div>
      <div class="ext-row">
        <figure class="ext-chart"><figcaption>The two coefficients on the real line</figcaption>
          <svg viewBox="0 0 360 128" role="img" aria-label="A fixed number line with both polynomial coefficients and the limiting value two thirds. The highlighted interval shrinks as the step increases.">
            <path d="M20 75H340" stroke="#967ba5"/><g fill="none" stroke="#967ba5"><path d="M20 71v8m80 -8v8m80 -8v8m80 -8v8m80 -8v8"/></g>
            <g fill="#dfcfe7" text-anchor="middle"><text x="20" y="103">0</text><text x="100" y="103">⅓</text><text x="180" y="103">⅔</text><text x="260" y="103">1</text><text x="340" y="103">4/3</text></g>
            <path d="M180 36V80" stroke="#ffd16e" stroke-dasharray="3 3"/>
            <text x="180" y="27" fill="#ffd16e" text-anchor="middle">limit  ⅔</text>
            <line id="ext-interval" y1="62" y2="62" stroke="#cdb0eb" stroke-width="5"/>
            <circle id="ext-minus-dot" cy="62" r="5" fill="#53dff1"/>
            <rect id="ext-plus-dot" y="57" width="10" height="10" fill="#f386ce"/>
          </svg>
          <div class="ext-legend"><span class="ext-cyan">● Lower approximant <b id="ext-minus"></b></span>
            <span class="ext-pink">■ Upper approximant <b id="ext-plus"></b></span></div>
        </figure>
        <div class="ext-ledger"><h5>What the Hardy distance guarantees</h5>
          <dl><div><dt>Outer Hardy distance \(\|g_m^\pm-f\|_{H^2(E_R)}\)</dt><dd id="ext-distance"></dd></div>
          <div><dt>Actual coefficient gap \(|a_2(g_m^\pm)-a_2(f)|\)</dt><dd id="ext-gap"></dd></div>
          <div><dt>Lemma 1.10 ceiling on that gap</dt><dd id="ext-gap-bound"></dd></div></dl>
          <div class="math-block">\(\displaystyle |a_2(g_m^\pm)-a_2(f)|\le 5 C_2(R)R^{-2}\|g_m^\pm-f\|_{H^2(E_R)}.\)</div>
        </div>
      </div>
      <details class="ext-reason"><summary>Why any Hardy approximation gives the same coefficient</summary>
        <p>By definition of \(H^2(E_R)\), every \(f\) in that space is the Hardy-norm limit of functions \(g_m\in A(E_R)\). Apply the estimate to a difference of two approximants for the same \(f\).</p>
        <div class="math-block">\(\displaystyle |a_n(g_m)-a_n(h_j)|\le (2n+1)C_2(R)R^{-n}\|g_m-h_j\|_{H^2(E_R)}.\)</div>
        <p>As \(m,j\to\infty\), the right side tends to zero. Taking the same sequence twice shows its coefficients are Cauchy. Taking two different sequences shows both give the same limit. Define \(a_n(f)\) by that limit. Passing to the limit preserves the bound.</p>
        <p>On each smaller closed ellipse the approximants converge uniformly to the canonical holomorphic representative of \(f\). This includes the segment \([-1,1]\), so their real-line Legendre integrals converge to the same \(a_n(f)\).</p>
      </details>
    </section>
    <section class="ext-part">
      <h4>Reconstruct on a smaller ellipse</h4>
      <p>Now take any input of unit Hardy norm on the fixed outer ellipse \(E_R\). Move the inner ellipse \(E_r\), then keep more Legendre terms. The outline of \(E_r\) shows where the error is controlled throughout its interior and up to its boundary. The red interval marks the limit at radius one. Its endpoints are the common foci in True scale.</p>
      <div class="ext-controls"><label for="ext-r">Inner target parameter \(r\) <output for="ext-r" id="ext-r-value"></output>
        <input id="ext-r" type="range" min="1.01" max="1.49" value="1.20" step="0.01"></label>
        <label for="ext-N">Terms kept \(N\) <output for="ext-N" id="ext-N-value"></output>
          <input id="ext-N" type="range" min="1" max="120" value="24" step="1"></label></div>
      <div class="ext-row"><figure class="ext-chart"><figcaption>Nested ellipses and their limiting interval</figcaption>
        <label>Ellipse view <select data-confocal-size><option value="illustration">Wider gaps</option><option value="1">True scale</option><option value="2">True scale · half size</option><option value="3">True scale · one-third size</option></select></label>
        <svg id="ext-confocal" viewBox="0 0 360 340" role="img" aria-label="Nested ellipse outlines and their marked real interval">
          <g transform="translate(180 170)">
            <ellipse id="ext-outer" fill="#cdb0eb" fill-opacity=".07" stroke="#cdb0eb" stroke-width="2"/>
            <ellipse id="ext-inner" fill="#ffd16e" fill-opacity=".08" stroke="#ffd16e" stroke-width="2"/>
            <g id="ext-foci"></g>
          </g>
        </svg>
        <div class="ext-legend"><span class="ext-lilac">Outer input \(R=1.50\)</span><span class="ext-amber">Inner target \(r=\)<b id="ext-inner-label"></b></span><span>Real interval \([-1,1]\)</span></div></figure>
        <div class="ext-ledger"><h5 id="ext-first"></h5>
          <dl><div><dt class="ext-lilac">Lemma 1.10 · coefficient factor \(R^{-N}\)</dt><dd id="ext-decay"></dd></div>
            <div><dt class="ext-amber">Lemma 1.6(a) · basis growth bound \(r^N\)</dt><dd id="ext-growth"></dd></div>
            <div><dt class="ext-mint">Their product \((r/R)^N\)</dt><dd id="ext-product"></dd></div></dl>
          <p id="ext-ratio"></p>
        </div></div>
      <p>Degrees \(0,\ldots,N-1\) are kept. Sum the bounds for every omitted degree, beginning at \(N\). Moving the target closer to the outer ellipse increases \(r/R\) and slows geometric decay.</p>
      <div class="ext-limit"><div class="math-block">\(\displaystyle \sup_{\overline{E_r}}|f-\mathcal P_N f|\le C_2(R)\sum_{n=N}^{\infty}(2n+1)(r/R)^n.\)</div>
        <p>Infinite tail upper bound for unit outer Hardy norm <strong id="ext-tail"></strong></p></div>
    </section>`;

  const byId = id => document.getElementById(id);
  const setText = (id, value) => { byId(id).textContent = value; };
  const format = value => (value !== 0 && (value < 0.001 || value >= 10000))
    ? value.toExponential(3) : Number(value.toPrecision(5)).toString();
  const outerInputNorm = Math.sqrt(radius ** 4 + 4 + radius ** -4) / 4;
  function showExtension() {
    const step = Number(byId('ext-m').value);
    const epsilon = 2 ** -step, lower = (1 - epsilon) * 2 / 3, upper = (1 + epsilon) * 2 / 3;
    byId('ext-m-value').value = step;
    const position = value => 20 + value * 240;
    const left = position(lower), right = position(upper);
    byId('ext-minus-dot').setAttribute('cx', left);
    byId('ext-plus-dot').setAttribute('x', right - 5);
    byId('ext-interval').setAttribute('x1', left);
    byId('ext-interval').setAttribute('x2', right);
    setText('ext-minus',format(lower));
    setText('ext-plus',format(upper));
    const distance = epsilon * outerInputNorm;
    setText('ext-distance',format(distance));
    setText('ext-gap',format(epsilon * 2 / 3));
    setText('ext-gap-bound',format(5 * shape * radius ** -2 * distance));
  }
  function drawEllipses(inner) {
    const [a,b]=window.ConfocalView.create({scale:1,mode:"1"}).axes(radius);
    const view=window.ConfocalView.create({scale:Math.min(157/a,115/b),radii:[inner,radius]});
    for (const [id,r] of [['ext-inner',inner],['ext-outer',radius]]) {
      const [rx,ry]=view.axes(r);
      byId(id).setAttribute('rx',rx);
      byId(id).setAttribute('ry',ry);
    }
    const foci=byId('ext-foci');
    foci.replaceChildren();
    window.ConfocalView.drawFocalGuide(foci,{cx:0,cy:0,focal:view.focal},'#ff6678');
  }
  function showRestriction() {
    const inner = Number(byId('ext-r').value), kept = Number(byId('ext-N').value);
    const ratio = inner / radius;
    byId('ext-r-value').value = inner.toFixed(2);
    byId('ext-N-value').value = kept;
    drawEllipses(inner);
    setText('ext-inner-label', inner.toFixed(2));
    setText('ext-first','First omitted degree N = ' + kept);
    setText('ext-decay', format(radius ** -kept));
    setText('ext-growth', format(inner ** kept));
    setText('ext-product', format(ratio ** kept));
    setText('ext-ratio', 'Each additional degree multiplies the geometric factor by ' + format(ratio) + '.');
    setText('ext-tail', format(shape * math.tailSeries(kept,ratio)));
  }
  window.addEventListener('confocal-view-change',showRestriction);
  panel.querySelector('[data-confocal-size]').value=String(window.ConfocalView.mode);
  byId('ext-m').addEventListener('input',showExtension);
  byId('ext-r').addEventListener('input',showRestriction);
  byId('ext-N').addEventListener('input',showRestriction);
  showExtension();
  showRestriction();
})();
