'use strict';
(async function background(){
  let n=0;
  const test=(ok,msg)=>{if(!ok)throw Error(msg);n++;};
  const p=(x,y)=>({lat:55.75+y/111320,lon:37.58+x/62800});
  const house={id:10,entries:[{id:1,...p(0,0)}],outline:[p(0,0),p(12,0),p(12,8),p(0,8),p(0,0)]};
  const layer=[{type:'way',id:3,tags:{highway:'footway'},nodes:[1,2],geometry:[p(0,0),p(-151,0)]},{type:'node',id:2,tags:{railway:'subway_entrance'}}];
  const expected=calculate(house,layer);
  function createSignal(){
    const listeners=new Set();
    return {aborted:false,addEventListener:(type,f)=>listeners.add(f),removeEventListener:(type,f)=>listeners.delete(f),
      cancel(){this.aborted=true;for(const f of listeners)f();},count:()=>listeners.size};
  }
  const job=signal=>computeMap(house,layer,false,signal);
  const original=globalThis.Worker;
  globalThis.Worker=undefined;
  const local=await job(createSignal());
  test(!local.background&&local.report.metro.value===expected.metro.value,'without worker');
  globalThis.document={querySelectorAll:()=>[]};
  let instance;
  globalThis.Worker=class{
    constructor(path){this.path=path;instance=this;}
    postMessage(d){this.data=d;}
    terminate(){this.stopped=true;}
  };
  const signal=createSignal(),pending=job(signal);
  test(instance.path==='worker.js'&&instance.data.home.id===10,'package worker');
  instance.onmessage({data:{report:expected}});
  const result=await pending;
  test(result.background&&result.report.metro.value===expected.metro.value,'background result');
  test(instance.stopped&&signal.count()===0,'released worker');
  const s=createSignal(),old=job(s);s.cancel();
  instance.onmessage({data:{report:expected}});
  test(await old.then(()=>false,e=>e.message.includes('отменён')),'late success ignored');
  test(s.count()===0&&instance.stopped,'cancel cleanup');
  test(await job(s).then(()=>false,()=>true),'pre-cancelled');
  const broken=job(createSignal());
  instance.onerror({preventDefault(){}});
  const restored=await broken;
  test(!restored.background&&restored.report.metro.value===expected.metro.value,'startup failure');
  const error=job(createSignal());
  instance.onmessage({data:{error:'bad input'}});
  test(await error.then(()=>false,e=>e.message==='bad input'),'reject invalid data');
  test(instance.stopped,'release after error');
  globalThis.Worker=original;
  (typeof print==='function'?print:console.log)(n+' background checks passed');
})().catch(e=>{(typeof print==='function'?print:console.log)('FAILED '+e.stack);if(typeof quit==='function')quit(1);else throw e;});
