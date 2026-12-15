/* A shared angular probe for the ellipse and its Joukowski pullback. */
(() => {
  'use strict';
  const tau = 2 * Math.PI;
  const T = String.raw;
  const samples = 240;
  const fmt = x => Math.abs(x) < 1e-12 ? '0' : Number(x.toPrecision(4)).toString();
  const showComplex = z => fmt(z.re) + (z.im < 0 ? ' − ' : ' + ') + fmt(Math.abs(z.im)) + 'i';
  const glyph = x => x.toFixed(2);
  const path = points => points.map(([x,y],i) => (i ? 'L' : 'M') + glyph(x) + ',' + glyph(y)).join(' ');

  function chart(name) {
    return `<figure class="lw-pane"><figcaption>${name === 'ellipse' ? 'Ellipse boundary' : 'Circle after pullback'}</figcaption>
      <svg data-lw-plane="${name}" viewBox="0 0 300 210" role="img" aria-label="${name === 'ellipse' ? 'Ellipse' : 'Circle'} with a signed wave height and moving sample">
        <path class="lw-axes" d=""></path><path class="lw-mesh"></path>
        <path class="lw-rim"></path><g data-interval-host></g><path class="lw-ridge"></path><path class="lw-sweep"></path>
        <circle class="lw-source-dot" r="3.8"/><line class="lw-stalk"/><circle class="lw-base" r="3.2"/><circle class="lw-tip" r="4.1"/>
      </svg><output data-lw-point="${name}"></output></figure>`;
  }

  function makeDrawing(svg, ellipse) {
    const node = selector => svg.querySelector(selector);
    const axes=node('.lw-axes'), mesh=node('.lw-mesh'), rim=node('.lw-rim'), ridge=node('.lw-ridge');
    const sweep=node('.lw-sweep'), stalk=node('.lw-stalk'), base=node('.lw-base'), tip=node('.lw-tip');
    const source=node('.lw-source-dot');
    let ground, lift, height, toes, sampledTops;
    function setProfile(values) {
      const ribs=[], tops=[];
      for (let i=0;i<=samples;i++) {
        const [x,y]=toes[i], yy=y-lift*values[i];
        tops.push([x,yy]);
        if (i % 5 === 0 && i < samples) ribs.push(`M${glyph(x)},${glyph(y)}V${glyph(yy)}`);
      }
      mesh.setAttribute('d',ribs.join(' '));
      ridge.setAttribute('d',path(tops)+'Z');
      return tops;
    }
    function configure(r, readHeight, scale) {
      const major = ellipse ? (r+1/r)/2 : r;
      const minor = ellipse ? (r-1/r)/2 : r;
      const px=124/r,view=window.ConfocalView.create({scale:px}),source=view.illustrated?px:view.focal;
      const [ax,ay]=ellipse?view.axes(r):[source*major,source*minor],by=ay*.46;
      const guide=node('[data-interval-host]');guide.replaceChildren();
      if(ellipse)window.ConfocalView.drawFocalGuide(guide,{cx:150,cy:105,focal:view.focal},'#ff7189');
      ground = t => [150+ax*Math.cos(t),105-by*Math.sin(t)];
      height = readHeight;
      lift = 36/scale;
      const values=[];
      toes=[];
      for (let i=0;i<=samples;i++) {
        const t=i*tau/samples;
        toes.push(ground(t)); values.push(height(t));
      }
      sampledTops=setProfile(values);
      axes.setAttribute('d',`M${150-ax-10},105H${150+ax+10} M150,${105-by-9}V${105+by+9}`);
      rim.setAttribute('d',path(toes)+'Z');
    }
    function probe(t, shifted) {
      let x,y,yy;
      svg.classList.toggle('lw-is-sweeping',!!shifted);
      if (shifted) {
        // The fixed reference point reads the physical value at source angle t.
        setProfile(shifted);
        [x,y]=toes[0]; yy=y-lift*shifted[0];
        const [sx,sy]=ground(t);
        source.setAttribute('cx',glyph(sx));source.setAttribute('cy',glyph(sy));
      } else {
        // Only the travelling probe and its wake change on a fixed profile.
        const index=Math.floor(t*samples/tau), points=[];
        for (let i=index-23; i<=index; i++) points.push(sampledTops[(i%samples+samples)%samples]);
        [x,y]=ground(t); yy=y-lift*height(t);
        points.push([x,yy]); sweep.setAttribute('d',path(points));
      }
      for (const [el,attrs] of [[stalk,{x1:x,y1:y,x2:x,y2:yy}],[base,{cx:x,cy:y}],[tip,{cx:x,cy:yy}]]) {
        for (const [attr,val] of Object.entries(attrs)) el.setAttribute(attr,glyph(val));
      }
    }
    return {configure,probe};
  }

  window.createLaurentBoundaryWaves = (host,{M,typeset,fraction,weighted=false,onTogglePlay}) => {
    host.classList.add('lw-boundary');
    host.innerHTML=`<h3>Follow a Fourier wave from the ellipse to the circle</h3>
      <p class="lw-intro">Start at the gold point on the ellipse. The point on the circle maps to it under \\(\\mathit{Jouk}\\). Pulling the boundary values back lets us read them at the circle angle \\(t\\).</p>
      <div class="lw-identity">\\(\\omega=\\Gamma_{\\varrho}(t)=\\mathit{Jouk}(z),\\quad z=\\varrho e^{it}\\)</div>
      <div class="lw-buttons" role="group" aria-label="Wave to trace">
        <button type="button" data-lw-kind="first">First factor term</button>
        <button type="button" data-lw-kind="second">Second factor term</button>
        <button type="button" data-lw-kind="term">Selected product</button>
        <button type="button" data-lw-kind="sum">Full sum</button>
      </div>
      <div class="lw-equation" data-lw="equation"></div>
      <p class="lw-brief" data-lw="brief"></p>
      <div class="lw-tools">
        <div class="lw-buttons" role="group" aria-label="Component shown as height">
          <button type="button" data-lw-part="re">Real height</button><button type="button" data-lw-part="im">Imaginary height</button>
        </div>
        <div class="lw-buttons" role="group" aria-label="How the wave moves">
          <button type="button" data-lw-frame="trace">Trace one point</button><button type="button" data-lw-frame="sweep">Play whole wave</button>
        </div>
        <button type="button" data-lw="play">Play rotation</button>
      </div>
      <label>Ellipse view <select data-confocal-size><option value="illustration">Short interval</option><option value="1">True scale</option><option value="2">True scale · half size</option><option value="3">True scale · one-third size</option></select></label><div class="lw-charts">${chart('ellipse')}${chart('circle')}</div>
      <div class="lw-read"><span data-lw="angle"></span><strong data-lw="height"></strong><span data-lw="scale"></span></div>
      <p class="lw-caption" data-lw="caption">Both rims show zero height in the same tilted view. The rose curve gives the chosen component. Watch the gold stem rise and fall as the point travels around the stationary wave.</p>
      <p data-lw="edge" class="lw-edge" hidden></p>`;
    const get = key => host.querySelector('[data-lw="'+key+'"]');
    const drawing=plane=>makeDrawing(host.querySelector('[data-lw-plane="'+plane+'"]'),plane==='ellipse');
    const ellipse=drawing('ellipse'), circle=drawing('circle');
    const ePoint=host.querySelector('[data-lw-point="ellipse"]'), cPoint=host.querySelector('[data-lw-point="circle"]');
    let mode='term', component='re', frame='trace', lastKey='', previous, circleValue, angles;
    const shifted=new Float64Array(samples+1);
    function configure(S) {
      const {n,j,r}=S;
      const amplitude=weighted ? M.polar(S.mag,S.phi) : {re:1,im:0};
      const terms=M.terms(n,r,0,amplitude), v=terms[j];
      const degreePower=mode==='first'?v.p:mode==='second'?-v.q:v.k;
      const coefficient=mode==='first' ? {re:M.alpha(v.p)*r**v.p,im:0} :
        mode==='second' ? {re:M.alpha(v.q)*r**(-v.q),im:0} : v.coefficient;
      const isSum=mode==='sum', pref=weighted?'a_n(f)':'';
      const peak=isSum?terms.reduce((sum,item)=>sum+M.abs(item.coefficient),0):M.abs(coefficient);
      const evaluate=(c,k,t)=>M.mul(c,M.polar(1,k*t));
      circleValue=isSum ? t=>M.packet(n,r,t,amplitude) : t=>evaluate(coefficient,degreePower,t);
      const ellipseValue=isSum ? t=>M.mul(amplitude,M.legendre(n,M.joukowski(r,t))) : circleValue;
      // At site u, e^{ik(u+t)} = e^{ikt} e^{iku}. Cache the spatial
      // phases so an animation frame only needs two trig calls per mode.
      angles=(isSum ? terms : [{k:degreePower,coefficient}]).map(item=>{
        const cos=new Float64Array(samples+1), sin=new Float64Array(samples+1);
        for (let i=0;i<=samples;i++) {
          const u=i*tau/samples;
          cos[i]=Math.cos(item.k*u);sin[i]=Math.sin(item.k*u);
        }
        return {k:item.k,coefficient:item.coefficient,cos,sin};
      });
      ellipse.configure(r,t=>ellipseValue(t)[component],peak||1);
      circle.configure(r,t=>circleValue(t)[component],peak||1);

      const weight=fraction(v.weight,n,true);
      let formula, detail;
      if (mode==='first' || mode==='second') {
        const first=mode==='first', d=first?v.p:v.q, zPow=first?'p':'-q';
        formula=T`\alpha_{${first?'p':'q'}}z^{${zPow}}=\alpha_{${d}}\varrho^{${degreePower}}e^{i(${degreePower})t}`;
        detail=first?`The first binomial factor supplies generating degree ${v.p}. Its boundary phase turns through ${v.p}t.`:
          `The second binomial factor supplies generating degree ${v.q}. The reciprocal power turns its phase through −${v.q}t.`;
      } else if (isSum) {
        formula=T`${pref}P_n(\Gamma_{\varrho}(t))=${pref}\sum_{j=0}^n\alpha_{n,j}\varrho^{n-2j}e^{i(n-2j)t}`;
        detail=`All ${n+1} products with p + q = ${n} contribute. The ellipse plot evaluates the polynomial there. The circle plot adds its Fourier modes. Their heights agree point by point.`;
      } else {
        formula=T`${pref}\alpha_{${v.p}}\alpha_{${v.q}}z^{${v.p}}z^{-${v.q}}=${pref}\,${weight}\,\varrho^{${v.k}}e^{i(${v.k})t}`;
        detail=`The degrees add to ${v.p} + ${v.q} = ${n}, so the product survives. The frequency is ${v.p} − ${v.q} = ${v.k}.`+(weighted?' The Legendre coefficient scales and rotates this product.':'');
      }
      if (!isSum && peak>0) detail+=degreePower===0?' This wave is constant around the boundary.':
        ` Its phase makes ${Math.abs(degreePower)} ${degreePower>0?'anticlockwise':'clockwise'} turn${Math.abs(degreePower)===1?'':'s'} on one circuit.`;
      if (peak===0) detail+=' The Legendre coefficient is zero, so every displayed height is zero.';
      get('brief').textContent=detail;
      const eq=get('equation');
      window.MathJax?.typesetClear?.([eq]);
      eq.textContent='\\('+formula+'\\)';
      typeset([eq]);
      get('scale').textContent=peak===0?'Zero amplitude · both heights are zero':'Same height scale · full height = '+fmt(peak);
      get('edge').hidden=r!==1;
      if (r===1) get('edge').textContent='At radius one the ellipse collapses to [−1, 1]. The two semicircles traverse that segment in opposite directions. A single phase can give two readings over one real point. The complete polynomial agrees there.';
    }
    function render(S) {
      previous=S;
      const key=[S.n,S.j,S.r,window.ConfocalView.mode,weighted?S.mag:1,weighted?S.phi:0,mode,component,frame].join('/');
      if (key!==lastKey) {
        configure(S);lastKey=key;
        const sweeping=frame==='sweep';
        get('caption').textContent=sweeping
          ? 'The rose wave now sweeps around both rims. At each rim angle u, the height comes from angle u + t on the original boundary. The fixed gold stem at u = 0 reads the value at the moving mint point. This shifts the angular origin of the same boundary function.'
          : 'Both rims show zero height in the same tilted view. The rose curve gives the chosen component. Watch the gold stem rise and fall as the point travels around the stationary wave.';
        for (const b of host.querySelectorAll('[data-lw-frame]')) b.setAttribute('aria-pressed',String(b.dataset.lwFrame===frame));
        for (const b of host.querySelectorAll('[data-lw-kind]')) b.setAttribute('aria-pressed',String(b.dataset.lwKind===mode));
        for (const b of host.querySelectorAll('[data-lw-part]')) b.setAttribute('aria-pressed',String(b.dataset.lwPart===component));
      }
      const sweeping=frame==='sweep';
      if (sweeping) {
        shifted.fill(0);
        for (const {k,coefficient,cos,sin} of angles) {
          const value=M.mul(coefficient,M.polar(1,k*S.t));
          const c=component==='re'?value.re:value.im, s=component==='re'?-value.im:value.re;
          for (let i=0;i<=samples;i++) shifted[i]+=c*cos[i]+s*sin[i];
        }
      }
      ellipse.probe(S.t,sweeping && shifted);circle.probe(S.t,sweeping && shifted);
      get('angle').textContent='t = '+fmt(S.t*360/tau)+'°';
      get('height').textContent=(component==='re'?'Real':'Imaginary')+' height on both = '+fmt(circleValue(S.t)[component]);
      get('play').textContent=S.playing?'Pause':'Resume '+(sweeping?'wave':'rotation');
      get('play').setAttribute('aria-pressed',String(!!S.playing));
      ePoint.textContent=(sweeping?'Mint source · ω ≈ ':'ω ≈ ')+showComplex(M.joukowski(S.r,S.t));
      cPoint.textContent=(sweeping?'Mint source · z ≈ ':'z ≈ ')+showComplex(M.polar(S.r,S.t));
    }
    host.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if (!button) return;
      if (button===get('play')) {onTogglePlay();return;}
      if (button.dataset.lwFrame) {
        frame=button.dataset.lwFrame;
        if (previous) {
          render(previous);
          if (frame==='sweep' && !previous.playing) onTogglePlay();
        }
        return;
      }
      if (button.dataset.lwKind) mode=button.dataset.lwKind;
      if (button.dataset.lwPart) component=button.dataset.lwPart;
      if (previous) render(previous);
    });
    window.addEventListener('confocal-view-change',()=>{if(previous)render(previous)});
    typeset([host]);
    return {render};
  };
})();
