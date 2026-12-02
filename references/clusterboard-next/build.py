from pathlib import Path
import re

base = Path(__file__).parent
scripts = ['app.js', 'shared-workspace.js', 'structure-depth.js', 'shared-actions.js', 'market-age.js', 'goal-assignments.js', 'entity-editors.js', 'reference-ui.js', 'bootstrap.js']
styles = ['style.css', 'structure-depth.css', 'shared-workspace.css', 'market-age.css', 'goal-assignments.css', 'entity-editors.css', 'reference-ui.css']
html = (base/'template.html').read_text()
html = html.replace('/*STYLE*/', '\n'.join((base/name).read_text() for name in styles))
html = html.replace('/*DATA*/', (base/'datasets.json').read_text().replace('</', '<\\/'))
html = html.replace('/*APP*/', '\n'.join((base/name).read_text() for name in scripts))
(base/'dist').mkdir(exist_ok=True)
(base/'dist/index.html').write_text(html)
(base/'index.html').write_text(html)
print(f'Built ClusterBoard reference v3: {len(html.encode())} bytes')
