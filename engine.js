'use strict';
const rules = [
  ['rail','Железная дорога',300,0,1000,10,'м','От контура до оси пути'],
  ['metro','Метро',15,1,45,1,'мин','До входа на станцию'],
  ['school','Школа',15,1,45,1,'мин','Корпус для 5–9 классов'],
  ['clinic','Поликлиника',20,1,45,1,'мин','Взрослое отделение'],
  ['park','Парк',15,1,45,1,'мин','До входа в парк'],
  ['road','Магистраль',100,0,500,5,'м','До оси крупной дороги']
];
const linear = k=>k==='rail'||k==='road';
const defaults=()=>Object.fromEntries(rules.map(([k,,v],i)=>[k,{on:i<2,v}]));
// entry limits a legacy calculation. selectedEntry only changes the displayed result.
function activeEntry(home){return home?.selectedEntry??home?.entry??null;}
function routeFor(home,key){
  const base=home.report?.[key],id=home.selectedEntry;
  if(!id||linear(key)||!base?.outcomes)return base;
  const match=base.outcomes.find(o=>o.entryId===id);
  if(!match)return {reason:'От выбранного входа путь не найден',nearby:base.nearby};
  const source=match===base.outcomes[0]?base:match;
  const {path,from,length,name,osm,endType,site}=source;
  const reason=!match.exact?'Подход к дорожке не учтён':
    ({school:'Уточни классы и корпус',clinic:'Проверь профиль филиала',park:'Проверь вход в парк'})[key]||
    'По пешеходной сети';
  return {...match,high:match.value,total:1,outcomes:[match],path,from,length,name,osm,endType,site,
    nearby:base.nearby,reason};
}
function assess(home, key, rule, estimates=false) {
  const manual=home.manual?.[key];
  const data=routeFor(home,key);
  const estimate=key==='metro' && !activeEntry(home) && home.ref && !manual && !data?.value;
  const value=manual?.value ?? data?.value ?? (estimate ? home.ref.minutes*60 : null);
  const limit=rule.v*(linear(key)?1:60);
  const high=manual?value:data?.high??value;
  const partial=!!(!manual&&data?.outcomes&&data.outcomes.length<data.total);
  let state='unk', why='', model=false;
  if (linear(key)&&limit===0){state='yes';why='Минимум равен нулю';}
  else if (value==null) why= data?.reason || 'Нет замера';
  else if(manual) {
    state=(linear(key)?value>=limit:value<=limit)?'yes':'no';
    why='Твой замер';
  } else if (estimate) {
    if(estimates) {state=value<=limit?'yes':'no';model=true;}
    why='Справочная оценка';
  } else if (linear(key)) {
    // A nearby recorded obstacle can disprove a minimum. Coverage cannot prove absence.
    if(value+5<limit) {state='no'; why='Ближе минимума';}
    else if (value-5<=limit) why='У границы ±5 м';
    else if(estimates) {state='yes';model=true;why='По видимым линиям';}
    else why='Полнота карты неизвестна';
  } else if(partial) {
    why='Нет пути от части входов';
  } else if(key==='metro'&&value<=limit&&high>limit){
    why='Зависит от подъезда';
  } else if (key==='metro' && estimates) {
    state=high<=limit?'yes':'no';model=true;
    why=data.exact?'По пешеходной сети':'Без подхода до дорожки';
  } else if (key==='metro' && data.exact && high<=limit) {
    state='yes';why='По дорожкам карты';model=true;
  } else why= data.reason || 'Проверь другие входы';
  if (!rule.on) {state='off';if(!manual&&data?.value!=null&&linear(key))why='По карте';}
  return {key,value,high,partial,state,why,model,limit,estimate,manual,data};
}
function evaluate(home,profile,estimates=false) {
  const rows=rules.map(([k])=>assess(home,k,profile[k],estimates));
  const active=rows.filter(r=>r.state!=='off');
  const state=!active.length?'off':active.some(r=>r.state==='no')?'no':active.some(r=>r.state==='unk')?'unk':'yes';
  return {rows,state,model:active.some(r=>r.model)};
}
function display(k,n) {
  if(n==null) return '—';
  if(linear(k)) return (n>0&&n<0.05?'< 0,1':(+n.toFixed(1)).toLocaleString('ru-RU'))+' м';
  if(n===0)return '0 с';
  return (n>=60?Math.floor(n/60)+' мин':'')+(n%60?' '+n%60+' с':'');
}
function openTags(t={}) {
  return !/^(no|private|customers|permit|residents|military|delivery|agricultural|forestry|use_sidepath)$/.test(t.foot||t.access) && !t['access:conditional'] && !t['foot:conditional'] && !/^(wall|fence|locked_gate|hedge|retaining_wall)$/.test(t.barrier) && t.locked!=='yes' && t.closed!=='yes' && ![t.construction,t.disused,t.abandoned].some(x=>x&&x!=='no');
}
function candidates(a,elements) {
  const entries=elements.filter(e=>goodPoint(e)&&e.type==='node' && e.tags?.entrance && !['no','exit','emergency','service'].includes(e.tags.entrance) && publicEntry(e.tags));
  const results=[];
  for(let w of elements) {
    if(!w||!Number.isSafeInteger(w.id)||w.id<=0)continue;
    if(w.type==='relation'&&Array.isArray(w.members)) {
      const ring=joinOuter(w.members);
      if(!validRing(ring))continue;
      const same=(a,b)=>a.lat===b.lat&&a.lon===b.lon;
      w={...w,geometry:ring,nodes:ring.map(p=>entries.find(e=>same(e,p))?.id??(p.lat+','+p.lon))};
    }
    const t=w.tags||{}, street=t['addr:street'],n=t['addr:housenumber'];
    if(!['way','relation'].includes(w.type)||!t.building||t.demolished==='yes'||t.abandoned==='yes'||!street||!n||!Array.isArray(w.nodes)||!validRing(w.geometry)||w.nodes.length!==w.geometry.length||w.nodes[0]!==w.nodes.at(-1)||['construction','ruins','demolished','no'].includes(t.building)) continue;
    const b=parseAddress(street+', '+n);
    if(!b||a.part!==b.part||(a.type && b.type!==a.type)||a.base!==b.base||(a.base!==a.number && b.number!==a.number)) continue;
    results.push({id:w.id,kind:w.type,address:street+', '+n,outline:w.geometry,year:yearOf(w),
      building:t.building,levels:t['building:levels'],postcode:t['addr:postcode'],city:t['addr:city']||t['addr:place'],
      entries:entries.filter(e=>w.nodes.includes(e.id)).map(e=>({id:e.id,lat:e.lat,lon:e.lon,ref:e.tags.ref||''})),precise:a.number===b.number});
  }
  return results.sort((x,y)=>Number(y.precise)-Number(x.precise)||x.address.localeCompare(y.address,'ru',{numeric:true}));
}
function yearOf(w) {
  const s=w.tags?.start_date;
  return /^\d{4}$/.test(s) && +s>1300 && +s<=new Date().getFullYear()?+s:null;
}
function projection(origin) {
  // Local WGS84 tangent scales. Output in metres, north is positive.
  const rad=Math.PI/180,lat=origin.lat*rad,e2=0.00669437999014, d=1-e2*Math.sin(lat)**2;
  const dx=rad*6378137*Math.cos(lat)/Math.sqrt(d),dy=rad*6378137*(1-e2)/d**1.5;
  return p=>[(p.lon-origin.lon)*dx,(p.lat-origin.lat)*dy];
}
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function closest(p,a,b) {
  const x=b[0]-a[0],y=b[1]-a[1],t=Math.min(1,Math.max(0,((p[0]-a[0])*x+(p[1]-a[1])*y)/(x*x+y*y||1)));
  return [a[0]+x*t,a[1]+y*t];
}
function segment(a,b,c,d) {
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  if(x*y<0&&z*w<0) {
    const p=c.map((v,i)=>v+(d[i]-v)*x/(x-y));
    return {value:0,path:[p,p]};
  }
  let best={value:Infinity};
  for(const [p,q] of [[a,closest(a,c,d)],[b,closest(b,c,d)],[closest(c,a,b),c],[closest(d,a,b),d]]) {
    const value=dist(p,q);if(value<best.value) best={value,path:[p,q]};
  }
  return best;
}
function lineType(t) {
  if((t.tunnel && t.tunnel!=='no') || t.location==='underground'||t.construction||t.disused||t.abandoned) return;
  if(t.railway==='rail'&&!t.service&&(!t.bridge||t.bridge==='no')&&(!t.layer||+t.layer===0)) return 'rail';
  if(['motorway','trunk','primary','secondary'].includes(t.highway)) return 'road';
}
// A lower bound on segment distance. Only reject pairs that cannot improve
// the current exact result. Equality is retained, including the 1250 m limit.
function beyond(a,b,c,d,limit){
  const x=Math.max(0,Math.min(a[0],b[0])-Math.max(c[0],d[0]),Math.min(c[0],d[0])-Math.max(a[0],b[0]));
  const y=Math.max(0,Math.min(a[1],b[1])-Math.max(c[1],d[1]),Math.min(c[1],d[1])-Math.max(a[1],b[1]));
  return x*x+y*y>limit*limit+1e-8;
}
function lineFacts(outline,ways) {
  const report={};
  const xs=outline.map(p=>p[0]),ys=outline.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
  for(const w of ways) {
    const k=lineType(w.tags);if(!k)continue;
    for(let i=1;i<w.points.length;i++) {
      const [x,y]=w.points[i-1],[u,v]=w.points[i],d=report[k]?.value??1250;
      if(Math.min(x,u)>right+d||Math.max(x,u)<left-d||Math.min(y,v)>top+d||Math.max(y,v)<bottom-d)continue;
      for(let j=1;j<outline.length;j++) {
      if(beyond(outline[j-1],outline[j],w.points[i-1],w.points[i],report[k]?.value??1250))continue;
      const r=segment(outline[j-1],outline[j],w.points[i-1],w.points[i]);
      if(r.value<=1250 && r.value<(report[k]?.value??Infinity)) report[k]={...r,name:w.tags.name||w.tags.ref||w.tags.railway||w.tags.highway,osm:'way/'+w.id};
      }
    }
  }
  for(const k of ['rail','road']) report[k]??={reason:'В выборке до 1,25 км нет линии'};
  return report;
}
function internalPoint(ring){
  let area2=0,x=0,y=0;
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i],z=a*d-b*c;
    area2+=z;x+=(a+c)*z;y+=(b+d)*z;
  }
  if(Math.abs(area2)<1e-6)return null;
  const center=[x/(3*area2),y/(3*area2)];
  if(pointInside(center,ring))return center;
  const ys=ring.map(p=>p[1]),mid=(Math.min(...ys)+Math.max(...ys))/2;
  const xs=[];
  for(let i=1;i<ring.length;i++){
    const [a,b]=ring[i-1],[c,d]=ring[i];
    if((b>mid)!==(d>mid))xs.push(a+(mid-b)*(c-a)/(d-b));
  }
  xs.sort((a,b)=>a-b);
  let width=0,result=null;
  for(let j=1;j<xs.length;j+=2)if(xs[j]-xs[j-1]>width){
    width=xs[j]-xs[j-1];result=[(xs[j]+xs[j-1])/2,mid];
  }
  return result;
}
function yearsAround(h,ways,outline) {
  const base=internalPoint(outline);
  const seen=new Set(),years=[];
  for(const w of ways){
    if(!base||seen.has(w.id)||(w.id===h.id&&h.kind!=='relation')||w.tags.building!=='apartments'||w.points.length<4||w.nodes[0]!==w.nodes.at(-1))continue;
    if(w.tags.demolished==='yes'||w.tags.abandoned==='yes'||w.tags.disused==='yes')continue;
    const q=internalPoint(w.points);
    if(!q||dist(base,q)>500)continue;
    seen.add(w.id);
    const year=yearOf(w);if(year)years.push(year);
  }
  years.sort((a,b)=>a-b);
  const n=years.length,total=seen.size;
  const quantile=f=>{
    if(n<10||n<0.7*total)return null;
    const i=(n-1)*f,j=Math.floor(i);
    return years[j]+(i-j)*(years[Math.ceil(i)]-years[j]);
  };
  return {n,total,median:quantile(.5),q1:quantile(.25),q3:quantile(.75)};
}

function joinOuter(members=[]) {
  const pieces=members.filter(m=>m.type==='way' && (!m.role || m.role==='outer')).map(m=>m.geometry?.slice());
  if(!pieces.length||pieces.some(p=>!p||p.length<2||p.some(v=>!v)))return null;
  const ring=pieces.shift(),same=(a,b)=>a.lat===b.lat&&a.lon===b.lon;
  while(pieces.length) {
    if(same(ring[0],ring.at(-1)))return null;
    const i=pieces.findIndex(p=>same(p[0],ring.at(-1))||same(p.at(-1),ring.at(-1)));
    if(i===-1)return null;
    const part=pieces.splice(i,1)[0];
    if(!same(part[0],ring.at(-1)))part.reverse();
    ring.push(...part.slice(1));
  }
  return same(ring[0],ring.at(-1))?ring:null;
}

function suggestedLimit(r) {
  const [,,,lo,hi,step]=rules.find(row=>row[0]===r.key);
  if(r.state!=='no')return null;
  let target;
  if(!linear(r.key))target=Math.ceil((r.high??r.value)/60);
  else if(r.manual)target=Math.floor(r.value/step)*step;
  else target=Math.max(0,(Math.ceil((r.value-5)/step)-1)*step);
  return target>=lo&&target<=hi?target:null;
}
