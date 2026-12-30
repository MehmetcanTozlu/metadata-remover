// Check before sharing: one screen that looks for location and other
// metadata, faces and private text, says "clean" or lists what it found,
// and cleans everything with one tap. Metadata is always removed on save.
var CK = null;

function startCheck() {
  pickPhoto(function (f) {
    openFile(f, { kind: 'Cleaned', meta: true, done: function () { runCheck(f); } });
  });
}
function ckRow(id, icon, title) {
  return '<div class="ckrow" id="ck_' + id + '"><span class="ii">' + icon + '</span><div style="flex:1"><b>' + title + '</b><div class="ckv">Checking…</div></div><span class="cks">⏳</span></div>';
}
function ckSet(id, status, html) {
  var r = $('ck_' + id); if (!r) return;
  r.querySelector('.ckv').innerHTML = html;
  r.querySelector('.cks').textContent = status === 'ok' ? '✓' : status === 'warn' ? '⚠' : status === 'err' ? '–' : '⏳';
  r.className = 'ckrow ' + status;
}
function runCheck(f) {
  CK = { faces: [], text: [], meta: null, pending: 3, failed: [] };
  $('ckList').innerHTML = ckRow('meta', '📍', 'Location & metadata') + ckRow('faces', '☺', 'Faces') + ckRow('text', 'Aa', 'Private text');
  $('ckVerdict').className = 'verdict'; $('ckVerdict').textContent = 'Checking…';
  $('ckClean').disabled = $('ckEdit').disabled = true;
  // A preview of the photo.
  var pv = $('ckPreview'), k = Math.min(1, 160 / Math.max(c.width, c.height));
  pv.width = Math.round(c.width * k); pv.height = Math.round(c.height * k);
  pv.getContext('2d').drawImage(base, 0, 0, pv.width, pv.height);
  show('check', true);

  (metaPromise || readMeta(f)).then(function (m) {
    CK.meta = m;
    if (!m) { CK.failed.push('metadata'); ckSet('meta', 'err', 'Could not read the file'); return; }
    var s = m.summary, ll = metaLatLon(m), items = [];
    if (ll) items.push('<b>Location: ' + ll[0].toFixed(5) + ', ' + ll[1].toFixed(5) + '</b>');
    if (s.date) items.push('Date: ' + esc(s.date));
    if (s.device) items.push('Device: ' + esc(s.device));
    if (m.people.length) items.push('<b>Names: ' + m.people.map(esc).join(', ') + '</b>');
    if (s.ai) items.push('AI: ' + esc(s.ai));
    var warn = !!ll || m.people.length > 0;
    ckSet('meta', warn ? 'warn' : 'ok', (items.length ? items.join('<br>') + '<br>' : '') +
      (m.rows.length ? m.rows.length + ' metadata entries · all removed when you save' : 'No metadata'));
  }).then(done, done);

  detectFaces(base).then(function (list) {
    CK.faces = list;
    ckSet('faces', list.length ? 'warn' : 'ok', list.length ? list.length + ' face' + (list.length > 1 ? 's' : '') + ' found' : 'No faces found');
  }).catch(function (e) { CK.failed.push('faces'); ckSet('faces', 'err', esc(e.message || 'Could not check')); }).then(done);

  detectText().then(function (list) {
    CK.text = list;
    ckSet('text', list.length ? 'warn' : 'ok', list.length ? list.map(function (t) { return esc(t.type) + ': ' + esc(maskText(t.text)); }).join('<br>')
      : 'No phone numbers, emails, IBANs, card or ID numbers or plates found');
  }).catch(function (e) { CK.failed.push('text'); ckSet('text', 'err', esc(e.message || 'Could not check')); }).then(done);
}
function done() {
  if (!CK || --CK.pending > 0) return;
  var ll = CK.meta && metaLatLon(CK.meta), issues = [];
  if (ll) issues.push('location');
  if (CK.meta && CK.meta.people.length) issues.push('names');
  if (CK.faces.length) issues.push(CK.faces.length + ' face' + (CK.faces.length > 1 ? 's' : ''));
  if (CK.text.length) issues.push(CK.text.length + ' private text item' + (CK.text.length > 1 ? 's' : ''));
  var v = $('ckVerdict');
  if (issues.length) { v.className = 'verdict warn'; v.textContent = '⚠ Found: ' + issues.join(', ') + (CK.failed.length ? ' · not checked: ' + CK.failed.join(', ') : ''); }
  // A check that failed (offline, no WebAssembly…) must never read as "clean"
  else if (CK.failed.length) { v.className = 'verdict warn'; v.textContent = '⚠ Could not check: ' + CK.failed.join(', ') + ' · look at the photo yourself'; }
  else { v.className = 'verdict ok'; v.textContent = '✓ Looks clean'; }
  $('ckClean').textContent = issues.length ? 'Clean all & save' : 'Save a clean copy';
  $('ckClean').disabled = $('ckEdit').disabled = false;
}
// Faces and private text are blurred strongly enough that they cannot be read back.
function checkOps() {
  var items = CK.faces.map(function (f) { return { rect: faceArea(f).map(Math.round), mode: 'blur', shape: 'oval' }; })
    .concat(CK.text.map(function (t) { return { rect: textArea(t).map(Math.round), mode: 'blur', shape: 'rect' }; }));
  if (items.length) push({ t: 'hides', items: items });
}
$('ckClean').onclick = function () { checkOps(); show('check', false); requestSave(); };
$('ckEdit').onclick = function () { checkOps(); show('check', false); toast('Cleaned · edit more or tap Save'); };
$('ckSkip').onclick = function () { show('check', false); };
