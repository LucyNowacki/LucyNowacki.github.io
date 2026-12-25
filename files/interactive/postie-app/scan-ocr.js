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
  // Each range contains at most four complete, quoted base64 fragments.
  // SHA-256 is checked on the decoded model bytes before caching or use.
  // The manifest is regenerated by checks/scan_assets.py.
  /* BEGIN POSTIE RANGES */
  const ranges={
    runtime:{size:1396866,parts:[
      [38,1862536,"778bbf9daad15d23408d1bb026fbc554d415fb4c25078b013dd3a16e325195fe"],
    ]},
    wasm:{size:11905541,parts:[
      [35,2097197,"b181ff4ca492509e47f847f5b5432eb0e6418b91d14e0f1b57b7c7ec498f9be0"],
      [2097199,4194361,"e50132ecfc6bfc72bbf52e3ff33b56050d7e12ed58f8b545af9c9db69fb666c8"],
      [4194363,6291525,"7e1ef6270bfe942aa9a473299e71f5893d0e3701bbc6d46a97a9a96c8ebe10f1"],
      [6291527,8388689,"dc9f0ec288e4d14da76df7aa046cffe8ba01c7e1bfb402043fd6d40f82054b0d"],
      [8388691,10485853,"4684cd70f35c724845fa6cdb392ea89b3a9b2647434c413d78566826422b6155"],
      [10485855,12583017,"00f9e701573d15caed35a6e3a9bf82a5ee2d543c6d6878f0d5e1f9da373c00f9"],
      [12583019,14680181,"8556eb5afb900320ec495efec195927f11771b2f059604c6d9a6e5d7e352d45a"],
      [14680183,15874182,"00dbf11a35b67564c9fc163e973b146186cfce35c9323d92130ea5a4e8393c07"],
    ]},
    tokens:{size:734550,parts:[
      [37,979441,"dfc962be7300d8f7474f347ca49b017ca4512e3dd52a1b5200a537ed69bcaf22"],
    ]},
    detect:{size:4826518,parts:[
      [37,2097199,"954b20bfd403984e7071cb3fb2cb244a1ecf7ffbef4f67768ab14f1617522ffa"],
      [2097201,4194363,"140fb0a1bf7f44b473adbf651351cc455f04b46120d6b5503e4db67e85c377db"],
      [4194365,6291527,"37b98bee98d0b1eedb64b414b8c1427e2de89f44e76d05f50b62798bbc331b96"],
      [6291529,6435434,"57e6db998caeb5fc1fed6fee6f54203eaaa1fde7972c80192bc0efa1aea6fac9"],
    ]},
    read:{size:7848423,parts:[
      [35,2097197,"ee752b05d4ae6d53d13872de04c38c5f70e6906e1c0fe353c1336059e01ba904"],
      [2097199,4194361,"36e587687677962afe9ca703d4f42e7ee0f386761c77d133e0a92a8314345f7d"],
      [4194363,6291525,"dde5344dd11b438db45be438fe45304806d0856e773b4a68ea519f74b57fdbdc"],
      [6291527,8388689,"c52ab0ccea6f76a860f3af9763a1b2b043e7f78ca13929782801d8904f3b78e3"],
      [8388691,10464657,"730ddef2b9e52f1a4debc89a5c8beb1c891d49041b89a10f852b8598c3ead53e"],
    ]},
    encode:{size:23082942,parts:[
      [37,2097199,"3f0a0895501ffdd51ca88287ef4c621d8d5bfefd7855495bfca45a455a9dc5ab"],
      [2097201,4194363,"141c72debe6096962a0deec88e4ac23946bd4447be3494f7360ff3e0eec07b2c"],
      [4194365,6291527,"d4a8e3bc06cb246fd378b7356f8bffcc917a5047826e5f58dbd249d32b4eaa6c"],
      [6291529,8388691,"efa3220124ec55acb1dc7340d7d2da7830bc38d4e017d9aed97cbb3e508ef41f"],
      [8388693,10485855,"fbae5aa411571776f902e9d244674010bbabf87ee1d37cd4644ac24b51699c9c"],
      [10485857,12583019,"0b4c0836c31fc6aae7aa4f41b2ad19c76217287f81c9f65edcfeac15bbf58e0a"],
      [12583021,14680183,"72f215f0e40f8efa50cd6ac2fe76e77ee754e695ceb383bef0e91691f7dff4f6"],
      [14680185,16777347,"e299eecb974dd877a826a177010008b539cd05adee71f08a88217cbbd7db32de"],
      [16777349,18874511,"4ebca854d79eb723aab962d0b714604e438fae0109d6ae32425caf78c9088398"],
      [18874513,20971675,"029a8bd20060806cfce82fd9b341d8fcd40e5b5b020d3c49b5579cedbe7af508"],
      [20971677,23068839,"69f8eefdaa2458c6702b4cdc9b1a19a64a4312830f48fbd677b61366768b459d"],
      [23068841,25166003,"8f1a512067556eaac9c35f73238293019aa3ee23143c53b98df2a0f3af30b4c2"],
      [25166005,27263167,"affed320cfccaf13bbe173c0125990ea4ea781e5403fb1f2ce42733042b614d0"],
      [27263169,29360331,"8e16f1cd8131924e2b451b41c6658ff05eacd01b3ff8f8b5950ae654e70ef47c"],
      [29360333,30777468,"4e32ad9f90c1a1f02d3cf0ae396d6768e9b17f3decf1353c166a44810e8e5991"],
    ]},
    decode:{size:40527613,parts:[
      [37,2097199,"3d01d493228031c043ecff180c5f4f731378e4f463c3589021495e6a8f7ea916"],
      [2097201,4194363,"1b15606b6ac059f403b144a365e709f4ad0c026f53bc5342078a9f054b13018f"],
      [4194365,6291527,"70340fac359ce611a3ae2849cf36b8c2b3a850cf227d0d08874e01948148ab4f"],
      [6291529,8388691,"16ae6d4a49428aeec860d1a868ed880559b6cc243c1deb5d5fbfd1ee7dffc076"],
      [8388693,10485855,"ec387cedf12c900da66d19951c597d4cdc72193bbd32557b1bc0b7f8ecd50081"],
      [10485857,12583019,"4d50797d24ba3c8306cc253e92253d5a1888a125bd5571aa5c550ac6ccc7a95c"],
      [12583021,14680183,"caa98f6c0432d02808991dc02c3d9e8987670c42e64390dca41a84caa42a8f44"],
      [14680185,16777347,"4daa1116fbed12d47f55ff1300cd3c241f7de45c57efa41cba487e02366e8323"],
      [16777349,18874511,"02d5d256f9ef00ee326383baf2c3e99dd4fae916fb983a898cda7864aa6d505b"],
      [18874513,20971675,"e63ac9527c405d5a7f49e51848641bde24dc0c0dd7757c4723f0d1a6c300c429"],
      [20971677,23068839,"f9cdef550bec9201cb6e8a8c433ca3eb572a9f9d04e7be49ea4ea5744ac97bc3"],
      [23068841,25166003,"1d25ecd2befff6cca2628b82ab8e1a035459afb1fa30c7c54189aad338871504"],
      [25166005,27263167,"91774fcb84da7f61f6749a5ca96344cc5f4763a757c784572fa8116d3c1f2980"],
      [27263169,29360331,"136ab4483ac7b40467b5fc347de3a0eb8fac51d02cf45646f007871c3fa5f08a"],
      [29360333,31457495,"f43e054c5a043c6578433dcea0678fb3510317c5b9e441fd8c53fbebf32f8546"],
      [31457497,33554659,"64ec898c0320ea395863cefd50c6ee81a706d4f8c3c654ad8a8e1107e76d8f0b"],
      [33554661,35651823,"7a52a862997d54896d6cb1cb7c6d17ffc008b876ad8deb47089e52c64f6dbdc9"],
      [35651825,37748987,"b7af01007104f8640009627eec5ea7384e0b6dafec80c2129111eab556fd1e48"],
      [37748989,39846151,"f7fc1b134fa51b9012aa62fcd77148a51d7a0abccf824f0bb820279071ab22f9"],
      [39846153,41943315,"6cda9d753ed230517e5d51bffd4df90c6813e5cfba327dc2bcaa28f27484c492"],
      [41943317,44040479,"fdb6bdb96c9385804be5ea5a5b660d9951d06634eb707a4693c5aa64950b7fe4"],
      [44040481,46137643,"0ad97d0ec3a210fddcab35b829cce146ccab7d7b798af7b1bce33e681cf0d016"],
      [46137645,48234807,"204fc674e0962d353861da859571bf95b58f3c1fd68b27d420c10eb5a378adcb"],
      [48234809,50331971,"32847635ab0f6f1aacde8853b8c67ae3f87ce81495156b94a917a10a06c9dc96"],
      [50331973,52429135,"a93728fc03437d29d46736dfda25bc2b4a66ee1a67f0ba10141a6f82f6a9596d"],
      [52429137,54037167,"e79b569257755a8eac01733dce3554dd3fa339ff62bbb91871dead624b3112b0"],
    ]},
  };
  /* END POSTIE RANGES */
  const rangeCache='postie-ocr-parts-v1';
  const sliceSize=4*384*1024;
  const labels={runtime:'local reader',wasm:'OCR runtime',detect:'PaddleOCR detector',
    read:'PaddleOCR reader',tokens:'handwriting dictionary',encode:'TrOCR encoder',decode:'TrOCR reader'};
  async function verified(bytes,hash){
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===hash;
  }
  async function onlineAsset(name,signal,notify){
    const {size,parts}=ranges[name],out=new Uint8Array(size);
    const url=new URL('scan-data/'+name+'.js',document.baseURI);
    const check=()=>{if(signal.aborted)throw Error('Reader stopped');};
    let cache=null,full=null,count=0,index=0;
    try{cache=await caches.open(rangeCache);}catch{/* Private browsing may disable storage. */}
    function update(retry=false){
      check();
      notify((retry?'Retrying ':'Loading ')+labels[name]+' · '+count+' of '+parts.length+' parts ready');
    }
    async function obtain(begin,end){
      // A plain local HTTP server may ignore Range. In that case, reuse
      // its one complete response for all remaining parts of this file.
      if(!full){
        const request=new AbortController(),abort=()=>request.abort();
        signal.addEventListener('abort',abort,{once:true});
        const timer=setTimeout(abort,45000);
        try{
          check();
          const r=await fetch(url,{headers:{Range:'bytes='+begin+'-'+end},
            cache:'no-store',signal:request.signal,credentials:'same-origin'});
          if(r.status===206){
            if(!r.headers.get('Content-Range')?.startsWith('bytes '+begin+'-'+end+'/'))throw Error('Incorrect model range');
            const bytes=await r.arrayBuffer();
            if(bytes.byteLength!==end-begin+1)throw Error('Incomplete model range');
            return bytes;
          }
          if(r.status!==200)throw Error('Reader download '+r.status);
          const bytes=await r.arrayBuffer();
          if(bytes.byteLength!==parts.at(-1)[1]+5)throw Error('Incomplete reader file');
          full=bytes;
        }finally{
          clearTimeout(timer);signal.removeEventListener('abort',abort);
        }
      }
      return full.slice(begin,end+1);
    }
    async function part(i){
      const [start,end,hash]=parts[i],key=url.href+'?postie-ocr='+hash;
      const target=out.subarray(i*sliceSize,(i+1)*sliceSize);
      check();
      if(cache){
        try{
          const saved=await cache.match(key);
          if(saved){
            const bytes=await saved.arrayBuffer();
            if(bytes.byteLength===target.length&&await verified(bytes,hash)){
              target.set(new Uint8Array(bytes));count++;update();return;
            }
            await cache.delete(key);
          }
        }catch{/* Retry from the original source if storage is unavailable. */}
      }
      for(let attempt=0;attempt<4;attempt++){
        check();
        if(attempt){
          update(true);
          await new Promise(resolve=>setTimeout(resolve,400*2**attempt));
          check();
        }
        try{
          const raw=await obtain(start,end);
          const array=JSON.parse('['+new TextDecoder().decode(raw)+']');
          const bytes=decodeParts(array);
          if(bytes.length!==target.length||!await verified(bytes,hash))throw Error('Model check failed');
          check();target.set(bytes);
          if(cache){
            try{await cache.put(key,new Response(bytes));}catch{/* Storage can fill up during a batch. */}
          }
          count++;update();return;
        }catch(e){
          check();full=null;
          if(attempt===3||navigator.onLine===false)throw e;
        }
      }
    }
    update();
    await part(index++);
    // A few requests at once keep the first scan responsive on mobile.
    const next=async()=>{while(index<parts.length)await part(index++);};
    await Promise.all([next(),next(),next()]);
    return out;
  }
  // Local files work without a server. On the website, read the payload
  // as data so a truncated download can never execute as a script.
  function asset(key,signal,notify){
    if(!assetNames.has(key))throw Error('Invalid asset name');
    const embedded=document.getElementById('model-'+key);
    if(embedded)return Promise.resolve(decodeParts(JSON.parse(embedded.textContent)));
    if(/^https?:$/.test(location.protocol)&&globalThis.crypto?.subtle)return onlineAsset(key,signal,notify);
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
    let requests=new AbortController();
    function stop(){
      epoch++;clearTimeout(timeout);
      requests.abort();requests=new AbortController();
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
      const download=key=>asset(key,requests.signal,msg=>{
        if(version===epoch){arm();progress(msg);}
      });
      progress('Loading the local reader…');
      const runtime=JSON.parse(new TextDecoder().decode(await download('runtime')));
      if(version!==epoch)throw Error('Reader stopped');
      const url=URL.createObjectURL(new Blob([runtime.js,'\n;(',workerMain.toString(),')();'],{type:'text/javascript'}));
      try{worker=new Worker(url);}finally{URL.revokeObjectURL(url);}
      worker.onmessage=async({data})=>{
        if(version!==epoch)return;
        arm();
        if(data.message){progress(data.message);return;}
        if(data.asset){
          try{
            const bytes=await download(data.asset);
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
