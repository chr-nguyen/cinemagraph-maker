"""Bundle the editor for file managers that only grant access to one file."""
from pathlib import Path

root = Path(__file__).resolve().parent
html = (root / "editor.html").read_text()
html = html.replace('<link rel="stylesheet" href="style.css">',
                    '<style>\n' + (root / 'style.css').read_text() + '</style>')
for script in ('lake.js', 'coffee.js', 'events.js', 'director.js', 'apng.js', 'gif.js', 'motion.js', 'selection.js', 'dynamics.js', 'scene.js', 'app.js'):
    html = html.replace(f'<script src="{script}"></script>',
                        '<script>\n' + (root / script).read_text() + '</script>')
(root / 'index.html').write_text(html.replace('<!doctype html>', '''<!doctype html>
<!-- Generated from editor.html by build.py. Edit the source files and rebuild. -->'''))
