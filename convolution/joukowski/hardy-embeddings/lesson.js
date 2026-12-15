/* Four staged lessons share one calculation model and one interactive renderer. */
(() => {
'use strict';
const root=document.getElementById('hardy-app');if(!root)return;
const M=window.HardyMath,V=window.HardyScenes,kind=root.dataset.kind,$=s=>root.querySelector(s),TAU=2*Math.PI;
if(!M||!V){root.insertAdjacentHTML('afterbegin','<p role="alert">The interactive lesson could not load. Reload this page to try again.</p>');return;}
const fmt=n=>Number.isFinite(n)?((n===0 || (kind!=='synthesis' && Math.abs(n)<1e-13))?'0':Number(n.toPrecision(5)).toString()):'—';
const colours={source:'var(--hardy-input)',target:'var(--hardy-image)',input:'var(--hardy-input)',image:'var(--hardy-image)',response:'var(--hardy-response)',output:'var(--hardy-output)'};
const texNames={source:'f',target:'F_N',input:'f',image:'g',response:'h',output:'h|_{E_r}'};
const embedding = kind === 'j2' || kind === 'jinf';
const energyMeterName = 'Hardy energy hump';
const modulusMeterName = kind === 'j2' ? 'Supremum cone' : 'Modulus lighthouse';
const titles={synthesis:'Weighted synthesis',j2:'Hardy to uniform',jinf:'Uniform to Hardy',transfer:'Two strict gaps'};
const story={
 synthesis:[
  ['How much of the coefficient decay survives reconstruction?','The outer radius supplies decay. Reconstructing on the smaller ellipse spends part of that decay, leaving the ratio q. The spectrum below shows the remaining scalar budget.',String.raw`\(|c_n|\,r^n\le A(2n+1)(r/R)^n\)`],
  ['Keep degrees zero through N − 1','The retained polynomial uses exactly N Legendre coefficients. Move N to see terms pass between the retained part and the tail. Both inner-ellipse instruments now measure the retained polynomial.',String.raw`\(\mathcal P_Nf=\sum_{n=0}^{N-1}a_n(f)P_n\)`],
  ['The omitted terms have a summable budget','Both inner-ellipse instruments now measure the omitted polynomial. Its local value can cancel, while the positive scalar tail bounds all possible directions. In this finite example the actual residual is zero once all 48 terms are retained.',String.raw`\(\mathsf T_N(q)=q^N\left[\frac{2N+1}{1-q}+\frac{2q}{(1-q)^2}\right]\)`]
 ],
 j2:[
  ['Measure angular energy on the outer ellipse','The input is normalized in the Hardy norm. The height of the hump at the probe reads the squared modulus. Each division rises perpendicular to the boundary at its own base. Equal steps in the angle have equal weight in the integral. The dashed tick marks the mean over one full turn.',String.raw`\(\|f\|_{H^2(E_R)}^2=\frac1{2\pi}\int_0^{2\pi}|f(\Gamma_R(t))|^2\,dt\)`],
  ['The strict gap gives a pointwise ceiling','Restrict the same function to the smaller ellipse. Coefficient decay and mode growth combine to bound its supremum. The neon cross marks the sampled point on the inner boundary. The depth of the gold cone shows its modulus. The dashed tick marks the boundary maximum.',String.raw`\(\|\mathcal J_2^{R\to r}\|\le C_2(R)\,\mathsf S_\infty(r/R)\)`],
  ['Bound the omitted degrees on the inner ellipse','Fix R and r, then increase N. The first omitted degree advances to N and the sum of the remaining coefficient bounds shrinks. For the nine-term example the residual vanishes at N = 9.',String.raw`\(\|\mathcal J_2^{R\to r}-\mathcal P_N\|\le C_2(R)\,\mathsf T_N(r/R)\)`]
 ],
 jinf:[
  ['Start with a uniform ceiling','The outer lighthouse shows the local modulus. Its dashed guide is the maximum over the whole outer boundary. The input polynomial is normalized so that its outer supremum equals A.',String.raw`\(|f(\Gamma_R(t))|\le\|f\|_{H^\infty(E_R)}\)`],
  ['Every inner energy sample lies below the ceiling squared','The inner hump now measures angular energy. Averaging values bounded by A squared gives an average at most A squared. A constant input makes this equality visible.',String.raw`\(\|\mathcal J_\infty^{R\to r}f\|_{H^2(E_r)}\le\|f\|_{H^\infty(E_R)},\qquad\|\mathcal J_\infty^{R\to r}\|=1\)`],
  ['Bound the projection tail on the inner ellipse','Increase N to remove low degrees from the residual. Compare its Hardy norm with the coefficient estimate on the larger ellipse, multiplied by the mode growth on the smaller ellipse.',String.raw`\(\|\mathcal J_\infty^{R\to r}-\mathcal P_N\|\le C_\infty(R)\,\mathsf T_N(r/R)\)`]
 ],
 transfer:[
  ['Restrict the input to the branch-image ellipse','The input and output live on the same Hardy ellipse. The first restriction makes the function available as bounded analytic data on the smaller ellipse. These moving markers are linked probes of whole functions.',String.raw`\(H^2(E_r)\xrightarrow{\mathcal J_2^{r\to r_\tau(\rho)}}H^\infty(E_{r_\tau(\rho)}),\qquad q_{\rm gap}=\frac{r_\tau(\rho)}{r}\)`],
  ['Follow the two solid inverse-branch arrows','At a response point on the outer ellipse, the operator evaluates the input at the two affine branch images. Dashed arrows connect functions. Solid arrows identify the two evaluation points.',String.raw`\(h(\omega)=\frac12g\!\left(\frac{\omega-1}{2}\right)+\frac12g\!\left(\frac{\omega+1}{2}\right)\)`],
  ['Return to the Hardy ellipse and compare the two gaps','Moving the Hardy ellipse outward enlarges the input gap and narrows the output gap. The larger ratio controls the slower geometric factor. Compare them in the plot below.',String.raw`\(q_{\rm gap}=\frac{r_\tau(\rho)}{r},\qquad q_{\rm out}=\frac{r}{\rho},\qquad q_*=\max\{q_{\rm gap},q_{\rm out}\}\)`]
 ]};
let state=M.defaults(kind),stage=0,focus='',model,frame=0,playing=false,saveTimer=0,resizeFrame=0,mathChain=Promise.resolve(),lastLive=0;
let drawSpacing;
const storageKey='convolution-hardy-lessons-v1-'+kind;
const transferRadiusKeys = {rho:'rho', image:'s', hardy:'r'};
if (kind === 'transfer') state.boundaryRadii = {s:1, r:1, rho:1};
try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(saved?.version===1){state=kind==='transfer' ? M.sanitize(kind,{...saved.state,geometryOnly:false}) : {...state,...saved.state};stage=Math.max(0,Math.min(2,Number(saved.stage)||0));focus=typeof saved.focus==='string'?saved.focus:'';}}catch{}
if(kind==='synthesis')state.R=M.defaults(kind).R;
const svg=$('#hardy-scene'),profile=$('#hardy-profile');
function typeset(elements){if(!window.MathJax?.startup?.promise)return;mathChain=mathChain.catch(()=>{}).then(()=>window.MathJax.startup.promise).then(()=>window.MathJax.typesetPromise(elements)).catch(()=>{});}
function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{try{localStorage.setItem(storageKey,JSON.stringify({version:1,state,stage,focus}));}catch{}},120);}
function text(id,value){const node=$(id);if(node)node.textContent=value;}
function setHTML(node,markup){if(window.MathJax?.typesetClear)window.MathJax.typesetClear([node]);node.innerHTML=markup;}
function control(key,label,min,max,step,hint=''){return `<div class="hardy-control"><label for="hardy-${key}">${label}<output data-out="${key}"></output></label><input type="range" id="hardy-${key}" data-control="${key}" min="${min}" max="${max}" step="${step}" aria-label="${label}">${hint?`<small>${hint}</small>`:''}</div>`;}
function setup(){
 const content=$('#hardy-controls'),scene=svg.parentElement;
 // The page source remains readable without JavaScript. Move its live slots into a shared responsive lab.
 const workspace=document.createElement('div');workspace.className='hardy-workspace';content.before(workspace);workspace.before($('#hardy-stage-copy'));workspace.append(content);
 const column=document.createElement('div');column.className='hardy-visual-column';workspace.append(column);column.append($('#hardy-legend'));
 const diagram=document.createElement('div');diagram.className='hardy-diagram-wrap';column.append(diagram);diagram.append(svg);
 const caption=document.createElement('div');caption.className='hardy-diagram-caption';caption.innerHTML=kind==='j2' ? '<span>The centre bar gives the local squared modulus.</span><span>Cone depth gives local modulus.</span><span>Dashed ticks mark the full-circle mean or maximum.</span>' : '<span>Centre bar · local squared modulus</span><span>Light: local modulus</span><span>Dashed cap: whole mean or '+(kind==='synthesis'?'sampled maximum':'supremum')+'</span><span>Gauge heights are compressed.</span>';diagram.append(caption);
 if (embedding) {
  root.addEventListener('click', event => {
   const button=event.target.closest('[data-embedding-part]');
   if(!button)return;
   const part=button.dataset.embeddingPart;
   chooseStage(part==='full'?1:2,true,part);
  });
  diagram.id = 'boundary-diagram';
  diagram.setAttribute('role', 'region');
  diagram.setAttribute('aria-labelledby', 'boundary-diagram-title');
  const bar = document.createElement('div');
  bar.className = 'boundary-heading';
  bar.innerHTML = '<h3 id="boundary-diagram-title">Outer and inner boundaries</h3><button type="button" data-view-size aria-haspopup="dialog">Enlarge diagram</button>';
  diagram.prepend(bar, $('#hardy-legend'));
  caption.dataset.measurementScale = '';
 }
 if(kind==='synthesis')caption.textContent='The hump and cone meet at the same point on the inner rim. Each bar samples the squared modulus in its angular bin. The cone points inward by the local modulus. The dashed ticks mark the whole-rim references on fixed, compressed scales.';
 if(kind==='synthesis')root.addEventListener('click',event=>{
  const button=event.target.closest('[data-cut]');
  if(!button)return;
  const slider=$('#hardy-N');
  slider.value=Number(slider.value)+Number(button.dataset.cut);
  slider.dispatchEvent(new Event('input',{bubbles:true}));
 });
 if(kind==='transfer')caption.insertAdjacentHTML('beforeend','<span><i class="line-dash"></i>Function maps</span><span><i class="line-solid"></i>Inverse-branch point maps</span>');
 const scaleControl = document.createElement('div');
 scaleControl.className = 'hardy-geometry-scale';
 scaleControl.innerHTML = '<label>Ellipse view <select data-confocal-size><option value="illustration" selected>Short interval</option><option value="1">True scale</option><option value="2">True scale · half size</option><option value="3">True scale · one-third size</option></select></label><span>The short view compresses the drawing near [−1, 1]. Choose True scale to measure distances.</span>';
 scaleControl.querySelector('select').value=window.ConfocalView.mode;
 caption.before(scaleControl);
 drawSpacing = window.HardySpacing.mount(scaleControl, kind === 'transfer', draw);
 if (kind === 'j2') {
  const measure = $('#ellipse-spacing');
  const preset = document.createElement('button');
  preset.type = 'button';
  preset.className = 'math';
  preset.innerHTML = 'Use the film’s radii \\(R=2,\\ r=\\tfrac{3}{2}\\)';
  preset.addEventListener('click', () => {
   stop();
   state.R = 2;
   state.r = 1.5;
   const size=scaleControl.querySelector('[data-confocal-size]');
   size.value='1';
   size.dispatchEvent(new Event('change',{bubbles:true}));
   update();
   save();
  });
  measure.append(preset);
 }
 window.addEventListener('confocal-view-change',draw);
 (embedding ? diagram : column).append($('#hardy-readings'));
 const profilePanel=document.createElement('div');profilePanel.className='hardy-profile-panel';profilePanel.innerHTML='<div class="hardy-profile-heading"><h3 id="hardy-profile-title">Boundary profile</h3><span>Click the profile to move the probe</span></div>';profilePanel.append(profile);profilePanel.insertAdjacentHTML('beforeend','<p class="hardy-profile-note" id="hardy-profile-note"></p>');column.append(profilePanel);
 if(scene!==root&&scene!==column&&scene.children.length===0)scene.remove();
 let html='<h3>Explore the mechanism</h3>';
 if(kind==='transfer'){
  const ranges = M.mappedSliderRanges();
  html += control('rho','Response radius ρ',...ranges.rho,'any')
    + control('image','Branch-image radius rτ(ρ)',...ranges.s,'any')
    + control('hardy','Hardy ellipse r',...ranges.r,'any')
    + '<p data-transfer-radius-status role="status"></p>'
    + control('N','Geometric exponent N',1,40,1);
 }else if(kind==='synthesis'){
  html+=control('r','Inner radius r',1.1,1.9,.02,'The outer ellipse is fixed at R = 2. The ratio is q = r/R.')+control('N','Retained modes N',0,48,1);
 }else{
  html+=control('R','Outer radius R',1.35,3,.05)+control('r','Inner radius r',1.05,2.12,.01)+control('N','Retained modes N',0,9,1);
  html+='<div class="hardy-control"><label for="hardy-family">Input polynomial</label><select id="hardy-family" data-control="family"><option value="packet">Nine Legendre terms</option><option value="constant">Constant input</option></select><small>Each input is normalized in the source norm.</small></div>';
 }
 html+=control('amplitude','Amplitude A',0,2,.05,kind==='synthesis'?'Multiplies the coefficient family.':'Scales magnitudes by A and energies by A².');
 if(kind==='synthesis')html+=control('phase','Coefficient phase α',0,360,1,'Changes the directions of the coefficients. At 0° the positive coefficients align at the right tip.');
 html+=control('angle',kind==='synthesis'?'Boundary probe t':'Input probe angle',0,360,1,kind==='synthesis'?'Moves both instruments around the same inner ellipse. The coefficients stay fixed.':'Probe motion preserves whole norms for a fixed function.');
 html+='<div class="hardy-motion"><button type="button" data-action="play" aria-pressed="false">Move once around</button></div>';
 html+='<div class="hardy-presets">'+(kind==='transfer'?'<button type="button" data-action="example">Load worked example</button><button type="button" data-action="balance">Balance the two gaps</button>':kind==='synthesis'?'<button type="button" data-action="all">Retain all 48 terms</button>':'<button type="button" data-action="constant">Try the unit constant</button><button type="button" data-action="packet">Restore nine terms</button>')+'</div>';
 content.innerHTML=html;
 if (embedding) {
  const selector = $('#hardy-family').cloneNode(true);
  selector.id = 'hardy-profile-family';
  const label = document.createElement('label');
  label.htmlFor = selector.id;
  label.append('Input polynomial ', selector);
  profilePanel.querySelector('.hardy-profile-heading').append(label);
  profile.setAttribute('aria-describedby', 'hardy-profile-note');
 }
 const heading=$('.hardy-stages');if(heading)heading.setAttribute('aria-label','Steps in the explanation');
 root.querySelectorAll('[data-stage]').forEach(button=>button.addEventListener('click',()=>chooseStage(Number(button.dataset.stage))));
 root.querySelectorAll('[data-control]').forEach(el=>{
  el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{
   stop();
   const key=el.dataset.control;
   if (kind==='transfer' && Object.hasOwn(transferRadiusKeys,key)) {
    state.boundaryRadii=M.coupledAffineRadii(model.radii,transferRadiusKeys[key],el.valueAsNumber);
    state.geometryOnly=false;
   } else state[key]=el.tagName==='SELECT'?el.value:Number(el.value);
   update();save();
  });
 });
 content.querySelector('[data-action="play"]').addEventListener('click',play);
 content.querySelector('[data-action="example"]')?.addEventListener('click',()=>{
  stop();
  const example=M.sanitize('transfer',M.defaults('transfer'));
  state.boundaryRadii={s:example.s,r:example.r,rho:example.rho};
  state.geometryOnly=false;
  update();save();
 });
 content.querySelector('[data-action="balance"]')?.addEventListener('click',()=>{
  stop(); const {s,rho}=model.radii;
  state.boundaryRadii={s,r:Math.sqrt(s*rho),rho};state.geometryOnly=false;
  chooseStage(2);
 });
 content.querySelector('[data-action="all"]')?.addEventListener('click',()=>{state.N=48;chooseStage(2);});
 content.querySelector('[data-action="constant"]')?.addEventListener('click',()=>{state.family='constant';state.amplitude=1;chooseStage(1);});
 content.querySelector('[data-action="packet"]')?.addEventListener('click',()=>{state.family='packet';update();save();});
 $('#hardy-legend').addEventListener('click',e=>{const b=e.target.closest('[data-focus]');if(b){focus=b.dataset.focus;update(false);save();}});
}
// Keep one live diagram, with the same controls and measurements in either view.
function arrangeBoundaryView() {
 const diagram = $('#boundary-diagram');
 const parts = $('#embedding-parts');
 diagram.insertBefore(parts, diagram.querySelector('.hardy-diagram-caption'));
 parts.hidden=false;
 const opener = diagram.querySelector('[data-view-size]');
 const controls = $('#hardy-controls');
 const motion = document.createElement('div');
 motion.className = 'boundary-motion';
 motion.append($('#hardy-angle').closest('.hardy-control'), controls.querySelector('.hardy-motion'));
 motion.querySelector('small').textContent = 'The inner probe follows the outer probe a quarter-turn behind so both markers stay visible.';
 diagram.insertBefore(motion, diagram.querySelector('.hardy-diagram-caption'));
 const settings = document.createElement('details');
 settings.className = 'boundary-settings';
 const compact = matchMedia('(max-width:850px)');
 settings.open = !compact.matches;
 compact.addEventListener('change', event => { settings.open = !event.matches; });
 const summary = document.createElement('summary');
 summary.textContent = 'Radii, polynomial and truncation';
 controls.before(settings);
 settings.append(summary, controls);
 controls.querySelector('h3').remove();
 const dialog = document.createElement('dialog');
 dialog.className = 'boundary-dialog';
 dialog.setAttribute('aria-labelledby', 'boundary-diagram-title');
 const slot = document.createComment('Inline boundary diagram');
 diagram.before(slot);
 root.append(dialog);
 opener.addEventListener('click', () => {
  if (dialog.open) { dialog.close(); return; }
  dialog.append(diagram);
  opener.textContent = 'Close enlarged view';
  dialog.showModal();
  opener.focus();
 });
 dialog.addEventListener('close', () => {
  slot.after(diagram);
  opener.textContent = 'Enlarge diagram';
  opener.focus({preventScroll:true});
 });
}
function chooseStage(next,saveState=true,part='tail'){stop();stage=Math.max(0,Math.min(2,next));state.part=stage===2?(embedding&&part==='prefix'?'prefix':'tail'):kind==='synthesis'&&stage===1?'prefix':'full';focus=kind==='transfer'?(stage===0?'input':stage===1?'response':'output'):(stage===0?'source':'target');
 root.querySelectorAll('[data-stage]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.stage)===stage)));
 const [title,copy,equation]=embedding&&state.part==='prefix'
   ? ['Keep the first N Legendre modes','The real-line projection keeps degrees below N. Its weighted coefficient budget ends at degree N − 1.',kind==='j2'
       ? String.raw`\(\|\mathcal P_N\|_{H^2(E_R)\to H^\infty(E_r)}\le C_2(R)\mathsf S_N(q)\)`
       : String.raw`\(\|\mathcal P_N\|_{H^\infty(E_R)\to H^2(E_r)}\le C_\infty(R)\mathsf S_N(q)\)`]
   : story[kind][stage];setHTML($('#hardy-stage-copy'),`<h2>${title}</h2><p>${copy}</p><div class="stage-equation">${equation}</div>`);typeset([$('#hardy-stage-copy')]);update();if(saveState)save();}
function gaugeLabel(g){
 if(kind==='synthesis'){
  const selected={full:'f',prefix:'\\mathcal P_N f',tail:'f-\\mathcal P_N f'}[state.part];
  return '\\('+selected+'\\) on \\(E_r\\)';
 }
 if(embedding&&g.key==='target'){
 const operator=kind==='j2'?String.raw`\mathcal J_2^{R\to r}`:String.raw`\mathcal J_\infty^{R\to r}`;
 const expr=state.part==='tail'?`(${operator}-\\mathcal P_N)f`:state.part==='prefix'?String.raw`\mathcal P_N f`:`${operator} f`;
 return `\\(${expr}\\)`;
}if(g.key==='target'){const f=state.part==='tail'?String.raw`f-\mathcal P_Nf`:state.part==='prefix'?String.raw`\mathcal P_Nf`:'f';return `\\(${f}\\)`;}return `\\(${texNames[g.key]||'f'}\\)`;}
let legendKey='';
function boundaryTitle(g) {
 return g.key === 'source' ? String.raw`Outer ellipse \(E_R\)` : String.raw`Inner ellipse \(E_r\)`;
}
function meterTitle(g) {
 return embedding ? boundaryTitle(g) + ' · ' + gaugeLabel(g) : gaugeLabel(g);
}
function synthesisReadings(g) {
 if(kind!=='synthesis')return '';
 return g.energy
  ? '<dt>28° arc contribution</dt><dd data-window-energy></dd><dt>Whole Hardy norm</dt><dd data-hardy-norm></dd>'
  : '<dt data-peak-cap-title>Upper estimate</dt><dd data-sup-upper></dd>';
}
function buildLegend(){const key=model.gauges.map(g=>g.key).join(',')+'|'+state.part;if(key===legendKey)return;legendKey=key;
 setHTML($('#hardy-legend'),model.gauges.map(g=>`<button type="button" data-focus="${g.key}" aria-pressed="false" style="--meter-color:${colours[g.colorKey]||colours[g.key]||colours.source}"><i class="hardy-swatch"></i><span>${meterTitle(g)}<small>${g.energy?energyMeterName:modulusMeterName}</small></span></button>`).join(''));typeset([$('#hardy-legend')]);
 setHTML($('#hardy-readings'),model.gauges.map(g=>`<div class="hardy-reading" style="--meter-color:${colours[g.colorKey]||colours[g.key]||colours.source}"><strong>${meterTitle(g)}</strong>${embedding ? '<span class="boundary-reading-angle" data-reading-angle="'+g.key+'"></span>' : ''}<dl><dt>${g.energy?'Local energy':'Local modulus'}</dt><dd data-local="${g.key}"></dd><dt data-whole-title="${g.key}">${g.energy?'Whole mean energy':'Whole supremum'}</dt><dd data-whole="${g.key}"></dd>${synthesisReadings(g)}</dl></div>`).join(''));typeset([$('#hardy-readings')]);}
// The outer gauge always measures the full input. Only the inner gauge follows the projection cut.
function embeddingProfile(g) {
 const source = g.key === 'source';
 const part = source ? 'full' : state.part;
 const name = source ? 'full input' : {full:'restricted input', prefix:'retained polynomial', tail:'omitted tail'}[part];
 const boundary = source ? 'outer ellipse (R = ' : 'inner ellipse (r = ';
 const title = (g.energy ? 'Energy' : 'Modulus') + ' of the ' + name + ' on the ' + boundary + fmt(g.radius) + ')';
 text('#hardy-profile-title', title);
 profile.setAttribute('aria-label', title);
 const symbol = part === 'prefix' ? String.raw`(\mathcal P_N f)` : part === 'tail' ? String.raw`(f-\mathcal P_N f)` : 'f';
 const point = source ? String.raw`\Gamma_R(\theta)` : String.raw`\Gamma_r(\theta)`;
 const quantity = String.raw`\lvert ${symbol}(\,${point}\,)\rvert` + (g.energy ? '^2' : '');
 const coefficients = part === 'full' ? model.coefficients : M.split(model.coefficients, state.N)[part];
 const constant = coefficients.slice(1).every(([re, im]) => re === 0 && im === 0);
 const relation = (g.whole === 0 || (state.family === 'constant' && state.amplitude === 1)) ? '=' : '\\approx ';
 const curve = constant
  ? String.raw`The ${name} is constant, \(${symbol}(z)${relation}${fmt(coefficients[0][0])}\). At every angle \(${quantity}${relation}${fmt(g.whole)}\), so the curve is flat and coincides with the dashed ${g.energy ? 'mean' : 'maximum'}.`
  : String.raw`The curve gives \(${quantity}\) at each boundary angle.`;
 const guide = g.energy
  ? 'The dashed line marks the mean over 360°. The shaded area contributes only the selected arc’s share of that mean. The square root of the full mean is the Hardy norm.'
  : 'The dashed line marks the maximum over 360°. The diamond marks the largest sampled modulus on the selected arc.';
 const note = $('#hardy-profile-note');
 const copy = curve + ' ' + guide;
 if (note.dataset.copy !== copy) {
  note.dataset.copy = copy;
  setHTML(note, copy);
  typeset([note]);
 }
}
function update(recalculate=true){
 if(recalculate){model=M.compute(kind,state);state={...model.state};}
 if(!model.gauges.some(g=>g.key===focus))focus=model.gauges[0].key;
 for(const el of root.querySelectorAll('[data-control]')){
  const key=el.dataset.control, isRadius=kind==='transfer'&&Object.hasOwn(transferRadiusKeys,key);
  const value=isRadius ? model.radii[transferRadiusKeys[key]] : state[key];
  if(el.value!==String(value)) el.value=value;
  const out=$(`[data-out="${key}"]`);
  if(out){
   out.textContent=(key==='angle'||key==='phase')?Math.round(value)+'°':key==='N'?value:isRadius?String(Number(value.toFixed(9))):Number(value).toFixed(2);
   el.setAttribute('aria-valuetext',out.textContent);
  }
 }
 if(kind==='transfer'){
  const collapsed=model.radii.rho===1;
  root.dataset.radiusRegime=collapsed?'segment':'inside';
  text('[data-transfer-radius-status]',collapsed
   ? 'All three radii are 1. The inner ellipse has collapsed onto [−1, 1]. Lift any radius to open the three ellipses.'
   : 'The other radii adjust to keep both inverse-branch images strictly inside the inner ellipse. Move any radius to 1 to reach the focal segment.');
  $('[data-action="balance"]').disabled=collapsed;
 }
 if(embedding){
  $('#hardy-r').max=(state.R-.08).toFixed(2);
  const constant=state.family==='constant' && state.part==='full';
  const copy=constant
    ? 'For this constant input the local energy is '+fmt(state.amplitude**2)+' and the local modulus is '+fmt(state.amplitude)+' everywhere. Amplitude changes both readings. Angular width changes the selected arc.'
    : 'Bar heights follow the local squared modulus. Cone depth follows the local modulus. The fixed scale compresses large changes, and the dashed ticks give the full angular mean or boundary maximum.';
  const caption=$('[data-measurement-scale]');
  if(caption.textContent!==copy) caption.textContent=copy;
 }
 buildLegend();root.querySelectorAll('[data-focus]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.focus===focus)));
 for(const g of model.gauges){if (embedding) {
  const angle = ((Math.round(g.angle * 180 / Math.PI) % 360) + 360) % 360;
  text(`[data-reading-angle="${g.key}"]`, angle + '°');
 }
 text(`[data-local="${g.key}"]`,'≈ '+fmt(g.local));text(`[data-whole="${g.key}"]`,'≈ '+fmt(g.whole));}
 if (kind==='synthesis') {
   const [hardy,sup]=model.gauges;
   text('[data-window-energy]',fmt(hardy.windowEnergy));
   text('[data-hardy-norm]',fmt(Math.sqrt(hardy.whole)));
   const sampled=sup.wholeMethod.includes('sampled');
   text('[data-whole-title="target"]',sampled?'Peak on 4,096 angles':'Whole supremum');
   $('[data-peak-cap-title]').hidden=!sampled;
   $('[data-sup-upper]').hidden=!sampled;
   text('[data-sup-upper]',fmt(sup.supUpper));
 }
 draw();renderResults();
 const g=model.gauges.find(x=>x.key===focus);
 if (embedding) embeddingProfile(g);
 else if (kind==='synthesis') {
  const name={full:'full polynomial',prefix:'retained polynomial',tail:'omitted polynomial'}[state.part];
  text('#hardy-profile-title',(g.energy?'Squared modulus':'Modulus')+' of the '+name+' on the inner ellipse');
  const isZero=g.whole===0;
  const note=g.energy
   ? 'The shaded area is the 28° arc’s contribution to the full angular mean. The chart integrates the squared modulus without the visual taper used on the rim. The square root of the full mean is the Hardy norm.'
   : g.wholeMethod.includes('sampled')
     ? 'The dashed guide marks the largest value on 4,096 equally spaced angles. The upper estimate allows the modulus to rise between adjacent samples using the derivative of the finite Laurent packet.'
     : 'The dashed guide is the whole supremum. For these nonnegative coefficients, the Laurent terms point in the same direction at the right tip, t = 0°.';
  text('#hardy-profile-note',(isZero?'The selected polynomial is zero. ': '')+note);
 }
 else if (kind==='transfer' && model.radii.rho===1){
  text('#hardy-profile-title',g.energy?'Angular energy on the focal segment':'Modulus on the focal segment');
  text('#hardy-profile-note',g.energy
   ? 'The probe follows x = cos(t) along the interval. The dashed line gives the angular mean of the squared polynomial value in the radius-one limit.'
   : 'The probe follows x = cos(t) along the interval. The dashed line gives the maximum polynomial modulus on the segment.');
 }
 else {text('#hardy-profile-title',g.energy?'Angular energy profile':'Boundary modulus profile');text('#hardy-profile-note',g.energy?'Equal angle intervals have equal weight. The dashed line is the whole mean energy; its square root is the Hardy norm.':kind==='synthesis'?'The dashed ceiling is the maximum over 4,096 angles, a numerical approximation to the supremum. The moving light shows one local magnitude.':'The dashed ceiling is the whole supremum. The moving light shows one local magnitude.');}
 root.dataset.state=JSON.stringify({...state,stage,focus});root.dataset.model=JSON.stringify({parts:model.parts,bounds:model.bounds,ratios:model.ratios,scalar:model.scalar,radii:model.radii,sourceNorm:model.sourceNorm});root.dataset.gauges=JSON.stringify(model.gauges.map(({key,local,whole})=>({key,local,whole})));root.dataset.ready='true';
 if(!playing&&performance.now()-lastLive>300){text('#hardy-live',`${titles[kind]}. Step ${stage+1}. ${state.N} ${kind==='transfer'?'geometric exponent':'retained modes'}. Local ${g.energy?'energy':'modulus'} ${fmt(g.local)}. Whole ${g.energy?'mean':'supremum'} ${fmt(g.whole)}.`);lastLive=performance.now();}
}
function draw() {
 if (!model) return;
 const onAngle = degrees => {
  stop();
  state.angle = ((degrees % 360) + 360) % 360;
  update();
  save();
 };
 V.render(svg, model, {onAngle, focus, stage,
  drawSpacing: (surface, geo) => drawSpacing(surface, geo, geo.radii)});
 const gauge = model.gauges.find(item => item.key === focus) || model.gauges[0];
 V.profile(profile, gauge, {onAngle, angle: gauge.angle, baseAngle: state.angle, colorKey: gauge.colorKey, angleSymbol:kind==='synthesis'?'t':'θ'});
 if (!embedding) profile.setAttribute('aria-label', (gauge.energy ? 'Angular energy profile' : 'Boundary modulus profile') + ' for ' + gauge.label);
 root.dispatchEvent(new CustomEvent('hardy:update', {detail: {model, gauge, state, stage, focus}}));
}
let resultReady=false;
function resultShell(){if(resultReady)return;resultReady=true;let html='';
 if(kind==='synthesis')html=String.raw`
 <div class="hardy-result-heading"><h2>Where does degree \(N\) go?</h2><p>Exact scalar sums · rounded readings</p></div>
 <div class="hardy-budget-panel">
  <div class="hardy-cut-controls"><button type="button" data-cut="-1">Omit the last retained degree</button><button type="button" data-cut="1">Keep the next degree</button></div>
  <p class="hardy-cut-readout">First omitted degree <strong data-result="degree"></strong>. Its contribution to the scalar tail is \((2N+1)R^{-N}r^N\).</p>
  <dl class="hardy-cut-values">
    <div><dt>Degree factor \(2N+1\)</dt><dd data-result="degreeFactor"></dd></div>
    <div><dt>Outer decay \(R^{-N}\)</dt><dd data-result="decay"></dd></div>
    <div><dt>Inner growth bound \(r^N\)</dt><dd data-result="growth"></dd></div>
    <div><dt>Product \((2N+1)q^N\)</dt><dd data-result="product"></dd></div>
  </dl>
  <div class="hardy-budget-key"><span><i style="--meter-color:var(--hardy-retained)"></i>Retained · degrees below \(N\)</span><span><i style="--meter-color:var(--hardy-tail)"></i>Omitted · degree \(N\) onwards</span></div>
  <svg id="hardy-budget" role="img" aria-label="Scalar terms by degree"></svg>
  <p>Keeping one more degree transfers its bar from \(\mathsf T_N(q)\) to the retained sum. At fixed \(q\), their total stays constant.</p>
  <div class="hardy-share" aria-hidden="true"><span data-share></span></div>
  <div class="hardy-metrics"><div class="hardy-metric"><span>Retained \(\mathsf S_N(q)\)</span><strong data-result="S"></strong></div><div class="hardy-metric"><span>Infinite tail \(\mathsf T_N(q)\)</span><strong data-result="T"></strong></div><div class="hardy-metric"><span>Total \(\mathsf S_\infty(q)\)</span><strong data-result="total"></strong></div></div>
  <p class="hardy-result-note" data-result="note"></p>
 </div>`;
 else if(kind==='transfer')html=String.raw`<div class="hardy-result-heading"><h2>Which gap limits the geometric decay?</h2><p>Geometric factors for the two restrictions</p></div><div class="hardy-factors"><div class="hardy-factor" style="--meter-color:var(--hardy-image)"><div class="hardy-factor-head"><span>Input \(q_{\rm gap}=\frac{r_\tau(\rho)}{r}\)</span><output data-result="qgap"></output></div><div class="track"><div class="bar" data-factor="input"></div></div><div class="hardy-factor-head"><span>\(q_{\rm gap}^N\)</span><strong data-result="inputPower"></strong></div><small>Restriction to the branch-image ellipse</small></div><div class="hardy-factor" style="--meter-color:var(--hardy-response)"><div class="hardy-factor-head"><span>Output \(q_{\rm out}=\frac{r}{\rho}\)</span><output data-result="qout"></output></div><div class="track"><div class="bar" data-factor="output"></div></div><div class="hardy-factor-head"><span>\(q_{\rm out}^N\)</span><strong data-result="outputPower"></strong></div><small>Return to the Hardy ellipse</small></div></div><p class="hardy-result-note" data-result="note"></p>`;
 else html=String.raw`<div class="hardy-result-heading"><h2>Restriction, projection and remainder</h2><p data-result="normalization"></p></div><table class="hardy-results-table"><thead><tr><th>Measured on the inner ellipse</th><th>Example norm ≈</th><th>Upper bound for this input ≈</th></tr></thead><tbody><tr data-row="full"><td>Full restriction</td><td data-actual="full"></td><td data-bound="full"></td></tr><tr data-row="prefix"><td>Retained polynomial</td><td data-actual="prefix"></td><td data-bound="prefix"></td></tr><tr data-row="tail"><td>Projection error</td><td data-actual="tail"></td><td data-bound="tail"></td></tr></tbody></table><p class="hardy-result-note" data-result="note"></p>`;
 setHTML($('#hardy-results'),html);typeset([$('#hardy-results')]);}
function renderResults(){resultShell();
 if(kind==='synthesis'){
  for(const key of['S','T','total'])text(`[data-result="${key}"]`,fmt(model.scalar[key]));
  const n=state.N, q=model.ratios.q;
  const components={degree:n, degreeFactor:2*n+1, decay:state.R**(-n), growth:state.r**n, product:(2*n+1)*q**n};
  for(const [key,value] of Object.entries(components)) {
   const small=value>0 && value<1e-4;
   text('[data-result="'+key+'"]',small ? value.toExponential(3) : fmt(value));
  }
  $('[data-share]').style.width=100*model.scalar.S/model.scalar.total+'%';
  const slider=$('#hardy-N');
  for(const button of root.querySelectorAll('[data-cut]')){
   button.disabled=Number(button.dataset.cut)>0 ? n>=Number(slider.max) : n<=Number(slider.min);
  }
  text('[data-result="note"]','q = '+fmt(q)+'. The chart shows degrees 0–63. The tail reading includes every degree from N to infinity. '+(n===48?'All 48 terms of the example are retained and its residual is zero.':'The example polynomial has 48 terms.'));
  drawBudget();
 }else if(kind==='transfer'){
  const {qgap,qout}=model.ratios,ip=qgap**state.N,op=qout**state.N;for(const[k,v]of Object.entries({qgap,qout,inputPower:ip,outputPower:op}))text(`[data-result="${k}"]`,fmt(v));$('[data-factor="input"]').style.width=100*ip+'%';$('[data-factor="output"]').style.width=100*op+'%';
  if(model.radii.rho===1){
   text('[data-result="note"]','At the focal segment both ratios equal 1. A positive gap is needed for geometric decay.');
   return;
  }
  const relative=Math.abs(qgap-qout)<1e-9?'The two ratios are balanced':qgap>qout?'The input gap gives slower geometric decay':'The output gap gives slower geometric decay';text('[data-result="note"]',`${relative}. q* = ${fmt(Math.max(qgap,qout))}. Changing N changes these factors, not the fixed example function.`);
 }else{
  for(const part of['full','prefix','tail']){text(`[data-actual="${part}"]`,fmt(model.parts[part]));text(`[data-bound="${part}"]`,fmt(model.bounds[part]));$(`[data-row="${part}"]`).dataset.active=String(state.part===part);}
  text('[data-result="normalization"]',`${kind==='j2'?'Source Hardy norm':'Source supremum'} = ${fmt(model.sourceNorm)} · q = ${fmt(model.ratios.q)}`);
  text('[data-result="note"]',kind==='j2'?'The target supremum is attained at the right vertex for these nonnegative Laurent coefficients. Parseval gives the source Hardy norm after equal frequencies are combined. Values are rounded.':'Parseval gives each target Hardy norm from the combined Laurent frequencies. The full restriction has norm one. The displayed projection bounds use 2,048-point perimeter quadrature.');
 }
}
function drawBudget() {
 const chart=$('#hardy-budget');
 if(!chart)return;
 const width=Math.round(chart.getBoundingClientRect().width);
 if(!width)return;
 const q=model.ratios.q, N=state.N, key=[width,q,N].join('/');
 if(chart.dataset.drawn===key)return;
 chart.dataset.drawn=key;
 const left=40, right=width-12, top=34, bottom=163, slots=64;
 const values=Array.from({length:slots},(_,n)=>(2*n+1)*q**n);
 const ceiling=Math.max(...values), cell=(right-left)/slots;
 chart.setAttribute('viewBox','0 0 '+width+' 210');
 chart.setAttribute('height','210');
 chart.replaceChildren();
 function add(tag,attrs,label) {
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  if(label!==undefined)el.textContent=label;
  chart.append(el);
 }
 add('title',{},'Scalar terms by degree. Degrees below '+N+' are retained. The first omitted degree is '+N+'.');
 for(const fraction of [0,.5,1]){
  const y=bottom-(bottom-top)*fraction;
  add('line',{x1:left,x2:right,y1:y,y2:y,stroke:'var(--line)'});
  add('text',{x:left-5,y:y+4,'text-anchor':'end'},Number((fraction*ceiling).toPrecision(3)));
 }
 values.forEach((value,n)=>{
  const h=value/ceiling*(bottom-top);
  add('rect',{x:left+n*cell+.25,y:bottom-h,width:Math.max(.6,cell-.65),height:h,
   fill:n<N?'var(--hardy-retained)':'var(--hardy-tail)','data-degree':n});
 });
 const x=left+N*cell;
 add('line',{x1:x,x2:x,y1:22,y2:bottom+2,stroke:'var(--bg)','stroke-width':4});
 add('line',{x1:x,x2:x,y1:22,y2:bottom+2,stroke:'var(--hardy-probe)','stroke-width':2,'stroke-dasharray':'4 3'});
 add('text',{x:x+3,y:16,style:'fill:var(--hardy-probe);font-weight:700'},'N = '+N);
 for(const n of [0,16,32,48,63])add('text',{x:left+(n+.5)*cell,y:bottom+19,'text-anchor':n===63?'end':'middle'},n);
 add('text',{x:right,y:205,'text-anchor':'end'},'Legendre degree n');
}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;playing=false;const b=$('[data-action="play"]');if(b){b.textContent='Move once around';b.setAttribute('aria-pressed','false');}}
function play(){if(playing){stop();save();return;}if(matchMedia('(prefers-reduced-motion: reduce)').matches){state.angle=(state.angle+45)%360;update();save();return;}playing=true;const button=$('[data-action="play"]');button.textContent='Pause';button.setAttribute('aria-pressed','true');const start=performance.now(),angle=state.angle;let last=0;const tick=now=>{const fraction=Math.min(1,(now-start)/14000);if(now-last>(kind==='synthesis'?110:50)||fraction===1){state.angle=(angle+360*fraction)%360;update();last=now;}if(fraction<1)frame=requestAnimationFrame(tick);else{stop();save();}};frame=requestAnimationFrame(tick);}
setup();
if (embedding) arrangeBoundaryView();
chooseStage(stage,false,state.part);
document.addEventListener('DOMContentLoaded', () => {
 const shortcut = document.querySelector('.hardy-experiment-link');
 if (!shortcut) return;
 const link = Array.from(shortcut.querySelectorAll('a')).find(a => a.hash === location.hash) || shortcut.querySelector('a');
 const target = document.getElementById(link.hash.slice(1));
 if (target && !target.hidden) {
  shortcut.hidden = false;
  if (location.hash === '#' + target.id) target.scrollIntoView();
 }
}, {once:true});
new ResizeObserver(()=>{cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{draw();if(kind==='synthesis')drawBudget();});}).observe(svg.parentElement);
window.addEventListener('pagehide',()=>{stop();clearTimeout(saveTimer);try{localStorage.setItem(storageKey,JSON.stringify({version:1,state,stage,focus}));}catch{}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
if(window.MathJax?.startup?.promise)window.MathJax.startup.promise.then(()=>window.MathJax.typesetPromise()).then(()=>{root.dataset.mathReady='true';}).catch(()=>{root.dataset.mathReady='error';});
})();
