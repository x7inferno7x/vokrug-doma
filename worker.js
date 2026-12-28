'use strict';
if(typeof calculate!=='function') importScripts('addresses.js','engine.js','routes.js');
self.onmessage=({data:{home,elements,light}})=>{
  try { self.postMessage({report:calculate(home,elements,light)}); }
  catch(e) { self.postMessage({error:e.message}); }
};
