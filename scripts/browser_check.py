"""Build a standalone offline browser test after scripts/build.py."""
from pathlib import Path
import html

root = Path(__file__).resolve().parents[1]
src = (root / 'dist/index.html').read_text()
fixture = '<script>\n' + (root / 'tests/browser.js').read_text() + '</script>'
widths = (320, 390, 430, 740, 768, 1024, 1280)
doc = """<!doctype html><html lang="ru"><meta charset="utf-8">
<title>Демонстрация 0.8 · Проверка</title>
<style>body{font:16px system-ui}iframe{position:absolute;left:-4000px;top:0;border:none}</style>
<h2>Вокруг дома · Проверка переключения входов</h2>
<p>Ожидается семь результатов. Если один из них отсутствует, проверка не завершена.</p>
<p id="out"></p>
<script>
addEventListener('message',event=>{
  const frame=[...document.querySelectorAll('iframe')].find(f=>f.contentWindow===event.source);
  if(!frame||frame.dataset.done||Number(frame.width)!==event.data?.w)return;
  frame.dataset.done='yes';
  document.getElementById('out').textContent+=event.data.w+' px — '+event.data.msg+' / ';
});
</script>"""
for width in widths:
    page = src.replace('vokrug-v', f'vokrug-qa08-{width}-v').replace('</body>', fixture + '</body>')
    page = page.replace('<head>', f'<head><script>try{{localStorage.removeItem("vokrug-qa08-{width}-v8")}}catch{{}}</script>',1)
    if 'vokrug-v' in page or f'vokrug-qa08-{width}-v8' not in page:
        raise ValueError('Check storage isolation')
    doc += f'<iframe title="Экран {width}" width="{width}" height="810" srcdoc="{html.escape(page)}"></iframe>'
(root / 'dist/browser-check.html').write_text(doc + '</html>')
print('Open dist/browser-check.html in Safari')
