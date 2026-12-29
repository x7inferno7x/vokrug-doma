'use strict';
function walkable(t) {
  return openTags(t)&&t.area!=='yes'&&!t.indoor&&(
    ['footway','pedestrian','steps','path','residential','living_street','service','unclassified'].includes(t.highway)
    || (['cycleway','tertiary'].includes(t.highway) && ['yes','designated','permissive'].includes(t.foot)));
}
// Sparse Dijkstra with a binary heap. Never join roads by geometric intersection.
function paths(edges,start) {
  const costs=new Map([[start,0]]), prev=new Map(), q=[[0,start]];
  function push(item) {
    let i=q.length;
    while(i>0) {
      const parent=(i-1)>>1;
      if(q[parent][0]<=item[0]) break;
      q[i]=q[parent];i=parent;
    }
    q[i]=item;
  }
  while(q.length) {
    const [cost,id]=q[0],last=q.pop();
    if(q.length) {
      let i=0;
      while(i*2+1<q.length) {
        let child=i*2+1;
        if(child+1<q.length && q[child+1][0]<q[child][0]) child++;
        if(last[0]<=q[child][0]) break;
        q[i]=q[child];i=child;
      }
      q[i]=last;
    }
    if(cost!==costs.get(id))continue;
    for(const [other,len] of edges.get(id)||[]) {
      const next=cost+len;
      if(next>3600 || next>=(costs.get(other)??Infinity))continue;
      costs.set(other,next);prev.set(other,id);push([next,other]);
    }
  }
  return {costs,prev};
}
// All lengths are metres. Reverse each directed edge once. One Dijkstra
// per category then covers all entrances, including one-way pedestrian paths.
const walkKeys=['metro','school','clinic','park'];
const walkNames={metro:'Вход в метро',school:'Школа',clinic:'Поликлиника',park:'Парк'};
const publicEntry=t=>openTags(t)&&!['no','exit','emergency','service','private','staff','garage'].includes(t.entrance)&&t.exit!=='yes'&&t.access!=='exit'&&t.closed!=='yes';
const isDoor=t=>['yes','main','entrance','staircase'].includes(t.entrance);
const isGate=t=>['gate','swing_gate','kissing_gate','lift_gate'].includes(t.barrier);
// What the mapped object can establish, independently of access or route length.
function siteEvidence(k,obj){
  const t=obj.tags;
  if(k==='school'){
    if(obj.type!=='way')return {site:'point'};
    return {site:t.building&&t.building!=='no'?'building':'grounds'};
  }
  if(k==='clinic'){
    const name=[t.name,t['name:ru']].join(' ').toLowerCase();
    if(/взросл(ая|ых|ое|ого)/.test(name))return {site:'adult'};
    if(/общей практики|семейной медицин/.test(name)||
       /(?:^|;)(?:general|general_practice|family_medicine|internal_medicine)(?:;|$)/i.test(t['healthcare:speciality']||''))return {site:'general'};
    return {site:'unknown'};
  }
  return {};
}
function siteType(t) {
  if(!publicEntry(t))return null;
  const name=[t.name,t['name:ru'],t.description,t['healthcare:speciality']].join(' ').toLowerCase();
  if(t.railway==='subway_entrance')return 'metro';
  if(t.leisure==='park')return 'park';
  if(t.amenity==='school'||(t.building==='school'&&!t.amenity&&/школа|гимназия|лицей/.test(name))){
    if(/младш(ая|ей) школ|начальн(ая|ой) школ|начальны[ех] класс|воскресн|црр|центр развития реб[её]нка|1\s*[-–—]\s*4\s*(кл|класс)/.test(name))return null;
    if(/^(primary|preschool|kindergarten)$/.test(t.school)||/^[01](?:;[01])*$/.test(t['isced:level']))return null;
    if(/дошкольн|детск.*сад|музыкальн|спортивн|автошкол|искусств|хореограф|художеств|языков(ая|ой) школ/.test(name)||t['school:RU']==='kindergarten')return null;
    return 'school';
  }
  if(t.amenity==='clinic'||t.healthcare==='clinic') {
    if(/детск|педиатр|стоматолог|ветеринар|лаборатор|диагностическ|административн|dental|paediatr|pediatr/.test(name)||['dentist','veterinary'].includes(t.amenity)||t.healthcare==='dentist')return null;
    // A general clinic tag alone does not establish an adult primary care service.
    if(/женская консультация|травмпункт|кожно-венеролог|дерматолог|репродукци|диализ|аллерголог|эндокринолог|диспансер|гинеколог|нервных болезней|акушерств|психиатр|нарколог|ревматолог|уролог|онколог|кардиолог|офтальм|косметолог|физиотерап|противотуберкул|при нии|поликлиника\.ру/.test(name))return null;
    const specialty=t['healthcare:speciality']||'';
    if(specialty&&!/(?:^|;)(?:general|general_practice|family_medicine|internal_medicine)(?:$|;)/i.test(specialty))return null;
    if(!/поликлиник|амбулатори|общей практики|семейной медицин/.test(name)&&!specialty)return null;
    return 'clinic';
  }
  return null;
}
function pointInside(p,ring) {
  let inside=false;
  for(let i=1;i<ring.length;i++){
    const [x,y]=ring[i-1],[u,v]=ring[i];
    if((y>p[1])!==(v>p[1])&&p[0]<x+(u-x)*(p[1]-y)/(v-y))inside=!inside;
  }
  return inside;
}
function nearbyGeometry(outline,ways) {
  const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  const x0=Math.min(...xs)-36,x1=Math.max(...xs)+36,y0=Math.min(...ys)-36,y1=Math.max(...ys)+36;
  const near=(a,b)=>Math.min(a[0],b[0])<=x1&&Math.max(a[0],b[0])>=x0&&Math.min(a[1],b[1])<=y1&&Math.max(a[1],b[1])>=y0;
  const blocks=[];
  for(const w of ways) {
    const t=w.tags;
    if(!(t.building||t.barrier||t.natural==='water'||t.waterway||lineType(t)||t.railway==='tram'))continue;
    for(let j=1;j<w.points.length;j++)if(near(w.points[j-1],w.points[j]))blocks.push([w.points[j-1],w.points[j]]);
  }
  for(let j=1;j<outline.length;j++)blocks.push([outline[j-1],outline[j]]);
  const clear=(from,to)=>{
    const gap=dist(from,to);
    if(gap<0.005)return true;
    const nudge=from.map((c,i)=>c+(to[i]-c)*Math.min(0.02/gap,0.1));
    if(pointInside(nudge,outline)||pointInside(to,outline))return false;
    return !blocks.some(([a,b])=>!beyond(nudge,to,a,b,0.001)&&segment(nudge,to,a,b).value<0.001);
  };
  return {near,clear};
}
function routing(home,ways,nodes,xy,outline) {
  const reverse=new Map(),coords=new Map(),tags=new Map(nodes.map(n=>[n.id,n.tags||{}])),outgoing=new Set();
  const {near,clear}=nearbyGeometry(outline,ways),segments=[];
  const add=(i,j,len)=>{
    if(!reverse.has(j))reverse.set(j,[]);
    reverse.get(j).push([i,len]);outgoing.add(i);
  };
  for(const w of ways) {
    if(!walkable(w.tags))continue;
    const t=w.tags, forward=t['oneway:foot']!=='-1',back=!['yes','1','true'].includes(t['oneway:foot']);
    const level=(!t.bridge||t.bridge==='no')&&(!t.tunnel||t.tunnel==='no')&&(!t.layer||+t.layer===0)&&(!t.level||+t.level===0);
    for(let i=1;i<w.nodes.length;i++){
      const a=w.nodes[i-1],b=w.nodes[i],p=w.points[i-1],q=w.points[i];
      if(!openTags(tags.get(a))||!openTags(tags.get(b)))continue;
      const len=dist(p,q);if(!(len>0))continue;
      coords.set(a,p);coords.set(b,q);
      if(forward)add(a,b,len);if(back)add(b,a,len);
      if(level&&near(p,q))segments.push({a,b,p,q,forward,back});
    }
  }
  function origin(e){
    if(e&&(!openTags(tags.get(e.id))||!publicEntry(tags.get(e.id)||{})))return null;
    if(e&&outgoing.has(e.id))return {id:e.id,point:coords.get(e.id),gap:0,exact:true,choices:[[e.id,0]]};
    const ref=e?xy(e):null;
    let best=null;
    for(const s of segments){
      let gap=Infinity,p,q;
      if(ref){p=ref;q=closest(p,s.p,s.q);gap=dist(p,q);}
      else for(let j=1;j<outline.length;j++){
        if(beyond(outline[j-1],outline[j],s.p,s.q,Math.min(gap,best?.gap??35)))continue;
        const r=segment(outline[j-1],outline[j],s.p,s.q);
        if(r.value<gap){gap=r.value;[p,q]=r.path;}
      }
      if(gap>35||(best&&gap>=best.gap)||!clear(p,q))continue;
      const choices=[];
      if(s.forward||dist(q,s.q)<0.001)choices.push([s.b,dist(q,s.q)]);
      if(s.back||dist(q,s.p)<0.001)choices.push([s.a,dist(q,s.p)]);
      best={id:e?.id||null,point:q,from:p,gap,exact:false,choices};
    }
    return best;
  }
  const entries=home.entry?home.entries.filter(e=>e.id===home.entry):home.entries;
  const starts=entries.length?entries.map(origin):home.entry?[null]:[origin(null)];
  const targets=Object.fromEntries(walkKeys.map(k=>[k,new Map()]));
  const observed=Object.fromEntries(walkKeys.map(k=>[k,0]));
  const places={school:[],clinic:[],park:[]};
  const center=internalPoint(outline)||outline[0];
  function remember(k,obj){
    if(!places[k])return;
    const name=obj.tags.name||obj.tags['name:ru'];
    if(!name)return;
    const points=obj.points||(goodPoint(obj)?[xy(obj)]:[]);
    const metres=points.reduce((best,p)=>Math.min(best,dist(center,p)),Infinity);
    if(metres<=1250)places[k].push({...siteEvidence(k,obj),name:name.slice(0,250),osm:obj.type+'/'+obj.id,metres});
  }
  function target(k,e,id,kind) {
    if(!reverse.has(id)||!publicEntry(tags.get(id)||{}))return;
    const t=e.tags;
    const name=t.name||t['name:ru']||(k==='metro'&&t.ref?'Вход № '+t.ref:walkNames[k]);
    const old=targets[k].get(id);
    if(!old||old.kind==='boundary')targets[k].set(id,{...siteEvidence(k,e),name,kind,osm:e.type+'/'+e.id});
  }
  for(const n of nodes){
    const k=siteType(n.tags);if(!k)continue;
    observed[k]++;remember(k,n);
    if(k==='metro'||isDoor(n.tags))target(k,n,n.id,'door');
  }
  for(const w of ways){
    const k=siteType(w.tags);if(!k||k==='metro')continue;
    observed[k]++;remember(k,w);
    for(const id of w.nodes){
      const t=tags.get(id)||{};
      if(!publicEntry(t))continue;
      if(isDoor(t))target(k,w,id,'door');
      else if(isGate(t))target(k,w,id,'gate');
      else if(k==='park'&&!t.barrier&&!w.tags.barrier&&!['yes','fence','wall'].includes(w.tags.fenced))target(k,w,id,'boundary');
    }
  }
  const report={};
  for(const k of walkKeys){
    const sites=targets[k],reason= !starts.some(Boolean)?'Не найден доступный старт в 35 м':
      !observed[k]?'Нет подходящих объектов в выборке':
      !sites.size?'Нет входа на пешеходной сети':'Путь до входа не найден';
    if(!sites.size||!starts.some(Boolean)){report[k]={reason};continue;}
    reverse.set(-1,[...sites.keys()].map(id=>[id,0]));
    const {costs,prev}=paths(reverse,-1);
    const matches=[];
    for(const s of starts){
      if(!s)continue;
      const best=s.choices.map(([id,d])=>[id,d+(costs.get(id)??Infinity)]).sort((a,b)=>a[1]-b[1])[0];
      if(!best||!Number.isFinite(best[1])||best[1]<=0||best[1]>3600)continue;
      const path=[s.point];let id=best[0];
      for(;;){
        const pt=coords.get(id);
        if(dist(path.at(-1),pt)>0.000001)path.push(pt);
        if(prev.get(id)===-1)break;
        id=prev.get(id);
      }
      const length=path.slice(1).reduce((sum,p,j)=>sum+dist(p,path[j]),0);
      if(!length)continue;
      const goal=sites.get(id);
      matches.push({value:Math.ceil(length/1.25),length,exact:s.exact,path,name:goal.name,osm:goal.osm,
        ...(goal.site?{site:goal.site}:{}),endType:goal.kind,goalId:id,entryId:s.id,gap:s.gap,from:s.from});
    }
    if(!matches.length){report[k]={reason};continue;}
    matches.sort((a,b)=>a.length-b.length);
    const first=matches[0];
    // The fastest path already lives on the report. Keep the others for offline switching.
    const outcomes=matches.map(({entryId,value,exact,gap,goalId,path,from,name,osm,endType,site},i)=>({entryId,value,exact,gap,goalId,
      ...(i?{path,from,name,osm,endType,...(site?{site}:{})}:{})}));
    const complete=matches.length===starts.length;
    const exact=complete&&matches.every(m=>m.exact);
    report[k]={...first,exact,high:matches.at(-1).value,total:starts.length,outcomes,
      reason:!complete?'Не все входы связаны с целью':!exact?'Подход к дорожке не учтён':
      k==='school'?'Уточни классы и корпус':k==='clinic'?'Проверь профиль филиала':k==='park'?'Проверь вход в парк':'По пешеходной сети'};
  }
  for(const [k,items] of Object.entries(places)){
    const seen=new Set();
    const nearby=items.sort((a,b)=>a.metres-b.metres).filter(x=>{
      const label=x.name.toLowerCase().replace(/[\s.,№]/g,'');
      if(seen.has(label)||x.osm===report[k].osm)return false;
      seen.add(label);return true;
    }).slice(0,3).map(({name,osm,site})=>({name,osm,...(site?{site}:{})}));
    if(nearby.length)report[k].nearby=nearby;
  }
  return report;
}

function calculate(h,elements,light=false) {
  if(!validRing(h.outline))throw Error('Нет корректного контура здания.');
  const xy=projection(h.outline[0]),outline=h.outline.map(xy);
  const nodes=elements.filter(e=>e?.type==='node' && e.tags);
  const ways=elements.filter(e=>e?.type==='way' && e.tags && Array.isArray(e.geometry) && Array.isArray(e.nodes) && e.geometry?.length>=2 && e.geometry.length===e.nodes?.length && e.geometry.every(goodPoint)).map(e=>({...e,points:e.geometry.map(xy)}));
  if(!ways.length)throw Error('Карта не вернула пригодную геометрию. Предыдущее сравнение сохранено.');
  const result=lineFacts(outline,ways);
  result.method=7;
  if(light) {
    for(const k of ['metro','school','clinic','park'])result[k]={reason:'Выбран быстрый расчёт'};
    return result;
  }
  result.neighbors=yearsAround(h,ways,outline);
  try {Object.assign(result,routing(h,ways,nodes,xy,outline));}
  catch (err){for(const k of ['school','clinic','metro','park'])result[k]={reason:'Ошибка маршрутизации'};}
  return result;
}
async function requestMap(query,signal) {
  let response;
  try {response=await fetch('https://overpass-api.de/api/interpreter',{
    method:'POST',body:new URLSearchParams({data:query}),credentials:'omit',
    referrerPolicy:'no-referrer',cache:'no-store',signal
  });
  } catch(err) {
    if(signal.aborted)throw err;
    throw Error('Нет связи с картой. Проверь интернет и доступ к overpass-api.de.');
  }
  if(!response.ok)throw Error(response.status===429?'Сервис занят. Подожди несколько минут.':'Ошибка карты HTTP '+response.status+'. Попробуй позже.');
  let payload;
  try{payload=await response.json();}catch{throw Error('Карта вернула нечитаемый ответ. Попробуй позже.');}
  if(!payload || payload.remark || !Array.isArray(payload.elements))throw Error('Карта вернула неполные данные. Расчёт остановлен.');
  return payload;
}
