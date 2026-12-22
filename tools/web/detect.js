// On-device detection, CPU only (WebAssembly, no GPU needed).
// Faces: YuNet (OpenCV Zoo, MIT), a 230 KB model in models/, run with
// ONNX Runtime Web. Text: Tesseract.js (Apache-2.0). Both libraries are
// downloaded from jsDelivr the first time and then cached by Safari; the
// photo itself never leaves the phone.
var ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
var TESS_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js';
var FACE_MODEL = 'models/face-detector.onnx';
var FACE_MIN_SCORE = 0.7;

function loadScript(src) {
  return new Promise(function (ok, fail) {
    var s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous';
    s.onload = ok; s.onerror = function () { s.remove(); fail(new Error('Could not load the detector. Connect to the internet once and try again.')); };
    document.head.appendChild(s);
  });
}

var facePromise = null;
function faceModel() {
  if (!facePromise) {
    facePromise = loadScript(ORT_BASE + 'ort.wasm.min.js').then(function () {
      ort.env.wasm.wasmPaths = ORT_BASE;
      ort.env.wasm.numThreads = 1;
      return ort.InferenceSession.create(FACE_MODEL, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    });
    facePromise.catch(function () { facePromise = null; });
  }
  return facePromise;
}

// The model looks at 640×640. The whole picture is checked first, then four
// overlapping quarters, so small faces in group photos are found too.
function detectFaces(src) {
  return faceModel().then(function (sess) {
    var W = src.width, H = src.height, views = [{ x: 0, y: 0, w: W, h: H }];
    if (Math.max(W, H) > 800) {
      var tw = W * 0.6, th = H * 0.6;
      [0, 1].forEach(function (i) { [0, 1].forEach(function (j) { views.push({ x: i * (W - tw), y: j * (H - th), w: tw, h: th }); }); });
    }
    var all = [];
    return views.reduce(function (p, v) {
      return p.then(function () { return runFaceModel(sess, src, v).then(function (r) { all = all.concat(r); }); });
    }, Promise.resolve()).then(function () { return suppress(all); });
  });
}
function runFaceModel(sess, src, v) {
  var S = 640, k = S / Math.max(v.w, v.h);
  var t = document.createElement('canvas'); t.width = S; t.height = S;
  var g = t.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.drawImage(src, v.x, v.y, v.w, v.h, 0, 0, v.w * k, v.h * k);
  var d = g.getImageData(0, 0, S, S).data, n = S * S, input = new Float32Array(3 * n);
  for (var i = 0; i < n; i++) { input[i] = d[i * 4 + 2]; input[n + i] = d[i * 4 + 1]; input[2 * n + i] = d[i * 4]; } // BGR, 0–255
  t.width = t.height = 1;
  return sess.run({ input: new ort.Tensor('float32', input, [1, 3, S, S]) }).then(function (out) {
    var res = [];
    [8, 16, 32].forEach(function (st) {
      var cls = out['cls_' + st].data, obj = out['obj_' + st].data, bb = out['bbox_' + st].data, cols = S / st;
      for (var idx = 0; idx < cls.length; idx++) {
        var score = Math.sqrt(Math.min(1, Math.max(0, cls[idx])) * Math.min(1, Math.max(0, obj[idx])));
        if (score < FACE_MIN_SCORE) continue;
        var row = Math.floor(idx / cols), col = idx % cols;
        var cx = (col + bb[idx * 4]) * st, cy = (row + bb[idx * 4 + 1]) * st;
        var w = Math.exp(bb[idx * 4 + 2]) * st, h = Math.exp(bb[idx * 4 + 3]) * st;
        var x0 = (cx - w / 2) / k, y0 = (cy - h / 2) / k;
        res.push({ x: v.x + x0, y: v.y + y0, w: w / k, h: h / k, score: score });
      }
    });
    return res;
  });
}
// Keep the best box where boxes overlap.
function suppress(list) {
  list.sort(function (a, b) { return b.score - a.score; });
  var keep = [];
  list.forEach(function (a) {
    for (var i = 0; i < keep.length; i++) {
      var b = keep[i], ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      var inter = ix * iy, small = Math.min(a.w * a.h, b.w * b.h);
      if (inter / (a.w * a.h + b.w * b.h - inter) > 0.3 || inter / small > 0.6) return;
    }
    keep.push(a);
  });
  return keep;
}

// ---- text ----
var ocrPromise = null;
function ocrWorker() {
  if (!ocrPromise) {
    ocrPromise = loadScript(TESS_URL).then(function () { return Tesseract.createWorker('eng'); });
    ocrPromise.catch(function () { ocrPromise = null; });
  }
  return ocrPromise;
}
// Lines of text with the box of every word, in the coordinates of src.
function readText(src) {
  return ocrWorker().then(function (w) { return w.recognize(src, {}, { blocks: true }); }).then(function (r) {
    var lines = [];
    (r.data.blocks || []).forEach(function (b) {
      (b.paragraphs || []).forEach(function (p) {
        (p.lines || []).forEach(function (l) {
          var words = (l.words || []).filter(function (wd) { return wd.text && wd.text.trim(); });
          if (words.length) lines.push(words.map(function (wd) { return { text: wd.text.trim(), box: wd.bbox }; }));
        });
      });
    });
    return lines;
  });
}

function digitsOf(s) { return s.replace(/\D/g, ''); }
function luhn(s) {
  var d = digitsOf(s), sum = 0;
  for (var i = 0; i < d.length; i++) { var x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; }
  return d.length >= 13 && d.length <= 19 && sum % 10 === 0;
}
function trIdOk(s) {
  var d = digitsOf(s).split('').map(Number);
  if (d.length !== 11 || !d[0]) return false;
  var odd = d[0] + d[2] + d[4] + d[6] + d[8], even = d[1] + d[3] + d[5] + d[7];
  return ((odd * 7 - even) % 10 + 10) % 10 === d[9] && (odd + even + d[9]) % 10 === d[10];
}
// What counts as private text. Earlier patterns win where matches overlap.
var SENSITIVE = [
  { type: 'Email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g },
  { type: 'IBAN', re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/g },
  { type: 'Card number', re: /\b(?:\d[ -]?){12,18}\d\b/g, ok: luhn },
  { type: 'ID number', re: /\b[1-9]\d{10}\b/g, ok: trIdOk },
  { type: 'Phone number', re: /(?:\+|\b)\d[\d ().-]{7,}\d\b/g, ok: function (s) { var n = digitsOf(s).length; return n >= 10 && n <= 13; } },
  { type: 'Licence plate', re: /\b(?:0[1-9]|[1-7]\d|8[01]) ?[A-Z]{1,3} ?\d{2,4}\b/g },
  { type: 'Licence plate', re: /\b[A-Z]{2}-\d{3}-[A-Z]{2}\b|\b[A-Z]{2}\d{2} ?[A-Z]{3}\b/g }
];
// Private text found in the lines, with one box per match.
function findSensitive(lines) {
  var found = [];
  lines.forEach(function (words) {
    var text = '', starts = [];
    words.forEach(function (w, i) { if (i) text += ' '; starts.push(text.length); text += w.text; });
    var taken = [];
    SENSITIVE.forEach(function (p) {
      p.re.lastIndex = 0;
      var m;
      while ((m = p.re.exec(text))) {
        var a = m.index, b = a + m[0].length;
        if (p.ok && !p.ok(m[0])) continue;
        if (taken.some(function (t) { return a < t[1] && b > t[0]; })) continue;
        taken.push([a, b]);
        var x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        words.forEach(function (w, i) {
          var ws = starts[i], we = ws + w.text.length;
          if (ws < b && we > a) { x0 = Math.min(x0, w.box.x0); y0 = Math.min(y0, w.box.y0); x1 = Math.max(x1, w.box.x1); y1 = Math.max(y1, w.box.y1); }
        });
        if (x1 > x0) found.push({ type: p.type, text: m[0], x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
      }
    });
  });
  return found;
}
// Hide all but the start and end, for showing what was found.
function maskText(s) { return s.length <= 4 ? '••••' : s.slice(0, 2) + s.slice(2, -2).replace(/[^ ]/g, '•') + s.slice(-2); }

// Text is read from a sharper copy than the working canvas (screenshots at
// full size); boxes come back in working-canvas coordinates.
function detectText() {
  var k = Math.min(1, 2600 / Math.max(srcW(original), srcH(original)));
  var t = document.createElement('canvas'); t.width = Math.round(srcW(original) * k); t.height = Math.round(srcH(original) * k);
  t.getContext('2d').drawImage(original, 0, 0, t.width, t.height);
  var back = c.width / t.width;
  return readText(t).then(function (lines) {
    t.width = t.height = 1;
    return findSensitive(lines).map(function (f) { f.x *= back; f.y *= back; f.w *= back; f.h *= back; return f; });
  });
}
