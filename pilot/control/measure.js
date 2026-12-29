'use strict';
// Compare physical endpoints and verdicts, independently of labels and path serialization.
function routeFacts(rows){
  const facts=rows.map(r=>{
    const row={address:r.address,matches:r.matches};
    if(r.issue)throw Error(r.address+' '+r.issue);
    if(!r.home)return row;
    const h=r.home;
    row.id=h.kind+'/'+h.id;
    row.starts=h.entries.length;
    row.defaults=[r.verdict,r.scenario];
    for(const k of ['metro','park','school','clinic']){
      const d=h.report[k];
      if(!d.outcomes){row[k]=d.reason;continue;}
      row[k]=d.outcomes.map((o,i)=>{
        const p=i===0?d:o;
        return [o.entryId,o.goalId,p.osm,p.endType,o.value,Math.round(o.gap*100),o.exact];
      });
    }
    return row;
  });
  return {facts,coverage:auditCoverage(rows.filter(r=>r.home).map(r=>r.home))};
}
function checkControl(study,expected){
  const result=routeFacts(replay({...study,date:'29.12.2026'}));
  if(JSON.stringify(result)!==JSON.stringify(expected))throw Error('Control results differ from 0.6. Inspect the per-address comparison.');
  return result.coverage;
}
