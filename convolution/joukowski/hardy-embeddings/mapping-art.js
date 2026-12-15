/* The same boundary instruments and arrow names in Lessons 8 and 10. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const formulas={j2:'\\mathcal J_2',core:'\\widetilde{\\mathcal L}_{\\rho,\\tau}',jinf:'\\mathcal J_\\infty',minus:'\\tau_-',plus:'\\tau_+'};
  const fullLabels={j2:'\\mathcal J_2^{r\\to r_\\tau(\\rho)}',jinf:'\\mathcal J_\\infty^{\\rho\\to r}'};
  const mathLabels=new Map();
  function formulaLabel(group,code,x,y,ink,maxWidth,maxHeight) {
    if(!window.MathJax?.tex2svg || !window.MathJax.startup?.document) return false;
    if(!mathLabels.has(code)) {
      const original=window.MathJax.tex2svg(code,{display:false}).querySelector('svg');
      mathLabels.set(code,original);
    }
    const label=mathLabels.get(code);
    const box=label.getAttribute('viewBox').split(' ').map(Number);
    const scale=Math.min(maxWidth/box[2],maxHeight/box[3]);
    const w=box[2]*scale, h=box[3]*scale;
    const drawing=el(group,'g',{'aria-hidden':'true',style:'color:'+ink,
      transform:'translate('+(x-w/2)+' '+(y-h/2)+') scale('+scale+') translate('+(-box[0])+' '+(-box[1])+')'});
    for(const child of label.children) drawing.appendChild(child.cloneNode(true));
    return true;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
  function el(parent, tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attrs)) e.setAttribute(key, value);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  const dot = (g, p, r, attrs) => el(g, 'circle', {cx:p[0], cy:p[1], r, ...attrs});
  const line = (g, a, b, attrs) => el(g,'line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],...attrs});
  function path(g, points, attrs, closed=false) {
    const d = points.map((p,i) => (i ? 'L' : 'M') + p.join(' ')).join(' ') + (closed ? ' Z' : '');
    return el(g,'path',{d,fill:'none','stroke-linejoin':'round','stroke-linecap':'round',...attrs});
  }
  function gradient(defs, id, a, b, ink, stops) {
    const g = el(defs,'linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:a[0],y1:a[1],x2:b[0],y2:b[1]});
    stops.forEach(([offset,opacity])=>el(g,'stop',{offset,'stop-color':ink,'stop-opacity':opacity}));
    return 'url(#'+id+')';
  }
  const humpHalfAngle = 14*Math.PI/180;
  function meter({parent,defs,prefix,key,angle,pointAt,energyAt,heightAt,xy,foot,axes,innerAxes,centre,ink,energy,local,whole,small,intensity=1}) {
    const g = el(parent,'g',{'data-instrument':energy?'hump':'lantern','pointer-events':'none'});
    const id=prefix+'-'+key, paper='var(--bg, var(--background, #120d20))';
    function guide(parent,offset) {
      const half=energy ? (small?11:15) : Math.min(small?5.5:7.5, .30*Math.abs(offset));
      line(parent,xy(-half,offset),xy(half,offset),{stroke:paper,'stroke-width':3.5,'stroke-dasharray':'3 3'});
      line(parent,xy(-half,offset),xy(half,offset),{stroke:ink,'stroke-width':1.6,'stroke-dasharray':'3 3','data-whole-guide':key,'data-guide':key,'data-cap-height':Math.abs(offset)});
    }
    if (energy) {
      const hump=el(g,'g',{'data-glyph':'hardy-hump','data-key':key,
        'data-reading':energyAt(angle),'data-probe-height':local});
      window.ConfocalView.drawHardyBars(hump,{ink,small,angle,halfAngle:humpHalfAngle,peak:local,heightAt,pointAt,
        normalAt:t=>[Math.cos(t)/axes[0],-Math.sin(t)/axes[1]]});
      guide(g,whole);
      return;
    }

    if (axes[1] > 0) {
      const clip=window.ConfocalView.coneClip(defs,id+'-inside',centre,axes,innerAxes);
      const inside=el(g,'g',{'data-meter-interior':key,...clip});
      const baseHalf=Math.min(small?5.5:7.5,local*.18);
      const fill=local>.01?gradient(defs,id+'-cone',foot,xy(0,-local),ink,[[0,.65],[1,.11]]):ink;
      path(inside,[foot,xy(-baseHalf,-local),xy(baseHalf,-local)],{fill,stroke:ink,'stroke-width':local>0?1.5:0,
          'data-glyph':'lighthouse','data-glyph-style':'cone','data-key':key},true);
      line(inside,foot,xy(0,-local),{stroke:ink,'stroke-width':.8,opacity:.22,'data-stem':key,'data-local-length':local});
      guide(inside,-whole);
    }
    const cross=el(g,'g',{'data-neon-cross':key,'stroke-linecap':'round'});
    const r=small?3.5:4.6;
    for(const slope of [-1,1]) {
      const a=[foot[0]-r,foot[1]-slope*r], b=[foot[0]+r,foot[1]+slope*r];
      line(cross,a,b,{stroke:ink,'stroke-width':6.6,opacity:.16+.13*intensity});
      line(cross,a,b,{stroke:paper,'stroke-width':3.8});
      line(cross,a,b,{stroke:ink,'stroke-width':2.4});
    }
  }
  // Unwrap the cyan hump's angular window. Integrals use the untapered trace.
  function inputEnergyPlot(figure) {
    const math=window.HardyMath, turn=2*Math.PI;
    const chart=figure.querySelector('.arc-body > svg');
    const curve=el(chart,'g',{}), fill=el(chart,'g',{}), axes=el(chart,'g',{});
    const flag=el(chart,'circle',{r:3.5,'class':'arc-probe'});
    const left=42, right=394, baseline=74, height=60;
    const x=t=>left+(right-left)*t/turn;
    const number=v=>Number(v.toPrecision(5)).toString();
    const degreeLabel=t=>Number((t*360/turn).toFixed(1))+'°';
    line(axes,[left,baseline-height],[left,baseline],{'class':'arc-axis'});
    line(axes,[left,baseline],[right,baseline],{'class':'arc-axis'});
    for (const [angle,name] of [[0,'0'],[Math.PI,'π'],[turn,'2π']]) {
      el(axes,'text',{x:x(angle),y:93,'text-anchor':'middle'},name);
    }
    const upper=el(axes,'text',{x:left-6,y:18,'text-anchor':'end'});
    el(axes,'text',{x:left-6,y:baseline+4,'text-anchor':'end'},'0');
    const location=figure.querySelector('[data-arc-range]');
    const part=figure.querySelector('[data-arc-contribution]');
    const total=figure.querySelector('[data-turn-mean]');
    let lastKey, packet, harmonics, maximum;
    const energyAt=t=>{
      const [re,im]=math.packetValue(packet,t);
      return re*re+im*im;
    };
    const y=t=>baseline-(maximum>0 ? height*energyAt(t)/maximum : 0);
    return function update(coefficients,radius,angle) {
      const key=radius+';'+coefficients.join(',');
      if (key!==lastKey) {
        lastKey=key;
        packet=math.packet(coefficients,radius);
        harmonics=math.energyHarmonics(packet);
        // A scaled single Legendre mode reaches its maximum at the real tip.
        maximum=energyAt(0);
        upper.textContent=maximum>0 ? Number(maximum.toPrecision(3)).toString() : '';
        curve.replaceChildren();
        const samples=Array.from({length:193},(_,i)=>{const t=turn*i/192;return [x(t),y(t)];});
        path(curve,samples,{'class':'arc-trace'});
        total.textContent=number(harmonics[0][0]);
      }
      const width=2*humpHalfAngle;
      const intervals=math.angularIntervals(angle,width);
      fill.replaceChildren();
      for (const [start,end] of intervals) {
        const points=Array.from({length:25},(_,i)=>{const t=start+(end-start)*i/24;return [x(t),y(t)];});
        path(fill,[[x(start),baseline],...points,[x(end),baseline]],{'class':'arc-area'},true);
      }
      const withinTurn=((angle%turn)+turn)%turn;
      flag.setAttribute('cx',x(withinTurn)); flag.setAttribute('cy',y(withinTurn));
      location.textContent=intervals.map(([a,b])=>degreeLabel(a)+'–'+degreeLabel(b)).join(' and ');
      part.textContent=number(math.arcEnergy(harmonics,angle,width));
    };
  }
  function branchGuide(parent,geo,targets) {
    if (targets.length!==2) return;
    // The common semimajor axis is half the sum of the distances to the foci ±1.
    const [a,b]=targets.map(([x,y])=>(Math.hypot(x-1,y)+Math.hypot(x+1,y))/2);
    const tolerance=64*Number.EPSILON*Math.max(a,b,1);
    if (Math.abs(a-b)>tolerance || Math.min(a,b)<=1+tolerance) return;
    const major=(a+b)/2, radius=major+Math.sqrt((major-1)*(major+1));
    const [rx,ry]=geo.axes(radius);
    const ring=el(parent,'ellipse',{cx:geo.cx,cy:geo.cy,rx,ry,fill:'none',
      stroke:'var(--muted,var(--foreground,#d9cede))','stroke-width':1,'stroke-opacity':.82,
      'stroke-dasharray':'.6 4','stroke-linecap':'round','vector-effect':'non-scaling-stroke',
      'data-confocal-guide':radius,'pointer-events':'none'});
    el(ring,'title',{},'Both branch endpoints lie on this confocal ellipse.');
  }
  function guideCaption(svg,element,atCentre=false) {
    if(!element) return;
    const visible=!!svg.querySelector('[data-confocal-guide]');
    const copy=visible ? 'The dotted ellipse passes through both branch images. In thesis coordinates both points have the same sum of distances to −1 and 1.' :
      atCentre ? 'The two branch images lie on the focal segment [−1, 1].' :
      'Both branch values have the same imaginary part in thesis coordinates. Here their sums of distances to the foci differ.';
    if(element.textContent!==copy) element.textContent=copy;
    element.toggleAttribute('data-guide-visible',visible);
  }
  const specs=[
    ['input','Start with the input function f on the middle ellipse.',-1,-1],
    ['output','End with the transfer response restricted to the middle ellipse.',1,-1],
    ['omega','The evaluation point for the two inverse branches.',0,-1],
    ['minus','Read g at the first branch image.',-1,1],
    ['plus','Read g at the second branch image.',1,1],
    ['j2','Restrict f to the innermost ellipse to obtain g.',-1,-1],
    ['core','Form the outer response h from the weighted branch values.',-.35,-1],
    ['jinf','Restrict h to the middle ellipse to obtain the output.',1,-1]
  ];
  function labels(svg,{width,height,focus=null,progress=null,showOnly=false,inputFoot='input',outputFoot='output'}={}) {
    svg.querySelector('[data-map-labels]')?.remove();
    const layer=el(svg,'g',{'data-map-labels':'','pointer-events':'none'});
    const occupied=[], small=width<540;
    const rim=small ? svg.querySelector('ellipse[data-boundary]')?.getBBox() : null;
    const bkg='var(--bg, var(--background, #120d20))';
    const obstacles=[...svg.querySelectorAll('[data-instrument],[data-branch-point]')].map(e=>e.getBBox());
    const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*
                           Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
    const origin=svg.querySelector('[data-branch-origin]');
    const argument=origin?.dataset.argument==='0'?'0':'\\omega';
    const argText=argument==='0'?'0':'ω';
    const textLabels={input:'f',output:'ℒf',omega:argText,minus:'τ₋('+argText+')',plus:'τ₊('+argText+')',
      j2:'𝒥₂',core:'ℒ̃ρ,τ',jinf:'𝒥∞'};
    const math={...formulas,...(small?{}:fullLabels),input:'f',output:'\\mathcal L f',omega:argument,
      minus:formulas.minus+'('+argument+')',plus:formulas.plus+'('+argument+')'};
    for (const [key,title,dx,dy] of specs) {
      if(showOnly && key!==focus) continue;
      const endpoint=key==='input'||key==='output', branch=key==='minus'||key==='plus';
      const point=branch||key==='omega', isMap=!endpoint&&key!=='omega';
      let marker, curve;
      if(endpoint) marker=svg.querySelector('[data-foot="'+(key==='input'?inputFoot:outputFoot)+'"]');
      if(key==='omega') marker=origin;
      if(branch) marker=svg.querySelector('[data-branch-point="'+key+'"]');
      if(isMap) curve=svg.querySelector('[data-operator="'+key+'"],[data-branch-arrow="'+key+'"]');
      if((endpoint||point)&&!marker || isMap&&!curve) continue;
      let anchor;
      const length=curve?curve.getTotalLength():0;
      if(marker) {
        const b=marker.getBBox();
        anchor={x:b.x+b.width/2,y:b.y+b.height/2};
      } else anchor=curve.getPointAtLength(length*(key==='core'?.48:.55));
      const pen={input:'var(--hardy-input,var(--viz-series-1))',output:'var(--hardy-output,var(--viz-series-5))',
        omega:'var(--ink,var(--foreground,#fff))',minus:'var(--hardy-input,var(--viz-series-1))',plus:'var(--hardy-response,var(--viz-series-3))'};
      const ink=pen[key]||curve.getAttribute('stroke');
      const widths={input:small?48:59,output:small?60:73,omega:small?19:23,minus:small?39:53,plus:small?39:53,
        j2:small?27:76,core:small?31:36,jinf:small?27:56};
      const w=widths[key], h=small?19:24;
      const xdist=marker?w/2+(small?5:9):(small?23:38), ydist=small?17:23;
      const candidates=[[dx,dy],[0,dy*1.5],[dx,0],[dx,1.8*dy],[-dx,dy],[dx,-dy],[0,-dy*1.5],[-dx,-dy],[dx*1.7,dy*1.6],[-dx*1.7,dy*1.6],
        [-1.6,-1.6],[1.6,-1.6],[-2.4,-2.4],[2.4,-2.4],[0,-3.2],[-2.2,1.4],[2.2,1.4]]
        .map(([ox,oy])=>[anchor.x+xdist*ox,anchor.y+ydist*oy]);
      if(rim) {
        // Use the margins for labels on a phone so the complete rims and both foci remain visible.
        for(const edge of [rim.x-w/2-6,rim.x+rim.width+w/2+6]) {
          for(const shift of [-h-4,0,h+4]) candidates.push([edge,anchor.y+shift]);
        }
        for(const edge of [rim.y-h/2-7,rim.y+rim.height+h/2+7]) {
          for(const shift of [-w,0,w]) candidates.push([anchor.x+shift,edge]);
        }
      }
      let best;
      for(const [candidateX,candidateY] of candidates) {
        const x=clamp(candidateX,w/2+2,width-w/2-2),y=clamp(candidateY,h/2+2,height-h/2-2);
        const box={x:x-w/2-3,y:y-h/2-2,width:w+6,height:h+4};
        let cost=occupied.reduce((v,b)=>v+8*overlap(b,box),0)+obstacles.reduce((v,b)=>v+overlap(b,box),0)+.11*Math.hypot(x-anchor.x,y-anchor.y);
        if(rim && rim.width>0 && rim.height>0) {
          const nx=Math.max(0,Math.abs(x-rim.x-rim.width/2)-w/2-2)/(rim.width/2);
          const ny=Math.max(0,Math.abs(y-rim.y-rim.height/2)-h/2-2)/(rim.height/2);
          cost+=280*Math.max(0,1.04-Math.hypot(nx,ny));
        }
        if(!best || cost<best.cost) best={x,y,box,cost};
      }
      const {x,y,box}=best;occupied.push(box);
      const attributes=endpoint?{'data-factor-endpoint':key==='input'?'start':'end'}:{};
      if(isMap) attributes['data-map-name']=key;
      if(point) attributes['data-point-name']=key;
      const group=el(layer,'g',{...attributes,'aria-label':title,'data-active':focus===key,
        opacity:marker||!focus||focus===key?1:.78});
      el(group,'title',{},title);
      const leader=Math.hypot(x-anchor.x,y-anchor.y), inset=marker&&leader>5?5/leader:0;
      line(group,[anchor.x+inset*(x-anchor.x),anchor.y+inset*(y-anchor.y)],[x,y],{stroke:ink,'stroke-width':.7,opacity:.77});
      if(!marker) dot(group,[anchor.x,anchor.y],1.45,{fill:ink});
      el(group,'rect',{x:x-w/2,y:y-h/2,width:w,height:h,rx:4,fill:bkg,'fill-opacity':.96,stroke:ink,'stroke-opacity':focus===key?.72:.32,'stroke-width':.8});
      if(endpoint) el(group,'text',{x:x-w/2+(small?4:6),y:y+.6,'dominant-baseline':'middle','data-action-word':'',
        style:'fill:'+ink+';font:600 '+(small?10:12)+'px Inter, sans-serif'},key==='input'?'Start':'End');
      const formulaX=endpoint?x+(small?12:15):x;
      const mathWidth=endpoint?w-(small?32:37):w-6;
      if(!formulaLabel(group,math[key],formulaX,y,ink,mathWidth,small?13:19)) {
        el(group,'text',{x:formulaX,y:y+4,'text-anchor':'middle',style:'fill:'+ink+';font:italic '+(small?13:16)+'px Cambria Math,serif'},textLabels[key]);
      }
      if(curve && key===focus && progress!==null) {
        if (branch) {
          // Reveal the evaluation arrow while the image stays at the mathematical endpoint.
          curve.setAttribute('stroke-dasharray',length+' '+length);
          curve.setAttribute('stroke-dashoffset',length*(1-clamp(progress,0,1)));
          const halo=dot(layer,[anchor.x,anchor.y],7,{fill:'none',stroke:'#ffd787','stroke-width':1.5,
            'clip-path':marker.parentElement.getAttribute('clip-path'),'data-branch-highlight':key});
          halo.setAttribute('pointer-events','none');
        } else {
          const pt=curve.getPointAtLength(length*clamp(progress,0,1));
          dot(layer,[pt.x,pt.y],5.5,{fill:'#ffd787',stroke:bkg,'stroke-width':2,'data-traveller':key});
        }
      }
    }
  }
  window.HardyMapArt={meter,labels,branchGuide,guideCaption,inputEnergyPlot};
})();
