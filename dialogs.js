'use strict';
function homeDialog(i){
  const h=homes[i];
  const start=activeEntry(h);
  let body=diagram(h,[],start);
  if(h.outline)body+='<p>'+osm((h.kind||'way')+'/'+h.id,'Контур OpenStreetMap')+' · '+(start?'точка '+(h.entries.findIndex(e=>e.id===start)+1):h.entries.length?'отмечено входов — '+h.entries.length:'подъезд неизвестен')+'</p><small>Загрузка '+esc(h.date)+'. Срез OSM '+esc(h.timestamp||'не указан')+'. Год по start_date: '+esc(h.year||'не указан')+'.</small>';
  const nb=h.report?.neighbors;
  if(nb)body+='<p><b>Застройка в 500 м</b></p><p>Год известен у '+nb.n+' из '+nb.total+' домов'+(nb.total?' ('+Math.round(100*nb.n/nb.total)+'%)':'')+'. '+(nb.median!=null?'Медиана — '+nb.median+'.'+(nb.q1!=null?' Средние 50% известных годов — от '+nb.q1.toLocaleString('ru-RU',{useGrouping:false})+' до '+nb.q3.toLocaleString('ru-RU',{useGrouping:false})+'.':''):'Медиана скрыта. Нужно минимум 10 известных годов и покрытие от 70%.')+'</p>';
  if(h.ref)body+='<p>Год по справочникам</p><div>'+link(registry,'Домсканер')+' · '+h.ref.years[0]+'<br>'+link(h.ref.url,'Новострой-М')+' · '+h.ref.years[1]+'</div><small>Сверено 28.12.2026. '+(h.ref.years[0]!==h.ref.years[1]?'Годы расходятся. Проверь технический паспорт дома.':'Оба источника указывают один год.')+'</small>';
  if(h.entry&&h.entries.length>1)body+='<p>Прежний расчёт сделан для одного входа. Чтобы получить остальные пути, обнови карту.</p>';
  body+='<div class="actions">'+btn(h.report?'Обновить карту':'Найти на карте','refresh',i,'','soft')+'</div><small>Overpass получит улицу и номер дома. При выборе нового входа придётся заново внести ручные замеры времени.</small>';
  const tips=evaluate(h,profile,estimates).rows.filter(r=>['no','unk'].includes(r.state)).sort((a,b)=>Number(b.state==='no')-Number(a.state==='no')).slice(0,3);
  const questions={rail:'Слышны ли поезда в квартире вечером?',road:'Куда выходят окна спальни?',metro:'Сколько занимает путь до работающего входа?',school:'Какие классы учатся в этом корпусе?',clinic:'В этом филиале принимают взрослых?',park:'Открыта ли ближайшая калитка?'};
  if(tips.length)body+='<hr><h3>На просмотре</h3><ul>'+tips.map(r=>'<li>'+questions[r.key]+'</li>').join('')+'</ul>';
  showDialog(h.address,body+'<hr><form id="editName"><label>Моя подпись<input id="name" maxlength="45" value="'+esc(h.label)+'" placeholder="Например, квартира с балконом"></label><button class="primary">Сохранить</button></form>');
  $('editName').onsubmit=e=>{e.preventDefault();h.label=$('name').value.trim();examples=false;render();$('modal').close();};
}
function detail(i,k) {
  const h=homes[i],r=assess(h,k,profile[k],estimates),m=r.manual,d=r.data,meters=linear(k);
  const target=suggestedLimit(r);
  const reason=r.state!=='no'?'':target==null?'Потребуется порог за пределами шкалы.':('Ближайший порог на шкале — '+target+(meters?' м':' мин')+'. '+(meters&&!m?'С учётом запаса 5 м. При неполных данных останется «Уточнить».':''));
  let body='<p>'+esc(title(h))+'</p><div class="big '+r.state+'">'+esc(valueText(r))+'</div><p>'+(r.state==='off'?'':badge[r.state]+(r.model?'*':'')+' · ')+esc(r.why)+'. '+reason+'</p>';
  if(!meters){
    body+=startPicker(h,i,k);
    if(gapText(d))body+='<p class="notice">'+esc(gapText(d))+'. Время по этому участку не добавлено.</p>';
  }
  if(!meters&&destinationSummary(k,d)&&d.path)body+='<p class="notice">'+esc(destinationSummary(k,d))+(d.total>1?'. На схеме показан самый быстрый путь.':'')+'</p>';
  if(m)body+='<p>'+esc(m.note)+' · '+esc(m.date)+'</p>';
  if(d?.path)body+=(m?'<h3>Отдельно по карте · '+measuredText(k,d.value,d.high)+'</h3>':'')+diagram(h,d.path,d.entryId??h.entry,d.from)+'<p>'+osm(d.osm,k==='metro'&&/^\d+$/.test(d.name)?'Вход в метро № '+d.name:d.name)+' · '+esc(h.date)+'</p>'+
    '<p class="sub">'+(meters?'Кратчайший отрезок от контура до оси линии. Запас 5 м у порога условный. Данные карты могут быть неполными.':'Длина по размеченным дорожкам '+Math.round(d.length)+' м при 4,5 км/ч. '+(d.exact?'От отмеченного входа.':d.outcomes?.[0]?.exact?'На схеме путь от входа.':'Путь от дорожки рядом с домом.')+' Не учтено ожидание светофоров. Это один вариант пути.')+'</p>';
  if(!meters&&(d?.path||d?.outcomes))body+=routeDetails(h,d,k);
  if(d?.nearby?.length)body+='<h3>'+(d.path?'Другие объекты на карте':'Что можно проверить на карте')+'</h3><ul class="nearby">'+d.nearby.map(p=>'<li>'+osm(p.osm,p.name)+(siteLabel(k,p)?'<small>'+esc(siteLabel(k,p))+'</small>':'')+'</li>').join('')+'</ul><small>До трёх объектов по меткам карты. Назначение и доступность входа не подтверждены. Эти варианты не влияют на отбор.</small>';
  if(d?.path&&k==='school')body+='<p>'+siteLabel(k,d)+'. '+(d.endType==='gate'||d.site==='grounds'?'Путь внутри территории не измерен. ':'')+'Проверь, есть ли в этом корпусе 5–9 классы.</p>';
  if(d?.path&&k==='clinic')body+='<p>'+siteLabel(k,d)+'. Уточни, принимает ли здесь участковый терапевт.</p>';
  if(d?.path&&k==='park')body+='<p>'+(d.endType==='boundary'?'На схеме путь до границы парка. Вход в этой точке не подтверждён. ':'')+'Проверь доступность прохода и часы работы парка.</p>';
  if(r.model&&estimates)body+='<p>Сценарий по карте предполагает, что замер полный. Для строгой оценки отключи сценарий.</p>';
  if(h.ref&&k==='metro')body+='<p>'+link(h.ref.url,'Новострой-М')+' · '+h.ref.minutes+' мин до «'+h.ref.station+'»</p><p class="sub">Сверено 28.12.2026. Метод и вход не указаны. Учитывается только в сценарии по карте без выбранного входа при отсутствии других замеров.</p>';
  if(!h.report||(!meters&&(h.light||(d?.path&&!d.outcomes)||!h.report.method||(d?.outcomes&&!d.path))))body+='<div class="actions">'+btn('Найти дом на карте','refresh',i,'','soft')+'</div><small>Улица и номер дома будут переданы Overpass.</small>';
  body+='<hr><h3>Свой замер</h3><p class="sub">Замер заменяет значение для отбора. '+(meters?'Измерь кратчайшее расстояние от контура до ближайшей линии.':'Сверь вход и назначение объекта. Для отбора будет учитываться именно этот маршрут.')+'</p>'+
  '<form id="measure"><div class="row"><label>'+(meters?'Метры':'Минуты')+'<input type="number" required id="value" min="0" max="'+(meters?50000:300)+'" step="'+(meters?0.1:1)+'" value="'+(m?(meters?m.value:Math.floor(m.value/60)):'')+'"></label>'+
  (meters?'':'<label>Секунды<input id="sec" type="number" min="0" max="59" step="1" required value="'+(m?m.value%60:0)+'"></label>')+'</div>'+
  '<label>Объект и источник<input required id="note" maxlength="150" value="'+esc(m?.note)+'" placeholder="'+(meters?'Участок пути, источник':'Название, вход, где проверил')+'"></label>'+
  '<div id="warning" role="alert" class="error"></div><div class="actions"><button class="primary">Сохранить замер</button>'+(m?btn('Убрать замер','unmeasure',i,k):'')+'</div></form>';
  showDialog(rules.find(row=>row[0]===k)[1],body);
  $('measure').onsubmit=e=>{
    e.preventDefault();
    const value=meters?Number($('value').value):Number($('value').value)*60+Number($('sec').value),note=$('note').value.trim();
    if(!note||(!meters&&!value)){$('warning').textContent='Укажи источник и ненулевое время маршрута.';return;}
    h.manual[k]={value,note,date:currentDate()};examples=false;render();$('modal').close();
  };
}
function about() {
  showDialog('Как устроено сравнение',
  '<p>Обязательные условия включаются галочкой. Точные замеры на границе проходят. Для расстояний по карте применяем интервал неопределённости ±5 м. Одного нарушения достаточно для отказа. При пробелах без нарушения результат — «Уточнить».</p>'+
  '<h3>Справочник</h3><p>Сохранены 38 расчётов по пяти улицам на 28.12.2026. Их можно открыть без сети. Дополнительно есть справочные годы для 12 домов в Хамовниках. Время до метро влияет на вывод только в сценарии по карте, если маршрут не найден. Звёздочка означает, что в выводе участвует оценка.</p>'+
  '<h3>Карта Москвы</h3><p>После подтверждения контура ищем объекты в радиусе 1,25 км. Быстрый режим загружает только линии, полный также строит маршруты и проверяет годы соседних домов. Учитываем наземную железную дорогу без служебных веток и мостов. Для дорог берём классы от secondary до motorway. Близкая линия может нарушить условие. Отсутствие линии не доказывает тишину.</p>'+
  '<p>Ищем короткий путь по связным дорожкам при 4,5 км/ч. Под адресом можно выбрать точку старта без запроса к карте. Нумерация точек на схеме условная. После неё показана метка входа с карты, если она есть. «Все входы» возвращает диапазон времени. Если время пересекает лимит или для части точек нет пути, выдаём «Уточнить». Известные разрывы до дорожек показываем отдельно, без добавления времени по прямой. Школу, профиль поликлиники и проход в парк нужно сверить вручную. Для своего маршрута нажми на ячейку и введи замер.</p>'+
  '<p>Годы соседей берём из start_date жилых домов apartments по карте в 500 м от дома. В новых расчётах берём центр площади контура либо внутреннюю точку для вогнутого дома. Здания с одним ID считаем один раз. При менее 10 известных годах или покрытии ниже 70% скрываем медиану.</p>'+
  '<h3>Данные</h3><p>Сравнение хранится в этом браузере. На внешние страницы переходим только по ссылке. Запрос карты отправляет Overpass улицу и базовый номер, затем ID здания. Автоматического обновления нет.</p>'+
  '<p>'+link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors · ODbL')+'</p>');
}
document.addEventListener('change',e=>{
  const picker=e.target.closest('select[data-start]');
  if(!picker)return;
  const {start:i,metric:k}=picker.dataset,h=homes[i],id=Number(picker.value)||null;
  if(!h||id===activeEntry(h))return;
  const dirty=k&&Array.from($('measure').elements).some(x=>x.tagName==='INPUT'&&x.value!==x.defaultValue);
  if((dirty||Object.keys(h.manual).some(key=>!linear(key)))&&
     !window.confirm('При смене входа удалятся ручные замеры времени для этого дома и несохранённые правки. Расстояния останутся. Продолжить?')){
    picker.value=activeEntry(h)||'';
    return;
  }
  homes[i]=combine(h,{...h,selectedEntry:id});
  undoEntry=null;
  render();
  if(k)detail(i,k);
  const panel=k?$('body'):$('grid');
  panel.querySelector('select[data-start="'+i+'"]')?.focus({preventScroll:true});
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;
  const {act,i,k}=b.dataset;
  switch(act) {
    case 'undo':if(undoEntry){({homes,examples}=undoEntry);undoEntry=null;stop();render();}break;
    case 'hide':$('suggestions').innerHTML='';break;
    case 'retry':if(retry)retry();break;
    case 'lightRetry':case 'light':loadReport(true);break;
    case 'shell':if(draftHome)add({id:'custom-'+draftHome.address,address:draftHome.address,manual:{}});break;
    case 'applyImport':if(pendingImport){
      stop();({homes,profile,estimates,examples}=pendingImport);pendingImport=null;undoEntry=null;
      controls();render();$('modal').close();$('addr').value='';suggestions();$('results').textContent='Сравнение восстановлено.';
    }break;
    case 'manual': {
      const a=parseAddress($('addr').value);if(!a)return;
      const address=formatAddress(a);
      add({id:'custom-'+address,address,manual:{}});break;
    }
    case 'offline':{
      const item=offline[i];if(!item)return;
      const j=homes.findIndex(h=>sameBuilding(item,h));
      if(j>=0){homeDialog(j);break;}
      add(decodeHome(item),'Добавлен сохранённый расчёт от 28.12.2026. Для новых данных открой «Детали».');
      break;
    }
    case 'pick': {
      const existing=homes.findIndex(h=>h.address===lookup[i].address);
      if(existing>=0)homeDialog(existing);else {examples=false;add(fromRef(lookup[i]));}
      break;
    }
    case 'scenario':estimates=!estimates;$('est').checked=estimates;render();break;
    case 'drop':undoableRemove(null);break;
    case 'examples':stop();undoEntry=null;examplesPair();controls();render();break;
    case 'remove':undoableRemove(+i);break;
    case 'focus':$('addr').focus();break;
    case 'stop':stop();break;
    case 'choose':choose(i);break;
    case 'calculate':loadReport();break;
    case 'metric':detail(i,k);break;
    case 'home':homeDialog(i);break;
    case 'refresh':refreshTarget=homes[i];$('modal').close();$('addr').value=homes[i].address;$('addr').focus();search(true);break;
    case 'unmeasure':delete homes[i].manual[k];render();$('modal').close();break;
    case 'erase':stop();mapCache.clear();draftHome=null;refreshTarget=null;pendingImport=null;undoEntry=null;homes=[];profile=defaults();estimates=examples=false;$('addr').value='';suggestions();controls();render();$('modal').close();break;
  }
});
async function init() {
  let draft='',data,failed=false;
  try {
    const keys=[key,...olderKeys];
    const saved=local?await local.get([...keys,'draft']):Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
    const previous=olderKeys.find(k=>saved[k]);
    if(!saved[key]&&previous){
      saved[key]=saved[previous];
      $('save').textContent='Открыта копия прошлого сравнения';
    }
    if(saved.draft){draft=saved.draft;await local.remove('draft');}
    if(saved[key])data=decodeState(JSON.parse(saved[key]));
  } catch {failed=true;}
  if(data?.examples&&!data.homes.length)data.examples=false;
  if(data?.homes && data.profile)({homes,profile,estimates,examples}=data);
  else if(!draft)examplesPair();
  $('addr').value=draft;
  function sync(value) {
    if(!value || value===JSON.stringify({homes,profile,estimates,examples}))return;
    try {
      const next=decodeState(JSON.parse(value));undoEntry=null;revision++;
      if(!Array.isArray(next.homes)||!next.profile)return;
      if($('modal').open)$('modal').close();
      stop();
      ({homes,profile,estimates,examples}=next);
      controls();render(false);
      $('save').textContent='Обновлено из другой вкладки';
    } catch {}
  }
  if(!local)window.addEventListener('storage',e=>{if(e.key===key)sync(e.newValue);});
  else (globalThis.browser||globalThis.chrome).storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&changes[key] && !storeState.writing)sync(changes[key].newValue);
  });
  $('addr').oninput=()=>{refreshTarget=null;stop();suggestions();};
  $('finder').onsubmit=e=>{e.preventDefault();search();};
  $('catalog').onclick=()=>{stop();suggestions(true);};
  $('est').onchange=()=>{estimates=$('est').checked;render();};
  $('toggleFilters').onclick=()=>{
    const b=$('toggleFilters');
    b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'));
  };
  $('reset').onclick=()=>{profile=defaults();estimates=false;controls();render();};
  $('showAll').onclick=()=>{activeOnly=false;render(false);};
  $('showActive').onclick=()=>{activeOnly=true;render(false);};
  $('about').onclick=about;
  $('export').onclick=manageData;
  $('clear').onclick=()=>showDialog('Очистить сравнение?','<p>Адреса, подписи, замеры и условия будут удалены из версии '+releaseVersion+' в этом браузере. Предыдущие версии сохранятся.</p><div class="actions">'+btn('Удалить данные','erase','','','primary')+'</div>');
  if(failed)$('save').textContent='Не удалось восстановить сохранённые данные';
  controls();render(false);suggestions();
}
function manageData(){
  pendingImport=null;
  const data={homes,profile,estimates};
  showDialog('Мои данные','<h3>Сохранить сравнение</h3><p>Личная копия содержит условия, адреса, подписи и ручные замеры. В выгрузке карты только расчёты, точки входа и адреса.</p><div id="downloads" class="actions"></div><hr><h3>Восстановить из JSON</h3><p class="sub">Можно открыть личную копию или экспорт карты версий 0.2.0, 0.3.0, 0.4.0, 0.5.0, 0.6.0, 0.7.0 и 0.8.0. При загрузке карты условия возвращаются к исходным.</p><label>Локальный файл<input id="source" type="file" accept=".json,application/json"></label><div id="preview" aria-live="polite"></div>');
  for(const personal of [true,false]){
    const json=archive(data,personal);
    if(!json.homes.length)continue;
    const url=URL.createObjectURL(new Blob([JSON.stringify(json)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;
    a.download=personal?'Vokrug_Personal.json':'Vokrug_OSM_Reports.json';
    a.textContent=personal?'Личная копия ↓':'Расчёты карты ↓';a.className='soft';
    $('downloads').append(a);
    $('modal').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true});
  }
  if(!homes.length)$('downloads').textContent='Список домов пока пуст.';
  const input=$('source'),preview=$('preview');
  let attempt=0;
  input.onchange=async()=>{
    pendingImport=null;
    const selected=input.files[0],n=++attempt;
    preview.textContent='';
    if(!selected)return;
    try {
      if(selected.size>3000000)throw Error('Файл больше 3 МБ.');
      const raw=await selected.text();
      if(attempt!==n||!input.isConnected)return;
      const data=decodeState(JSON.parse(raw),true);
      pendingImport=data;
      preview.innerHTML='<ul>'+data.homes.map(h=>'<li>'+esc(h.address)+'</li>').join('')+'</ul><p>Эти данные заменят текущее сравнение на устройстве.</p>'+btn('Заменить сравнение','applyImport','','','primary');
    }catch{preview.textContent='Не удалось проверить JSON. Выбери исходную выгрузку до 3 МБ. Сравнение не изменено.';}
  };
}
init();
