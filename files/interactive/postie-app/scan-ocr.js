/* Postie Scan & Plan. All inference runs in a local worker. Only model
   files are loaded. The caller owns the photos and any review decisions. */
(function(){
  'use strict';
  function workerMain(){
    const tell=message=>self.postMessage({message});
    const sessions={},loaders={};
    let chars,tokens;
    const decoder=new TextDecoder();
    const load=name=>new Promise((resolve,reject)=>{
      loaders[name]={resolve,reject};
      self.postMessage({asset:name});
    });
    async function model(name,description){
      if(sessions[name])return sessions[name];
      tell('Loading '+description+'…');
      const data=await load(name);
      const session=await ort.InferenceSession.create(data,{
        executionProviders:['wasm'],graphOptimizationLevel:'all',logSeverityLevel:3,
        enableCpuMemArena:false,enableMemPattern:false
      });
      sessions[name]=session;
      return session;
    }
    async function start({mjs,alphabet,barcodes}){
      chars=alphabet;
      // Supply the reader with local bytes. No external CDN, and never
      // follow a URL or interpret a command embedded in a parcel code.
      ZXingWASM.prepareZXingModule({overrides:{wasmBinary:barcodes.buffer,locateFile:()=>''}});
      ort.env.wasm.numThreads=1;
      ort.env.wasm.proxy=false;
      ort.env.logLevel='error';
      const wasm=URL.createObjectURL(new Blob([await load('wasm')],{type:'application/wasm'}));
      const url=URL.createObjectURL(new Blob([mjs],{type:'text/javascript'}));
      try{
        ort.env.wasm.wasmPaths={mjs:url,wasm};
        await model('detect','PaddleOCR detector');
        await model('read','PaddleOCR reader');
      }finally{URL.revokeObjectURL(url);URL.revokeObjectURL(wasm);}
    }
    function surface(w,h){
      const c=new OffscreenCanvas(w,h);
      return c.getContext('2d',{willReadFrequently:true,alpha:false});
    }
    function tensor(ctx,w,h,task){
      const pix=ctx.getImageData(0,0,w,h).data,n=w*h;
      const values=new Float32Array(n*3),detect=task==='det',rgb=task==='tr';
      // The IAM handwriting checkpoint is very sensitive to ink colour.
      // Feed identical grey channels even when the pen or parcel is blue.
      if(rgb){
        for(let i=0,k=0;i<n;i++,k+=4)
          values[i]=values[n+i]=values[2*n+i]=(pix[k]+pix[k+1]+pix[k+2])/382.5-1;
        return new ort.Tensor('float32',values,[1,3,h,w]);
      }
      for(let c=0;c<3;c++){
        const mean=detect?[.485,.456,.406][c]:.5;
        const std=detect?[.229,.224,.225][c]:.5;
        for(let i=0,k=2-c;i<n;i++,k+=4)
          values[c*n+i]=(pix[k]/255-mean)/std;
      }
      return new ort.Tensor('float32',values,[1,3,h,w]);
    }
    // Connected components in the PP-OCRv5 DB probability plane. Measure
    // each component in its own principal directions before padding.
    function components(data,w,h,sx,sy){
      const size=w*h,seen=new Uint8Array(size),q=new Int32Array(size),out=[];
      for(let seed=0;seed<size;seed++){
        if(data[seed]<.3||seen[seed])continue;
        let head=0,tail=1,x=0,y=0,xx=0,yy=0,xy=0,score=0;
        q[0]=seed;seen[seed]=1;
        while(head<tail){
          const i=q[head++],u=i%w,v=(i/w)|0;
          x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v;score+=data[i];
          for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
            if(u+dx<0||u+dx>=w||v+dy<0||v+dy>=h)continue;
            const j=i+dy*w+dx;
            if(!seen[j]&&data[j]>=.3){seen[j]=1;q[tail++]=j;}
          }
        }
        if(tail<12||score/tail<.5)continue;
        x/=tail;y/=tail;
        const theta=.5*Math.atan2(2*(xy/tail-x*y),xx/tail-x*x-yy/tail+y*y);
        const c=Math.cos(theta),s=Math.sin(theta);
        let a=Infinity,b=Infinity,e=-Infinity,f=-Infinity;
        for(let i=0;i<tail;i++){
          const u=q[i]%w,v=(q[i]/w)|0;
          const p=u*c+v*s,r=-u*s+v*c;
          a=Math.min(a,p);b=Math.min(b,r);e=Math.max(e,p);f=Math.max(f,r);
        }
        const long=e-a+1,short=f-b+1;
        if(short<2||long<5||short>h*.5)continue;
        const pad=Math.min(short*.72,(long*short*1.5)/(2*(long+short)))+1;
        const rw=(long+2*pad)*Math.hypot(c*sx,s*sy);
        const rh=(short+2*pad)*Math.hypot(s*sx,c*sy);
        const angle=Math.atan2(s*sy,c*sx);
        out.push({x:((a+e)*c-(b+f)*s)*sx/2,y:((a+e)*s+(b+f)*c)*sy/2,
          w:rw,h:rh,angle,score:score/tail});
      }
      return out.sort((a,b)=>a.y-b.y||a.x-b.x);
    }
    async function detect(source){
      const fit=Math.min(2,1152/Math.max(source.width,source.height));
      const side=k=>Math.max(32,Math.round(k*fit/32)*32);
      const w=side(source.width),h=side(source.height),ctx=surface(w,h);
      ctx.drawImage(source,0,0,w,h);
      const det=sessions.detect;
      const out=(await det.run({x:tensor(ctx,w,h,'det')}))[det.outputNames[0]];
      const [oh,ow]=out.dims.slice(-2);
      const boxes=components(out.data,ow,oh,source.width/ow,source.height/oh);
      out.dispose();
      return boxes;
    }
    // Deskew each line using the original resolution, independent of the
    // detector's reduced image. Use the colour order of each checkpoint.
    function crop(source,box,task){
      const tr=task==='tr',h=tr?384:48;
      const inkWidth=tr?384:Math.min(1024,Math.ceil(h*box.w/box.h));
      const w=tr?384:Math.max(320,Math.ceil(inkWidth/16)*16);
      const ctx=surface(w,h);
      ctx.fillStyle='#808080';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#fff';ctx.fillRect(0,0,inkWidth,h);
      ctx.beginPath();ctx.rect(0,0,inkWidth,h);ctx.clip();
      ctx.translate(inkWidth/2,h/2);ctx.scale(inkWidth/box.w,h/box.h);
      ctx.rotate(-box.angle);ctx.imageSmoothingQuality='high';
      ctx.drawImage(source,-box.x,-box.y);
      return tensor(ctx,w,h,task);
    }
    async function paddle(source,box){
      const reader=sessions.read;
      const out=(await reader.run({x:crop(source,box,'pp')}))[reader.outputNames[0]];
      const values=out.data,classes=out.dims.at(-1);
      if(classes!==chars.length)throw Error('Incorrect PaddleOCR alphabet');
      let text='',sum=0,count=0,prev=-1;
      for(let t=0;t<values.length;t+=classes){
        let top=0;
        for(let i=1;i<classes;i++)if(values[t+i]>values[t+top])top=i;
        if(top!==prev&&top!==0){text+=chars[top];sum+=values[t+top];count++;}
        prev=top;
      }
      out.dispose();
      return {text:text.trim(),confidence:sum/Math.max(count,1)};
    }
    async function trocr(source,box){
      const encoder=sessions.encode,dec=sessions.decode;
      const encoded=(await encoder.run({pixel_values:crop(source,box,'tr')})).last_hidden_state;
      const ids=[2],words=[],states={};
      const inputs=dec.inputNames.filter(k=>k.startsWith('past_key_values.'));
      const outputs=dec.outputNames.filter(k=>!k.includes('.encoder.'));
      // Cache attention keys and values within a single handwritten line.
      // Never reuse text context across labels, even on the same parcel.
      for(const key of inputs)states[key]=new ort.Tensor('float32',new Float32Array(0),[1,8,0,32]);
      try{
        for(let step=0;step<34;step++){
          const input=new ort.Tensor('int64',BigInt64Array.of(BigInt(ids.at(-1))),[1,1]);
          const branch=new ort.Tensor('bool',Uint8Array.of(step?1:0),[1]);
          const next=await dec.run({input_ids:input,encoder_hidden_states:encoded,
            use_cache_branch:branch,...states},step?outputs:dec.outputNames);
          input.dispose();branch.dispose();
          for(const key of inputs){
            const value=next[key.replace('past_key_values.','present.')];
            if(value){states[key].dispose();states[key]=value;}
          }
          const scores=next.logits.data;
          let best=0;
          for(let j=1;j<scores.length;j++)if(scores[j]>scores[best])best=j;
          next.logits.dispose();
          if(best===2||best===1||best>=tokens.length)break;
          if(step>=4&&best===ids.at(-1)&&best===ids.at(-2)&&best===ids.at(-3))break;
          ids.push(best);
          if(best>=3)words.push(best===3?'?':tokens[best]);
        }
      }finally{encoded.dispose();for(const tensor of Object.values(states))tensor.dispose();}
      return words.join('').replace(/▁/g,' ').replace(/\s+/g,' ').trim();
    }
    async function recognise({pixels}){
      const ctx=surface(pixels.width,pixels.height),src=ctx.canvas;
      ctx.putImageData(pixels,0,0);
      let references=[];
      try{
        const codes=await ZXingWASM.readBarcodes(pixels,{tryHarder:true,maxNumberOfSymbols:64});
        for(const code of codes){
          const ref=code.text.trim().toUpperCase();
          if(!/^[A-Z0-9-]{9,36}$/.test(ref)||!/[0-9]{4}/.test(ref))continue;
          const {topLeft:a,bottomRight:b}=code.position;
          references.push({ref,x:(a.x+b.x)/2,y:(a.y+b.y)/2});
        }
      }catch{/* A failed or unsupported barcode never blocks OCR. */}
      tell('Finding address lines with PaddleOCR…');
      const boxes=await detect(src);
      // Busy background or small print should lead to a manual crop, never
      // a silently truncated list of parcels.
      if(boxes.length>80)return {lines:[],warning:'Too much small text. Select one label at a time or enter it by hand.'};
      let warning='';
      if(boxes.length){
        try{
          if(!tokens)tokens=JSON.parse(decoder.decode(await load('tokens')));
          await model('encode','TrOCR encoder');
          await model('decode','TrOCR reader');
        }catch(err){warning='TrOCR unavailable. Check the PaddleOCR results or enter by hand.';console.warn(err);}
      }
      const lines=[];
      for(let i=0;i<boxes.length;i++){
        const box=boxes[i];
        tell('Reading line '+(i+1)+' of '+boxes.length+' · PaddleOCR');
        let read=await paddle(src,box);
        if(read.confidence<.74||!read.text){
          const flip={...box,angle:box.angle+Math.PI};
          const other=await paddle(src,flip);
          if(other.text&&other.confidence>read.confidence+.08){read=other;box.angle=flip.angle;}
        }
        let tr='';
        if(sessions.decode&&!warning){
          tell('Reading line '+(i+1)+' of '+boxes.length+' · TrOCR');
          try{tr=await trocr(src,box);}
          catch(err){warning='TrOCR stopped. Check the PaddleOCR results or enter by hand.';console.warn(err);}
        }
        lines.push({...box,pp:read.text,confidence:read.confidence,tr});
      }
      src.width=1;src.height=1;
      return {lines,warning,references};
    }
    self.onmessage=async({data})=>{
      if(data.asset){
        const pending=loaders[data.asset];delete loaders[data.asset];
        if(data.error)pending.reject(Error(data.error));else pending.resolve(data.buffer);
        return;
      }
      try{
        if(data.init){await start(data);self.postMessage({ready:true});}
        else self.postMessage({result:await recognise(data)});
      }catch(e){self.postMessage({error:e.message||String(e)});}
    };
  }

  const assetNames=new Set(['wasm','runtime','tokens','detect','read','encode','decode']);
  const loading=new Map();
  function decodeParts(parts){
    const total=parts.reduce((n,s)=>n+s.length/4*3-(s.endsWith('==')?2:s.endsWith('=')?1:0),0);
    const bytes=new Uint8Array(total);
    let offset=0;
    for(const part of parts){
      if(Uint8Array.fromBase64){
        const buf=Uint8Array.fromBase64(part);bytes.set(buf,offset);offset+=buf.length;
      }else{
        const s=atob(part);
        for(let i=0;i<s.length;i++)bytes[offset++]=s.charCodeAt(i);
      }
    }
    return bytes;
  }
  window.postieModelPart=(name,parts)=>{
    const target=loading.get(name);
    if(target){
      try{target.resolve(decodeParts(parts));}catch(e){target.reject(e);}
    }
  };
  // Local files work without a server. HTTP installations use the same
  // assets, cached only on demand. Skip all model loading for manual batches.
  function asset(key){
    if(!assetNames.has(key))throw Error('Invalid asset name');
    const embedded=document.getElementById('model-'+key);
    if(embedded)return Promise.resolve(decodeParts(JSON.parse(embedded.textContent)));
    if(!loading.has(key)){
      const holder={};
      holder.promise=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        holder.resolve=resolve;holder.reject=reject;
        script.onload=script.onerror=()=>{script.remove();reject(Error('Unable to load '+key));};
        script.src='scan-data/'+key+'.js';
        document.head.append(script);
      }).finally(()=>loading.delete(key));
      loading.set(key,holder);
    }
    return loading.get(key).promise;
  }
  window.PostieReader=function(){
    let worker=null,pending=null,timeout=null,epoch=0,progress=()=>{};
    function stop(){
      epoch++;clearTimeout(timeout);
      worker?.terminate();worker=null;
      if(pending){pending.reject(Error('Reader stopped'));pending=null;}
    }
    function arm(){
      clearTimeout(timeout);
      timeout=setTimeout(()=>{stop();},120000);
    }
    function run(data){
      return new Promise((resolve,reject)=>{
        pending={resolve,reject};arm();
        worker.postMessage(data,data.pixels?[data.pixels.data.buffer]:[]);
      });
    }
    async function boot(){
      const version=epoch;
      progress('Loading the local reader…');
      const runtime=JSON.parse(new TextDecoder().decode(await asset('runtime')));
      if(version!==epoch)throw Error('Reader stopped');
      const url=URL.createObjectURL(new Blob([runtime.js,'\n;(',workerMain.toString(),')();'],{type:'text/javascript'}));
      try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
      worker.onmessage=async({data})=>{
        if(version!==epoch)return;
        arm();
        if(data.message){progress(data.message);return;}
        if(data.asset){
          try{
            const bytes=await asset(data.asset);
            if(version===epoch)worker.postMessage({asset:data.asset,buffer:bytes},[bytes.buffer]);
          }catch(e){if(version===epoch)worker.postMessage({asset:data.asset,error:e.message});}
          return;
        }
        clearTimeout(timeout);
        const task=pending;pending=null;
        if(data.error)task?.reject(Error(data.error));else task?.resolve(data.result);
      };
      worker.onerror=e=>{pending?.reject(Error(e.message||'Could not start reader'));stop();};
      await run({init:true,mjs:runtime.mjs,alphabet:runtime.chars,barcodes:decodeParts([runtime.barcodes])});
    }
    return {
      async read(pixels,report=()=>{}){
        if(pending)throw Error('Reader busy');
        const version=epoch;
        progress=report;
        try{
          if(!worker)await boot();
          if(version!==epoch)throw Error('Reader stopped');
          return await run({pixels});
        }catch(e){if(version===epoch)stop();throw e;}
      },
      stop
    };
  };
})();
