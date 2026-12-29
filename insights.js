'use strict';
function measuredText(k,value,high) {
  if(value==null||high==null||high===value)return display(k,value);
  const clock=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  return clock(value)+'–'+clock(high)+' мин';
}
function valueText(r){
  const approximate=!r.manual&&(r.estimate||(!linear(r.key)&&r.value!=null&&!r.data?.exact));
  return (approximate?'≈ ':'')+measuredText(r.key,r.value,r.high);
}
function startPicker(h,i,k=''){
  if(!h.report||h.light)return '';
  if(!h.entries.length)return '<small>Входы не отмечены</small>';
  if(h.entry)return '<small>Расчёт от точки '+(h.entries.findIndex(e=>e.id===h.entry)+1)+'</small>';
  if(!h.report.method)return '';
  if(h.entries.length===1)return '<small>Один вход на карте</small>';
  const options=h.entries.map((e,j)=>'<option value="'+e.id+'"'+(h.selectedEntry===e.id?' selected':'')+'>'+
    'Точка '+(j+1)+(e.ref?' · '+esc(e.ref):'')+'</option>').join('');
  return '<label class="startPicker">Откуда идти<select data-start="'+i+'" data-metric="'+k+'" aria-label="Откуда идти · '+esc(title(h))+'">'+
    '<option value="">Все входы · '+h.entries.length+'</option>'+options+'</select></label>';
}
function gapText(data){
  const gaps=data?.outcomes?.filter(o=>!o.exact).map(o=>o.gap);
  if(!gaps?.length)return '';
  const lo=display('rail',Math.min(...gaps)),hi=display('rail',Math.max(...gaps));
  if(Math.max(...gaps)===0)return 'Связь с дорожкой не подтверждена';
  return 'Не учтён подход '+(lo===hi?hi:lo.slice(0,-2)+'–'+hi);
}
// A range can combine distinct destinations. The first route lives on the report.
function endpointLabel(k,d){
  if(!d?.endType)return 'Финиш неизвестен';
  const gate=d.endType==='gate';
  if(k==='park')return d.endType==='boundary'?'Граница парка':gate?'Ворота парка':'Вход в парк';
  if(k==='school'){
    if(gate)return 'Ворота школы';
    if(d.site==='grounds')return 'Вход на территорию';
    if(d.site==='building')return 'Вход в корпус';
    return 'Вход по карте';
  }
  if(k==='clinic')return gate?'Ворота клиники':'Вход в клинику';
  return 'Вход в метро';
}
function siteLabel(k,d){
  if(k==='clinic'){
    if(d.site==='adult')return 'Взрослое отделение по названию';
    if(d.site==='general')return 'Общая практика по карте';
    return 'Приём взрослых не подтверждён';
  }
  if(k==='school')return d.site==='building'?'Здание школы':d.site==='grounds'?'Территория школы':'Корпус не уточнён';
  return '';
}
function destinationSummary(k,d){
  if(!d?.outcomes||!['school','clinic','park'].includes(k))return '';
  const routes=d.outcomes.map((o,i)=>i?o:d);
  const counts=new Map();
  for(const p of routes){
    const label=endpointLabel(k,p);
    counts.set(label,(counts.get(label)||0)+1);
  }
  if(counts.size>1)return [...counts].map(([label,n])=>label+' · '+n).join(' / ');
  const different=new Set(routes.map(p=>p.osm).filter(Boolean)).size>1;
  const label=endpointLabel(k,d);
  if(different)return label+' · разные объекты';
  if(k==='park')return label+(d.endType==='boundary'?' · проверь вход':' · проверь проход');
  if(k==='school')return label+' · проверь классы';
  return label+' · '+siteLabel(k,d);
}
function shortReason(r,h) {
  if(r.value==null)return r.why+(r.data?.nearby?.length?' · есть объекты для проверки':'');
  const k=r.key;
  if(r.state==='no'){
    const d=linear(k)?r.limit-r.value:r.value-r.limit;
    return (linear(k)?'Ближе на ':'Дольше на ')+display(k,d)+(r.estimate?' · оценка':'');
  }
  if(r.manual)return 'Твой замер';
  if(r.estimate)return 'Справочник · '+h.ref.station;
  const finish=destinationSummary(k,r.data);
  if(r.partial)return 'Маршруты найдены · '+r.data.outcomes.length+' из '+r.data.total+(finish?' · '+finish:'');
  if(finish)return finish;
  if(r.why==='Зависит от подъезда')return r.why;
  if(!linear(k)&&!r.data?.outcomes)return 'Прежний расчёт · обнови карту';
  if(r.state==='off'&&r.data?.name){
    const name=k==='metro'&&/^\d+$/.test(r.data.name)?'Вход № '+r.data.name:r.data.name;
    return name+(['school','clinic'].includes(k)?' · проверь профиль':'');
  }
  if(!linear(k)&&r.data?.outcomes&&r.data.total>1)return 'Входов на карте — '+r.data.total;
  if(gapText(r.data))return h.entries.length?'По дорожкам карты':'От контура дома';
  return r.why;
}
function statusText(states) {
  const rows=states.flatMap(s=>s.rows.filter(r=>r.state!=='off'));
  const partial=rows.filter(r=>r.partial).length, unsure=rows.filter(r=>r.why==='Зависит от подъезда').length;
  if(!rows.length)return 'Для отбора открой «Мои условия» и выбери показатели.';
  if(unsure)return 'Выбери точку старта под адресом. Время от разных входов пересекает заданный лимит.';
  if(partial)return 'Для части входов нет маршрута. Выбери свой подъезд или добавь замер.';
  if(rows.some(r=>r.state==='no'))return 'Нажми на выделенное значение, чтобы увидеть величину отклонения и ближайший порог.';
  if(estimates)return 'Время до метро и расстояния зависят от полноты карты. Проверь их перед просмотром.';
  if(rows.some(r=>r.state==='unk'&&linear(r.key)&&r.value==null))return 'Если на карте нет линии, расстояние до неё остаётся неизвестным.';
  if(rows.some(r=>r.state==='unk'&&!linear(r.key)&&r.value!=null&&!r.manual))return 'Выбери время в таблице, чтобы сверить точку старта, вход и маршрут.';
  if(rows.some(r=>r.state==='unk'))return 'Выбери показатель, чтобы узнать, каких данных не хватает.';
  return 'Все включённые условия выполнены по имеющимся замерам.';
}
function routeDetails(h,d,k='metro'){
  if(!d?.outcomes)return '<p class="notice">Замер сохранён по старой методике. Обнови карту в карточке дома для расчёта по входам.</p>';
  const first=d.outcomes[0];
  const goal=endpointLabel(k,d);
  let out=!d.path?'<p class="notice">Для этой точки сохранилось только время и расстояние до дорожки. Схемы пути нет.</p>':'<div class="routefacts"><div><small>Путь по сети</small><strong>'+Math.round(d.length)+' м</strong></div><div><small>Финиш</small><strong>'+osm('node/'+d.goalId,goal)+'</strong></div></div>';
  const entries=activeEntry(h)?h.entries.filter(e=>e.id===activeEntry(h)):h.entries;
  if(entries.length){
    out+='<h3>Время от входа</h3><div class="entrances">'+entries.map(e=>{
      const m=d.outcomes.find(o=>o.entryId===e.id);
      const dest=m===first?d:m;
      const finish=m&&k!=='metro'?'<small>'+esc(endpointLabel(k,dest))+(dest.osm?' · '+osm(dest.osm,dest.name):'')+'</small>':'';
      const number=h.entries.indexOf(e)+1;
      const start=m?.exact?'От входа':m?gapText({outcomes:[m]}):'Нет маршрута';
      return '<div class="entryline"><span>'+osm('node/'+e.id,'Точка '+number)+(e.ref?' · '+esc(e.ref):'')+'<small>'+start+'</small>'+finish+'</span><b>'+(m?(m.exact?'':'≈ ')+display('metro',m.value):'—')+'</b></div>';
    }).join('')+'</div>';
  }else out+='<p>Подъезд неизвестен. Разрыв от контура до дорожки — '+display('rail',first.gap)+'. Время подхода не учтено.</p>';
  if(d.outcomes.length<d.total)out+='<p class="notice">Маршруты найдены для '+d.outcomes.length+' из '+d.total+' входов. Остальные точки в диапазон не входят.</p>';
  if(d.total>1)out+='<small>На схеме кратчайший найденный путь. Для каждой точки выбран ближайший по времени доступный вариант. Финиши могут различаться. Диапазон в таблице читается как минуты и секунды.</small>';
  if(new Set(d.outcomes.map(o=>o.goalId)).size>1)out+='<p class="notice">От разных подъездов кратчайшие пути ведут к разным точкам назначения.</p>';
  return out;
}
function footprint(h){
  if(!h.outline)return '';
  const xy=projection(h.outline[0]),ps=h.outline.map(xy),xs=ps.map(p=>p[0]),ys=ps.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),low=Math.min(...ys),top=Math.max(...ys);
  const scale=36/Math.max(1,right-left,top-low);
  const coords=ps.map(([x,y])=>[22+(x-(right+left)/2)*scale,22-(y-(top+low)/2)*scale].map(n=>n.toFixed(1)).join(',')).join(' ');
  return '<svg class="footprint" viewBox="0 0 44 44" aria-hidden="true"><polygon points="'+coords+'" fill="#c6e4db" stroke="#226958" stroke-width="1.3" stroke-linejoin="round"/></svg>';
}
