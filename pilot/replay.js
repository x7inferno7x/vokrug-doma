'use strict';
// Offline replay of grouped Overpass responses. A local metric cutoff approximates
// Overpass around for the individual outlines. Keep full ways crossing a cutoff.
function scopedElements(home,group){
  const xy=projection(home.outline[0]),ring=home.outline.map(xy);
  const x=ring.map(p=>p[0]),y=ring.map(p=>p[1]);
  const [l,b,r,t]=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
  function near(ps,d){
    for(let i=0;i<ps.length;i++){
      const a=ps[i],q=ps[i+1]||a;
      if(Math.max(a[0],q[0])<l-d||Math.min(a[0],q[0])>r+d||Math.max(a[1],q[1])<b-d||Math.min(a[1],q[1])>t+d)continue;
      for(let j=1;j<ring.length;j++){
        if(beyond(a,q,ring[j-1],ring[j],d))continue;
        if(segment(a,q,ring[j-1],ring[j]).value<=d)return true;
      }
    }
    return false;
  }
  const nodes=new Set(),result=[];
  for(const w of group){
    if(w.type!=='way'||!w.geometry?.every(goodPoint))continue;
    const a=w.tags;
    const radius=a.highway||a.railway==='rail'||['school','clinic'].includes(a.amenity)||a.healthcare==='clinic'||a.leisure==='park'||a.building==='school'?1250:a.building==='apartments'?550:40;
    if(near(w.geometry.map(xy),radius)){
      result.push(w);
      for(const id of w.nodes)nodes.add(id);
    }
  }
  for(const n of group){
    if(n.type!=='node'||!goodPoint(n))continue;
    if(nodes.has(n.id)||near([xy(n)],1250))result.push(n);
  }
  return result;
}
function replay(study){
  const results=[];
  for(const [i,g] of sample.entries()){
    for(const n of g.numbers){
      const address=g.street+', '+n,query=parseAddress(address);
      const hits=candidates(query,study.addresses.elements).filter(x=>x.precise);
      const rec={i,address,matches:hits.length};
      results.push(rec);
      if(hits.length!==1)continue;
      const home=hits[0],group=study.groups[i];
      if(!group?.elements.length){rec.issue='Нет слоя';continue;}
      try{
        const features=scopedElements(home,group.elements);
        const report=calculate(home,features);
        rec.home=decodeHome({...home,report,date:study.date||'28.12.2026',timestamp:group.osm3s.timestamp_osm_base});
        rec.verdict=evaluate(rec.home,defaults()).state;
        rec.scenario=evaluate(rec.home,defaults(),true).state;
      }catch(e){rec.issue=e.message;}
    }
  }
  return results;
}
