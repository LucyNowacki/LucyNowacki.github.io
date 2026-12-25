/* The printed box plan and the walking frame are distinct sources. Keep the
   plan in physical order. Numeric endpoints follow the printed direction. */
'use strict';
window.initSorting=function({sections,shelf,isNumber,read,store,el,btn,show,text,toggle}){
  const $=id=>document.getElementById(id);
  const positions={
    top1:'Top row · first from left',top2:'Top row · second from left',
    top3:'Top row · third from left',top4:'Top row · far right',
    left1:'Left side · middle',left2:'Left side · bottom',
    right1:'Right side · middle',right2:'Right side · bottom',
    backL:'Back left',backR:'Back right',frontL:'Front left',frontR:'Front right'
  };
  const plans={
    63:{frame:'Rookwood',boxes:{
      top1:[['Collard Avenue'],['Collard Green']],
      top2:[['Mowbrey Gardens']],
      top3:[['Jessel Drive']],
      top4:[['Burney Drive',[174,128],[163,89]]],
      left1:[['Willingale Road',[174,34,'Evens']]],
      left2:[['Willingale Road',[221,33,'Odds']]],
      right1:[['Burney Drive',[87,21]]],
      right2:[['Mannock Drive',[40,2],[33,39]]],
      backL:[['Rookwood Gardens'],['Rookwood Avenue']],
      backR:[['Willingale Road',[258,176,'Evens']],['Willingale Close']],
      frontL:[['Audley Gardens']],
      frontR:[['Langley Meadows']]
    }},
    64:{frame:'Hanson',boxes:{
      top1:[['Westall Road'],['Prescott Green']],
      top2:[['Westall Road',[18,2]],['Lawton Road']],
      top3:[['Willingale Road',[293,247],[360,260]]],
      top4:[['Rochford Avenue'],['Sandford Avenue']],
      left1:[['Foxley Close'],['Appleton Road'],['Wroth Close']],
      left2:[['Etheridge Road'],['Etheridge Green']],
      backL:[['Hanson Drive']],
      backR:[['Hanson Green'],['Hanson Close']],
      frontL:[['Goldingham Avenue'],['Brady Avenue']],
      frontR:[['Mannock Drive'],['Thatchers Close']]
    }}
  };
  const street=$('sortStreet'),number=$('sortNumber'),board=$('sortBoxes');
  const collator=new Intl.Collator('en-GB',{numeric:true});
  let duty=read('postie.sortDuty','63')==='64'?'64':'63';
  let many=read('postie.sortVolume','normal')==='many';
  let rows,boxes,picked='';
  const formatRange=([a,b,label])=>(label?label+' ':'')+a+' – '+b;
  const describe=entries=>entries.map(([name,...ranges])=>
    [name,...ranges.map(formatRange)].join(' ')).join(' · ');

  function matches(){
    const precise=[],general=[];
    for(const [place,entries] of Object.entries(boxes)){
      for(const [name,...ranges] of entries){
        if(name!==street.value)continue;
        if(!ranges.length){general.push(place);continue;}
        const n=parseInt(number.value,10); // 151A and 151B follow the odd range.
        if(!number.value||ranges.some(([a,b])=>n>=Math.min(a,b)&&n<=Math.max(a,b)&&n%2===a%2))
          precise.push(place);
      }
    }
    // Westall's explicitly numbered box takes precedence over its general box.
    return number.value&&precise.length?precise:general.concat(precise);
  }
  function buildPlan(){
    board.replaceChildren();
    const centre=el('div','sortCentre');
    centre.append(el('strong','sortCaption','Duty '+duty));
    const grid=el('div','sortInner');
    centre.append(grid);
    for(const [place,entries] of Object.entries(boxes)){
      const box=btn('sortBox','',()=>{
        picked=picked===place?'':place;
        street.value='';populateNumbers();render();
        $('sortResult').scrollIntoView({block:'nearest'});
      });
      box.dataset.place=place;
      box.style.gridArea=place;
      box.setAttribute('aria-label',positions[place]+' · '+describe(entries));
      const inner=/^(back|front)/.test(place);
      if(inner)box.append(el('small','sortCorner',positions[place]));
      const content=el('span','sortContents');
      for(const [name,...ranges] of entries){
        const part=el('span','sortEntry',name);
        for(const range of ranges)part.append(el('span','sortRange',formatRange(range)));
        content.append(part);
      }
      box.append(content);
      (inner?grid:board).append(box);
    }
    board.append(centre);
  }
  function populateNumbers(){
    const values=new Set(rows.filter(r=>r.name===street.value)
      .flatMap(r=>r.numbers.filter(isNumber)));
    number.replaceChildren(new Option('All',''));
    for(const n of [...values].sort(collator.compare))number.add(new Option(n,n));
    // Some frame labels are obscured. Let a parcel be matched to a printed
    // range without creating a walking stop or claiming an address exists.
    if(many){
      const extra=new Set();
      for(const [name,...ranges] of Object.values(boxes).flat()){
        if(name!==street.value)continue;
        for(const [a,b] of ranges){
          for(let i=Math.min(a,b);i<=Math.max(a,b);i+=2)
            if(!values.has(String(i)))extra.add(String(i));
        }
      }
      if(extra.size){
        const group=el('optgroup');
        group.label='Box range only · check parcel';
        for(const n of [...extra].sort(collator.compare))group.append(new Option(n,n));
        number.append(group);
      }
    }
    number.disabled=number.options.length===1;
  }
  function buildCatalogue(){
    const name=street.value,n=number.value;
    const names=new Set(rows.map(r=>r.name));
    if(many)for(const entries of Object.values(boxes))for(const [s] of entries)names.add(s);
    street.replaceChildren(new Option('All streets',''));
    for(const s of [...names].sort(collator.compare))street.add(new Option(s,s));
    if(names.has(name))street.value=name;
    populateNumbers();
    if(n&&street.value&&[...number.options].some(o=>o.value===n))number.value=n;
  }
  function shelves(filtered){
    const list=$('sortShelves');
    list.replaceChildren();
    for(const row of filtered){
      const item=el('details','sortRow'),summary=el('summary');
      const badge=el('span','sortBadge',row.id);
      badge.style.setProperty('--strip',row.hex);
      const label=el('span','',row.name);
      label.append(el('small','','Frame · '+shelf(row)+' · '+row.parity));
      summary.append(badge,label);
      const stops=el('div','sortStops');
      for(const n of row.numbers){
        if(!isNumber(n)){
          stops.append(el('span','secondary',n));continue;
        }
        const chip=btn('number',n,()=>{
          street.value=row.name;populateNumbers();number.value=n;render();
          $('sortingView').scrollTop=0;
          $('sortNumber').focus({preventScroll:true});
        });
        chip.setAttribute('aria-pressed',String(n===number.value));
        stops.append(chip);
      }
      item.append(summary,stops);
      item.open=!!number.value;
      list.append(item);
    }
  }
  function result(title,note,warn=false){
    const box=$('sortResult');
    box.classList.toggle('warn',warn);
    box.replaceChildren(el('strong','',title),el('span','',note));
  }
  function render(){
    const name=street.value,n=number.value;
    const filtered=rows.filter(r=>(!name||r.name===name)&&(!n||r.numbers.includes(n)));
    $('sortClear').disabled=!name&&!picked;
    toggle('sortNormal',!many);toggle('sortMany',many);
    toggle('duty63',duty==='63');toggle('duty64',duty==='64');
    show('sortShelves',!many);show('sortFrame',!many);
    show('sortBoxes',many);show('sortPdf',many);
    text('sortFrame',plans[duty].frame+' · '+filtered.length+(filtered.length===1?' section':' sections'));
    const address=[n,name].filter(Boolean).join(' ');
    if(!many){
      text('sortTitle','Top shelves');
      const ref=filtered.map(r=>r.id+' · '+shelf(r)).join(' / ');
      if(n)result('Top shelf · '+address,'Frame reference · '+ref);
      else result('Use the top shelves · No boxes needed',name?'Choose a number or open a section.':'Open a section to see its stops in walking order.');
      shelves(filtered);
    }else{
      $('sortShelves').replaceChildren();
      text('sortTitle','Set out '+Object.keys(boxes).length+' boxes');
      const hits=picked?[picked]:matches();
      for(const b of board.querySelectorAll('button'))
        b.setAttribute('aria-pressed',String(hits.includes(b.dataset.place)));
      if(!name&&!picked)result('Duty '+duty+' · '+plans[duty].frame,'Tap a box or choose a street and number.');
      else if(!hits.length)result('Check the frame · '+address,'No box is listed for this address on the Duty '+duty+' diagram.',true);
      else if(hits.length>1)result(hits.length+' boxes · '+name,'Choose a number to find the right box.');
      else {
        const place=hits[0];
        const source=n&&!filtered.length?'Box range only':'Duty '+duty;
        result(positions[place],picked?describe(boxes[place]):address+' · '+source);
      }
    }
    document.querySelector('.sortWorkspace').scrollTop=0;
    // In portrait the two panels share a scroller. Bring a single match
    // above the walking shortcuts, including on short screens.
    if(many&&name){
      const selected=board.querySelectorAll('[aria-pressed=true]');
      if(selected.length===1)selected[0].scrollIntoView({block:'nearest'});
    }
    if(name)$('sortResult').scrollIntoView({block:'nearest'});
  }
  function setDuty(next){
    duty=next;picked='';street.value='';
    rows=sections.filter(r=>r.id[0]===plans[duty].frame[0]);
    boxes=plans[duty].boxes;
    buildPlan();buildCatalogue();render();
  }
  for(const d of ['63','64'])$('duty'+d).onclick=()=>{
    if(duty!==d){setDuty(d);store('postie.sortDuty',d);}
  };
  function volume(on){
    if(on===many)return;
    many=on;picked='';store('postie.sortVolume',on?'many':'normal');
    buildCatalogue();render();
  }
  $('sortNormal').onclick=()=>volume(false);
  $('sortMany').onclick=()=>volume(true);
  $('sortClear').onclick=()=>{picked='';street.value='';populateNumbers();render();street.focus();};
  street.onchange=()=>{picked='';populateNumbers();render();};
  number.onchange=render;
  setDuty(duty);
};
