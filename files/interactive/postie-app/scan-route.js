/* Shortest mapped walking loops and open walks. Table index 0 is the
   selected start. Every other index represents one verified delivery stop. */
(function(root){
  'use strict';
  function length(order,cost,loop){
    let total=0,prev=0;
    for(const i of order){total+=cost[prev][i];prev=i;}
    return total+(loop?cost[prev][0]:0);
  }
  // Held–Karp dynamic programming. Keep the exact solver bounded on phones.
  function exact(cost,loop){
    const n=cost.length-1,masks=1<<n;
    const dp=new Float64Array(masks*n).fill(Infinity),from=new Int8Array(masks*n).fill(-1);
    for(let i=0;i<n;i++)dp[(1<<i)*n+i]=cost[0][i+1];
    for(let mask=1;mask<masks;mask++){
      for(let bit=mask;bit;bit&=bit-1){
        const j=31-Math.clz32(bit&-bit),left=mask^(1<<j),pos=mask*n+j;
        for(let prev=left;prev;prev&=prev-1){
          const i=31-Math.clz32(prev&-prev),v=dp[left*n+i]+cost[i+1][j+1];
          if(v<dp[pos]){dp[pos]=v;from[pos]=i;}
        }
      }
    }
    let mask=masks-1,end=-1,minimum=Infinity;
    for(let i=0;i<n;i++){
      const value=dp[mask*n+i]+(loop?cost[i+1][0]:0);
      if(value<minimum){end=i;minimum=value;}
    }
    const order=[];
    while(end>=0){
      order.push(end+1);
      const i=from[mask*n+end];
      mask^=1<<end;end=i;
    }
    return order.reverse();
  }
  function closest(cost){
    const used=new Uint8Array(cost.length),order=[];
    let here=0;
    while(order.length<cost.length-1){
      let next=-1;
      for(let i=1;i<cost.length;i++)if(!used[i]&&(next===-1||cost[here][i]<cost[here][next]))next=i;
      used[next]=1;order.push(next);here=next;
    }
    return order;
  }
  // The Debden graph is undirected. Reversing a segment preserves its
  // internal length, and an open route has no edge beyond its final stop.
  function improve(seed,cost,loop){
    const seq=seed.slice(),n=seq.length;
    for(let pass=0;pass<20;pass++){
      let any=false;
      for(let a=0;a<n-1;a++){
        const u=a?seq[a-1]:0,v=seq[a];
        let best=-.01,to=-1;
        for(let b=a+1;b<n;b++){
          const x=seq[b],y=seq[b+1]??0;
          const delta=cost[u][x]-cost[u][v]+(y||loop?cost[v][y]-cost[x][y]:0);
          if(delta<best){best=delta;to=b;}
        }
        if(to<0)continue;
        for(let i=a,j=to;i<j;i++,j--)[seq[i],seq[j]]=[seq[j],seq[i]];
        any=true;
      }
      if(!any)break;
    }
    return seq;
  }
  function solve(cost,loop,frame){
    const n=cost.length-1,baseline=frame||Array.from({length:n},(_,i)=>i+1);
    const shortest=n<=14;
    const candidates=shortest?[exact(cost,loop)]:[baseline,baseline.slice().reverse(),closest(cost)].map(s=>improve(s,cost,loop));
    const value=o=>length(o,cost,loop);
    const order=candidates.reduce((a,b)=>value(b)<value(a)?b:a);
    if(new Set(order).size!==n||!Number.isFinite(value(order)))throw Error('A walking connection could not be found. Check the stops.');
    return {order,exact:shortest,distance:value(order),frameDistance:value(baseline)};
  }
  async function plan({router,stops,origin,loop,progress=()=>{},cancelled=()=>false}){
    if(!stops.length)throw Error('Confirm an address to plan a walk.');
    const start=router.startingPoint(origin);
    if(!start)throw Error('Choose a point on the Debden walking network or use a frame start.');
    const points=[start,...stops.map(s=>s.choice.end)];
    const matrix=points.map(()=>new Float64Array(points.length));
    const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
    for(let i=1;i<points.length;i++){
      if(i%24===1){
        progress('Measuring footpaths · '+i+' of '+stops.length);
        await tick();if(cancelled())return null;
      }
      const tree=router.plan(stops[i-1].choice);
      for(let j=0;j<i;j++){
        const d=tree.metresFrom(points[j]);
        if(!Number.isFinite(d))throw Error('No walking connection to '+stops[i-1].title+'. Check this stop.');
        matrix[i][j]=matrix[j][i]=d;
      }
    }
    const frame=stops.map((s,i)=>i+1).sort((a,b)=>stops[a-1].rank-stops[b-1].rank);
    progress('Choosing the stop order…');await tick();if(cancelled())return null;
    const result=solve(matrix,loop,frame);
    const index=loop?result.order.concat(0):result.order;
    const legs=[];
    let prev=start;
    for(let step=0;step<index.length;step++){
      if(step%32===0){await tick();if(cancelled())return null;}
      const id=index[step],stop=id?stops[id-1]:{title:'Return to start',items:[],returning:true,
        choice:{row:{id:'Start',name:'Start'},end:start,value:'Start',note:'Return to the mapped starting point.'}};
      const route=router.plan(stop.choice).walkFrom(prev);
      if(!route)throw Error('No walking connection to '+stop.title+'.');
      legs.push({...stop,metres:route.distance,points:route.points});
      prev=points[id];
    }
    return {...result,legs,loop,start};
  }
  root.PostieTour={solve,length,plan};
})(globalThis);
