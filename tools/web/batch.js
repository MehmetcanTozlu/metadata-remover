// Batch: clean (no metadata), resize, watermark and blur faces on many photos.
var B = { files: [], size: 0, q: 1.0, faces: false, wm: { text: '', mode: 'corner', color: '#ffffff', alpha: 0.5, rel: 0.035 }, busy: false };
var SIZES = [['Original', 0], ['4096 px', 4096], ['2048 px', 2048], ['1080 px', 1080]];
var QUALITY = [['Maximum', 1.0], ['High', 0.9], ['Smaller', 0.8]];

function startBatch() { B.files = []; drawBatch(); show('batch', true); }
$('bback').onclick = function () { if (B.busy) return; show('batch', false); };
$('bfiles').onchange = function () {
  var f = Array.prototype.slice.call(this.files || []); this.value = '';
  if (f.length) { B.files = f; drawBatch(); }
};
function chips(box, list, cur, pick) {
  box.innerHTML = '';
  list.forEach(function (it) { box.appendChild(chip(it[0], cur === it[1], function () { pick(it[1]); drawBatch(); })); });
}
function drawBatch() {
  $('bcount').textContent = B.files.length ? B.files.length + ' photo' + (B.files.length > 1 ? 's' : '') + ' selected' : 'No photos selected';
  chips($('bsize'), SIZES, B.size, function (v) { B.size = v; });
  chips($('bq'), QUALITY, B.q, function (v) { B.q = v; });
  chips($('bwmMode'), [['Corner', 'corner'], ['Tiled', 'tile'], ['Center', 'center']], B.wm.mode, function (v) { B.wm.mode = v; });
  chips($('bfaces'), [['Off', false], ['Blur faces', true]], B.faces, function (v) { B.faces = v; });
  $('bwm').value = B.wm.text;
  $('bgo').disabled = !B.files.length || B.busy;
  $('bgo').textContent = B.files.length ? 'Process ' + B.files.length + ' photo' + (B.files.length > 1 ? 's' : '') : 'Process';
}
$('bwm').oninput = function () { B.wm.text = this.value.trim(); };
$('bpick').onclick = function () { $('bfiles').click(); };

function outName(f, i) {
  var n = (f.name || 'Photo ' + (i + 1)).replace(/\.[^.]+$/, '');
  return n + ' clean.jpg';
}
function processOne(f, i) {
  return loadImage(f).then(function (img) {
    var w = img.naturalWidth, h = img.naturalHeight;
    var k = B.size ? Math.min(1, B.size / Math.max(w, h)) : 1;
    k = Math.min(k, Math.sqrt(16500000 / (w * h)));
    var o = document.createElement('canvas'); o.width = Math.round(w * k); o.height = Math.round(h * k);
    var g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, o.width, o.height);
    img.src = '';
    var step = Promise.resolve();
    if (B.faces) {
      step = step.then(function () {
        var dk = Math.min(1, 1600 / Math.max(o.width, o.height));
        var d = document.createElement('canvas'); d.width = Math.round(o.width * dk); d.height = Math.round(o.height * dk);
        d.getContext('2d').drawImage(o, 0, 0, d.width, d.height);
        return detectFaces(d).then(function (faces) {
          d.width = d.height = 1;
          faces.forEach(function (fc) {
            var r = faceArea(fc).map(function (v) { return v / dk; });
            hideRegion(g, o, { x: r[0], y: r[1], w: r[2], h: r[3] }, 'blur', 'oval');
          });
          return faces.length;
        });
      });
    }
    return step.then(function (nf) {
      drawWatermark(g, o.width, o.height, B.wm);
      return canvasBlob(o, 'image/jpeg', B.q).then(function (blob) {
        o.width = o.height = 1;
        return { file: new File([blob], outName(f, i), { type: 'image/jpeg' }), faces: nf || 0 };
      });
    });
  });
}
$('bgo').onclick = function () {
  if (!B.files.length || B.busy) return;
  B.busy = true; drawBatch();
  var out = [], faces = 0, failed = 0, total = 0;
  B.files.reduce(function (p, f, i) {
    return p.then(function () {
      $('bstatus').textContent = 'Processing ' + (i + 1) + ' / ' + B.files.length + '…' + (B.faces && !i ? ' (loading the face detector)' : '');
      return processOne(f, i).then(function (r) { out.push(r.file); faces += r.faces; total += r.file.size; })
        .catch(function (e) { failed++; if (B.faces && /detector/.test(e.message)) throw e; });
    });
  }, Promise.resolve()).then(function () {
    $('bstatus').textContent = '';
    if (!out.length) { toast('Nothing could be processed'); return; }
    showReady(out, out.length + ' photo' + (out.length > 1 ? 's' : '') + ' · ' + (total / 1048576).toFixed(1) + ' MB · no metadata' +
      (B.faces ? ' · ' + faces + ' face' + (faces === 1 ? '' : 's') + ' blurred' : '') + (failed ? ' · ' + failed + ' could not be opened' : ''), 'Back');
  }).catch(function (e) { $('bstatus').textContent = e.message; })
    .then(function () { B.busy = false; drawBatch(); });
};
