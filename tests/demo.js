'use strict';
(function testDemo(){
  let count=0;
  function checkDemo(x,msg){if(!x)throw Error(msg);count++;}
  examplesPair();
  const results=()=>homes.map(h=>evaluate(h,profile,estimates));
  checkDemo(examples&&homes.length===2&&homes[1].address==='Митинская улица, 12','pair');
  checkDemo(!estimates&&!profile.rail.on&&profile.metro.v===10,'strict start');
  checkDemo(results().every(s=>s.state==='unk'),'incomplete coverage');
  checkDemo(demoHint(results()).includes('точку 2'),'hint');
  const h=homes[0];
  h.selectedEntry=h.entries[1].id;
  checkDemo(demoHint(results()).includes('18 с в запасе'),'fast entrance');
  estimates=true;
  checkDemo(results().map(x=>x.state).join()==='yes,no','one qualifies');
  h.selectedEntry=h.entries[0].id;
  checkDemo(demoHint(results()).includes('6 с сверх лимита'),'slow entrance');
  checkDemo(results().every(s=>s.state==='no'),'none qualify');
  const saved=archive({homes,profile,estimates},true);
  checkDemo(saved.version==='0.8.0','release');
  saved.version='0.7.0';
  const loaded=decodeState(JSON.parse(JSON.stringify(saved)),true);
  checkDemo(loaded.estimates&&loaded.homes[0].selectedEntry===h.entries[0].id,'legacy');
  examplesPair();
  checkDemo(!activeEntry(homes[0])&&!estimates,'restart');
  checkDemo(defaults().rail.on&&defaults().metro.v===15,'general defaults');
  (typeof print==='function'?print:console.log)(count+' demo checks passed');
})();
