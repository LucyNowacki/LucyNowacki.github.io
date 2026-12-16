/* Synchronous linked geometry for the angular Hardy estimate. */
(() => {
  'use strict';
  const M = window.CoefficientMath;
  const tau = M.TAU;
  const id = name => document.getElementById('het-' + name);
  const ink = {circle:'#66e5f4', outer:'#d4a1ff', input:'#5de5ef', kernel:'#fa8acf',
    target:'#ffd16e', interval:'#ff6678', text:'#f7edff', faint:'#866a97', guide:'#645475'};
  const fmt = x => x === 0 ? '0' : Math.abs(x) < 0.0001 || Math.abs(x) >= 10000 ? x.toExponential(3) : Number(x.toPrecision(5)).toString();
  const pt = (x, y) => [x, y];
  const polarPoint = (o, scale, z) => pt(o[0] + scale * z.re, o[1] - scale * z.im);
  function xy(z) {
    const eps = Math.max(Math.abs(z.re), Math.abs(z.im)) * 1e-14;
    const re = Math.abs(z.re) < eps ? 0 : z.re, im = Math.abs(z.im) < eps ? 0 : z.im;
    return fmt(re) + (im < 0 ? ' − ' : ' + ') + fmt(Math.abs(im)) + 'i';
  }
  function samples(start, end, count, fn) {
    return Array.from({length:count + 1}, (_, i) => fn(start + i * (end - start) / count));
  }
  function shape(points, stroke, width=2, fill='none', extra='') {
    const d = points.map(([x,y],i) => (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2)).join(' ');
    return '<path d="' + d + '" stroke="' + stroke + '" stroke-width="' + width + '" fill="' + fill + '" ' + extra + '/>';
  }
  function dot([x,y], colour, size=4.2) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + size + '" fill="' + colour + '" stroke="#180d25" stroke-width="1.6"/>';
  }
  function label([x,y], text, colour=ink.text, anchor='middle') {
    return '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" fill="' + colour + '">' + text + '</text>';
  }
  function arrow(p, q, colour) {
    const angle = Math.atan2(q[1]-p[1], q[0]-p[0]);
    const wing = side => [q[0]-7*Math.cos(angle + side*0.48), q[1]-7*Math.sin(angle + side*0.48)];
    return shape([p,q],colour,2.3) + shape([wing(-1),q,wing(1)],colour,2.3);
  }
  function directed(p, tangent, pixels, colour) {
    const scale = pixels/M.abs(tangent);
    return arrow(p,[p[0]+scale*tangent.re,p[1]-scale*tangent.im],colour);
  }
  // Use one display map for the two rims and the endpoints of their connector.
  function fitView(outer, maxX, maxY, inner) {
    const [a,b]=window.ConfocalView.create({scale:1,mode:"1"}).axes(outer);
    return window.ConfocalView.create({scale:Math.min(maxX/a,maxY/b),radii:inner ? [inner,outer] : undefined});
  }
  function onRim(o, view, R, t) {
    const [x,y]=view.at(R,t);
    return [o[0]+x,o[1]-y];
  }
  function rim(o, view, R, colour) {
    const [a,b]=view.axes(R);
    return '<ellipse cx="'+o[0]+'" cy="'+o[1]+'" rx="'+a+'" ry="'+b+'" stroke="'+colour+'" stroke-width="2.2" fill="none"/>';
  }
  function addFoci(svg, origin, view) {
    window.ConfocalView.drawFocalGuide(svg.querySelector('[data-foci]'),
      {cx:origin[0],cy:origin[1],focal:view.focal},ink.interval);
  }
  function map(t,R) {
    const left=pt(96,106), right=pt(333,106), scale=71/R;
    const view=window.ConfocalView.create({scale});
    const z=M.polar(R,t), w=M.gamma(R,t);
    const p=polarPoint(left,view.illustrated?scale:view.focal,z), q=onRim(right,view,R,t);
    id('map').innerHTML=shape([p,q],ink.guide,1.6,'none','stroke-dasharray="4 5"') +
      shape(samples(0,tau,96,u=>polarPoint(left,view.illustrated?scale:view.focal,M.polar(R,u))),ink.circle) +
      rim(right,view,R,ink.outer) + shape([left,p],ink.faint,1.3) + shape([right,q],ink.faint,1.3) +
      '<g data-foci></g>' +
      directed(p,M.mul(M.C(0,1),z),20,ink.circle) + directed(q,M.C(...view.tangent(R,t)),20,ink.outer) +
      dot(p,ink.target) + dot(q,ink.target) + label([96,209],'|z| = '+fmt(R),ink.circle) +
      label([333,209],'Outer ellipse · R = '+fmt(R),ink.outer);
    addFoci(id('map'),right,view);
    id('map-values').textContent='z = '+xy(z)+'  →  ω = '+xy(w)+'. Arrows show the direction of travel.';
  }
  function kernelData(n,R,L) {
    const terms=M.qTerms(n,R,L);
    const lag = Array.from({length:L+1}, (_,d)=>terms.slice(d).reduce((v,c,i)=>v+c.amplitude*terms[i].amplitude,0));
    const a=(R**2+R**-2)/4;
    // Coefficient of exp(2idθ) after multiplication by the squared speed.
    const h=lag.map((v,d)=>a*v-0.25*((lag[Math.abs(d-1)]||0)+(lag[d+1]||0)));
    const value=t=>M.abs2(M.evaluateTerms(terms,t))*M.abs2(M.tangent(R,t));
    const arc=t=>t===tau?h[0]:(h[0]*t+h.slice(1).reduce((v,c,i)=>v+c*Math.sin(2*(i+1)*t)/(i+1),0))/tau;
    return {terms, mean:h[0],value,arc,peak:(a+0.5)*terms.reduce((v,c)=>v+c.amplitude,0)**2};
  }
  function inputData(R) {
    const a=(R**2+R**-2)/4, mean=M.norms('square',R).h2**2;
    return {mean,peak:(a+0.5)**2,value:t=>(a+0.5*Math.cos(2*t))**2,
      arc:t=>t===tau?mean:(t*mean+a*Math.sin(2*t)/2+Math.sin(4*t)/32)/tau};
  }
  const humpOrigin=pt(220,211);
  function humpView(R) {
    return fitView(R, 156, 83);
  }
  function hump(t,R,data,colour,magnify) {
    const o=humpOrigin, view=humpView(R);
    const foot=u=>onRim(o,view,R,u);
    const ratio=data.value(t)/data.peak;
    const gain=magnify && ratio>0 ? Math.max(1,2**Math.floor(Math.log2(.9/ratio))) : 1;
    const height=48*ratio*gain;
    const normal=u=>{const [dx,dy]=view.tangent(R,u),length=Math.hypot(dx,dy);
      return [dy/length,dx/length]};
    const speed=Math.hypot(...view.tangent(R,t)),span=Math.min(.93,49/speed);
    const bars=window.ConfocalView.hardyBars({angle:t,halfAngle:span,peak:height,pointAt:foot,normalAt:normal,count:17});
    const draws=bars.map((bar,index)=>shape([...bar.points,bar.points[0]],colour,.55,colour,
      'data-hardy-bin="'+index+'" data-bin-height="'+bar.height+'" fill-opacity="'+(index===8?.95:.57)+'"')).join('');
    const anchor=bars[8].points[1],tip=bars[8].points[4];
    id('hump').innerHTML=rim(o,view,R,ink.outer)+'<g data-foci></g>'+draws+
      shape([anchor,tip],colour,1.8)+dot(anchor,ink.target,4.4)+
      (height>=6?dot(tip,colour,3.5):'')+
      shape(samples(0,tau,112,foot),'transparent',22,'none','data-rim-hit="" style="cursor:crosshair;touch-action:none"');
    addFoci(id('hump'),o,view);
    return gain;
  }
  function profile(target,data,phase,colour,{pair=false,modulus=false}={}) {
    const w=pair||modulus?440:600, h=pair?194:modulus?210:136;
    const x0=87, x1=w-20, y0=18, y1=h-27;
    const x=t=>x0+(x1-x0)*t/tau;
    const y=v=>pair?(y0+y1)/2-v/data.peak*(y1-y0)/2:y1-v/data.peak*(y1-y0);
    const base=y(0), point=t=>pt(x(t),y(data.value(t)));
    const curve=samples(0,tau,Math.max(301,pair?240:440),point);
    const visited=samples(0,phase,Math.max(1,Math.ceil(curve.length*phase/tau)),point);
    target.innerHTML=shape([[x0,y0],[x0,y1],[x1,y1]],ink.guide,1)+
      (pair?shape([[x0,base],[x1,base]],ink.guide,1):'')+
      shape([[x0,base],...visited,[x(phase),base]],'none',0,colour,'fill-opacity=".16"')+
      shape([[x0,y(data.mean)],[x1,y(data.mean)]],ink.target,1.5,'none','stroke-dasharray="5 4"')+
      shape(curve,colour,2.15)+shape([[x(phase),base],point(phase)],ink.text,1.1)+dot(point(phase),ink.target)+
      label([x0,y1+19],'0')+label([x((tau)/2),y1+19],'π')+label([x1,y1+19],'2π')+
      label([x0-5,y0+4],fmt(data.peak),ink.faint,'end')+
      label([x0-5,base+4],'0',ink.faint,'end');
  }
  function tailDiagram(R,r,t,N) {
    const o=pt(220,179), view=fitView(R, 167, 112, r);
    const out=onRim(o,view,R,t), inner=onRim(o,view,r,t);
    id('nested').innerHTML=rim(o,view,R,ink.outer)+rim(o,view,r,ink.target)+'<g data-foci></g>'
      +shape([out,inner],ink.circle,2,'none','stroke-dasharray="3 3"')+dot(out,ink.outer)+dot(inner,ink.target)
      +label([118,364],'Outer ellipse · R = '+fmt(R),ink.outer)+label([313,364],'Target ellipse · r = '+fmt(r),ink.target);
    addFoci(id('nested'),o,view);
    const w=M.gamma(r,t), p2=M.scale(M.sub(M.scale(M.mul(w,w),3),M.C(1)),0.5);
    const error=N<=2?2*M.abs(p2)/3:0;
    const semi=(r+1/r)/2, sup=N<=2?semi*semi-1/3:0;
    const H=M.norms('square',R).h2, e=M.tailBound(N,r,R,H);
    id('target-radii').textContent='Circle radii R = '+fmt(R)+' and r = '+fmt(r)+'. For error throughout E('+fmt(r)+'), q = r/R = '+fmt(r/R)+'.';
    id('target-error').textContent=N<=2?'Omitted polynomial (2/3)P₂. Error at the moving point = '+fmt(error)+'. Largest error throughout the inner ellipse = '+fmt(sup)+' at its real tips.':'Both nonzero terms are retained. The error at the moving point and throughout the inner ellipse is exactly zero.';
    id('target-envelope').textContent='For this f, outer Hardy norm ≈ '+fmt(H)+'. The infinite-tail bound throughout E('+fmt(r)+') is '+fmt(e)+'.';
  }
  function bounds(R,n,L,t) {
    const {h2,hinf}=M.norms('square',R), data={peak:hinf,mean:h2,value:u=>M.abs2(M.gamma(R,u))};
    profile(id('bound-plot'),data,t,ink.input,{modulus:true});
    id('bound-size').textContent='At this point |f| = '+fmt(data.value(t))+'. Peak = '+fmt(hinf)+'. Dashed line = Hardy root mean square '+fmt(h2)+'.';
    const density=M.contourDensity('square',n,R,t,L);
    id('bound-local').textContent='For the first '+L+' kernel terms, the complex contour contribution here is '+xy(density)+'. Its angular mean uses the oriented tangent. Cauchy–Schwarz bounds the complete contour mean using both full energies.';
    const c=M.constants(R), pref=(2*n+1)*R**-n, actual=M.exactSquareCoefficient(n);
    id('bound-result').textContent='Degree '+n+' on E('+fmt(R)+'). Exact |aₙ| = '+(n===2?'2/3':n===0?'1/3':fmt(actual))+'. Hardy ceiling ≈ '+fmt(pref*h2*c.C2)+'. Lesson 6 supremum ceiling ≈ '+fmt(pref*hinf*c.CinfApprox)+' (perimeter by quadrature).';
  }
  window.createHardyBoundaryLab = (root, update) => {
    let key='', kernel, matrixKey='', tableStart=0, i=0, j=1, stage='contour', layer='input';
    let angle=45, frame=0,startTime=0, startAngle=0;
    let current, savedView;
    function setPressed(group,attribute,value) {
      group.querySelectorAll('['+attribute+']').forEach(b=>b.setAttribute('aria-pressed',String(b.getAttribute(attribute)===value)));
    }
    function matrix(state,t) {
      const {L,R,n}=state, terms=kernel.terms;
      i=Math.min(i,L-1);j=Math.min(j,L-1);
      tableStart=Math.min(tableStart,Math.max(0,L-5));
      const end=Math.min(tableStart+5,L), visible=terms.slice(tableStart,end);
      const newKey=[key,tableStart,i,j].join(':');
      if(matrixKey!==newKey){
        const head='<tr><th scope="col">k ∖ k′</th>'+visible.map(v=>'<th scope="col">'+v.k+'</th>').join('')+'</tr>';
        const rows=visible.map((row,ri)=>'<tr><th scope="row">'+row.k+'</th>'+visible.map((col,cj)=>{
          const a=tableStart+ri,b=tableStart+cj,delta=Math.abs(ri-cj),selected=a===i&&b===j;
          const symbol=delta===0?'+':delta===1?'−':'0';
          return '<td><button type="button" class="het-cell het-band-'+Math.min(2,delta)+'" aria-pressed="'+selected+'" aria-label="Row '+row.k+', column '+col.k+'" data-het-i="'+a+'" data-het-j="'+b+'">'+symbol+'</button></td>';
        }).join('')+'</tr>').join('');
        const nav=L>5?'<div class="het-switch"><button type="button" data-het-page="-1" '+(!tableStart?'disabled':'')+'>Earlier modes</button><button type="button" data-het-page="1" '+(end===L?'disabled':'')+'>Later modes</button></div>':'';
        const slot=id('matrix-slot'), focused=slot.contains(document.activeElement);
        slot.innerHTML='<table aria-label="Weighted angular mean of each ordered pair"><thead>'+head+'</thead><tbody>'+rows+'</tbody></table>'+nav;
        if(focused)slot.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
        id('matrix-key').textContent='Rows and columns show angular frequencies. Positive diagonal · negative neighbours · zero elsewhere. Showing '+visible.length+' of '+L+' modes.';
        matrixKey=newKey;
      }
      const row=terms[i],col=terms[j],delta=col.k-row.k,prod=row.amplitude*col.amplitude;
      const a=(R**2+R**-2)/4, factor=delta===0?a:Math.abs(delta)===2?-.25:0;
      const W=u=>M.abs2(M.tangent(R,u));
      const real=u=>prod*W(u)*Math.cos(delta*u), imaginary=prod*W(t)*Math.sin(delta*t);
      const data={peak:(a+.5)*prod,mean:factor*prod,value:real};
      profile(id('pair-wave'),data,t,delta===0?ink.circle:ink.kernel,{pair:true});
      id('pair-caption').textContent='Row '+row.k+' × column '+col.k+' on the outer boundary';
      id('pair-coeff').textContent='Mode '+row.k+' has amplitude '+fmt(row.amplitude)+'. Mode '+col.k+' has amplitude '+fmt(col.amplitude)+'. Product = '+fmt(prod)+'. Frequency difference = '+delta+'.';
      id('pair-values').textContent='Complex contribution here ≈ '+xy(M.C(real(t),imaginary))+'. Dashed line = full-turn mean '+fmt(data.mean)+'. '+(delta===0?'This square contributes to D.':Math.abs(delta)===2?'Its reflected square supplies the other half of the neighbour correction.':'The moving wave averages to zero through a complete turn.');
    }
    function paint() {
      if(!current)return;
      const {view,R,r,n,L,N}=current, t=angle*Math.PI/180;
      id('theta').value=Math.round(angle);id('theta-value').value=Math.round(angle)+'°';
      if(view==='tail') {tailDiagram(R,r,t,N); return;}
      if(stage==='bound'){bounds(R,n,L,t); return;}
      if(key!==[n,R,L].join(':')){key=[n,R,L].join(':');kernel=kernelData(n,R,L);matrixKey=''}
      if(stage==='pairs'){matrix(current,t);return;}
      map(t,R);
      const input=layer==='input', info=input?inputData(R):kernel, color=input?ink.input:ink.kernel;
      const gain=hump(t,R,info,color,id('hump-zoom')?.checked);
      profile(id('profile'),info,t,color);
      id('hump-values').textContent=(input?'For f(ω) = ω², the hump height reads |f(ω)|² ≈ ':'For the first '+L+' terms, the hump height reads |Qₙ,ₗ(θ) Γ′(θ)|² ≈ ')+fmt(info.value(t))+' at '+Math.round(angle)+'°. '+(gain>1?'Height magnified ×'+fmt(gain)+'. ':'')+'Tangent speed |Γ′| ≈ '+fmt(M.abs(M.tangent(R,t)))+'.';
      id('arc-values').textContent='Collected over 0–'+Math.round(angle)+'° ≈ '+fmt(info.arc(t))+'. Full-turn '+(input?'input mean square':'finite kernel energy qₗ')+' ≈ '+fmt(info.mean)+'.';
    }
    function stop() {cancelAnimationFrame(frame);frame=0;id('play').textContent='Play one turn';id('play').setAttribute('aria-pressed','false');}
    function tick(time) {
      if(!startTime) startTime=time;
      angle=Math.min(360,startAngle+(time-startTime)*.026);
      paint();
      if(angle>=360){stop();return;}
      frame=requestAnimationFrame(tick);
    }
    function sync(state) {
      if(savedView!==state.view) {stop();savedView=state.view;}
      current=state;
      const energy=state.view==='energy';
      id('energy-tabs').hidden=!energy;
      for(const pane of ['contour','pairs','bound','target']) id(pane).hidden=!(energy?stage===pane:pane==='target');
      setPressed(id('energy-tabs'),'data-het-stage',stage);
      setPressed(id('contour'),'data-het-layer',layer);
      setPressed(id('target'),'data-het-count',String(state.N));
      paint();
    }
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');
      if(!b) return;
      if(b.dataset.hetStage){stage=b.dataset.hetStage;sync(current);}
      else if(b.dataset.hetLayer){layer=b.dataset.hetLayer;sync(current);}
      else if(b.dataset.hetI!==undefined){i=Number(b.dataset.hetI);j=Number(b.dataset.hetJ);paint();}
      else if(b.dataset.hetPage){tableStart=Math.max(0,Math.min(current.L-5,tableStart+Number(b.dataset.hetPage)*4));i=tableStart;j=Math.min(i+1,current.L-1);paint();}
      else if(b.dataset.hetCount){update({N:Number(b.dataset.hetCount)});}
    });
    id('theta').addEventListener('input',()=>{stop();angle=Number(id('theta').value);paint();});
    id('hump-zoom')?.addEventListener('change',paint);
    const ellipse=id('hump');
    function pointOnRim(event) {
      const matrix=ellipse.getScreenCTM();
      if(!matrix || !current)return;
      const at=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      const {R}=current;
      const [a,b]=humpView(R).axes(R);
      const x=(at.x-humpOrigin[0])/a, y=(humpOrigin[1]-at.y)/b;
      if(Math.hypot(x,y)<1e-6)return;
      angle=(360+Math.round(Math.atan2(y,x)*180/Math.PI))%360;
      paint();
    }
    ellipse.addEventListener('pointerdown',event=>{
      if(event.button!==0 || !event.target.hasAttribute('data-rim-hit'))return;
      stop();ellipse.setPointerCapture(event.pointerId);pointOnRim(event);
    });
    ellipse.addEventListener('pointermove',event=>{
      if(ellipse.hasPointerCapture(event.pointerId))pointOnRim(event);
    });
    id('play').addEventListener('click',()=>{
      if(frame){stop();return;}
      startAngle=angle>=360?0:angle;startTime=0;id('play').textContent='Pause';id('play').setAttribute('aria-pressed','true');frame=requestAnimationFrame(tick);
    });
    id('worked').addEventListener('click',()=>{stop();angle=45;tableStart=i=0;j=1;update({R:1.5,r:1.2,n:2,L:3,N:2});});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    function visitChapter(hash) {
      const chapters={'angular-energy':'contour','contour-pairing':'bound','three-diagonals':'pairs','projection-tail':'target'};
      const next=chapters[hash.slice(1)];
      if(!next)return;
      if(next!=='target')stage=next;
      update({view:next==='target'?'tail':'energy'});
      requestAnimationFrame(()=>id(next).scrollIntoView({block:'start'}));
    }
    window.addEventListener('confocal-view-change',paint);
    return {sync,visitChapter};
  };
})();
