"""Rebuild the standalone portal from the v0.11 base plus focused v0.12 modules.

public/index.html remains the deployable file. Re-running is idempotent and only
replaces the delimited extension, preserving the original application's body.
"""
from pathlib import Path
import hashlib
import json
import re

root = Path(__file__).parent
path = root / 'public/index.html'
html = path.read_bytes().decode('utf-8')
# The old upgrade hook seeded products/people into an existing empty catalog.
# Keep the fresh-browser example and the explicit demo action, not silent upgrades.
html = re.sub(r'^c81AutoDemo\(\);', 'if (!c82Raw) c81AutoDemo(); /* v0.12: preserve existing empty catalogs. */', html, flags=re.M)
scripts = ['core.js', 'market.js', 'assignments.js', 'editors.js', 'boot.js']
styles = ['core.css', 'market.css', 'assignments.css', 'editors.css']
source = root / 'src/v012'
js = '\n\n'.join((source / name).read_text(encoding='utf-8') for name in scripts)
css = '\n\n'.join((source / name).read_text(encoding='utf-8') for name in styles)
start_js, end_js = '/* CB12_BEGIN */', '/* CB12_END */'
start_css, end_css = '<!-- CB12_STYLE_BEGIN -->', '<!-- CB12_STYLE_END -->'
block_js = start_js + '\n' + js.replace('</script', '<\\/script') + '\nCB12.start();\n' + end_js
block_css = start_css + '\n<style id="clusterboard-v012">\n' + css + '\n</style>\n' + end_css
if start_js in html:
    html = re.sub(re.escape(start_js) + r'.*?' + re.escape(end_js), lambda _: block_js, html, flags=re.S)
else:
    initialization = re.compile(r"ui\.view = 'structure';\s*ui\.version = 'current';\s*ui\.inspectorOpen = false;\s*ui\.perspective = 'cluster';\s*ui\.goalCollapsed = \{\};\s*applyRoute5\(location\.hash\);\s*render\(\);\s*requestAnimationFrame\(\(\) => \{ if \(!document\.querySelector\(\"#app \.app, #app \.m7-focus-shell\"\)\)\s*throw Error\(\"EMPTY_APP: интерфейс не построен\"\); window\.CBRecovery\.ready\(\); save\(\); \}\);", re.S)
    html, count = initialization.subn(lambda _: block_js, html)
    if count != 1:
        raise SystemExit('Expected exactly one original startup block; no output written.')
if start_css in html:
    html = re.sub(re.escape(start_css) + r'.*?' + re.escape(end_css), lambda _: block_css, html, flags=re.S)
else:
    html = html.replace('</head>', block_css + '\n</head>', 1)
html = re.sub(r'(<meta name="clusterboard-version" content=")[^"]+', r'\g<1>0.12', html)
html = re.sub(r'(<meta name="clusterboard-build" content=")[^"]+', r'\g<1>daily-work-1', html)
html = html.replace('ClusterBoard <small>v0.11</small>', 'ClusterBoard <small>v0.12</small>')
html = re.sub(r'<title>.*?</title>', '<title>ClusterBoard 0.12 — управление кластером</title>', html, count=1)
encoded = html.encode('utf-8')
path.write_bytes(encoded)
version = {'version':'0.12','build':'daily-work-1','htmlSha256':hashlib.sha256(encoded).hexdigest(),'entrypoint':'index.html','ganttRoute':'#/initiatives/gantt','assignmentRoute':'#/goals/assignment','marketRoute':'#/market/tasks'}
(root / 'public/version.json').write_text(json.dumps(version,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Built ClusterBoard {version["version"]}: {len(encoded)} bytes; SHA256 {version["htmlSha256"]}')
