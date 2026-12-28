'use strict';
// No external network. Run as a standalone script with the app modules.
(async()=>{
  let passed=0;
  const test=(v,label)=>{if(!v)throw Error(label);passed++;};
  globalThis.URLSearchParams=class {constructor(data){this.data=data.data;}};
  const fakeSignal={aborted:false};
  for(const [response,pattern] of [
    [{ok:false,status:429},'занят'],
    [{ok:false,status:503},'503'],
    [{ok:true,json:async()=>({remark:'timeout',elements:[{}]})},'неполные'],
    [{ok:true,json:async()=>null},'неполные'],
    [{ok:true,json:async()=>{throw Error('broken');}},'нечитаемый'],
    [null,'связи']
  ]){
    globalThis.fetch=async()=>{if(!response)throw Error('offline');return response;};
    let reason='';
    try{await requestMap('query',fakeSignal);}catch(e){reason=e.message;}
    test(reason.includes(pattern),pattern);
  }
  globalThis.fetch=async(url,opts)=>{
    test(opts.credentials==='omit'&&opts.referrerPolicy==='no-referrer','privacy');
    test(opts.body.data==='query','payload');
    return {ok:true,json:async()=>({elements:[]})};
  };
  test((await requestMap('query',fakeSignal)).elements.length===0,'valid empty');
  const nodesMock={};
  globalThis.document={getElementById:id=>nodesMock[id]??=( {innerHTML:'',disabled:false} )};
  globalThis.AbortController=class{constructor(){this.signal={aborted:false};}abort(){this.signal.aborted=true;}};
  globalThis.setTimeout=globalThis.setInterval=()=>1;
  globalThis.clearTimeout=globalThis.clearInterval=()=>{};
  if(!globalThis.performance)globalThis.performance={now:()=>1};
  const pending=[];
  globalThis.fetch=()=>new Promise(resolve=>pending.push(()=>resolve({ok:true,json:async()=>({elements:[{}]})})));
  let called=[];
  const a=run('one',()=>called.push(1));
  await run('one',()=>called.push('duplicate'));
  test(pending.length===1,'duplicate');
  const b=run('two',()=>called.push(2));
  pending[1]();await b;pending[0]();await a;
  test(called.join(',')==='2','stale result');
  const c=run('three',()=>called.push(3));
  stop();pending[2]();await c;
  test(called.join(',')==='2'&&!nodesMock.go.disabled,'cancel');
  const d=run('four',()=>called.push(4));
  active.abort();pending[3]();await d;
  test(nodesMock.results.innerHTML.includes('вовремя')&&!nodesMock.go.disabled,'timeout');
  test(called.join(',')==='2','late timeout');
  const output=typeof print==='function'?print:console.log;
  output(passed+' network checks passed');
})().catch(e=>{(typeof print==='function'?print:console.log)('FAILED '+e.message+' '+e.stack);if(typeof quit==='function')quit(1);else throw e;});
