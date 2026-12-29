'use strict';
const mapCache=new Map();
let retry=null;
let pendingImport=null,refreshTarget=null;
const elapsed=t=>((performance.now()-t)/1000).toFixed(1).replace('.',',')+' с';
function stop(){
  ++serial;
  active?.abort();
  active=null;found=[];retry=null;
  $('go').disabled=false;
  $('results').innerHTML='';
}
function suggestions(all=false) {
  const a=parseAddress($('addr').value);
  lookup=all?reference:reference.filter(r=>a&&a.part==='фрунзенская'&&(!a.type||a.type==='набережная')&&String(r.n)===a.number);
  const items=lookup.map((r,i)=>btn((all?'№ '+r.n:r.address)+(snapshots.homes.some(h=>h.address===r.address)?' · карта':''),'pick',i)).join('');
  const matching=offline.map((h,i)=>({h,i,info:parseAddress(h.address)})).filter(({info})=>all||a&&a.part===info.part&&(!a.type||a.type===info.type)&&a.number===info.number);
  const groups=new Map();
  for(const {h,i} of matching){
    const [street,...number]=h.address.split(', ');
    if(!groups.has(street))groups.set(street,[]);
    groups.get(street).push(btn(all?'№ '+number.join(', '):'Открыть без сети · '+h.address,'offline',i));
  }
  const saved=[...groups].map(([street,buttons])=>all?'<details class="street"><summary>'+esc(street)+' · '+buttons.length+'</summary><div class="chips">'+buttons.join('')+'</div></details>':'<div class="chips">'+buttons.join('')+'</div>').join('');
  $('suggestions').innerHTML=(all?'<div class="row"><b>Расчёты без сети · '+offline.length+'</b>'+btn('Скрыть','hide')+'</div><p class="sub">Срез карты от 28.12.2026. Сверь контур в деталях дома.</p>':'')+saved+
    (all?'<details class="street"><summary>Справочные годы · Хамовники</summary><small>Фрунзенская набережная. У № 40, 42 и 52 сохранены прежние расчёты.</small><div class="chips">'+items+'</div></details>':items&&!matching.length?'<div class="chips">'+items+'</div>':'')+
    (a&&!all&&!items&&!matching.length?btn('Добавить без карты · '+formatAddress(a),'manual'):'');
}
function existingIndex(h) {
  const exact=homes.findIndex(p=>sameBuilding(p,h));
  if(exact>=0||!refreshTarget||refreshTarget.outline||!h.outline)return exact;
  const before=parseAddress(refreshTarget.address), after=parseAddress(h.address);
  if(before && after && !before.type && before.part===after.part && before.number===after.number)return homes.indexOf(refreshTarget);
  return -1;
}
function hasSpace(h){
  if(homes.length<3||existingIndex(h)>=0)return true;
  $('results').textContent='В таблице уже три дома. Убери один из них, затем выбери новый адрес.';
  return false;
}
function add(h,notice='') {
  const index=existingIndex(h);
  if(!hasSpace(h))return;
  if(index!==-1){
    if(!h.report){homeDialog(index);return;}
    homes[index]=combine(homes[index],h);
  }else{
    if(examples) homes=[];
    homes.push(h);
  }
  examples=false;undoEntry=null;refreshTarget=null;
  stop();$('addr').value='';$('suggestions').innerHTML='';$('modal').close();render();
  const table=$('grid').firstElementChild;
  if(index===-1)table.scrollLeft=table.scrollWidth;
  $('results').textContent=notice||'Добавлен адрес «'+h.address+'».';
}
function undoableRemove(index){
  stop();refreshTarget=null;undoEntry={homes:[...homes],examples};
  if(index==null)homes=[];else homes.splice(index,1);
  examples=false;render();
  $('results').innerHTML='Убрано из сравнения. '+btn('Вернуть','undo');
}
async function run(query,callback,options={}) {
  if(active&&active.query===query)return;
  stop();
  const ticket=serial,t=performance.now();
  const controller=active=new AbortController();
  controller.query=query;
  const timer=setTimeout(()=>controller.abort(),options.timeout||46000);
  const status=$('results');
  $('go').disabled=true;
  const progress=()=>{
    if(ticket!==serial)return;
    $('timer').textContent=elapsed(t);
  };
  status.innerHTML='<div class="row"><span><span class="pulse"></span> <span id="phase">'+esc(options.label||'Ищу адрес')+'</span> · <span id="timer">0 с</span></span>'+btn('Отменить','stop')+'</div>';
  const interval=setInterval(()=>{if($('timer'))progress();},500);
  try {
    const data=await requestMap(query,controller.signal);
    if(ticket!==serial)return;
    if(controller.signal.aborted)throw Error('timeout');
    await callback(data,t,controller.signal);
  } catch(e) {
    if(ticket!==serial)return;
    const reason=controller.signal.aborted?'Карта не ответила вовремя.':e instanceof TypeError?'Не удалось обработать ответ карты.':e.message;
    retry=()=>run(query,callback,options);
    const lighter=options.heavy?btn('Только расстояния','lightRetry'):'';
    status.innerHTML='<p class="error">'+esc(reason)+' Сравнение сохранено.</p><div class="actions">'+btn('Повторить','retry')+lighter+(options.heavy?btn('Сохранить только дом','shell'):'')+'</div>';
  }finally{
    clearTimeout(timer);clearInterval(interval);
    if(ticket===serial){active=null;$('go').disabled=false;}
  }
}
function buildingInfo(h){
  const kinds=new Map([['apartments','Многоквартирный дом'],['house','Частный дом'],['detached','Отдельный дом'],['residential','Жилое здание'],['office','Офис'],['commercial','Коммерческое здание'],['school','Школьное здание'],['retail','Торговое здание'],['garage','Гараж'],['garages','Гаражи'],['industrial','Промышленное здание'],['service','Техническое здание']]);
  return [kinds.get(h.building)||'Здание',h.city,h.postcode,h.levels&&h.levels+' эт.',h.year&&h.year+' г.'].filter(Boolean).join(' · ');
}
function duplicates(list,h){
  const a=parseAddress(h.address);
  return list.filter(x=>parseAddress(x.address)?.number===a?.number).length>1;
}
function candidateCard(h,i){
  const point=h.outline[0];
  const caption=buildingInfo(h);
  const where=point.lat.toFixed(5)+', '+point.lon.toFixed(5);
  return '<div class="candidate"><div class="building">'+footprint(h)+'<div><b>'+esc(h.address)+'</b><small>'+esc(caption)+'</small></div></div><div class="candidateActions">'+osm(h.kind+'/'+h.id,'Карта · '+where)+btn('Выбрать','choose',i,'','soft')+'</div></div>';
}
function presentCandidates(list,t,fromCache=false) {
  found=list;
  const message=fromCache?'Из памяти вкладки':elapsed(t);
  const exact=list.filter(h=>h.precise);
  const title=exact.length>1?'Несколько зданий с одним адресом':exact.length?'Выбери дом и проверь корпус':'Точного совпадения нет';
  const info=exact.length>1?'<p class="notice">Сверь расположение, тип здания и этажность. Улицы с одним названием могут находиться в разных частях Москвы.</p>':'';
  const buttons=found.map((h,i)=>duplicates(found,h)?candidateCard(h,i):btn(h.address+(!h.precise?' · уточни корпус':''),'choose',i)).join('');
  $('results').innerHTML=list.length?'<div class="row"><b>'+title+'</b><small>'+message+'</small></div>'+info+'<div class="chips">'+buttons+'</div>':'Контур не найден. Проверь название улицы, номер и корпус или добавь адрес без карты.';
}
function search(fresh=false) {
  if(!fresh)refreshTarget=null;
  const a=parseAddress($('addr').value);
  if(!a){stop();$('results').textContent='Укажи только улицу, дом и корпус. Например, Фрунзенская наб., 16 к. 1. Номер квартиры и другие личные данные убери.';return;}
  const query=addressQuery(a);
  if(active?.query===query)return;
  stop();suggestions();
  const cacheKey='street/'+query+'/'+a.number+'/'+a.type;
  const cached=!fresh&&cacheRead(mapCache,cacheKey);
  if(cached){presentCandidates(cached,0,true);return;}
  run(query,(data,t)=>{
    const list=candidates(a,data.elements);
    if(list.length)cacheWrite(mapCache,cacheKey,list);
    presentCandidates(list,t);
  },{timeout:31000});
}
function choose(i){
  const h=found[i];if(!h||!hasSpace(h))return;
  const old=homes[existingIndex(h)];
  draftHome={...h,manual:{},entry:h.entries.find(e=>e.id===activeEntry(old))?.id||null};
  const entries=h.entries.map((e,j)=>'<option value="'+e.id+'" '+(draftHome.entry===e.id?'selected':'')+'>Точка '+(j+1)+(e.ref?' · '+esc(e.ref):'')+'</option>').join('');
  showDialog(h.address,(duplicates(found,h)?'<p class="notice">'+esc(buildingInfo(h))+'. Проверь нужный дом по ссылке на карту.</p>':'')+(h.precise?'':'<p class="error">Номер отличается от введённого. Убедись, что это нужный корпус.</p>')+
    '<div id="plan">'+diagram(h,[],draftHome.entry)+'</div><p>'+osm(h.kind+'/'+h.id,'Проверить контур на карте')+'</p>'+
    (entries?'<label>Откуда идти<select id="entry"><option value="">Все отмеченные входы</option>'+entries+'</select></label>':'<p>На контуре нет отмеченных доступных входов.</p>')+
    '<small>Если подъезд неизвестен, сравним пути от всех отмеченных входов. При разрыве до дорожки покажем его отдельно. Время на этот участок не включено.</small>'+
    '<p>На карту отправится номер контура. '+(old?.report?'При смене входа сбросятся ручные замеры времени.':'')+'</p>'+
    '<div class="actions">'+btn('Рассчитать окружение','calculate','','','primary')+(!old?.report||old.light?btn('Только расстояния','light','','','soft'):'')+'</div>'+
    '<small>Полный расчёт включает маршруты и годы застройки. Быстрый — расстояния до путей и магистрали.</small>');
  if($('entry'))$('entry').onchange=()=>{draftHome.entry=Number($('entry').value)||null;$('plan').innerHTML=diagram(h,[],draftHome.entry);};
}
// In the single-file build the worker runs the same bundled map modules.
// The extension loads its own worker from its package under its normal CSP.
function computeMap(home,elements,light,signal) {
  const localCalculation=()=>({report:calculate(home,elements,light),background:false});
  if(signal.aborted)return Promise.reject(Error('Расчёт отменён.'));
  if(typeof Worker==='undefined')return Promise.resolve(localCalculation());
  return new Promise((resolve,reject)=>{
    let worker,url,done=false;
    function finish(){
      done=true;
      worker?.terminate();
      if(url)URL.revokeObjectURL(url);
      signal.removeEventListener('abort',cancel);
    }
    function cancel(){
      if(done)return;
      finish();reject(Error('Расчёт отменён.'));
    }
    function fallback(){
      if(done)return;
      if(signal.aborted){cancel();return;}
      finish();
      try {resolve(localCalculation());}catch(e){reject(e);}
    }
    try {
      const modules=Array.from(document.querySelectorAll('script[data-geo]'),s=>s.textContent);
      if(modules.length)url=URL.createObjectURL(new Blob([modules.join('\n;\n')],{type:'text/javascript'}));
      worker=new Worker(url||'worker.js');
      signal.addEventListener('abort',cancel,{once:true});
      worker.onerror=event=>{event.preventDefault();fallback();};
      worker.onmessageerror=fallback;
      worker.onmessage=({data})=>{
        if(done)return;
        if(!data?.report&&!data?.error){fallback();return;}
        finish();
        if(data.error)reject(Error(data.error));
        else resolve({report:data.report,background:true});
      };
      worker.postMessage({home,elements,light});
    }catch{fallback();}
  });
}
function loadReport(light=false) {
  const h={...draftHome};
  if(!h.id||!hasSpace(h))return;
  // A chosen start is a view over all paths, including after an online refresh.
  h.selectedEntry=h.entry;
  delete h.entry;
  const old=homes[existingIndex(h)];
  if(light&&old?.report&&!old.light){$('results').textContent='Полный расчёт уже сохранён. Обнови его через карточку дома.';return;}
  $('modal').close();
  run(surroundingsQuery(h,light),async(data,t,signal)=>{
    const started=performance.now();
    const phase=$('phase');
    if(phase)phase.textContent='Карта загружена · считаю на устройстве';
    const {report,background}=await computeMap(h,data.elements,light,signal);
    if(signal.aborted)return;
    h.report=report;
    h.light=light;h.date=currentDate();h.timestamp=data.osm3s?.timestamp_osm_base;
    h.ref=reference.find(r=>r.address.toLowerCase()===h.address.toLowerCase());
    const checked=decodeHome(h);
    add(checked,h.address+' · '+(light?'Расстояния':'Окружение')+' · '+elapsed(t)+' всего, из них '+elapsed(started)+(background?' в фоне':' на устройстве'));
  },{heavy:!light&&!old?.report,label:light?'Измеряю расстояния':'Рассчитываю окружение',timeout:light?27000:46000});
}
