(() => {
  'use strict';
  const $=id=>document.getElementById(id), app=$('app');
  const data=JSON.parse($('mapdata').textContent);
  const sections=data.route, lookup=id=>sections.find(r=>r.id===id);
  const frameName=id=>id[0]==='R'?'Rookwood':'Hanson';
  const shelf=r=>r.id[0]==='H'?r.row:(r.row.includes('–')?'Shelves ':'Shelf ')+r.row;
  const isNumber=n=>/^[1-9]\d{0,4}[A-Z]?$/.test(n);
  const fixed=n=>n==='[covered]' || /^PO Box/.test(n);
  const text=(id,value)=>{$(id).textContent=value;};
  const show=(id,yes=true)=>{$(id).hidden=!yes;};
  const flag=(name,value)=>app.classList.toggle(name,!!value);
  const toggle=(id,v)=>$(id).setAttribute('aria-pressed',String(!!v));
  const el=(name,cls,txt)=>{
    const e=document.createElement(name);if(cls)e.className=cls;
    if(txt!==undefined)e.textContent=txt;
    return e;
  };
  const btn=(cls,txt,fn)=>{
    const e=el('button',cls,txt);e.type='button';e.onclick=fn;return e;
  };
  const icon=name=>{
    const e=document.createElementNS('http://www.w3.org/2000/svg','svg');
    e.classList.add('ico');e.setAttribute('aria-hidden','true');
    const u=document.createElementNS(e.namespaceURI,'use');u.setAttribute('href','#i-'+name);e.append(u);
    return e;
  };
  const label=(id,name,txt)=>$(id).replaceChildren(icon(name),document.createTextNode(txt));
  const read=(key,d)=>{try{return localStorage.getItem(key)??d;}catch{return d;}};
  const store=(key,v)=>{try{localStorage.setItem(key,v);return true;}catch{return false;}};
  const close=()=>document.querySelector('dialog[open]')?.close();
  function dialog(id,focus) {
    close();$(id).showModal();$(id).scrollTop=0;
    if(focus)$(focus).focus({preventScroll:true});
  }
  for(const e of document.querySelectorAll('[data-close]'))e.onclick=close;
  for(const e of document.querySelectorAll('dialog')) {
    e.addEventListener('click',ev=>{
      if(ev.target!==e)return;
      const b=e.getBoundingClientRect();
      if(ev.clientX<b.left||ev.clientX>b.right||ev.clientY<b.top||ev.clientY>b.bottom)close();
    });
  }
  let messageTimer;
  function toast(msg) {
    clearTimeout(messageTimer);
    text('toast',msg);show('toast');
    messageTimer=setTimeout(()=>show('toast',false),2600);
  }
  function notice(msg='') {
    text('notice',msg);show('notice',!!msg);
    if(msg&&app.classList.contains('full'))toast(msg);
  }
  function expand(on){
    $('sheet').classList.toggle('expanded',on);
    $('pull').setAttribute('aria-expanded',String(on));
    $('orderToggle').setAttribute('aria-expanded',String(on));
    $('pull').setAttribute('aria-label',on?'Collapse delivery details':'Expand delivery details');
    $('sheet').scrollTop=0;
  }
  $('orderToggle').onclick=$('pull').onclick=()=>expand(!$('sheet').classList.contains('expanded'));
  let touchY;
  $('pull').addEventListener('touchstart',e=>touchY=e.touches[0].clientY,{passive:true});
  $('pull').addEventListener('touchend',e=>{
    const d=e.changedTouches[0].clientY-touchY;
    if(Math.abs(d)>14)expand(d<0);
  },{passive:true});
  $('helpLink').onclick=$('logo').onclick=$('help').onclick=()=>dialog('helpDialog');
  let frame='', current=null, google=false, sorting=false, scanning=false, scan=null, reviewing=null, realPoints=[];
  let following=true, browsing=false, enabled=true, watch=null, generation=0, lastFix=null, live=null;
  let db=null, walk=null, running=false, sleeping=false, wake=null, wantedWake=false;
  let guide=null,navChoice=null,navTitle='';
  const router=window.PostieGuide&&window.PostieNetwork?PostieGuide.create(PostieNetwork,data):null;
  const matcher=window.createSectionMatcher(sections);
  let lastCardKey='',cardSource='',currentLocation='Location off',detailLocation='Location is off.';
  const map=window.makeRoundMap(data,id=>{
    const r=lookup(id);
    if(!r)return;
    explore(r,false);directions(r);
  },()=>{
    following=false;flag('following',false);
    if(usableFix())gpsStatus('GPS · browsing','Tap Show my position to follow your position.');
  });
  const items=()=>sections.filter(r=>!frame||r.id[0]===frame);
  function numberChip(r,n,choose) {
    if(fixed(n)) return el('span','number unknown', n==='[covered]'?'Covered':n);
    const button=btn('number',n,()=>choose(r,n));
    button.setAttribute('aria-label',isNumber(n)?'Directions to '+n+' '+r.name:'Directions to '+n);
    return button;
  }
  function card(r,source,why='',ids=[]) {
    const key=JSON.stringify([r?.id,source,why,ids,frame]);
    if(lastCardKey===key)return;
    lastCardKey=key;
    const ordered=items(),idx=ordered.indexOf(r);
    current=r;cardSource=source;
    const first=r?.id?.slice(1);
    text('context',source==='gps'?'On your route':source==='first'?'First section':r?'Walking section':'Finding section');
    text('position',r?r.id+' · '+Number(first)+' of 31':(frame?frameName(frame)+' frame':'Both frames'));
    text('heading',r?r.name:'Debden round');
    $('street').disabled=!r;
    $('swatch').style.backgroundColor=r?.hex||'transparent';
    show('swatch',!!r);
    text('count',r?frameName(r.id)+' frame · '+shelf(r):ordered.length+' walking sections');
    text('frameText',frame?frameName(frame):'Both frames');
    $('prev').disabled=idx<1;
    $('next').disabled=idx===ordered.length-1;
    show('detail',!!r);
    text('match',why);show('match',!!why);
    $('candidates').replaceChildren();show('candidates',!!ids.length);
    for(const id of ids.slice(0,4)) {
      const candidate=lookup(id);
      if(candidate)$('candidates').append(btn('outline',id+' · '+candidate.parity,()=>explore(candidate,true)));
    }
    $('num').replaceChildren();
    if(r){
      text('parity',r.parity+(r.name==='Middleton Court'?' flats':''));
      r.numbers.forEach((n,i)=>{
        const b=numberChip(r,n,directions);
        if(i===0)b.classList.add('first');
        $('num').append(b);
      });
      $('num').scrollLeft=0;
      const note=r.note||(r.shared?'This court shares the approach shown on the map.':'');
      text('uncertainty',note);show('uncertainty',!!note);
      $('street').title='Find a house on '+r.name+' · '+r.colour+' label';
    }
    map.select(r?.id||'');
    if(source==='gps')$('sheet').scrollTop=0;
  }
  function explore(r,focus) {
    if(!r)return;
    browsing=true;following=false;flag('following',false);
    expand(false);
    card(r,'manual');
    if(usableFix())gpsStatus('GPS · browsing','Following paused while you explore. Tap Show my position to resume.');
    map.select(r.id,focus);
  }
  $('prev').onclick=()=>explore(items()[items().indexOf(current)-1],true);
  $('next').onclick=()=>explore(items()[items().indexOf(current)+1],true);
  $('street').onclick=()=>directions(current);
  function setFrame(next) {
    frame=next;matcher.reset();live=null;
    map.filter(next);
    for(const b of document.querySelectorAll('[data-frame-filter]')) b.setAttribute('aria-pressed',String(b.dataset.frameFilter===frame));
    if(!items().includes(current))card(items()[0],'first');
    else card(current,'manual');
    map.reset();
    if(usableFix()&&!browsing)updateMatch(lastFix);
  }
  function sectionList() {
    const str=$('sectionQuery').value.toLowerCase().trim();
    const list=$('sectionList');list.replaceChildren();
    for(const r of items()) {
      if(!(r.id+' '+r.name+' '+shelf(r)).toLowerCase().includes(str))continue;
      const row=btn('sectionItem','',()=>{close();explore(r,true);});
      const sw=el('i','swatch');sw.style.backgroundColor=r.hex;
      row.setAttribute('aria-pressed',String(r.id===current?.id));
      const name=el('span','',r.id+' · '+r.name);
      name.append(el('small','',shelf(r)+' · '+r.parity+' · '+r.colour));
      row.append(sw,name);
      const open=btn('sectionAddress outline',r.numbers.some(isNumber)?'Choose number':'Directions',()=>directions(r));
      open.setAttribute('aria-label',open.textContent+' · '+r.name+' · '+r.id);
      const pair=el('div','sectionPair');
      pair.append(row,open);list.append(pair);
    }
    if(!list.children.length)list.append(el('p','','No matching section in this frame.'));
  }
  $('browse').onclick=()=>{
    $('sectionQuery').value='';sectionList();dialog('sectionsDialog');
    $('sectionList').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  };
  $('sectionQuery').oninput=sectionList;
  for(const b of document.querySelectorAll('[data-frame-filter]')) b.onclick=()=>{
    setFrame(b.dataset.frameFilter);sectionList();
  };
  const hiddenKey='postie.frame-order.hide-blue-names';
  function updateLayers() {
    map.setLayers({blue:!$('hideBlue').checked,links:$('linksToggle').checked,pins:$('pins').checked,
      arrows:$('arrows').checked,trace:$('traceToggle').checked});
  }
  $('hideBlue').checked=$('hideNames').checked=['true','1','yes'].includes(read(hiddenKey,'0'));
  for(const id of ['hideBlue','hideNames'])$(id).onchange=()=>{
    const hide=$(id).checked;
    $('hideBlue').checked=$('hideNames').checked=hide;
    store(hiddenKey,hide?'yes':'no'); updateLayers();
  };
  for(const id of ['linksToggle','pins','arrows','traceToggle'])$(id).onchange=updateLayers;
  $('layers').onclick=()=>dialog('layersDialog');
  updateLayers();
  card(items()[0],'first');

  // Only the requested destination goes into the Maps URL. The phone supplies
  // its own starting point. No locations are sent to look up street addresses.
  const destinations=new Map();
  for(const r of sections){
    if(!destinations.has(r.name))destinations.set(r.name,[]);
    destinations.get(r.name).push(r);
    for(const n of r.numbers)if(!isNumber(n)&&!fixed(n)&&n!==r.name)destinations.set(n,[r]);
  }
  const chooseStreet=new Option('Choose a street','');chooseStreet.disabled=true;
  $('navStreet').add(chooseStreet);
  for(const name of [...destinations.keys()].sort((a,b)=>a.localeCompare(b,'en-GB'))) $('navStreet').add(new Option(name,name));
  let navBase=null,previousAddress=null;
  const byNumber=new Intl.Collator('en-GB',{numeric:true});
  const catalogue=new Map([...destinations].map(([name,rows])=>[name,
    [...new Set(rows.flatMap(r=>r.numbers.filter(isNumber)))].sort(byNumber.compare)]));
  const navIsNamed=name=>!destinations.get(name).some(r=>r.name===name&&r.numbers.some(isNumber));
  const numberValue=()=>$('numberList').value||$('house').value.toUpperCase().trim().replace(/\s+/g,'');
  function navInput() {
    navChoice=null;navTitle='';
    $('startGuide').disabled=$('previewGuide').disabled=true;
    if(!$('navStreet').value){$('dest').value='';$('go').disabled=true;return;}
    const name=$('navStreet').value,rows=destinations.get(name),named=navIsNamed(name);
    const n=numberValue();
    const found=named?rows[0]:rows.find(r=>r.numbers.includes(n));
    previousAddress={name,n:found?n:'',row:found||navBase};
    show('resumeAddress',false);
    $('house').placeholder=$('numberList').value?'':'e.g. 2A';
    const valid=named||isNumber(n);
    const flat=name==='Middleton Court';
    let addr=named?name:flat?'Flat '+n+', Middleton Court, Willingale Road':n+' '+name;
    if(named&&name==='Debden Park High School')addr+=', Willingale Road';
    if(named&&name==='St John Fisher RC Junior School')addr+=', Burney Drive';
    const destination=valid?addr+', Loughton, Essex, United Kingdom':'';
    $('dest').value=destination;
    $('go').disabled=!valid;
    $('house').setCustomValidity(!named&&!valid?'Enter a number with an optional letter, such as 2A.':'');
    text('navResult',valid?addr+', Loughton':n?'Enter a house number such as 48 or 2A.':'');
    show('navResult',!!$('navResult').textContent);
    const row=found||navBase||rows[0];
    text('navSection',valid&&!found?'Number outside the visible labels':!n&&!named?
      catalogue.get(name).length+' listed numbers · Choose one or type it above':
      row.id+' · '+frameName(row.id)+' · '+shelf(row)+' · '+row.parity);
    const flags=[];
    if(valid && !found)flags.push('This number is missing from the labels. Choose a listed number for in-app navigation.');
    navChoice=valid&&found&&router?router.destination(found,named?name:n):null;
    navTitle=valid?(named?name:flat?'Flat '+n+' · Middleton Court':n+' '+name):'';
    $('startGuide').disabled=$('previewGuide').disabled=!navChoice;
    if(valid&&found&&!navChoice)flags.push('Local routing unavailable for this stop. Check the address in Google Maps.');
    const example=navChoice&&!usableFix()?' Without nearby GPS, Show route starts at Rookwood.':'';
    text('navHelp',navChoice?navChoice.note+example:valid?'Google Maps opens separately.':'');
    text('navWarning',flags.join(' '));show('navWarning',!!flags.length);
  }
  function prepareNav(r,n='') {
    const name=$('navStreet').value,rows=destinations.get(name);
    const named=!!rows&&navIsNamed(name),numbers=catalogue.get(name)||[];
    navBase=rows?.includes(r)?r:rows?.[0];
    show('numberField',!named);
    text('numberLabel',name==='Middleton Court'?'Flat number':'House number');
    const list=$('numberList'),house=$('house');
    list.disabled=house.disabled=!rows||named;
    house.value='';house.setCustomValidity('');house.placeholder='e.g. 2A';
    list.replaceChildren(new Option('Choose number',''));
    if(!list.disabled)for(const value of numbers)list.add(new Option(value,value));
    if(numbers.includes(n))list.value=n;
    if(!rows){
      text('navSection','Choose a street, then a number. Named stops need no number.');
      text('navHelp','');
      show('navResult',false);show('navWarning',false);
    }
    navInput();
  }
  // Keep the whole catalogue one tap away. A dismissed choice is available
  // for this visit, without silently reusing a previous house number.
  function directions(r=null,n='') {
    $('navStreet').value=n&&!isNumber(n)&&!fixed(n)?n:r?.name||'';
    prepareNav(r,n);
    show('resumeAddress',!r&&!!previousAddress);
    if(!r&&previousAddress){
      const saved=previousAddress;
      text('resumeAddress','Resume · '+(saved.n?saved.n+' ':'')+saved.name);
      $('resumeAddress').onclick=()=>{
        $('navStreet').value=saved.name;
        prepareNav(saved.row,saved.n);
        $(navChoice?'previewGuide':'numberList').focus({preventScroll:true});
      };
    }
    dialog('navDialog',!r?'navStreet':navChoice?'previewGuide':'numberList');
  }
  $('navStreet').oninput=$('navStreet').onchange=()=>prepareNav(null);
  $('numberList').oninput=$('numberList').onchange=()=>{$('house').value='';navInput();};
  $('house').oninput=()=>{$('numberList').value='';navInput();};
  $('previewGuide').onclick=()=>{navInput();beginGuide(navChoice,navTitle,'auto');};
  $('navForm').onsubmit=e=>{
    navInput();
    if(e.submitter!==$('go')){
      e.preventDefault();
      beginGuide(navChoice,navTitle);
      return;
    }
    if(!$('dest').value){e.preventDefault();return;}
    const n=numberValue();
    const row=destinations.get($('navStreet').value).find(r=>r.numbers.includes(n))||navBase;
    if(!google&&row&&!reviewing&&!guide) {
      if(frame && row.id[0]!==frame)setFrame(row.id[0]);
      explore(row,true);
    }
    setTimeout(close,0);
  };
  $('find').onclick=()=>directions();
  // Some phone keyboards cover the layout viewport instead of resizing it.
  // Keep the form actions inside the usable part of the screen in both cases.
  function fitPicker(){
    const v=window.visualViewport,d=app;
    if(!v||v.scale!==1)return;
    d.style.setProperty('--visible-height',v.height+'px');
    d.style.setProperty('--keyboard',Math.max(0,innerHeight-v.height-v.offsetTop)+'px');
  }
  window.visualViewport?.addEventListener('resize',fitPicker);
  window.visualViewport?.addEventListener('scroll',fitPicker);
  fitPicker();

  // The same GPS watch drives guidance, section matching and optional recording.
  // Route estimates never go into WalkStore or the external directions form.
  const distanceText=d=>d>=1000?(d/1000).toFixed(1)+' km':d<5?'<5 m':Math.round(d/5)*5+' m';
  const guideLive=()=>!!guide&&!guide.preview;
  // The Google embed cannot draw our GPS marker. Use the same Postie inset
  // for a position check or for directions. A check never starts navigation.
  let positionOverlay=false,explicitLocation=false;
  function clearPositionOverlay(){
    positionOverlay=false;explicitLocation=false;
    flag('showPosition',false);
  }
  const recent=fix=>!!fix&&Date.now()-fix.timestamp<=20000;
  const freshFix=()=>!lost&&recent(lastFix);
  const usableFix=()=>freshFix()&&lastFix.accuracy<=30;
  const showDot=()=>positionOverlay||(!reviewing&&(!guide?.preview||guide.keepGPS));
  function mountGuide(){
    const positionOnly=google&&!guide&&positionOverlay;
    const inset=!!guide&&google||positionOnly,view=$('frameView'),small=$('guideInset');
    flag('positionOnly',positionOnly);
    show('positionPanel',positionOnly);
    const parent=positionOnly?$('positionPanel'):$('guidePanel').querySelector('.guideTop');
    if(small.parentElement!==parent)parent.prepend(small);
    flag('guiding',!!guide);flag('previewing',!!guide?.preview);
    show('guidePanel',!!guide);show('guideInset',inset);
    scan?.syncGuide(guide);
    // Only Postie's SVG moves. The Google frame keeps its own pan and zoom.
    if(inset&&view.parentElement!==small)small.prepend(view);
    if(!inset&&view.parentElement===small)$('googleView').before(view);
    view.inert=inset;
    show('frameView',!google||inset);
    if(guide){
      label('guideFlip',google?'expand':'map',google?'Route map':'Google map');
      text('guideAddress',guide.title);
      $('reset').setAttribute('aria-label','Show the whole route');
      $('reset').title='Whole route';
    }else{
      $('reset').setAttribute('aria-label','Show the whole area');
      $('reset').title='Whole area';
    }
    requestAnimationFrame(map.size);
  }
  let voice=null,spoken='',utterance=null;
  function mute(){
    if(utterance)window.speechSynthesis?.cancel();
    voice=null;spoken='';utterance=null;
    toggle('guideVoice',false);$('guideVoice').replaceChildren(icon('muted'));
    $('guideVoice').title='Turn on spoken directions';
  }
  function speak(key,message){
    if(!voice||!message||key===spoken||document.hidden)return;
    spoken=key;
    const speech=window.speechSynthesis;
    if(utterance)speech.cancel();
    const words=message.replace(/(\d+) m\b/g,'$1 metres').replace(/<5/g,'under five');
    const u=new SpeechSynthesisUtterance(words);
    utterance=u;
    u.voice=voice;u.lang=voice.lang;
    u.onerror=()=>{if(utterance===u){mute();toast('Voice unavailable. Follow the arrows on screen.');}};
    u.onend=()=>{if(utterance===u)utterance=null;};
    speech.speak(u);
  }
  $('guideVoice').onclick=()=>{
    if(voice){mute();toast('Voice off');return;}
    const available=window.speechSynthesis?.getVoices().filter(v=>v.localService&&/^en\b/i.test(v.lang))||[];
    voice=available.find(v=>/^en[-_]GB/i.test(v.lang))||available[0]||null;
    if(!voice||!window.SpeechSynthesisUtterance){
      mute();toast('No installed English voice found. Visual directions stay on.');return;
    }
    toggle('guideVoice',true);$('guideVoice').replaceChildren(icon('sound'));
    $('guideVoice').title='Mute spoken directions';
    speak(guide.sayKey,guide.words);
  };
  const previewOrigin=key=>key==='GPS'?'your GPS position':key==='R'?'Rookwood':'Hanson';
  function guidanceText(result){
    const {state,steps=[],distance=0}=result;
    const from=previewOrigin(guide.preview);
    const meta=guide.preview?(guide.preview==='GPS'?'Preview from ':'Example from ')+from+' · '+distanceText(distance):
      distanceText(distance)+' left · '+guide.choice.row.id+' · Estimated';
    const stop=guide.choice.row.name==='Middleton Court'?'Check the flat entrance':
      isNumber(guide.choice.value)?'Look for number '+guide.choice.value:'Check the entrance';
    if(state==='near')return {symbol:'pin',title:stop,detail:'Near the estimated approach',meta:guide.choice.row.id+' · Confirm the address here',key:'near'};
    if(state==='join'){
      const road=steps[0]?.road||'the mapped path';
      return {symbol:'pin',title:'Join '+road,detail:'Route starts about '+distanceText(result.offset)+' away. Check access.',meta,key:'join-'+road};
    }
    if(state==='live'||state==='preview'){
      const [head,next]=steps;
      if(!head)return {symbol:'pin',title:'At the frame start',detail:'Check the address here',meta,key:'start'};
      const soon=next&&next.at<=28;
      const cue=soon?next:head;
      const symbol=cue.action==='head'||cue.action==='straight'?'straight':'turn-'+cue.action;
      const title=soon?(next.at<6?'Now · ':'In '+distanceText(next.at)+' · ')+next.text:head.text;
      const detail=soon?'From '+head.road:next?'In '+distanceText(next.at)+' · '+next.text:stop+' near the flag';
      const key=soon?'turn-'+next.x+'-'+next.y+'-'+next.action+(next.at<=7?'-now':''):
        'head-'+head.road+'-'+(next?next.x+'-'+next.y:'end');
      return {symbol,angle:cue.action==='head'?cue.angle:0,title,detail,meta,key,
        words:soon?title:head.text+'. '+detail};
    }
    const warnings={
      waiting:['Finding your position','Allow precise location to start.'],
      weak:['Waiting for clearer GPS','Check precise location for your browser. Retrying automatically.'],
      lost:['Waiting for GPS','Keep Postie visible. Retrying automatically.'],
      denied:['Location is off','Allow precise location for this site, then retry.'],
      unavailable:['Location unavailable','Open the HTTPS site or preview this route.'],
      outside:['Outside Debden','Live directions start inside the test area.'],
      away:['No nearby walking path','Move closer to a mapped street or footpath.'],
      uncertain:['Check your position','GPS is too uncertain for the final approach.']
    };
    const [title,detail]=warnings[state]||warnings.waiting;
    const metaPaused=guide.reference?'Paused · dashed line is the last route':guide.choice.row.id+' · Guidance paused';
    return {symbol:'gps',title,detail,meta:metaPaused,key:state};
  }
  function renderGuide(result,overview=false){
    if(!guide)return;
    const prev=guide.result;
    guide.result=result;
    if(result.points)guide.reference=result.points;
    const cue=guidanceText(result),preview=!!guide.preview;
    const paused=!result.points;
    const symbol=icon(cue.symbol);
    if(cue.angle)symbol.style.transform='rotate('+cue.angle+'deg)';
    $('guideSymbol').replaceChildren(symbol);
    $('guidePanel').dataset.state=result.state;
    text('guideMode',preview?'Preview':paused?'GPS':'To');
    if($('guideInstruction').textContent!==cue.title)text('guideInstruction',cue.title);
    text('guideNext',cue.detail);text('guideMeta',cue.meta);
    show('guideRecovery',paused||preview);show('guideDemo',paused);
    text('guideRetry',preview?'Start navigation':'Retry GPS');
    $('guideSteps').disabled=paused;
    show('guideVoice',!preview);
    const overviewNow=overview||(paused&&(!prev||prev.points)&&!!guide.reference);
    map.setGuide({points:result.points||[],reference:paused?guide.reference:null,
      end:guide.choice.end,preview,join:result.state==='join'},overviewNow);
    if(!preview&&result.points&&following&&(!prev?.points||overview))map.locate(lastFix,true,true);
    if(result.changed&&prev?.state==='live')toast('Route updated');
    guide.sayKey=cue.key;guide.words=cue.words||cue.title+'. '+cue.detail;
    if(!preview)speak(guide.sayKey,guide.words);
    if($('stepsDialog').open)fillSteps();
  }
  function suspendGuide(state){
    if(!guideLive())return;
    guide.plan.reset();
    renderGuide({state});
  }
  function refreshGuide(){
    if(!guideLive())return;
    if(!enabled){suspendGuide('denied');return;}
    if(!freshFix()){
      suspendGuide(lost||lastFix?'lost':'waiting');return;
    }
    renderGuide(guide.plan.route(lastFix));
  }
  function beginGuide(choice,title,preview=''){
    if(!choice)return;
    close();mute();
    const oldEnabled=guide?.oldEnabled??enabled;
    const reference=guide?.choice===choice?guide.reference:null;
    const keepGPS=watch!==null&&enabled;
    if(reviewing)endReview(false);
    const plan=router.plan(choice);
    // A preview is a snapshot. Don't ask for GPS just to see a route.
    // Only use a fresh, accurate start close to a real walking path.
    let route=null;
    if(preview==='auto'){
      if(usableFix())route=plan.route(lastFix,true);
      preview=route?.points?'GPS':'R';
    }
    clearPositionOverlay();
    guide={choice,title,preview,plan,oldEnabled,keepGPS,reference};
    // Decide whether this is a GPS-free preview before switching to the map.
    if(sorting||scanning)mode(false);
    if(frame && choice.row.id[0]!==frame)setFrame('');
    expand(false);browsing=false;showOutside=false;following=!preview;
    if(!preview){
      enabled=true;
      // The device voice list can be populated asynchronously on Android.
      window.speechSynthesis?.getVoices();
    }
    mountGuide();
    map.size();
    if(preview){
      if(!keepGPS)map.locate(null);
      renderGuide(preview==='GPS'?route:plan.route(router.frameStart(preview),true),true);
    }else{
      // Position the camera at the approach first if the previous camera
      // belonged to a different walk, then follow the first reliable fix.
      if(usableFix())refreshGuide();
      else renderGuide({state:lastFix?.accuracy>30?'weak':'waiting'},true);
    }
    syncWatch();
    if(!preview)recoverGPS(true);
    map.size();
    $('guideInstruction').focus({preventScroll:true});
  }
  function endGuide(sync=true){
    if(!guide)return;
    const restoreFocus=$('guidePanel').contains(document.activeElement);
    mute();
    if($('stepsDialog').open)close();
    const wasPreview=!!guide.preview;
    if(!running&&!guide.oldEnabled)enabled=false;
    clearPositionOverlay();guide=null;map.setGuide(null);mountGuide();expand(false);
    if(sync)syncWatch();
    if(sync&&restoreFocus)$('find').focus({preventScroll:true});
    if(!google){
      if(usableFix()&&!outside&&enabled){
        following=true;browsing=false;map.locate(lastFix,true,true);updateMatch(lastFix);
      }else if(wasPreview||!lastFix||outside)map.reset();
    }
  }
  function fillSteps(){
    const {choice,result,preview}=guide;
    text('stepsTo',guide.title+' · '+choice.row.id);
    const origin=preview?'Preview from '+previewOrigin(preview):result.state==='join'?'From the nearest path':'From your location';
    text('stepsStatus',result.points?origin+' · '+distanceText(result.distance):$('guideInstruction').textContent);
    text('approachNote',choice.note);
    show('previewStarts',!!preview);
    show('stepsStart',!!preview);
    for(const key of ['R','H'])toggle('preview'+key,key===preview);
    const list=$('directionList');list.replaceChildren();
    const steps=result.steps||[];
    steps.forEach((step,i)=>{
      const line=el('li');
      line.append(icon(step.action==='head'||step.action==='straight'?'straight':'turn-'+step.action),
        el('span','',step.text),el('small','',distanceText((steps[i+1]?.at??result.distance)-step.at)));
      if(step.action==='head')line.firstChild.style.transform='rotate('+step.angle+'deg)';
      list.append(line);
    });
    $('guideOverview').disabled=!result.points;
  }
  $('guideSteps').onclick=()=>{fillSteps();dialog('stepsDialog');};
  $('guideStop').onclick=()=>endGuide();
  $('guideFlip').onclick=()=>mode(!google);
  $('insetOpen').onclick=()=>{mode(false);if(!guide)recenter();};
  $('guideOverview').onclick=()=>{close();if(google)mode(false);map.reset();};
  $('guideDemo').onclick=()=>beginGuide(guide.choice,guide.title,'R');
  $('stepsStart').onclick=$('guideRetry').onclick=()=>beginGuide(guide.choice,guide.title);
  for(const key of ['R','H'])$('preview'+key).onclick=()=>{
    guide.preview=key;following=false;
    renderGuide(guide.plan.route(router.frameStart(key),true),true);
  };

  function fullUI(on) {
    flag('full',on);
    $('full').replaceChildren(icon(on?'collapse':'expand'));
    $('full').title=on?'Exit full screen':'Full screen map';
    $('full').setAttribute('aria-label',$('full').title);
    show('miniShift',on&&!reviewing);
    expand(false);requestAnimationFrame(map.size);
  }
  $('full').onclick=async()=>{
    if(document.fullscreenElement){await document.exitFullscreen().catch(()=>fullUI(false));return;}
    if(app.classList.contains('full')){fullUI(false);return;}
    fullUI(true);
    try { await app.requestFullscreen({navigationUI:'hide'}); }catch{ /* CSS viewport covers unsupported WebViews. */ }
  };
  document.addEventListener('fullscreenchange',()=>fullUI(document.fullscreenElement===app));
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(!document.fullscreenElement&&app.classList.contains('full'))fullUI(false);
    else expand(false);
  });
  function onlineStatus(){
    show('googleOffline',!navigator.onLine);
    if(google && navigator.onLine && !$('googleView').querySelector('iframe').hasAttribute('src')){
      const iframe=$('googleView').querySelector('iframe');
      iframe.onload=()=>show('googleLoading',false);
      iframe.src=iframe.dataset.src;
    }
  }
  window.addEventListener('online',onlineStatus);
  window.addEventListener('offline',onlineStatus);
  let sortingReady=false;
  function setScanning(on){
    scanning=on;
    flag('scanning',on);show('scanView',on);toggle('scanSwitch',on);
  }
  function scanOrigin(){
    if(usableFix())return Promise.resolve(lastFix);
    return new Promise((resolve,reject)=>{
      if(!window.isSecureContext||!navigator.geolocation){
        reject(Error('GPS needs location access. Choose a frame start to preview.'));return;
      }
      navigator.geolocation.getCurrentPosition(pos=>{
        const sample=WalkStore.rawFix(pos);
        if(!sample||sample.accuracy>30||Date.now()-sample.time>20000){
          reject(Error('Weak GPS. Try again outside or choose a frame start.'));return;
        }
        resolve(map.project(sample));
      },()=>reject(Error('GPS unavailable. Allow precise location or choose a frame start.')),
      {enableHighAccuracy:true,maximumAge:5000,timeout:14000});
    });
  }
  function openScan(updateUrl=true){
    if(app.classList.contains('full')){
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
      fullUI(false);
    }
    expand(false);
    if(sorting)setSorting(false);
    setScanning(true);
    toggle('frameSwitch',false);toggle('mapSwitch',false);
    if(!scan)scan=window.initScan({catalogue,navIsNamed,destinations,sections,router,icon,el,btn,show,text,
      dialog,close,toast,toggle,scanOrigin,openScan,
      navigate:(choice,title)=>beginGuide(choice,title),
      stopBatch:()=>{if(guide?.choice.batch)endGuide();},
      active:()=>scanning
    });
    if(updateUrl)history.replaceState(null,'','#scan');
    syncWatch();
    scan.resume();
  }
  function setSorting(on){
    sorting=on;
    flag('sorting',on);show('sortingView',on);toggle('sortSwitch',on);
  }
  function openSorting(updateUrl=true){
    if(scanning)setScanning(false);
    if(!sortingReady){
      window.initSorting({sections,shelf,isNumber,read,store,el,btn,show,text,toggle});
      sortingReady=true;
    }
    if(app.classList.contains('full')){
      if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
      fullUI(false);
    }
    expand(false);
    setSorting(true);
    toggle('frameSwitch',false);toggle('mapSwitch',false);
    if(updateUrl)history.replaceState(null,'','#sorting');
    syncWatch();
  }
  function mode(isGoogle,updateUrl=true) {
    if(scanning)setScanning(false);
    if(sorting)setSorting(false);
    if(isGoogle && reviewing)endReview(false);
    if(!guide&&!reviewing&&isGoogle!==google){
      positionOverlay=isGoogle&&explicitLocation;
      flag('showPosition',positionOverlay);
    }
    google=isGoogle;flag('google',google);expand(false);
    toggle('frameSwitch',!google);toggle('mapSwitch',google);
    show('googleView',google);mountGuide();
    show('googleInfo',google);show('walkInfo',!google && !reviewing);
    if(updateUrl)history.replaceState(null,'',google?'#google-map':'#frame-order');
    onlineStatus();syncWatch();
    if(guide){
      map.size();
      if(guideLive()&&freshFix()&&!outside&&guide.result?.points){
        if(google){following=true;browsing=false;flag('following',true);}
        if(following)map.locate(lastFix,true,true);
      }
    }
    if(!google) {
      if(usableFix()&&!outside&&!browsing&&!reviewing)updateMatch(lastFix);
      requestAnimationFrame(map.size);
    }
  }
  $('frameSwitch').onclick=$('offlineFrame').onclick=()=>mode(false);
  $('mapSwitch').onclick=()=>mode(true);
  $('sortSwitch').onclick=()=>openSorting();
  $('scanSwitch').onclick=()=>openScan();
  function viewFromHash(){
    if(location.hash==='#scan'||(!location.hash&&document.body.dataset.start==='scan'))openScan(false);
    else if(location.hash==='#sorting'||(!location.hash&&document.body.dataset.start==='sorting'))openSorting(false);
    else mode(location.hash==='#google-map',false);
  }
  window.addEventListener('hashchange',viewFromHash);

  // Section matching is advisory. Never snap or filter the saved trace by
  // whether the fix matches the Debden round.
  function gpsStatus(short,detail) {
    currentLocation=short;detailLocation=detail;
    text('gpsText',short);text('locationStatus',detail);
    text('positionStatus',short);
    for(const entry of signalLabels)entry.textContent=short==='Location off'?'Use phone GPS':short;
    $('locateMe').title=short+' · '+detail;
    flag('tracking',usableFix());flag('following',following&&usableFix());
    show('locationToggle',watch!==null);
    $('locationToggle').disabled=running;
    text('gpsAdvice',running?'Pause recording to switch off location.':'After browsing, tap Show my position to follow your walk again.');
    text('recSignal',detail);
  }
  function updateMatch(fix) {
    live=matcher.update({...fix,frame});
    if(browsing||reviewing||google)return;
    if(live.id) {card(lookup(live.id),'gps');return;}
    const msg={
      ambiguous:'Shared path. Walk a little farther or select the pass.',
      'low-accuracy':'GPS is imprecise. Waiting for a clearer reading.',
      'off-route':'Away from the marked streets. Choose a section to explore.',
      confirming:'Checking the direction of travel…'
    };
    card(null,'uncertain',msg[live.status]||'Finding your section…',live.status==='ambiguous'?live.candidates:[]);
  }
  let lastReceived=0, lost=false, outside=false,signalTimer=0,signalSince=0;
  let lastGood=null,weakSince=0,watchStarted=0,retries=0;
  function lastMarker(centre=false){
    // A coarse network reading can be hundreds of metres away. Keep the last
    // accurate dot grey for up to 20 s and never use it for a new instruction.
    // When there is no recent dot, a local estimate can still show the
    // search area. Draw its radius alone, without claiming a street.
    const prior=recent(lastGood)?lastGood:null;
    const area=!prior&&freshFix()&&lastFix.accuracy<=150&&
      lastFix.x>=0&&lastFix.x<=data.w&&lastFix.y>=0&&lastFix.y<=data.h;
    flag('uncertainFix',true);flag('approximate',area);
    const marker=showDot()?(prior||(area?lastFix:null)):null;
    map.locate(marker,!!marker&&centre,true);
  }
  function clearSignalTimer(){
    clearTimeout(signalTimer);signalTimer=0;signalSince=0;
  }
  function position(pos) {
    const sample=WalkStore.rawFix(pos);
    if (!sample || Date.now()-sample.time>45000 || sample.time>Date.now()+10000)return;
    if(signalTimer && Date.now()-signalSince>=1500 && running && walk)changeWalk('gap','signal lost');
    clearSignalTimer();
    if (running && walk && Date.now()>=walk.day.until) { finish(true);return; }
    if (running && walk) savePoint(sample);
    if (lastFix && sample.time<=lastFix.timestamp)return;
    if (Date.now()-sample.time>20000)return;
    const p=map.project(sample),first=!usableFix()||outside;
    lost=false;lastReceived=Date.now();
    lastFix={...p,timestamp:sample.time,accuracy:sample.accuracy};
    const accuracy='±'+Math.max(1,Math.round(lastFix.accuracy))+' m';
    if(!usableFix()){
      if(!weakSince)weakSince=lastReceived;
      lastMarker(!guide&&following&&!recent(lastGood)&&!app.classList.contains('approximate'));
      matcher.reset();live=null;
      if(!browsing&&!reviewing&&!google)card(null,'uncertain','GPS is imprecise. Allow precise location for your browser. Retrying automatically.');
      gpsStatus('Weak · '+accuracy,'Your phone reports '+accuracy+'. Check precise location for your browser. Postie will retry automatically.');
      refreshGuide();
      if(running)notice('Weak GPS · '+accuracy+'. Recording continues.');
      return;
    }
    weakSince=0;retries=0;lastGood=lastFix;flag('uncertainFix',false);flag('approximate',false);
    outside=p.x<0||p.x>data.w||p.y<0||p.y>data.h;
    if(outside) {
      matcher.reset();live=null;
      // Leave the Debden overview on screen until the walker elects to
      // centre on an out-of-area position (such as a practice walk).
      if(showDot())map.locate(lastFix,following&&showOutside,first);
      if(!browsing&&!reviewing&&!google&&!current)card(items()[0],'first');
      if(!browsing&&!reviewing&&!google&&cardSource==='gps')card(items()[0],'first');
      gpsStatus('Outside Debden','Your position is outside the illustrated map ('+accuracy+'). Tap Show my position to see your dot on the grid. Recording also works outside the round.');
    } else {
      if(showDot())map.locate(lastFix,following,first);
      updateMatch(lastFix);
      gpsStatus((following?'GPS ':'Browsing · ')+accuracy,'Live position · '+accuracy+(following?' · following your location.':' · tap Show my position to follow.'));
    }
    refreshGuide();
    if(running)notice();
  }
  let showOutside=false;
  function losePosition(msg) {
    if(!lost&&running&&walk) changeWalk('gap','signal lost');
    lost=true;lastFix=null;live=null;matcher.reset();lastMarker();
    if(!browsing&&!reviewing&&!google&&cardSource==='gps')card(null,'uncertain','Waiting for a fresh position.');
    gpsStatus('Waiting for GPS',msg);suspendGuide('lost');
    if(running)notice('No fresh GPS signal. Keep this page visible.');
  }
  function releaseWatch(){
    clearSignalTimer();
    generation++;
    if(watch!==null)navigator.geolocation.clearWatch(watch);
    watch=null;
  }
  function stopWatch() {
    releaseWatch();
    lastFix=null;live=null;lastReceived=0;outside=false;lost=false;
    lastGood=null;weakSince=0;watchStarted=0;retries=0;flag('uncertainFix',false);flag('approximate',false);
    map.locate(null);matcher.reset();
    if(document.hidden)mute();
    suspendGuide(enabled?'waiting':'denied');
    if(!browsing&&!reviewing&&!google&&['gps','uncertain'].includes(cardSource))card(items()[0],'first');
    gpsStatus('Location off','Location is off. Use precise location to follow your section.');
  }
  function denied(unavailable=false) {
    const msg=unavailable?'Location is unavailable. Use the secure HTTPS site in a browser with location support.':'Allow precise location for this site in your phone and browser settings, then retry.';
    enabled=false;stopWatch();
    gpsStatus(unavailable?'GPS unavailable':'Allow location',msg);
    suspendGuide(unavailable?'unavailable':'denied');
    if(positionOverlay||explicitLocation)toast(unavailable?'Location unavailable. Use the HTTPS version.':'Allow precise location in your browser, then tap Show my position.');
    if(running&&walk)pause('pause',msg);
  }
  function watchError(err) {
    if(err.code===1){denied();return;}
    // Some providers report a momentary unavailable state on every refresh.
    // Debounce only that transient state. Never debounce a permission refusal.
    if(signalTimer||lost)return;
    signalSince=Date.now();
    signalTimer=setTimeout(()=>{
      clearSignalTimer();
      losePosition('No position available. Move into open sky and keep the page visible. GPS will retry.');
      recoverGPS();
    },err.code===3?0:1500);
  }
  function syncWatch() {
    const need=!document.hidden && (running || (enabled&&(!(sorting||scanning)||guideLive())&&(positionOverlay ||
      (!reviewing&&(guide?guideLive()||guide.keepGPS:!google)))));
    if(!need){if(watch!==null)stopWatch();return;}
    if(watch!==null)return;
    if(!window.isSecureContext||!navigator.geolocation){denied(true);return;}
    const version=++generation;
    try {
      watchStarted=Date.now();
      if(!lastReceived)lastReceived=watchStarted;
      watch=navigator.geolocation.watchPosition(
        pos=>{if(version===generation)position(pos);},
        err=>{if(version===generation)watchError(err);},
        {enableHighAccuracy:true,maximumAge:0,timeout:20000}
      );
      if(!weakSince&&!lost&&!lastFix)gpsStatus('Finding GPS…','Waiting for the phone’s location. Select Allow if asked.');
    } catch{denied(true);}
  }
  // A registered Android watch can go silent until it is requested again.
  // Renew just the subscription, without losing a route, pausing recording
  // or accepting late callbacks from the previous watch. Back off on failure.
  function recoverGPS(manual=false){
    if(watch===null||document.hidden||!enabled||signalTimer)return;
    const now=Date.now(),elapsed=now-watchStarted;
    const stale=now-lastReceived>=15000;
    const weak=weakSince&&now-weakSince>=15000;
    if(manual){
      if(elapsed<1500||usableFix()&&!stale&&guide?.result?.points)return;
    }else if(!(lost||stale||weak)||elapsed<Math.min(60000,5000*2**Math.min(retries,4)))return;
    retries++;
    releaseWatch();
    syncWatch();
  }
  function recenter(){
    close();expand(false);
    if(sorting||scanning)mode(false);
    browsing=false;following=true;showOutside=true;enabled=true;
    explicitLocation=true;
    positionOverlay=!!(reviewing||guide?.preview||(google&&!guide));
    flag('showPosition',positionOverlay);
    mountGuide();
    map.size();
    syncWatch();
    if(!usableFix()||Date.now()-lastReceived>=15000)recoverGPS(true);
    if(usableFix()){
      map.locate(lastFix,true,true);
      if(!outside&&!reviewing&&!guide?.preview)updateMatch(lastFix);
      gpsStatus((outside?'Off map · ':'GPS ')+'±'+Math.round(lastFix.accuracy)+' m',
        outside?'Your blue dot is outside the Debden artwork. Use Whole area to return.':'Following your position.');
    }else if(watch!==null){
      lastMarker(true);
      if(!freshFix())gpsStatus('Finding GPS…','Waiting for a new location from your phone.');
    }
    if(guideLive()&&enabled)refreshGuide();
    if(guide?.preview&&enabled)toast('Preview unchanged. Tap Start navigation for directions from your position.');
    else if(reviewing&&enabled)toast('Your blue dot is separate from the saved walk.');
  }
  $('locateMe').onclick=recenter;
  $('positionExpand').onclick=$('insetOpen').onclick;
  $('hidePosition').onclick=()=>{
    clearPositionOverlay();mountGuide();syncWatch();
    $('locateMe').focus({preventScroll:true});
  };
  $('gps').onclick=()=>{
    gpsStatus(currentLocation,detailLocation);dialog('locationDialog');
  };
  $('locationToggle').onclick=()=>{
    if(running)return;
    if(watch!==null) {enabled=false;stopWatch();clearPositionOverlay();mountGuide();close();}
  };
  // Opening a shortcut dismisses the panel without confirming a deletion,
  // ending a recording or submitting a work-day form.
  for(const panel of document.querySelectorAll('dialog:not(#navDialog)')){
    const bar=$('mapActions').cloneNode(true);
    bar.removeAttribute('id');
    const [locate,find]=bar.querySelectorAll('button');
    locate.removeAttribute('id');find.removeAttribute('id');
    function leavePanel(){
      if(panel.id==='dayDialog')dayDraft=[$('date').value,$('start').value,$('end').value,$('keepAwake').checked];
    }
    locate.onclick=()=>{leavePanel();recenter();};
    find.onclick=()=>{leavePanel();directions();};
    panel.querySelector('.dialogHead').after(bar);
  }
  const signalLabels=document.querySelectorAll('.signalLabel');

  const pad=x=>String(x).padStart(2,'0');
  const dayKey='postie.workingDay.v1', wakeKey='postie.wakeScreen';
  const dateId=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const clock=d=>pad(d.getHours())+':'+pad(d.getMinutes());
  const asDate=d=>new Date(d+'T12:00');
  const pretty=(d,year=false)=>asDate(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',...(year?{year:'numeric'}:{})});
  const times=d=>d.start+' – '+d.end+(d.end<d.start?' +1':'');
  function schedule(date,start,end,awake=true) {
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||![start,end].every(t=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))||start===end)return null;
    const a=new Date(date+'T'+start),b=new Date(date+'T'+end);
    if(!Number.isFinite(+a)||!Number.isFinite(+b)||dateId(a)!==date)return null;
    if(end<start)b.setDate(b.getDate()+1);
    if(clock(a)!==start||clock(b)!==end||+b<=+a)return null;
    return {date,start,end,awake:!!awake,from:+a,until:+b};
  }
  function loadDay(){
    try {
      const d=JSON.parse(read(dayKey,'null'));
      if(d)return schedule(d.date,d.start,d.end,d.awake);
    } catch {}
    return null;
  }
  let day=loadDay(),dayDraft=null;
  const today=()=>dateId(new Date());
  const inWindow=d=>d&&Date.now()>=d.from&&Date.now()<d.until;
  function formDay(){
    return schedule($('date').value,$('start').value,$('end').value,$('keepAwake').checked);
  }
  function duration(ms) {
    const m=Math.floor(ms/60000);
    return Math.floor(m/60)+'h '+pad(m%60)+'m';
  }
  function dayChanged() {
    const d=formDay();
    text('duration',d?duration(d.until-d.from)+(d.end<d.start?' · ends next day':''):'Check your times');
    text('dayWarning',!d?'Choose a valid date and different start and end times.':
      d.until<=Date.now()?'Those hours have ended. Select Start now to record a walk today.':
      'This shift hasn’t started. Save the day and tap Record walk at the start.');
    show('dayWarning',!inWindow(d));
    $('dayRecord').disabled=!inWindow(d)||!db;
    $('saveDay').disabled=!d;
  }
  function dayForm(recording) {
    if(walk){recordInfo();return;}
    const d=day||schedule(today(),'08:00','16:00',read(wakeKey,'on')==='on');
    $('date').value=d.date;$('start').value=d.start;$('end').value=d.end;
    $('keepAwake').checked=d.awake;
    if(dayDraft){
      [$('date').value,$('start').value,$('end').value,$('keepAwake').checked]=dayDraft;
      dayDraft=null;
    }
    text('dayTitle',recording?'Record your walk':'Set up work day');
    dayChanged();dialog('dayDialog');
  }
  for(const id of ['start','end','date'])$(id).oninput=dayChanged;
  $('now').onclick=()=>{
    const t=new Date(),d=formDay();
    $('date').value=dateId(t);$('start').value=clock(t);
    if(!d||d.until<=+t||d.from>+t||d.date!==today()||d.end===clock(t))
      $('end').value=clock(new Date(+t+8*3600000));
    dayChanged();
  };
  $('dayForm').onsubmit=e=>{
    e.preventDefault();
    const d=formDay(),record=e.submitter===$('dayRecord');
    if(!d || record&&!inWindow(d)){dayChanged();return;}
    day=d;
    const saved=store(dayKey,JSON.stringify(day));store(wakeKey,d.awake?'on':'off');
    close();updateWork();
    if(record)startWalk();
    else toast(saved?'Work day saved · '+times(d):'Work day set for this visit.');
  };
  $('dayOpen').onclick=()=>dayForm(false);
  $('record').onclick=()=>{if(inWindow(day))startWalk();else dayForm(true);};
  $('miniShift').onclick=()=>walk?recordInfo():$('record').click();
  function recordInfo() {
    if(!walk)return;
    updateWork();dialog('recordDialog');
  }
  let wakeVersion=0;
  async function screenAwake(on) {
    const n=++wakeVersion;
    wantedWake=on&&!!walk?.day.awake&&!document.hidden;
    if(!wantedWake){
      const old=wake;wake=null;
      if(old)await old.release().catch(()=>{});
    } else if(!wake && navigator.wakeLock) {
      try {
        const handle=await navigator.wakeLock.request('screen');
        if(!wantedWake || n!==wakeVersion){await handle.release();return;}
        wake=handle;
        handle.addEventListener('release',()=>{if(wake===handle){wake=null;updateWork();}});
      } catch{ /* Power-saving mode can reject a screen lock. */ }
    }
    updateWork();
  }
  let saving=false,finishBusy=false,previousState='',watchingForeign=false;
  function updateWork() {
    const active=!!walk, foreign=active&&WalkStore.busy(walk);
    const d=walk?.day||day;
    flag('hasWalk',active);flag('recording',running);
    show('record',!active);show('pause',active);show('finish',active);
    const state=running?'Recording':foreign?'Other tab':active?'Paused':'';
    const key=state+'|'+(walk?.count||0)+'|'+(day?.from||0)+'|'+(day?.until||0);
    if(key!==previousState){
      previousState=key;
      text('when',active?state:d?(d.date===today()?'Today, ':'')+pretty(d.date):'Set work day');
      text('hours',active?walk.count+' pts · '+walk.day.end:d?times(d):pretty(today())+' · Set hours');
      $('dayOpen').setAttribute('aria-label',active?state+' · recording details':d?'Change work day, '+pretty(d.date,true)+' '+times(d):'Set up work day');
      text('miniShiftText',state||'Record walk');
      if(active) {
        label('pause',running?'pause':'play',running?'Pause':'Resume');
        label('recPause',running?'pause':'play',running?'Pause':'Resume');
        text('recTitle',state==='Other tab'?'Walk open in another tab':state+' walk');
        text('recDate',pretty(d.date,true)+' · '+times(d));
        text('fixCount',walk.count);text('recGaps',walk.gaps);
      }
      map.refresh();
    }
    for(const id of ['pause','finish','recPause','recFinish'])$(id).disabled=!!foreign||saving||finishBusy;
    $('record').disabled=saving;
    $('confirmFinish').disabled=finishBusy;
    if(active) {
      text('recTime',duration(Math.max(0,Date.now()-walk.started)));
      text('recSignal',foreign?'Return to the recording tab. If it closed, this walk will become available shortly.':running?detailLocation:'Recording is paused. Resume to collect new points.');
      text('wakeState',!running?'':wake?'Screen awake while this tab is visible.':'Keep the screen awake manually if it starts to dim.');
    }
  }

  function faultMessage(error) {
    if(error?.name==='QuotaExceededError')return 'Browser storage is full. Export earlier walks before freeing space.';
    return error?.message||'Could not store the walk in this browser.';
  }
  async function recoverError(error){
    running=false;sleeping=false;
    screenAwake(false);syncWatch();
    notice('Recording stopped. '+faultMessage(error));
    try {walk=await db.active();}catch{}
    updateWork();
    if(document.querySelector('dialog[open]'))close();
  }
  function activeButtons(){
    updateWork();screenAwake(running);syncWatch();
    if(running)gpsStatus(currentLocation,detailLocation);
  }
  async function startWalk(){
    if(!db){notice('Saved walks need browser storage. Allow site data and reopen Postie.');return;}
    if(saving||walk)return;
    if(!inWindow(day)){dayForm(true);return;}
    if(reviewing)endReview();
    saving=true;updateWork();
    try {
      walk=await db.start(day);
      realPoints=[];map.setTrack(realPoints);
      notice();enabled=true;running=true;sleeping=false;following=true;browsing=false;
      showOutside=true;lost=false;
      // Request a fresh fix, even if a previously opened map already has a dot.
      stopWatch();activeButtons();
      if(document.hidden)hide();
      else toast('Recording started · keep this screen visible');
      try{navigator.storage?.persist?.().catch(()=>{});}catch{}
    } catch(err){await recoverError(err);}
    finally{saving=false;updateWork();}
  }
  async function savePoint(sample) {
    const id=walk.id;
    try {
      const saved=await db.update(id,'sample',sample);
      if(!saved || walk?.id!==id || saved.walk.count<=walk.count)return;
      walk=saved.walk;realPoints.push(saved.point);
      if(!reviewing)map.append(saved.point);
      updateWork();
    } catch(err){if(walk?.id===id&&!finishBusy)await recoverError(err);}
  }
  async function changeWalk(action,data) {
    const id=walk?.id;
    if(!id)return;
    try {
      const changed=await db.update(id,action,data);
      if(walk?.id!==id)return;
      if(changed?.state==='finished'){completed(changed);return;}
      if(changed)walk=changed;
      updateWork();
    } catch(err){if(walk?.id===id&&!finishBusy)await recoverError(err);}
  }
  async function pause(action='pause',why=''){
    if(!walk||finishBusy||!running)return;
    running=false;sleeping=action==='sleep';
    screenAwake(false);
    await changeWalk(action);
    if(!walk)return;
    if(why)notice(why);
    else if(!sleeping)notice();
    activeButtons();
    if(!sleeping&&!why&&action==='pause')toast('Recording paused');
  }
  async function resume(){
    if(!walk||running||saving||finishBusy||document.hidden||WalkStore.busy(walk))return;
    if(Date.now()>=walk.day.until){finish(true);return;}
    if(reviewing)endReview();
    const id=walk.id;
    saving=true;updateWork();
    try{
      const changed=await db.update(id,'resume');
      if(changed.state==='finished'){completed(changed);return;}
      walk=changed;
      realPoints=await db.points(id);
      map.setTrack(realPoints);
      sleeping=false;running=true;enabled=true;lost=false;
      stopWatch();notice();activeButtons();
      if(document.hidden)hide();
      else toast('Recording resumed · gap marked');
    }catch(err){await recoverError(err);}
    finally{saving=false;updateWork();}
  }
  $('pause').onclick=$('recPause').onclick=()=>{
    close();if(running)pause();else resume();
  };
  $('finish').onclick=$('recFinish').onclick=()=>{
    if(!walk)return;
    text('finishText',walk.count?'Save '+walk.count+' GPS points on this device and stop recording? You can view or export the walk from Saved walks.':
      'No GPS points have been received. Ending now will close this shift without a saved path.');
    text('confirmFinish',walk.count?'Finish & save':'End without GPS');
    dialog('saveDialog');
  };
  $('confirmFinish').onclick=()=>finish(false);
  function completed(done) {
    if(walk && done.id!==walk.id)return;
    endGuide(false);
    clearPositionOverlay();mountGuide();
    walk=null;running=false;enabled=false;sleeping=false;previousState='';
    activeButtons();notice();
    if(!reviewing)map.setTrack([]);
    realPoints=[];
    if($('saveDialog').open || $('recordDialog').open)close();
    const end=done.reason==='scheduled end'?'Shift ended':'Walk finished';
    const msg=done.count?end+' · '+done.count+' GPS points saved.':end+' without GPS readings. No path saved.';
    if(!done.count || document.hidden)notice(msg);
    else toast(msg);
    if(done.count&&!document.hidden&&!document.querySelector('dialog[open]')&&!reviewing) {
      if(!app.classList.contains('full'))historyList();
    }
  }
  async function finish(auto) {
    if(!walk||finishBusy)return;
    const id=walk.id;
    finishBusy=true;running=false;updateWork();screenAwake(false);
    try{
      const done=await db.update(id,auto?'auto':'finish');
      if(walk?.id===id && done.state==='finished')completed(done);
    }catch(err){await recoverError(err);}
    finally{finishBusy=false;updateWork();}
  }

  async function restore() {
    if(!db||saving||running||finishBusy)return;
    const saved=await db.active();
    watchingForeign=!!saved&&WalkStore.busy(saved);
    if(!saved){
      if(walk){walk=null;realPoints=[];if(!reviewing)map.setTrack([]);notice();}
      updateWork();return;
    }
    if(running||finishBusy)return;
    walk=saved;
    if(walk.day.until<=Date.now()){await finish(true);return;}
    if(!WalkStore.busy(saved)){
      const points=await db.points(saved.id);
      realPoints=points;if(!reviewing)map.setTrack(points);
      notice('Walk recovered. Resume recording or finish the shift.');
    } else notice('Recording in another tab. Return there to manage this walk.');
    updateWork();
  }
  let hiding=Promise.resolve();
  function hide(){
    if(running && walk)hiding=pause('sleep');
    stopWatch();screenAwake(false);
  }
  async function reveal(){
    await hiding;
    if(document.hidden)return;
    if(walk && Date.now()>=walk.day.until)await finish(true);
    else if(sleeping)await resume();
    else if(running)screenAwake(true);
    else if(db&&!walk)await restore().catch(()=>{});
    syncWatch();map.size();
  }
  document.addEventListener('visibilitychange',()=>document.hidden?hide():reveal());
  window.addEventListener('pagehide',hide);
  window.addEventListener('pageshow',e=>{if(e.persisted)reveal();});
  let tick=0;
  setInterval(()=>{
    tick++;
    if(document.hidden)return;
    if(walk){
      if(Date.now()>=walk.day.until){finish(true);return;}
      if(running && tick%5===0)changeWalk('beat');
      else if(!running && watchingForeign && tick%4===0)restore().catch(()=>{});
      updateWork();
    }
    if(watch!==null && !lost && lastReceived && Date.now()-lastReceived>45000)
      losePosition('No recent GPS reading. Waiting for your phone.');
    if(lastGood&&!recent(lastGood)){lastGood=null;lastMarker();}
    if(lastFix&&!freshFix()){
      lastFix=null;live=null;matcher.reset();weakSince=0;
      if(!browsing&&!reviewing&&!google&&cardSource==='gps')card(null,'uncertain','Waiting for a fresh position.');
      lastMarker();
      gpsStatus('Waiting for GPS','Waiting for a new position from your phone.');
      suspendGuide('lost');
    }
    recoverGPS();
    if($('dayDialog').open)dayChanged();
  },1000);
  const gapsLabel=w=>w.gaps+(w.gaps===1?' gap':' gaps');
  const pointsLabel=w=>w.count+(w.count===1?' GPS point':' GPS points');
  async function viewWalk(entry) {
    try{
      const pts=await db.points(entry.id);
      if(!pts.length)throw Error('This saved walk could not be found.');
      close();endGuide(false);reviewing=entry;clearPositionOverlay();mode(false);
      map.locate(null);following=false;
      flag('reviewing',true);show('walkInfo',false);show('reviewInfo');show('trackBanner');
      text('trackTitle',pretty(entry.day.date,true));
      text('trackSummary',pointsLabel(entry)+' · '+gapsLabel(entry));
      text('reviewDay',pretty(entry.day.date,true));
      text('reviewMeta',clock(new Date(entry.started))+' – '+clock(new Date(entry.ended))+' · '+pointsLabel(entry)+' · '+gapsLabel(entry));
      $('exportTrack').onclick=()=>exportWalk(entry);
      syncWatch();map.setTrack(pts,true);map.size();
    }catch(err){close();toast(faultMessage(err));}
  }
  function endReview(sync=true) {
    clearPositionOverlay();reviewing=null;flag('reviewing',false);show('reviewInfo',false);show('trackBanner',false);show('walkInfo',!google);
    show('miniShift',app.classList.contains('full'));
    map.setTrack(realPoints);map.reset();
    if(sync){
      syncWatch();
      if(freshFix()&&!outside)recenter();
    }
  }
  $('backToWalk').onclick=$('closeTrack').onclick=endReview;
  async function exportWalk(entry) {
    try {
      const points=await db.points(entry.id);
      if(points.length!==entry.count)throw Error('Walk is missing GPS readings. Reopen Saved walks.');
      const json=WalkStore.geojson(entry,points);
      const file=new Blob([JSON.stringify(json)],{type:'application/geo+json'});
      const link=el('a');
      link.href=URL.createObjectURL(file);
      link.download='Postie-'+entry.day.date+'-'+clock(new Date(entry.started)).replace(':','')+'.geojson';
      const parent=document.querySelector('dialog[open]') || app;
      parent.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    } catch(err) {close();toast(faultMessage(err));}
  }
  function confirmRemoval(entry) {
    text('removeText',pretty(entry.day.date,true)+' · '+entry.count+' GPS points will be removed from this browser. This cannot be undone.');
    dialog('removeDialog');
    $('confirmRemove').onclick=async()=>{
      try{
        await db.remove(entry.id);
        if(reviewing?.id===entry.id)endReview();
        historyList();
      }catch(err){close();toast(faultMessage(err));}
    };
  }
  async function historyList(){
    if(!db){toast('Allow site storage and refresh to use Saved walks.');return;}
    try{
      const list=await db.list(),container=$('walks');container.replaceChildren();
      if(!list.length)container.append(el('p','secondary','No saved walks yet. Finish a walk with GPS points to see it here.'));
      for(const entry of list){
        const block=el('div','pastWalk');
        const heading=el('b','',pretty(entry.day.date,true)+' · '+clock(new Date(entry.started))+' – '+clock(new Date(entry.ended)));
        const subtitle=el('p','',pointsLabel(entry)+' · '+gapsLabel(entry)+' · '+duration(entry.ended-entry.started));
        const buttons=el('div','actions');
        const view=btn('primary','View walk',()=>viewWalk(entry));
        const save=btn('outline','Export',()=>exportWalk(entry));save.prepend(icon('download'));
        const remove=btn('icon','',()=>confirmRemoval(entry));remove.append(icon('trash'));remove.setAttribute('aria-label','Delete walk from '+pretty(entry.day.date,true));
        buttons.append(view,save,remove);block.append(heading,subtitle,buttons);container.append(block);
      }
      dialog('historyDialog');
    }catch(err){toast(faultMessage(err));}
  }
  $('history').onclick=historyList;
  // A standalone demonstration may specify one labelled example. Open
  // in preview mode before any permission prompt or automatic GPS watch.
  const example=!location.hash&&document.body.dataset.preview;
  const [exampleId,exampleNumber]=example?example.split('/'):['',''];
  const row=lookup(exampleId);
  const sample=row&&isNumber(exampleNumber)&&router?.destination(row,exampleNumber);
  updateWork();
  if(sample){
    if(navigator.onLine)mode(true,false);
    beginGuide(sample,exampleNumber+' '+row.name,'R');
  }else viewFromHash();
  WalkStore.open().then(async store=>{
    db=store;
    await restore();
  }).catch(()=>{
    db=null;
    notice('Walk storage unavailable. Allow site data to save a route. You can still browse the maps.');
  });
  text('offlineStatus','The Google map needs a connection. Postie calculates directions on this device.');
  if('serviceWorker' in navigator && location.protocol!=='file:') {
    navigator.serviceWorker.register('./postie-sw.js',{scope:'./',updateViaCache:'none'})
      .then(()=>navigator.serviceWorker.ready).then(()=>{
        text('offlineStatus','Sorting, Frame order and Postie guidance work offline in this browser. You can add Postie to your Galaxy home screen.');
      }).catch(()=>{});
  }
})();
