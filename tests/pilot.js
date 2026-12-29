'use strict';
(function pilotTests(){
  let count=0;
  function ok(x,label){if(!x)throw Error(label);count++;}
  const output=typeof print==='function'?print:console.log;
  ok(offline.length===38,'sample size');
  ok(new Set(offline.map(h=>h.kind+'/'+h.id)).size===38,'unique contours');
  const homes5=offline.map(h=>decodeHome(h));
  ok(homes5.filter(h=>h.entries.length).length===25,'entries');
  ok(homes5.filter(h=>h.report.metro.exact).length===2,'exact routes');
  ok(homes5.filter(h=>h.report.park.endType==='boundary').length===19,'park boundary');
  ok(homes5.filter(h=>h.report.school.value).length===4,'school count');
  ok(homes5.filter(h=>h.report.clinic.value).length===2,'clinic count');
  for(const h of homes5){
    const archived=archive({homes:[h],estimates:false,profile:defaults()},false);
    const loaded=decodeState(JSON.parse(JSON.stringify(archived)),true).homes[0];
    ok(loaded.report.method===7&&loaded.report.metro.high===h.report.metro.high&&JSON.stringify(loaded.report.clinic.nearby)===JSON.stringify(h.report.clinic.nearby),'archive '+h.address);
    ok(evaluate(h,defaults()).state!=='yes'&&h.report.metro.value>0,'conservative '+h.address);
  }
  for(const name of ['Младшая школа №1496','Начальная школа','Воскресная школа','Школа 1–4 классы','ЦРР №837'])ok(!siteType({amenity:'school',name}),name);
  ok(!siteType({building:'school',name:'Корпус 2'}),'generic building');
  ok(!siteType({amenity:'school','isced:level':'1'}),'primary');
  ok(siteType({amenity:'school',name:'Школа №171'})==='school','general school');
  for(const name of ['Клиника нервных болезней им. А. Я. Кожевникова','Клиника','Поликлиника при НИИ урологии','Детская городская поликлиника','Онкологический диспансер','Поликлиника.ру'])ok(!siteType({amenity:'clinic',name}),name);
  ok(siteType({amenity:'clinic',name:'Городская поликлиника №101'})==='clinic','adult candidate');
  ok(!siteType({amenity:'clinic',name:'Поликлиника','healthcare:speciality':'dermatology'}),'specialty');
  ok(siteType({amenity:'clinic','healthcare:speciality':'general'})==='clinic','general practice');
  const testHouse=homes5.find(h=>h.report.clinic.nearby);
  for(const invalid of [[{osm:'way/0',name:'X'}],[{osm:'node/1',name:5}],[{osm:'https://example.com',name:'Y'}],Array(4).fill({osm:'way/123',name:'Z'})]){
    const item=JSON.parse(JSON.stringify(testHouse));
    item.report.clinic.nearby=invalid;
    let failed=false;
    try{decodeHome(item);}catch{failed=true;}
    ok(failed,'bad candidate metadata');
  }
  examplesPair();
  ok(homes.length===2&&homes.every(h=>h.report.method===7),'pair');
  const matrixHTML=matrix(homes.map(h=>evaluate(h,defaults())));
  ok((matrixHTML.match(/class="mobileAddress"/g)||[]).length===16,'responsive labels');
  ok(!matrixHTML.includes('Прежний расчёт'),'new start');
  const dupe=[{address:'Первомайская улица, 3 к1'},{address:'ул. Первомайская, 3 корпус 1'}];
  ok(duplicates(dupe,dupe[0]),'two spellings of one number');
  ok(!duplicates(dupe,{address:'Первомайская улица, 3 к2'}),'different building number');
  ok(buildingInfo({building:'office',levels:6,year:2009}).includes('Офис · 6 эт. · 2009 г.'),'useful metadata');
  const card=candidateCard({...homes[0],city:'<unsafe>'},0);
  ok(!card.includes('<unsafe>')&&card.includes('&lt;unsafe&gt;'),'escaped metadata');
  const legacy=archive({homes:[homes[0]],estimates:true,profile:defaults()},true);
  legacy.version='0.4.0';delete legacy.homes[0].report.method;
  ok(decodeState(legacy,true).estimates,'version migration');
  output(count+' pilot checks passed');
})();
