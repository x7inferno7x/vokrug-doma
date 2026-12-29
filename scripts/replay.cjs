// Offline equivalent of pilot/verify.py for Node.js. Ignore sub-micrometre
// numerical round-off across engines, but compare every field and index.
const fs = require('node:fs');
const zlib = require('node:zlib');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const files = ['directory','addresses','engine','routes','state','offline','pilot/sample','pilot/replay'];
const code = files.map(f => fs.readFileSync(f+'.js','utf8')).join('\n;\n');
const study = JSON.parse(zlib.gunzipSync(fs.readFileSync('pilot/map.json.gz')));
const check = new vm.Script(code + '\n;({rows:replay(study),expected:offline.map(h=>decodeHome(h))});');
const {rows,expected} = check.runInNewContext({study});
assert.equal(rows.length,50);
assert.equal(rows.filter(r=>r.matches===0).length,3);
assert.equal(rows.filter(r=>r.matches>1).length,9);
const actual = rows.filter(r=>r.home).map(r=>r.home);
assert.equal(actual.length,38);
function same(a,b,path) {
  if (typeof a==='number' && typeof b==='number' && !Number.isInteger(b)) {
    assert.ok(Math.abs(a-b)<1e-6,path);
  } else if (a && b && typeof a==='object' && typeof b==='object') {
    assert.equal(Array.isArray(a),Array.isArray(b),path);
    assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);
    for (const k of Object.keys(b)) same(a[k],b[k],path+'.'+k);
  } else assert.equal(a,b,path);
}
same(actual,expected,'pilot');
console.log('OK: 50 addresses, 38 reports match offline.js');

// Reuse the same algorithm with a different sample, in a fresh JS context.
const control = JSON.parse(zlib.gunzipSync(fs.readFileSync('pilot/control/map.json.gz')));
const expectedControl = JSON.parse(fs.readFileSync('pilot/control/holdout-0.6.json','utf8'));
const modules = files.map(name=>name==='pilot/sample'?'pilot/control/sample':name)
  .concat(['pilot/control/audit','pilot/control/measure']);
const source = modules.map(name=>fs.readFileSync(name+'.js','utf8')).join('\n;\n');
const stats = vm.runInNewContext(source+'\n;checkControl(control,expectedControl)',{control,expectedControl});
console.log('Control verified:',expectedControl.facts.length,'addresses,',stats.homes,'single contours');
