'use strict';
(function stabilityChecks(){
  const assertBad=(fn,msg)=>{
    let failed=false;
    try{fn();}catch{failed=true;}
    check(failed,msg);
  };
  for(const [s,num] of [
    ['Россия, Москва, район Хамовники, Фрунзенская наб., дом 16, корп. 2','16к2'],
    ['г. Москва, пр-т Мира, 12А, корп. 3','12ак3'],
    ['Кутузовский проспект, 26 к1','26к1'],
    ['Москва, ул. Митинская, 40 к2 с3','40к2с3'],
    ['ул. Академика Янгеля, 6, корп. 1','6к1'],
    ['улица 1905 года, 10','10'],
    ['ул. 8 Марта, 9','9'],
    ['3-я Фрунзенская улица, 4/6','4/6'],
    ['ул. Маросейка, 6 / 8 стр. 1','6/8с1'],
    ['Мичуринский проспект д. 18А стр. 2','18ас2']
  ]) check(parseAddress(s)?.number===num,s);
  for(const s of ['Тверская, 12, кв-ра 9','Тверская д 12, кв. 50','ул. Тверская 10 к 2 кв 2','Тверская 20 оф. 9','Тверская 20, подъезд 7','Тверская, дом 3, 10','Тверская, 2 домофон 20','Москва, ул. Лесная','Москва, 7','ул. 10','ул. Лесная, 0','ул. Лесная, 123456789','https://example.com','1;out body;',null])
    check(parseAddress(s)===null,'reject '+s);
  check(sameBuilding({address:'ул. Академика Янгеля, 6, корп. 1'},{address:'улица Академика Янгеля, 6 к1'}),'same');
  check(!sameBuilding({address:'Митинская ул., 40к1'},{address:'Митинская улица, 40с1'}),'structure differs');
  check(!sameBuilding({id:1,outline:[],kind:'relation'},{id:1,outline:[],kind:'way'}),'ID namespace');
  check(!walkable({highway:'footway','access:conditional':'no @ (...)'}),'conditional access');
  check(!openTags({locked:'yes'}),'locked');
  check(!openTags({foot:'use_sidepath'}),'sidewalk');
  const cache=new Map();
  cacheWrite(cache,'key', [{n:1}],1000);
  const first=cacheRead(cache,'key',1100);
  first[0].n=3;
  check(cacheRead(cache,'key',1120)[0].n===1,'immutable cache');
  check(!cacheRead(cache,'key',602000),'cache expiry');
  for(let i=0;i<30;i++)cacheWrite(cache,String(i),[i],i);
  check(cache.size===20,'bounded cache');
  const large=decodeState(snapshots,true);
  check(large.homes.length===3,'legacy import');
  const old=large.homes[0];
  old.label='Проверка';old.manual.metro={note:'Личный маршрут',value:908,date:'28.12.2026'};
  old.manual.rail={note:'Измерение',value:299.9,date:'28.12.2026'};
  const personal=archive(large,true),external=archive(large,false);
  check(!JSON.stringify(external).includes('Личный маршрут'),'manual privacy');
  check(!JSON.stringify(external).includes('Проверка'),'label privacy');
  check(!external.profile,'settings privacy');
  check(decodeState(personal,true).homes[0].manual.metro.value===908,'personal import');
  check(decodeState(external,true).homes.length===3,'map import');
  const low=assess(old,'rail',{on:true,v:300});
  check(suggestedLimit(low)===290,'manual scale');
  check(suggestedLimit(assess(old,'metro',{on:true,v:15}))===16,'seconds to minutes');
  check(suggestedLimit(assess({report:{rail:{value:460.5}}},'rail',{on:true,v:500}))===450,'map increment');
  check(assess({report:{rail:{value:305}}},'rail',{on:true,v:300},true).state==='unk','5m guard');
  check(assess({},'rail',{on:true,v:0}).state==='yes','minimum zero');
  check(!combine(old,{entry:111}).manual.metro,'entrance invalidation');
  check(combine(old,{entry:111}).manual.rail.value===299.9,'distance kept');
  check(combine(old,{entry:null}).manual.metro.value===908,'manual time kept');
  const clone=()=>JSON.parse(JSON.stringify(personal));
  const mutations=[
    p=>p.profile.rail.v=9999,p=>p.profile.rail.v=421,p=>p.profile.rail.on='false',
    p=>p.homes.push(p.homes[0]),p=>p.homes[0].manual.rail.value=-2,
    p=>p.homes[0].report.rail.value=13,p=>p.homes[0].report.metro.value=1,
    p=>p.homes[0].report.metro.osm='https://example.com',p=>p.homes[0].report.metro.path=[[]],
    p=>p.homes[0].outline[0]=null,p=>p.homes[0].outline=[],p=>p.homes[0].entry=-1,
    p=>p.homes[0].report.neighbors.n=10000,p=>p.homes[1]=p.homes[0],p=>p.version='x'
  ];
  for(const [i,fn] of mutations.entries()){
    const data=clone();fn(data);assertBad(()=>decodeState(data,true),'invalid import '+i);
  }
  const query=surroundingsQuery(old,true);
  check(!query.includes('footway')&&query.includes('railway=rail'),'quick mode');
  const light=calculate(home,features,true);
  check(light.rail.value===facts.rail.value&&!light.metro.value,'partial calculation');
  check(candidates(parseAddress('Тестовая, 16'),[{...building,geometry:[null]}]).length===0,'malformed geometry');
  check(candidates(parseAddress('Тестовая, 16'),[{...building,nodes:undefined}]).length===0,'missing nodes');
  assertBad(()=>calculate(home,[],false),'empty layer');
  check(summary([{state:'no'},{state:'unk'}]).counts.no===1,'counts');
  check(summary([{state:'yes'},{state:'unk'}]).counts.unk===1,'unknown');
  check(summary([{state:'off'}]).counts.off===1,'disabled');
  (typeof print==='function'?print:console.log)(checks+' total checks passed');
})();
