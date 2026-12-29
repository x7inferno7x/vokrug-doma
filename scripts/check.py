"""Run the same eight test groups on macOS or Node and check the final builds."""
from pathlib import Path
import subprocess
import shutil
import sys

ROOT = Path(__file__).resolve().parents[1]
JSC = Path('/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc')
common = 'directory.js snapshot.js addresses.js engine.js routes.js state.js '
groups = [
    (common + 'tests/check.js tests/stability.js tests/geography.js', 'total including geography'),
    (common + 'compare.js search.js tests/network.js', 'network checks passed'),
    (common + 'compare.js search.js tests/background.js', 'background checks passed'),
    ('tests/popup-fixture.js addresses.js popup.js tests/popup-test.js', 'popup checks passed'),
    (common + 'offline.js insights.js compare.js search.js tests/pilot.js', 'pilot checks passed'),
    (common + 'offline.js insights.js compare.js tests/entrances.js', 'entrance checks passed'),
    (common + 'offline.js insights.js compare.js tests/reliability.js', 'reliability checks passed'),
    (common + 'offline.js insights.js compare.js tests/demo.js', 'demo checks passed')
]
use_jsc = JSC.exists() and '--node' not in sys.argv
if not use_jsc and not shutil.which('node'):
    sys.exit('Install Node.js 22+ or use JavaScriptCore on macOS')
for path in [*ROOT.glob('*.js'), *ROOT.glob('tests/*.js'), *ROOT.glob('pilot/*.js')]:
    cmd = [JSC, '-e', "new Function(readFile("+repr(str(path))+"))"] if use_jsc else ['node','--check',path]
    subprocess.run(cmd, cwd=ROOT, check=True)
for files, marker in groups:
    js = '\n;\n'.join((ROOT/f).read_text() for f in files.split())
    cmd = [JSC, *files.split()] if use_jsc else ['node','--unhandled-rejections=strict', '-']
    result = subprocess.run(cmd, input='' if use_jsc else js, text=True, cwd=ROOT,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    print(result.stdout, end='', flush=True)
    if result.returncode or marker not in result.stdout or any(x in result.stdout for x in ('FAILED','Exception:')):
        sys.exit('Failed group: ' + files)
if use_jsc:
    subprocess.run([sys.executable,'pilot/verify.py'],cwd=ROOT,check=True)
    subprocess.run([sys.executable,'pilot/control/verify.py'],cwd=ROOT,check=True)
else:
    subprocess.run(['node','scripts/replay.cjs'],cwd=ROOT,check=True)
    subprocess.run(['node','scripts/audit.cjs'],cwd=ROOT,check=True)
subprocess.run([sys.executable, 'scripts/build.py'],cwd=ROOT,check=True)
