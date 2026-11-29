/* The coefficients of s^n are assembled from p+q=n. The powers of z add to p-q. */
(() => {
  'use strict';
  const formatTick = x => Number(x.toPrecision(3)).toString();
  const signed = x => x < 0 ? '−' + Math.abs(x) : String(x);
  function fractionMath(value) {
    const [num, den] = value.split('/');
    return den ? '<mfrac><mn>' + num + '</mn><mn>' + den + '</mn></mfrac>' : '<mn>' + num + '</mn>';
  }
  function chartScale(value) {
    const unit = 10 ** Math.floor(Math.log10(value));
    return ([1, 2, 5, 10].find(a => a * unit >= value) || 10) * unit;
  }
  function add(tag, className, parent) {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  }

  window.createLaurentBars = (host, {M, onSelect, fraction, compact = false}) => {
    host.classList.add('lb-bars');
    host.classList.toggle('lb-compact', compact);
    const controls = (group, choices) => '<div class="lb-buttons" role="group" aria-label="' + group + '">' +
      choices.map(([value, label]) => '<button type="button" data-lb-action="' + value + '">' + label + '</button>').join('') + '</div>';
    host.innerHTML = `
      <div class="lb-heading">
        <h3>Pair the factor coefficients</h3>
        ${compact ? '' : controls('Arrange the second factor', [['original','Original order'],['align','Align the factors']])}
      </div>
      <p data-lb="instruction"></p>
      <div class="lb-scroll" data-lb="factor-scroll" tabindex="0" aria-label="Factor and product plots">
        <div class="lb-factor-charts" data-lb="factors"></div>
      </div>
      <p class="lb-overlap-note" data-lb="overlap-note"></p>
      <div class="lb-inspect">
        <span class="lb-key">Selected pair</span>
        <div data-lb="equation" aria-live="polite" aria-atomic="true"></div>
      </div>
      ${compact ? '' : `
      <section class="lb-spectrum">
        <div class="lb-heading">
          <h3>Place each product at its frequency</h3>
          ${controls('Frequency bar height', [['weight','Laurent weights'],['boundary','Boundary amplitudes']])}
        </div>
        <p data-lb="spectrum-note"></p>
        <div class="lb-support" data-lb="support">
          <div><strong class="lb-kept-key">Kept</strong><span data-lb="kept-modes"></span></div>
          <div><strong class="lb-zero-key">Exactly zero</strong><span data-lb="zero-modes"></span></div>
        </div>
        <div class="lb-scroll" data-lb="spectrum-scroll" tabindex="0" aria-label="All integer frequency bins">
          <div data-lb="spectrum"></div>
        </div>
        <div class="lb-frequency-value" data-lb="frequency-value"></div>
        <div class="lb-why-zero" data-lb="zero-reason" aria-live="polite" aria-atomic="true"></div>
      </section>`}`;
    const get = name => host.querySelector('[data-lb="' + name + '"]');
    const rows = {};
    let state, renderedN, renderedJ, renderedRadius, renderedAligned, renderedBoundary;
    let aligned = true, boundary = false, inspectedZero = null;

    function makeRow(key, title, axis, parent) {
      const figure = add('figure', 'lb-row lb-' + key, parent);
      const caption = add('figcaption', 'lb-caption', figure);
      caption.innerHTML = '<span class="lb-swatch"></span><strong>' + title + '</strong><span class="lb-axis">' + axis + '</span>';
      const plot = add('div', 'lb-plot', figure);
      const scale = add('div', 'lb-scale', plot);
      scale.setAttribute('aria-hidden', 'true');
      scale.innerHTML = '<span></span><span></span><span>0</span>';
      const columns = add('div', 'lb-columns', plot);
      columns.setAttribute('role','group');
      columns.setAttribute('aria-label', figure.textContent.trim());
      rows[key] = {figure, caption, columns, scale, cells:[]};
    }
    makeRow('first', 'First factor · α<sub>p</sub>', 'degree p', get('factors'));
    makeRow('second', 'Second factor · α<sub>q</sub>', 'degree q', get('factors'));
    makeRow('product', 'Product · α<sub>p</sub>α<sub>q</sub>', 'column p', get('factors'));
    if (!compact) makeRow('output', 'Laurent weights', 'frequency m = p − q', get('spectrum'));

    function setColumns(row, count, gapAt, minCell, inactiveClass = 'lb-gap') {
      row.columns.replaceChildren();
      row.columns.style.setProperty('--lb-count', count);
      row.columns.style.setProperty('--lb-min-cell', minCell + 'px');
      row.cells = Array.from({length:count}, (_, i) => {
        const gap = gapAt(i);
        const interactive = !gap || row === rows.output;
        const cell = add(interactive ? 'button' : 'div', gap ? 'lb-cell ' + inactiveClass : 'lb-cell', row.columns);
        if (interactive) cell.type='button';
        cell.innerHTML = '<span class="lb-track"><span class="lb-bar"></span></span><span class="lb-tick"></span><span class="lb-height"></span>';
        return cell;
      });
    }
    function cellData(cell, {height, max, index, pair, answer, label}) {
      const visibleHeight = answer.length > 7 ? '≈' + formatTick(height) : answer;
      cell.style.setProperty('--lb-height', (100 * height / max) + '%');
      cell.querySelector('.lb-tick').textContent = signed(index);
      cell.querySelector('.lb-height').textContent = visibleHeight;
      cell.title = label;
      cell.setAttribute('aria-label', label);
      if (pair !== undefined) cell.dataset.lbJ = pair;
    }
    function setScale(row, max) {
      row.scale.children[0].textContent = formatTick(max);
      row.scale.children[1].textContent = formatTick(max/2);
    }
    function factors(n) {
      const last = Math.max(4, n), previousPositions = new Map();
      for (const cell of rows.second.cells) {
        if (cell.dataset.lbQ !== undefined) previousPositions.set(Number(cell.dataset.lbQ), cell.getBoundingClientRect().left);
      }
      for (const key of ['first','second','product']) {
        setColumns(rows[key], last+1, p=>p>n, 49, 'lb-outside');
        setScale(rows[key],1);
      }
      host.style.setProperty('--lb-factor-min', (34 + (last+1)*49) + 'px');
      get('instruction').textContent = aligned ?
        'Read p from left to right. The second row runs backwards, with q = 0 directly under p = n. Increase n by one and it slides one column right. Each overlap gives one product. All three height scales run from 0 to 1.' :
        'Read both coefficient sequences from degree zero upwards. Align the factors to reverse the second row and slide its zero to p = n. Each height scale runs from 0 to 1.';
      rows.product.figure.hidden = !aligned;
      for (let p=0; p<=last; p++) {
        const first = M.alpha(p), answer = fraction(first,p,false), paired = p<=n;
        cellData(rows.first.cells[p], {height:first,max:1,index:p,pair:paired ? n-p : undefined,answer,
          label:'First degree p = ' + p + ', weight ' + answer + (paired ? '. Select partner q = ' + (n-p) : '. Outside the selected degree.')});
        const q=aligned ? n-p : p, second=rows.second.cells[p];
        if (q>=0) {
          second.dataset.lbQ=q;
          const v=M.alpha(q), label=fraction(v,q,false);
          cellData(second,{height:v,max:1,index:q,pair:paired ? q : undefined,answer:label,
            label:'Second degree q = ' + q + ', weight ' + label + (paired ? '. Select partner p = ' + (n-q) : '. Outside the selected degree.')});
        } else {
          second.classList.add('lb-unpaired');
          cellData(second,{height:0,max:1,index:q,answer:'—',label:'q = ' + signed(q) + '. No term has negative degree in s.'});
        }
        if (paired) {
          const height=first*M.alpha(n-p), label=fraction(height,n,false);
          cellData(rows.product.cells[p],{height,max:1,index:p,pair:n-p,answer:label,
            label:'Product for p = ' + p + ', q = ' + (n-p) + ', weight ' + label});
        } else {
          rows.product.cells[p].classList.add('lb-unpaired');
          cellData(rows.product.cells[p],{height:0,max:1,index:p,answer:'—',label:'p = ' + p + '. No partner at degree n = ' + n});
        }
      }
      get('overlap-note').textContent = aligned ?
        'The product row shows the ' + (n+1) + (n===0 ? ' pair' : ' pairs') + ' with p + q = ' + n +
          '. Each contributes a positive weight.' + (n<last ? ' A dash marks a missing partner.' : '') :
        'Each row is in its own degree order. Select a bar to highlight its partner, then align the rows to place that pair in one column.';
      if (previousPositions.size && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        for (const cell of rows.second.cells) {
          const oldX=previousPositions.get(Number(cell.dataset.lbQ));
          if (oldX===undefined) continue;
          const dx=oldX-cell.getBoundingClientRect().left;
          if (dx && cell.animate) cell.animate([{transform:'translateX(' + dx + 'px)'},{transform:'translateX(0)'}],{duration:340,easing:'ease-out'});
        }
      }
    }
    function updateSupport(n, terms) {
      const kept = terms.map(v=>v.k).reverse();
      const missing = kept.slice(1).map(m=>m-1);
      get('kept-modes').textContent = n===0 ? 'm = 0' :
        (n%2 ? 'Odd' : 'Even') + ' frequencies · ' + kept.map(signed).join(', ');
      get('zero-modes').textContent = n===0 ? 'Every integer m other than 0.' :
        (n%2 ? 'Even' : 'Odd') + ' within this range · ' + missing.map(signed).join(', ') +
        '. Every |m| > ' + n + ' also has coefficient zero.';
    }
    function showZeroReason(n, j) {
      const row = rows.output;
      const kept = n-2*j;
      const example = n===0 ? 1 : kept===-n ? kept+1 : kept-1;
      const m = inspectedZero ?? example;
      for (const cell of row.cells) {
        if (!cell.hasAttribute('data-lb-zero')) continue;
        const active = inspectedZero===Number(cell.dataset.lbZero);
        cell.setAttribute('aria-pressed',String(active));
        cell.tabIndex = Number(cell.dataset.lbZero)===m ? 0 : -1;
      }
      const numerator = n-m;
      const quotient = '<math><mrow>'+(numerator<0?'<mo>−</mo>':'')+
        fractionMath(Math.abs(numerator)+'/2')+'</mrow></math>';
      get('zero-reason').innerHTML = '<strong>Why is m = '+signed(m)+' absent?</strong> '+
        '<span>It would require <math><mrow><mi>j</mi><mo>=</mo><mfrac><mrow><mi>n</mi><mo>−</mo><mi>m</mi></mrow><mn>2</mn></mfrac>'+
        '<mo>=</mo><mfrac><mrow><mn>'+n+'</mn><mo>'+(m<0?'+':'−')+'</mo><mn>'+Math.abs(m)+'</mn></mrow><mn>2</mn></mfrac></mrow></math> = '+quotient+
        '. '+(n===0 ? 'Degree zero has the single index j = 0.' : 'The allowed indices are the integers from 0 to '+n+'.')+'</span>';
    }
    function spectrum(n,r,terms) {
      const row=rows.output;
      const max=chartScale(Math.max(...terms.map(v=>v.weight*(boundary?v.radial:1))));
      if (renderedN!==n) {
        setColumns(row,2*n+1,i=>i%2===1,40);
        get('spectrum').style.minWidth = (34 + (2*n+1)*40) + 'px';
        updateSupport(n,terms);
      }
      row.caption.querySelector('strong').textContent = boundary ? 'Boundary amplitudes' : 'Laurent weights';
      get('spectrum-note').innerHTML = boundary ?
        'Height is α<sub>n,j</sub>ϱ<sup>m</sup> at radius ϱ = ' + r + '. Changing the angle turns each term while its length stays fixed.' :
        'The kept pairs give m = n − 2j for j = 0,…,n. Each solid bar has height α<sub>n,j</sub>.';
      setScale(row,max);
      row.cells.forEach((cell,i) => {
        const m=i-n, j=(n-m)/2;
        if (!Number.isInteger(j)) {
          cell.dataset.lbZero=String(m);
          cellData(cell,{height:0,max,index:m,answer:'0',label:'Explain why frequency m = ' + signed(m) + ' has coefficient zero'});
          return;
        }
        const v=terms[j], height=v.weight*(boundary?v.radial:1);
        const answer=boundary ? formatTick(height) : fraction(v.weight,n,false);
        cellData(cell,{height,max,index:m,pair:j,answer,label:'Frequency m = ' + signed(m) + ', ' +
          (boundary ? 'amplitude approximately ' : 'weight ') + answer + '. Select pair p = ' + v.p + ', q = ' + v.q});
      });
    }
    function mark(j) {
      for (const row of Object.values(rows)) {
        row.cells.forEach(cell => {
          if (!cell.hasAttribute('data-lb-j')) return;
          const selected = Number(cell.dataset.lbJ)===j;
          cell.setAttribute('aria-pressed',String(selected));
          cell.tabIndex=selected ? 0 : -1;
        });
      }
    }
    function selected(n,j,r,terms) {
      const v=terms[j];
      const a=fraction(M.alpha(v.p),v.p), b=fraction(M.alpha(v.q),v.q), c=fraction(v.weight,n);
      const math = '<math><mrow><mstyle mathcolor="var(--positive)">' + fractionMath(a) + '</mstyle><mo>×</mo><mstyle mathcolor="var(--rose)">' +
        fractionMath(b) + '</mstyle><mo>=</mo>' + fractionMath(c) + '</mrow></math>';
      get('equation').innerHTML = '<span>p = ' + v.p + ', q = ' + v.q + '</span>' + math;
      if (!compact) {
        get('frequency-value').innerHTML = '<span>Kept pair · m = ' + v.p + ' − ' + v.q + ' = <strong>' + signed(v.k) + '</strong></span>' +
          '<span>Laurent coefficient <b>' + c + '</b></span>' +
          (boundary ? '<span>Boundary amplitude <b>' + c + ' × ' + r + '<sup>' + signed(v.k) + '</sup> ≈ ' + formatTick(v.weight*v.radial) + '</b></span>' : '');
      }
    }
    function render(S) {
      state=S;
      const {n,j,r}=S, degreeChanged=n!==renderedN, alignmentChanged=aligned!==renderedAligned;
      const spectrumChanged=!compact && (degreeChanged || r!==renderedRadius || boundary!==renderedBoundary);
      if (!degreeChanged && !alignmentChanged && !spectrumChanged && renderedJ===j) return;
      if (degreeChanged || j!==renderedJ) inspectedZero=null;
      const terms=M.terms(n,r,0);
      if (degreeChanged || alignmentChanged) factors(n);
      if (spectrumChanged) spectrum(n,r,terms);
      mark(j);
      selected(n,j,r,terms);
      if (!compact) showZeroReason(n,j);
      host.querySelectorAll('[data-lb-action]').forEach(button=>{
        const action=button.dataset.lbAction;
        const active=action==='align'?aligned:action==='original'?!aligned:action==='boundary'?boundary:!boundary;
        button.setAttribute('aria-pressed',String(active));
      });
      renderedN=n; renderedJ=j; renderedRadius=r; renderedAligned=aligned; renderedBoundary=boundary;
    }
    host.addEventListener('click', event=>{
      const missing=event.target.closest('button[data-lb-zero]');
      if (missing) {
        inspectedZero=Number(missing.dataset.lbZero);
        showZeroReason(state.n,state.j);
        return;
      }
      const bar=event.target.closest('button[data-lb-j]');
      if (bar) {
        if (!compact && inspectedZero!==null) {
          inspectedZero=null;
          showZeroReason(state.n,Number(bar.dataset.lbJ));
        }
        onSelect({j:Number(bar.dataset.lbJ)});
        return;
      }
      const toggle=event.target.closest('button[data-lb-action]');
      if (!toggle || !state) return;
      const action=toggle.dataset.lbAction;
      if (action==='align' || action==='original') aligned=action==='align';
      else boundary=action==='boundary';
      render(state);
    });
    host.addEventListener('keydown',event=>{
      const bar=event.target.closest('button[data-lb-j],button[data-lb-zero]');
      if (!bar || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const selector=bar.hasAttribute('data-lb-zero') ? 'button[data-lb-zero]' : 'button[data-lb-j]';
      const buttons=Array.from(bar.parentElement.querySelectorAll(selector));
      const step=event.key==='ArrowRight'?1:-1;
      const index=event.key==='Home'?0:event.key==='End'?buttons.length-1:
        Math.max(0,Math.min(buttons.length-1,buttons.indexOf(bar)+step));
      event.preventDefault();
      const next=buttons[index];
      next.focus();
      next.click();
    });
    return {render};
  };
})();
