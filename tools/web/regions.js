// Extra edit types. render() replays every edit through apply(), so new kinds
// of edits plug in here.
var EXTRA_OPS = {};
var baseApply = apply;
apply = function (op) { var f = EXTRA_OPS[op.t]; if (f) f(op); else baseApply(op); };

// Hide an area (a face, a number) so it cannot be read back: shrink it to a
// few pixels, then scale it up again (blur) or keep the blocks (pixelate).
function hideRegion(g, src, r, mode, shape) {
  var x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  var w = Math.min(src.width - x, Math.ceil(r.w + (r.x - x))), h = Math.min(src.height - y, Math.ceil(r.h + (r.y - y)));
  if (w < 2 || h < 2) return;
  // Faces: a few blocks across. Text: blocks as tall as half a line, so no
  // letter survives.
  var short = Math.min(w, h), cells = shape === 'oval' ? (mode === 'pix' ? 8 : 5) : (mode === 'pix' ? 2 : 1.5);
  var tw = Math.max(1, Math.round(w / short * cells)), th = Math.max(1, Math.round(h / short * cells));
  var t = document.createElement('canvas'); t.width = tw; t.height = th;
  var tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high';
  if (mode === 'pix') tg.drawImage(src, x, y, w, h, 0, 0, tw, th);
  else {
    // Two steps down keep it smooth; a slightly larger area hides the edge.
    var m = document.createElement('canvas'); m.width = Math.max(1, Math.round(w / 4)); m.height = Math.max(1, Math.round(h / 4));
    var mg = m.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(src, x, y, w, h, 0, 0, m.width, m.height);
    tg.drawImage(m, 0, 0, tw, th);
    mg.clearRect(0, 0, m.width, m.height); mg.drawImage(t, 0, 0, m.width, m.height); t = m;
  }
  g.save();
  g.beginPath();
  if (shape === 'oval') g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  else g.rect(x, y, w, h);
  g.clip();
  g.imageSmoothingEnabled = mode !== 'pix';
  g.imageSmoothingQuality = 'high';
  g.drawImage(t, 0, 0, t.width, t.height, x, y, w, h);
  g.restore();
}
// One edit for many areas, so a single Undo brings them all back.
EXTRA_OPS.hides = function (op) {
  op.items.forEach(function (it) { hideRegion(ctx, c, { x: it.rect[0], y: it.rect[1], w: it.rect[2], h: it.rect[3] }, it.mode, it.shape); });
};
// A face box from the detector, grown to cover hair, ears and chin.
function faceArea(f) { return [f.x - f.w * 0.18, f.y - f.h * 0.28, f.w * 1.36, f.h * 1.45]; }
function textArea(t) { var p = t.h * 0.25; return [t.x - p, t.y - p, t.w + 2 * p, t.h + 2 * p]; }
