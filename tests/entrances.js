'use strict';
(function entranceTests(){
  let n=0;
  const ok=(x,label)=>{if(!x)throw Error(label);n++};
  const copy=x=>JSON.parse(JSON.stringify(x));
  const base=decodeHome(offline.find(h=>h.address==='Митинская улица, 10 к1'));
  const [slow,fast,mid]=base.entries.map(e=>e.id);
  const pick=id=>combine(base,{...base,selectedEntry:id});
  const judge=(h,model=false)=>assess(h,'metro',{on:true,v:10},model);
  const range=judge(base,true),a=judge(pick(fast)),b=judge(pick(slow));
  ok(range.state==='unk'&&range.why==='Зависит от подъезда'&&range.value===582&&range.high===606,'crossing');
  ok(a.value===582&&b.value===606&&judge(pick(mid)).value===583,'entry values');
  ok(a.state==='unk'&&b.state==='unk','missing approaches stay uncertain');
  ok(judge(pick(fast),true).state==='yes'&&judge(pick(slow),true).state==='no','scenario verdicts');
  ok(a.data.path!==b.data.path&&b.data.entryId===slow&&b.data.length>a.data.length,'own shape');
  ok(gapText(a.data).includes('13')&&gapText(b.data).includes('13'),'visible gap');
  ok(judge({...pick(slow),selectedEntry:null}).high===606&&judge(base).value===582,'range restored');
  ok(routeFor(pick(slow),'rail')===base.report.rail&&routeFor(pick(slow),'road')===base.report.road,'independent distances');
  const partial=copy(pick(slow));
  partial.ref={minutes:1};
  partial.report.metro.outcomes=partial.report.metro.outcomes.filter(o=>o.entryId!==slow);
  const missing=judge(partial,true);
  ok(missing.state==='unk'&&missing.value===null&&!missing.data.path&&!missing.estimate,'no fallback at isolated entrance');
  ok(judge({...partial,selectedEntry:null},true).partial,'partial house');
  const legacy=copy(base);
  legacy.report.method=5;
  for(const key of knownKeys){
    const d=legacy.report[key];
    if(d.outcomes)d.outcomes=d.outcomes.map(({entryId,goalId,gap,value,exact})=>({entryId,goalId,gap,value,exact}));
  }
  const old=decodeState({version:'0.5.0',format:'vokrug-map',homes:[legacy]},true).homes[0];
  const oldRoute=judge({...old,selectedEntry:slow}).data;
  ok(oldRoute.value===606&&!oldRoute.path&&!oldRoute.name&&!oldRoute.osm&&!oldRoute.from,'no borrowed legacy route');
  ok(routeDetails({...old,selectedEntry:slow},oldRoute).includes('Схемы пути нет'),'legacy explanation');
  ok(judge({...old,selectedEntry:fast}).data.path.length>1,'original legacy shape');
  const withManual=pick(fast);
  const measured={value:500,date:'today',note:'checked'};
  withManual.manual={metro:measured,park:measured,rail:measured};
  const changed=combine(withManual,pick(slow));
  ok(!changed.manual.metro&&!changed.manual.park&&changed.manual.rail.value===500,'only walking times reset');
  ok(combine(withManual,pick(fast)).manual.metro.value===500,'same start keeps time');
  const snapshot={profile:defaults(),homes:[withManual],estimates:true};
  const loaded=decodeState(copy(archive(snapshot,true)),true).homes[0];
  ok(loaded.selectedEntry===fast&&judge(loaded).value===500,'personal copy');
  const shared=decodeState(copy(archive(snapshot,false)),true).homes[0];
  ok(!shared.selectedEntry&&!judge(shared).manual&&judge(shared).high===606,'public export resets choice');
  for(const mutate of [
    h=>h.selectedEntry=-1,h=>h.entry=slow,h=>h.entries.push(h.entries[0]),
    h=>h.report.metro.outcomes[1].value++,h=>h.report.metro.outcomes[1].from[1]++,
    h=>h.report.metro.outcomes[1].path=[],h=>h.report.metro.outcomes[1].osm='bad',
    h=>h.report.metro.outcomes[1].endType='bad',h=>delete h.report.metro.outcomes]){
    const bad=copy(pick(slow));mutate(bad);
    let rejected=false;try{decodeHome(bad);}catch{rejected=true;}
    ok(rejected,'invalid route '+mutate);
  }
  let paths=0;
  for(const item of offline){
    const h=decodeHome(item);
    for(const key of knownKeys){
      if(linear(key))continue;
      const d=h.report[key];
      for(const e of h.entries){
        const result=routeFor({...h,selectedEntry:e.id},key);
        const saved=d.outcomes?.find(o=>o.entryId===e.id);
        if(!saved){
          if(result.value!=null||result.path)throw Error('unexpected path '+h.address);
          continue;
        }
        paths++;
        if(result.value!==saved.value||result.high!==saved.value||result.entryId!==e.id||
           result.goalId!==saved.goalId||!result.path||!result.osm||
           Math.ceil(result.length/1.25)!==result.value||
           dist(projection(h.outline[0])(e),result.from||result.path[0])>0.01)throw Error(h.address+' '+key);
      }
    }
  }
  ok(paths>174,'coverage');
  (typeof print==='function'?print:console.log)(n+' entrance checks passed, '+paths+' paths checked');
})();
