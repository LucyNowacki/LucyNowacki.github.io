/* One selected pair multiplies as complex phases; the Laurent terms add as vectors. */
(() => {
  'use strict';
  const turn = 2 * Math.PI;
  const origin = { re: 0, im: 0 };
  const colour = { first:'var(--positive)', second:'var(--rose)', product:'var(--gold)', other:'var(--degree)' };
  const round = value => String(Number(value.toPrecision(4)));
  const degrees = radians => Math.round(radians * 180 / Math.PI * 10) / 10;

  function drawArrow(x, y, endX, endY, ink) {
    const dx = endX - x, dy = endY - y, length = Math.hypot(dx, dy);
    if (length < 0.8) return '<circle cx="'+endX+'" cy="'+endY+'" r="1" fill="'+ink+'"/>';
    const head = Math.min(8, length * .45);
    const bx = endX - dx * head / length, by = endY - dy * head / length;
    const lx = -dy * head * .48 / length, ly = dx * head * .48 / length;
    return '<path d="M'+x+' '+y+' L'+bx+' '+by+'" stroke="'+ink+'" stroke-width="2.8" fill="none"/>' +
      '<path d="M'+endX+' '+endY+' L'+(bx+lx)+' '+(by+ly)+' L'+(bx-lx)+' '+(by-ly)+'Z" fill="'+ink+'"/>';
  }
  function dial(ink, name) {
    return '<figure><figcaption>'+name+'</figcaption><svg viewBox="0 0 100 100" aria-hidden="true">'+
      '<circle cx="50" cy="50" r="34" class="lp-rim"/><path d="M11 50h78M50 11v78" class="lp-axes"/>'+
      '<g class="lp-pointer">'+drawArrow(50,50,84,50,ink)+'</g><circle cx="50" cy="50" r="2" fill="'+ink+'"/>'+
      '</svg><output></output></figure>';
  }

  window.createLaurentPhasePlot = (host, { M, complex, onSelect, onTogglePlay }) => {
    host.classList.add('lp-phase');
    host.innerHTML = '<div class="lp-controls"><label for="lp-angle">Circle angle <output data-lp="degrees" for="lp-angle"></output></label>'+
      '<input id="lp-angle" type="range" min="0" max="360" step="0.5" data-lp="angle">'+
      '<button type="button" data-lp="play" aria-pressed="false">Play rotation</button></div>'+
      '<div class="lp-geometry"><section><h4>Directions of the selected factors</h4>'+
      '<div class="lp-dials">'+dial(colour.first,'First')+dial(colour.second,'Second')+dial(colour.product,'Product')+'</div>'+
      '<p class="lp-note">Each dial has unit radius. Multiply the two lengths and add their angles to get the selected arrow.</p>'+
      '<div class="lp-numbers"><span>Length product</span><output data-lp="lengths"></output>'+
      '<span>Selected term</span><output data-lp="selected"></output></div></section>'+
      '<section><h4>Head-to-tail sum in the complex plane</h4>'+
      '<svg viewBox="0 0 360 234" class="lp-trace" role="img" aria-label="Laurent terms added head to tail and the path of their endpoint over one turn">'+
      '<path class="lp-axes" d="M16 117h329M180 12v208"/><text x="342" y="110">Re</text><text x="186" y="19">Im</text>'+
      '<g data-lp="ticks"></g><path class="lp-trail" data-lp="path"/><g data-lp="arrows"></g><circle data-lp="tip" r="4.2" class="lp-tip"/><circle cx="180" cy="117" r="1.9" fill="var(--muted)"/>'+
      '</svg><div class="lp-key"><span>Selected arrow</span><span>Polynomial path over one turn</span><span>Endpoint</span></div>'+
      '<div class="lp-numbers"><span>Full sum</span><output data-lp="endpoint"></output></div></section></div>';
    const get = key => host.querySelector('[data-lp="'+key+'"]');
    const figures = [...host.querySelectorAll('.lp-dials figure')];
    const input = get('angle'), play = get('play');
    input.addEventListener('input', () => onSelect({t: Number(input.value) * Math.PI / 180}));
    play.addEventListener('click', onTogglePlay);
    let lastN, lastR, scale;
    const X = point => 180 + point.re * scale, Y = point => 117 - point.im * scale;

    function render(S) {
      const {n, j, r, t} = S, terms = M.terms(n,r,t), term = terms[j];
      const {p,q,k} = term;
      if (n !== lastN || r !== lastR) {
        // One fixed, isotropic scale throughout a turn and for every choice of j.
        const limit = terms.reduce((v,entry) => v + entry.coefficient.re, 0);
        scale = 94 / limit;
        get('ticks').innerHTML = [-1,1].map(sign => {
          const label = round(sign * limit);
          const x = 180 + sign * 94, y = 117 - sign * 94;
          return '<path class="lp-axes" d="M'+x+' 114v6M177 '+y+'h6"/>'+
            '<text x="'+x+'" y="135" text-anchor="middle">'+label+'</text>';
        }).join('');
        const path = [];
        for (let i = 0; i <= 256; i++) {
          const w = M.joukowski(r,turn*i/256);
          const value = M.legendre(n,w);
          path.push((i?'L':'M') + X(value).toFixed(2) + ' ' + Y(value).toFixed(2));
        }
        get('path').setAttribute('d',path.join(' ')+'Z');
        lastN=n; lastR=r;
      }
      [p,-q,k].forEach((mode,i) => {
        const angle = degrees(mode*t);
        figures[i].querySelector('.lp-pointer').setAttribute('transform','rotate('+(-angle)+' 50 50)');
        figures[i].querySelector('output').textContent = ['pt','−qt','mt'][i] + ' = ' + angle + '°';
      });
      const lengthA = M.alpha(p) * r**p, lengthB = M.alpha(q) * r**(-q);
      get('lengths').textContent = round(lengthA)+' × '+round(lengthB)+' ≈ '+round(lengthA*lengthB);
      get('selected').textContent = complex(term.value);
      let head=origin, chain='', selectedArrow='';
      terms.forEach(entry => {
        const end=M.add(head,entry.value);
        const active=entry.j===j;
        const segment=drawArrow(X(head),Y(head),X(end),Y(end),active?colour.product:colour.other);
        if (active) selectedArrow=segment;
        else chain+=segment;
        head=end;
      });
      get('arrows').innerHTML=chain+selectedArrow;
      const total=M.packet(n,r,t);
      get('tip').setAttribute('cx',X(total)); get('tip').setAttribute('cy',Y(total));
      get('endpoint').textContent=complex(total);
      input.value=degrees(t);
      get('degrees').textContent='t = '+degrees(t)+'°';
      play.textContent=S.playing?'Pause rotation':'Play rotation';
      play.setAttribute('aria-pressed',String(S.playing));
    }
    return {render};
  };
})();
