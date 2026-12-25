/* Walking guidance for the Debden artwork. All distances are approximate metres.
   The graph is local. No geocoder, network calls, form submission or GPS storage. */
(() => {
  'use strict';
  const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const number=s=>/^\d+[A-Z]?$/.test(s);
  const compass=['north','north-east','east','south-east','south','south-west','west','north-west'];
  function bearing(a,b){return (Math.atan2(b.x-a.x,a.y-b.y)*180/Math.PI+360)%360;}
  function points(row) {
    if(row.point)return [{x:row.point[0],y:row.point[1]}];
    return Array.from(row.path[0].matchAll(/(-?[\d.]+),(-?[\d.]+)/g),m=>({x:+m[1],y:+m[2]}));
  }
  function along(pts,fraction){
    let left=0;
    for(let i=1;i<pts.length;i++)left+=distance(pts[i-1],pts[i]);
    left*=fraction;
    for(let i=1;i<pts.length;i++){
      const d=distance(pts[i-1],pts[i]);
      if(left<=d&&d)return lerp(pts[i-1],pts[i],left/d);
      left-=d;
    }
    return pts.at(-1);
  }
  // The photos give a sequence, not door coordinates. Keep estimates on the
  // appropriate labelled pass. Split known return trips at the turnaround.
  // For Foxley, use the western footpath for the middle numbers. No household
  // points are bundled. All anchors below are vertices on the frame artwork.
  function approach(row,value) {
    if(!row||!row.numbers.includes(value)||/^PO Box|^\[/.test(value))return null;
    let path=points(row);
    if(row.point)return path[0];
    if(row.id==='R15')return path[0]; // only the Willingale Road approach is connected
    if(row.shared)return along(path,.5);
    if(!number(value)){
      if(value==='The Cottage Loaf')return lerp(path[2],path[3],.32);
      return path.at(-1);
    }
    let nums=row.numbers.filter(number);
    if(row.id==='H15'){
      // Exclude repeated spurs in the frame line. The loops here wrap
      // from the north path around the west end to the south path.
      const n=Number(value);
      if(n<=4)return along([path[0],path[1],path[6]],(n-1)/3);
      if(n<=9)return along([path[8],path[9],path[12],path[13]],(n-5)/4);
      return along([path[13],path[18],path[19]],(n-9)/3);
    }
    if(row.id==='R28')path=path.slice(0,3); // school follows the numbered run
    const turns={H01:[16,4],H08:[10,4],H17:[10,4],H26:[16,3]};
    if(turns[row.id]){
      const [n,vertex]=turns[row.id],out=nums.indexOf(value)<n;
      nums=out?nums.slice(0,n):nums.slice(n);
      path=out?path.slice(0,vertex+1):path.slice(vertex);
    }
    // Preserve gaps in the one-way runs with missing or covered labels.
    const gap=['R12','R25','H12','H18'].includes(row.id);
    const ratio=gap?(Number(value)-Number(nums[0]))/(Number(nums.at(-1))-Number(nums[0])):
      nums.length===1 ? .5 : nums.indexOf(value)/(nums.length-1);
    return along(path,ratio);
  }
  function project(p,edge){
    const {a,b,length}=edge;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*(b.x-a.x)+(p.y-a.y)*(b.y-a.y))/(length*length)));
    // The network is rounded to decimetres. Treat a projection almost at a
    // junction as the junction itself to avoid a sub-metre first or last turn.
    const q=t*length<.4?a:(1-t)*length<.4?b:lerp(a,b,t);
    return {x:q.x,y:q.y,edge,offset:distance(p,q)};
  }
  const roadName=edge=>edge.name || (edge.kind==='steps'?'the steps':edge.kind==='path'?'the footpath':'the access road');
  function steps(legs) {
    if(!legs.length)return [];
    const facing=bearing(legs[0].a,legs[0].b);
    const head=compass[Math.round(facing/45)%8];
    const list=[{at:0,action:'head',angle:facing,road:roadName(legs[0].edge),
      text:'Head '+head+' on '+roadName(legs[0].edge)}];
    let at=0;
    for(let i=1;i<legs.length;i++){
      const from=legs[i-1],to=legs[i];
      at+=from.length;
      const a=from.edge,b=to.edge;
      const turn=(bearing(to.a,to.b)-bearing(from.a,from.b)+540)%360-180;
      const angle=Math.abs(turn),road=roadName(b);
      const junction=to.a.degree>2;
      const changed=roadName(a)!==road;
      // Ignore bends along a single way and changes between OSM fragments.
      if(!changed && (!junction || angle<35))continue;
      const side=turn<0?'left':'right';
      const action=angle<24?'straight':angle>=155?'back':side;
      const verb=action==='straight'?'Continue':action==='back'?'Turn back':
        (angle<55?'Bear ':'Turn ')+side;
      const text=verb+(changed?' onto ':' on ')+road;
      list.push({at,action,angle:action==='straight'?0:action==='back'?180:side==='left'?-90:90,
        text,road,x:to.a.x,y:to.a.y});
    }
    return list;
  }
  function create(net,frameData){
    const vertices=net.vertices.map(([x,y],id)=>({x,y,id,adj:[]}));
    const edges=net.edges.map(([i,j,w],id)=>{
      const a=vertices[i],b=vertices[j],[name,kind]=net.ways[w];
      const edge={id,a,b,name,kind,length:distance(a,b)};
      a.adj.push({next:b,edge});b.adj.push({next:a,edge});
      return edge;
    });
    vertices.forEach(v=>{v.degree=v.adj.length;});
    function nearest(p,candidates=edges){
      let best=null;
      for(const e of candidates){
        const at=project(p,e);
        if(!best||at.offset<best.offset)best=at;
      }
      return best;
    }
    function destination(row,value){
      const p=approach(row,value);
      if(!p)return null;
      const end=nearest(p);
      if(!end||end.offset>22)return null;
      const shared=!!row.shared||row.name==='Middleton Court'||row.id==='R15';
      let note=shared?'Shared approach. Check the entrance on site.':
        !number(value)?'Approximate approach. Check the entrance on site.':
        'Estimated street position. Check the house number on arrival.';
      if(row.id==='H05')note='Street inferred from label colour. Check the street and number.';
      if(row.id==='R15')note='Route ends on Willingale Road. Check the entrance to the close.';
      return {row,value,end,note};
    }
    // Reverse Dijkstra from the point on the destination edge. Both ends
    // are valid. Reuse the shortest-path tree as the walker changes streets.
    function plan(dest) {
      const goal=dest.end;
      const cost=new Float64Array(vertices.length).fill(Infinity);
      const next=new Array(vertices.length);
      const pool=new Set();
      function relax(v,total,to,edge){
        if(total>=cost[v.id])return;
        cost[v.id]=total;next[v.id]={to,edge};pool.add(v);
      }
      for(const v of [goal.edge.a,goal.edge.b])relax(v,distance(v,goal),goal,goal.edge);
      while(pool.size){
        let v;
        for(const node of pool)if(!v||cost[node.id]<cost[v.id])v=node;
        pool.delete(v);
        for(const {next:u,edge} of v.adj)relax(u,cost[v.id]+edge.length,v,edge);
      }
      function walk(start){
        const edge=start.edge;
        const legs=[];
        let length=0;
        function append(a,b,e){
          const d=distance(a,b);
          if(d<1e-7)return;
          legs.push({a,b,edge:e,length:d});length+=d;
        }
        if(edge===goal.edge)append(start,goal,edge);
        else {
          const via=v=>distance(start,v)+cost[v.id];
          let v=via(edge.a)<=via(edge.b)?edge.a:edge.b;
          if(!Number.isFinite(cost[v.id]))return null;
          append(start,v,edge);
          while(v!==goal){
            const hop=next[v.id];
            append(v,hop.to,hop.edge);
            v=hop.to;
          }
        }
        // Discard connections to internal adjacency lists before rendering.
        const trim=({x,y})=>({x,y});
        return {points:[trim(start),...legs.map(l=>trim(l.b))],distance:length,
          steps:steps(legs),edgeIds:legs.map(l=>l.edge.id),offset:start.offset};
      }
      const inMap=p=>p&&p.x>=0&&p.y>=0&&p.x<=frameData.w&&p.y<=frameData.h;
      let previous=null;
      function route(fix,preview=false){
        if(!preview && fix && (!Number.isFinite(fix.accuracy)||fix.accuracy>30)){
          previous=null;return {state:'weak'};
        }
        if(!inMap(fix)){previous=null;return {state:'outside'};}
        let start=nearest(fix);
        if(!start||start.offset>30){previous=null;return {state:'away'};}
        let changed=false;
        if(previous&&!preview){
          // A few metres of drift at a fork should not switch to a parallel road.
          // Compare the remaining legs, not infinitely extended road lines.
          let keep=null;
          for(let k=0;k<previous.edgeIds.length;k++){
            const a=previous.points[k],b=previous.points[k+1];
            const snap=project(fix,{a,b,length:distance(a,b)});
            if(!keep||snap.offset<keep.offset)keep={offset:snap.offset,id:previous.edgeIds[k]};
          }
          if(keep&&keep.offset<=start.offset+Math.min(5,fix.accuracy*.6))
            start=project(fix,edges[keep.id]);
          else if(keep&&keep.offset>Math.max(14,fix.accuracy))changed=true;
        }
        const path=walk(start);
        if(!path){previous=null;return {state:'away'};}
        if(!preview)previous=path;
        const near=!preview && path.distance<=15 && fix.accuracy<=15 && distance(fix,goal)<=20;
        if(!preview && path.distance<=15 && !near)return {state:'uncertain'};
        // Don't issue a turn as if the phone were already on the road.
        // Never join a doorstep to a road with an invented straight segment.
        const join=!preview&&start.offset>15;
        return {...path,state:preview?'preview':near?'near':join?'join':'live',changed};
      }
      // The multi-stop solver uses the same shortest-path tree, without
      // building turn instructions for every pair of parcel destinations.
      function metresFrom(start){
        if(start.edge===goal.edge)return distance(start,goal);
        const {a,b}=start.edge;
        return Math.min(distance(start,a)+cost[a.id],distance(start,b)+cost[b.id]);
      }
      return {route,metresFrom,walkFrom:walk,reset(){previous=null;}};
    }
    const frameStart=key=>points(frameData.route.find(r=>r.id===key+'01'))[0];
    function startingPoint(p){
      if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>frameData.w||p.y>frameData.h)return null;
      const point=nearest(p);
      return point?.offset<=30?point:null;
    }
    return {destination,plan,frameStart,startingPoint};
  }
  window.PostieGuide={create};
})();
