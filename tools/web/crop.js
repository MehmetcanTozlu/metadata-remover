// Crop, rotate and flip. They change the picture's size, so they are applied
// at full resolution right away (with the edits so far drawn in) and the
// result becomes the new photo. Undo brings back the state before the last one.
var crop = null, cropRatio = 0;
var RATIOS = [['Free', 0], ['1:1', 1], ['4:5', 4 / 5], ['3:4', 3 / 4], ['9:16', 9 / 16], ['16:9', 16 / 9]];

function bake(make) {
  toast('Applying…');
  setTimeout(function () {
    var full = fullCanvas(), k = full.width / c.width;
    var out = make(full, k);
    full.width = full.height = 1;
    geoPrev = { original: original, ops: ops, redo: redoStack };
    original = out; ops = []; redoStack = []; dragText = null; crop = null;
    if (!setup(out, [MAX_SIDE, 1600, 1200, 800])) { toast('Not enough memory'); return; }
    render(); $('toast').style.display = 'none';
    if (tool === 'crop') setTool('crop');
  }, 30);
}
function restoreGeo() {
  var p = geoPrev; geoPrev = null; crop = null;
  original = p.original;
  setup(original, [MAX_SIDE, 1600, 1200, 800]);
  ops = p.ops; redoStack = p.redo; render();
  if (tool === 'crop') setTool('crop');
}
var baseUndo = $('undo').onclick;
$('undo').onclick = function () { if (ops.length) baseUndo(); else if (geoPrev) restoreGeo(); };
var baseRender = render;
render = function () { baseRender(); if (base && geoPrev && !ops.length) $('undo').disabled = false; };

function rotate(dir) {
  bake(function (full) {
    var o = document.createElement('canvas'); o.width = full.height; o.height = full.width;
    var g = o.getContext('2d'); g.translate(o.width / 2, o.height / 2); g.rotate(dir * Math.PI / 2);
    g.drawImage(full, -full.width / 2, -full.height / 2); return o;
  });
}
function flip() {
  bake(function (full) {
    var o = document.createElement('canvas'); o.width = full.width; o.height = full.height;
    var g = o.getContext('2d'); g.translate(o.width, 0); g.scale(-1, 1); g.drawImage(full, 0, 0); return o;
  });
}
function applyCrop() {
  if (!crop) return;
  var r = crop;
  if (r.x < 1 && r.y < 1 && Math.abs(r.w - c.width) < 1 && Math.abs(r.h - c.height) < 1) { toast('Drag the corners first'); return; }
  bake(function (full, k) {
    var o = document.createElement('canvas'); o.width = Math.max(1, Math.round(r.w * k)); o.height = Math.max(1, Math.round(r.h * k));
    o.getContext('2d').drawImage(full, r.x * k, r.y * k, r.w * k, r.h * k, 0, 0, o.width, o.height); return o;
  });
}

// The largest centred rectangle of the chosen shape.
function fitCrop() {
  var W = c.width, H = c.height;
  if (!cropRatio) { crop = { x: 0, y: 0, w: W, h: H }; return; }
  var w = W, h = w / cropRatio;
  if (h > H) { h = H; w = h * cropRatio; }
  crop = { x: (W - w) / 2, y: (H - h) / 2, w: w, h: h };
}
function placeCrop() {
  var box = $('cropbox');
  if (!crop || tool !== 'crop') { box.style.display = 'none'; return; }
  var r = c.getBoundingClientRect(), st = $('stage').getBoundingClientRect(), k = r.width / c.width;
  box.style.display = 'block';
  box.style.left = (r.left - st.left + crop.x * k) + 'px'; box.style.top = (r.top - st.top + crop.y * k) + 'px';
  box.style.width = crop.w * k + 'px'; box.style.height = crop.h * k + 'px';
}
window.addEventListener('resize', function () { setTimeout(placeCrop, 50); });

EXTRA_TOOLS.crop = {
  open: function (o) {
    o.classList.add('scroll');
    RATIOS.forEach(function (q) { o.appendChild(chip(q[0], cropRatio === q[1], function () { cropRatio = q[1]; fitCrop(); setTool('crop'); })); });
    o.appendChild(chip('⟲', false, function () { rotate(-1); }));
    o.appendChild(chip('⟳', false, function () { rotate(1); }));
    o.appendChild(chip('⇋', false, flip));
    o.appendChild(chip('Apply', false, applyCrop, 'primary'));
    if (!crop || crop.x + crop.w > c.width + 1 || crop.y + crop.h > c.height + 1) fitCrop();
    hint('Drag the corners or move the frame · ⟲ ⟳ rotate · ⇋ mirror');
    placeCrop();
  },
  close: function () { crop = null; placeCrop(); }
};

// Dragging the frame (move) or a corner (resize, keeping the shape if one is chosen).
var cropDrag = null;
$('cropbox').addEventListener('pointerdown', function (e) {
  e.preventDefault(); e.stopPropagation();
  try { this.setPointerCapture(e.pointerId); } catch (err) {}
  cropDrag = { corner: e.target.dataset.c || '', x: e.clientX, y: e.clientY, start: Object.assign({}, crop) };
});
$('cropbox').addEventListener('pointermove', function (e) {
  if (!cropDrag) return;
  var s = scale(), dx = (e.clientX - cropDrag.x) * s, dy = (e.clientY - cropDrag.y) * s, a = cropDrag.start, W = c.width, H = c.height, MIN = 24 * s;
  if (!cropDrag.corner) {
    crop.x = Math.max(0, Math.min(W - a.w, a.x + dx)); crop.y = Math.max(0, Math.min(H - a.h, a.y + dy));
  } else {
    var cn = cropDrag.corner, left = cn.indexOf('l') >= 0, top = cn.indexOf('t') >= 0;
    var ax = left ? a.x + a.w : a.x, ay = top ? a.y + a.h : a.y; // fixed corner
    var px = (left ? a.x : a.x + a.w) + dx, py = (top ? a.y : a.y + a.h) + dy;
    px = Math.max(0, Math.min(W, px)); py = Math.max(0, Math.min(H, py));
    var w = Math.max(MIN, Math.abs(px - ax)), h = Math.max(MIN, Math.abs(py - ay));
    if (cropRatio) {
      if (w / h > cropRatio) w = h * cropRatio; else h = w / cropRatio;
      var maxW = left ? ax : W - ax, maxH = top ? ay : H - ay;
      if (w > maxW) { w = maxW; h = w / cropRatio; }
      if (h > maxH) { h = maxH; w = h * cropRatio; }
    } else {
      w = Math.min(w, left ? ax : W - ax); h = Math.min(h, top ? ay : H - ay);
    }
    crop = { x: left ? ax - w : ax, y: top ? ay - h : ay, w: w, h: h };
  }
  placeCrop();
});
$('cropbox').addEventListener('pointerup', function () { cropDrag = null; });
$('cropbox').addEventListener('pointercancel', function () { cropDrag = null; });
