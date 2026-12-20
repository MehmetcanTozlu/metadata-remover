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
  </div></div>
  <input type="file" id="mfile" accept="image/*" style="display:none">
  <input type="file" id="mfiles" accept="image/*" multiple style="display:none">
  <div id="count" class="sheet"><div class="card">
    <div style="font-weight:600; font-size:17px; margin-bottom:6px">Merge how many photos?</div>
    <div style="display:flex; gap:8px">
      <button class="big cnt" data-n="2">2</button><button class="big cnt" data-n="3">3</button><button class="big cnt" data-n="4">4</button><button class="big cnt" data-n="5">5</button><button class="big cnt" data-n="6">6</button>
    </div>
    <button id="countClose" class="big" style="background:transparent">Cancel</button>
  </div></div>
  <div id="merge">
    <div class="bar top"><button id="mback">Back</button><div id="mtitle" style="font-weight:600"></div><button id="mdone" class="primary" disabled>Merge</button></div>
    <div id="mmid"><div id="mbox"><canvas id="mcanvas"></canvas><div id="mslots"></div></div></div>
    <div id="mhint"></div>
    <div class="bar mopts"><button id="mlayout"></button><button id="mshape"></button><button id="mborder"></button><button id="mcolor"></button><button id="madd">Add photos</button></div>
  </div>''')
replace_once('</style>', '''#ready, .sheet { position: fixed; inset: 0; background: rgba(0,0,0,.6); display: none; align-items: flex-end; z-index: 20; }
.cnt { flex: 1; font-size: 20px; font-weight: 600; }
#merge { position: fixed; inset: 0; background: #111; display: none; flex-direction: column; z-index: 12; padding-top: env(safe-area-inset-top); touch-action: none; }
#mmid { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding: 10px; }
#mbox { position: relative; }
#mcanvas { display: block; max-width: none; max-height: none; }
.mslot { position: absolute; display: flex; align-items: center; justify-content: center; pointer-events: none; }
.mslot button { pointer-events: auto; }
.mup { display: flex; flex-direction: column; align-items: center; gap: 4px; background: #0a84ff; font-weight: 600; padding: 10px 14px; }
.mup b { font-size: 24px; line-height: 1; }
.mrep { position: absolute; top: 6px; right: 6px; width: 34px; height: 34px; padding: 0; border-radius: 50%; background: rgba(0,0,0,.6); font-size: 18px; }
#mhint { text-align: center; color: #aaa; font-size: 13px; min-height: 18px; padding: 0 10px; }
.mopts { justify-content: center; flex-wrap: wrap; padding-bottom: calc(10px + env(safe-area-inset-bottom)); }
.mopts button { font-size: 14px; padding: 9px 10px; }
#ready .card, .sheet .card { background: #1c1c1e; width: 100%; border-radius: 18px 18px 0 0; padding: 18px 16px calc(18px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 10px; text-align: center; }
button.big { padding: 14px; font-size: 17px; }
#msg button { margin-top: 14px; font-size: 17px; padding: 14px 22px; }
</style>''')

WEB = r'''
// ===== web version (Safari) =====
var original = null, savedBlob = null, fromMerge = false;
function pickPhoto() { fromMerge = false; $('file').click(); }
function welcome() {
  c.style.display = 'none';
  var m = $('msg'); m.style.display = 'block';
  m.innerHTML = '<div style="font-size:20px; color:#fff; font-weight:600">Photo Editor</div>' +
    '<div style="margin-top:6px">Draw, blur, pixelate or add text.<br>Saved photos keep full quality and contain no location or other metadata.</div>' +
    '<div style="display:flex; flex-direction:column; gap:10px; width:270px; margin:20px auto 0">' +
    '<button class="primary big" style="margin:0" onclick="pickPhoto()">✎  Edit a photo</button>' +
    '<button class="big" style="margin:0" onclick="askCount()">▦  Merge photos</button></div>' +
    '<div style="margin-top:12px; font-size:13px">Merge puts 2–6 photos together in one picture.</div>';
}
function goHome() {
  if (base && ops.length && !confirm('Discard this photo and its edits?')) return;
  base = null; ops = []; redoStack = []; dragText = null; fromMerge = false;
  $('undo').disabled = $('redo').disabled = true;
  welcome();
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
  return (fromMerge ? 'Merged ' : 'Edited ') + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds()) + '.jpg';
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
$('saveFiles').onclick = goHome;

// ===== Merge photos =====
// Rows of boxes for each photo count; the first layout is the default.
var LAYOUTS = { 2: [[2], [1, 1]], 3: [[1, 2], [2, 1], [3], [1, 1, 1]], 4: [[2, 2], [1, 3], [3, 1], [4]], 5: [[2, 3], [3, 2]], 6: [[3, 3], [2, 2, 2]] };
var M = null, mDrag = null;

function askCount() { $('count').style.display = 'flex'; }
$('countClose').onclick = function () { $('count').style.display = 'none'; };
document.querySelectorAll('.cnt').forEach(function (b) { b.onclick = function () { $('count').style.display = 'none'; startMerge(+b.dataset.n); }; });

function startMerge(n) {
  M = { n: n, li: 0, shape: 'grid', border: 1, color: '#ffffff', cells: [], target: -1, L: null, dpr: 1 };
  for (var i = 0; i < n; i++) M.cells.push(null);
  $('mtitle').textContent = 'Merge ' + n + ' photos';
  $('merge').style.display = 'flex';
  drawMerge();
}
function closeMerge() {
  if (M) M.cells.forEach(function (cell) { if (cell) cell.thumb.width = cell.thumb.height = 1; });
  M = null; $('merge').style.display = 'none';
}
$('mback').onclick = function () {
  if (M && M.cells.some(Boolean) && !confirm('Leave without merging?')) return;
  closeMerge(); welcome();
};

// Box positions for an output width W. "grid": every box in the widest row
// has the photos' typical shape (square photos give squares, portrait photos
// tall boxes) and photos are cropped to fill their box. "original": each row
// keeps every photo's own shape, so nothing is cropped.
function mergeLayout(W) {
  var rows = LAYOUTS[M.n][M.li], g = W * [0, 0.012, 0.03][M.border];
  var asp = M.cells.filter(Boolean).map(function (cell) { return cell.w / cell.h; }).sort(function (a, b) { return a - b; });
  var A = asp.length ? (asp[(asp.length - 1) >> 1] + asp[asp.length >> 1]) / 2 : 1;
  var kmax = Math.max.apply(null, rows), rects = [], y = g, i = 0;
  rows.forEach(function (k) {
    var inner = W - (k + 1) * g, h, ws = [], j;
    if (M.shape === 'grid') {
      h = (W - (kmax + 1) * g) / kmax / A;
      for (j = 0; j < k; j++) ws.push(inner / k);
    } else {
      var a = [], sum = 0;
      for (j = 0; j < k; j++) { var cell = M.cells[i + j]; a.push(cell ? cell.w / cell.h : A); sum += a[j]; }
      h = inner / sum;
      ws = a.map(function (x) { return x * h; });
    }
    var x = g;
    for (j = 0; j < k; j++) { rects.push({ x: x, y: y, w: ws[j], h: h }); x += ws[j] + g; }
    y += h + g; i += k;
  });
  return { W: W, H: y, rects: rects };
}

// Draw a photo so it fills its box; ox/oy (0–1) choose which part is shown.
function drawCover(g, img, cell, r) {
  var iw = img.width, ih = img.height, s = Math.max(r.w / iw, r.h / ih);
  var sw = r.w / s, sh = r.h / s;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (iw - sw) * cell.ox, (ih - sh) * cell.oy, sw, sh, r.x, r.y, r.w, r.h);
}

function drawMerge() {
  if (!M) return;
  var mid = $('mmid'), bw = Math.max(50, mid.clientWidth - 20), bh = Math.max(50, mid.clientHeight - 20);
  var ratio = mergeLayout(1000).H / 1000;
  var dw = Math.min(bw, bh / ratio), dh = dw * ratio, dpr = window.devicePixelRatio || 1;
  var cv = $('mcanvas');
  cv.width = Math.round(dw * dpr); cv.height = Math.round(dh * dpr);
  cv.style.width = dw + 'px'; cv.style.height = dh + 'px';
  var L = mergeLayout(cv.width), g = cv.getContext('2d');
  M.L = L; M.dpr = dpr;
  g.fillStyle = M.color; g.fillRect(0, 0, cv.width, cv.height);
  var slots = $('mslots'); slots.innerHTML = '';
  L.rects.forEach(function (r, i) {
    var cell = M.cells[i];
    if (cell) drawCover(g, cell.thumb, cell, r);
    else { g.fillStyle = '#2c2c2e'; g.fillRect(r.x, r.y, r.w, r.h); }
    var s = document.createElement('div'); s.className = 'mslot';
    s.style.left = r.x / dpr + 'px'; s.style.top = r.y / dpr + 'px';
    s.style.width = r.w / dpr + 'px'; s.style.height = r.h / dpr + 'px';
    s.innerHTML = cell ? '<button class="mrep" aria-label="Replace photo">↻</button>' : '<button class="mup"><b>+</b>Upload</button>';
    s.querySelector('button').onclick = function () { M.target = i; $('mfile').click(); };
    slots.appendChild(s);
  });
  var filled = M.cells.filter(Boolean).length;
  $('mdone').disabled = filled < M.n;
  $('mlayout').style.display = LAYOUTS[M.n].length > 1 ? '' : 'none';
  $('mlayout').textContent = 'Layout ' + LAYOUTS[M.n][M.li].join('·');
  $('mshape').textContent = M.shape === 'grid' ? 'Even grid' : 'Whole photos';
  $('mborder').textContent = 'Border: ' + ['none', 'thin', 'thick'][M.border];
  $('mcolor').style.display = M.border ? '' : 'none';
  $('mcolor').textContent = M.color === '#ffffff' ? 'White' : 'Black';
  $('madd').style.display = filled < M.n ? '' : 'none';
  $('mhint').textContent = filled < M.n ? filled + ' / ' + M.n + ' added · tap Upload in each box'
    : M.shape === 'grid' ? 'Drag a photo to choose what is shown · tap Merge' : 'Photos keep their whole shape · tap Merge';
}

$('mlayout').onclick = function () { M.li = (M.li + 1) % LAYOUTS[M.n].length; drawMerge(); };
$('mshape').onclick = function () { M.shape = M.shape === 'grid' ? 'original' : 'grid'; drawMerge(); };
$('mborder').onclick = function () { M.border = (M.border + 1) % 3; drawMerge(); };
$('mcolor').onclick = function () { M.color = M.color === '#ffffff' ? '#000000' : '#ffffff'; drawMerge(); };
$('madd').onclick = function () { $('mfiles').click(); };
window.addEventListener('resize', function () { if (M) drawMerge(); });

// A small copy for the preview; the full photo is read again from the file
// when merging, so the result keeps full quality.
function loadCell(file, done) {
  var img = new Image(), url = URL.createObjectURL(file);
  img.onload = function () {
    var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 1000 / Math.max(w, h));
    var t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(w * k)); t.height = Math.max(1, Math.round(h * k));
    t.getContext('2d').drawImage(img, 0, 0, t.width, t.height);
    URL.revokeObjectURL(url);
    done({ file: file, thumb: t, w: w, h: h, ox: 0.5, oy: 0.5 });
  };
  img.onerror = function () { URL.revokeObjectURL(url); toast('Could not open ' + (file.name || 'this file')); done(null); };
  img.src = url;
}
function setCell(i, cell) {
  if (!M || !cell) return;
  var old = M.cells[i]; if (old) old.thumb.width = old.thumb.height = 1;
  M.cells[i] = cell;
}
$('mfile').onchange = function () {
  var f = this.files && this.files[0], i = M ? M.target : -1; this.value = '';
  if (!f || i < 0) return;
  toast('Opening…');
  loadCell(f, function (cell) { setCell(i, cell); $('toast').style.display = 'none'; drawMerge(); });
};
$('mfiles').onchange = function () {
  var files = Array.prototype.slice.call(this.files || []); this.value = '';
  if (!M || !files.length) return;
  toast('Opening…');
  (function next() {
    var i = M ? M.cells.indexOf(null) : -1, f = files.shift();
    if (!f || i < 0) { $('toast').style.display = 'none'; drawMerge(); return; }
    loadCell(f, function (cell) { setCell(i, cell); drawMerge(); next(); });
  })();
};

// Drag a photo inside its box to choose the crop (even grid only).
function cellAt(e) {
  var r = $('mcanvas').getBoundingClientRect(), x = (e.clientX - r.left) * M.dpr, y = (e.clientY - r.top) * M.dpr;
  for (var i = 0; i < M.L.rects.length; i++) { var q = M.L.rects[i]; if (x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) return i; }
  return -1;
}
$('mcanvas').addEventListener('pointerdown', function (e) {
  if (!M || M.shape !== 'grid') return;
  var i = cellAt(e); if (i < 0 || !M.cells[i]) return;
  e.preventDefault(); try { this.setPointerCapture(e.pointerId); } catch (err) {}
  mDrag = { i: i, x: e.clientX, y: e.clientY };
});
$('mcanvas').addEventListener('pointermove', function (e) {
  if (!mDrag || !M) return;
  var cell = M.cells[mDrag.i], r = M.L.rects[mDrag.i], s = Math.max(r.w / cell.w, r.h / cell.h);
  var overX = cell.w * s - r.w, overY = cell.h * s - r.h;
  if (overX > 1) cell.ox = Math.max(0, Math.min(1, cell.ox - (e.clientX - mDrag.x) * M.dpr / overX));
  if (overY > 1) cell.oy = Math.max(0, Math.min(1, cell.oy - (e.clientY - mDrag.y) * M.dpr / overY));
  mDrag.x = e.clientX; mDrag.y = e.clientY;
  drawMerge();
});
$('mcanvas').addEventListener('pointerup', function () { mDrag = null; });
$('mcanvas').addEventListener('pointercancel', function () { mDrag = null; });

// Build the merged picture at full resolution: wide enough that a typical
// photo is not scaled down, within Safari's canvas limit (about 16.7 MP).
$('mdone').onclick = function () {
  if (!M || M.cells.some(function (cell) { return !cell; })) return;
  $('mdone').disabled = true;
  var unit = mergeLayout(1), ratio = unit.H;
  var need = unit.rects.map(function (r, i) { var cell = M.cells[i]; return Math.min(cell.w / r.w, cell.h / r.h); }).sort(function (a, b) { return a - b; });
  var W = need[need.length >> 1];
  W = Math.min(W, Math.sqrt(16500000 / ratio), 16000, 16000 / ratio);
  var o = document.createElement('canvas'), g = null;
  for (var tries = 0; tries < 5; tries++, W *= 0.75) {
    o.width = Math.max(1, Math.round(W)); o.height = Math.max(1, Math.round(W * ratio));
    g = o.getContext('2d');
    if (!g) continue;
    g.fillStyle = M.color; g.fillRect(0, 0, o.width, o.height);
    try { if (g.getImageData(0, 0, 1, 1).data[3] === 255) break; } catch (err) {}
    g = null;
  }
  if (!g) { toast('Not enough memory to merge'); $('mdone').disabled = false; return; }
  var L = mergeLayout(o.width), i = 0;
  $('mhint').textContent = 'Merging…';
  (function next() {
    if (i >= M.n) {
      o.toBlob(function (blob) {
        o.width = o.height = 1;
        if (!blob) { toast('Could not merge'); drawMerge(); return; }
        closeMerge(); fromMerge = true;
        openFile(blob);
        setTimeout(function () { toast('Merged ✓ Edit it or tap Save'); }, 400);
      }, 'image/jpeg', 1.0);
      return;
    }
    var cell = M.cells[i], r = L.rects[i], img = new Image(), url = URL.createObjectURL(cell.file);
    $('mhint').textContent = 'Merging ' + (i + 1) + ' / ' + M.n + '…';
    img.onload = function () {
      drawCover(g, img, cell, r);
      URL.revokeObjectURL(url); img.src = '';
      i++; setTimeout(next, 0);
    };
    img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read photo ' + (i + 1)); drawMerge(); };
    img.src = url;
  })();
};

welcome();
'''
replace_once("</script></body></html>", WEB + "</script></body></html>")

out = os.path.join(ROOT, "photo-editor.html")
open(out, "w", encoding="utf-8").write(html)
print("wrote", out, "(Photo Editor %s, %d KB)" % (version, len(html) // 1024))
