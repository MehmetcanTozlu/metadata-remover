#!/usr/bin/env python3
"""Build photo-editor.html, the Safari version of Photo Editor.

It reuses the editor page inside photo-editor.js (EDITOR_HTML) and replaces the
Scriptable parts with browser ones: a photo picker, full-resolution export and
the iOS share sheet for saving. Run it after changing the editor:

    python3 tools/build-web-editor.py
"""
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, "photo-editor.js"), encoding="utf-8").read()

version = re.search(r'const VERSION = "([^"]+)"', src).group(1)
start = src.index("const EDITOR_HTML = `") + len("const EDITOR_HTML = `")
end = src.index("`\n\n// ===== EDITOR HTML END")
html = src[start:end]
# Undo the template-literal escapes (the page uses no ${...}).
html = html.replace("\\\\", "\\").replace("\\`", "`")
html = html.replace('"__VERSION__"', '"%s"' % version)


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
replace_once('<button id="saveFiles">Files</button>', '<button id="saveFiles">New</button>')
replace_once('<div id="msg" style="color:#aaa">Loading photo…</div>',
             '<div id="msg" style="color:#aaa; text-align:center; padding:20px">Loading…</div>')
replace_once('<div id="toast"></div>', '''<div id="toast"></div>
  <input type="file" id="file" accept="image/*" style="display:none">
  <div id="ready"><div class="card">
    <div id="readyText" style="margin-bottom:14px; color:#ccc"></div>
    <button id="share" class="primary big">Save to Photos…</button>
    <button id="download" class="big">Download to Files</button>
    <button id="readyClose" class="big" style="background:transparent">Back to editing</button>
  </div></div>''')
replace_once('</style>', '''#ready { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: none; align-items: flex-end; z-index: 20; }
#ready .card { background: #1c1c1e; width: 100%; border-radius: 18px 18px 0 0; padding: 18px 16px calc(18px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 10px; text-align: center; }
button.big { padding: 14px; font-size: 17px; }
#msg button { margin-top: 14px; font-size: 17px; padding: 14px 22px; }
</style>''')

WEB = r'''
// ===== web version (Safari) =====
var original = null, savedBlob = null;
function pickPhoto() { $('file').click(); }
function welcome() {
  c.style.display = 'none';
  var m = $('msg'); m.style.display = 'block';
  m.innerHTML = '<div style="font-size:20px; color:#fff; font-weight:600">Photo Editor</div>' +
    '<div style="margin-top:6px">Draw, blur, pixelate or add text.<br>Saved photos keep full quality and contain no location or other metadata.</div>' +
    '<button class="primary" onclick="pickPhoto()">Choose a photo</button>';
}
$('file').onchange = function () { var f = this.files && this.files[0]; this.value = ''; if (f) openFile(f); };
function openFile(f) {
  showStatus('Opening photo…');
  c.style.display = 'none';
  var img = new Image();
  img.onload = function () {
    if (original && original.src) URL.revokeObjectURL(original.src);
    original = img; ops = []; redoStack = []; dragText = null;
    showStatus('Drawing ' + img.naturalWidth + '×' + img.naturalHeight + '…');
    if (!setup(img, [MAX_SIDE, 1600, 1200, 800])) { showStatus('Could not draw this photo: the browser ran out of memory.'); return; }
    $('msg').style.display = 'none'; c.style.display = '';
    state.textSize = Math.round(c.width / 14);
    render(); setTool('pen');
  };
  img.onerror = function () { showStatus('Could not open this file. Choose a photo (JPEG, HEIC or PNG).'); };
  img.src = URL.createObjectURL(f);
}

// The edits on a transparent layer: only pixels that differ from the photo.
function layerCanvas() {
  render();
  var w = c.width, h = c.height;
  var cur = ctx.getImageData(0, 0, w, h), orig = base.getContext('2d').getImageData(0, 0, w, h);
  var d = cur.data, e = orig.data, changed = false;
  for (var i = 0; i < d.length; i += 4) {
    if (d[i] === e[i] && d[i + 1] === e[i + 1] && d[i + 2] === e[i + 2]) d[i + 3] = 0; else changed = true;
  }
  if (!changed) return null;
  var o = document.createElement('canvas'); o.width = w; o.height = h;
  o.getContext('2d').putImageData(cur, 0, 0);
  return o;
}

// Full-resolution photo with the edits drawn on top. Safari allows canvases up
// to about 16.7 megapixels, so only larger photos (24/48 MP) are scaled down.
function exportFull(cb) {
  var w = original.naturalWidth, h = original.naturalHeight;
  var k = Math.min(1, Math.sqrt(16500000 / (w * h)));
  var o = document.createElement('canvas');
  o.width = Math.round(w * k); o.height = Math.round(h * k);
  var g = o.getContext('2d');
  g.drawImage(original, 0, 0, o.width, o.height);
  var L = layerCanvas();
  if (L) { g.imageSmoothingQuality = 'high'; g.drawImage(L, 0, 0, o.width, o.height); L.width = L.height = 1; }
  o.toBlob(function (b) { var size = [o.width, o.height]; o.width = o.height = 1; cb(b, size); }, 'image/jpeg', 1.0);
}

function fileName() {
  var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
  return 'Edited ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds()) + '.jpg';
}
function download(file) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
}

requestSave = function () {
  if (!base || !original) return;
  toast('Preparing…');
  setTimeout(function () {
    exportFull(function (blob, size) {
      if (!blob) { toast('Could not save'); return; }
      savedBlob = new File([blob], fileName(), { type: 'image/jpeg' });
      $('readyText').textContent = size[0] + ' × ' + size[1] + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB · no metadata';
      $('share').style.display = navigator.canShare && navigator.canShare({ files: [savedBlob] }) ? '' : 'none';
      $('ready').style.display = 'flex';
      $('toast').style.display = 'none';
    });
  }, 30);
};
// Sharing must start from a tap, so it is its own button.
$('share').onclick = function () {
  navigator.share({ files: [savedBlob] }).then(function () { $('ready').style.display = 'none'; toast('Done ✓'); })
    .catch(function (e) { if (e && e.name !== 'AbortError') toast('Could not share: ' + e.message); });
};
$('download').onclick = function () { download(savedBlob); $('ready').style.display = 'none'; };
$('readyClose').onclick = function () { $('ready').style.display = 'none'; };
$('savePhotos').onclick = function () { requestSave(); };
$('saveFiles').onclick = pickPhoto;
welcome();
'''
replace_once("</script></body></html>", WEB + "</script></body></html>")

out = os.path.join(ROOT, "photo-editor.html")
open(out, "w", encoding="utf-8").write(html)
print("wrote", out, "(Photo Editor %s, %d KB)" % (version, len(html) // 1024))
