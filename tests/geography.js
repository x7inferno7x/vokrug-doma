'use strict';
(function geography(){
  const gate=(id,t={})=>({type:'node',id,tags:{railway:'subway_entrance',...t}});
  const addr='Тестовая улица, 16';
  const road=(nodes,points,tags={})=>way(222,nodes,points,{highway:'footway',...tags});
  const endpoints=[gate(10),gate(11)];
  const multiple={...home,entry:null,entries:[{id:1,...a},{id:2,...b}],address:addr};
  const geometry=[road([10,1,2,11],[v(-90,0),a,b,v(210,0)]),...endpoints];
  const report=calculate(multiple,geometry);
  const d=report.metro;
  check(d.total===2&&d.outcomes.length===2&&d.exact,'all entrances');
  check(d.high>d.value,'range');
  check(d.value===Math.ceil(dist(projection(a)(v(-90,0)),[0,0])/1.25),'independent length');
  check(d.outcomes[0].goalId===10&&d.outcomes[1].goalId===10,'optimal via another entry');
  const manual=calculate({...multiple,entry:2},geometry).metro;
  check(manual.total===1&&manual.value===d.high,'single entry');
  const split=[road([10,1],[v(-710,0),a]),road([2,11],[b,v(900,0)]),...endpoints];
  const ranged=calculate(multiple,split);
  const judge=(metro,v,scenario=false)=>assess({report:{metro}},'metro',{on:true,v},scenario);
  check(judge(ranged.metro,10).state==='unk','split threshold');
  check(judge(ranged.metro,10,true).state==='unk','scenario split threshold');
  check(judge(ranged.metro,13).state==='yes','all entries fit');
  check(judge(ranged.metro,5).state==='unk','incomplete goal search');
  check(judge(ranged.metro,5,true).state==='no','scenario all fail');
  check(ranged.metro.outcomes[1].goalId===11,'different destinations');
  const partial=calculate(multiple,[...split.slice(0,3),gate(11,{entrance:'exit'})]);
  check(partial.metro.outcomes.length===1&&partial.metro.total===2,'isolated entry');
  check(judge(partial.metro,20,true).state==='unk','no verdict with partial coverage');
  const h2=decodeHome({...multiple,report:ranged,date:'28.12.2026'});
  check(h2.report.metro.high===ranged.metro.high&&h2.report.metro.exact,'range survives storage');
  const second=routeFor({...h2,selectedEntry:2},'metro');
  check(second.goalId===11&&second.osm!==h2.report.metro.osm&&second.exact,'switch destination');
  check(assess({...h2,selectedEntry:1},'metro',{on:true,v:10}).state==='yes','exact entry passes');
  const snapped=[road([10,11],[v(-120,-8),v(120,-8)]),gate(11)];
  const joined=calculate(home,snapped).metro;
  check(joined.gap>7.9&&joined.gap<8.1&&!joined.exact,'snap between vertices');
  check(joined.length>119&&joined.length<121,'exclude approach');
  check(judge(joined,10).state==='unk','approximate strict');
  check(!calculate(home,[road([10,11],[v(-90,-36),v(90,-36)]),gate(11)]).metro.value,'35 m limit');
  for(const tags of [{barrier:'fence'},{barrier:'wall'},{railway:'rail'},{highway:'primary'},{natural:'water'},{building:'yes'}]){
    const fence=way(999,[22,23],[v(-15,-4),v(15,-4)],tags);
    check(!calculate(home,[...snapped,fence]).metro.value,'blocked start '+JSON.stringify(tags));
  }
  check(!calculate(home,[road([10,11],[v(-100,-8),v(100,-8)],{bridge:'yes'}),gate(11)]).metro.value,'no snapping to bridge');
  check(!calculate(home,[road([1,10],[a,v(-90,0)],{'oneway:foot':'-1'}),gate(10)]).metro.value,'oneway');
  check(!calculate(home,[road([1,10],[a,v(-90,0)]),gate(10,{access:'private'})]).metro.value,'private entrance');
  check(!calculate(home,[road([1,10],[a,v(-90,0)]),gate(10,{exit:'yes'})]).metro.value,'exit only');
  for(const name of ['Детская поликлиника №2','Стоматологическая клиника','Ветеринарная клиника','Диагностический центр'])check(!siteType({amenity:'clinic',name}),name);
  check(!siteType({amenity:'school',name:'Школа №9, дошкольное отделение'}),'preschool');
  check(!siteType({amenity:'school',name:'Музыкальная школа'}),'music');
  check(siteType({amenity:'school',name:'Школа №9'})==='school','school');
  check(!siteType({building:'school',amenity:'kindergarten',name:'Школа №9'}),'kindergarten');
  const concave=[[0,0],[10,0],[10,1],[1,1],[1,9],[10,9],[10,10],[0,10],[0,0]];
  check(pointInside(internalPoint(concave),concave),'concave building');
  const stats=yearsAround(home,[...mock,mock[11]],mock[0].points);
  check(stats.total===14&&stats.n===10,'dedup buildings');
  check(stats.q1===1952.25&&stats.q3===1956.75,'quartiles');
  for(const h of pilot) for(const key of ['rail','road','school','metro','park']){
    const r=h.report[key],p0=h.outline[0],rad=Math.PI/180;
    const geo=([x,y])=>[p0.lat*rad+y/6371000,p0.lon*rad+x/(6371000*Math.cos(p0.lat*rad))];
    const hav=(p,q)=>2*6371000*Math.asin(Math.sqrt(Math.sin((p[0]-q[0])/2)**2+Math.cos(p[0])*Math.cos(q[0])*Math.sin((p[1]-q[1])/2)**2));
    const points=r.path.map(geo);
    const sum=points.slice(1).reduce((v,pt,i)=>v+hav(pt,points[i]),0);
    check(Math.abs(sum-(r.length??r.value))<1,'path consistency '+h.address+' '+key);
  }
  // Verify spatial pruning against a brute-force reference, including
  // zero distance, endpoints and candidates exactly at the cutoff.
  const polygon=concave;
  for(const y of [-1250,-1250.01,-100,-0.001,0,0.5,4,9,22,1199,1259,1260]){
    const path=[[-10,y],[15,y],[30,y+10]];
    const ways=[{tags:{railway:'rail'},points:path,id:18}];
    let expected=Infinity;
    for(let j=1;j<polygon.length;j++)for(let i=1;i<path.length;i++){
      expected=Math.min(expected,segment(polygon[j-1],polygon[j],path[i-1],path[i]).value);
    }
    check(lineFacts(polygon,ways).rail.value===(expected>1250?undefined:expected),'spatial pruning '+y);
  }
  for(const change of [
    m=>m.outcomes[0].gap=38, m=>m.outcomes[0].goalId=0,
    m=>m.outcomes[1].entryId=m.outcomes[0].entryId,m=>m.total+=1,
    m=>m.outcomes[1].value=-1,m=>m.endType='other'
  ]){
    const item=JSON.parse(JSON.stringify(h2));
    change(item.report.metro);
    let failed=false;
    try{decodeHome(item);}catch{failed=true;}
    check(failed,'invalid entrance metadata');
  }
  const source={homes:[h2],profile:defaults(),estimates:false};
  for(const personal of [true,false]){
    const loaded=decodeState(JSON.parse(JSON.stringify(archive(source,personal))),true);
    check(loaded.homes[0].report.metro.high===ranged.metro.high,'round trip range');
    check(judge(loaded.homes[0].report.metro,10,true).state==='unk','round trip threshold');
  }
  // Independent shortest paths via Floyd-Warshall on small deterministic networks.
  let seed=9;
  const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  for(let trial=0;trial<20;trial++){
    const n=9,edges=new Map(),matrix=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?0:Infinity));
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j&&next()%3===0){
      const w=1+next()%80;matrix[i][j]=w;
      if(!edges.has(i))edges.set(i,[]);edges.get(i).push([j,w]);
    }
    for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)matrix[i][j]=Math.min(matrix[i][j],matrix[i][k]+matrix[k][j]);
    const mismatch=matrix.some((row,i)=>{const result=paths(edges,i);return row.some((len,j)=>len!==(result.costs.get(j)??Infinity));});
    check(!mismatch,'Floyd-Warshall '+trial);
  }
  (typeof print==='function'?print:console.log)(checks+' total including geography');
})();
