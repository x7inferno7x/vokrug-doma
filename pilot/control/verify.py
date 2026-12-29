"""Replay both the 0.6 pilot metrics and the 15-address holdout using JavaScriptCore."""
import gzip, json, pathlib, subprocess, tempfile

root = pathlib.Path(__file__).resolve().parents[2]
jsc = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'
files = ['directory.js','addresses.js','engine.js','routes.js','state.js','offline.js',
         'pilot/control/sample.js','pilot/replay.js','pilot/control/audit.js','pilot/control/measure.js']
with tempfile.TemporaryDirectory() as folder:
    raw = pathlib.Path(folder)/'control.json'
    raw.write_bytes(gzip.decompress((root/'pilot/control/map.json.gz').read_bytes()))
    js = '''const input=JSON.parse(readFile(%s));
    const expected=JSON.parse(readFile("pilot/control/holdout-0.6.json"));
    const stats=checkControl(input,expected);
    if(JSON.stringify(auditCoverage(offline))!==JSON.stringify(JSON.parse(readFile("pilot/control/baseline-0.6.json"))))throw Error('Pilot metrics changed');
    print('Control verified: '+expected.facts.length+' addresses, '+stats.homes+' single contours');''' % json.dumps(str(raw))
    subprocess.run([jsc,*files,'-e',js],cwd=root,check=True)
