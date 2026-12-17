/* Geometry stays in the metre-based coordinates used by the original artwork.
   The camera and label decluttering operate in screen pixels. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const svg = $('svgmap'), canvas = svg.parentElement;
  const coord = s => (s.match(/-?(?:\d+(?:\.\d*)?|\.\d+)/g) || []).map(Number);
  const add = (parent,tag,attrs={})=>{
    const e = document.createElementNS(svg.namespaceURI,tag);
    for (const [k,v] of Object.entries(attrs)) e.setAttribute(k,v);
    parent.append(e);
    return e;
  };
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
  const XY=(x,y)=>({x,y});
  const rect=(x,y,w,h)=>({left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
  const collides=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;
  const box=(points)=>{
    const b={minX:Infinity,minY:Infinity,maxX:-Infinity,maxY:-Infinity};
    for (const p of points) {
      b.minX=Math.min(b.minX,p.x); b.minY=Math.min(b.minY,p.y);
      b.maxX=Math.max(b.maxX,p.x); b.maxY=Math.max(b.maxY,p.y);
    }
    return b;
  };
  const inside=(p,box)=>p.x>=box.left && p.x<=box.right && p.y>=box.top && p.y<=box.bottom;
  function nearest(p,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y;
    const t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);
    return dist(p,XY(a.x+t*dx,a.y+t*dy));
  }
  function create(data,tap,manual) {
    let stage='', active='', width=0,height=0,zoom=1, cx=620,cy=820,fit='area',dot=null;
    let review=false, lastFocus='',scheduled=false;
    const project=({lat,lon})=>({x:(lon-.0730)/.0172*data.w,y:(51.6621-lat)/.0141*data.h});
    const screen=p=>XY((p.x-cx)*zoom+width/2,(p.y-cy)*zoom+height/2);
    const world=p=>XY((p.x-width/2)/zoom+cx,(p.y-height/2)/zoom+cy);
    const show=(e,yes)=>e.style.display=yes?'':'none';
    const visible=r=>!stage || r.id[0]===stage;
    const layers={blue:true,arrows:true,links:true,pins:true,trace:true};
    const streets = data.route.map(r=>{
      const g=add($('routes'),'g',{'data-id':r.id,'data-frame':r.id[0]});
      add(g,'title').textContent=r.id+' · '+r.name;
      const lines=[],points=[];
      for (const d of r.path) {
        add(g,'path',{d,class:'edge'});
        add(g,'path',{d,class:'run',stroke:r.hex});
        const pairs=coord(d);
        let prev=null;
        for(let i=0;i<pairs.length;i+=2){
          const p=XY(pairs[i],pairs[i+1]);
          if (prev) lines.push([prev,p]);
          points.push(p);
          prev=p;
        }
      }
      if (r.point) {
        const p=XY(...r.point);points.push(p);lines.push([p,p]);
        add(g,'circle',{cx:p.x,cy:p.y,fill:r.hex,class:'stop'});
      }
      return {r,g,points,lines,b:box(points)};
    });
    const allLines=streets.flatMap(s=>s.lines.map(([a,b])=>({a,b,r:s.r})));
    for(const [from,to,d] of data.links) add($('links'),'path',{d,class:'conn','data-frame':from[0]});
    const arrows=[...$('directions').children].map(el=>{
      const a=coord(el.getAttribute('d'));
      return {el,p:XY(a[4],a[5])};
    });
    const ends=[...$('endpoints').children].map(el=>{
      const [x,y]=coord(el.querySelector('.leader').getAttribute('d'));
      const title=el.querySelector('title').textContent, start=title.endsWith('start');
      const fill=start?'#087354':'#892346';
      el.replaceChildren();add(el,'title').textContent=title;
      const leader=add(el,'path',{stroke:fill,class:'leader'});
      add(el,start?'circle':'rect',start?{r:5.5,fill,class:'pin'}:{x:-5,y:-5,width:10,height:10,rx:1,fill,class:'pin'});
      const tag=add(el,'g');
      const bg=add(tag,'rect',{y:-10,height:20,rx:6,fill});
      const text=add(tag,'text',{x:0,y:.5,'text-anchor':'middle','dominant-baseline':'central'});
      return {el,x,y,title,start,leader,tag,bg,text};
    });
    const labels=[...document.querySelectorAll('#names text,#neighbourNames text')].map(el=>{
      const [x,y,a]=coord(el.getAttribute('transform'));
      for (const attr of ['textLength','font-size','lengthAdjust']) el.removeAttribute(attr);
      const name=el.dataset.name,sections=streets.filter(s=>s.r.name===name);
      return {el,x,y,a,name,sections};
    });
    const track=add(svg,'g',{id:'recordedPath','pointer-events':'none'});
    svg.insertBefore(track,$('locationMarker'));
    // This map also serves as the inset beside Google My Maps. It has its own
    // camera and never assumes the cross-origin frame's zoom or centre.
    const guidance=add(svg,'g',{id:'walkingLine','pointer-events':'none'});
    svg.insertBefore(guidance,$('locationMarker'));
    const casing=add(guidance,'path',{class:'guideCasing'});
    const reference=add(guidance,'path',{class:'guideReference'});
    const line=add(guidance,'path',{class:'guideStroke'});
    const ticks=add(guidance,'g',{class:'guideTicks'});
    const origin=add(guidance,'g',{class:'guideOrigin'});
    add(origin,'circle',{r:6,fill:'#137462',stroke:'white','stroke-width':2});
    const finishFlag=add(guidance,'g',{class:'guideFinish'});
    add(finishFlag,'circle',{r:5,fill:'#c33745',stroke:'white','stroke-width':2});
    add(finishFlag,'path',{d:'M0 0V-25',stroke:'#182e3e','stroke-width':3});
    add(finishFlag,'path',{d:'M0-26H19L14-19 19-12H0Z',fill:'#c33745',stroke:'white','stroke-width':1.8});
    let guide=null;
    function setGuide(state,overview=false){
      guide=state;
      svg.classList.toggle('navigating',!!guide);
      show(guidance,!!guide);
      if(!guide){
        if(fit==='guide')fit='';
        casing.removeAttribute('d');line.removeAttribute('d');reference.removeAttribute('d');ticks.replaceChildren();
        refresh();return;
      }
      const path=points=>points?.length>1?'M'+points.map(p=>p.x+' '+p.y).join('L'):'';
      line.setAttribute('d',path(guide.points));
      reference.setAttribute('d',path(guide.reference));
      casing.setAttribute('d',path(guide.reference||guide.points));
      if(overview)fit='guide';
      if(fit==='guide')applyFit();
      refresh();
    }
    show(guidance,false);
    function drawGuide(blocked,mark,mini){
      if(!guide)return;
      const factor=(mini ? .71 : 1)/zoom;
      function badge(node,p,w,h){
        node.setAttribute('transform','translate('+p.x+' '+p.y+') scale('+factor+')');
        const q=screen(p);
        blocked.push(rect(q.x+5,q.y-10,w,h));
      }
      badge(finishFlag,guide.end,36,42);
      const markStart=(guide.preview||guide.join)&&!!guide.points.length;
      show(origin,markStart);
      if(markStart)badge(origin,guide.points[0],20,20);
      ticks.replaceChildren();
      let space=mini?23:38;
      for(let k=1;k<guide.points.length;k++){
        const a=screen(guide.points[k-1]),b=screen(guide.points[k]),len=dist(a,b);
        if(!len)continue;
        const dx=(b.x-a.x)/len,dy=(b.y-a.y)/len;
        const at=d=>XY(a.x+dx*d,a.y+dy*d);
        for(let d=0;d<=len;d+=5)mark(at(d));
        for(;space<len;space+=mini?48:63){
          const xy=at(space);
          if(!inside(xy,rect(width/2,height/2,width,height))||dist(xy,screen(guide.end))<16)continue;
          const pt=world(xy),ang=Math.atan2(dy,dx)*180/Math.PI;
          add(ticks,'path',{d:'M-2.2 -2.8L1.4 0 -2.2 2.8',
            transform:'translate('+pt.x+' '+pt.y+') rotate('+ang+') scale('+factor+')'});
        }
        space-=len;
      }
    }
    const context=document.createElement('canvas').getContext('2d');
    let trackPoints=[],chunk=null,path='',isolated=null,previous=null,trackStart=null,trackEnd=null;
    function append(p) {
      const point=project(p),xy=point.x.toFixed(2)+' '+point.y.toFixed(2);
      const newPart=!previous || p.breakBefore;
      if (newPart || trackPoints.length%160===0) {
        chunk=add(track,'path');
        path='M'+(newPart?xy:previous);
      }
      if (!newPart) {
        path+='L'+xy; isolated?.remove();isolated=null;
      } else isolated=add(track,'circle',{cx:point.x,cy:point.y,r:2.6/zoom});
      chunk.setAttribute('d',path);
      point.breakBefore=!!newPart;
      trackPoints.push(point);
      if (!trackStart) trackStart=add(track,'circle',{class:'trailStart',cx:point.x,cy:point.y,r:4.5/zoom});
      if (!trackEnd) trackEnd=add(track,'circle',{class:'trailEnd',r:4.5/zoom});
      trackEnd.setAttribute('cx',point.x);
      trackEnd.setAttribute('cy',point.y);
      previous=xy;
    }
    function setTrack(points,isReview=false) {
      review=isReview;
      track.replaceChildren();
      trackPoints=[];chunk=isolated=previous=trackStart=trackEnd=null;path='';
      for(const p of points) append(p);
      svg.classList.toggle('review',review);
      if(review) {fit='track';applyFit();}
      else if (fit==='track') {fit='area';applyFit();}
      refresh();
    }
    function applyFit() {
      if (!width||!height||!fit) return;
      const selection=streets.find(s=>s.r.id===lastFocus);
      const bounds = fit==='guide'&&guide?box([...(guide.reference||guide.points),guide.end]):fit==='track'&&trackPoints.length?box(trackPoints):
        fit==='section'&&selection?selection.b:box(streets.filter(s=>visible(s.r)).flatMap(s=>s.points));
      if(fit==='guide'&&guide){
        const mini=!!canvas.closest('#guideInset');
        const left=mini?8:20,right=mini?22:70,top=mini?28:76,bottom=mini?22:64;
        const sx=Math.max(52,width-left-right),sy=Math.max(42,height-top-bottom);
        zoom=clamp(Math.min(sx/Math.max(85,bounds.maxX-bounds.minX),sy/Math.max(80,bounds.maxY-bounds.minY))*.92,.03,4);
        cx=(bounds.minX+bounds.maxX)/2+(right-left)/(2*zoom);
        cy=(bounds.minY+bounds.maxY)/2+(bottom-top)/(2*zoom);
        return;
      }
      const single=fit==='section' || fit==='track';
      const phone=width<640, compact=height<290;
      const left=phone?18:44, right=phone?56:82;
      const top=compact?15:(fit==='track'?80:54), bottom=compact?12:49;
      const availableX=Math.max(100,width-left-right),availableY=Math.max(85,height-top-bottom);
      zoom=clamp(Math.min(availableX/Math.max(single?135:1,bounds.maxX-bounds.minX),
        availableY/Math.max(single?130:1,bounds.maxY-bounds.minY))*(single?.78:.97),.000001,4);
      cx=(bounds.minX+bounds.maxX)/2+(right-left)/(2*zoom);
      cy=(bounds.minY+bounds.maxY)/2+(bottom-top)/(2*zoom);
    }
    function refresh(){
      if(scheduled)return;
      scheduled=true;
      requestAnimationFrame(()=>{scheduled=false;draw();});
    }
    function size() {
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if (!w||!h) return;
      width=w;height=h;
      applyFit();refresh();
    }
    function draw() {
      if (!width||!height||!canvas.clientWidth) return;
      svg.setAttribute('viewBox',[cx-width/(2*zoom),cy-height/(2*zoom),width/zoom,height/zoom].join(' '));
      const z=Math.min(1,zoom), weight=clamp(2.8+3.4*z,3.2,6.2);
      svg.style.setProperty('--line',weight+'px');
      svg.style.setProperty('--road',clamp(3+5.5*z,3.5,8.5)+'px');
      for(const e of svg.querySelectorAll('.stop')) e.setAttribute('r',5.2/zoom);
      for(const e of track.querySelectorAll('circle'))e.setAttribute('r',(e.hasAttribute('class')?4.5:2.6)/zoom);
      show(track,layers.trace||review);
      const blocked=[];
      const outer=canvas.getBoundingClientRect();
      for (const e of document.querySelectorAll('.stage .float,.credits,#scale')) {
        const b=e.getBoundingClientRect();
        if(b.width) blocked.push({left:b.left-outer.left-4,top:b.top-outer.top-4,right:b.right-outer.left+4,bottom:b.bottom-outer.top+4});
      }
      function hasRoom(b) {
        return b.left>=3 && b.top>=3 && b.right<=width-3 && b.bottom<=height-3 && !blocked.some(o=>collides(b,o));
      }
      const mini=!!canvas.closest('#guideInset');
      const showDot=!!dot;
      if (showDot) {
        const p=screen(dot);
        blocked.push(rect(p.x,p.y,26,26));
        $('locationDot').setAttribute('r',(mini?5.6:7.5)/zoom);
      }
      $('locationMarker').setAttribute('display',showDot?'inline':'none');
      const drawn=allLines.filter(l=>visible(l.r)).map(l=>({r:l.r,a:screen(l.a),b:screen(l.b)}))
        .filter(l=>Math.max(l.a.x,l.b.x)>-100&&Math.max(l.a.y,l.b.y)>-100&&Math.min(l.a.x,l.b.x)<width+100&&Math.min(l.a.y,l.b.y)<height+100);
      // Keep the purple walk legible too. A sparse screen grid avoids testing
      // each candidate glyph against an entire day of GPS readings.
      const ink=new Set(),cols=Math.ceil(width/8)+8;
      function mark(p) {
        if(p.x>=-8&&p.x<=width+8&&p.y>=-8&&p.y<=height+8)
          ink.add(Math.floor(p.x/8)+cols*Math.floor(p.y/8));
      }
      drawGuide(blocked,mark,mini);
      if((review||layers.trace)&&trackPoints.length) {
        let prev;
        for(const point of trackPoints) {
          const p=screen(point);
          mark(p);
          if(prev && !point.breakBefore && Math.min(p.x,prev.x)<width && Math.max(p.x,prev.x)>0 &&
              Math.min(p.y,prev.y)<height && Math.max(p.y,prev.y)>0) {
            const n=Math.min(500,Math.ceil(dist(prev,p)/6));
            for(let i=1;i<n;i++)mark(XY(prev.x+(p.x-prev.x)*i/n,prev.y+(p.y-prev.y)*i/n));
          }
          prev=p;
        }
      }
      function touchesTrack(p) {
        if(!ink.size)return false;
        const k=Math.floor(p.x/8)+cols*Math.floor(p.y/8);
        for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(ink.has(k+x+cols*y))return true;
        return false;
      }
      const pinLocations=ends.filter(f=>visible(f.el.dataset)).map(screen);
      for (const f of ends) {
        const {el,x,y}=f, p=screen(f);
        const on=layers.pins && !review && !guide && visible(el.dataset) && inside(p,rect(width/2,height/2,width+20,height+20));
        show(el,on);if(!on)continue;
        el.setAttribute('transform','translate('+x+' '+y+') scale('+1/zoom+')');
        blocked.push(rect(p.x,p.y,17,17));
        const short=zoom<.44 || width<470;
        const word=short?el.dataset.frame+(f.start?' start':' end'):f.title;
        context.font='bold 11px Arial';
        const w=Math.ceil(context.measureText(word).width)+15;
        f.text.textContent=word; f.bg.setAttribute('x',-w/2);f.bg.setAttribute('width',w);
        const reach=w/2+11;
        const offsets=[[-reach,0],[reach,0],[0,-23],[0,23],[-reach+5,-21],[reach-5,-21],[-reach+5,21],[reach-5,21],[0,-35],[0,35],[-reach,32],[reach,32],[-reach,-32],[reach,-32]];
        const options=offsets.map(([dx,dy])=>({dx,dy,b:rect(p.x+dx,p.y+dy,w+4,23)})).filter(v=>hasRoom(v.b));
        function score(v){
          let cost=Math.hypot(v.dx,v.dy)*.09;
          if(pinLocations.some(pt=>inside(pt,v.b)))cost+=500;
          for(let x=v.b.left+5;x<v.b.right;x+=6){
            const pt=XY(x,p.y+v.dy);
            if(touchesTrack(pt))cost+=80;
            for(const l of drawn)if(nearest(pt,l.a,l.b)<14)cost+=l.r.id===active?90:10;
          }
          return cost;
        }
        for(const v of options)v.cost=score(v);
        const best=options.sort((a,b)=>a.cost-b.cost)[0];
        show(f.tag,!!best);show(f.leader,!!best);
        if(best){
          blocked.push(best.b);
          f.leader.setAttribute('d','M0 0L'+best.dx+' '+best.dy);
          f.tag.setAttribute('transform','translate('+best.dx+' '+best.dy+')');
        }
      }
      const current=streets.find(s=>s.r.id===active)?.r;
      const order=labels.slice().sort((a,b)=>labelPriority(b)-labelPriority(a));
      function labelPriority(l) {
        return (l.name && l.name===current?.name?1000:l.name?100:0) + (l.sections.length*2);
      }
      // Run labels parallel to the roads. Test small adjacent rectangles along
      // each tilted baseline so a long diagonal name cannot cover a junction.
      for(const label of order) {
        const {el,name,sections}=label, chosen=!!name&&name===current?.name;
        show(el,false);
        if (mini)continue;
        if (name && (!layers.blue || !sections.some(s=>visible(s.r)))) continue;
        if (review && zoom<.8 || (!name && zoom<.38)) continue;
        const font=(name?(chosen&&zoom>.4?14:zoom>.6?13:zoom<.31?11.5:12):11);
        context.font=(name?'bold ':'')+font+'px Arial';
        const len=Math.ceil(context.measureText(el.textContent).width);
        const anchors=[{...screen(label),a:label.a}];
        if (name) {
          const lines=drawn.filter(l=>l.r.name===name).sort((a,b)=>dist(b.a,b.b)-dist(a.a,a.b));
          const anchorFor=line=>{
            let a=Math.atan2(line.b.y-line.a.y,line.b.x-line.a.x)*180/Math.PI;
            if(a>90)a-=180;if(a< -90)a+=180;
            const x=(line.a.x+line.b.x)/2,y=(line.a.y+line.b.y)/2;
            return {x:clamp(x,10,width-10),y:clamp(y,10,height-10),a};
          };
          const here=lines.find(l=>l.r.id===active);
          if (chosen && here) anchors.unshift(anchorFor(here));
          for(const l of lines.slice(0,5)) if(dist(l.a,l.b)>len*.42 && inside(l.a,rect(width/2,height/2,width+40,height+40))) anchors.push(anchorFor(l));
          // A short cul-de-sac may have no straight stretch long enough for
          // its name. Try sliding that label parallel to the selected path.
          if (chosen && here && zoom>.55) {
            const ref=anchorFor(here),angle=ref.a*Math.PI/180;
            for (const shift of [len*.29,-len*.29,len*.48,-len*.48]) {
              anchors.push({x:ref.x+shift*Math.cos(angle),y:ref.y+shift*Math.sin(angle),a:ref.a});
            }
            for(const part of lines.filter(l=>l.r.id===active).slice(0,5)) {
              anchors.push({...part.a,a:0},{...part.b,a:0});
            }
          }
        }
        let placed=false;
        for(const anchor of anchors) {
          if (!inside(anchor,rect(width/2,height/2,width+60,height+60)))continue;
          const rad=anchor.a*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
          const offset=name?[15,-15,23,-23,30,-30]:[0,10,-10];
          for (const dy of offset) {
            const x=anchor.x-dy*sin,y=anchor.y+dy*cos,cells=[];
            const n=Math.ceil(len/10);
            let good=true;
            for(let i=0;i<=n;i++) {
              const t=len*(i/n-.5),pt=XY(x+t*cos,y+t*sin);
              const b=rect(pt.x,pt.y,font+3,font+3);
              if(!hasRoom(b) || touchesTrack(pt) || drawn.some(l=>nearest(pt,l.a,l.b)<(l.r.id===active?12:9.5))) {good=false;break;}
              cells.push(b);
            }
            if (!good) continue;
            blocked.push(...cells);
            const p=world({x,y});
            el.setAttribute('transform','translate('+p.x+' '+p.y+') rotate('+anchor.a+') scale('+1/zoom+')');
            el.style.fontSize=font+'px';
            show(el,true);placed=true;
            if(name) el.dataset.id=(sections.find(s=>s.r.id===active)||sections.find(s=>visible(s.r))).r.id;
            break;
          }
          if(placed)break;
        }
      }
      const used=[];
      for (const {el,p} of arrows) {
        const pt=screen(p),selected=el.dataset.id===active;
        const scale=(selected?1.14:zoom<.5?.80:1)/zoom;
        const on=layers.arrows && !review && !guide && visible(el.dataset) && hasRoom(rect(pt.x,pt.y,12,12))
          && (!used.some(a=>dist(a,pt)<(selected?14:zoom<.45?32:22)));
        show(el,on);if(!on)continue;
        used.push(pt);
        el.setAttribute('transform','translate('+p.x+' '+p.y+') scale('+scale+') translate('+-p.x+' '+-p.y+')');
        el.style.opacity=selected?'1':'.88';
      }
      const metre=[5,10,20,25,50,100,200,500,1000,2000,5000,10000].filter(d=>d*zoom<=84).pop();
      $('scale').style.width=metre*zoom+'px';
      $('scale').textContent=metre>=1000?metre/1000+' km':metre+' m';
    }
    function select(id,focus=false) {
      active=id;
      $('selection').replaceChildren();
      const entry=streets.find(s=>s.r.id===active);
      if(entry) {
        for(const d of entry.r.path) {
          add($('selection'),'path',{d,class:'halo'});
          add($('selection'),'path',{d,class:'highlight'});
          add($('selection'),'path',{d,class:'run',stroke:entry.r.hex});
        }
        if(entry.r.point) add($('selection'),'circle',{cx:entry.r.point[0],cy:entry.r.point[1],class:'stop selected',fill:entry.r.hex});
        if(focus) {fit='section';lastFocus=id;applyFit();}
      }
      refresh();
    }
    function filter(frame) {
      stage=frame;
      for (const s of streets) show(s.g,visible(s.r));
      for(const e of $('links').children) show(e,!frame||e.dataset.frame===frame);
      if(fit==='area')applyFit();
      refresh();
    }
    function locate(fix,follow=false,force=false) {
      dot=fix;
      if (fix) {
        $('locationMarker').setAttribute('transform','translate('+dot.x+' '+dot.y+')');
        $('locationAccuracy').setAttribute('r',dot.accuracy);
        if(follow) {
          fit='';
          if(force || zoom<1) zoom=clamp(Math.min(width,height)/185,1.4,3.2);
          cx=dot.x;cy=dot.y;
        }
      }
      refresh();
    }
    function panZoom(factor,p=XY(width/2,height/2),manualPan=false) {
      const old=world(p);
      if(manualPan)manual();
      fit='';zoom=clamp(zoom*factor,.065,8);
      cx=old.x-(p.x-width/2)/zoom;cy=old.y-(p.y-height/2)/zoom;refresh();
    }
    function reset() {
      manual();fit=review?'track':guide?'guide':'area';applyFit();refresh();
    }
    function hit(pt,target) {
      if (review) return;
      const id=target?.closest('[data-id]')?.dataset.id;
      if (id && target.closest('#names,#directions,#endpoints')) return tap(id);
      const p=world(pt);
      const options=streets.filter(s=>visible(s.r)).map(s=>({id:s.r.id,d:Math.min(...s.lines.map(([a,b])=>nearest(p,a,b)))*zoom}))
        .filter(s=>s.d<18).sort((a,b)=>a.d-b.d);
      if(options.length) {
        const near=options.filter(v=>v.d-options[0].d<2);
        tap((near.find(s=>s.id===active)||near.find(s=>s.id===id)||near[0]).id);
      }
    }
    const pointers=new Map();
    let start=null,moved=false,target=null,releasePoint=null;
    function local(e){const b=canvas.getBoundingClientRect();return XY(e.clientX-b.left,e.clientY-b.top);}
    function measure() {
      const [a,b]=[...pointers.values()];
      if (!a)return null;
      return b?{p:XY((a.x+b.x)/2,(a.y+b.y)/2),d:dist(a,b)}:{p:a,d:0};
    }
    function begin(){
      const m=measure();
      start=m?{...m,anchor:world(m.p),zoom}:null;
    }
    svg.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      pointers.set(e.pointerId,local(e));svg.setPointerCapture(e.pointerId);
      if(pointers.size===1){moved=false;target=e.target;releasePoint=null;}else moved=true;
      begin();
    });
    svg.addEventListener('pointermove',e=>{
      if(!pointers.has(e.pointerId)||!start)return;
      pointers.set(e.pointerId,local(e));const m=measure();
      if(!moved&&dist(start.p,m.p)<6)return;
      moved=true;manual();fit='';
      if(start.d>0)zoom=clamp(start.zoom*m.d/start.d,.065,8);
      cx=start.anchor.x-(m.p.x-width/2)/zoom;
      cy=start.anchor.y-(m.p.y-height/2)/zoom;
      refresh();
    });
    function end(e) {
      if(!pointers.delete(e.pointerId))return;
      if(e.type==='pointerup' && !moved && pointers.size===0)releasePoint=local(e);
      begin();
    }
    for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,end);
    // Android generates a compatibility click after pointerup. Opening the
    // dialog earlier lets that same tap hit its backdrop, or a form control.
    svg.addEventListener('click',e=>{
      if(moved)return;
      const p=releasePoint || local(e);
      releasePoint=null;
      hit(p,target||e.target);
    });
    svg.addEventListener('wheel',e=>{
      e.preventDefault();panZoom(Math.exp(-clamp(e.deltaY,-400,400)*.0025),local(e),true);
    },{passive:false});
    canvas.addEventListener('keydown',e=>{
      if(e.key==='+'||e.key==='=')panZoom(1.4);
      else if(e.key==='-')panZoom(1/1.4);
      else if(e.key==='Home')reset();
      else if(e.key.startsWith('Arrow')){
        manual();fit='';
        cx+=((e.key==='ArrowRight')-(e.key==='ArrowLeft'))*60/zoom;
        cy+=((e.key==='ArrowDown')-(e.key==='ArrowUp'))*60/zoom;
        refresh();
      } else return;
      e.preventDefault();
    });
    $('zin').onclick=()=>panZoom(1.45);
    $('zout').onclick=()=>panZoom(1/1.45);
    $('reset').onclick=reset;
    new ResizeObserver(size).observe(canvas);size();
    return {select,filter,locate,reset,size,project,setTrack,append,refresh,setGuide,
      setLayers(o){Object.assign(layers,o);show($('links'),layers.links);refresh();}};
  }
  window.makeRoundMap=create;
})();
