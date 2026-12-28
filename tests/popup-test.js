'use strict';
(async()=>{
  const submit=async value=>{fields.addr.value=value;await fields.go.onsubmit({preventDefault(){}});};
  await submit('Тверская 10, кв-ра 9');
  if(launched.length||saved.draft||!fields.hint.textContent)throw Error('invalid address');
  await submit('Кутузовский пр-т, 26, корп. 1');
  if(launched[0].url!=='extension://test/compare.html'||saved.draft!==fields.addr.value)throw Error('valid address');
  await submit('');
  if(launched.length!==2||saved.draft)throw Error('empty draft');
  (typeof print==='function'?print:console.log)('3 popup checks passed');
})().catch(e=>{(typeof print==='function'?print:console.log)('FAILED '+e.message);if(typeof quit==='function')quit(1);else throw e;});
