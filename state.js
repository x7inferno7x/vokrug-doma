'use strict';
const releaseVersion='0.8.0';
const knownKeys=rules.map(r=>r[0]);
const validId=x=>Number.isSafeInteger(x)&&x>0;
function invalid() {throw Error('Структура данных не соответствует формату «Вокруг дома». Сравнение не изменено.');}
function safeText(s,max=200) {
  if(typeof s!=='string'||s.length>max||/[\u0000-\u001f]/.test(s))invalid();
  return s;
}
function checkedNumber(n,max) {
  if(!Number.isFinite(n)||n<0||n>max)invalid();
  return n;
}
function checkedRoute(r,k,value){
    if(!/^((way|node|relation)\/[1-9]\d{0,15})$/.test(r.osm)||!Array.isArray(r.path)||r.path.length<2||r.path.length>5000)invalid();
    const path=r.path.map(p=>{
      if(!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||Math.abs(v)>20000))invalid();
      return p.slice();
    });
    const length=path.slice(1).reduce((acc,p,i)=>acc+dist(p,path[i]),0);
    if(linear(k)?path.length!==2||Math.abs(length-value)>0.01:Math.ceil(length/1.25)!==value||!value)invalid();
    return {length,path,name:safeText(r.name||'Объект карты',400),osm:safeText(r.osm,40)};
}
function checkOrigin(route,raw,o,home){
  if(raw.from!=null){
    if(!Array.isArray(raw.from)||raw.from.length!==2||raw.from.some(v=>!Number.isFinite(v))||
       Math.abs(dist(raw.from,route.path[0])-o.gap)>0.01)invalid();
    route.from=raw.from.slice();
  }
  if(home.report.method>=6){
    if(!o.exact&&!route.from)invalid();
    if(o.entryId){
      const entry=home.entries.find(e=>e.id===o.entryId);
      const start=projection(home.outline[0])(entry);
      if(dist(start,route.from||route.path[0])>0.01)invalid();
    }
  }
}
function checkedSite(key,raw){
  if(raw.site==null)return {};
  const allowed=key==='school'?['building','grounds','point']:key==='clinic'?['adult','general','unknown']:[];
  if(!allowed.includes(raw.site))invalid();
  return {site:raw.site};
}
function decodeHome(h,publicOnly=false) {
  if(!h||typeof h!=='object') invalid();
  const address=safeText(h.address,160);
  if(!address.trim())invalid();
  const item={id:h.id,address,manual:{}};
  const ref=reference.find(r=>r.address===address);
  if(ref)item.ref=ref;
  if(!publicOnly) {
    if(h.label)item.label=safeText(h.label,45);
    for(const k of knownKeys) {
      const m=h.manual?.[k]; if(m==null)continue;
      const value=checkedNumber(m.value,linear(k)?50000:18059);
      if(!linear(k)&&(!value||!Number.isInteger(value)))invalid();
      item.manual[k]={value,note:safeText(m.note,150),date:safeText(m.date,32)};
    }
  }
  if(!h.report) {
    if(publicOnly||typeof h.id!=='string')invalid();
    item.id=ref?.id||'custom-'+address;
    return item;
  }
  if(!validId(h.id)||!validRing(h.outline)||!Array.isArray(h.entries)||h.entries.length>500)invalid();
  item.kind=h.kind||'way';
  if(!['way','relation'].includes(item.kind))invalid();
  item.outline=h.outline.map(({lat,lon})=>({lat,lon}));
  item.entries=h.entries.map(e=>{
    if(!validId(e.id)||!goodPoint(e))invalid();
    return {id:e.id,lat:e.lat,lon:e.lon,ref:safeText(e.ref??'',100)};
  });
  if(new Set(item.entries.map(e=>e.id)).size!==item.entries.length)invalid();
  if(h.selectedEntry!=null){
    if(h.entry!=null||!item.entries.some(e=>e.id===h.selectedEntry))invalid();
    item.selectedEntry=h.selectedEntry;
  }
  if(h.entry!=null){
    if(!item.entries.some(e=>e.id===h.entry))invalid();
    item.entry=h.entry;
  }
  if(h.year!=null)item.year=checkedNumber(h.year, new Date().getFullYear());
  item.date=safeText(h.date,32);
  if(h.timestamp)item.timestamp=safeText(h.timestamp,48);
  item.light=!!h.light;
  item.report=[5,6,7].includes(h.report.method)?{method:h.report.method}:{};
  for(const k of knownKeys){
    const r=h.report[k];
    if(!r||typeof r!=='object') invalid();
    const more={};
    if(r.nearby!=null){
      if(!['park','clinic','school'].includes(k)||!Array.isArray(r.nearby)||r.nearby.length>3)invalid();
      more.nearby=r.nearby.map(p=>{
        if(!p||!/^(way|node)\/[1-9]\d{0,15}$/.test(p.osm))invalid();
        return {name:safeText(p.name,250),osm:safeText(p.osm,25),...checkedSite(k,p)};
      });
    }
    if(r.value==null){item.report[k]={...more,reason:safeText(r.reason||'Нет данных')};continue;}
    const value=checkedNumber(r.value,10000);
    const {length,...geometry}=checkedRoute(r,k,value);
    const data={...more,value,...geometry,...checkedSite(k,r)};
    if(!linear(k)){
      data.length=length;data.exact=r.exact===true&&!!item.entry;
      if(item.report.method>=6&&!r.outcomes)invalid();
      if(r.outcomes){
        const expected=item.entry?[item.entry]:item.entries.length?item.entries.map(e=>e.id):[null];
        if(!Array.isArray(r.outcomes)||!r.outcomes.length||r.total!==expected.length||r.outcomes.length>r.total)invalid();
        const used=new Set();
        data.outcomes=r.outcomes.map((o,i)=>{
          if(!expected.includes(o.entryId)||used.has(o.entryId)||!validId(o.goalId)||!Number.isInteger(o.value)||o.value<value||o.value>2881)invalid();
          used.add(o.entryId);
          const gap=checkedNumber(o.gap,35);
          const result={entryId:o.entryId,value:o.value,exact:o.exact===true&&!!o.entryId&&gap===0,gap,goalId:o.goalId};
          if(i&&item.report.method>=6){
            if(!['door','gate','boundary'].includes(o.endType))invalid();
            Object.assign(result,checkedRoute(o,k,o.value),{endType:o.endType},checkedSite(k,o));
            checkOrigin(result,o,result,item);
          }
          return result;
        });
        const first=data.outcomes[0];
        if(first.value!==value||!['door','gate','boundary'].includes(r.endType))invalid();
        data.total=r.total;data.high=Math.max(...data.outcomes.map(o=>o.value));
        data.entryId=first.entryId;data.goalId=first.goalId;data.endType=r.endType;data.gap=first.gap;
        data.exact=data.outcomes.length===data.total&&data.outcomes.every(o=>o.exact);
        checkOrigin(data,r,first,item);
      }
      data.reason=safeText(r.reason||'Проверь вход');
    }
    item.report[k]=data;
  }
  if(item.selectedEntry&&knownKeys.some(k=>!linear(k)&&item.report[k].value&&!item.report[k].outcomes))invalid();
  const g=h.report.neighbors;
  if(g){
    const total=checkedNumber(g.total,1e6),n=checkedNumber(g.n,total);
    if(!Number.isInteger(n)||!Number.isInteger(total))invalid();
    const median=n>=10&&n>=0.7*total&&g.median!=null?checkedNumber(g.median,new Date().getFullYear()):null;
    item.report.neighbors={n,total,median};
    if(median!=null&&g.q1!=null&&g.q3!=null) {
      if(!(g.q1<=median&&g.q3>=median))invalid();
      Object.assign(item.report.neighbors,{q1:checkedNumber(g.q1,median),q3:checkedNumber(g.q3,new Date().getFullYear())});
    }
  }
  return item;
}
function decodeState(data,asImport=false) {
  if(!data||!Array.isArray(data.homes)||data.homes.length>3) invalid();
  const publicOnly=asImport&&data.format!=='vokrug-personal';
  if(asImport&&(!['0.2.0','0.3.0','0.4.0','0.5.0','0.6.0','0.7.0',releaseVersion].includes(data.version)||!data.homes.length))invalid();
  const homes=data.homes.map(h=>decodeHome(h,publicOnly));
  if(homes.some((h,i)=>homes.slice(i+1).some(a=>sameBuilding(a,h))))invalid();
  const profile=defaults();
  if(!publicOnly)for(const [k,,,min,max,step] of rules){
    const p=data.profile?.[k];
    if(!p||typeof p.on!=='boolean'||!Number.isInteger(p.v)||p.v<min||p.v>max||(p.v-min)%step)invalid();
    profile[k]={on:p.on,v:p.v};
  }
  return {homes,profile,estimates:!publicOnly&&data.estimates===true,examples:!asImport&&data.examples===true};
}
function archive(state,personal) {
  const base={source:'© OpenStreetMap contributors · ODbL · https://www.openstreetmap.org/copyright',version:releaseVersion};
  if(personal)return {...base,format:'vokrug-personal',homes:state.homes,profile:state.profile,estimates:state.estimates};
  return {...base,format:'vokrug-map',homes:state.homes.filter(h=>h.report).map(({ref,label,manual,selectedEntry,...rest})=>rest)};
}
function combine(old,h){
  const changed=old.report&&activeEntry(old)!==activeEntry(h);
  h.label=old.label;h.ref=old.ref||h.ref;
  h.manual=Object.fromEntries(Object.entries(old.manual||{}).filter(([k])=>linear(k)||!changed));
  return h;
}
function summary(states) {
  const counts={yes:0,no:0,unk:0,off:0};
  for(const s of states)counts[s.state]++;
  const count=states.length;
  const headline=counts.off?'Сравнение без фильтров':counts.yes?'По условиям проходит '+counts.yes+' из '+count:
    counts.no&&counts.unk?'Не подходят — '+counts.no+' · уточнить — '+counts.unk:
    counts.unk?'Нужно уточнить данные':count===1?'Дом не подходит':'Ни один дом не подходит';
  return {counts,headline};
}
function cacheRead(cache,k,now=Date.now()) {
  const row=cache.get(k);
  if(!row||now-row.time>600000){cache.delete(k);return null;}
  return JSON.parse(row.data);
}
function cacheWrite(cache,k,data,now=Date.now()){
  if(cache.size>=20)cache.delete(cache.keys().next().value);
  cache.set(k,{time:now,data:JSON.stringify(data)});
}
