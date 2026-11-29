/* Inspect coefficient extraction on the product grid before aligning the two factors. */
(() => {
  'use strict';

  window.createDegreeProductFilter = (host, {M, fraction, typeset, onSelect}) => {
    host.classList.add('df-lab');
    host.innerHTML = `
      <div class="df-heading"><h3>Which products survive?</h3>
        <div class="df-views" role="group" aria-label="Products displayed">
          <button type="button" data-df-view="all" aria-pressed="true">All products</button>
          <button type="button" data-df-view="kept" aria-pressed="false">Kept only</button>
        </div>
      </div>
      <p class="df-criterion" data-df="criterion"></p>
      <div class="df-layout">
        <div>
          <div class="df-matrix-scroll">
            <div class="df-axis-title">First degree <i>p</i> →</div>
            <div data-df="matrix" role="group" aria-label="Product pairs, first degree across, second degree upwards"></div>
          </div>
          <div class="df-legend">
            <span><b class="df-symbol df-good">✓</b> Kept</span>
            <span><b class="df-symbol df-other">×</b> Other degree</span>
            <span><b class="df-symbol df-dot">◆</b> Pair in the bars</span>
          </div>
          <p class="df-count" data-df="count"></p>
        </div>
        <div class="df-inspector">
          <p class="df-help">Pick a square to check its powers of <i>s</i> and <i>z</i>.</p>
          <div class="df-card df-card-keep">
            <h4>✓ Kept <span data-df="keep-degree"></span></h4>
            <p data-df="keep-reason"></p>
            <div class="df-equation" data-df="keep-equation"></div>
          </div>
          <div class="df-card df-card-drop">
            <h4>× Filtered out <span data-df="drop-degree"></span></h4>
            <p data-df="drop-reason"></p>
            <div class="df-equation" data-df="drop-equation"></div>
          </div>
          <p class="df-selection-note" data-df="live" aria-live="polite" aria-atomic="true"></p>
        </div>
      </div>`;
    const el = key => host.querySelector('[data-df="'+key+'"]');
    const grid = el('matrix');
    let n, j, probe, pinned = false, keptOnly = false;
    const keyOf = (p,q) => grid.querySelector('[data-df-p="'+p+'"][data-df-q="'+q+'"]');
    const active = () => ({p:n-j, q:j});
    const retained = pair => pair.p + pair.q === n;

    function drawMatrix() {
      const width = n+2;
      let markup = '<span class="df-axis df-q" aria-label="Second degree q, increasing upwards">q ↑</span>';
      for (let p=0; p<width; p++) markup += '<span class="df-axis">'+p+'</span>';
      for (let q=width-1; q>=0; q--) {
        markup += '<span class="df-axis">'+q+'</span>';
        for (let p=0; p<width; p++) {
          const keep = p+q===n;
          const label = 'p = '+p+', q = '+q+', total degree '+(p+q)+', '+(keep?'kept':'filtered out at degree '+n);
          markup += '<button type="button" class="df-cell" data-df-p="'+p+'" data-df-q="'+q+'" data-df-kept="'+keep+
            '" aria-pressed="false" aria-label="'+label+'" title="'+label+'" tabindex="-1">'+(keep?'✓':'×')+'</button>';
        }
      }
      grid.style.setProperty('--df-width',width);
      grid.innerHTML = markup;
      el('criterion').innerHTML = 'Taking the coefficient of <i>s</i><sup>'+n+'</sup> keeps every pair with <b>p + q = '+n+'</b>. Each other product belongs to its own power of <i>s</i>.';
      el('count').textContent = (n+1)+' of the '+(width*width)+' squares shown '+(n===0?'is kept':'are kept')+'. The full product continues past the edges.';
    }

    const pow = (v, k) => k===0?'':k===1?v:v+'^{'+k+'}';
    function showExample(prefix, pair) {
      const {p,q} = pair, d=p+q, m=p-q;
      const weight=fraction(M.alpha(p)*M.alpha(q),d,true);
      const base = (weight === '1' && (d || m)) ? '' : weight;
      const answer = (weight === '1' && m) ? '' : weight;
      const keep = d===n;
      el(prefix+'-degree').textContent='(p, q) = ('+p+', '+q+')';
      el(prefix+'-reason').textContent = keep ?
        p+' + '+q+' = '+n+'. Its Laurent frequency is '+p+' − '+q+' = '+m+'.' :
        p+' + '+q+' = '+d+'. This product contributes to degree '+d+'. At degree '+n+' it contributes zero.';
      const equation=el(prefix+'-equation');
      window.MathJax?.typesetClear?.([equation]);
      equation.textContent='\\( [s^{'+n+'}]\\!\\left('+base+pow('s',d)+pow('z',m)+'\\right)='+ (keep ? answer+pow('z',m) : '0')+' \\)';
      return equation;
    }

    function paint() {
      if (keptOnly && !retained(probe)) { probe=active(); pinned=false; }
      host.classList.toggle('df-kept-only', keptOnly);
      host.querySelectorAll('[data-df-view]').forEach(b=>b.setAttribute('aria-pressed',String((b.dataset.dfView==='kept')===keptOnly)));
      grid.querySelectorAll('button').forEach(b=>{
        const p=Number(b.dataset.dfP), q=Number(b.dataset.dfQ);
        const isProbe = p===probe.p && q===probe.q;
        b.tabIndex=isProbe?0:-1;
        b.setAttribute('aria-pressed',String(isProbe));
        b.classList.toggle('df-shared',p===n-j && q===j);
        b.disabled=keptOnly && p+q!==n;
      });
      const keep=retained(probe) ? probe : probe.p<=n ? {p:probe.p,q:n-probe.p} : active();
      const drop=retained(probe) ? {p:probe.p,q:probe.q+1} : probe;
      typeset([showExample('keep',keep),showExample('drop',drop)]);
      el('live').textContent = 'Outlined square ('+probe.p+', '+probe.q+') '+(retained(probe)?'survives at degree '+n+'.':'is filtered out at degree '+n+'.');
    }

    function inspect(p,q) {
      probe={p,q}; pinned=true;
      if (retained(probe) && j!==q) onSelect({j:q});
      else paint();
    }
    host.addEventListener('click',event=>{
      const toggle=event.target.closest('[data-df-view]');
      if (toggle) {
        keptOnly=toggle.dataset.dfView==='kept';
        paint();
        return;
      }
      const b=event.target.closest('.df-cell');
      if (b) inspect(Number(b.dataset.dfP), Number(b.dataset.dfQ));
    });
    grid.addEventListener('keydown',event=>{
      const b=event.target.closest('.df-cell');
      if (!b || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)) return;
      event.preventDefault();
      let p=Number(b.dataset.dfP), q=Number(b.dataset.dfQ);
      if (keptOnly) {
        if (event.key==='Home') p=0;
        else if (event.key==='End') p=n;
        else p+=['ArrowLeft','ArrowUp'].includes(event.key)?-1:1;
        p=Math.max(0,Math.min(n,p)); q=n-p;
      } else {
        if (event.key==='Home') p=0;
        if (event.key==='End') p=n+1;
        if (event.key==='ArrowLeft') p--;
        if (event.key==='ArrowRight') p++;
        if (event.key==='ArrowUp') q++;
        if (event.key==='ArrowDown') q--;
        p=Math.max(0,Math.min(n+1,p)); q=Math.max(0,Math.min(n+1,q));
      }
      inspect(p,q);
      keyOf(p,q).focus();
    });
    function render(S) {
      if (S.n===n && S.j===j) return;
      const newDegree=S.n!==n, hadFocus=grid.contains(document.activeElement);
      n=S.n; j=S.j;
      if (!pinned || (!newDegree && (probe.q!==j || !retained(probe))) || probe.p>n+1 || probe.q>n+1) {
        probe=active(); pinned=false;
      }
      if (newDegree) drawMatrix();
      paint();
      if (hadFocus) keyOf(probe.p,probe.q).focus({preventScroll:true});
    }
    function followSelection() {
      pinned=false;
      if (n!==undefined) { probe=active(); paint(); }
    }
    return {render,followSelection};
  };
})();
