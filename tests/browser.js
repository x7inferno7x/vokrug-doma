'use strict';
// Runs inside each isolated frame of the browser test page, after the app starts.
(async()=>{
try{
const problems=[];
let net=0;
window.fetch=()=>{net++;throw Error('offline')};
const expect=(x,msg)=>{if(!x)problems.push(msg)};
function widths(stage){
  const overflow=[...document.querySelectorAll('main,header,.finder,.matrix,.matrix td,.board,.banner,.cell,.filter,.headActions,.mobileAddress,.viewbar,.matrix table,dialog[open],.startPicker')].find(x=>x.clientWidth>0&&x.scrollWidth>x.clientWidth+2);
  if(overflow||document.documentElement.scrollWidth>innerWidth+2)problems.push(stage+' '+(overflow?.className||overflow?.tagName||'page'));
}
const q=s=>document.querySelector(s);
const change=(el,v)=>{el.value=v;el.dispatchEvent(new Event('change',{bubbles:true}))};
const openHouse=a=>{$('addr').value=a;$('addr').dispatchEvent(new Event('input'));q('#suggestions [data-act=offline]').click()};
expect(examples&&profile.metro.v===10&&!estimates&&homes[0]?.address==='Митинская улица, 10 к1','first run');
expect($('status').textContent.includes('точку 2'),'walkthrough');
widths('first');
const choice=q('#grid select[data-start="0"]');
change(choice,choice.options[2].value);
q('[data-act=scenario]').click();
expect($('status').textContent.includes('18 с в запасе')&&q('.headActions .yes'),'quick decision');
const backup=JSON.stringify(archive({homes,profile,estimates},true));
q('[data-act="examples"]').click();
expect(!estimates&&!activeEntry(homes[0]),'demo reset');
const restored=decodeState(JSON.parse(backup),true);
expect(restored.estimates&&restored.homes[0].selectedEntry===restored.homes[0].entries[1].id,'restore');
homes=[];examples=false;profile=defaults();estimates=false;controls();render(false);
openHouse('Митинская, 10 к1');openHouse('Митинская, 12');
add(decodeHome(offline.find(h=>h.entries.length>4&&existingIndex(h)<0)));
expect(homes.length===3,'homes');$('on-rail').click();change($('num-metro'),'10');
const cell=()=>q('[data-act=metric][data-k=metro][data-i="0"]');
const select=(i,root='#grid')=>{const p=q(root+' select[data-start="0"]');change(p,p.options[i].value)};
expect(cell().textContent.includes('9:42–10:06')&&cell().classList.contains('unk'),'range');widths('matrix');
select(1);expect(cell().textContent.includes('10 мин 6 с')&&cell().classList.contains('unk'),'strict');
$('est').click();expect(cell().classList.contains('no'),'scenario no');
cell().click();widths('modal');
const shape=q('#body svg').outerHTML;
select(2,'#body');expect(q('#body .big.yes')&&q('#body').textContent.includes('9 мин 42 с'),'fast');
expect(shape!==q('#body svg').outerHTML&&cell().classList.contains('yes'),'path');
expect(q('#body .notice').textContent.includes('13'),'gap');widths('modal2');
$('modal').close();select(0);expect(cell().textContent.includes('9:42–10:06'),'reset');
$('toggleFilters').click();$('showActive').click();widths('filters');
expect(document.querySelectorAll('.cell').length===3,'count');
homes[0].manual.metro={value:500,date:'test',note:'yes'};window.confirm=()=>false;
select(1);expect(!homes[0].selectedEntry&&homes[0].manual.metro,'cancel');
window.confirm=()=>true;select(1);expect(homes[0].selectedEntry&&!homes[0].manual.metro,'confirm');
$('showAll').click();
homes=[decodeHome(offline.find(h=>h.address==='Фрунзенская набережная, 24'))];render(false);
const parks=()=>q('[data-act=metric][data-k=park][data-i="0"]');
expect(parks().textContent.includes('Граница парка · 12 / Ворота парка · 7'),'mixed');
parks().click();widths('mixed');
const gate=homes[0].report.park.outcomes.find(o=>o.endType==='gate');
change(q('#body select[data-start]'),gate.entryId);
expect(parks().textContent.includes('Ворота парка')&&!parks().textContent.includes('Граница парка'),'gate only');
expect(q('#body .routefacts').textContent.includes('Ворота парка'),'finish');
widths('gate');$('modal').close();select(0);
q('[data-act=metric][data-k=school]').click();
expect(q('#body').textContent.includes('Вход в корпус'),'building');widths('school');$('modal').close();
expect(net===0,'network');
const before=JSON.stringify(homes);
$('addr').value='Тверская, 1';$('go').click();
await new Promise(resolve=>setTimeout(resolve,100));
expect(net===1&&$('results').textContent.includes('Сравнение сохранено')&&JSON.stringify(homes)===before,'offline recovery');
widths('error');
parent.postMessage({w:innerWidth,msg:problems.join(', ')||'ОК'},'*');
}catch(err){parent.postMessage({w:innerWidth,msg:String(err)+' '+err.line},'*')}
})();
