/* The coefficient convolution in Bandtlow's Lemma 1.1 (thesis Lemma 3.17). */
(() => {
  'use strict';
  const T = String.raw;
  const tex = body => T`\(${body}\)`;
  const power = (variable, exponent) => {
    if (exponent === 0) return '';
    return exponent === 1 ? variable : `${variable}^{${exponent}}`;
  };
  function weightedPower(weight, variable, exponent) {
    const factor = power(variable, exponent);
    return (factor && weight === '1' ? '' : weight) + factor;
  }

  window.createConvolutionLab = (host, { M, typeset, fraction, complex, onSelect, onMatch, onTogglePlay }) => {
    const get = key => host.querySelector('[data-cv="' + key + '"]');
    function setMath(element, body) {
      window.MathJax?.typesetClear?.([element]);
      element.textContent = tex(body);
      return element;
    }

    host.innerHTML = `
      <div class="section-intro">
        <h2>Convolutions</h2>
        <p>In Bandtlow’s Lemma 1.1 (thesis Lemma 3.17), the powers of ${tex('s')} tell us which bars to pair. The powers of ${tex('z')} tell us where to put each product.</p>
        <button type="button" data-cv="show-waves">See the waves on the ellipse and circle ↓</button>
      </div>
      <section class="card cv-bars-section">
        <h3>Convolve the two factors at degree <i>n</i></h3>
        <p>Each product carries ${tex('s^{p+q}z^{p-q}')}. Choose ${tex('n')} to keep every product with ${tex('p+q=n')}. Then read its exponent ${tex('m=p-q')} on the frequency plot below.</p>
        <div class="cv-controls">
          <label class="cv-degree-control" for="cv-lemma-degree">Legendre degree <output for="cv-lemma-degree" data-cv="degree-label"></output></label>
          <input type="range" min="0" max="12" step="1" id="cv-lemma-degree" data-cv="degree">
          <div class="button-row" role="group" aria-label="Worked Legendre examples">
            <button type="button" data-cv="quadratic">Degree 2 · z = 2</button>
            <button type="button" data-cv="cancellation">Degree 2 · z = i</button>
            <button type="button" data-cv="cubic">Degree 3 · four terms</button>
            <button type="button" data-cv="nine">Degree 9 · inspect (7, 2)</button>
          </div>
        </div>
        <div data-cv="filter"></div>
        <div data-cv="bars"></div>
      </section>
      <section class="card cv-packet">
        <h3>Read a bar as a Laurent term</h3>
        <p>The first factor carries ${tex('z^p')} and the second carries ${tex('z^{-q}')}. Their product carries ${tex('z^{p-q}')}. Adding these products, with their powers of ${tex('z')}, gives the coefficient of ${tex('s^n')} in the generating function. Select a term to see both factors and its position in the coefficient lattice.</p>
        <div class="cv-sum" role="group" aria-label="Terms of the extracted Laurent polynomial">
          <span data-cv="equals"></span><div data-cv="summands"></div>
        </div>
        <div class="cv-work">
          <div class="cv-equation" data-cv="indices"></div>
          <div class="cv-equation" data-cv="weights"></div>
          <span class="cv-label">Extract the coefficient of the selected power of ${tex('s')}</span><div class="cv-equation" data-cv="extract"></div>
        </div>
        <div class="button-row"><button type="button" data-cv="match">Show this pair in Match coefficients</button></div>
      </section>
      <section class="card" tabindex="-1" data-cv="waves"></section>
      <section class="card cv-phase-section">
        <h3>Multiply the two turns, then add the arrows</h3>
        <p>At ${tex(T`z=\varrho e^{it}`)}, the two factors turn through angles ${tex('pt')} and ${tex('-qt')}. Their phases multiply to ${tex(T`e^{ipt}e^{-iqt}=e^{i(p-q)t}`)}. The selected Laurent term turns through ${tex('(p-q)t')}, with length ${tex(T`\alpha_{n,j}\varrho^{p-q}`)}. Placing all the terms head to tail locates ${tex(T`P_n(\mathit{Jouk}(z))`)}.</p>
        <div data-cv="phases"></div>
        <div data-cv="worked" class="cv-work cv-example-result" hidden>
          <p data-cv="worked-text"></p><div data-cv="worked-equation" class="cv-equation"></div>
        </div>
      </section>
      <details class="card cv-proof">
        <summary>Why these bars give Lemma 3.17</summary>
        <p>Fix ${tex(T`z\ne 0`)} and put ${tex(T`\omega=\mathit{Jouk}(z)=(z+z^{-1})/2`)}. In the Legendre generating function, the coefficient of ${tex('s^n')} is ${tex(T`P_n(\omega)`)}. The Joukowski substitution splits the quadratic under its square root.</p>
        <div class="cv-equation">${tex(T`\sum_{n=0}^\infty P_n(\omega)s^n=\frac{1}{\sqrt{1-2\omega s+s^2}}=(1-sz)^{-1/2}(1-sz^{-1})^{-1/2}`)}</div>
        <p>Take ${tex(T`|s|<\min\{|z|,|z|^{-1}\}`)}. Both binomial expansions then converge absolutely, with square-root branches equal to one at zero. A bar at index ${tex(T`\ell`)} has binomial weight ${tex(T`\alpha_\ell=4^{-\ell}\binom{2\ell}{\ell}`)}.</p>
        <div class="cv-factors">
          <div><span class="cv-label">First factor</span><div class="cv-equation">${tex(T`(1-sz)^{-1/2}=\sum_{p=0}^\infty\alpha_p s^p z^p`)}</div></div>
          <div><span class="cv-label">Second factor</span><div class="cv-equation">${tex(T`(1-sz^{-1})^{-1/2}=\sum_{q=0}^\infty\alpha_q s^q z^{-q}`)}</div></div>
        </div>
        <p>Multiplying gives ${tex(T`\alpha_p\alpha_q s^{p+q}z^{p-q}`)} from each pair. To take the coefficient of ${tex('s^n')}, keep precisely the pairs with ${tex('p+q=n')}. Setting ${tex('q=j')} gives ${tex('p=n-j')} and leaves exactly ${tex('n+1')} terms.</p>
        <div class="cv-equation">${tex(T`P_n(\mathit{Jouk}(z))=\sum_{j=0}^{n}\alpha_{n,j}z^{n-2j},\qquad \alpha_{n,j}=\alpha_j\alpha_{n-j}`)}</div>
        <p>As ${tex('j')} increases by one, the exponent ${tex('m=n-2j')} drops by two. This accounts for every empty frequency between consecutive bars. Exchanging ${tex('z')} and ${tex('z^{-1}')} exchanges ${tex('j')} and ${tex('n-j')}. The weights agree, so the sum has the same value at both preimages.</p>
      </details>`;

    const filter = window.createDegreeProductFilter(get('filter'), {M, fraction, typeset, onSelect});
    const bars = window.createLaurentBars(get('bars'), { M, onSelect, fraction });
    const waves = window.createLaurentBoundaryWaves(get('waves'),{M, typeset, fraction, onTogglePlay});
    get('show-waves').addEventListener('click', () => {
      const panel=get('waves');
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    });
    const phases = window.createLaurentPhasePlot(get('phases'), { M, complex, onSelect, onTogglePlay });
    get('degree').addEventListener('input', event => onSelect({ n:Number(event.target.value) }));
    const presets = {
      quadratic: {n:2, j:1, r:2, t:0},
      cancellation: {n:2, j:1, r:1, t:Math.PI/2},
      cubic: {n:3, j:1, r:1.5, t:Math.PI/6},
      nine: {n:9, j:2}
    };
    for (const [name, selection] of Object.entries(presets)) {
      get(name).addEventListener('click', () => {
        onSelect(selection);
        filter.followSelection();
      });
    }
    get('match').addEventListener('click', onMatch);
    get('summands').addEventListener('click', event => {
      const button = event.target.closest('button[data-j]');
      if (button) onSelect({ j:Number(button.dataset.j) });
    });
    typeset([host]);

    let previousN, previousJ, previousExample;
    function render(S) {
      const {n,j,r,t} = S;
      filter.render(S);
      bars.render(S);
      phases.render(S);
      waves.render(S);
      const changed = [];
      if (n !== previousN) {
        get('degree').value = String(n);
        get('degree-label').textContent = 'n = ' + n;
        changed.push(setMath(get('equals'), T`P_{${n}}(\mathit{Jouk}(z))=`));
        const summands = get('summands');
        window.MathJax?.typesetClear?.([summands]);
        summands.innerHTML = M.terms(n,r,t).map(term => {
          const label = weightedPower(fraction(term.weight,n,true), 'z', term.k);
          return `<span class="cv-addend">${term.j ? '<span aria-hidden="true">+</span>' : ''}<button type="button" data-j="${term.j}" aria-label="Select j ${term.j}, frequency ${term.k}">${tex(label)}</button></span>`;
        }).join('');
        changed.push(summands);
      }
      if (n !== previousN || j !== previousJ) {
        const p = n-j, q = j, m = p-q;
        const first = fraction(M.alpha(p),p,true), second = fraction(M.alpha(q),q,true);
        const weight = fraction(M.alpha(p)*M.alpha(q),n,true);
        const factor = (degree, exponent, coefficient) => weightedPower(coefficient, 'z', exponent) + power('s',degree);
        get('summands').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed',String(Number(b.dataset.j) === j)));
        changed.push(
          setMath(get('indices'), T`(p,q)=(${p},${q}),\quad p+q=${n},\quad m=p-q=${m}`),
          setMath(get('weights'), T`\alpha_{${n},${j}}=\alpha_{${p}}\alpha_{${q}}=\left(${first}\right)\left(${second}\right)=${weight}`),
          setMath(get('extract'), T`[${power('s',n) || 's^0'}]\,\bigl(${factor(p,p,first)}\bigr)\bigl(${factor(q,-q,second)}\bigr)=${weightedPower(weight,'z',m)}`)
        );
      }

      const close = (a,b) => Math.abs(a-b)<1e-10;
      const realAxis = close(Math.cos(t),1) && close(Math.sin(t),0);
      const example = n===0 ? 'constant' :
        n===2 && close(r,2) && realAxis ? 'quadratic' :
        n===2 && close(r,1) && close(Math.cos(t),0) && close(Math.sin(t),1) ? 'cancellation' : '';
      if (example !== previousExample) {
        get('worked').hidden = !example;
        if (example) {
          let explanation, equation;
          if (example==='constant') {
            explanation = 'Degree zero admits one pair. Both factors supply their constant term and the endpoint stays at one.';
            equation = T`P_0(\mathit{Jouk}(z))=\alpha_0\alpha_0=1`;
          } else {
            const values = M.terms(n,r,t).map(term=>term.value.re);
            const signedTerms = values.map((v,i) => (v<0?'-':i?'+':'')+fraction(Math.abs(v),3,true)).join('');
            const sum = M.packet(n,r,t).re;
            const total = (sum<0?'-':'') + fraction(Math.abs(sum),3,true);
            if (example==='quadratic') {
              explanation = 'At z = 2 all three arrows point right. Their lengths add to the polynomial value at the right tip of the ellipse.';
              equation = T`P_2\!\left(\tfrac54\right)=${signedTerms}=${total}`;
            } else {
              explanation = 'At z = i on the unit circle, both outer arrows point left and the middle arrow points right. The Joukowski image is zero.';
              equation = T`P_2(0)=${signedTerms}=${total}`;
            }
          }
          get('worked-text').textContent = explanation;
          changed.push(setMath(get('worked-equation'),equation));
        }
        previousExample = example;
      }
      if (changed.length) typeset(changed);
      previousN = n;
      previousJ = j;
    }
    return {render};
  };
})();
