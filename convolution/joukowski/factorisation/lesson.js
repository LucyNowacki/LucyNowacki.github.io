/* Adapted from the approved inline moving-meter diagram. Local state and local MathJax. */
(()=>{
'use strict';
const root=document.getElementById('hardy-moving-landscape'),$=q=>root.querySelector(q),$$=q=>[...root.querySelectorAll(q)];
const NS='http://www.w3.org/2000/svg',TAU=2*Math.PI,N=4096;
const outerLimit=window.HardyMath.limits.rho[1];
let s=1, r=1, rho=1;
const C={r:'var(--viz-series-1)',s:'var(--viz-series-2)',rho:'var(--viz-series-3)',out:'var(--viz-series-5)',red:'var(--red)',fg:'var(--foreground)',muted:'var(--muted-foreground)',border:'var(--border)',bg:'var(--background)'};
const sketchAngle=135;
const drawEnergy=window.HardyMapArt.inputEnergyPlot($('[data-input-arc]'));
const drawSpacing=window.HardySpacing.mount($('#hm-scale'),true,draw);
let state={n:2,angle:sketchAngle,amplitude:1.5,vary:false},data,svg,geo,dragging=false,frame=0,playing=false;
// Fixed offsets preserve the sketch's arrangement as the input probe moves.
function probeAngles(){const a=state.angle*Math.PI/180;return {a,b:a-Math.PI/2,c:a-7*Math.PI/36,d:a-Math.PI/4};}
const mul=(a,b)=>[a[0]*b[0]-a[1]*b[1],a[0]*b[1]+a[1]*b[0]];
function P(n,z){if(n===0)return [1,0];let a=[1,0],b=z;for(let k=1;k<n;k++){const q=mul(z,b).map((v,i)=>((2*k+1)*v-k*a[i])/(k+1));a=b;b=q;}return b;}
function contributions(z){
 const weighted = sign => P(state.n,[(z[0]+sign)/2,z[1]/2]).map(value=>value/2);
 const minus=weighted(-1), plus=weighted(1);
 return {minus,plus,sum:[minus[0]+plus[0],minus[1]+plus[1]]};
}
function response(z){return contributions(z).sum;}
const gamma=(R,t)=>[(R+1/R)*Math.cos(t)/2,(R-1/R)*Math.sin(t)/2];
const abs=z=>Math.hypot(...z),fmt=v=>Math.abs(v)<1e-10?'0':Number(v.toPrecision(4)).toString();
function compute(){
 let ef=0, eh=0, ms=0, mo=0, branchPeak=0;
 for(let j=0;j<N;j++){
  const t=TAU*j/N, middle=gamma(r,t);
  ef+=abs(P(state.n,middle))**2/N;
  eh+=abs(response(middle))**2/N;
  ms=Math.max(ms,abs(P(state.n,gamma(s,t))));
  const core=contributions(gamma(rho,t));
  mo=Math.max(mo,abs(core.sum));
  branchPeak=Math.max(branchPeak,abs(core.minus),abs(core.plus),abs(core.sum));
 }
 return {ef,eh,ms,mo,branchPeak};
}
const amplitude=()=>state.amplitude*(state.vary?1+.35*Math.cos(2*state.angle*Math.PI/180):1);
function measures(){const t=probeAngles(),A=amplitude();return [
 {key:'a',letter:'A',name:'Input Hardy',R:r,t:t.a,energy:true,color:C.r,local:A*A*abs(P(state.n,gamma(r,t.a)))**2,global:A*A*data.ef},
 {key:'b',letter:'B',name:'Output Hardy',R:r,t:t.b,energy:true,color:C.out,local:A*A*abs(response(gamma(r,t.b)))**2,global:A*A*data.eh},
 {key:'c',letter:'C',name:'Inner sup',R:s,t:t.c,energy:false,color:C.s,local:A*abs(P(state.n,gamma(s,t.c))),global:A*data.ms},
 {key:'d',letter:'D',name:'Outer sup',R:rho,t:t.d,energy:false,color:C.rho,local:A*abs(response(gamma(rho,t.d))),global:A*data.mo}
 ];}
function node(tag,attrs={},parent=svg){const e=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))e.setAttribute(k,v);parent.appendChild(e);return e;}
function line(a,b,color,width=1,extra={}){return node('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke:color,'stroke-width':width,...extra});}
function path(points,attrs={}){return node('path',{d:points.map((p,i)=>`${i?'L':'M'}${p[0]},${p[1]}`).join(' '),fill:'none',...attrs});}
function text(x,y,label,anchor='middle',extra={}){const n=node('text',{x,y,'text-anchor':anchor,...extra});n.textContent=label;return n;}
function circle(p,rad,fill,extra={}){return node('circle',{cx:p[0],cy:p[1],r:rad,fill,...extra});}
function displayPoint(z){
 const [x,y]=geo.view.point(...z);
 return [geo.cx+x,geo.cy-y];
}
function operatorMaps(){
 const t=probeAngles(),defs=node('defs');
 for(const[key,color]of[['j2',C.r],['core',C.rho],['jinf',C.out]]){const m=node('marker',{id:'hm-arrow-'+key,viewBox:'0 0 10 10',refX:8,refY:5,markerWidth:5.8,markerHeight:5.8,orient:'auto','markerUnits':'userSpaceOnUse'},defs);node('path',{d:'M0,0 L10,5 L0,10 Z',fill:color},m);}
 const mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u),polar=(axes,angle)=>[geo.cx+axes[0]*Math.cos(angle),geo.cy-axes[1]*Math.sin(angle)];
 const inner=geo.axes(s),middle=geo.axes(r),outer=geo.axes(rho);
 const specs=[
  {key:'j2',color:C.r,label:'J₂',at:u=>polar(mix(middle,inner,u),t.a+(t.c-t.a)*u)},
  {key:'core',color:C.rho,label:'L̃',at:u=>polar(mix(inner,outer,u),t.c+(t.d-t.c)*u+.16*Math.sin(Math.PI*u))},
  {key:'jinf',color:C.out,label:'J∞',at:u=>polar(mix(outer,middle,u),t.d+(t.b-t.d)*u)}
 ];
 for(const q of specs){const points=Array.from({length:75},(_,i)=>q.at(.03+.94*i/74));path(points,{stroke:q.color,'stroke-width':1.1,'stroke-dasharray':'6 5','stroke-opacity':.8,'marker-end':'url(#hm-arrow-'+q.key+')','data-operator':q.key});}
}
function branchMaps(){
 const theta=probeAngles().d,omega=gamma(rho,theta),start=geo.at(rho,theta);
 circle(start,0,'none',{'data-branch-origin':'','data-argument':'omega'});
 const points=[];
 for(const[sign,key]of[[-1,'minus'],[1,'plus']]){
  const z=[(omega[0]+sign)/2,omega[1]/2],end=displayPoint(z),v=[end[0]-start[0],end[1]-start[1]],length=abs(v),T=v.map(x=>x/length),normal=[-T[1],T[0]],from=start.map((x,i)=>x+T[i]*Math.min(7,length/3)),control=start.map((x,i)=>(x+end[i])/2+normal[i]*sign*(geo.small?8:16));
  node('path',{d:`M${from[0]},${from[1]} Q${control[0]},${control[1]} ${end[0]},${end[1]}`,fill:'none',stroke:C.fg,'stroke-width':1.05,'data-branch-arrow':key});
  window.ConfocalView.drawBranchLanding(svg,geo,s,end,control,sign,z,sign<0?C.r:C.rho,C.fg,'hm-landing-'+key);
  circle(end,16,'transparent',{'data-tooltip':`τ${sign<0?'−':'+'}(ω) = ${fmt(z[0])} ${z[1]<0?'−':'+'} ${fmt(Math.abs(z[1]))}i`});
  const [a,b]=window.HardyMath.axes(s);
  const level=b>0 ? (z[0]/a)**2+(z[1]/b)**2 : null;
  points.push({branch:sign,source:omega,target:z,innerEllipseLevel:level,
    strictlyInside:level!==null && level<1,display:end});
 }
 root.dataset.branchPoints=JSON.stringify(points);
}
function meter(m){
 const axes=geo.axes(m.R),foot=geo.at(m.R,m.t),tangent=[-axes[0]*Math.sin(m.t),-axes[1]*Math.cos(m.t)],len=abs(tangent),T=len>1e-12?tangent.map(x=>x/len):[1,0],normal=[-T[1],T[0]];
 const innerRadius=[s,r,rho].filter(radius=>radius<m.R).at(-1);
 const room=m.energy ? Infinity : window.ConfocalView.coneCapacity(axes,innerRadius && geo.axes(innerRadius));
 const lengthFor=value=>window.HardyMath.meterLength(value,geo.small,room);
 const local=lengthFor(m.local), whole=lengthFor(m.global);
 const xy=(u,v)=>[foot[0]+T[0]*u+normal[0]*v,foot[1]+T[1]*u+normal[1]*v];
 const A=amplitude();
 const energyAt=t=>{
   const point=gamma(m.R,t);
   return A*A*abs(m.key==='a'?P(state.n,point):response(point))**2;
 };
 const group=node('g',{'data-gauge':m.key,'data-local':m.local,'data-whole':m.global,
   'data-height':local,'data-energy':m.energy,'data-radius':m.R});
 const defs=node('defs');
 window.HardyMapArt.meter({parent:group,defs,prefix:'hm-probe',key:m.key,angle:m.t,
   pointAt:t=>geo.at(m.R,t),energyAt,heightAt:t=>lengthFor(energyAt(t)),xy,foot,axes,innerAxes:innerRadius && geo.axes(innerRadius),centre:[geo.cx,geo.cy],ink:m.color,
   energy:m.energy,local,whole,small:geo.small,intensity:m.global?Math.min(1,m.local/m.global):0});
 circle(foot,m.energy?3.4:4,m.energy?C.bg:'transparent',{stroke:m.energy?m.color:'none','stroke-width':1.6,'data-foot':m.key});
 if(m.key==='a')circle(foot,20,'transparent',{'data-drag-hit':'true'});

}
function draw(){
 const w=Math.max(180,$('#hm-scene').getBoundingClientRect().width), small=w<520;
 const pad=small?36:80, rx=Math.min(360,(w-2*pad)/2), surface=outerLimit;
 const unitScale=rx/((surface+1/surface)/2);
 const zoom=Number($('#hm-drawing-scale').value)/100;
 const view=window.ConfocalView.create({scale:unitScale*zoom,transitionRadius:r});
 const axes=view.axes;
 const ry=axes(rho)[1]/zoom, h=2*(ry+(small?58:90)), cx=w/2, cy=h/2;
 geo={w,h,cx,cy,focal:view.focal,view,small,axes,at:(R,t)=>{const [x,y]=view.at(R,t);return[cx+x,cy-y];}};
 if(!svg){svg=document.createElementNS(NS,'svg');svg.classList.add('hm-diagram','cursor-interaction');svg.setAttribute('role','img');$('#hm-scene').appendChild(svg);svg.addEventListener('pointerdown',startDrag);svg.addEventListener('pointermove',moveDrag);svg.addEventListener('pointerup',endDrag);svg.addEventListener('pointercancel',endDrag);}
 svg.setAttribute('viewBox',`0 0 ${w} ${h}`);svg.setAttribute('height',h);svg.replaceChildren();
 root.dataset.radiusRegime=rho===1?'segment':'inside';
 if(rho===1){
  const description='All three boundaries coincide with [−1, 1]. The cyan and rose points are the two real inverse images.';
  node('title').textContent='The three ellipses at radius one';
  node('desc').textContent=description;
  svg.setAttribute('aria-label',description);
  const images=window.ConfocalView.drawAffineIntervalLimit(svg,geo,Math.cos(probeAngles().d));
  root.dataset.branchPoints=JSON.stringify(images.map(p=>({branch:p.sign,source:p.source,target:p.target,
    innerEllipseLevel:null,strictlyInside:false,display:p.displayTarget})));
  $('#hm-confocal-caption').textContent='The two halves of the interval are the images of [−1, 1] under the two branches.';
  drawSpacing(svg,geo,[1,1,1]);
  return;
 }
 node('title').textContent='Two striped Hardy humps and two supremum cones';
 node('desc').textContent='Three nested ellipses. Start marks the input f and End marks the output L f on the middle ellipse. Dashed arrows carry the functions f to g to h to L f. Each hump division rises perpendicular to its own point on the ellipse. Two solid arrows start at the neon cross at the outer point omega and point to the two inverse-branch images. Both inverse branches map the closed outer ellipse strictly inside the mint ellipse. '+(view.illustrated?'The short view compresses the drawing near the real interval.':'Both axes use the same Euclidean scale for every point and boundary.');
 for(const[R,c,key]of[[rho,C.rho,'rho'],[r,C.r,'r'],[s,C.s,'s']])node('ellipse',{cx,cy,rx:axes(R)[0],ry:axes(R)[1],fill:'none',stroke:c,'stroke-width':1.6,'data-boundary':key,'data-radius':R});
 window.ConfocalView.drawBranchLoci(svg,rho,displayPoint,C.r,C.rho);
 const omega=gamma(rho,probeAngles().d);
 window.HardyMapArt.branchGuide(svg,geo,[-1,1].map(sign=>[(omega[0]+sign)/2,omega[1]/2]));
 window.HardyMapArt.guideCaption(svg,$('#hm-confocal-caption'));
 drawSpacing(svg,geo,[s,r,rho]);
 operatorMaps();
 window.ConfocalView.drawFocalGuide(svg,geo,C.red);
 branchMaps();
 measures().forEach(meter);
 window.HardyMapArt.labels(svg,{width:w,height:h,inputFoot:'a',outputFoot:'b'});
 for(const e of svg.querySelectorAll('[data-tooltip]'))node('title',{},e).textContent=e.dataset.tooltip;
 svg.setAttribute('aria-label',`Input angle ${Math.round(state.angle)} degrees, degree ${state.n}, effective amplitude ${fmt(amplitude())}. Four moving measurement markers connected by three operator arrows.`);
}
function showBranchSum(){
 const plane=$('#hm-vector-plane'), at=probeAngles().d;
 const branches=contributions(gamma(rho,at));
 const A=amplitude();
 const value=key=>branches[key].map(x=>A*x);
 const display=z=>fmt(z[0])+' '+(z[1]<-1e-10?'−':'+')+' '+fmt(Math.abs(z[1]))+'i';
 for(const key of ['minus','plus','sum']) $('#hm-'+key+'-value').textContent=display(value(key));
 const reference=Math.max(.001,data.branchPeak*(state.amplitude||1)*(state.vary?1.35:1));
 const xy=z=>[120+63*z[0]/reference,89-63*z[1]/reference];
 plane.replaceChildren();
 const segment=(start,end,col,weight=1.2)=>node('line',{x1:start[0],y1:start[1],x2:end[0],y2:end[1],stroke:col,'stroke-width':weight},plane);
 const label=(x,y,value)=>{node('text',{x,y,fill:C.muted,'font-size':12},plane).textContent=value;};
 segment([16,89],[232,89],C.border);
 segment([120,15],[120,167],C.border);
 label(221,107,'Re');label(129,23,'Im');label(124,106,'0');
 const arrow=(start,end,col)=>{
  const dx=end[0]-start[0],dy=end[1]-start[1],length=Math.hypot(dx,dy);
  if(length<.2)return;
  const ux=dx/length,uy=dy/length,head=Math.min(8,length*.48),bx=end[0]-head*ux,by=end[1]-head*uy;
  segment(start,[bx,by],col,2.7);
  node('path',{d:`M${end[0]},${end[1]} L${bx-uy*head*.45},${by+ux*head*.45} L${bx+uy*head*.45},${by-ux*head*.45} Z`,fill:col},plane);
 };
 const start=xy([0,0]),joint=xy(value('minus')),tip=xy(value('sum'));
 arrow(start,joint,C.r);
 arrow(joint,tip,C.rho);
 node('circle',{cx:tip[0],cy:tip[1],r:4.3,fill:'var(--hm-probe)',stroke:C.bg,'stroke-width':1.4},plane);
 plane.setAttribute('aria-label','Complex value plane. First branch '+display(value('minus'))+', second branch '+display(value('plus'))+', sum '+display(value('sum'))+'.');
}
function readouts(announce=false){
 $('#hm-angle').value=state.angle;$('#hm-degree').value=state.n;$('#hm-amplitude').value=state.amplitude;
 $('#hm-angle-out').textContent=Math.round(state.angle)+'°';$('#hm-degree-out').textContent=state.n;$('#hm-amplitude-out').textContent=fmt(state.amplitude);
 showBranchSum();
 $('#hm-vary').checked=state.vary;$('#hm-family-status').textContent=state.vary?`Moving the point also changes f · effective amplitude = ${fmt(amplitude())}`:'Fixed input function · moving probes change local readings only.';
 const coefficients=Array(state.n+1).fill(0);
 coefficients[state.n]=amplitude();
 drawEnergy(coefficients,r,probeAngles().a);
 const vals=measures();for(const m of vals){$('#hm-local-'+m.key).textContent=fmt(m.local);$('#hm-full-'+m.key).textContent=(m.energy?'Mean ≈ ':'Max ≈ ')+fmt(m.global);}
 root.dataset.angle=state.angle;root.dataset.degree=state.n;root.dataset.amplitude=state.amplitude;root.dataset.effectiveAmplitude=amplitude();root.dataset.vary=state.vary;root.dataset.values=JSON.stringify(vals.map(m=>({key:m.key,local:m.local,global:m.global})));
 const normSummary=rho===1?'At radius 1 the input and both branch images are real. Increase a radius to recover the Hardy and supremum measurements.':`Hardy norms: input ≈ ${fmt(Math.sqrt(vals[0].global))}, output ≈ ${fmt(Math.sqrt(vals[1].global))}.`;
 $('#hm-status').textContent=normSummary;
 if(announce)$('#hm-announcement').textContent=normSummary;
}
function render(announce=false){draw();readouts(announce);}
$('#hm-drawing-scale').addEventListener('input',e=>{
 $('#hm-drawing-scale-out').value=e.target.value+'%';
 draw();
});
function stop(){cancelAnimationFrame(frame);playing=false;$('#hm-play').textContent='Move once around';$('#hm-play').setAttribute('aria-pressed','false');}
function save(){try{localStorage.setItem('convolution-factorisation-v1',JSON.stringify({modelContent:{kind:'hardy-factorisation-moving-meters',version:2,...state,boundaryRadii:{s,r,rho}}}));}catch{}}
function restore(raw){const p=raw?.modelContent||raw?.privateContent;if(!p||p.version!==2||p.kind!=='hardy-factorisation-moving-meters')return;({s,r,rho}=window.HardyMath.repairAffineRadii(p.boundaryRadii));state={angle:Number.isFinite(p.angle)?Math.max(0,Math.min(360,p.angle)):135,n:Number.isFinite(p.n)?Math.max(0,Math.min(6,Math.round(p.n))):2,amplitude:Number.isFinite(p.amplitude)?Math.max(0,Math.min(2,p.amplitude)):1,vary:p.vary===true};}
function pointer(e){const b=svg.getBoundingClientRect();return[(e.clientX-b.left)*geo.w/b.width,(e.clientY-b.top)*geo.h/b.height];}
function angleAt(p){const a=geo.axes(r);return (Math.atan2((geo.cy-p[1])/a[1],(p[0]-geo.cx)/a[0])*180/Math.PI+360)%360;}
function startDrag(e){if(e.button!==0||rho===1)return;const p=pointer(e),a=geo.axes(r),dx=(p[0]-geo.cx)/a[0],dy=(geo.cy-p[1])/a[1];if(Math.abs(Math.hypot(dx,dy)-1)>.24)return;stop();dragging=true;svg.setPointerCapture(e.pointerId);svg.style.touchAction='none';state.angle=angleAt(p);render();e.preventDefault();}
function moveDrag(e){if(dragging){state.angle=angleAt(pointer(e));render();}}
function endDrag(e){if(!dragging)return;dragging=false;svg.style.touchAction='pan-y';if(svg.hasPointerCapture(e.pointerId))svg.releasePointerCapture(e.pointerId);readouts(true);save();}
for(const[id,key]of[['hm-angle','angle'],['hm-degree','n'],['hm-amplitude','amplitude']]){$('#'+id).addEventListener('input',e=>{stop();state[key]=+e.target.value;if(key==='n')data=compute();render();});$('#'+id).addEventListener('change',()=>{readouts(true);save();});}
window.addEventListener('confocal-view-change',()=>render());
$('#hm-vary').addEventListener('change',e=>{stop();state.vary=e.target.checked;render(true);save();});
$('#hm-arrange').addEventListener('click',()=>{stop();state.angle=sketchAngle;render(true);save();});
$('#hm-play').addEventListener('click',()=>{if(playing){stop();readouts(true);save();return;}if(matchMedia('(prefers-reduced-motion: reduce)').matches){state.angle=(state.angle+45)%360;render(true);save();return;}playing=true;$('#hm-play').textContent='Pause';$('#hm-play').setAttribute('aria-pressed','true');const start=performance.now(),from=state.angle;let last=0;function tick(now){const u=Math.min(1,(now-start)/12000);state.angle=(from+u*360)%360;if(now-last>35||u===1){render();last=now;}if(u<1)frame=requestAnimationFrame(tick);else{stop();readouts(true);save();}}frame=requestAnimationFrame(tick);});
try{restore(JSON.parse(localStorage.getItem('convolution-factorisation-v1')));}catch{}
window.FactorisationRadii.mount($('.factor-radii'),{s,r,rho},next=>{
 stop(); ({s,r,rho}=next); data=compute(); render(true); save();
});
window.addEventListener('pagehide',stop);
data=compute();render(true);new ResizeObserver(()=>draw()).observe($('#hm-scene'));root.dataset.ready='true';
Promise.resolve(window.MathJax?.startup?.promise).then(()=>window.MathJax.typesetPromise([...document.querySelectorAll('.math,.math-static')])).then(()=>{root.dataset.mathReady='true';draw();}).catch(()=>{root.dataset.mathReady='error';$('#hm-status').textContent='Formulas could not load. Reload the page to try again.';});
})();
