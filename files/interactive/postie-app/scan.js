/* Scan & Plan shares the app's catalogue, route graph and live walking
   guidance. A batch lives in this tab only. No upload, telemetry or storage. */
'use strict';
window.initScan=function({catalogue,navIsNamed,destinations,sections,router,icon,el,btn,show,text,
    dialog,close,toast,toggle,scanOrigin,openScan,navigate,stopBatch,active}){
  const $=id=>document.getElementById(id);
  const core=window.PostieScan,reader=window.PostieReader();
  const streets=[...catalogue.keys()].sort((a,b)=>a.localeCompare(b,'en-GB'));
  const content=$('scanContent');
  const workspace=document.querySelector('.scanWorkspace');
  const photos=[],items=[],urls=new Set(),readings=new Map();
  let page='Batch',serial=0,photoSerial=0,operation=0,busy='',plan=null,focus=0;
  let editing=null,draft=null,selection=null,ask=null,idle=null;
  const plural=(v,word)=>v+' '+word+(v===1?'':'s');
  const number=s=>String(s).padStart(2,'0');
  const label=a=>'P'+number(a.id);
  const photoName=p=>'Photo '+p.id;
  const where=a=>a.photo?photoName(a.photo)+' · Label '+a.tag:'Manual entry';
  const primary=()=>items.filter(i=>i.state==='confirmed');
  const pending=()=>items.filter(i=>i.state==='pending');
  const findItem=id=>items.find(a=>a.id===Number(id));
  const real=a=>a.state==='repeat'?findItem(a.parent)||a:a;
  const title=a=>core.address(real(a))||'Address unreadable';
  const countState=state=>items.filter(a=>a.state===state).length;
  const distance=d=>d>=1000?(d/1000).toFixed(2)+' km':Math.round(d)+' m';
  const scrollTop=()=>{$('scanView').scrollTop=0;workspace.scrollTop=0;document.querySelector('.scanSetup').scrollTop=0;};
  function warn(msg=''){text('scanAlert',msg);show('scanAlert',!!msg);}
  function invalidate(){
    if(plan)stopBatch();
    plan=null;focus=0;
  }
  function setBusy(mode){
    busy=mode;
    show('scanBusy',!!mode);
    for(const id of ['scanUpload','scanSnap','scanManual','scanClear','scanExample','scanOrigin','scanLoop',
      'scanBatchTab','scanReviewTab','scanPlanTab'])$(id).disabled=!!mode;
    content.inert=!!mode;
    if(!mode){
      text('scanProgressText','');
      clearTimeout(idle);
      idle=setTimeout(()=>reader.stop(),90000);
    }else{
      warn();clearTimeout(idle);
      $('scanProgress').removeAttribute('value');
      text('scanBusyTitle',mode==='photos'?'Reading photos':'Planning walk');
    }
  }
  function button(cls,txt,action,symbol){
    const b=btn(cls,txt,action);
    if(symbol)b.prepend(icon(symbol));
    return b;
  }
  function image(src,alt){
    const img=el('img');img.alt=alt;
    if(src)img.src=src;
    return img;
  }
  function banner(title,note){
    const box=el('div','scanBlock');
    box.append(el('strong','',title),el('p','scanFine',note));return box;
  }
  function heading(txt,action){
    const row=el('div','scanHeading');row.append(el('h2','',txt));if(action)row.append(action);return row;
  }
  function go(to){
    if(busy)return;
    page=to;warn();render();scrollTop();
  }
  function render(){
    const review=pending().length,parcels=primary(),stops=core.stops(items);
    const aside=countState('aside'),repeat=countState('repeat');
    const complete=parcels.filter(p=>p.delivered).length;
    const empty=!items.length&&!photos.length;
    $('scanView').dataset.page=page;
    for(const key of ['Batch','Review','Plan'])toggle('scan'+key+'Tab',page===key);
    text('scanPhotoCount',photos.length);text('scanCount',review);text('scanStopCount',stops.length);
    $('scanCount').classList.toggle('scanNeeds',review>0);
    show('scanClear',!empty);show('scanWelcome',empty&&page==='Batch');
    show('scanAddPanel',page!=='Plan');
    show('scanContent',!empty||page!=='Batch');
    show('scanWalkSettings',page==='Plan'&&!!stops.length&&!review&&!plan);
    show('scanSummary',!empty);
    const summary=$('scanSummary');summary.replaceChildren();
    const stats=el('strong','',plural(parcels.length,'parcel')+' · '+plural(stops.length,'stop')+(complete?' left':''));
    const detail=[review?review+' to check':'',repeat?plural(repeat,'repeat'):'',aside?aside+' set aside':'',
      complete?complete+' delivered':''].filter(Boolean);
    summary.append(stats);
    if(detail.length)summary.append(el('span','',detail.join(' · ')));
    const next=$('scanNext');
    next.hidden=!!busy||empty;
    if(review){
      next.textContent='Review '+plural(review,'label');
      next.onclick=()=>{go('Review');edit(firstPending());};
    }else if(page!=='Plan'){
      next.textContent=stops.length?'Plan walking route':'Review batch';
      next.onclick=()=>go(stops.length?'Plan':'Review');
      if(page==='Review'&&!stops.length)next.hidden=true;
    }else if(!stops.length&&!plan){
      next.textContent='Add photos or addresses';next.onclick=()=>go('Batch');
    }else if(!plan){
      next.textContent='Optimise walking route';next.onclick=optimise;
    }else{
      const first=firstLeg();
      next.textContent=first<0?'Review deliveries':plan.legs[first].returning?'Return to start':complete?'Continue walk':'Start walk';
      next.onclick=()=>first<0?go('Review'):startLeg(first);
    }
    content.replaceChildren();
    if(empty&&page==='Batch')return;
    if(page==='Batch')photoList();
    if(page==='Review')reviewList();
    if(page==='Plan')walkList(stops,review,aside);
  }

  // Each photo has a separate list of observations. Linked views always
  // point to a physical parcel ID, never to an address string or a row index.
  function photoList(){
    content.append(heading('Batch photos'));
    if(!photos.length){
      content.append(banner('Manual batch','Your hand-entered addresses are under Review. You can add photos at any time.'));return;
    }
    content.append(el('p','scanFine','Check every parcel has a box. Tap a box to review it, or select a missed label.'));
    const grid=el('div','scanPhotoGrid');
    const byPhoto=new Map(photos.map(p=>[p,[]]));
    for(const a of items)byPhoto.get(a.photo)?.push(a);
    for(const p of photos){
      const card=el('article','scanPhoto'),linked=byPhoto.get(p);
      const cap=el('div','scanHeading');
      cap.append(el('strong','',photoName(p)),el('small','',plural(linked.length,'label')));
      card.append(cap);
      if(p.src){
        const frame=el('div','scanPicture');
        const thumb=image(p.thumb||p.src,photoName(p));
        thumb.loading='lazy';thumb.width=p.width;thumb.height=p.height;
        frame.append(thumb);
        for(const a of linked){
          if(!a.box)continue;
          const mark=btn('scanBox','',()=>edit(a)),r=a.box;
          mark.dataset.tag=a.tag;
          mark.dataset.state=a.state;
          mark.setAttribute('aria-label','Review '+where(a));
          Object.assign(mark.style,{left:100*r.x/p.width+'%',top:100*r.y/p.height+'%',width:100*r.w/p.width+'%',height:100*r.h/p.height+'%'});
          frame.append(mark);
        }
        card.append(frame);
      }
      if(p.warning)card.append(el('p','warn',p.warning));
      if(p.copyOf)card.append(el('p','scanFine','Same file as Photo '+p.copyOf+'. Review each parcel separately.'));
      if(p.src)card.append(button('outline wide','Select a label',()=>openImage(p), 'scan'));
      else card.append(button('outline wide','Enter by hand',()=>edit(manual(p)),'plus'));
      grid.append(card);
    }
    content.append(grid);
  }
  function reviewList(){
    content.append(heading('Delivery labels'));
    if(!items.length){content.append(banner('No addresses yet','Add a photo or enter a delivery by hand.'));return;}
    if(photos.length){
      const verify=button('outline wide','Check '+plural(photos.length,'photo')+' for missed labels',()=>go('Batch'),'scan');
      verify.id='scanRecheck';
      content.append(verify);
    }
    const list=el('div','scanCards');
    const partners=new Map();
    for(const a of items)if(a.parent)partners.set(a.parent,(partners.get(a.parent)||0)+1);
    for(const a of [...pending(),...items.filter(i=>i.state!=='pending')]){
      const row=btn('scanItem','',()=>edit(a));row.dataset.state=a.state;
      if(a.crop){const thumb=image(a.crop,where(a));thumb.loading='lazy';row.append(thumb);}
      else row.append(icon('pin'));
      const info=el('div','scanInfo'),status=a.delivered?'Delivered':a.state==='repeat'?'Repeat of '+label(real(a)):
        a.state==='aside'?'Set aside':a.state==='pending'?'Check label':label(a)+' · Confirmed';
      info.append(el('small','',status+' · '+where(a)),el('strong','',title(a)));
      if(real(a).post)info.append(el('span','',real(a).post));
      if(a.state==='pending'&&a.note)info.append(el('span','',a.note));
      if(partners.has(a.id))info.append(el('span','',plural(partners.get(a.id),'linked view')));
      row.append(info,icon('right'));list.append(row);
    }
    content.append(list);
    if(countState('aside'))content.append(el('p','scanFine','Set-aside items are excluded from the route. Tap one to correct it.'));
  }

  // Decode one input at a time. Retain a bounded JPEG preview for rechecking,
  // never an upload destination or a persistent copy of the EXIF metadata.
  function canvas(w,h){
    const c=el('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;
  }
  function context(c){
    const g=c.getContext('2d',{alpha:false,willReadFrequently:true});
    g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    g.imageSmoothingQuality='high';return g;
  }
  async function decode(file){
    if(file instanceof HTMLCanvasElement)return file;
    if(!file||!file.size||file.type==='image/svg+xml')throw Error('Image unavailable');
    let img,url;
    try{
      try{img=await createImageBitmap(file,{imageOrientation:'from-image'});}
      catch{
        url=URL.createObjectURL(file);img=image(url,'');await img.decode();
      }
      const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
      if(!w||!h)throw Error('Empty image');
      const scale=Math.min(1,2304/Math.max(w,h));
      const c=canvas(w*scale,h*scale);context(c).drawImage(img,0,0,c.width,c.height);
      return c;
    }finally{img?.close?.();if(url)URL.revokeObjectURL(url);}
  }
  function photoURL(c){
    return new Promise((resolve,reject)=>c.toBlob(blob=>{
      if(!blob){reject(Error('Could not retain photo'));return;}
      resolve(URL.createObjectURL(blob));
    },'image/jpeg',.9));
  }
  // A repeated upload can reuse its original OCR suggestions, never the
  // person's corrections or decisions. Skip this optimisation if memory
  // would be needed for a very large file or the digest API is unavailable.
  async function photoKey(file){
    if(!(file instanceof Blob)||!file.size||file.size>20*1024*1024||!globalThis.crypto?.subtle)return '';
    try{
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      return Array.from(new Uint8Array(bytes)).join('.');
    }catch{return '';}
  }
  function patch(c,box,turn=0){
    const w=turn%2?box.h:box.w,h=turn%2?box.w:box.h;
    const scale=Math.min(1,800/w,500/h),mini=canvas(w*scale,h*scale),g0=context(mini);
    g0.translate(mini.width/2,mini.height/2);g0.rotate(-turn*Math.PI/2);
    g0.drawImage(c,box.x,box.y,box.w,box.h,-box.w*scale/2,-box.h*scale/2,box.w*scale,box.h*scale);
    const small=canvas(17,12),g=context(small);
    g.drawImage(mini,0,0,17,12);
    const px=g.getImageData(0,0,17,12).data;
    let sig='',changes=0;
    for(let y=0;y<12;y++)for(let x=0;x<16;x++){
      const i=4*(17*y+x),diff=px[i]-px[i+4];
      if(Math.abs(diff)>9)changes++;
      sig+=diff>9?'1':diff< -9?'2':'0';
    }
    return {crop:mini.toDataURL('image/jpeg',.92),signature:changes>=16?sig:''};
  }
  function manual(photo=null){
    return {id:0,photo,street:'',number:'',post:'',flat:'',reference:'',state:'pending',note:''};
  }
  function register(a){
    if(a.id)return;
    a.id=++serial;
    if(a.photo)a.tag=++a.photo.tags;
    items.push(a);
  }
  function locate(a){
    if(!a.street||!destinations.has(a.street))return null;
    const value=navIsNamed(a.street)?a.street:a.number;
    const row=destinations.get(a.street).find(r=>r.numbers.includes(value));
    return row?{row,value}:null;
  }
  function firstPending(){return pending().find(a=>!locate(a))||pending()[0];}
  function promptReview(){
    if(!ask||!active()||busy||document.querySelector('dialog[open]'))return;
    const next=ask;ask=null;
    if(next.state==='pending')edit(next);
  }
  async function readPhoto(c,p,job,update,region=null){
    let result;
    try{
      const ctx=c.getContext('2d');
      result=await reader.read(ctx.getImageData(0,0,c.width,c.height),s=>{if(job===operation)update(s);});
    }catch(e){
      if(job!==operation)return [];
      console.warn('Postie reader unavailable',e.message);
      result={lines:[],warning:'The reader could not run. Enter the address by hand or try a smaller photo.'};
    }
    if(job!==operation)return [];
    const found=core.labels(result.lines,c.width,c.height,streets,result.references);
    const detected=[];
    for(const row of found){
      const a={...manual(p),...row,...patch(c,row.box,row.turn)};
      if(region)a.box=originalBox(row.box,region);
      if(!locate(a)&&a.street)a.note='Check the house number against the catalogue.';
      if(!result.lines.length)a.note='No readable address. Enter it by hand or select a clearer area.';
      detected.push(a);
    }
    if(result.warning)p.warning=result.warning;
    return detected;
  }
  async function addFiles(files){
    if(!files.length||busy)return;
    const job=++operation;
    invalidate();go('Batch');setBusy('photos');render();scrollTop();
    const added=[];
    for(let i=0;i<files.length;i++){
      const p={id:++photoSerial,tags:0};
      const progress=s=>text('scanProgressText',s);
      text('scanBusyTitle','Photo '+(i+1)+' of '+files.length);
      $('scanProgress').max=files.length;$('scanProgress').value=i;
      progress('Opening photo…');
      let c,url,group;
      try{
        const key=await photoKey(files[i]);
        if(job!==operation)return;
        const cached=readings.get(key);
        if(cached){
          Object.assign(p,cached.photo);
          group=cached.rows.map(a=>({...a,photo:p,box:{...a.box}}));
        }else{
          c=await decode(files[i]);if(job!==operation)return;
          p.width=c.width;p.height=c.height;
          const factor=Math.min(1,840/Math.max(c.width,c.height));
          const thumb=canvas(c.width*factor,c.height*factor);
          context(thumb).drawImage(c,0,0,thumb.width,thumb.height);
          p.thumb=thumb.toDataURL('image/jpeg',.82);
          url=await photoURL(c);p.src=url;
          if(job!==operation){URL.revokeObjectURL(url);return;}
          group=await readPhoto(c,p,job,progress);
          if(job===operation&&key&&group.length&&!p.warning){
            readings.set(key,{photo:{copyOf:p.id,width:p.width,height:p.height,thumb:p.thumb,src:p.src},
              rows:group.map(a=>({...a,photo:null,box:{...a.box}}))});
          }
        }
      }catch(e){
        p.warning='This photo could not be read. Try JPEG or PNG, or enter each address by hand.';
        group=[{...manual(p),note:p.warning}];
      }finally{if(c){c.width=c.height=1;}}
      if(job!==operation){if(url)URL.revokeObjectURL(url);return;}
      if(url)urls.add(url);
      photos.push(p);
      for(const a of group){register(a);added.push(a);}
      text('scanPhotoCount',photos.length);text('scanCount',pending().length);
    }
    setBusy('');render();scrollTop();
    ask=added.find(a=>!locate(a))||added[0];promptReview();
  }
  // Purely synthetic sample. Uses the same pixels, worker and review code
  // as uploaded photos. The second photo includes the same Foxley parcel.
  function examples(){
    function scene(second){
      const c=canvas(1240,550),g=context(c);
      g.fillStyle='#bd9670';g.fillRect(0,0,1240,550);
      for(const [k,title,post] of [[0,'5 Foxley Close','IG10 2AB'],[1,second?'20 Sandford Avenue':'151B Willingale Road',second?'IG10 2EF':'IG10 2CD']]){
        g.save();g.translate(318+k*608,270);g.rotate(second ? .035 : -.03);
        g.fillStyle=k===0?'#e6bd8e':'#d4ac7f';g.fillRect(-296,-236,592,478);
        g.fillStyle='#c2915c';g.fillRect(-25,-236,50,478);
        g.fillStyle='#fff';g.fillRect(-263,-103,526,206);
        g.fillStyle='#10284a';g.font='bold 43px Arial';g.fillText(title,-236,-9,475);g.fillText(post,-236,61);
        g.restore();
      }
      return c;
    }
    addFiles([scene(false),scene(true)]);
  }

  // Rotate selections for reading without losing the box's location in
  // the original photo. Dragging is optional, the whole image works too.
  function originalBox(r,region){
    const {x,y,w,h,turn}=region;
    if(turn===1)return {x:x+r.y,y:y+h-r.x-r.w,w:r.h,h:r.w};
    if(turn===2)return {x:x+w-r.x-r.w,y:y+h-r.y-r.h,w:r.w,h:r.h};
    if(turn===3)return {x:x+w-r.y-r.h,y:y+r.x,w:r.h,h:r.w};
    return {x:x+r.x,y:y+r.y,w:r.w,h:r.h};
  }
  function showBox(){
    const s=selection,p=s.photo,r=s.rect;
    Object.assign($('scanMark').style,{left:100*r.x/p.width+'%',top:100*r.y/p.height+'%',width:100*r.w/p.width+'%',height:100*r.h/p.height+'%'});
    text('scanRotate',s.turn?'Rotation '+s.turn*90+'°':'Rotate 90°');
  }
  function openImage(p,item=null){
    if(!p?.src)return;
    selection={photo:p,item,rect:item?.box||{x:0,y:0,w:p.width,h:p.height},turn:0};
    text('scanImageTitle',item?'Check '+where(item):'Select a label');
    text('scanImageHint','Drag a rectangle around the delivery address. Rotate the reading direction if needed. '+
      (item?'This checks the selected label.':'This adds a new observation.'));
    $('scanOriginal').src=p.src;
    showBox();dialog('scanImage');
  }
  const surface=$('scanSurface');
  const point=e=>{
    const b=surface.getBoundingClientRect(),p=selection.photo;
    return {x:Math.max(0,Math.min(p.width,Math.round((e.clientX-b.left)*p.width/b.width))),
      y:Math.max(0,Math.min(p.height,Math.round((e.clientY-b.top)*p.height/b.height)))};
  };
  surface.onpointerdown=e=>{
    if(!e.isPrimary||!selection)return;
    surface.setPointerCapture(e.pointerId);selection.start=point(e);
  };
  surface.onpointermove=e=>{
    if(!e.isPrimary||!selection?.start)return;
    const a=selection.start,b=point(e);
    const w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
    if(w<12||h<10)return;
    selection.rect={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w,h};showBox();
  };
  surface.onpointerup=surface.onpointercancel=()=>{if(selection)selection.start=null;};
  $('scanRotate').onclick=()=>{selection.turn=(selection.turn+1)%4;showBox();};
  async function readSelection(byHand){
    if(!selection||busy)return;
    const {photo:p,item,rect,turn}=selection;
    const {x,y,w,h}=rect,job=++operation;
    close();setBusy('photos');text('scanProgressText','Opening selection…');
    let data;
    try{
      const img=image(p.src,'');await img.decode();
      if(job!==operation)return;
      const c=canvas(turn%2?h:w,turn%2?w:h),g=context(c);
      g.translate(c.width/2,c.height/2);g.rotate(turn*Math.PI/2);
      g.drawImage(img,x,y,w,h,-w/2,-h/2,w,h);
      if(byHand){
        data={...manual(p),...item,...patch(c,{x:0,y:0,w:c.width,h:c.height}),box:rect};
      }else{
        const group=await readPhoto(c,p,job,s=>text('scanProgressText',s),{...rect,turn});
        if(job!==operation)return;
        if(item&&group.length!==1){
          data={...item,note:'Several areas found. Select one address or correct the fields below.'};
        }else if(item)data={...item,...group[0],id:item.id,tag:item.tag,state:item.state,parent:item.parent,delivered:item.delivered};
        else{
          for(const a of group)register(a);
          invalidate();data=group.find(a=>!locate(a))||group[0];
        }
      }
    }catch{
      data={...manual(p),...item,note:'Cannot read this area. Enter by hand.'};
    }
    if(job!==operation)return;
    setBusy('');render();
    // Keep the canonical item's identity while the proposed crop is reviewed.
    edit(item||data,data);
  }
  $('scanReadCrop').onclick=()=>readSelection(false);
  $('scanManualCrop').onclick=()=>readSelection(true);

  for(const s of streets)$('scanStreet').add(new Option(s,s));
  $('scanStreet').add(new Option('Other street · set aside','other'));
  function fields(){
    const value=$('scanStreet').value;
    const street=value==='other'?$('scanUnlisted').value.trim():value;
    return {...draft,street,number:value&&value!=='other'&&navIsNamed(value)?'':core.normal($('scanNumber').value).replace(/\s+/g,''),
      flat:core.normal($('scanFlat').value),post:core.normal($('scanPost').value),reference:core.normal($('scanRef').value)};
  }
  function hint(){
    const a=fields(),match=locate(a);
    const numbers=catalogue.get(a.street);
    const description=match?match.row.id+' · '+(match.row.id[0]==='R'?'Rookwood':'Hanson')+' frame · Estimated approach':
      !a.street?'Choose a street or named stop.':!numbers?'Outside the Debden catalogue. Set aside to check separately.':
      !a.number?'Choose or type a house number, including any suffix.':'This number is outside the visible frame labels. Check it or set aside.';
    text('scanMatch',description+(a.post?' · Postcode unverified':''));
    show('scanError',false);
  }
  function streetChanged(){
    const name=$('scanStreet').value;
    const named=name&&name!=='other'&&navIsNamed(name);
    show('scanNumberField',!named);
    show('scanUnlistedField',name==='other');
    const numbers=$('scanNumbers');numbers.replaceChildren();
    if(!named)for(const n of catalogue.get(name)||[])numbers.append(new Option(n,n));
    hint();
  }
  function edit(a,proposal=a){
    if(!a||busy)return;
    editing=a;
    draft={...proposal};
    if(a.state==='repeat'&&a===proposal){
      const b=real(a);
      Object.assign(draft,{street:b.street,number:b.number,post:b.post,flat:b.flat,reference:b.reference});
    }
    const unknown=!locate(draft);
    text('scanEditTitle',!draft.crop&&!draft.id?'Enter address by hand':unknown?'Enter or correct address':'Check address');
    text('scanWhere',a.tag?where(a):a.photo?photoName(a.photo)+' · New label':'Manual entry');
    const hasPhoto=!!(draft.crop&&draft.photo?.src);
    show('scanExpand',hasPhoto);
    if(hasPhoto)$('scanPatch').src=draft.crop;else $('scanPatch').removeAttribute('src');
    $('scanExpand').onclick=()=>openImage(draft.photo,a);
    text('scanPp',draft.pp||'No reading');text('scanTr',draft.tr||'No reading');
    show('scanEvidence',!!(draft.pp||draft.tr));$('scanEvidence').open=false;
    const detail=a.state==='repeat'?'Linked to '+label(real(a))+'. Confirm as a separate parcel to undo.':
      a.delivered?'Delivered. Reopen this parcel to change its details.':
      draft.note||(!draft.id?'Enter the delivery address.':'Compare the destination with the label. Check numbers, flats and suffixes.');
    text('scanEditHint',detail);
    $('scanStreet').value=catalogue.has(draft.street)?draft.street:draft.street?'other':'';
    $('scanUnlisted').value=$('scanStreet').value==='other'?draft.street:'';
    $('scanNumber').value=draft.number;
    $('scanFlat').value=draft.flat||'';$('scanRef').value=draft.reference||'';
    $('scanPost').value=draft.post||'';$('scanExtra').open=!!(draft.reference||draft.flat);
    streetChanged();
    text('scanSave',a.delivered?'Reopen parcel':a.state==='repeat'?'Keep as a separate parcel':a.state==='confirmed'?'Save correction':'Confirm address');
    show('scanAside',!a.delivered&&a.state!=='aside');
    show('scanLink',!a.delivered&&primary().some(b=>b!==a));
    for(const f of $('scanForm').querySelectorAll('input,select'))f.disabled=!!a.delivered;
    dialog('scanEdit');
  }
  $('scanStreet').onchange=streetChanged;
  for(const id of ['scanNumber','scanUnlisted','scanPost','scanFlat'])$(id).oninput=hint;
  function reject(msg){
    text('scanError',msg);show('scanError');$('scanError').scrollIntoView({block:'nearest'});
  }
  function finishEdit(a,state,parent=null){
    const original=editing;
    const added=!original.id||original.state==='pending';
    if(state!=='confirmed'){
      for(const b of items.filter(b=>b.parent===original.id)){
        b.parent=null;b.state='pending';b.note='The original parcel changed. Check this view again.';
      }
    }
    invalidate();
    Object.assign(original,a,{id:original.id,state,parent,delivered:false,note:''});
    register(original);
    close();editing=draft=null;
    page='Review';render();scrollTop();
    if(added&&pending().length)edit(firstPending());
  }
  function compareWith(a,auto){
    const options=primary().filter(b=>b!==editing).map(b=>({b,match:core.compare(a,b)}))
      .sort((a,b)=>(b.match?.rank||0)-(a.match?.rank||0));
    if(!options.length||(auto&&!options[0].match))return false;
    draft=a;
    $('scanOther').replaceChildren(...options.map(({b})=>new Option(label(b)+' · '+title(b),b.id)));
    if(editing.parent)$('scanOther').value=String(editing.parent);
    show('scanSeparate',auto);
    toggle('scanContext',false);
    updateComparison();
    dialog('scanCompare');return true;
  }
  function updateComparison(){
    const b=findItem($('scanOther').value);
    const match=core.compare(draft,b);
    const conflict=draft.street&&(core.key(draft)!==core.key(b)||draft.post&&b.post&&core.compact(draft.post)!==core.compact(b.post));
    text('scanWhy',(match?.reason||'Compare the two views')+'. '+(conflict?
      'Addresses differ. Check both labels before linking.':'Two different parcels can share the same address.'));
    const whole=$('scanContext').getAttribute('aria-pressed')==='true';
    show('scanContext',!!(draft.photo?.src||b.photo?.src));
    text('scanContext',whole?'Compare label crops':'Compare whole photos');
    const sides=$('scanComparePhotos');sides.replaceChildren();
    for(const a of [draft,b]){
      const side=el('div','scanCompareSide');
      const description=a===draft?'This label':label(b);
      side.append(el('b','',description));
      if(whole&&a.photo?.src){
        const frame=el('div','scanPicture');
        frame.append(image(a.photo.thumb||a.photo.src,photoName(a.photo)));
        if(a.box){
          const mark=el('i','scanContextBox'),r=a.box;
          Object.assign(mark.style,{left:100*r.x/a.photo.width+'%',top:100*r.y/a.photo.height+'%',width:100*r.w/a.photo.width+'%',height:100*r.h/a.photo.height+'%'});
          frame.append(mark);
        }
        side.append(frame);
      }else if(a.crop)side.append(image(a.crop,description));else side.append(el('small','','Manual entry'));
      side.append(el('strong','',core.address(a)||'Unreadable'));
      if(a.post)side.append(el('small','',a.post));
      if(a.reference)side.append(el('span','','Ref '+a.reference));
      if(a.tag)side.append(el('small','',where(a)));
      sides.append(side);
    }
    text('scanCompareHelp','Link only if both photos show the same physical item. Linking keeps '+label(b)+' and its confirmed address.');
  }
  $('scanOther').onchange=updateComparison;
  $('scanContext').onclick=()=>{
    toggle('scanContext',$('scanContext').getAttribute('aria-pressed')!=='true');
    updateComparison();
  };
  $('scanLink').onclick=()=>compareWith(fields(),false);
  $('scanBackEdit').onclick=()=>edit(editing,draft);
  $('scanSeparate').onclick=()=>finishEdit(draft,'confirmed');
  $('scanRepeat').onclick=()=>finishEdit(draft,'repeat',Number($('scanOther').value));
  $('scanAside').onclick=()=>finishEdit(fields(),'aside');
  $('scanForm').onsubmit=e=>{
    e.preventDefault();
    if(editing.delivered){finishEdit(editing,'confirmed');return;}
    const a=fields();
    if(!a.street)return reject('Choose a street, or use Other street to set this address aside.');
    if(!locate(a))return reject('Choose a number from the catalogue or set this label aside. No walking position is available for it.');
    if(a.post){
      a.post=core.postcode(a.post);
      if(!a.post)return reject('Check the UK postcode or leave it blank if unreadable.');
    }
    if(editing.state==='repeat'||!compareWith(a,true))finishEdit(a,'confirmed');
  };

  // The overview uses the same footpath vertices and metre grid as live
  // walking guidance. Stop markers denote approximate approaches.
  function previewTour(){
    const ns='http://www.w3.org/2000/svg';
    function svg(tag,props,parent){
      const node=document.createElementNS(ns,tag);
      for(const [k,v] of Object.entries(props))node.setAttribute(k,v);
      if(parent)parent.append(node);
      return node;
    }
    const all=plan.legs.flatMap(l=>l.points);
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const p of all){
      x0=Math.min(x0,p.x);y0=Math.min(y0,p.y);x1=Math.max(x1,p.x);y1=Math.max(y1,p.y);
    }
    const w=Math.max(180,(x1-x0)*1.2,(y1-y0)*1.78),h=w*.675;
    const x=(x0+x1-w)/2,y=(y0+y1-h)/2,b=w/340;
    const map=svg('svg',{viewBox:[x,y,w,h].join(' '),class:'scanMap',role:'img',
      'aria-label':'Walking route with '+plural(plan.order.length,'stop')+'. The highlighted leg is shown below.'});
    const net=window.PostieNetwork;
    const path=(points,props)=>svg('path',{d:points,fill:'none','stroke-linecap':'round','stroke-linejoin':'round',...props},map);
    let roads='',paths='';
    for(const [from,to,way] of net.edges){
      const u=net.vertices[from],v=net.vertices[to];
      const segment='M'+u.join(',')+'L'+v.join(',');
      if(net.ways[way][1]==='path')paths+=segment;else roads+=segment;
    }
    path(roads,{stroke:'#c2d4ce','stroke-width':b*5});
    path(roads,{stroke:'#fff','stroke-width':b*3.5});
    path(paths,{stroke:'#a4bdb6','stroke-width':b*1.1,'stroke-dasharray':b*2.2+' '+b*2.2});
    const draw=leg=>'M'+leg.points.map(p=>p.x+','+p.y).join('L');
    const trace=plan.legs.map(draw).join('');
    path(trace,{stroke:'#fff','stroke-width':b*6});
    path(trace,{stroke:'#108579','stroke-width':b*3.6});
    path(draw(plan.legs[focus]),{stroke:'#155dda','stroke-width':b*4.4});
    const marker=(p,s,col)=>{
      svg('circle',{cx:p.x,cy:p.y,r:b*9,fill:col,stroke:'#fff','stroke-width':b*1.6},map);
      svg('text',{x:p.x,y:p.y+b*3.4,fill:'white','font-weight':'bold','font-size':b*(s.length>2?7:10),'text-anchor':'middle'},map).textContent=s;
    };
    for(let i=0;i<plan.legs.length;i++){
      const leg=plan.legs[i];
      if(leg.returning||i===focus)continue;
      if(plan.order.length>24)svg('circle',{cx:leg.choice.end.x,cy:leg.choice.end.y,r:b*2.5,fill:'#084f4d'},map);
      else marker(leg.choice.end,String(i+1),leg.done?'#637578':'#075c59');
    }
    marker(plan.start,'S','#17393e');
    const current=plan.legs[focus];
    if(!current.returning)marker(current.choice.end,String(focus+1),'#155dda');
    const fig=el('figure','scanOverview');
    const note=el('figcaption','');
    note.append(el('strong','',current.returning?'Return to start':(focus+1)+'. '+current.title),el('span','',distance(current.metres)+' leg'));
    const attribution=el('a','scanAttribution','© OpenStreetMap contributors');
    attribution.href='https://www.openstreetmap.org/copyright';attribution.rel='noopener noreferrer';attribution.target='_blank';
    fig.append(map,attribution,note);return fig;
  }
  function walkList(stops,unverified,aside){
    if(unverified){
      content.append(banner('Check the batch first',plural(unverified,'label')+' still to review. Confirm each delivery or set it aside before planning.'));return;
    }
    if(!stops.length&&!plan){
      content.append(banner(primary().length?'All confirmed parcels delivered':'No stops yet',
        'Use Photos or Review to add a delivery.'+(aside?' Check any items set aside separately.':'')));return;
    }
    const head=heading(plan?'Your walk':'Ready to plan',plan?btn('textButton','Change start or replan',()=>{invalidate();go('Plan');}):null);
    content.append(head);
    if(aside)content.append(el('p','warn',plural(aside,'item')+' set aside and excluded from this walk.'));
    if(!plan){
      content.append(banner('Debden walking network','Choose your start and whether to return. Only confirmed parcels are included. Distances and house positions are estimates.'));
      for(const s of stops){
        const row=el('div','scanUnplanned');
        row.append(el('strong','',s.title),el('span','',s.items.map(label).join(' · ')));content.append(row);
      }
      return;
    }
    const allDone=firstLeg()<0;
    const baseline=plan.frameDistance-plan.distance;
    const card=el('div','scanDistance');
    card.append(el('strong','',distance(plan.distance)),el('span','',plan.originName+(plan.loop?' · Round trip':' · One way')));
    content.append(card);
    content.append(el('p','scanFine',(plan.exact?'Shortest mapped order':'Improved order search')+
      (baseline>.99?' · '+distance(baseline)+' shorter than frame order':' · Matches the frame distance')+'. Check entrances on arrival.'));
    if(allDone)content.append(banner('Walk complete','All planned stops are marked done.'));
    content.append(previewTour());
    const list=el('ol','scanItinerary');
    plan.legs.forEach((leg,i)=>{
      const row=el('li','scanLeg');
      const press=btn('clear scanFocus','',()=>{
        focus=i;content.querySelector('.scanOverview').replaceWith(previewTour());
        for(const child of list.children)child.classList.toggle('selected',child===row);
        content.querySelector('.scanOverview').scrollIntoView({block:'nearest'});
      });
      const data=el('span','scanInfo');
      data.append(el('strong','',leg.title),el('small','',distance(leg.metres)+(leg.returning?'':' · '+leg.items.map(label).join(' / ')+' · '+leg.choice.row.id)));
      press.append(el('b','scanOrdinal',leg.done?'✓':leg.returning?'S':String(i+1)),data);
      row.classList.toggle('selected',i===focus);
      row.classList.toggle('done',!!leg.done);
      row.append(press);
      if(leg.done)row.append(btn('textButton','Undo',()=>{leg.done=false;for(const a of leg.items)a.delivered=false;focus=i;render();}));
      else{
        const walk=button('outline icon','',()=>startLeg(i),'navigate');
        walk.setAttribute('aria-label','Navigate to '+leg.title);
        const done=button('outline icon','',()=>completeLeg(i,false),'check');
        done.setAttribute('aria-label','Mark '+leg.title+' done');
        row.append(walk,done);
      }
      list.append(row);
    });
    content.append(list,el('p','scanFine','Tap a stop to show its leg in blue. Use the arrow for directions or the tick to mark it done.'));
  }
  function firstLeg(){return plan?plan.legs.findIndex(l=>!l.done):-1;}
  async function optimise(){
    if(busy||pending().length)return;
    const stops=core.stops(items);if(!stops.length)return;
    invalidate();setBusy('walk');render();scrollTop();
    const job=++operation,originKey=$('scanOrigin').value,loop=$('scanLoop').checked;
    const progress=s=>text('scanProgressText',s);
    try{
      progress(originKey==='GPS'?'Getting your current position…':'Finding walking paths…');
      const origin=originKey==='GPS'?await scanOrigin():router.frameStart(originKey);
      if(job!==operation)return;
      for(const s of stops){
        const place=locate(s);
        if(!place)throw Error('Check the address for '+s.title+'.');
        const {row,value}=place;
        s.choice=router.destination(row,value);
        if(!s.choice)throw Error('No walking approach for '+s.title+'. Check the label.');
        s.rank=sections.indexOf(row)*1000+row.numbers.indexOf(value);
      }
      const result=await PostieTour.plan({router,stops,origin,loop,progress,cancelled:()=>job!==operation});
      if(job!==operation||!result)return;
      result.originName=originKey==='GPS'?'GPS start':originKey==='H'?'Hanson':'Rookwood';
      plan=result;
    }catch(e){if(job===operation)warn(e.message);}
    finally{if(job===operation){setBusy('');render();scrollTop();}}
  }
  function startLeg(i){
    const leg=plan?.legs[i];if(!leg||leg.done)return;
    focus=i;
    navigate({...leg.choice,batch:leg},leg.title);
  }
  function completeLeg(i,follow){
    const leg=plan?.legs[i];if(!leg)return;
    leg.done=true;
    for(const a of leg.items)a.delivered=true;
    const next=firstLeg();
    if(next>=0)focus=next;
    render();
    if(follow&&next>=0)startLeg(next);
    else{
      stopBatch();
      if(follow){openScan();go('Plan');toast('Walk complete');}
    }
  }
  function syncGuide(guide){
    const leg=guide?.choice.batch;
    const i=leg&&plan?plan.legs.indexOf(leg):-1;
    show('scanInGuide',i>=0);
    if(i<0)return;
    text('scanGuideList',leg.returning?'Return · View list':'Stop '+(i+1)+' of '+plan.order.length+' · '+leg.items.map(label).join(', '));
    text('scanArrived',leg.returning?'Finish walk':'Delivered');
    $('scanArrived').disabled=!!guide.preview;
    $('scanArrived').onclick=()=>completeLeg(i,true);
    $('scanGuideList').onclick=()=>{openScan();go('Plan');};
  }
  function reset(){
    close();operation++;ask=editing=draft=selection=null;
    invalidate();reader.stop();clearTimeout(idle);
    for(const url of urls)URL.revokeObjectURL(url);
    urls.clear();readings.clear();photos.length=items.length=serial=photoSerial=0;
    $('scanForm').reset();
    for(const id of ['scanPatch','scanOriginal'])$(id).removeAttribute('src');
    for(const id of ['scanComparePhotos','scanOther','scanPp','scanTr','scanMatch','scanWhere','scanEditHint','scanError',
      'scanGuideList','scanWhy','scanCompareHelp','scanImageTitle'])$(id).replaceChildren();
    $('scanExpand').onclick=$('scanArrived').onclick=null;
    go('Batch');
  }
  $('scanClear').onclick=()=>dialog('scanResetDialog');
  $('scanReset').onclick=reset;
  $('scanCancel').onclick=()=>{
    operation++;reader.stop();setBusy('');render();
    warn('Cancelled. Completed photos are still in the batch.');
  };
  for(const [id,to] of [['scanBatchTab','Batch'],['scanReviewTab','Review'],['scanPlanTab','Plan']])$(id).onclick=()=>go(to);
  for(const id of ['scanOrigin','scanLoop'])$(id).onchange=()=>{invalidate();render();warn();};
  $('scanManual').onclick=()=>edit(manual());
  $('scanUpload').onclick=()=>$('scanFiles').click();
  $('scanSnap').onclick=()=>$('scanCamera').click();
  $('scanExample').onclick=examples;
  for(const id of ['scanFiles','scanCamera'])$(id).onchange=()=>{
    const files=Array.from($(id).files);$(id).value='';addFiles(files);
  };
  const view=$('scanView');
  view.ondragover=e=>{e.preventDefault();};
  view.ondrop=e=>{e.preventDefault();if(!busy)addFiles(Array.from(e.dataTransfer.files));};
  window.addEventListener('beforeunload',event=>{
    if(items.length||busy){event.preventDefault();event.returnValue='';}
  });
  render();
  return {syncGuide,resume(){render();promptReview();}};
};
