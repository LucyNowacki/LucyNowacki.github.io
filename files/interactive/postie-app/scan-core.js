/* Pure Scan & Plan logic. OCR is evidence, never a delivery decision. */
(function(root){
  'use strict';
  const normal=s=>String(s||'').toUpperCase().trim().replace(/\s+/g,' ');
  const compact=s=>normal(s).replace(/[^A-Z0-9]/g,'');
  const digits=s=>s.replace(/[IL|]/g,'1').replace(/O/g,'0');
  const key=a=>[normal(a.street),compact(a.number),normal(a.flat)].join('|');
  const address=a=>[a.flat?'Flat '+a.flat+',':'',a.number,a.street].filter(Boolean).join(' ');
  const postcode=s=>{
    const p=compact(s);
    return /^[A-Z]{1,2}\d[A-Z\d]?\d[A-Z]{2}$/.test(p)?p.slice(0,-3)+' '+p.slice(-3):'';
  };
  function findPost(s){
    // Preserve the original OCR strings in the review pane. Recover common
    // letter/number confusions only in the numeric slots of a local code.
    const text=normal(s).replace(/[.,]/g,' ');
    const ig=text.match(/\b[I1L]G\s*([1IL][0O])\s*([0-9IO])[ ]?([A-Z]{2})\b/);
    if(ig)return {post:'IG10 '+digits(ig[2])+ig[3],source:ig[0]};
    const m=text.match(/\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b/);
    return m?{post:postcode(m[0]),source:m[0]}:{post:'',source:''};
  }
  const streetKey=s=>compact(normal(s).replace(/[.,]/g,' ')
    .replace(/\bRD\b/g,'ROAD').replace(/\bAVE?\b/g,'AVENUE')
    .replace(/\bDR\b/g,'DRIVE').replace(/\bCL\b/g,'CLOSE')
    .replace(/\bGDNS?\b/g,'GARDENS').replace(/\bCT\b/g,'COURT').replace(/\bGRN\b/g,'GREEN'));
  function edit(a,b){
    const line=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      let prev=line[0];line[0]=i;
      for(let j=1;j<=b.length;j++){
        const old=line[j];
        line[j]=Math.min(old+1,line[j-1]+1,prev+(a[i-1]!==b[j-1]));
        prev=old;
      }
    }
    return line[b.length];
  }
  function matches(s,names){
    const {post,source}=findPost(s);
    const text=normal(s).replace(source,' ').replace(/[.,:;#]/g,' ')
      .replace(/^TO\s+/,'').replace(/^(\d{1,4})([A-Z]{3,})/,'$1 $2')
      .replace(/\b(LOUGHTON|DEBDEN ESSEX|ESSEX|UNITED KINGDOM)\b.*$/,'').trim();
    const flat=text.match(/\b(?:FLAT|APT|UNIT)\s*([0-9]+[A-Z]?)\b/);
    const suffix=flat?text.slice(flat.index+flat[0].length).trim():text;
    const numeric=suffix.match(/^(?:NO\s*)?([0-9IO|L]{1,5})([A-Z]?)(?=\s|$)/);
    let number='',residue=suffix;
    if(numeric){
      number=digits(numeric[1])+numeric[2];
      residue=suffix.slice(numeric[0].length).trim();
    }
    const compressed=streetKey(residue);
    const candidates=[];
    if(compressed.length>=5&&compressed.length<=36){
      for(const item of names){
        const limit=Math.max(1,Math.floor(item.id.length*.25));
        if(Math.abs(item.id.length-compressed.length)>limit)continue;
        const distance=edit(compressed,item.id);
        if(distance<=limit)candidates.push({street:item.name,quality:1-distance/item.id.length});
      }
    }
    candidates.sort((a,b)=>b.quality-a.quality);
    const best=candidates[0];
    const ambiguous=candidates.length>1&&best.quality-candidates[1].quality<.06;
    return {street:ambiguous?'':best?.street||'',number,flat:flat?.[1]||'',post,
      quality:best?.quality||0,uncertain:ambiguous||!!(numeric&&numeric[1]!==digits(numeric[1]))};
  }

  // Test adjacency in the local reading direction, so a sloping line such
  // as "151B" + "Willingale Road" can still be read as one address.
  const axes=(a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y,c=Math.cos(a.angle),s=Math.sin(a.angle);
    return [dx*c+dy*s,-dx*s+dy*c];
  };
  function rect(lines,width,height){
    if(!lines.length)return {x:0,y:0,w:width,h:height};
    let left=width,top=height,right=0,bottom=0;
    for(const l of lines){
      const c=Math.abs(Math.cos(l.angle)),s=Math.abs(Math.sin(l.angle));
      const w=(c*l.w+s*l.h)/2+l.h*.18,h=(s*l.w+c*l.h)/2+l.h*.12;
      left=Math.min(left,l.x-w);top=Math.min(top,l.y-h);
      right=Math.max(right,l.x+w);bottom=Math.max(bottom,l.y+h);
    }
    const x=Math.max(0,Math.floor(left)),y=Math.max(0,Math.floor(top));
    return {x,y,w:Math.max(1,Math.min(width,Math.ceil(right))-x),h:Math.max(1,Math.min(height,Math.ceil(bottom))-y)};
  }
  function joinLines(lines,width,height,names){
    const groups=[];
    for(const line of lines.slice().sort((a,b)=>b.w-a.w)){
      // Small punctuation fragments inside a larger detection are noise.
      if(groups.some(g=>{
        const [u,v]=axes(g[0],line);
        return line.h<g[0].h*.45&&line.w<g[0].h*.55&&Math.abs(u)<g[0].w*.55&&Math.abs(v)<g[0].h*.55;
      }))continue;
      let near=null,nearest=Infinity;
      for(const g of groups){
        const a=g[0],h=Math.max(a.h,line.h);
        const [u,v]=axes(a,line);
        if(Math.abs(v)>h*.4||Math.abs(Math.sin(a.angle-line.angle))>.48)continue;
        // A second complete street is always a distinct observation.
        if(matches(a.pp,names).street&&matches(line.pp,names).street)continue;
        const gap=Math.min(...g.map(b=>Math.abs(axes(a,b)[0]-u)-(b.w+line.w)/2));
        if(gap<h*.64&&gap<nearest){near=g;nearest=gap;}
      }
      if(near)near.push(line);else groups.push([line]);
    }
    return groups.map(parts=>{
      const a=parts[0],theta=a.angle;
      const start=Math.min(...parts.map(p=>axes(a,p)[0]-p.w/2));
      const end=Math.max(...parts.map(p=>axes(a,p)[0]+p.w/2));
      const s=(start+end)/2;
      parts.sort((u,v)=>axes(a,u)[0]-axes(a,v)[0]);
      const pp=parts.map(p=>p.pp).join(' ').trim(),tr=parts.map(p=>p.tr).join(' ').trim();
      const p=matches(pp,names),t=matches(tr,names);
      const best=t.quality+(t.number?0.03:0)>p.quality+(p.number?0.03:0)?t:p;
      const conflict=!!(p.street&&t.street&&(p.street!==t.street||p.number&&t.number&&p.number!==t.number));
      const post=p.post||t.post;
      return {parts,pp,tr,angle:theta,x:a.x+s*Math.cos(theta),y:a.y+s*Math.sin(theta),w:end-start,h:a.h,
        ...best,post,uncertain:best.uncertain||conflict||!!(p.post&&t.post&&p.post!==t.post),
        conflict,confidence:Math.min(...parts.map(x=>x.confidence))};
    }).sort((a,b)=>a.y-b.y||a.x-b.x);
  }
  function labels(lines,width,height,streets,references=[]){
    const names=streets.map(name=>({name,id:streetKey(name)}));
    const rows=joinLines(lines,width,height,names);
    // Anchor on each street. Neighbouring names or postcodes may help but
    // can never join two street anchors, even when the addresses match.
    const groups=rows.filter(r=>r.street).map(r=>({anchor:r,rows:[r]}));
    const unplaced=[];
    for(const row of rows.filter(r=>!r.street)){
      let best=null,dist=Infinity;
      for(const g of groups){
        const a=g.anchor,[u,v]=axes(a,row),h=Math.max(row.h,a.h);
        if(Math.abs(u)>(a.w+row.w)*.51||Math.abs(v)>h*3.8)continue;
        if(row.post&&(v<-.3*h||g.rows.some(l=>l.post)))continue;
        const d=Math.abs(v)/h+Math.abs(u)/Math.max(h,a.w);
        if(d<dist){dist=d;best=g;}
      }
      if(best)best.rows.push(row);else unplaced.push(row);
    }
    // Keep unrelated regions for manual review. No text at all also yields
    // a visible photo with a manual-entry prompt.
    const unknown=[];
    for(const r of unplaced){
      const other=unknown.find(g=>g.rows.some(a=>{
        const [u,v]=axes(a,r);
        return Math.abs(u)<(a.w+r.w)*.45&&Math.abs(v)<Math.max(a.h,r.h)*1.85;
      }));
      if(other)other.rows.push(r);else unknown.push({anchor:r,rows:[r]});
    }
    groups.push(...unknown);
    if(!groups.length)groups.push({anchor:{},rows:[]});
    const results=groups.map(({anchor:a,rows:items})=>{
      items.sort((u,v)=>axes(a,u)[1]-axes(a,v)[1]);
      const post=items.find(l=>l.post)?.post||'';
      const flat=items.find(l=>l.flat)?.flat||'';
      const raw=items.map(l=>l.pp+' '+l.tr).join(' ');
      const reference=raw.toUpperCase().match(/\b[A-Z]{2}\d{9}GB\b/)?.[0]||'';
      const note=!a.street?'Address unclear':items.some(l=>l.conflict)?'Readings differ':
        items.some(l=>l.uncertain)||a.quality<1||a.confidence<.8?'Check the spelling and number':'';
      return {box:rect(items.flatMap(l=>l.parts),width,height),turn:Math.round((a.angle||0)/(Math.PI/2)),street:a.street||'',number:a.number||'',flat,post,reference,note,
        pp:items.map(l=>l.pp).filter(Boolean).join('\n'),tr:items.map(l=>l.tr).filter(Boolean).join('\n')};
    }).sort((a,b)=>a.box.y-b.box.y||a.box.x-b.box.x);
    // Assign a barcode hint only when one label is clearly closer than
    // the others. The user can correct it before making any link.
    const codes=new Map();
    for(const code of references){
      const near=results.map(r=>{
        const b=r.box;
        const gap=Math.hypot(Math.max(0,b.x-code.x,code.x-b.x-b.w),
          Math.max(0,b.y-code.y,code.y-b.y-b.h));
        return {r,gap};
      }).sort((a,b)=>a.gap-b.gap);
      const {r,gap}=near[0];
      if(gap>Math.max(r.box.w,r.box.h)*.75||near[1]&&near[1].gap<gap*1.5+20)continue;
      if(!codes.has(r))codes.set(r,new Set());
      codes.get(r).add(code.ref);
    }
    for(const [r,refs] of codes)if(!r.reference&&refs.size===1)r.reference=[...refs][0];
    return results;
  }

  // These are review suggestions only. Do not collapse physical items
  // because they have the same street, number, image or tracking code.
  function compare(a,b){
    const sameAddress=a.street&&b.street&&key(a)===key(b);
    const sameCode=a.reference&&b.reference&&compact(a.reference)===compact(b.reference);
    if(sameCode)return {rank:4,reason:'Same parcel reference'};
    if(a.signature&&a.signature===b.signature)return {rank:3,reason:'Matching label image'};
    if(sameAddress)return {rank:2,reason:'Same address'};
    if(a.photo!==b.photo&&a.signature&&b.signature&&a.signature.length===b.signature.length){
      let diff=0;
      for(let i=0;i<a.signature.length;i++)if(a.signature[i]!==b.signature[i])diff++;
      if(diff<=a.signature.length*.07)return {rank:1,reason:'Similar label image'};
    }
    return null;
  }
  function stops(items){
    const entries=new Map();
    for(const a of items){
      if(a.state!=='confirmed'||a.delivered)continue;
      const k=key(a);
      if(!entries.has(k))entries.set(k,{key:k,title:address(a),street:a.street,number:a.number,items:[]});
      entries.get(k).items.push(a);
    }
    return [...entries.values()];
  }
  root.PostieScan={labels,compare,stops,postcode,key,address,compact,normal};
})(globalThis);
