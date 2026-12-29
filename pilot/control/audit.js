'use strict';
// Input is the output of the route engine, without manual overrides.
// Keep homes and routes as separate denominators. The first shape is on the report.
function auditCoverage(homes){
  const targets={},metro=[];
  for(const k of ['park','school','clinic']){
    const rows=homes.filter(h=>h.report[k].outcomes?.length);
    const endpoints=rows.map(h=>{
      const d=h.report[k];
      const routes=d.outcomes.map((o,i)=>{
        const source=i===0?d:o;
        return {entry:o.entryId,object:source.osm??null,finish:source.endType??'unknown',
          node:o.goalId,seconds:o.value,gap:o.gap};
      });
      return {address:h.address,routes};
    });
    const paths=endpoints.flatMap(row=>row.routes);
    const mixed=endpoints.filter(row=>new Set(row.routes.map(p=>p.finish)).size>1);
    targets[k]={
      homes:rows.length,missing:homes.length-rows.length,
      objects:new Set(paths.map(p=>p.object).filter(Boolean)).size,
      fastestBoundary:rows.filter(h=>h.report[k].endType==='boundary').length,
      routes:paths.length,byFinish:Object.fromEntries(['boundary','gate','door','unknown'].map(t=>[t,paths.filter(p=>p.finish===t).length])),
      mixed:mixed.map(row=>row.address)
    };
  }
  for(const v of [10,15]){
    const rule={on:true,v},limit=v*60;
    const evaluations=homes.map(h=>{
      const strict=assess(h,'metro',rule),scenario=assess(h,'metro',rule,true);
      const d=h.report.metro;
      const near=d.outcomes?.some(o=>Math.abs(o.value-limit)<=30);
      const crosses=d.value<=limit&&d.high>limit;
      return {address:h.address,strict:strict.state,scenario:scenario.state,crosses,near};
    });
    const counts=key=>Object.fromEntries(['yes','unk','no'].map(s=>[s,evaluations.filter(x=>x[key]===s).length]));
    metro.push({minutes:v,strict:counts('strict'),scenario:counts('scenario'),
      near:evaluations.filter(x=>x.near).map(x=>x.address),
      crosses:evaluations.filter(x=>x.crosses).map(x=>x.address)});
  }
  return {homes:homes.length,targets,metro};
}
