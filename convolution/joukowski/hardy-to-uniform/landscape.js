/* Lesson 8's affine P₂ example, viewed from the input restriction in Lesson 10. */
(() => {
  'use strict';
  const root = document.getElementById('embedding-landscape');
  if (!root) return;
  const math = window.HardyMath;
  const svg = root.querySelector('.landscape-screen > svg');
  const slider = root.querySelector('#landscape-angle');
  const play = root.querySelector('[data-play]');
  const closeup = root.querySelector('[data-closeup]');
  const detail=root.querySelector('[data-probe-detail]');
  const scaleControl=root.querySelector('#landscape-drawing-scale');
  const drawEnergy=window.HardyMapArt.inputEnergyPlot(root.querySelector('[data-input-arc]'));
  const degrees = Math.PI / 180;
  let radii = {s:1, r:1, rho:1};
  const transferAt = radii => math.compute('transfer', {boundaryRadii:radii, angle:135, amplitude:1.5});
  let base = transferAt(radii);
  const offsets = {input: 0, image: -35, response: -45, output: -90};
  let angle = 135, frame = 0;
  const reads = [...root.querySelectorAll('[data-reading]')];
  const format = number => number.toFixed(3);

  const guideSteps = ['j2','point','minus','plus','sum','jinf'];
  const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const navigation = root.querySelector('.mapping-journey');
  const followButton = navigation.querySelector('[data-follow]');
  let stepIndex = 0, travel = 1, guideFrame = 0, following = false;
  function complex(value) {
    const tidy = v => Math.abs(v)<.00005 ? 0 : Number(v.toFixed(4));
    const a=tidy(value[0]), b=tidy(value[1]);
    if (!b) return String(a).replace('-','−');
    const imag=Math.abs(b)+'i';
    if (!a) return (b<0?'−':'')+imag;
    return String(a).replace('-','−')+(b<0?' − ':' + ')+imag;
  }
  function vectorPlot(first,second) {
    const plane=navigation.querySelector('[data-sum-view] svg');
    plane.replaceChildren();
    const node=(tag,attrs,text)=>{
      const e=document.createElementNS('http://www.w3.org/2000/svg',tag);
      for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
      if(text)e.textContent=text;
      plane.appendChild(e);return e;
    };
    const sum=first.map((v,i)=>v+second[i]);
    const xs=[0,first[0],sum[0]], ys=[0,first[1],sum[1]];
    const bounds=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
    const scale=Math.min(205/Math.max(.4,bounds[1]-bounds[0]),75/Math.max(.4,bounds[3]-bounds[2]));
    const xy=z=>[131+(z[0]-(bounds[1]+bounds[0])/2)*scale,67-(z[1]-(bounds[3]+bounds[2])/2)*scale];
    const o=xy([0,0]),m=xy(first),e=xy(sum);
    node('line',{x1:9,x2:248,y1:o[1],y2:o[1],stroke:'var(--line)'});
    node('line',{y1:12,y2:115,x1:o[0],x2:o[0],stroke:'var(--line)'});
    node('text',{x:245,y:Math.max(15,o[1]-4),fill:'var(--muted)','font-size':10},'Re');
    node('text',{x:o[0]+3,y:12,fill:'var(--muted)','font-size':10},'Im');
    function arrow(a,b,colour) {
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<.2)return;
      const x=(b[0]-a[0])/length,y=(b[1]-a[1])/length,head=Math.min(7,length*.36);
      node('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:colour,'stroke-width':2.8});
      const left=[b[0]-head*x+head*.48*y,b[1]-head*y-head*.48*x];
      const right=[b[0]-head*x-head*.48*y,b[1]-head*y+head*.48*x];
      node('polygon',{points:[b,left,right].map(p=>p.join(',')).join(' '),fill:colour});
    }
    arrow(o,m,'var(--hardy-input)');arrow(m,e,'var(--hardy-response)');
    node('circle',{cx:o[0],cy:o[1],r:2.1,fill:'var(--muted)'});
    node('circle',{cx:e[0],cy:e[1],r:3.25,fill:'#ffd58b','data-result':sum.join(',')});
  }
  function updateGuide(branches) {
    if (root.dataset.view!=='journey') return;
    const step=guideSteps[stepIndex];
    navigation.querySelector('[data-position]').textContent=(stepIndex+1)+' of '+guideSteps.length;
    navigation.querySelector('[data-previous]').disabled=stepIndex===0;
    navigation.querySelector('[data-next]').disabled=stepIndex===guideSteps.length-1;
    for(const article of navigation.querySelectorAll('[data-step]')) article.hidden=article.dataset.step!==step;
    navigation.querySelector('[data-values]').hidden=!['minus','plus','sum'].includes(step);
    navigation.querySelector('[data-sum-view]').hidden=step!=='sum';
    navigation.querySelector('[data-at]').textContent=complex(branches[0].source);
    const weights=branches.map((branch,i)=>{
      const row=navigation.querySelector('[data-side="'+(i?'plus':'minus')+'"]');
      row.hidden=step==='minus' && i===1;
      const value=math.evaluate([0,0,1.5],branch.target),weighted=value.map(v=>v/2);
      for(const [cell,z] of [...row.querySelectorAll('td')].map((cell,j)=>[cell,[branch.target,value,weighted][j]])) {
        cell.textContent=complex(z);cell.dataset.complex=z.join(',');
      }
      return weighted;
    });
    const result=weights[0].map((v,i)=>v+weights[1][i]);
    navigation.querySelector('[data-answer]').textContent=complex(result);
    if(step==='sum')vectorPlot(...weights);
  }
  function endTravel() {
    cancelAnimationFrame(guideFrame);guideFrame=0;following=false;
    followButton.textContent='Play trace';followButton.setAttribute('aria-pressed','false');
  }
  function animateStep(automatic=false) {
    cancelAnimationFrame(guideFrame);
    if (mediaMotion.matches && !automatic) { travel=1;draw();return; }
    const start=performance.now();let last=-100,shown=-1;
    function tick(now) {
      const elapsed=now-start;
      travel=mediaMotion.matches?1:Math.min(1,elapsed/1700);
      if(travel!==shown && (now-last>55 || travel===1)) {last=now;shown=travel;draw();}
      if(automatic && elapsed>=5500) {
        if(stepIndex===guideSteps.length-1) {endTravel();return;}
        stepIndex++;animateStep(true);return;
      }
      if(travel<1 || automatic) guideFrame=requestAnimationFrame(tick);
    }
    guideFrame=requestAnimationFrame(tick);
  }
  function selectStep(index) {
    stop();endTravel();stepIndex=clampStep(index);travel=mediaMotion.matches?1:0;draw();animateStep();
  }
  function clampStep(index){return Math.max(0,Math.min(guideSteps.length-1,index));}
  navigation.querySelector('[data-previous]').addEventListener('click',()=>selectStep(stepIndex-1));
  navigation.querySelector('[data-next]').addEventListener('click',()=>selectStep(stepIndex+1));
  navigation.querySelector('[data-top]').addEventListener('click',()=>{stop();endTravel();angle=135;travel=1;draw();});
  followButton.addEventListener('click',()=>{
    if(following){endTravel();return;}
    stop();endTravel();stepIndex=0;following=true;followButton.textContent='Pause trace';
    followButton.setAttribute('aria-pressed','true');travel=0;draw();animateStep(true);
  });

  function updateCamera(metrics) {
    svg.style.aspectRatio = metrics.width+' / '+metrics.height;
    detail.hidden = !closeup.checked;
    if (!closeup.checked) return;
    // Reference the same geometry in a separate detail view. The main view
    // always contains the complete boundaries and the two foci.
    const drawing=document.createElementNS(svg.namespaceURI,'g');
    drawing.id='landscape-drawing';
    for(const child of [...svg.children]) {
      if (!['title','desc','defs'].includes(child.localName) && child.dataset.layer!=='hit-targets') drawing.appendChild(child);
    }
    svg.insertBefore(drawing,svg.querySelector('[data-layer="hit-targets"]'));
    const focus = root.dataset.view === 'restriction';
    const nodes = [...svg.querySelectorAll('[data-gauge]')].filter(node =>
      !focus || ['input', 'image'].includes(node.dataset.gauge));
    if (!focus) nodes.push(svg.querySelector('[data-layer="branches"]'));
    nodes.push(...svg.querySelectorAll('[data-map-name], [data-point-name], [data-factor-endpoint], [data-query-marker]'));
    const boxes = nodes.filter(Boolean).map(node => node.getBBox());
    const left = Math.min(...boxes.map(box => box.x));
    const top = Math.min(...boxes.map(box => box.y));
    const right = Math.max(...boxes.map(box => box.x + box.width));
    const bottom = Math.max(...boxes.map(box => box.y + box.height));
    const pad = metrics.width < 520 ? 15 : 32;
    const width = Math.max(right-left + 2*pad, metrics.width*(focus ? 0.46 : 0.65));
    const height = Math.max(bottom-top + 2*pad, width*0.32);
    const inset=detail.querySelector('svg');
    inset.setAttribute('viewBox',[(right+left-width)/2,(top+bottom-height)/2,width,height].join(' '));
    inset.style.aspectRatio=width+' / '+height;
  }
  function draw() {
    const segment = radii.rho===1;
    root.dataset.radiusRegime=segment?'segment':'inside';
    const gauges = base.gauges.map(gauge => {
      const t = degrees * (angle + offsets[gauge.key]);
      return {...gauge, angle:t, local:gauge.measureAt(t)};
    });
    const guide = root.dataset.view === 'journey';
    const step = guide ? guideSteps[stepIndex] : null;
    const source = step === 'jinf' ? [0,0] : math.gamma(radii.rho, degrees*(angle+offsets.response));
    const branches = [-1, 1].map(sign => ({source, sign, target: [(source[0]+sign)/2, source[1]/2]}));
    const model = {...base, state: {...base.state, angle}, gauges, branches};
    const metrics = window.HardyScenes.render(svg, model, {scaleRadius:math.limits.rho[1],
      drawingScale:scaleControl.valueAsNumber/100, labels:false, onResize:draw, onAngle(value) {
      stop();endTravel();
      angle = value;
      draw();
    }});
    if (segment) {
      svg.style.aspectRatio=metrics.width+' / '+metrics.height;
      detail.hidden=true;
      const caption=root.querySelector('[data-confocal-caption]');
      caption.hidden=false;
      caption.textContent='At radius 1 the three boundaries trace [−1, 1]. The cyan branch covers its left half and the rose branch its right half.';
      slider.value=String(Math.round(angle));
      root.querySelector('[data-angle-out]').textContent=Math.round(angle)+'°';
      return;
    }
    const focus = root.dataset.view === 'restriction' ? 'j2' :
      (step === 'point' || step === 'sum' ? 'core' : step);
    const activeFactor = guide ? (step==='j2' || step==='jinf' ? step : 'core') : focus;
    for (const item of root.querySelectorAll('[data-factor]')) {
      if (item.dataset.factor===activeFactor) item.setAttribute('aria-current','step');
      else item.removeAttribute('aria-current');
    }
    window.HardyMapArt.labels(svg,{width:metrics.width,height:metrics.height,focus,
      showOnly:root.dataset.view==='restriction',progress:guide && step!=='sum'?travel:null});
    const caption=root.querySelector('[data-confocal-caption]');
    caption.hidden=root.dataset.view==='restriction';
    window.HardyMapArt.guideCaption(svg,caption,step==='jinf');
    if (guide && step!=='j2') {
      const [x,y]=metrics.geometry.point(source);
      const ns='http://www.w3.org/2000/svg';
      const marker=document.createElementNS(ns,'g');marker.setAttribute('data-query-marker','');
      const ring=document.createElementNS(ns,'circle');ring.setAttribute('cx',x);ring.setAttribute('cy',y);
      ring.setAttribute('r',7);ring.setAttribute('fill','none');ring.setAttribute('stroke','#ffd58b');ring.setAttribute('stroke-width',1.7);
      marker.appendChild(ring);svg.appendChild(marker);
    }
    updateCamera(metrics);
    updateGuide(branches);
    drawEnergy(base.coefficients,radii.r,degrees*angle);
    svg.querySelector('title').textContent = root.dataset.view === 'restriction'
      ? 'The striped cyan Hardy hump on the middle ellipse and mint modulus cone on the innermost ellipse' : 'The four measurements in Lesson 8';
    for (const node of reads) {
      const gauge = gauges.find(item => item.key === node.dataset.reading);
      node.querySelector('output').textContent = format(gauge.local);
      node.querySelector('[data-reference]').textContent = format(gauge.whole);
    }
    slider.value = String(Math.round(angle));
    root.querySelector('[data-angle-out]').textContent = Math.round(angle) + '°';
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = 'Move once around';
    play.setAttribute('aria-pressed', 'false');
  }
  slider.addEventListener('input', () => { stop(); endTravel(); angle = Number(slider.value); travel=1; draw(); });
  closeup.addEventListener('change', draw);
  window.addEventListener('confocal-view-change',draw);
  scaleControl.addEventListener('input',()=>{
    root.querySelector('[data-scale-out]').value=scaleControl.value+'%';
    draw();
  });
  for (const button of root.querySelectorAll('[data-view-button]')) {
    button.addEventListener('click', () => {
      stop(); endTravel();
      root.dataset.view = button.dataset.viewButton;
      if(root.dataset.view==='journey'){ stepIndex=0;travel=1; }
      for (const tab of root.querySelectorAll('[data-view-button]')) {
        tab.setAttribute('aria-pressed', String(tab === button));
      }
      for (const copy of root.querySelectorAll('[data-view-copy]')) {
        copy.hidden = copy.dataset.viewCopy !== root.dataset.view;
      }
      draw();
    });
  }
  play.addEventListener('click', () => {
    if (frame) { stop(); return; }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      angle = (angle + 30) % 360; draw(); return;
    }
    endTravel();
    const start = performance.now(), from = angle;
    play.textContent = 'Pause';
    play.setAttribute('aria-pressed', 'true');
    let previous = -100;
    function tick(now) {
      const fraction = Math.min(1, (now-start)/15000);
      if (now-previous >= 40 || fraction === 1) {
        angle = (from + 360*fraction) % 360; previous = now; draw();
      }
      if (fraction < 1) frame = requestAnimationFrame(tick);
      else stop();
    }
    frame = requestAnimationFrame(tick);
  });
  window.addEventListener('pagehide', () => {stop();endTravel();});
  function openJourney() {
    if(location.hash==='#mapping-journey') root.querySelector('[data-view-button=journey]').click();
  }
  window.addEventListener('hashchange',openJourney);
  function showRadii() {
    root.querySelector('[data-gap-ratio]').textContent = (radii.s / radii.r).toFixed(4);
  }
  window.FactorisationRadii.mount(root.querySelector('.factor-radii'),radii,next => {
    stop(); endTravel(); travel=1;
    radii=math.repairAffineRadii(next); base=transferAt(radii);
    showRadii(); draw();
  });
  showRadii();
  draw();
  openJourney();
})();
