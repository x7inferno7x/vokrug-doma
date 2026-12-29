'use strict';
(function reliability(){
  let count=0;
  function ok(value,label){if(!value)throw Error(label);count++;}
  const copy=x=>JSON.parse(JSON.stringify(x));
  const rule={on:true,v:15};
  const h=decodeHome(offline.find(x=>x.address==='Фрунзенская набережная, 24'));
  const park=h.report.park;
  const gate=park.outcomes.find(x=>x.endType==='gate');
  const first=park.outcomes[0];
  const choose=id=>routeFor({...h,selectedEntry:id},'park');
  const mixed=destinationSummary('park',park);
  ok(mixed.includes('Граница парка · 12')&&mixed.includes('Ворота парка · 7'),'mixed labels');
  ok(choose(gate.entryId).osm!==park.osm,'different objects');
  ok(destinationSummary('park',choose(gate.entryId)).startsWith('Ворота парка'),'gate');
  ok(destinationSummary('park',choose(first.entryId)).startsWith('Граница парка'),'boundary');
  ok(routeDetails(h,park,'park').includes('Ворота парка'),'entry details');
  ok(shortReason(assess(h,'park',rule),h)===mixed,'matrix summary');
  ok(assess({...h,selectedEntry:gate.entryId},'park',rule,true).state==='unk','gate is not proof');
  ok(assess(h,'park',rule,true).state==='unk','mixed uncertain');
  const school=h.report.school;
  ok(school.site==='building'&&endpointLabel('school',school)==='Вход в корпус','school building');
  ok(routeFor({...h,selectedEntry:school.outcomes[1].entryId},'school').site==='building','entry metadata');
  ok(endpointLabel('school',{endType:'gate',site:'building'})==='Ворота школы','gate precedes building');
  ok(endpointLabel('school',{endType:'door',site:'grounds'})==='Вход на территорию','grounds');
  ok(siteEvidence('school',{type:'node',tags:{}}).site==='point','point not a building');
  ok(siteEvidence('school',{type:'way',tags:{amenity:'school'}}).site==='grounds','area');
  for(const name of ['Городская поликлиника, отделение диализа','Травмпункт при поликлинике','Поликлиника эндокринологии','Детская поликлиника']){
    ok(!siteType({amenity:'clinic',name}),name);
  }
  const clinic=decodeHome(offline.find(x=>x.report.clinic.value));
  ok(clinic.report.clinic.site==='unknown','generic clinic');
  ok(siteEvidence('clinic',{tags:{name:'Взрослая поликлиника'}}).site==='adult','explicit signal');
  ok(siteEvidence('clinic',{tags:{'healthcare:speciality':'general'}}).site==='general','general practice');
  for(const site of ['general','adult','unknown']){
    const test=copy(clinic);test.report.clinic.site=site;
    ok(assess(test,'clinic',{on:true,v:45},true).state==='unk','no automatic clinic approval');
  }
  const saved=archive({homes:[h],profile:defaults(),estimates:false},true);
  ok(decodeState(copy(saved),true).homes[0].report.school.site==='building','0.7 roundtrip');
  const old=copy(saved);old.version='0.6.0';old.homes[0].report.method=6;
  delete old.homes[0].report.school.site;
  const prev=decodeState(old,true).homes[0];
  ok(siteLabel('school',prev.report.school)==='Корпус не уточнён','no inferred legacy evidence');
  ok(destinationSummary('park',prev.report.park)===mixed,'legacy endpoints');
  for(const mutate of [d=>d.school.site='adult',d=>d.school.outcomes[1].site='bad',d=>d.park.site='building']){
    const bad=copy(h);mutate(bad.report);
    let failed=false;try{decodeHome(bad);}catch{failed=true;}
    ok(failed,'reject metadata from another category');
  }
  (typeof print==='function'?print:console.log)(count+' reliability checks passed');
})();
