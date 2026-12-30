var original = null, savedBlob = null, photoKind = 'Edited', photoFile = null, photoMeta = null, metaPromise = null;
var geoPrev = null, pickNext = null;
function srcW(o) { return o.naturalWidth || o.width; }
function srcH(o) { return o.naturalHeight || o.height; }
function esc(s) { return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); }

// Choose one photo; "next" gets the file instead of the editor.
function pickPhoto(next) { pickNext = typeof next === 'function' ? next : null; $('file').click(); }
$('file').onchange = function () {
  var f = this.files && this.files[0], next = pickNext; this.value = ''; pickNext = null;
  if (!f) return;
  if (next) next(f); else openFile(f, { kind: 'Edited', meta: true });
};

var HOME = [
  ['✎', 'Edit a photo', 'Draw, blur, crop, arrows, text, watermark', 'pickPhoto()'],
  ['🛡', 'Check before sharing', 'Finds location, faces and private text, then cleans them', 'startCheck()'],
  ['▦', 'Merge photos', 'Put 2–6 photos together in one picture', 'askCount()'],
  ['⇣', 'Stitch screenshots', 'Join scrolling screenshots into one long image', 'startStitch()'],
  ['❏', 'Batch', 'Clean, resize or watermark many photos at once', 'startBatch()']
];
function welcome() {
  c.style.display = 'none'; $('infoBtn').style.display = 'none'; $('app').classList.add('homeMode');
  var m = $('msg'); m.style.display = 'block';
  m.innerHTML = '<div style="font-size:22px; color:#fff; font-weight:700">Photo Editor</div>' +
    '<div style="margin-top:6px; font-size:13px">Everything happens on your phone; photos are never uploaded.<br>Saved photos keep full quality and contain no location or other metadata.</div>' +
    '<div class="home">' + HOME.map(function (h) {
      return '<button class="homeBtn" onclick="' + h[3] + '"><span class="hi">' + h[0] + '</span><span><b>' + h[1] + '</b><small>' + h[2] + '</small></span></button>';
    }).join('') + '</div><div style="font-size:12px; margin-top:10px">Photo Editor ' + VERSION + '</div>';
}
function goHome() {
  if (base && (ops.length || geoPrev) && !confirm('Discard this photo and its edits?')) return;
  base = null; ops = []; redoStack = []; dragText = null; geoPrev = null; photoFile = null; photoMeta = null;
  $('undo').disabled = $('redo').disabled = true;
  if (typeof setTool === 'function') setTool('pen');
  welcome();
}

// Open a photo (a File or Blob) in the editor. o.kind names saved copies,
// o.meta reads its metadata for the info panel, o.done runs once it is shown.
function openFile(f, o) {
  o = o || {};
  photoKind = o.kind || 'Edited'; photoFile = o.meta ? f : null; photoMeta = null; metaPromise = null;
  $('infoBtn').style.display = 'none'; $('infoBtn').classList.remove('warn');
  showStatus('Opening photo…');
  c.style.display = 'none';
  var img = new Image();
  img.onload = function () {
    if (original && original.src) URL.revokeObjectURL(original.src);
    original = img; ops = []; redoStack = []; dragText = null; geoPrev = null;
    showStatus('Drawing ' + img.naturalWidth + '×' + img.naturalHeight + '…');
    if (!setup(img, [MAX_SIDE, 1600, 1200, 800])) { showStatus('Could not draw this photo: the browser ran out of memory.'); return; }
    $('msg').style.display = 'none'; c.style.display = ''; $('app').classList.remove('homeMode');
    state.textSize = Math.round(c.width / 14);
    render(); setTool('pen');
    $('infoBtn').style.display = '';
    if (o.meta) readMeta(f);
    if (o.done) o.done();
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
function fullCanvas() {
  var w = srcW(original), h = srcH(original);
  var k = Math.min(1, Math.sqrt(16500000 / (w * h)));
  var o = document.createElement('canvas');
  o.width = Math.round(w * k); o.height = Math.round(h * k);
  var g = o.getContext('2d');
  g.drawImage(original, 0, 0, o.width, o.height);
  var L = layerCanvas();
  if (L) { g.imageSmoothingQuality = 'high'; g.drawImage(L, 0, 0, o.width, o.height); L.width = L.height = 1; }
  return o;
}
function exportFull(cb) {
  var o = fullCanvas();
  o.toBlob(function (b) { var size = [o.width, o.height]; o.width = o.height = 1; cb(b, size); }, 'image/jpeg', 1.0);
}

function stamp() {
  var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + '.' + p(d.getMinutes()) + '.' + p(d.getSeconds());
}
function fileName() { return photoKind + ' ' + stamp() + '.jpg'; }
function download(file) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
}

// The save sheet, shared by the editor and Batch: share needs a tap.
var readyFiles = [];
function showReady(files, text, backLabel) {
  readyFiles = files;
  $('readyText').textContent = text;
  $('share').textContent = files.length > 1 ? 'Save ' + files.length + ' photos to Photos…' : 'Save to Photos…';
  $('download').textContent = files.length > 1 ? 'Download all to Files' : 'Download to Files';
  $('share').style.display = navigator.canShare && navigator.canShare({ files: files }) ? '' : 'none';
  $('readyClose').textContent = backLabel || 'Back to editing';
  $('ready').style.display = 'flex';
  $('toast').style.display = 'none';
}
requestSave = function () {
  if (!base || !original) return;
  toast('Preparing…');
  setTimeout(function () {
    exportFull(function (blob, size) {
      if (!blob) { toast('Could not save'); return; }
      savedBlob = new File([blob], fileName(), { type: 'image/jpeg' });
      showReady([savedBlob], size[0] + ' × ' + size[1] + ' · ' + (blob.size / 1048576).toFixed(1) + ' MB · no metadata');
    });
  }, 30);
};
$('share').onclick = function () {
  navigator.share({ files: readyFiles }).then(function () { $('ready').style.display = 'none'; toast('Done ✓'); })
    .catch(function (e) { if (e && e.name !== 'AbortError') toast('Could not share: ' + e.message); });
};
$('download').onclick = function () {
  readyFiles.forEach(function (f, i) { setTimeout(function () { download(f); }, i * 700); });
  $('ready').style.display = 'none';
};
$('readyClose').onclick = function () { $('ready').style.display = 'none'; };
$('savePhotos').onclick = function () { requestSave(); };
$('saveFiles').onclick = goHome;

// Small helpers for the extra screens.
function show(id, on) { $(id).style.display = on ? 'flex' : 'none'; }
function loadImage(file) {
  return new Promise(function (ok, fail) {
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function () { ok(img); setTimeout(function () { URL.revokeObjectURL(url); }, 0); };
    img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('Could not open ' + (file.name || 'a photo'))); };
    img.src = url;
  });
}
function canvasBlob(o, type, q) { return new Promise(function (ok) { o.toBlob(ok, type || 'image/jpeg', q == null ? 1.0 : q); }); }
function chip(label, on, onclick, cls) {
  var b = document.createElement('button'); b.className = 'chip' + (on ? ' on' : '') + (cls ? ' ' + cls : ''); b.textContent = label; b.onclick = onclick; return b;
}
