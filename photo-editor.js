// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: pink; icon-glyph: paint-brush;

// Photo Editor
// Opens a photo in a full-screen editor: draw, blur with a brush, pixelate an
// area (best for hiding faces, plates, names), add text, undo/redo, then save
// to Photos or Files. Saved copies keep the photo's full resolution and contain
// no metadata: only your edits are drawn onto the original pixels.
//
// On iOS 27 Scriptable's web view can show the editor as a black screen, so the
// script and its widget open the same editor in Safari (photo-editor.html on
// GitHub Pages). The built-in editor is still in the menu.

const VERSION = "1.9.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/photo-editor.js"

// The Safari version of the editor (GitHub Pages of this repository).
const WEB_URL = "https://mehmetcantozlu.github.io/metadata-remover/photo-editor.html"

// ===== EDITOR HTML START =====

const EDITOR_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; -webkit-user-select: none; user-select: none; }
html, body { margin: 0; background: #111; color: #fff; font: 15px -apple-system, system-ui, sans-serif; }
/* Pinned to the screen instead of depending on the page height: the page is
   loaded before it is on screen, when its height can still be zero. */
#app { position: fixed; top: 0; left: 0; right: 0; bottom: 0; display: flex; flex-direction: column; padding-top: env(safe-area-inset-top); touch-action: none; }
.bar { display: flex; align-items: center; gap: 8px; padding: 8px 10px; }
.top { justify-content: space-between; }
button { font: inherit; color: #fff; background: #2c2c2e; border: 0; border-radius: 10px; padding: 9px 12px; }
button:disabled { opacity: .35; }
button.primary { background: #0a84ff; font-weight: 600; }
#stage { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; position: relative; }
canvas { max-width: 100%; max-height: 100%; touch-action: none; }
#sel { position: absolute; border: 2px dashed #fff; background: rgba(255,255,255,.12); display: none; pointer-events: none; }
.tools { justify-content: space-around; }
.tool { flex: 1; background: transparent; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 12px; padding: 6px 0; color: #aaa; }
.tool b { font-size: 21px; line-height: 1; color: #fff; }
.tool.on { color: #0a84ff; } .tool.on b { color: #0a84ff; }
.opts { gap: 10px; min-height: 46px; }
.sw { width: 28px; height: 28px; border-radius: 50%; padding: 0; border: 2px solid #555; flex: none; }
.sw.on { border-color: #fff; transform: scale(1.12); }
input[type=range] { flex: 1; min-width: 0; accent-color: #0a84ff; }
.opts { overflow: hidden; }
.bottom { padding-bottom: calc(8px + env(safe-area-inset-bottom)); flex-direction: column; align-items: stretch; gap: 4px; }
#textbox { position: absolute; left: 0; right: 0; bottom: 0; background: #1c1c1e; padding: 12px; padding-bottom: calc(12px + env(safe-area-inset-bottom)); display: none; gap: 8px; z-index: 5; }
#textbox textarea { flex: 1; font: 17px -apple-system, sans-serif; border-radius: 10px; border: 0; padding: 10px; background: #2c2c2e; color: #fff; resize: none; height: 64px; -webkit-user-select: text; user-select: text; }
#toast { position: absolute; top: 40%; left: 50%; transform: translate(-50%, -50%); background: rgba(40,40,40,.92); padding: 14px 20px; border-radius: 14px; font-weight: 600; display: none; z-index: 9; }
#hint { position: absolute; bottom: 8px; left: 0; right: 0; text-align: center; font-size: 12px; color: #aaa; pointer-events: none; }
</style></head><body>
<div id="app">
  <div class="bar top">
    <div style="display:flex; gap:8px"><button id="undo" disabled>Undo</button><button id="redo" disabled>Redo</button></div>
    <div style="display:flex; gap:8px"><button id="saveFiles">Files</button><button id="savePhotos" class="primary">Save</button></div>
  </div>
  <div id="stage"><div id="msg" style="color:#aaa">Loading photo…</div><canvas id="c" style="display:none"></canvas><div id="sel"></div><div id="hint"></div></div>
  <div class="bar bottom">
    <div class="bar opts" id="opts"></div>
    <div class="bar tools">
      <button class="tool on" data-t="pen"><b>✎</b>Draw</button>
      <button class="tool" data-t="blur"><b>◌</b>Blur</button>
      <button class="tool" data-t="pix"><b>▦</b>Pixelate</button>
      <button class="tool" data-t="text"><b>T</b>Text</button>
    </div>
  </div>
  <div id="textbox"><textarea id="txt" placeholder="Type text…"></textarea><button id="txtAdd" class="primary">Add</button></div>
  <div id="toast"></div>
</div>
<script>
var MAX_SIDE = 2048;
var COLORS = ['#ffffff', '#000000', '#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#bf5af2'];
var HINTS = { pen: 'Draw with your finger', blur: 'Paint over what you want to blur', pix: 'Drag a box over what you want to hide', text: 'Tap where the text should go · drag to move it' };
var c = document.getElementById('c'), ctx = c.getContext('2d');
var base = null, ops = [], redoStack = [], tool = 'pen';
var state = { color: '#ff3b30', size: 12, blur: 40, textSize: 48 };
var cur = null, blurCache = null, pendingSave = null, saveWaiter = null, textAt = null, dragText = null;

function $(id) { return document.getElementById(id); }

function showStatus(t) { var m = $('msg'); m.style.display = 'block'; m.textContent = t; }

// Decode the photo: first as a Blob (light on memory), then as a data URL.
function decode(b64, done, fail) {
  var urls = [];
  try {
    var bin = atob(b64), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    urls.push(URL.createObjectURL(new Blob([u], { type: 'image/jpeg' })));
  } catch (e) {}
  urls.push('data:image/jpeg;base64,' + b64);
  (function next() {
    var url = urls.shift();
    if (!url) return fail();
    var img = new Image();
    img.onload = function () { done(img); };
    img.onerror = next;
    img.src = url;
  })();
}

// Draw the photo on the canvas. If iOS gives the canvas too little memory it
// stays empty, so check a pixel and retry smaller.
function setup(img, sizes) {
  var side = sizes.shift();
  if (!side) return false;
  var s = Math.min(1, side / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
  base = document.createElement('canvas'); base.width = c.width; base.height = c.height;
  var g = base.getContext('2d');
  if (g) g.drawImage(img, 0, 0, c.width, c.height);
  var ok = false;
  try { ok = !!g && g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data[3] === 255; } catch (e) {}
  if (!ok) { base.width = base.height = 1; return setup(img, sizes); }
  return true;
}

function init(b64, cb) {
  var kb = Math.round(b64.length * 0.75 / 1024);
  showStatus('Photo Editor ' + VERSION + ' · opening photo (' + kb + ' KB)…');
  var slow = setTimeout(function () { showStatus('Still opening the photo (' + kb + ' KB)… If this stays, close and send this screen to the developer.'); }, 8000);
  decode(b64, function (img) {
    clearTimeout(slow);
    showStatus('Drawing ' + img.width + '×' + img.height + '…');
    if (!setup(img, [MAX_SIDE, 1600, 1200, 800])) { showStatus('Could not draw the photo (' + img.width + '×' + img.height + '): the web view ran out of memory.'); if (cb) cb({ ok: false }); return; }
    $('msg').style.display = 'none'; c.style.display = '';
    state.textSize = Math.round(c.width / 14);
    render(); setTool('pen');
    if (cb) cb({ ok: true, width: c.width, height: c.height });
  }, function () {
    clearTimeout(slow);
    showStatus('Could not decode this photo (' + kb + ' KB).');
    if (cb) cb({ ok: false });
  });
}

function scale() { return c.width / c.getBoundingClientRect().width; }
function pt(e) { var r = c.getBoundingClientRect(), s = scale(); return [(e.clientX - r.left) * s, (e.clientY - r.top) * s]; }

// A soft blurred copy of the canvas: scale down in halves, then back up.
function blurredCopy(src, strength) {
  var steps = Math.max(2, Math.min(7, Math.round(Math.log(strength) / Math.log(2))));
  var w = src.width, h = src.height, cur = src, list = [];
  for (var i = 0; i < steps; i++) {
    var t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(w / Math.pow(2, i + 1))); t.height = Math.max(1, Math.round(h / Math.pow(2, i + 1)));
    var x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, t.width, t.height);
    list.push(t); cur = t;
  }
  for (var j = list.length - 2; j >= -1; j--) {
    var tw = j >= 0 ? list[j].width : w, th = j >= 0 ? list[j].height : h;
    var u = document.createElement('canvas'); u.width = tw; u.height = th;
    var y = u.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(cur, 0, 0, tw, th);
    cur = u;
  }
  return cur;
}

function strokePath(g, pts) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 1) g.lineTo(pts[0][0] + 0.01, pts[0][1]);
  for (var i = 1; i < pts.length - 1; i++) {
    var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    g.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
  }
  if (pts.length > 1) g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  g.lineCap = 'round'; g.lineJoin = 'round';
}

function textLines(op) { return op.text.split('\\n'); }
function textBox(op) {
  ctx.font = 'bold ' + op.size + 'px -apple-system, Helvetica, sans-serif';
  var lines = textLines(op), w = 0;
  lines.forEach(function (l) { w = Math.max(w, ctx.measureText(l).width); });
  var h = lines.length * op.size * 1.2;
  return { x: op.x - w / 2 - op.size * 0.3, y: op.y - h / 2 - op.size * 0.3, w: w + op.size * 0.6, h: h + op.size * 0.6 };
}

function apply(op) {
  if (op.t === 'pen') {
    ctx.save(); strokePath(ctx, op.pts); ctx.strokeStyle = op.color; ctx.lineWidth = op.w; ctx.stroke(); ctx.restore();
  } else if (op.t === 'blur') {
    var b = blurredCopy(c, op.strength);
    ctx.save(); strokePath(ctx, op.pts); ctx.strokeStyle = ctx.createPattern(b, 'no-repeat'); ctx.lineWidth = op.w; ctx.stroke(); ctx.restore();
  } else if (op.t === 'pix') {
    var r = op.rect, block = Math.max(8, Math.round(Math.min(r[2], r[3]) / 6));
    var t = document.createElement('canvas'); t.width = Math.max(1, Math.round(r[2] / block)); t.height = Math.max(1, Math.round(r[3] / block));
    t.getContext('2d').drawImage(c, r[0], r[1], r[2], r[3], 0, 0, t.width, t.height);
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(t, 0, 0, t.width, t.height, r[0], r[1], r[2], r[3]); ctx.restore();
  } else if (op.t === 'text') {
    ctx.save();
    ctx.font = 'bold ' + op.size + 'px -apple-system, Helvetica, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    var lines = textLines(op), lh = op.size * 1.2, y0 = op.y - (lines.length - 1) * lh / 2;
    var dark = op.color === '#000000';
    lines.forEach(function (l, i) {
      ctx.lineWidth = Math.max(2, op.size / 7); ctx.strokeStyle = dark ? '#ffffff' : 'rgba(0,0,0,.85)';
      ctx.strokeText(l, op.x, y0 + i * lh); ctx.fillStyle = op.color; ctx.fillText(l, op.x, y0 + i * lh);
    });
    ctx.restore();
  }
}

function render() {
  if (!base) return;
  ctx.drawImage(base, 0, 0);
  ops.forEach(apply);
  $('undo').disabled = !ops.length; $('redo').disabled = !redoStack.length;
}

function push(op) { ops.push(op); redoStack = []; render(); }

// ---- options bar ----
function setTool(t) {
  tool = t;
  document.querySelectorAll('.tool').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
  var o = $('opts'); o.innerHTML = '';
  if (t === 'pen' || t === 'text') {
    COLORS.forEach(function (col) {
      var b = document.createElement('button'); b.className = 'sw' + (col === state.color ? ' on' : ''); b.style.background = col;
      b.onclick = function () { state.color = col; setTool(tool); if (t === 'text' && dragText) { dragText.color = col; render(); } };
      o.appendChild(b);
    });
  }
  if (t !== 'pix') {
    var key = t === 'blur' ? 'size' : t === 'text' ? 'textSize' : 'size';
    var r = document.createElement('input'); r.type = 'range';
    if (t === 'text') { r.min = Math.round(c.width / 60); r.max = Math.round(c.width / 5); }
    else { r.min = 3; r.max = t === 'blur' ? 90 : 50; }
    r.value = state[key];
    r.oninput = function () { state[key] = +r.value; if (t === 'text' && dragText) { dragText.size = +r.value; render(); } };
    o.appendChild(r);
  }
  if (t === 'pix') { var s = document.createElement('div'); s.style.cssText = 'color:#aaa;font-size:13px'; s.textContent = 'Strong, irreversible. Best for faces, plates and names.'; o.appendChild(s); }
  $('hint').textContent = HINTS[t];
  if (t !== 'text') dragText = null;
}
document.querySelectorAll('.tool').forEach(function (b) { b.onclick = function () { closeText(); setTool(b.dataset.t); }; });

// ---- pointer handling ----
c.addEventListener('pointerdown', function (e) {
  if (!base) return;
  e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (err) {}
  var p = pt(e), s = scale();
  if (tool === 'pen' || tool === 'blur') {
    cur = { t: tool, pts: [p], w: state.size * s * (tool === 'blur' ? 1.6 : 1) };
    if (tool === 'pen') cur.color = state.color;
    else { cur.strength = state.blur * s / 2; blurCache = blurredCopy(c, cur.strength); }
  } else if (tool === 'pix') {
    cur = { t: 'pix', start: p, end: p, cs: [e.clientX, e.clientY] };
  } else if (tool === 'text') {
    var last = ops.length && ops[ops.length - 1].t === 'text' ? ops[ops.length - 1] : null;
    if (last) { var bx = textBox(last); if (p[0] >= bx.x && p[0] <= bx.x + bx.w && p[1] >= bx.y && p[1] <= bx.y + bx.h) { dragText = last; cur = { t: 'move', dx: p[0] - last.x, dy: p[1] - last.y }; return; } }
    textAt = p; openText();
  }
});
c.addEventListener('pointermove', function (e) {
  if (!cur) return;
  var p = pt(e);
  if (cur.t === 'pen' || cur.t === 'blur') {
    var a = cur.pts[cur.pts.length - 1];
    cur.pts.push(p);
    ctx.save(); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(p[0], p[1]); ctx.lineCap = 'round'; ctx.lineWidth = cur.w;
    ctx.strokeStyle = cur.t === 'pen' ? cur.color : ctx.createPattern(blurCache, 'no-repeat'); ctx.stroke(); ctx.restore();
  } else if (cur.t === 'pix') {
    cur.end = p;
    var sel = $('sel'), st = $('stage').getBoundingClientRect();
    var x1 = Math.min(cur.cs[0], e.clientX), y1 = Math.min(cur.cs[1], e.clientY);
    sel.style.display = 'block'; sel.style.left = (x1 - st.left) + 'px'; sel.style.top = (y1 - st.top) + 'px';
    sel.style.width = Math.abs(e.clientX - cur.cs[0]) + 'px'; sel.style.height = Math.abs(e.clientY - cur.cs[1]) + 'px';
  } else if (cur.t === 'move') {
    dragText.x = p[0] - cur.dx; dragText.y = p[1] - cur.dy; render();
  }
});
function endPointer() {
  if (!cur) return;
  if (cur.t === 'pen' || cur.t === 'blur') { var op = cur; delete op.cs; cur = null; blurCache = null; push(op); return; }
  if (cur.t === 'pix') {
    $('sel').style.display = 'none';
    var x = Math.max(0, Math.min(cur.start[0], cur.end[0])), y = Math.max(0, Math.min(cur.start[1], cur.end[1]));
    var w = Math.min(c.width - x, Math.abs(cur.end[0] - cur.start[0])), h = Math.min(c.height - y, Math.abs(cur.end[1] - cur.start[1]));
    cur = null;
    if (w > 4 && h > 4) push({ t: 'pix', rect: [Math.round(x), Math.round(y), Math.round(w), Math.round(h)] });
    return;
  }
  cur = null;
}
c.addEventListener('pointerup', endPointer);
c.addEventListener('pointercancel', endPointer);

// ---- text ----
function openText() { $('textbox').style.display = 'flex'; $('txt').value = ''; setTimeout(function () { $('txt').focus(); }, 50); }
function closeText() { $('textbox').style.display = 'none'; $('txt').blur(); }
$('txtAdd').onclick = function () {
  var v = $('txt').value.trim(); closeText();
  if (!v || !textAt) return;
  var op = { t: 'text', text: v, x: textAt[0], y: textAt[1], color: state.color, size: state.textSize };
  push(op); dragText = op; textAt = null;
};

// ---- undo / redo ----
$('undo').onclick = function () { if (ops.length) { redoStack.push(ops.pop()); dragText = null; render(); } };
$('redo').onclick = function () { if (redoStack.length) { ops.push(redoStack.pop()); render(); } };

// ---- saving (Scriptable waits on waitForSave) ----
function toast(msg) { var t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(function () { t.style.display = 'none'; }, 1600); }
// Only the pixels your edits changed, on a transparent layer. Scriptable draws
// this layer onto the full-resolution original, so untouched pixels stay exact.
function editLayer() {
  render();
  var w = c.width, h = c.height;
  var cur = ctx.getImageData(0, 0, w, h), orig = base.getContext('2d').getImageData(0, 0, w, h);
  var d = cur.data, e = orig.data, changed = false;
  for (var i = 0; i < d.length; i += 4) {
    if (d[i] === e[i] && d[i + 1] === e[i + 1] && d[i + 2] === e[i + 2]) d[i + 3] = 0; else changed = true;
  }
  if (!changed) return '';
  var o = document.createElement('canvas'); o.width = w; o.height = h;
  o.getContext('2d').putImageData(cur, 0, 0);
  return o.toDataURL('image/png').split(',')[1];
}
function requestSave(target) {
  if (!base) return;
  var r = { target: target, layer: editLayer() };
  if (saveWaiter) { var w = saveWaiter; saveWaiter = null; w(r); } else pendingSave = r;
  toast('Saving…');
}
function waitForSave(cb) {
  if (pendingSave) { var r = pendingSave; pendingSave = null; cb(r); } else saveWaiter = cb;
}
$('savePhotos').onclick = function () { requestSave('photos'); };
$('saveFiles').onclick = function () { requestSave('files'); };
var PHOTO = '', VERSION = "__VERSION__";
window.onerror = function (m, src, line) { showStatus('Error: ' + m + ' (line ' + line + ')'); };
// Started by Scriptable once the editor is on screen (iOS may pause a web view
// that is not visible yet); the timer is a backup if that call never arrives.
var started = false, result = null, waiting = [];
// Scriptable sends the photo in pieces once the page is on screen.
var chunks = [];
function addChunk(s) { chunks.push(s); }
function startWithChunks(cb) { if (!PHOTO) { PHOTO = chunks.join(''); chunks = []; } start(cb); }
function hasPhoto() { return !!PHOTO; }
function layoutInfo() {
  var r = function (el) { var b = el.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; };
  return { win: [innerWidth, innerHeight], dpr: devicePixelRatio, scale: window.visualViewport ? visualViewport.scale : null, app: r($('app')), stage: r($('stage')), canvas: r(c), canvasPx: [c.width, c.height] };
}
function relayout() { var a = $('app'); a.style.display = 'none'; void a.offsetHeight; a.style.display = ''; return layoutInfo(); }
window.addEventListener('resize', function () { relayout(); });
function start(cb) {
  if (cb) { if (result) cb(result); else waiting.push(cb); }
  if (started || !PHOTO) return;
  started = true;
  init(PHOTO, function (r) { result = r; PHOTO = ''; waiting.splice(0).forEach(function (f) { f(r); }); });
}
showStatus('Photo Editor ' + VERSION + ' · starting… ' + (PHOTO ? '' : '(waiting for the photo)'));
setTimeout(function () { start(); }, 1500);
</script></body></html>`

// ===== EDITOR HTML END =====

// ---------- input ----------

function sharedImage() {
  if (args.images && args.images.length) return args.images[0]
  if (args.fileURLs && args.fileURLs.length) {
    return Image.fromFile(decodeURIComponent(args.fileURLs[0].replace(/^file:\/\//, "")))
  }
  return null
}

async function choose(title, message, actions) {
  const a = new Alert()
  a.title = title
  if (message) a.message = message
  actions.forEach((x) => a.addAction(x))
  a.addCancelAction("Cancel")
  return await a.presentSheet()
}

async function info(title, message) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction("OK")
  await a.present()
}

async function pickImage() {
  const pick = await choose(`Photo Editor ${VERSION}`, "The editor opens in Safari. The built-in editor may show only a black screen on iOS 27.", [
    "Open editor in Safari",
    "Built-in editor: choose from Photos",
    "Built-in editor: latest screenshot",
    "Built-in editor: choose from Files",
    "Check for updates",
    "Preview widget",
    "Show last log",
  ])
  log("menu choice " + pick)
  try {
    if (pick === 0) { Safari.open(WEB_URL); return null }
    if (pick === 1) return await Photos.fromLibrary()
    if (pick === 2) return await Photos.latestScreenshot()
    if (pick === 3) {
      const [path] = await DocumentPicker.open(["public.image"])
      return Image.fromFile(path)
    }
    if (pick === 4) {
      // Not inside the picker's catch, which would hide a failed update
      try { await update() } catch (e) { await info("Update failed", String(e && e.message ? e.message : e)) }
      return null
    }
    if (pick === 5) { await buildWidget("pick", "small").presentSmall(); return null }
    if (pick === 6) {
      const text = logFm.fileExists(logPath) ? logFm.readString(logPath) : "No log yet."
      Pasteboard.copyString(text)
      await info("Last log (copied)", text)
      return null
    }
  } catch (e) {
    log("picker: " + (e.message || e))
    return null // picker cancelled
  }
  return null
}

// "1.10.0" > "1.9.0"; also rejects a cut-off download (no Script.complete() at the end)
function isNewerVersion(remote, local, code) {
  if (!/Script\.complete\(\)\s*\}\s*$/.test(code)) return false
  const a = String(remote).split(".").map((n) => parseInt(n, 10) || 0)
  const b = String(local).split(".").map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0)
  }
  return false
}

async function update() {
  const req = new Request(UPDATE_URL)
  const code = await req.loadString()
  const status = req.response && req.response.statusCode
  if (status !== 200 || !code.includes("Photo Editor")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

function fileName() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, "0")
  return `Edited ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}.jpg`
}

// ---------- editor ----------

// The editor shows a screen-sized working copy (at most 2048 px): full-size
// canvases exceed the memory iOS gives a web view and stay blank. The saved
// photo is always the full-resolution original; only the edited pixels are
// drawn on top of it. Redrawing also applies the photo's orientation.
const MAX_SIDE = 2048
const MAX_PIXELS = 4200000

function prepare(image) {
  const s = image.size
  const k = Math.min(1, MAX_SIDE / Math.max(s.width, s.height), Math.sqrt(MAX_PIXELS / (s.width * s.height)))
  const ctx = new DrawContext()
  ctx.respectScreenScale = false
  ctx.opaque = true
  ctx.size = new Size(Math.max(1, Math.round(s.width * k)), Math.max(1, Math.round(s.height * k)))
  ctx.drawImageInRect(image, new Rect(0, 0, ctx.size.width, ctx.size.height))
  return ctx.getImage()
}

function compose(original, layerB64) {
  if (!layerB64) return original
  const layer = Image.fromData(Data.fromBase64String(layerB64))
  const s = original.size
  const ctx = new DrawContext()
  ctx.respectScreenScale = false
  ctx.opaque = true
  ctx.size = new Size(s.width, s.height)
  const r = new Rect(0, 0, s.width, s.height)
  ctx.drawImageInRect(original, r)
  ctx.drawImageInRect(layer, r)
  return ctx.getImage()
}

const TIMEOUT = { timeout: true }
const sleep = (ms) => new Promise((resolve) => Timer.schedule(ms, false, resolve))

// Each run writes its steps to "Photo Editor log.txt" (Scriptable folder), so
// a problem on the phone can be traced. "Show last log" in the menu shows it.
const logFm = (() => { try { return FileManager.iCloud() } catch (e) { return FileManager.local() } })()
const logPath = logFm.joinPath(logFm.documentsDirectory(), "Photo Editor log.txt")
// Runs are appended (the last 80 lines are kept), so opening the menu to read
// the log does not erase the run that failed.
let logStarted = false
function log(step) {
  try {
    let old = logFm.fileExists(logPath) ? logFm.readString(logPath).split("\n") : []
    if (!logStarted) { old.push("", `--- run ${new Date().toLocaleString()} · Photo Editor ${VERSION}`); logStarted = true }
    old.push(`${new Date().toISOString().slice(11, 23)}  ${step}`)
    logFm.writeString(logPath, old.slice(-80).join("\n"))
  } catch (e) {}
}
function within(ms, promise) {
  return Promise.race([promise, new Promise((resolve) => Timer.schedule(ms, false, () => resolve(TIMEOUT)))])
}

async function edit(image) {
  log(`photo ${Math.round(image.size.width)}x${Math.round(image.size.height)}`)
  let b64
  try {
    b64 = Data.fromJPEG(prepare(image)).toBase64String()
    log(`working copy ready, ${Math.round(b64.length * 0.75 / 1024)} KB`)
  } catch (e) {
    log("prepare failed: " + (e.message || e))
    return info("Could not prepare the photo", String(e.message || e))
  }

  // Open the small editor page and put it on screen; the photo follows in pieces.
  const wv = new WebView()
  const lh = await within(10000, wv.loadHTML(EDITOR_HTML.replace('"__VERSION__"', JSON.stringify(VERSION))))
  log(lh === TIMEOUT ? "page load timed out" : "page loaded")

  // iOS ignores a new screen while the photo picker is still closing, which
  // leaves a black screen; give it time to finish first.
  await sleep(900)
  let open = true
  log("presenting editor")
  const closed = wv.present(true).then(() => { open = false; log("editor closed") })
  const say = (text) => within(5000, wv.evaluateJavaScript(`showStatus(${JSON.stringify(text)})`)).catch(() => {})
  const fail = async (text) => { log(text); await say(text); await closed }
  await say(`Photo Editor ${VERSION} · receiving photo…`)
  // Let the editor finish appearing before the photo arrives.
  await sleep(1500)
  try { log("layout before photo: " + JSON.stringify(await within(5000, wv.evaluateJavaScript("relayout()")))) } catch (e) { log("layout: " + e) }

  const CHUNK = 128 * 1024
  const parts = Math.ceil(b64.length / CHUNK)
  for (let i = 0; i < parts && open; i++) {
    const r = await within(15000, wv.evaluateJavaScript(`addChunk(${JSON.stringify(b64.slice(i * CHUNK, (i + 1) * CHUNK))})`))
    if (r === TIMEOUT) return fail(`Sending the photo stopped at part ${i + 1} of ${parts}.`)
    if (i % 4 === 0) await say(`Photo Editor ${VERSION} · receiving photo ${Math.round(((i + 1) / parts) * 100)}%`)
  }
  if (!open) return
  log(`sent ${parts} parts`)

  const loaded = await Promise.race([within(30000, wv.evaluateJavaScript("startWithChunks(completion)", true)), closed.then(() => null)])
  if (loaded === TIMEOUT) return fail("The photo did not open within 30 seconds.")
  log("photo opened: " + JSON.stringify(loaded))
  try { log("layout after photo: " + JSON.stringify(await within(5000, wv.evaluateJavaScript("relayout()")))) } catch (e) { log("layout: " + e) }
  if (!loaded || !loaded.ok) { await closed; return }

  while (open) {
    const result = await Promise.race([
      wv.evaluateJavaScript("waitForSave(completion)", true),
      closed.then(() => null),
    ])
    if (!result || !open) break
    try {
      const img = compose(image, result.layer)
      if (result.target === "photos") {
        await Photos.save(img)
        await wv.evaluateJavaScript("toast('Saved to Photos ✓')")
      } else {
        const saved = await DocumentPicker.exportImage(img, fileName())
        if (saved && saved.length) await wv.evaluateJavaScript("toast('Saved to Files ✓')")
        else await wv.evaluateJavaScript("toast('Not saved')")
      }
    } catch (e) {
      await wv.evaluateJavaScript(`toast(${JSON.stringify("Error: " + (e.message || e))})`)
    }
  }
}


// ---------- widget ----------
// Tapping the widget opens the editor in Safari.

function buildWidget(mode, family) {
  const w = new ListWidget()
  w.url = WEB_URL
  const label = "Edit or merge photos"
  if (family && family.startsWith("accessory")) {
    const t = w.addText(family === "accessoryInline" ? "✏️ " + label : "✏️")
    t.centerAlignText()
    if (family === "accessoryRectangular") { const s2 = w.addText(label); s2.font = Font.semiboldSystemFont(13) }
    return w
  }
  const g = new LinearGradient()
  g.colors = [new Color("#0a84ff"), new Color("#bf5af2")]
  g.locations = [0, 1]
  g.startPoint = new Point(0, 0); g.endPoint = new Point(1, 1)
  w.backgroundGradient = g
  w.setPadding(14, 14, 14, 14)
  const icon = w.addImage(SFSymbol.named("pencil.tip.crop.circle").image)
  icon.imageSize = new Size(34, 34); icon.tintColor = Color.white()
  w.addSpacer()
  const t = w.addText(label); t.font = Font.boldSystemFont(family === "small" ? 16 : 18); t.textColor = Color.white(); t.lineLimit = 2
  if (family !== "small") {
    const s2 = w.addText("Auto blur · Check · Merge · opens in Safari"); s2.font = Font.systemFont(12); s2.textColor = new Color("#ffffff", 0.8)
  }
  return w
}

async function main() {
  if (config.runsInWidget) {
    Script.setWidget(buildWidget("pick", config.widgetFamily || "small"))
    return
  }
  const q = args.queryParameters || {}
  log("start" + (q.open ? " from widget: " + q.open : ""))
  // Widgets added before 1.7.0 still run the script: send them to Safari.
  if (q.open) { Safari.open(WEB_URL); return }
  let image = sharedImage()
  if (image) {
    // From the share sheet: the photo cannot be handed to Safari, so ask.
    const i = await choose("Photo Editor", "The Safari editor works on every iOS version; choose this photo again there. The built-in editor may show only a black screen on iOS 27.", ["Open editor in Safari", "Try the built-in editor"])
    if (i === 0) { Safari.open(WEB_URL); return }
    if (i !== 1) return
  } else if (config.runsInApp) image = await pickImage()
  if (!image) {
    if (!config.runsInApp) await info("No photo found", "Share a photo to Photo Editor.")
    return
  }
  log("photo chosen" + (config.runsInApp ? "" : " (share sheet)"))
  await edit(image)
}

try {
  await main()
} catch (e) {
  if (config.runsInWidget) {
    const w = new ListWidget()
    w.addText("Photo Editor: " + (e.message || e)).font = Font.systemFont(12)
    Script.setWidget(w)
  } else await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
