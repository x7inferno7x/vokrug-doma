'use strict';
// Only a single Moscow street and a building number may enter the map query.
function parseAddress(raw) {
  if(typeof raw!=='string'||raw.length>160)return null;
  let s=raw.normalize('NFKC').toLowerCase().replaceAll('ё','е').replace(/[‐‑–—]/g,'-').replace(/\s+/g,' ').trim();
  if(!/^[а-я0-9., /-]+$/.test(s))return null;
  s=s.replace(/^(?:россия[ ,]+)?(?:(?:г\.?|город) *)?москва[ ,]+/,'')
    .replace(/^(?:[а-я-]+ административный округ|[а-я]{1,4}ао) *, */,'')
    .replace(/^(?:район [а-я -]+|[а-я -]+ район) *, */,'')
    .replace(/[,\.]+/g,' ').replace(/ +/g,' ').trim();
  if(/(?:^|[ \d-])(?:кв|кв-?ра|квартира|апарт|апартаменты|оф|офис|подъезд|под|этаж|эт|помещение|пом|комната|комн|тел|телефон|индекс|домофон|код)(?:[ \d-]|$)/.test(s))return null;
  s=s.replace(/ (?:дом|д) *(?=\d)/,' ').replace(/ *\/ */g,'/')
    .replace(/(\d[а-я]?) *(?:корпус|корп|к) *(?=\d)/g,'$1к')
    .replace(/(\d[а-я]?) *(?:строение|стр|с) *(?=\d)/g,'$1с');
  const m=s.match(/^(.+?) (\d{1,4}(?:\/\d{1,4})?[а-я]?(?:к\d{1,4}[а-я]?)?(?:с\d{1,4}[а-я]?)?)$/);
  if(!m || !/[а-я]{2}/.test(m[1]))return null;
  const dict={'ул':'улица','наб':'набережная','пер':'переулок','пр-т':'проспект','пр-кт':'проспект','просп':'проспект','пр':'проспект','ш':'шоссе','бул':'бульвар','б-р':'бульвар','пр-д':'проезд','пл':'площадь','ал':'аллея'};
  const types=['улица','набережная','переулок','проспект','шоссе','бульвар','проезд','площадь','аллея','тупик'];
  const words=m[1].split(' ').map(w=>dict[w]||w);
  if(words.filter(w=>types.includes(w)).length>1)return null;
  const parts=words.filter(w=>!types.includes(w));
  if(parts.some((w,i)=>/^(?:корпус|корп|стр|строение|д|дом|район|москва|владение|вл)$/.test(w) ||
    (/\d/.test(w)&& !/^\d{1,3}-(?:я|й|е|ая|ый|ой|ий|летия)$/.test(w) &&
    !(/^\d{1,4}$/.test(w)&&/^(?:года|лет|летия|марта|мая|ноября|октября|января|февраля|апреля|июня|июля|августа|сентября|декабря)$/.test(parts[i+1])))))return null;
  const part=parts.join(' '),number=m[2],base=number.match(/^\d+/)[0];
  if(part.length<2||!/[а-я]{2}/.test(part)||+base===0)return null;
  return {part,number,base,type:words.find(w=>types.includes(w)),street:words.join(' ')};
}
function formatAddress(a) {
  const types=new Set(['улица','набережная','переулок','проспект','шоссе','бульвар','проезд','площадь','аллея','тупик','лет','года','имени']);
  return a.street.split(' ').map(w=>types.has(w)?w:w[0].toUpperCase()+w.slice(1)).join(' ')+', '+a.number;
}
function sameBuilding(a,b) {
  if(a.outline && b.outline)return a.id===b.id && (a.kind||'way')===(b.kind||'way');
  const x=parseAddress(a.address),y=parseAddress(b.address);
  return x&&y?x.part===y.part&&x.type===y.type&&x.number===y.number:a.address===b.address;
}
function addressQuery(a) {
  if(!a || !/^[а-я0-9 -]+$/.test(a.part)||!/^\d+$/.test(a.base)) throw Error('Некорректный адрес');
  const pattern=a.part.replaceAll('е','[еёЕЁ]').replace(/[а-дж-я]/g,c=>'['+c+c.toUpperCase()+']');
  return '[out:json][timeout:24];area["ISO3166-2"="RU-MOW"]["boundary"="administrative"]->.city;'+
    'wr["building"]["addr:street"~"'+pattern+'"]["addr:housenumber"~"^'+a.base+'([^0-9]|$)"](area.city)->.homes;'+
    '.homes out geom 60;(.homes;way(r.homes);)->.parts;node(w.parts)["entrance"];out body;';
}
function surroundingsQuery(h,light=false) {
  const id=Number(h.id);
  if(!Number.isSafeInteger(id)||id<=0) throw Error('Нет контура');
  const near='(around.home:1250)',head='[out:json][timeout:'+(light?20:38)+'];'+(h.kind==='relation'?'rel':'way')+'('+id+')->.home;(';
  const line='way[railway=rail]'+near+';';
  if(light)return head+line+'way[highway~"^(motorway|trunk|primary|secondary)$"]'+near+';);out geom;';
  return head+line+
   ['way[highway~"^(motorway|trunk|primary|secondary|pedestrian|footway|steps|path|living_street|residential|service|unclassified|tertiary|cycleway)$"]',
    'way[amenity~"^(school|clinic)$"]','way[healthcare=clinic]','way[leisure=park]','way[building=school]'].map(x=>x+near+';').join('')+
   'way[building](around.home:40);way[barrier](around.home:40);way[natural=water](around.home:40);way[waterway](around.home:40);way[railway=tram](around.home:40);'+
   'way[building=apartments](around.home:550);)->.ways;.ways out geom;('+
   'node(w.ways)[barrier];node(w.ways)[entrance];node(w.ways)[access];node(w.ways)[foot];node(w.ways)[locked];node(w.ways)["access:conditional"];node(w.ways)["foot:conditional"];'+
   'node[railway=subway_entrance]'+near+';node[amenity~"^(school|clinic)$"]'+near+';);out body;';
}
const goodPoint=p=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>=54&&p.lat<=57&&p.lon>=35&&p.lon<=40;
const validRing=pts=>Array.isArray(pts)&&pts.length>=4&&pts.length<=12000&&pts.every(goodPoint)&&pts[0].lat===pts.at(-1).lat&&pts[0].lon===pts.at(-1).lon&&new Set(pts.map(p=>p.lat+','+p.lon)).size>=3;
