/* One active shift per browser origin. Append actual GPS samples, never matched
 * route positions. All writes to the active record and its samples are atomic. */
(() => {
  'use strict';
  const owner = crypto.randomUUID?.() || Date.now() + '-' + Math.random();
  const key = 'current';
  const timeToLive = 18000;
  const sampleRange = id => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
  const stale = walk => walk.owner !== owner && walk.lease > Date.now();
  function rawFix(pos) {
    const c = pos.coords;
    if (![c.latitude,c.longitude,c.accuracy,pos.timestamp].every(Number.isFinite) ||
      Math.abs(c.latitude)>90 || Math.abs(c.longitude)>180 || c.accuracy<0) return null;
    return {lat:c.latitude, lon:c.longitude, time:pos.timestamp, accuracy:c.accuracy,
      altitude:c.altitude ?? null, altitudeAccuracy:c.altitudeAccuracy ?? null,
      speed:c.speed ?? null, heading:c.heading ?? null};
  }
  function discontinuity(a,b) {
    if (!a) return '';
    if (a.accuracy>50 || b.accuracy>50) return 'weak signal';
    const dt = (b.time - a.time)/1000;
    if (dt > 45) return 'no updates';
    const distance = Math.hypot((b.lat-a.lat)*111200,(b.lon-a.lon)*111200*Math.cos(a.lat*Math.PI/180));
    return distance > Math.max(35,dt*4.5+a.accuracy+b.accuracy) ? 'position jump' : '';
  }
  function geojson(walk,points) {
    const groups = [];
    for (const point of points) {
      if (!groups.length || point.breakBefore) groups.push([]);
      groups.at(-1).push(point);
    }
    const iso = ms => new Date(ms).toISOString();
    return {
      type:'FeatureCollection', name:'Postie walk ' + walk.day.date,
      shift:{...walk.day,started:iso(walk.started),finished:iso(walk.ended),timeZone:walk.zone,
        reason:walk.reason, pointCount:walk.count},
      features:groups.map((group,index)=>{
        const coords=group.map(p=>[p.lon,p.lat]);
        return {type:'Feature',
          geometry:coords.length===1?{type:'Point',coordinates:coords[0]}:{type:'LineString',coordinates:coords},
          properties:{segment:index+1,breakBefore:group[0].breakBefore||null,
            readings:group.map(p=>({time:iso(p.time),timestamp:p.time,accuracy:p.accuracy,
              altitude:p.altitude,altitudeAccuracy:p.altitudeAccuracy,speed:p.speed,heading:p.heading}))}};
      })
    };
  }
  function open() {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open('postie-walks',1);
      request.onupgradeneeded=()=>{
        const db=request.result;
        db.createObjectStore('active');
        db.createObjectStore('walks',{keyPath:'id'});
        db.createObjectStore('samples',{keyPath:['id','n']});
      };
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(Error('Close the other Postie tab and try again.'));
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>db.close();
        resolve(connect(db));
      };
    });
  }
  function connect(db) {
    function read(store,fn) {
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(store,'readonly'), request=fn(tx.objectStore(store));
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(tx.error);
      });
    }
    function change(fn) {
      return new Promise((resolve,reject)=>{
        const tx=db.transaction(['active','walks','samples'],'readwrite');
        const active=tx.objectStore('active'), request=active.get(key);
        let result, failure;
        request.onsuccess=()=>{
          try {
            result=fn(request.result,active,tx.objectStore('walks'),tx.objectStore('samples'));
          } catch(err) { failure=err; tx.abort(); }
        };
        tx.oncomplete=()=>resolve(result);
        tx.onabort=()=>reject(failure || tx.error || Error('Could not store the walk.'));
      });
    }
    function update(id,mode,data) {
      return change((walk,active,walks,samples)=>{
        if (!walk || walk.id!==id) throw Error('This walk has already ended.');
        const now=Date.now();
        if (mode==='auto' && now < walk.day.until) return walk;
        // A pending callback may arrive as pause releases the writer lease.
        if (mode==='sample' && walk.state!=='recording') return null;
        if (mode!=='auto' && (stale(walk) || (mode==='sample' && walk.owner!==owner))) {
          throw Error('The walk is active in another tab.');
        }
        if (mode==='finish' || mode==='auto' || (now>=walk.day.until && mode!=='sample')) {
          walk.ended=Math.min(now,walk.day.until);
          walk.reason=now>=walk.day.until?'scheduled end':'finished';
          walk.state='finished';
          delete walk.owner;
          delete walk.lease;
          delete walk.pending;
          delete walk.last;
          if (walk.count) walks.add(walk);
          active.delete(key);
          return walk;
        }
        let point=null;
        if (mode==='sample') {
          if (!data || data.time < walk.since ||
              data.time>=walk.day.until || (walk.last && data.time<=walk.last.time)) return null;
          point={...data,id,n:walk.count,
            breakBefore:walk.count?(walk.pending || discontinuity(walk.last,data)):''};
          if (point.breakBefore) walk.gaps++;
          walk.pending='';
          samples.add(point);
          walk.last=point;
          walk.count++;
        } else if (mode==='pause' || mode==='sleep') {
          walk.state=mode==='pause'?'paused':'interrupted';
          walk.pending=mode==='pause'?'paused':'app hidden';
          walk.owner=null;
          walk.lease=0;
        } else if (mode==='resume') {
          walk.state='recording';
          walk.owner=owner;
          walk.since=now;
          walk.pending ||= 'recording resumed';
        } else if (mode==='gap') {
          walk.pending ||= data;
        } else if (mode==='beat' && (walk.state!=='recording'||walk.owner!==owner)) {
          throw Error('GPS paused. Check the active walk.');
        }
        if (walk.owner===owner) walk.lease=now+timeToLive;
        active.put(walk,key);
        return mode==='sample'?{walk,point}:walk;
      });
    }
    return {
      active:()=>read('active',s=>s.get(key)),
      list:()=>read('walks',s=>s.getAll()).then(items=>items.sort((a,b)=>b.started-a.started)),
      points:id=>read('samples',s=>s.getAll(sampleRange(id))),
      start:day=>change((existing,active)=>{
        if (existing) throw Error('A walk is already in progress. Resume it or finish it first.');
        const now=Date.now();
        if (!(day.from<=now && now<day.until)) throw Error('Choose working hours that include the current time.');
        const walk={id:owner+'-'+now,day,started:now,since:now,owner,state:'recording',
          zone:Intl.DateTimeFormat().resolvedOptions().timeZone,lease:now+timeToLive,count:0,gaps:0};
        active.add(walk,key);
        return walk;
      }),
      update,
      remove:id=>change((walk,active,walks,samples)=>{
        if (walk?.id===id) throw Error('Finish the walk first.');
        samples.delete(sampleRange(id));
        walks.delete(id);
      })
    };
  }
  window.WalkStore={open,rawFix,geojson,busy:stale};
})();
