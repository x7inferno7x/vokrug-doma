"""Recalculate the pilot without network or browser. Run from the archive root."""
import gzip, json, pathlib, subprocess, tempfile, sys, shutil
root=pathlib.Path(__file__).resolve().parents[1]
jsc='/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc'
if not pathlib.Path(jsc).is_file():
    sys.exit('Requires macOS JavaScriptCore')
with tempfile.TemporaryDirectory() as tmp:
    data=pathlib.Path(tmp)/'map.json'
    data.write_bytes(gzip.decompress((root/'pilot'/'map.json.gz').read_bytes()))
    js='''const rows=replay(JSON.parse(readFile(%s)));
    const usable=rows.filter(r=>r.home);
    if(rows.length!==50||usable.length!==offline.length||rows.filter(r=>r.matches===0).length!==3||rows.filter(r=>r.matches>1).length!==9)throw Error('Counts differ');
    for(const [i,r] of usable.entries()){
      if(JSON.stringify(decodeHome(offline[i]))!==JSON.stringify(r.home))throw Error('Mismatch '+r.address);
    }
    print('OK: '+rows.length+' addresses, '+usable.length+' reports match offline.js');'''%json.dumps(str(data))
    files=['directory.js','addresses.js','engine.js','routes.js','state.js','offline.js','pilot/sample.js','pilot/replay.js']
    subprocess.run([jsc,*files,'-e',js],cwd=root,check=True)
