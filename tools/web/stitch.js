// Stitch screenshots: join scrolling screenshots into one long image. The
// status bar and fixed bars at the top and bottom are kept only once, and the
// part two screenshots share is found by comparing rows of pixels.
var SIG_W = 48;

function startStitch() { $('sfiles').click(); }
$('sfiles').onchange = function () {
  var files = Array.prototype.slice.call(this.files || []); this.value = '';
  if (files.length < 2) { if (files.length) toast('Choose at least 2 screenshots'); return; }
  stitch(files);
};

// A row signature: every row averaged into SIG_W columns, in grey. Pixels are
// read directly: letting the browser shrink the picture would also blur rows
// together, and the rows must stay exact for the overlap to line up.
function signature(img, W0) {
  var hs = Math.round(img.naturalHeight * W0 / img.naturalWidth), W = Math.round(W0);
  var t = document.createElement('canvas'), STRIP = 256; t.width = W; t.height = STRIP;
  var g = t.getContext('2d'), out = new Float32Array(SIG_W * hs), bin = new Int32Array(W);
  for (var x = 0; x < W; x++) bin[x] = Math.min(SIG_W - 1, Math.floor(x * SIG_W / W));
  var per = W / SIG_W;
  for (var y0 = 0; y0 < hs; y0 += STRIP) {
    var n = Math.min(STRIP, hs - y0);
    g.clearRect(0, 0, W, STRIP);
    g.drawImage(img, 0, y0 * img.naturalHeight / hs, img.naturalWidth, n * img.naturalHeight / hs, 0, 0, W, n);
    var d = g.getImageData(0, 0, W, n).data;
    for (var y = 0; y < n; y++) {
      var o = (y0 + y) * SIG_W, row = y * W * 4;
      for (x = 0; x < W; x++) { var i = row + x * 4; out[o + bin[x]] += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; }
      for (var k = 0; k < SIG_W; k++) out[o + k] /= per;
    }
  }
  t.width = t.height = 1;
  return { rows: hs, v: out };
}
// Half the rows (each the average of two), for a fast first search.
function halve(sg) {
  var rows = Math.floor(sg.rows / 2), v = new Float32Array(SIG_W * rows);
  for (var y = 0; y < rows; y++) for (var k = 0; k < SIG_W; k++) v[y * SIG_W + k] = (sg.v[2 * y * SIG_W + k] + sg.v[(2 * y + 1) * SIG_W + k]) / 2;
  return { rows: rows, v: v };
}
function rowDiff(a, ya, b, yb) {
  var s = 0, oa = ya * SIG_W, ob = yb * SIG_W;
  for (var i = 0; i < SIG_W; i++) s += Math.abs(a.v[oa + i] - b.v[ob + i]);
  return s / SIG_W;
}
// Rows that stay the same at the top (header) and bottom (footer) of both.
function fixedBars(a, b) {
  var n = Math.min(a.rows, b.rows), cap = Math.floor(n * 0.3), h = 0, f = 0;
  while (h < cap && rowDiff(a, h, b, h) < 2) h++;
  while (f < cap && rowDiff(a, a.rows - 1 - f, b, b.rows - 1 - f) < 2) f++;
  return [h, f];
}
// Where b's content starts inside a's content (null if they do not overlap).
function findShift(a, b, h, f, from, to, step) {
  var Ca = a.rows - h - f, Cb = b.rows - h - f, minOv = Math.max(8, Math.round(Math.min(Ca, Cb) * 0.04));
  var best = null, bestCost = 1e9;
  from = Math.max(1, from); to = Math.min(Ca - minOv, to);
  for (var s = from; s <= to; s++) {
    var L = Math.min(Ca - s, Cb), cost = 0, n = 0;
    for (var j = 0; j < L; j += step) { cost += rowDiff(a, h + s + j, b, h + j); n++; }
    cost /= n;
    if (cost < bestCost) { bestCost = cost; best = s; }
  }
  return bestCost < 4 ? best : null;
}
function stitch(files) {
  toast('Stitching ' + files.length + ' screenshots…');
  var imgs = [];
  files.reduce(function (p, f) { return p.then(function () { return loadImage(f).then(function (im) { imgs.push(im); }); }); }, Promise.resolve())
    .then(function () {
      var W0 = imgs[0].naturalWidth;
      var full = imgs.map(function (im) { return signature(im, W0); });
      var half = full.map(halve);
      // Each picture contributes rows [start, end) in W0-wide units.
      var parts = imgs.map(function (im, i) { return { img: im, start: 0, end: full[i].rows }; });
      for (var i = 0; i < imgs.length - 1; i++) {
        var a = full[i], b = full[i + 1], bars = fixedBars(a, b), h = bars[0], f = bars[1];
        if (a.rows - h - f < 40 || b.rows - h - f < 40) continue; // nearly identical: keep both whole
        var ha = half[i], hb = half[i + 1];
        var coarse = findShift(ha, hb, Math.floor(h / 2), Math.floor(f / 2), 1, 1e9, 2);
        var s = coarse === null ? null : findShift(a, b, h, f, coarse * 2 - 3, coarse * 2 + 3, 1);
        if (s === null) continue; // no shared part: stack them
        parts[i].end = Math.min(parts[i].end, h + s);
        parts[i + 1].start = h;
      }
      var total = parts.reduce(function (t, p) { return t + (p.end - p.start); }, 0);
      var k = Math.min(1, Math.sqrt(16500000 / (W0 * total)), 16384 / total);
      var o = document.createElement('canvas'); o.width = Math.round(W0 * k); o.height = Math.round(total * k);
      var g = o.getContext('2d'); g.imageSmoothingQuality = 'high';
      var y = 0;
      parts.forEach(function (p) {
        var sc = p.img.naturalWidth / W0, hRows = p.end - p.start;
        g.drawImage(p.img, 0, p.start * sc, p.img.naturalWidth, hRows * sc, 0, Math.round(y * k), o.width, Math.round((y + hRows) * k) - Math.round(y * k));
        y += hRows;
      });
      imgs.forEach(function (im) { im.src = ''; });
      return canvasBlob(o, 'image/png').then(function (blob) {
        o.width = o.height = 1;
        openFile(blob, { kind: 'Stitched', done: function () { toast('Stitched ' + files.length + ' ✓'); } });
      });
    })
    .catch(function (e) { toast(e.message || 'Could not stitch'); });
}
