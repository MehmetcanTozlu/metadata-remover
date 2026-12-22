#!/usr/bin/env python3
"""Build photo-editor.html, the Safari version of Photo Editor.

It reuses the editor page inside photo-editor.js (EDITOR_HTML) and adds the
browser parts kept in tools/web/: a start screen, merge, stitch, batch,
check before sharing, the metadata panel, automatic face and text blurring,
crop, shapes and watermark. The metadata parser comes from metadata-viewer.js.
Run it after changing any of these files:

    python3 tools/build-web-editor.py
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "tools", "web")


def read(*parts):
    return open(os.path.join(*parts), encoding="utf-8").read()


src = read(ROOT, "photo-editor.js")
version = re.search(r'const VERSION = "([^"]+)"', src).group(1)
start = src.index("const EDITOR_HTML = `") + len("const EDITOR_HTML = `")
end = src.index("`\n\n// ===== EDITOR HTML END")
html = src[start:end]
# Undo the template-literal escapes (the page uses no ${...}).
html = html.replace("\\\\", "\\").replace("\\`", "`")
html = html.replace('"__VERSION__"', '"%s"' % version)

# The metadata parser shared with Metadata Viewer (plain JavaScript).
viewer = read(ROOT, "metadata-viewer.js")
parser = viewer[viewer.index("// ===== PARSER START ====="):viewer.index("// ===== PARSER END =====")]


def replace_once(old, new):
    global html
    assert html.count(old) == 1, old[:60]
    html = html.replace(old, new)


replace_once('<meta charset="utf-8">', '''<meta charset="utf-8">
<title>Photo Editor</title>
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Photo Editor">
<meta name="theme-color" content="#111111">''')
replace_once('<button id="saveFiles">Files</button>', '<button id="saveFiles">Home</button>')
replace_once('<div id="msg" style="color:#aaa">Loading photo…</div>',
             '<div id="msg" style="color:#aaa; text-align:center; padding:20px; max-height:100%; overflow:auto">Loading…</div>')
replace_once('<div id="toast"></div>', '<div id="toast"></div>\n' + read(WEB, "body.html"))
replace_once('</style>', read(WEB, "web.css") + '</style>')

MODULES = ["core.js", "meta.js", "regions.js", "detect.js", "tools.js", "crop.js",
           "merge.js", "stitch.js", "batch.js", "check.js", "start.js"]
js = "\n// ===== web version (Safari) =====\n"
js += "\n// ----- metadata parser (from metadata-viewer.js) -----\n" + parser
for m in MODULES:
    js += "\n// ----- %s -----\n" % m + read(WEB, m)
replace_once("</script></body></html>", js + "</script></body></html>")

out = os.path.join(ROOT, "photo-editor.html")
open(out, "w", encoding="utf-8").write(html)
print("wrote", out, "(Photo Editor %s, %d KB)" % (version, len(html) // 1024))
