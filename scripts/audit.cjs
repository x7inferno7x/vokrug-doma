// Recompute the 0.6 reference independently of the network or browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const code = ['addresses.js','engine.js','offline.js','pilot/control/sample.js','pilot/control/audit.js']
  .map(read).join('\n;\n');
const script = new vm.Script(code + `
  const planned = sample.flatMap(group => group.numbers.map(n => parseAddress(group.street+', '+n)));
  const streets = new Set(offline.map(h => parseAddress(h.address).part));
  const disjoint = planned.every(a => a && !streets.has(a.part));
  const unique = new Set(planned.map(a => a.part+'|'+a.number)).size;
  JSON.stringify({planned:planned.length,unique,disjoint,coverage:auditCoverage(offline)});
`);
const result = JSON.parse(script.runInNewContext({}));
assert.equal(result.planned,15);
assert.equal(result.unique,15);
assert.ok(result.disjoint);
console.log(JSON.stringify(result.coverage,null,2));
const baseline = JSON.parse(read('pilot/control/baseline-0.6.json'));
assert.deepStrictEqual(result.coverage,baseline,'Coverage changed. Explain the differences against 0.6 before updating the check.');
console.log('Control sample and 0.6 coverage verified');
