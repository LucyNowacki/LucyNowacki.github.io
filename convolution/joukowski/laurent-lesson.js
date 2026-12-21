/* Guided view of legEDMD:subsec-joukowski-legendre-laurent only.
 * Source: convergence_legendre_EDMD.tex, lemma-1-1 and its proof.
 * A is identically 1 here. Numerical checks are floating-point diagnostics.
 */
(() => {
  'use strict';
  const T = String.raw;
  const tex = value => T`\(${value}\)`;
  const display = value => T`\[${value}\]`;
  const fmt = (x, digits = 6) => Math.abs(x) < 1e-12 ? '0' : Number(x.toPrecision(digits)).toString();
  const signed = x => x > 0 ? `+${x}` : String(x);
  const complex = z => `${fmt(z.re)} ${z.im < -1e-12 ? '−' : '+'} ${fmt(Math.abs(z.im))}i`;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const fraction = (weight, n) => {
    const den = 4 ** n, num = Math.round(weight * den), g = gcd(num, den);
    return den / g === 1 ? String(num / g) : T`\frac{${num / g}}{${den / g}}`;
  };
  const colour = m => m > 0 ? 'var(--positive)' : m < 0 ? 'var(--negative)' : 'var(--degree)';
  const text = (x, y, label, extra = '') => `<text x="${x}" y="${y}" ${extra}>${label}</text>`;
  const line = (x, y, xx, yy, extra = '') => `<line x1="${x}" y1="${y}" x2="${xx}" y2="${yy}" ${extra}/>`;
  const dot = (x, y, radius, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" ${extra}/>`;

  window.createLaurentLesson = function createLaurentLesson({ host, M, typeset, onChange }) {
    if (!host || !M) throw new Error('The Laurent lesson needs its host and mathematics engine.');
    let activeStep = 0, lastState = null, mathKey = '', optionDegree = -1, swapped = false, resizeFrame = 0;
    let destroyed = false;
    const $ = id => host.querySelector(`#${id}`);
    const handlers = [];
    const listen = (el, event, handler) => { el.addEventListener(event, handler); handlers.push([el, event, handler]); };
    const labels = ['Circle to ellipse', 'Extract one degree', 'Read the finite packet', 'Swap the preimages'];

    host.innerHTML = `
      <nav class="ll-nav" aria-label="Steps in the Laurent expansion">
        ${labels.map((label, i) => `<button type="button" id="ll-step-button-${i}" data-ll-step="${i}" aria-controls="ll-step-${i}" aria-pressed="${i === 0}"><span class="ll-step-number">${i + 1}</span> ${label}</button>`).join('')}
      </nav>
      <div class="ll-toolbar">
        <label for="ll-term-select">Inspect term ${tex(T`j`)} <select id="ll-term-select"></select></label>
        <div class="ll-presets" aria-label="Example degrees">
          <span>Try a degree</span>
          <button type="button" data-ll-degree="0">0</button><button type="button" data-ll-degree="2">2</button><button type="button" data-ll-degree="3">3</button><button type="button" data-ll-degree="6">6</button>
        </div>
      </div>

      <section class="ll-step card" id="ll-step-0" aria-labelledby="ll-heading-0">
        <h3 id="ll-heading-0">1. Two circle points, one ellipse point</h3>
        <p>Move the angle: the segment joining the outer point to its reciprocal has a midpoint on the ellipse. That midpoint is the input at which the Legendre polynomial is evaluated.</p>
        <a class="narrated-film-link" href="../laurent-film/circle-to-ellipse.html?v=66f6a401dd25"><span aria-hidden="true">▶</span> Watch this step with narration</a>
        <div class="ll-two">
          <figure class="ll-figure"><svg id="ll-circle-plot" role="img" aria-labelledby="ll-circle-title"></svg><figcaption>${tex(T`z=\varrho e^{it},\qquad z^{-1}=\varrho^{-1}e^{-it}`)}</figcaption></figure>
          <figure class="ll-figure"><label>Ellipse view <select data-confocal-size><option value="illustration">Short interval</option><option value="1">True scale</option><option value="2">True scale · half size</option><option value="3">True scale · one-third size</option></select></label><svg id="ll-ellipse-plot" role="img" aria-labelledby="ll-ellipse-title"></svg><figcaption>${tex(T`\omega=\mathit{Jouk}(z)=\mathit{Jouk}(z^{-1})=\tfrac12(z+z^{-1})`)}</figcaption></figure>
        </div>
        <p>For the cubic term ${tex(T`\tfrac{5}{16}z^3`)}, the Laurent coefficient is ${tex(T`5/16`)}. On a circle of fixed radius the same term is ${tex(T`\underbrace{\tfrac{5}{16}\varrho^3}_{\text{Fourier coefficient}}\,\underbrace{e^{3it}}_{\text{Fourier mode}}`)}. Its arrow makes three turns as the circle point makes one.</p>
        <div class="legend"><span class="positive-key">Outer point</span><span class="negative-key">Reciprocal point</span><span class="selected-key">Their midpoint / ellipse input</span></div>
        <p class="numeric" id="ll-map-value"></p>
        <p class="hint" id="ll-map-note"></p>
        <details class="ll-proof"><summary>Why the circle becomes this ellipse</summary>
          <div class="math-block">${display(T`\mathit{Jouk}(\varrho e^{it})=\frac{\varrho+\varrho^{-1}}2\cos t+i\frac{\varrho-\varrho^{-1}}2\sin t`)}</div>
          <p>In True scale the real and imaginary axes use the same scale. For ${tex(T`\varrho>1`)}, the two coefficients above are the semiaxes of the Bernstein ellipse. At ${tex(T`\varrho=1`)}, the image is the limiting segment ${tex(T`[-1,1]`)}. The identity ${tex(T`\mathit{Jouk}(z)=\mathit{Jouk}(z^{-1})`)} holds for every ${tex(T`z\ne0`)}. At ${tex(T`\omega=\pm1`)}, the two preimages coincide.</p>
        </details>
      </section>

      <section class="ll-step card" id="ll-step-1" aria-labelledby="ll-heading-1" hidden>
        <h3 id="ll-heading-1">2. A diagonal selects the generating degree</h3>
        <p>Fix a point ${tex(T`\omega=\mathit{Jouk}(z)`)} on the ellipse boundary. In the generating function, ${tex(T`s`)} is an independent variable. Its exponent picks the Legendre degree. The coefficient beside ${tex(T`s^2`)} is ${tex(T`P_2(\omega)`)}. Moving the boundary point changes that value while the exponent stays two.</p>
        <div class="math-block ll-formula">${display(T`\begin{aligned}G(\omega,s)&=(1-2\omega s+s^2)^{-1/2}\\&=1+\omega s+\underbrace{\tfrac{3\omega^2-1}{2}}_{P_2(\omega)}s^2+\cdots.\end{aligned}`)}</div>
        <p>Take ${tex(T`s^2z^2`)} from the first factor and ${tex(T`sz^{-1}`)} from the second, with their respective coefficients. Their product has ${tex(T`s^3 z`)}. It supplies frequency one to degree three. The highlighted diagonal collects all pairs for the chosen degree.</p>
        <a class="narrated-film-link" href="../laurent-film/extract-one-degree.html?v=2bc343c3ef99"><span aria-hidden="true">▶</span> Watch this step with narration</a>
        <button type="button" id="ll-open-convolutions">Explore the convolution that builds this diagonal →</button>
        <div class="ll-correspondence-slot" id="ll-match-1"></div>
        <details class="ll-proof"><summary>Why does the exponent give Pascal’s middle entries?</summary>
          <p>Each factor has the form ${tex(T`F(u)=(1-u)^{-1/2}`)}. Its square is the geometric series. If ${tex(T`F(u)=1+au+bu^2+\cdots`)}, squaring and comparing the coefficients of ${tex(T`u`)} and ${tex(T`u^2`)} forces ${tex(T`2a=1`)} and ${tex(T`2b+a^2=1`)}. This gives the first two nonconstant coefficients ${tex(T`a=1/2,\ b=3/8`)} of the binomial series.</p>
          <div class="math-block">${display(T`2(1-u)F'(u)=F(u)\quad\Longrightarrow\quad\alpha_0=1,\quad\alpha_{\ell+1}=\frac{2\ell+1}{2\ell+2}\alpha_\ell.`)}</div>
          <p>The middle entry of row ${tex(T`2\ell`)} in Pascal’s triangle, divided by the row sum, is ${tex(T`4^{-\ell}\binom{2\ell}{\ell}`)}. These numbers start at one and obey the same recurrence, so they give precisely the required coefficients. The ellipse enters through the two substitutions ${tex(T`u=sz`)} and ${tex(T`u=s/z`)}.</p>
        </details>
        <details class="ll-proof"><summary>Inspect the two generating factors and their frequency lines</summary>
        <div class="math-block ll-formula">${display(T`1-2\mathit{Jouk}(z)s+s^2=(1-sz)(1-sz^{-1})`)}</div>
        <div class="ll-two">
          <figure class="ll-figure"><svg id="ll-lattice-plot" role="group" aria-labelledby="ll-lattice-title"></svg><figcaption>The solid diagonal fixes the degree. Select a coloured point to follow its frequency on the dashed line.</figcaption></figure>
          <div>
            <div class="math-block ll-formula">${display(T`\begin{aligned}(1-sz)^{-1/2}&=\sum_{p\ge0}\alpha_p s^p z^p,\\(1-sz^{-1})^{-1/2}&=\sum_{q\ge0}\alpha_q s^q z^{-q}.\end{aligned}`)}</div>
            <div class="math-block ll-formula" id="ll-selected-factor"></div>
            <p class="hint">We label the diagonal by ${tex(T`q=j`)} and ${tex(T`p=n-j`)}, so its frequency is ${tex(T`m=p-q=n-2j`)}. The thesis arrives at this ordering by reindexing its first coefficient sum.</p>
          </div>
        </div>
        <div class="math-block ll-formula" id="ll-extraction"></div></details>
        <details class="ll-proof"><summary>Convergence and the square-root branches in this derivation</summary>
          <p>Fix ${tex(T`z\ne0`)} and choose ${tex(T`|s|<\min\{|z|,|z|^{-1}\}`)}. Both binomial series then converge absolutely. Every square-root branch is analytic near ${tex(T`s=0`)} and equals ${tex(T`1`)} there.</p>
          <div class="math-block">${display(T`\begin{aligned}\sum_{n\ge0}P_n(\mathit{Jouk}(z))s^n&=(1-sz)^{-1/2}(1-sz^{-1})^{-1/2}\\&=\sum_{p,q\ge0}\alpha_p\alpha_q s^{p+q}z^{p-q}.\end{aligned}`)}</div>
          <p>Compare the coefficients of ${tex(T`s^n`)}. Only the ${tex(T`n+1`)} pairs with ${tex(T`p+q=n`)} contribute. The resulting Laurent identity is finite and valid for every ${tex(T`z\ne0`)}, so this restriction on ${tex(T`s`)} belongs to the derivation.</p>
        </details>
      </section>

      <section class="ll-step card" id="ll-step-2" aria-labelledby="ll-heading-2" hidden>
        <h3 id="ll-heading-2">3. One polynomial becomes a finite packet</h3>
        <p>The same entry determines both the coefficient and the power of the selected term. Change the radius to vary its length, or rotate the angle to turn its arrow.</p>
        <a class="narrated-film-link" href="../laurent-film/finite-packet.html?v=93e1f8e85543"><span aria-hidden="true">▶</span> Watch this step with narration</a>
        <div class="ll-correspondence-slot" id="ll-match-2"></div>
        <details class="ll-proof"><summary>Inspect the weights and check the sum</summary>
        <figure class="ll-figure"><svg id="ll-weights-plot" role="img" aria-labelledby="ll-weights-title"></svg><figcaption id="ll-support-note"></figcaption></figure>
        <div class="ll-support" id="ll-support-controls" aria-label="Select a Laurent frequency"></div>
        <div class="math-block ll-formula">${display(T`\alpha_\ell=\binom{2\ell}{\ell}4^{-\ell},\qquad \alpha_{n,j}=\alpha_j\alpha_{n-j}=\alpha_{n,n-j}>0`)}</div>
        <div class="math-block ll-formula" id="ll-full-packet"></div>
        <div class="math-block ll-formula" id="ll-fourier-term"></div>
        <p class="numeric" id="ll-term-value"></p>
        <div class="ll-metrics">
          <div><span>Finite Laurent sum</span><strong class="numeric" id="ll-packet-value"></strong></div>
          <div><span>Independent Legendre recurrence</span><strong class="numeric" id="ll-recurrence-value"></strong></div>
        </div>
        <p class="check-note" id="ll-recurrence-note"></p></details>
        <details class="ll-proof"><summary>What the support tells us</summary>
          <div class="math-block">${display(T`P_n(\Gamma_\varrho(t))=\sum_{j=0}^n\alpha_{n,j}\varrho^{\,n-2j}e^{i(n-2j)t}`)}</div>
          <p>There are exactly ${tex(T`n+1`)} frequencies, all with the parity of ${tex(T`n`)}. An even degree has a single zero-frequency term. The sum is finite, so there is no boundary-convergence issue. Positivity refers to the weights, not the complex values of the terms. This basis-side parity alone asserts no parity blocks for a transfer matrix.</p>
        </details>
      </section>

      <section class="ll-step card" id="ll-step-3" aria-labelledby="ll-heading-3" hidden>
        <h3 id="ll-heading-3">4. Swap the preimage and reverse the packet</h3>
        <p>The same index can have a different radial contribution at the other preimage. The partner index supplies exactly the missing contribution, leaving the complete sum unchanged.</p>
        <a class="narrated-film-link" href="../laurent-film/swap-preimages.html?v=0bec29ace5a9"><span aria-hidden="true">▶</span> Watch this step with narration</a>
        <div class="ll-toolbar"><button type="button" id="ll-swap" aria-pressed="false">Use reciprocal preimage</button><span class="ll-status" id="ll-active-preimage" aria-live="polite"></span></div>
        <figure class="ll-figure"><svg id="ll-reciprocal-plot" role="img" aria-labelledby="ll-reciprocal-title"></svg><figcaption>Two magnitudes at each bookkeeping index; a gold outline marks the inspected term.</figcaption></figure>
        <div class="legend"><span class="positive-key">At the outer preimage</span><span class="negative-key">At its reciprocal</span></div>
        <div class="math-block ll-formula" id="ll-reversal"></div>
        <p class="numeric" id="ll-radial-values"></p>
        <p class="hint" id="ll-reversal-note"></p>
        <div class="ll-metrics">
          <div><span>Sum at outer preimage</span><strong class="numeric" id="ll-outer-total"></strong></div>
          <div><span>Sum at reciprocal preimage</span><strong class="numeric" id="ll-inner-total"></strong></div>
        </div>
        <p class="check-note" id="ll-reversal-check"></p>
        <details class="ll-proof"><summary>The finite reindexing that proves equality</summary>
          <div class="math-block">${display(T`\begin{aligned}\sum_{j=0}^n\alpha_{n,j}(z^{-1})^{n-2j}&=\sum_{j=0}^n\alpha_{n,j}z^{2j-n}\\&=\sum_{j=0}^n\alpha_{n,j}z^{n-2j}=P_n(\mathit{Jouk}(z)).\end{aligned}`)}</div>
          <p>The second equality reindexes ${tex(T`j\mapsto n-j`)} and uses ${tex(T`\alpha_{n,j}=\alpha_{n,n-j}`)}. This applies for every ${tex(T`z\ne0`)}. When ${tex(T`n`)} is even, ${tex(T`j=n/2`)} is its own partner and is counted once.</p>
        </details>
      </section>
      <div class="ll-toolbar ll-footer-nav"><button type="button" id="ll-previous">Previous step</button><span id="ll-progress" aria-live="polite">Step 1 of 4</span><button type="button" id="ll-next">Next step</button></div>
    `;

    const matchHost = document.createElement('section');
    matchHost.setAttribute('aria-label', 'Linked matrix, Laurent expansion and arrow sum');
    const correspondence = window.createLaurentCorrespondence(matchHost, {
      M, typeset, thesisNotation:true, onSelect: j => onChange({ j })
    });
    const sharedChain = matchHost.querySelector('.lc-chain');
    sharedChain.id = 'll-vectors-plot';

    function putMath(id, value) {
      const el = $(id);
      if (window.MathJax?.typesetClear) window.MathJax.typesetClear([el]);
      el.innerHTML = display(value);
    }

    function putComplex(id, value) {
      const el = $(id);
      el.textContent = complex(value);
      el.dataset.real = String(value.re);
      el.dataset.imaginary = String(value.im);
    }

    function setSVG(id, width, height, title, body) {
      const svg = $(id), titleId = id.replace('-plot', '-title');
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);
      svg.innerHTML = `<title id="${titleId}">${title}</title>${body}`;
    }
    function widthOf(id, fallback = 420) {
      return Math.max(220, Math.round($(id).parentElement.getBoundingClientRect().width || fallback));
    }
    function plane(width, height, bound, tickSize = 1) {
      const cx = width / 2, cy = height / 2 + 5;
      const scale = Math.min(width - 78, height - 82) / (2 * bound);
      const X = x => cx + x * scale, Y = y => cy - y * scale;
      let base = line(20, cy, width - 15, cy, 'class="axis"') + line(cx, height - 28, cx, 26, 'class="axis"');
      base += text(width - 15, cy - 8, 'Re', 'text-anchor="end"') + text(cx + 8, 27, 'Im');
      for (const tick of [-tickSize, tickSize]) {
        if (Math.abs(tick) <= bound) base += line(X(tick), cy - 3, X(tick), cy + 3, 'class="axis"') + text(X(tick), cy + 18, fmt(tick, 3), 'text-anchor="middle"');
      }
      return { X, Y, scale, base };
    }

    function mapping(S) {
      const width = Math.min(widthOf('ll-circle-plot'), widthOf('ll-ellipse-plot'));
      const height = Math.max(245, Math.min(330, width));
      const full=plane(width,height,S.r*1.14),cc=window.ConfocalView,view=cc.create({scale:full.scale});
      const P=view.illustrated?full:plane(width,height,S.r*1.14*(full.scale/view.focal));
      const z = M.polar(S.r, S.t), inverse = M.polar(1 / S.r, -S.t), w = M.joukowski(S.r, S.t);
      let circle = P.base;
      circle += `<circle cx="${P.X(0)}" cy="${P.Y(0)}" r="${S.r * P.scale}" fill="none" stroke="var(--positive)" stroke-width="2"/>`;
      circle += `<circle cx="${P.X(0)}" cy="${P.Y(0)}" r="${P.scale / S.r}" fill="none" stroke="var(--negative)" stroke-width="2" stroke-dasharray="4 4"/>`;
      circle += line(P.X(z.re), P.Y(z.im), P.X(inverse.re), P.Y(inverse.im), 'stroke="var(--muted)" stroke-width="2" stroke-dasharray="5 4"');
      circle += line(P.X(0), P.Y(0), P.X(z.re), P.Y(z.im), 'stroke="var(--positive)" stroke-opacity=".5"');
      circle += dot(P.X(z.re), P.Y(z.im), 6, 'var(--positive)');
      circle += dot(P.X(inverse.re), P.Y(inverse.im), 5, 'var(--negative)');
      circle += dot(P.X(w.re), P.Y(w.im), 4, 'var(--gold)', 'stroke="var(--panel)" stroke-width="1.5"');
      circle += text(width / 2, 16, 'Circle variable z', 'text-anchor="middle" class="plot-label"');
      circle += text(width / 2, height - 7, `Radii ${fmt(S.r, 4)} and ${fmt(1 / S.r, 4)}`, 'text-anchor="middle"');
      setSVG('ll-circle-plot', width, height, `Two reciprocal points on circles of radii ${S.r} and ${1 / S.r}; their midpoint is Jouk(z).`, circle);
      const [major,minor]=view.axes(S.r), [dx,dy]=view.at(S.r,S.t), cx=P.X(0),cy=P.Y(0);
      let ellipse = line(20,cy,width-15,cy,'class="axis"') + line(cx,height-28,cx,26,'class="axis"');
      ellipse+='<g data-interval-host></g>';
      if(minor>0) ellipse+=`<ellipse cx="${cx}" cy="${cy}" rx="${major}" ry="${minor}" fill="none" stroke="var(--degree)" stroke-width="2"/>`;
      ellipse+=dot(cx+dx,cy-dy,6,'var(--gold)');
      ellipse += text(width / 2, 16, 'Ellipse input ω', 'text-anchor="middle" class="plot-label"');
      ellipse += text(width / 2, height - 7, view.illustrated?'Short interval · exact midpoint at left':'Same coordinate scale in both planes', 'text-anchor="middle"');
      setSVG('ll-ellipse-plot', width, height, `The common image is ${complex(w)} on the ellipse. The marked interval represents −1 to 1.`, ellipse);
      cc.drawFocalGuide($('ll-ellipse-plot').querySelector('[data-interval-host]'),{cx,cy,focal:view.focal},'#ff7189');
      $('ll-map-value').textContent = `z = ${complex(z)} · reciprocal = ${complex(inverse)} · ω = ${complex(w)}`;
      $('ll-map-note').textContent = S.r === 1
        ? 'Radius one is the degenerate boundary case: the ellipse collapses to the segment [−1, 1].'
        : `Ellipse semiaxes: ${fmt((S.r + 1 / S.r) / 2)} and ${fmt((S.r - 1 / S.r) / 2)}. The gold point is ω, the input to Pₙ.`;
    }

    function lattice(S) {
      const width = widthOf('ll-lattice-plot'), height = Math.min(365, Math.max(270, width * .8));
      const count = Math.max(3, S.n), size = Math.min(width - 78, height - 75), dx = size / count;
      const X = p => (width - size) / 2 + p * dx, Y = q => height - 42 - q * dx;
      const p = S.n - S.j, q = S.j, m = p - q;
      let body = '';
      for (let a = 0; a <= count; a++) {
        body += line(X(a), Y(0), X(a), Y(count), 'class="grid"') + line(X(0), Y(a), X(count), Y(a), 'class="grid"');
        if (count <= 8 || a % 2 === 0) body += text(X(a), Y(0) + 20, a, 'text-anchor="middle"') + text(X(0) - 10, Y(a) + 4, a, 'text-anchor="end"');
      }
      const p0 = Math.max(m, 0), q0 = Math.max(-m, 0), span = count - Math.abs(m);
      body += line(X(p0), Y(q0), X(p0 + span), Y(q0 + span), 'stroke="var(--pair)" stroke-width="2" stroke-dasharray="5 4"');
      body += line(X(0), Y(S.n), X(S.n), Y(0), 'stroke="var(--degree)" stroke-width="3"');
      for (let a = 0; a <= count; a++) for (let b = 0; b <= count; b++) {
        if (a + b !== S.n) { body += dot(X(a), Y(b), 2, 'var(--line)'); continue; }
        body += `<g role="button" tabindex="0" data-lattice-j="${b}" aria-pressed="${b === S.j}" aria-label="Select pair ${a}, ${b}">${dot(X(a), Y(b), 10, 'transparent')}${dot(X(a), Y(b), 5, correspondence.termColour(b))}</g>`;
      }
      body += dot(X(p), Y(q), 8, 'none', 'stroke="var(--gold)" stroke-width="2.5" pointer-events="none"');
      body += text(X(count) + 13, Y(0) + 4, 'p') + text(X(0) - 4, Y(count) - 13, 'q');
      body += text(width / 2, 17, `p + q = ${S.n} · p − q = ${signed(m)}`, 'text-anchor="middle" class="plot-label"');
      setSVG('ll-lattice-plot', width, height, `Degree ${S.n} selects the diagonal p plus q equals ${S.n}. Selected pair p ${p}, q ${q} has frequency ${m}.`, body);
    }

    function packetBars(S, terms) {
      const width = widthOf('ll-weights-plot', 760), height = 220, base = 168, left = 34, right = width - 22;
      const n = Math.max(1, S.n), X = m => left + (m + n + .5) / (2 * n + 1) * (right - left);
      const maximum = Math.max(...terms.map(v => v.weight)), Y = value => base - value / maximum * 112;
      let body = line(left, base, right, base, 'class="axis"');
      body += text(left, 19, 'Structural weight', 'class="plot-label"');
      body += text(right, height - 7, 'Frequency m', 'text-anchor="end"');
      for (let m = -S.n; m <= S.n; m++) body += line(X(m), base, X(m), base + 4, 'class="axis"');
      for (const v of terms) {
        const x = X(v.k), y = Y(v.weight), selected = v.j === S.j;
        body += line(x, base, x, y, `stroke="${colour(v.k)}" stroke-width="${Math.max(5, Math.min(17, (right - left) / (2 * n + 1) * .7))}"`);
        body += dot(x, y, 4, colour(v.k));
        if (selected) body += dot(x, y, 9, 'none', 'stroke="var(--gold)" stroke-width="2"');
        body += text(x, base + 22, signed(v.k), 'text-anchor="middle"');
        if (S.n <= 4 || selected) body += text(x, y - 15, fmt(v.weight, 4), 'text-anchor="middle" class="value-label"');
      }
      setSVG('ll-weights-plot', width, height, `${S.n + 1} positive weights, symmetric about frequency zero, supported on ${terms.map(v => v.k).join(', ')}.`, body);
      $('ll-support-note').textContent = `${S.n + 1} terms · ${S.n % 2 ? 'odd' : 'even'} frequencies · ${S.n % 2 ? 'no zero-frequency term' : 'zero frequency appears once'}. Bar heights stay fixed as the radius and angle change.`;
    }

    function reciprocal(S, terms) {
      // M.terms deliberately accepts outer radii only. Evaluate the reciprocal
      // directly, with (1/r)^m and angle -t, instead of passing it to M.terms.
      const inverse = terms.map(v => M.scale(M.polar(S.r ** (-v.k), -v.k * S.t), v.weight));
      const outerSum = M.packet(S.n, S.r, S.t);
      const innerSum = inverse.reduce((sum, v) => M.add(sum, v), { re: 0, im: 0 });
      const width = widthOf('ll-reciprocal-plot', 760), height = 232, base = 178, left = 35, right = width - 22;
      const gap = (right - left) / terms.length, X = j => left + (j + .5) * gap;
      const maximum = Math.max(...terms.map(v => v.weight * Math.max(v.radial, 1 / v.radial)));
      const Y = x => base - 118 * x / maximum, thick = Math.min(12, gap * .25);
      let body = line(left, base, right, base, 'class="axis"');
      body += text(left, 18, 'Magnitude of each contribution', 'class="plot-label"');
      for (const v of terms) {
        const x = X(v.j), yOuter = Y(v.weight * v.radial), yInner = Y(v.weight / v.radial);
        body += line(x - thick * .65, base, x - thick * .65, yOuter, `stroke="var(--positive)" stroke-width="${thick}" stroke-opacity="${swapped ? '.45' : '1'}"`);
        body += line(x + thick * .65, base, x + thick * .65, yInner, `stroke="var(--negative)" stroke-width="${thick}" stroke-opacity="${swapped ? '1' : '.45'}"`);
        if (v.j === S.j) body += `<rect x="${x - thick * 1.3}" y="${Math.min(yOuter, yInner) - 6}" width="${thick * 2.6}" height="${base - Math.min(yOuter, yInner) + 8}" rx="3" fill="none" stroke="var(--gold)" stroke-width="2"/>`;
        body += text(x, base + 21, v.j, 'text-anchor="middle"');
      }
      body += text(right, height - 8, 'Bookkeeping index j', 'text-anchor="end"');
      setSVG('ll-reciprocal-plot', width, height, `At each index j, compare outer and reciprocal contribution magnitudes. The sequences reverse under j to ${S.n} minus j.`, body);
      const selected = terms[S.j], partner = terms[S.n - S.j];
      $('ll-active-preimage').textContent = swapped ? 'Active preimage: reciprocal (inside the unit circle)' : 'Active preimage: outer point';
      if (S.r === 1) $('ll-active-preimage').textContent = swapped ? 'Active preimage: reciprocal on the unit circle' : 'Active preimage: z on the unit circle';
      $('ll-swap').textContent = swapped ? 'Use outer preimage' : 'Use reciprocal preimage';
      $('ll-swap').setAttribute('aria-pressed', String(swapped));
      const value = swapped ? inverse[S.j] : selected.value;
      $('ll-radial-values').textContent = `At j = ${S.j}: outer magnitude ${fmt(selected.weight * selected.radial)}, reciprocal magnitude ${fmt(selected.weight / selected.radial)}. Active contribution = ${complex(value)}. Partner index = ${partner.j}.`;
      $('ll-reversal-note').textContent = selected.k === 0
        ? 'This is the zero-frequency term: its partner is itself. Its value stays fixed and it is counted once.'
        : S.r === 1
          ? 'At radius one, both radial magnitudes agree. The phases reverse, and the partner index restores the same contribution.'
          : 'These radial magnitudes differ at the same index. Reversing the index matches the entire complex contribution, including its phase.';
      putComplex('ll-outer-total', outerSum);
      putComplex('ll-inner-total', innerSum);
      $('ll-reversal-check').dataset.residual = String(M.abs(M.sub(outerSum, innerSum)));
      $('ll-reversal-check').textContent = `Floating-point difference between totals: ${M.abs(M.sub(outerSum, innerSum)).toExponential(2)}. Equality follows from the finite reindexing below.`;
    }

    function structuralMath(S, terms) {
      const term = terms[S.j], m = term.k, weight = fraction(term.weight, S.n);
      if (activeStep === 1) {
        putMath('ll-selected-factor', T`\begin{aligned}(p,q)&=(${term.p},${term.q}),\\p+q&=${S.n},\qquad m=p-q=${m},\\(\alpha_{${term.p}}s^{${term.p}}z^{${term.p}})(\alpha_{${term.q}}s^{${term.q}}z^{${-term.q}})&=${weight}s^{${S.n}}z^{${m}}.\end{aligned}`);
        putMath('ll-extraction', T`[s^{${S.n}}]\,(1-sz)^{-1/2}(1-sz^{-1})^{-1/2}=\sum_{j=0}^{${S.n}}\alpha_j\alpha_{${S.n}-j}z^{${S.n}-2j}=P_{${S.n}}(\mathit{Jouk}(z)).`);
      }
      if (activeStep === 2) {
        const parts = terms.map(v => {
          const f = fraction(v.weight, S.n);
          return v.k === 0 ? f : `${f === '1' ? '' : f}${v.k === 1 ? 'z' : T`z^{${v.k}}`}`;
        });
        const rows = [];
        for (let i = 0; i < parts.length; i += 3) rows.push(`${i === 0 ? T`P_{${S.n}}(\mathit{Jouk}(z))&=` : '&{}+'}${parts.slice(i, i + 3).join('+')}`);
        putMath('ll-full-packet', T`\begin{aligned}${rows.join(T`\\`)}\end{aligned}`);
        putMath('ll-fourier-term', T`\underbrace{\alpha_{${S.n},${S.j}}z^{${m}}}_{\text{selected term}}=\underbrace{${weight}\varrho^{${m}}}_{\text{radius-scaled coefficient}}\underbrace{e^{i(${m})t}}_{\text{phase}},\qquad z=\varrho e^{it}.`);
      }
      if (activeStep === 3) {
        putMath('ll-reversal', T`\begin{aligned}j=${S.j}&\longleftrightarrow n-j=${S.n - S.j},\\\alpha_{${S.n},${S.j}}(z^{-1})^{${m}}&=\alpha_{${S.n},${S.n - S.j}}z^{${-m}}.\end{aligned}`);
      }
      typeset([$(`ll-step-${activeStep}`)]);
    }

    function render(S, structural = false) {
      if (destroyed) return;
      // The lemma uses the ordinary Legendre mode. Other workspace views may
      // vary A, but this view intentionally does not inherit that scale.
      lastState = { n: S.n, j: S.j, r: S.r, t: S.t };
      Object.assign(host.dataset, {
        degree: String(S.n), termIndex: String(S.j), frequency: String(S.n - 2 * S.j),
        radius: String(S.r), angle: String(S.t), preimage: swapped ? 'reciprocal' : 'outer'
      });
      const terms = M.terms(S.n, S.r, S.t);
      if (optionDegree !== S.n) {
        $('ll-term-select').innerHTML = terms.map(v => `<option value="${v.j}">j = ${v.j} · m = ${signed(v.k)}</option>`).join('');
        $('ll-support-controls').innerHTML = terms.map(v => `<button class="ll-term-chip" type="button" data-ll-j="${v.j}" aria-label="Inspect j ${v.j}, frequency ${v.k}">m = ${signed(v.k)}</button>`).join('');
        optionDegree = S.n;
      }
      $('ll-term-select').value = String(S.j);
      host.querySelectorAll('[data-ll-degree]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.llDegree) === S.n)));
      host.querySelectorAll('[data-ll-j]').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.llJ) === S.j)));
      const nextKey = `${activeStep}:${S.n}:${S.j}`;
      if (nextKey !== mathKey) { structuralMath(S, terms); mathKey = nextKey; }
      if (activeStep === 1 || activeStep === 2) correspondence.render(S);
      if (activeStep === 0) mapping(S);
      else if (activeStep === 1) lattice(S);
      else if (activeStep === 2) {
        packetBars(S, terms);
        const packet = M.packet(S.n, S.r, S.t), recurrence = M.legendre(S.n, M.joukowski(S.r, S.t));
        const selected = terms[S.j];
        $('ll-term-value').textContent = `Selected term: ${complex(selected.value)} · radial multiplier: ${fmt(selected.radial)} · phase angle: ${fmt(selected.k * S.t * 180 / Math.PI, 5)}°.`;
        putComplex('ll-packet-value', packet);
        putComplex('ll-recurrence-value', recurrence);
        $('ll-recurrence-note').dataset.residual = String(M.abs(M.sub(packet, recurrence)));
        $('ll-recurrence-note').textContent = `Floating-point residual: ${M.abs(M.sub(packet, recurrence)).toExponential(2)}. This compares two numerical evaluations of the exact finite identity.`;
      } else reciprocal(S, terms);
    }

    function setStep(step) {
      activeStep = Math.max(0, Math.min(3, step));
      host.dataset.step = String(activeStep + 1);
      if (activeStep === 1 || activeStep === 2) $(`ll-match-${activeStep}`).append(matchHost);
      for (let i = 0; i < 4; i++) {
        $(`ll-step-${i}`).hidden = i !== activeStep;
        $(`ll-step-button-${i}`).setAttribute('aria-pressed', String(i === activeStep));
      }
      $('ll-previous').disabled = activeStep === 0;
      $('ll-next').disabled = activeStep === 3;
      $('ll-progress').textContent = `Step ${activeStep + 1} of 4`;
      if (lastState) render(lastState, true);
    }
    listen(host, 'click', event => {
      const button = event.target.closest('button');
      if (!button || !host.contains(button)) return;
      if (button.dataset.llStep !== undefined) setStep(Number(button.dataset.llStep));
      else if (button.dataset.llDegree !== undefined) onChange({ n: Number(button.dataset.llDegree), j: 0 });
      else if (button.dataset.llJ !== undefined) onChange({ j: Number(button.dataset.llJ) });
      else if (button.id === 'll-previous') setStep(activeStep - 1);
      else if (button.id === 'll-next') setStep(activeStep + 1);
      else if (button.id === 'll-swap') { swapped = !swapped; if (lastState) render(lastState, false); }
    });
    listen($('ll-term-select'), 'change', event => onChange({ j: Number(event.target.value) }));
    function selectLatticePoint(event) {
      const entry = event.target.closest('[data-lattice-j]');
      if (!entry || (event.type === 'keydown' && !['Enter', ' '].includes(event.key))) return;
      event.preventDefault();
      const j = Number(entry.dataset.latticeJ);
      onChange({ j });
      if (event.type === 'keydown') $('ll-lattice-plot').querySelector(`[data-lattice-j="${j}"]`)?.focus();
    }
    listen($('ll-lattice-plot'), 'click', selectLatticePoint);
    listen($('ll-lattice-plot'), 'keydown', selectLatticePoint);
    const resize = () => {
      if (resizeFrame || destroyed || !lastState || !host.getBoundingClientRect().width) return;
      resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; if (!destroyed && lastState) render(lastState, false); });
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (observer) observer.observe(host); else listen(window, 'resize', resize);
    typeset([host.querySelector('.ll-toolbar')]);
    const linkedStep = /^#ll-step-([0-3])$/.exec(location.hash);
    setStep(linkedStep ? Number(linkedStep[1]) : 0);
    return {
      render,
      setStep,
      getStep: () => activeStep,
      destroy() {
        destroyed = true;
        observer?.disconnect();
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        handlers.forEach(([el, event, handler]) => el.removeEventListener(event, handler));
      }
    };
  };
})();
