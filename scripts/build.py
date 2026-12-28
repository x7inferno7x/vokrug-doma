"""Build the web page and a runtime-only Web Extension archive. No network."""
from pathlib import Path
import json, re, zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'
DIST.mkdir(exist_ok=True)
manifest = json.loads((ROOT / 'manifest.json').read_text())
version = manifest['version']
runtime = {'manifest.json', 'compare.html', 'popup.html', 'worker.js', 'style.css'}
pattern = r'<script src="([a-z]+\.js)"></script>'
for page in ('compare.html', 'popup.html'):
    runtime.update(re.findall(pattern, (ROOT / page).read_text()))

def embed(match):
    name = match[1]
    attrs = ' data-geo' if name in {'addresses.js','engine.js','routes.js'} else ''
    js = (ROOT / name).read_text()
    if '</script' in js.lower():
        raise ValueError('Unsafe inline script: ' + name)
    return '<script' + attrs + '>\n' + js + '\n</script>'

web = (ROOT / 'compare.html').read_text()
web = web.replace('<link rel="stylesheet" href="style.css">','<style>'+(ROOT/'style.css').read_text()+'</style>')
web = re.sub(pattern, embed, web)
web = web.replace('</body>','<script type="text/plain" data-geo>\n'+(ROOT/'worker.js').read_text()+'\n</script></body>')
if '<script src=' in web or web.count(' data-geo>') != 4 or version not in web:
    raise ValueError('Check the page dependencies and version')
(DIST / 'index.html').write_text(web)
archive = DIST / f'Vokrug_Doma_Safari_v{version}.zip'
with zipfile.ZipFile(archive, 'w') as z:
    for name in sorted(runtime):
        z.writestr(zipfile.ZipInfo(name), (ROOT/name).read_bytes(), zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert all(z.read(n)==(ROOT/n).read_bytes() for n in runtime)
print('Built dist/index.html and', archive.name)
