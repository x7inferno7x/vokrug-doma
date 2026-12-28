'use strict';
const fields={addr:{value:''},go:{},hint:{}};
const launched=[],saved={};
globalThis.document={getElementById:id=>fields[id]};
globalThis.browser={
  storage:{local:{set:async obj=>Object.assign(saved,obj),remove:async k=>{delete saved[k];}}},
  runtime:{getURL:x=>'extension://test/'+x},
  tabs:{create:async tab=>launched.push(tab)}
};
globalThis.window={close(){}};
