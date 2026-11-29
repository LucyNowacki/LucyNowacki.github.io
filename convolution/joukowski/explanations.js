/* Contextual reading guides. Numerical values come from the lesson's engine. */
(() => {
  'use strict';
  const topics = {
    lattice: ['#lattice-card', 'The coefficient lattice'],
    term: ['#term-card', 'One point → one summand'],
    spectrum: ['#spectrum-card', 'Fourier coefficients of one Legendre mode'],
    pair: ['#pair-card', 'The selected reciprocal pair'],
    mode: ['#mode-card', 'The complete mode'],
    mapping: ['#mapping-card > div', 'The underlying Joukowski map'],
    factor: ['.derivation .card:nth-child(1)', 'Factor the quadratic'],
    expand: ['.derivation .card:nth-child(2)', 'Expand each factor'],
    match: ['.derivation .card:nth-child(3)', 'Match the degree'],
    series: ['.convergence', 'Watch the generating series converge'],
    binomial: ['.proof', 'Where the binomial weights come from'],
    amplitude: ['.amplitude-note', 'Keep the amplitude separate from the shape']
  };
  const live = name => `<span data-live="${name}"></span>`;
  const key = (kind, words) => `<strong class="${kind}-key">${words}</strong>`;
  const T = String.raw;

  function content(topic, { S, M, terms, tex, fraction, fmt, pairFormula }) {
    const v = terms[S.j], w = fraction(v.weight, S.n, true);
    const equation = body => `<div class="math-block">${tex(body)}</div>`;
    const now = body => `<div class="explanation-now"><h4>With your current controls</h4>${body}</div>`;
    const tryIt = body => `<p class="explanation-try"><strong>Try this.</strong> ${body}</p>`;
    const selected = `<p>The ${key('selected', 'gold ring')} picks ${tex(T`(p,q)=(${v.p},${v.q})`)}. The degree is ${tex(T`n=${S.n}`)} and the frequency is ${tex(T`m=${v.k}`)}.</p>`;
    const contribution = `<p>Fourier coefficient ${tex(T`a_n(f)\alpha_{n,j}\varrho^m`)} = ${live('coefficient')}<br>At ${tex('t')} = ${live('angle')}, the rotating contribution is ${live('contribution')}.</p>`;
    const guides = {
      lattice: () => `<p>Each dot pairs one term from the first power series with one from the second. Moving right increases ${tex('p')}. Moving up increases ${tex('q')}.</p>
        ${equation(T`(\alpha_p s^p z^p)(\alpha_q s^q z^{-q})=\alpha_p\alpha_q s^{p+q}z^{p-q}`)}
        <p>The ${key('degree', 'violet diagonal')} fixes ${tex('p+q=n')}. The ${key('pair', 'dashed line')} fixes ${tex('p-q=m')}. Each step left and up along the diagonal preserves the degree and reduces the frequency by two.</p>
        ${now(selected + `<p>Swapping the coordinates gives ${tex(T`(${v.q},${v.p})`)}. ${v.k === 0 ? 'This dot is its own partner and gives one stationary term.' : `The weight stays the same and the frequency becomes ${tex(T`m=${-v.k}`)}.`}</p>`)}
        ${tryIt('Select another dot. In View together, follow the same term into the spectrum and the pair diagram.')}`,
      term: () => `<p>One lattice entry supplies the weight ${tex(T`\alpha_{n,j}=\alpha_j\alpha_{n-j}`)}. On the circle, the corresponding power separates into a radial magnitude and a rotating phase.</p>
        ${equation(T`m=n-2j,\qquad z^m=\varrho^m e^{imt}`)}
        <p>The amplitude ${tex('a_n(f)')} multiplies the whole Legendre mode, including this term.</p>
        ${now(selected + equation(T`a_n(f)\, ${w}\,\varrho^{${v.k}}e^{i(${v.k})t}`) + contribution)}
        ${tryIt('Pin this guide and change Angle. A nonzero-frequency arrow of positive length turns while the length stays fixed. Then change the amplitude or its phase.')}`,
      spectrum: () => `<p>Each bar stands at its signed frequency. Its height is the magnitude of the corresponding Fourier coefficient.</p>
        ${equation(T`m=n-2j,\qquad \text{bar height}=|a_n(f)|\alpha_{n,j}\varrho^m`)}
        <p>${key('positive', 'Cyan')} turns anticlockwise, ${key('negative', 'orange')} turns clockwise, and the ${key('degree', 'violet')} zero-frequency term stays still.</p>
        <p>For ${tex('m>0')} and a nonzero amplitude, the bars at ${tex('m')} and ${tex('-m')} have height ratio ${tex(T`\varrho^{2m}`)}. They have equal height at circle radius one.</p>
        ${now(selected + `<p>The selected height is ${live('magnitude')}.</p>` + contribution)}
        ${tryIt('Play the animation to see the arrows turn above fixed coefficient magnitudes. Change the circle radius to change their lengths.')}`,
      pair: () => v.k === 0 ? `<p>You selected the centre of an even-degree diagonal. Swapping the two series indices returns the same dot. It contributes once.</p>
        ${equation(T`m=0,\qquad e^{i0t}=1,\qquad a_n(f)\alpha_{${S.j}}^2`)}
        ${now(`<p>The stationary contribution is ${live('contribution')}.</p>`)}
        ${tryIt('Change Angle, then select an off-centre entry to compare two moving arrows.')}` : `<p>The ${key('positive', 'cyan arrow')} and the ${key('negative', 'orange arrow')} turn in opposite directions. Slide the orange arrow to the tip of the cyan one. The ${key('pair', 'green arrow')} reaches their sum.</p>
        <div class="math-block">${pairFormula}</div>
        <p>For the positive member ${tex('m>0')}, the horizontal components add and the vertical components subtract. Before applying the amplitude, the two semiaxes are</p>
        ${equation(T`\alpha_{n,j}(\varrho^m+\varrho^{-m}),\qquad \alpha_{n,j}(\varrho^m-\varrho^{-m}).`)}
        <p>Multiplying by ${tex('a_n(f)')} scales the semiaxes by its magnitude. A nonzero amplitude also rotates the pair ellipse by its phase.</p>
        ${now(`<p>Frequencies ${tex(T`\pm${Math.abs(v.k)}`)}. Scaled semiaxes: ${live('pairAxes')}.<br>Selected arrow: ${live('contribution')}<br>Green sum: ${live('pairSum')}</p>`)}
        ${tryIt('Set the phase to zero and the circle radius to one. The vertical components cancel, and the sum traces a segment. A zero amplitude collapses it to the origin.')}`,
      mode: () => `<p>Join every Fourier arrow head to tail. The ${key('degree', 'purple endpoint')} gives the polynomial value multiplied by its amplitude. The ${key('selected', 'gold arrow')} marks the term selected in the lattice.</p>
        ${equation(T`a_n(f)P_n(\Gamma_{\varrho}(t))=a_n(f)\sum_{j=0}^{n}\alpha_{n,j}\varrho^{n-2j}e^{i(n-2j)t}`)}
        <p>The purple curve records the sum over one turn. A zero-frequency term translates the curve. Several pairs can produce a curve more intricate than an ellipse.</p>
        ${now(`<p>There are ${S.n + 1} arrows in degree ${S.n}. Their endpoint is ${live('mode')}.</p><p>${S.n === 0 ? `The whole mode is the constant ${tex('a_0(f)')}.` : S.n === 1 ? 'A single pair gives the Joukowski ellipse scaled and rotated by the amplitude.' : S.n === 2 ? `The centre term moves the centre of the pair ellipse to ${tex(T`\tfrac14 a_2(f)`)}.` : 'This degree combines several reciprocal pairs.'}</p>`)}
        <p>At circle radius one the unscaled polynomial values are real. The recurrence residual checks the plotted sum against a separate numerical calculation.</p>
        ${tryIt('Select another lattice dot while holding the angle fixed. Only the highlighted summand changes. Move Angle to move the endpoint.')}`,
      mapping: () => `<p>The left gold dot marks ${tex(T`z=\varrho e^{it}`)} on the circle. Its image is the right gold dot on the ellipse. The Joukowski map takes the midpoint of ${tex('z')} and its reciprocal.</p>
        ${equation(T`\omega=\tfrac12(z+z^{-1})=\tfrac12(\varrho+\varrho^{-1})\cos t+i\,\tfrac12(\varrho-\varrho^{-1})\sin t`)}
        <p>The two coefficients of cosine and sine give the horizontal and vertical semiaxes. The reciprocal point has radius ${tex(T`\varrho^{-1}`)} and angle ${tex('-t')}.</p>
        ${now(`<p>${tex('z')} = ${live('z')}<br>${tex(T`\omega`)} = ${live('omega')}<br>Circle radius ${fmt(S.r)}, angle ${live('angle')}</p>`)}
        <p>The complete-mode plot shows the output ${tex(T`a_n(f)P_n(\omega)`)} evaluated at that ellipse point.</p>
        ${tryIt('Set the circle radius to one. The image moves across the interval [−1, 1] twice in opposite directions over a full turn.')}`,
      factor: () => `<p>The Joukowski substitution supplies two numbers with sum ${tex(T`2\omega`)} and product one. They are ${tex('z')} and ${tex('z^{-1}')}.</p>
        ${equation(T`(1-sz)(1-sz^{-1})=1-(z+z^{-1})s+s^2=1-2\omega s+s^2`)}
        <p>Keep the circle point fixed while expanding in ${tex('s')}. Choose the square roots equal to one at ${tex('s=0')}. Each factor then has the binomial expansion shown in the next card.</p>
        ${now(`<p>${tex('z')} = ${live('z')}<br>${tex('z^{-1}')} = ${live('inverseZ')}</p>`)}
        ${tryIt('Change Angle to move the pair. Their product stays one, and their midpoint follows the ellipse.')}`,
      expand: () => `<p>The first factor attaches a positive power of ${tex('z')} to each generating degree. The second attaches its reciprocal power. Both use the same binomial weights.</p>
        ${equation(T`(1-sz)^{-1/2}=\sum_{p\ge0}\alpha_p z^p s^p`)}
        ${equation(T`(1-sz^{-1})^{-1/2}=\sum_{q\ge0}\alpha_q z^{-q}s^q`)}
        <p>Both series converge absolutely for ${tex(T`|s|<\min(|z|,|z|^{-1})`)}. Multiply one term from each factor. The degree adds and the reciprocal power subtracts.</p>
        ${now(`<p>${tex('|sz|')} = ${live('rho')} and ${tex('|sz^{-1}|')} = ${live('inverseRatio')}. Each is below one.</p>`)}
        ${tryIt('Change the generating parameter in Build the series. It weights successive degrees. The amplitude control acts on a single Legendre mode.')}`,
      match: () => `<p>Convolution collects products with a prescribed total degree. To recover the coefficient of ${tex('s^n')}, choose ${tex('q=j')} from the second factor. The first degree must then be ${tex('p=n-j')}.</p>
        ${equation(T`[s^n]\sum_{p,q\ge0}\alpha_p\alpha_q z^{p-q}s^{p+q}=\sum_{j=0}^{n}\alpha_{n,j}z^{n-2j}=P_n(\mathit{Jouk}(z))`)}
        <p>The matched pairs fill one diagonal. Walking along it fixes ${tex('p+q=n')} and changes the Fourier frequency ${tex('m=p-q')} by two at every step.</p>
        ${now(selected + equation(T`[s^{${S.n}}]\bigl(\alpha_{${v.p}}\alpha_{${v.q}}z^{${v.k}}s^{${S.n}}\bigr)=${w}z^{${v.k}}`))}
        ${tryIt('Open Convolutions to shift one coefficient row past the other. Follow the same pair into the Laurent packet in Match coefficients.')}`,
      series: () => `<p>The purple chain starts at one. Each new edge adds one more generating degree, ${tex(T`P_n(\omega)s^n`)}. The green ring marks the value of the generating function.</p>
        ${equation(T`\sum_{n=0}^{N}P_n(\omega)s^n,\qquad \omega=\Gamma_{\varrho}(t)`)}
        <p>The distance from the endpoint to the green ring measures the truncation error. Successive complex terms can reinforce or cancel, so the distance can rise temporarily.</p>
        ${now(`<p>${tex('N')} = ${live('order')}, ${tex('s')} = ${live('u')}, ${tex(T`\varrho s`)} = ${live('rho')}<br>Partial sum: ${live('partial')}<br>Generating function: ${live('exact')}<br>Distance: ${live('error')}<br>Tail bound: ${live('bound')}</p>`)}
        ${equation(T`\left|\sum_{n=N+1}^{\infty}P_n(\omega)s^n\right|\le\frac{(\varrho s)^{N+1}}{1-\varrho s},\qquad 0\le s<\varrho^{-1}`)}
        <p>This view uses real, nonnegative ${tex('s')}. The bound controls the mathematical truncation error. The selected term and the single-mode amplitude refer to the other views.</p>
        ${tryIt('Increase the number of degrees at a fixed circle point and generating parameter. Use Fit partial sums to see the chain, then zoom in on its endpoint.')}`,
      binomial: () => `<p>Each inverse square root has Taylor coefficients ${tex(T`\alpha_\ell`)}. Its first four terms are</p>
        ${equation(T`(1-u)^{-1/2}=1+\tfrac12u+\tfrac38u^2+\tfrac5{16}u^3+\cdots`)}
        <p>Differentiating at zero gives the coefficient of ${tex(T`u^\ell`)}. The ratio of successive coefficients gives a short way to compute them.</p>
        ${equation(T`\alpha_\ell=4^{-\ell}\binom{2\ell}{\ell},\qquad \alpha_{\ell+1}=\frac{2\ell+1}{2\ell+2}\alpha_\ell`)}
        <p>Substitute ${tex('u=sz')} in one copy of the series and ${tex('u=sz^{-1}')} in the other. The matched product has weight ${tex(T`\alpha_{n,j}=\alpha_j\alpha_{n-j}`)}.</p>
        ${now(equation(T`\alpha_{${S.n},${S.j}}=\alpha_{${v.q}}\alpha_{${v.p}}=${fraction(M.alpha(v.q),v.q,true)}\cdot${fraction(M.alpha(v.p),v.p,true)}=${w}`))}
        ${tryIt('Choose a different point and then its reciprocal partner. Swapping the two factors preserves the product of their binomial weights.')}`,
      amplitude: () => `<p>For a Legendre expansion of a function, the coefficient ${tex('a_n(f)')} scales the entire polynomial ${tex('P_n')}. On the circle that same number multiplies each Fourier term inside its packet.</p>
        ${equation(T`a_n(f)P_n(\Gamma_{\varrho}(t))=\sum_{j=0}^n a_n(f)\alpha_{n,j}\varrho^{n-2j}e^{i(n-2j)t}`)}
        <p>The amplitude magnitude scales every arrow by the same factor. Its phase rotates them through the same angle. The intrinsic binomial weights belong to the basis polynomial itself.</p>
        ${now(`<p>${tex('a_n(f)')} = ${live('amplitude')}<br>Selected Fourier coefficient: ${live('coefficient')}<br>Complete mode: ${live('mode')}</p>`)}
        <p>In a sum over several degrees, frequencies shared by different packets receive multiple contributions. For an infinite expansion on an ellipse one must also establish convergence there.</p>
        ${tryIt('Change Phase while holding the angle fixed. All arrows turn together while the spectrum heights stay fixed. At zero amplitude every arrow has zero length.')}`
    };
    return `<article class="intuitive-explanation" data-explanation-topic="${topic}"><h3>${topics[topic][1]}</h3><p class="hint">Pin this window to read it alongside the plots. Values follow your controls.</p>${guides[topic]()}</article>`;
  }
  window.JoukowskiExplanations = Object.freeze({ topics, content });
})();
