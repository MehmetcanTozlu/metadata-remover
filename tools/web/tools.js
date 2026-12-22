// Extra editor tools: Auto (find faces and private text), Shapes (arrow, box,
// highlighter, numbers), Mark (watermark) and Crop (crop.js).
var EXTRA_TOOLS = {}, activeExtra = null;
var baseSetTool = setTool;
setTool = function (t) {
  if (activeExtra && activeExtra !== t && EXTRA_TOOLS[activeExtra].close) EXTRA_TOOLS[activeExtra].close();
  activeExtra = EXTRA_TOOLS[t] ? t : null;
  var o = $('opts'); o.className = 'bar opts';
  if (!EXTRA_TOOLS[t]) return baseSetTool(t);
  tool = t; dragText = null;
  document.querySelectorAll('.tool').forEach(function (b) { b.classList.toggle('on', b.dataset.t === t); });
  o.innerHTML = '';
  $('hint').textContent = '';
  EXTRA_TOOLS[t].open(o);
};
(function () {
  var bar = document.querySelector('.tools'), after = bar.querySelector('[data-t="blur"]');
  var add = [['auto', '☺', 'Auto'], ['shape', '➚', 'Shapes'], ['crop', '⛶', 'Crop'], ['wm', '©', 'Mark']];
  add.forEach(function (a, i) {
    var b = document.createElement('button'); b.className = 'tool'; b.dataset.t = a[0];
    b.innerHTML = '<b>' + a[1] + '</b>' + a[2];
    b.onclick = function () { closeText(); setTool(a[0]); };
    if (i === 0) after.insertAdjacentElement('afterend', b); else bar.appendChild(b);
  });
})();
function hint(t) { $('hint').textContent = t; }
function swatches(o, colors, cur, pick) {
  colors.forEach(function (col) {
    var b = document.createElement('button'); b.className = 'sw' + (col === cur ? ' on' : ''); b.style.background = col;
    b.onclick = function () { pick(col); }; o.appendChild(b);
  });
}
function slider(o, min, max, val, input) {
  var r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.value = val;
  r.oninput = function () { input(+r.value); }; o.appendChild(r); return r;
}

// ---- marks over the photo (found faces and text) ----
var marks = [];
function placeMarks() {
  var layer = $('marks'); layer.innerHTML = '';
  if (!marks.length || c.style.display === 'none') return;
  var r = c.getBoundingClientRect(), st = $('stage').getBoundingClientRect(), k = r.width / c.width;
  marks.forEach(function (m) {
    var d = document.createElement('div'); d.className = 'mark' + (m.on ? ' on' : '') + (m.kind === 'face' ? ' face' : '');
    d.style.left = (r.left - st.left + m.rect[0] * k) + 'px'; d.style.top = (r.top - st.top + m.rect[1] * k) + 'px';
    d.style.width = m.rect[2] * k + 'px'; d.style.height = m.rect[3] * k + 'px';
    if (m.label) d.innerHTML = '<span>' + esc(m.label) + '</span>';
    d.onclick = function () { m.on = !m.on; placeMarks(); updateHideButton(); };
    layer.appendChild(d);
  });
}
function clearMarks() { marks = []; placeMarks(); }
window.addEventListener('resize', function () { setTimeout(placeMarks, 50); });

// ---- Auto ----
var autoMode = 'blur', autoBusy = false;
function updateHideButton() {
  var b = $('autoHide'); if (!b) return;
  var n = marks.filter(function (m) { return m.on; }).length;
  b.textContent = 'Hide ' + n; b.disabled = !n;
}
function addMarks(list, kind) {
  marks = marks.filter(function (m) { return m.kind !== kind; });
  list.forEach(function (f) {
    marks.push({ kind: kind, on: true, rect: kind === 'face' ? faceArea(f) : textArea(f), label: kind === 'face' ? '' : f.type });
  });
  placeMarks(); updateHideButton();
}
function runAuto(kind) {
  if (autoBusy || !base) return;
  autoBusy = true;
  hint(kind === 'face' ? 'Finding faces… (the first time this downloads the detector, about 3 MB)' : 'Reading text… (the first time this downloads about 5 MB; can take 10–20 s)');
  var p = kind === 'face' ? detectFaces(base) : detectText();
  p.then(function (list) {
    addMarks(list, kind);
    hint(list.length ? (kind === 'face' ? list.length + ' face' + (list.length > 1 ? 's' : '') + ' found' : list.length + ' private item' + (list.length > 1 ? 's' : '') + ' found') + ' · tap a box to skip it'
      : kind === 'face' ? 'No faces found' : 'No phone numbers, emails, IBANs, ID numbers or plates found');
  }).catch(function (e) { hint(e.message || 'Could not run the detector'); })
    .then(function () { autoBusy = false; });
}
function hideMarked() {
  var items = marks.filter(function (m) { return m.on; }).map(function (m) {
    return { rect: m.rect.map(Math.round), mode: autoMode, shape: m.kind === 'face' ? 'oval' : 'rect' };
  });
  if (!items.length) return;
  push({ t: 'hides', items: items });
  clearMarks(); updateHideButton(); toast('Hidden ✓');
}
EXTRA_TOOLS.auto = {
  open: function (o) {
    o.classList.add('scroll');
    o.appendChild(chip('☺ Faces', false, function () { runAuto('face'); }));
    o.appendChild(chip('Aa Text', false, function () { runAuto('text'); }));
    var m = chip(autoMode === 'blur' ? 'Blur' : 'Pixelate', false, function () { autoMode = autoMode === 'blur' ? 'pix' : 'blur'; m.textContent = autoMode === 'blur' ? 'Blur' : 'Pixelate'; });
    o.appendChild(m);
    var h = chip('Hide 0', false, hideMarked, 'primary'); h.id = 'autoHide'; o.appendChild(h);
    updateHideButton();
    hint(marks.length ? 'Tap a box to skip it' : 'Find faces, or phone numbers, emails, IBANs, ID numbers and plates');
    placeMarks();
  },
  close: function () { clearMarks(); }
};

// ---- Shapes ----
var shapeKind = 'arrow', shapeColor = '#ff3b30', shapeSize = 6, shapeCur = null, shapeSnap = null;
function drawArrow(g, a, b, color, w) {
  var ang = Math.atan2(b[1] - a[1], b[0] - a[0]), head = Math.max(w * 4, 14);
  g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = w; g.lineCap = 'round';
  var ex = b[0] - Math.cos(ang) * head * 0.8, ey = b[1] - Math.sin(ang) * head * 0.8;
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(ex, ey); g.stroke();
  g.beginPath(); g.moveTo(b[0], b[1]);
  g.lineTo(b[0] - Math.cos(ang - 0.45) * head, b[1] - Math.sin(ang - 0.45) * head);
  g.lineTo(b[0] - Math.cos(ang + 0.45) * head, b[1] - Math.sin(ang + 0.45) * head);
  g.closePath(); g.fill(); g.restore();
}
EXTRA_OPS.arrow = function (op) { drawArrow(ctx, op.a, op.b, op.color, op.w); };
EXTRA_OPS.box = function (op) {
  ctx.save(); ctx.strokeStyle = op.color; ctx.lineWidth = op.w; ctx.lineJoin = 'round';
  ctx.strokeRect(op.rect[0], op.rect[1], op.rect[2], op.rect[3]); ctx.restore();
};
EXTRA_OPS.hl = function (op) {
  ctx.save(); strokePath(ctx, op.pts); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.45;
  ctx.lineCap = 'butt'; ctx.strokeStyle = op.color; ctx.lineWidth = op.w; ctx.stroke(); ctx.restore();
};
EXTRA_OPS.num = function (op) {
  ctx.save(); ctx.beginPath(); ctx.arc(op.x, op.y, op.r, 0, Math.PI * 2); ctx.fillStyle = op.color; ctx.fill();
  ctx.lineWidth = Math.max(2, op.r / 8); ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.fillStyle = /^#(ffffff|ffcc00|34c759)$/.test(op.color) ? '#000' : '#fff';
  ctx.font = 'bold ' + Math.round(op.r * 1.2) + 'px -apple-system, Helvetica, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(op.n), op.x, op.y + op.r * 0.05); ctx.restore();
};
EXTRA_TOOLS.shape = {
  open: function (o) {
    o.classList.add('scroll');
    [['arrow', '➚ Arrow'], ['box', '▭ Box'], ['hl', '▬ Marker'], ['num', '① Number']].forEach(function (k) {
      o.appendChild(chip(k[1], shapeKind === k[0], function () { shapeKind = k[0]; if (k[0] === 'hl' && shapeColor === '#ff3b30') shapeColor = '#ffcc00'; setTool('shape'); }));
    });
    swatches(o, COLORS, shapeColor, function (col) { shapeColor = col; setTool('shape'); });
    slider(o, 2, 24, shapeSize, function (v) { shapeSize = v; }).style.minWidth = '90px';
    hint({ arrow: 'Drag to draw an arrow', box: 'Drag to draw a box', hl: 'Paint over text to highlight it', num: 'Tap to place numbers 1, 2, 3…' }[shapeKind]);
  }
};
c.addEventListener('pointerdown', function (e) {
  if (tool !== 'shape' || !base) return;
  var p = pt(e), s = scale(), w = shapeSize * s;
  if (shapeKind === 'num') {
    var n = 1; ops.forEach(function (op) { if (op.t === 'num') n++; });
    push({ t: 'num', x: p[0], y: p[1], n: n, r: Math.max(12, w * 3), color: shapeColor });
    return;
  }
  shapeSnap = document.createElement('canvas'); shapeSnap.width = c.width; shapeSnap.height = c.height;
  shapeSnap.getContext('2d').drawImage(c, 0, 0);
  shapeCur = shapeKind === 'hl' ? { t: 'hl', pts: [p], color: shapeColor, w: w * 4 } : { t: shapeKind, a: p, b: p, color: shapeColor, w: w };
});
c.addEventListener('pointermove', function (e) {
  if (!shapeCur) return;
  var p = pt(e);
  if (shapeCur.t === 'hl') shapeCur.pts.push(p); else shapeCur.b = p;
  if (shapeCur.t === 'box') { var a = shapeCur.a; shapeCur.rect = [Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1])]; }
  ctx.drawImage(shapeSnap, 0, 0); apply(shapeCur);
});
function endShape() {
  if (!shapeCur) return;
  var op = shapeCur; shapeCur = null; shapeSnap.width = shapeSnap.height = 1; shapeSnap = null;
  var big = op.t === 'hl' ? op.pts.length > 1 : Math.hypot(op.b[0] - op.a[0], op.b[1] - op.a[1]) > 6;
  if (!big) { render(); return; }
  if (op.t === 'box') { delete op.a; delete op.b; }
  push(op);
}
c.addEventListener('pointerup', endShape);
c.addEventListener('pointercancel', endShape);

// ---- Mark (watermark) ----
// Size is a share of the picture width, so Batch can use the same settings
// on photos of any size.
function drawWatermark(g, W, H, wm) {
  if (!wm.text) return;
  var size = Math.max(10, W * wm.rel);
  g.save();
  g.font = 'bold ' + size + 'px -apple-system, Helvetica, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.globalAlpha = wm.alpha;
  var dark = wm.color === '#000000';
  var stamp = function (x, y) {
    g.lineWidth = Math.max(1, size / 12); g.strokeStyle = dark ? 'rgba(255,255,255,.6)' : 'rgba(0,0,0,.45)';
    g.strokeText(wm.text, x, y); g.fillStyle = wm.color; g.fillText(wm.text, x, y);
  };
  if (wm.mode === 'tile') {
    var tw = g.measureText(wm.text).width + size * 2.5, th = size * 4;
    g.translate(W / 2, H / 2); g.rotate(-Math.PI / 6);
    var R = Math.hypot(W, H) / 2;
    for (var y = -R, row = 0; y <= R; y += th, row++) for (var x = -R + (row % 2) * tw / 2; x <= R; x += tw) stamp(x, y);
  } else if (wm.mode === 'corner') {
    g.textAlign = 'right'; g.textBaseline = 'bottom'; stamp(W - size * 0.8, H - size * 0.6);
  } else stamp(W / 2, H / 2);
  g.restore();
}
EXTRA_OPS.wm = function (op) { drawWatermark(ctx, c.width, c.height, op); };
var wmSettings = { text: '', mode: 'tile', color: '#ffffff', alpha: 0.35, rel: 0.045 };
var wmTimer = null;
function wmOp() { for (var i = ops.length - 1; i >= 0; i--) if (ops[i].t === 'wm') return ops[i]; return null; }
function wmUpdate() {
  clearTimeout(wmTimer);
  wmTimer = setTimeout(function () {
    var op = wmOp();
    if (!wmSettings.text) { if (op) { ops.splice(ops.indexOf(op), 1); render(); } return; }
    if (op) { Object.assign(op, wmSettings); render(); } else push(Object.assign({ t: 'wm' }, wmSettings));
  }, 120);
}
EXTRA_TOOLS.wm = {
  open: function (o) {
    o.classList.add('wrap');
    var cur = wmOp(); if (cur) Object.assign(wmSettings, { text: cur.text, mode: cur.mode, color: cur.color, alpha: cur.alpha, rel: cur.rel });
    var inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'Watermark text, e.g. COPY or your name'; inp.value = wmSettings.text;
    inp.className = 'wmText'; inp.oninput = function () { wmSettings.text = inp.value.trim(); wmUpdate(); };
    o.appendChild(inp);
    [['tile', 'Tiled'], ['corner', 'Corner'], ['center', 'Center']].forEach(function (m) {
      o.appendChild(chip(m[1], wmSettings.mode === m[0], function () { wmSettings.mode = m[0]; wmUpdate(); setTool('wm'); }));
    });
    swatches(o, ['#ffffff', '#000000', '#ff3b30'], wmSettings.color, function (col) { wmSettings.color = col; wmUpdate(); setTool('wm'); });
    var l1 = document.createElement('small'); l1.textContent = 'Size'; l1.className = 'dim'; o.appendChild(l1);
    slider(o, 15, 120, Math.round(wmSettings.rel * 1000), function (v) { wmSettings.rel = v / 1000; wmUpdate(); });
    var l2 = document.createElement('small'); l2.textContent = 'Opacity'; l2.className = 'dim'; o.appendChild(l2);
    slider(o, 10, 90, Math.round(wmSettings.alpha * 100), function (v) { wmSettings.alpha = v / 100; wmUpdate(); });
    hint('Useful on ID copies: write who it is for, e.g. "Only for X Bank, 2026"');
  }
};
