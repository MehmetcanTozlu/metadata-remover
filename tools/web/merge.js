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
        closeMerge();
        openFile(blob, { kind: 'Merged' });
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
