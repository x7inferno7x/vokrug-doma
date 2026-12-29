'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const link=(url,label)=>'<a rel="noreferrer noopener" target="_blank" href="'+esc(url)+'">'+esc(label)+' ↗</a>';
const osm=(id,label)=>link('https://www.openstreetmap.org/'+id,label);
const badge={yes:'Подходит',no:'Не подходит',unk:'Уточнить',off:'Без условий'};
const btn=(text,act,i='',k='',style='link')=>'<button type="button" class="'+style+'" data-act="'+act+'" data-i="'+i+'" data-k="'+k+'">'+esc(text)+'</button>';
const local=globalThis.browser?.storage?.local || globalThis.chrome?.storage?.local;
const key='vokrug-v8',olderKeys=['vokrug-v7','vokrug-v6','vokrug-v5','vokrug-v4','vokrug-v3','vokrug-v2'];
let activeOnly=false;
let undoEntry=null;
let homes=[],profile=defaults(),estimates=false,examples=false,found=[],active=null,serial=0,revision=0,lookup=[],draftHome;
function fromRef(ref) {
  const cached=snapshots.homes.find(h=>h.address===ref.address);
  return {id:ref.id,address:ref.address,...cached,ref,manual:{}};
}
const title=h=>h.label||h.address;
const currentDate=()=>new Date().toLocaleDateString('ru-RU');
function showDialog(caption,body) {
  $('body').innerHTML='<h2 id="caption">'+esc(caption)+'</h2>'+body;
  if(!$('modal').open)$('modal').showModal();
  $('modal').scrollTop=0;
}
function storeState() {
  const rev=++revision;
  const data=JSON.stringify({homes,profile,estimates,examples});
  const write=async()=>{
    if(rev!==revision)return;
    try {
      if(local) {storeState.writing=true;await local.set({[key]:data});}
      else localStorage.setItem(key,data);
      if(rev===revision)$('save').textContent='Сохранено на устройстве';
    } catch { $('save').textContent='Не удалось сохранить. Данные доступны до закрытия.'; } finally {storeState.writing=false;}
  };
  storeState.pending=(storeState.pending||Promise.resolve()).then(write);
}
function controls() {
  $('filters').innerHTML=rules.map(([k,label,,min,max,step,unit])=>
    '<div class="filter"><div class="row"><label><input type="checkbox" id="on-'+k+'" '+(profile[k].on?'checked':'')+'>'+label+'</label><div class="limits" id="limit-'+k+'">'+(linear(k)?'от':'до')+' <input type="number" inputmode="numeric" id="num-'+k+'" aria-label="Порог · '+label+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+profile[k].v+'"> '+unit+'</div></div>'+
    '<input type="range" id="v-'+k+'" aria-label="'+label+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+profile[k].v+'"></div>').join('');
  $('est').checked=estimates;
  for(const [k,,,min,max,step] of rules) {
    const slider=$('v-'+k),field=$('num-'+k);
    $('on-'+k).onchange=()=>{profile[k].on=$('on-'+k).checked;render();};
    slider.oninput=()=>{profile[k].v=Number(slider.value);field.value=slider.value;render(false);};
    slider.onchange=storeState;
    field.onchange=()=>{
      const v=field.valueAsNumber;
      if(!Number.isFinite(v)||v<min||v>max||(v-min)%step){
        field.value=profile[k].v;
        field.setCustomValidity('Укажи число от '+min+' до '+max+' с шагом '+step+'.');field.reportValidity();
        field.setCustomValidity('');return;
      }
      profile[k].v=v;slider.value=v;render();
    };
    field.onkeydown=e=>{if(e.key==='Enter')field.blur();};
  }
}
function yearText(h) {
  if(!h.ref)return h.year?String(h.year)+' · OSM':'Нет данных';
  return [...new Set(h.ref.years)].join(' / ');
}
function addressLabel(h){
  return '<span class="mobileAddress" aria-hidden="true">'+esc(title(h))+'</span>';
}
function matrix(states) {
  const n=homes.length;
  let html='<div class="matrix" tabindex="0" role="region" aria-label="Сравнение адресов по показателям"><table style="--minimum:'+(148+178*n)+'px"><thead><tr><th scope="col">Показатель<small>Выбери значение для проверки</small></th>';
  homes.forEach((h,i)=>{
    const s=states[i];
    html+='<th scope="col"><div class="row"><div class="building">'+footprint(h)+'<button class="title"  data-act="home" data-i="'+i+'">'+esc(title(h))+'</button></div><button class="remove"  aria-label="Убрать '+esc(title(h))+'" data-act="remove" data-i="'+i+'">×</button></div><small>'+
    (h.label?esc(h.address)+' · ':'')+(h.report?(h.light?'Расстояния · ':!h.report.method?'Прежний расчёт · ':'Карта · ')+esc(h.date):h.ref?'Хамовники · справочник':'Введено вручную')+'</small>'+
    '<div class="headActions"><span class="pill '+s.state+'">'+badge[s.state]+(s.model&&s.state!=='unk'?'*':'')+'</span>'+btn('Детали', 'home',i)+'</div>'+startPicker(h,i)+'</th>';
  });
  html+='</tr></thead><tbody>';
  const order=rules.map((row,j)=>({row,j})).sort((a,b)=>Number(profile[b.row[0]].on)-Number(profile[a.row[0]].on));
  order.forEach(({row:[k,label,,,,,unit,note],j})=>{
    if(activeOnly&&!profile[k].on)return;
    html+='<tr class="'+(profile[k].on?'required':'reference')+'"><th scope="row">'+label+'<small>'+(profile[k].on?(linear(k)?'от ':'до ')+profile[k].v+' '+unit:note)+'</small></th>';
    states.forEach((s,i)=>{
      const r=s.rows[j];
      const reason=[shortReason(r,homes[i]),!r.manual&&gapText(r.data)].filter(Boolean).join(' · ');
      const text=valueText(r);
      html+='<td>'+addressLabel(homes[i])+'<button class="cell '+r.state+'" data-act="metric" data-i="'+i+'" data-k="'+k+'" aria-label="'+esc(label+', '+title(homes[i])+', '+text+', '+reason)+'"><strong>'+
      esc(text)+'</strong><small>'+esc(reason)+'</small></button></td>';
    });html+='</tr>';
  });
  if(activeOnly){
    if(!states.some(s=>s.state!=='off'))html+='<tr><td colspan="'+(n+1)+'">Включи хотя бы одно условие или вернись ко всем показателям.</td></tr>';
    return html+'</tbody></table></div>';
  }
  html+='<tr><th scope="row">Год дома<small>Справочно</small></th>'+homes.map((h,i)=>'<td>'+addressLabel(h)+btn(yearText(h),'home',i)+(h.ref&&h.ref.years[0]!==h.ref.years[1]?'<small>Источники расходятся</small>':'')+'</td>').join('')+'</tr>';
  html+='<tr><th scope="row">Дома рядом<small>Медиана в 500 м</small></th>'+homes.map(h=>{
    const r=h.report?.neighbors;
    return '<td>'+addressLabel(h)+'<div>'+(r?.median??'—')+'<small>'+(r?'Год известен у '+r.n+' из '+r.total+(r.median==null?' · мало данных':r.q1!=null?'<br>Средние 50% · '+r.q1+'–'+r.q3:''):'Нужен полный расчёт')+'</small></div></td>';
  }).join('')+'</tr></tbody></table></div>';
  return html;
}
function render(persist=true) {
  for(const [k,,,,,,unit] of rules) {
    const p=profile[k];$('v-'+k).disabled=!p.on;
    $('num-'+k).disabled=!p.on;
    $('limit-'+k).hidden=!p.on;
    $('v-'+k).setAttribute('aria-valuetext',(linear(k)?'от ':'до ')+p.v+' '+unit);
  }
  const enabled=rules.filter(([k])=>profile[k].on);
  $('toggleFilters').textContent=enabled.length?'Мои условия · '+enabled.length:'Настроить условия';
  const states=homes.map(h=>evaluate(h,profile,estimates));
  const n=homes.length;
  const {counts,headline}=summary(states);
  const demo=examples&&homes.length===2&&homes[0].address==='Митинская улица, 10 к1'&&
    homes[1].address==='Митинская улица, 12'&&enabled.length===1&&profile.metro.on&&profile.metro.v===10;
  const note=demo?demoHint(states):statusText(states);
  $('showAll').setAttribute('aria-pressed',String(!activeOnly));
  $('showActive').setAttribute('aria-pressed',String(activeOnly));
  $('showAll').parentElement.parentElement.hidden=!n;
  const detail=examples?'<div class="samples"><span>Пример без сети · новый адрес заменит оба дома</span><div>'+btn('Начать заново','examples')+btn('Убрать примеры','drop')+'</div></div>':'';
  $('status').innerHTML=n?detail+'<section class="banner"><div><div class="eyebrow">'+(estimates?'Сценарий по карте':'Строгая оценка')+'</div><h2>'+(demo&&!activeEntry(homes[0])?'До метро за 10 минут?':headline)+'</h2><p>'+esc(note)+'</p></div>'+
   (examples?btn(estimates?'Строгая оценка':'Сценарий по карте','scenario'):n<3?btn('+ Добавить дом','focus'):'')+'</section>':'';
  const scroll=$('grid').firstElementChild?.scrollLeft||0;
  $('grid').innerHTML=n?matrix(states):'<section class="blank"><h2>С какого дома начнём?</h2><p>Введи московский адрес или сравни два дома на Митинской улице без сети. Можно заполнить замеры вручную без интернета.</p>'+btn('Открыть два примера','examples','','','soft')+'</section>';
  $('grid').firstElementChild.scrollLeft=scroll;
  if(persist)storeState();
}
function demoHint(states){
  const first=states[0].rows.find(r=>r.key==='metro');
  const h=homes[0],id=activeEntry(h);
  if(!id)return 'В доме 10 к1 время зависит от подъезда. Выбери точку 2 под адресом и сравни её с точкой 1.';
  const n=h.entries.findIndex(e=>e.id===id)+1;
  const delta=first.value-first.limit;
  const difference=delta===0?'ровно на границе':display('metro',Math.abs(delta)).trim()+(delta>0?' сверх лимита':' в запасе');
  return 'Дом 10 к1, точка '+n+' — '+difference+'. '+(estimates?'Подход до дорожки не включён. Нажми на время для проверки пути.':'Подход до дорожки не учтён. Включи «Сценарий по карте», чтобы проверить условие без него.');
}
function examplesPair() {
  homes=['10 к1','12'].map(n=>decodeHome(offline.find(h=>h.address==='Митинская улица, '+n)));
  profile=defaults();profile.rail.on=false;profile.metro.v=10;
  estimates=false;examples=true;activeOnly=false;
}
function diagram(h,path=[],entry=null,from=null) {
  if(!h.outline)return '';
  const xy=projection(h.outline[0]),poly=h.outline.map(xy),dots=h.entries.map(xy);
  const all=[...poly,...path,...dots,...(from?[from]:[])],xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
  const range=v=>Math.max(...v)-Math.min(...v),scale=Math.min(410/Math.max(1,range(xs)),190/Math.max(1,range(ys)));
  const cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;
  const x=p=>(230+(p[0]-cx)*scale).toFixed(1), y=p=>(120-(p[1]-cy)*scale).toFixed(1);
  const ruler=[1000,500,250,100,50,25,10,5,2,1].find(n=>n*scale<92)||1;
  const marker='<path d="M16 216v5h'+(ruler*scale).toFixed(1)+'v-5" fill="none" stroke="#16453b" stroke-width="1.5"/><text x="16" y="212" fill="#16453b" font-size="11">'+ruler+' м</text>';
  const pts=ps=>ps.map(p=>x(p)+','+y(p)).join(' ');
  return '<svg class="plan" viewBox="0 0 460 240" role="img" aria-label="Схема дома, север сверху"><polygon points="'+pts(poly)+'" fill="#b3d9c5" stroke="#076857" stroke-width="2"/>'+
    (path.length?'<polyline points="'+pts(path)+'" fill="none" stroke="#bb5227" stroke-width="3"/><circle cx="'+x(path.at(-1))+'" cy="'+y(path.at(-1))+'" r="6" fill="#bb5227"/>':'')+
    (from&&path.length?'<line x1="'+x(from)+'" y1="'+y(from)+'" x2="'+x(path[0])+'" y2="'+y(path[0])+'" stroke-width="2" stroke="#933825" stroke-dasharray="3 3"/>':'')+
    marker+dots.map((p,i)=>path.length&&h.entries[i].id!==entry?'':'<circle cx="'+x(p)+'" cy="'+y(p)+'" r="9" fill="'+(h.entries[i].id===entry?'#b94920':'#15463d')+'"/><text x="'+x(p)+'" y="'+(+y(p)+4)+'" text-anchor="middle" font-size="11" fill="white">'+(i+1)+'</text>').join('')+'</svg><small>Север сверху · '+(path.length?'оранжевая линия — замер или путь'+(from?' · пунктир — неучтённый подход':''):dots.length?'цифры обозначают точки входа, нумерация условная':'показан контур дома')+'</small>';
}
