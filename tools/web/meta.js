// The ⓘ button in the corner of the photo lists everything stored in the file:
// location, date, device, names and every other tag.
(function () {
  var b = document.createElement('button');
  b.id = 'infoBtn'; b.textContent = 'i'; b.setAttribute('aria-label', 'Photo information'); b.style.display = 'none';
  b.onclick = function () { showInfo(); };
  $('stage').appendChild(b);
})();

function readMeta(f) {
  metaPromise = f.arrayBuffer().then(function (buf) {
    var res = parseMetadata(new Uint8Array(buf));
    res.name = f.name || ''; res.type = f.type || ''; res.lastModified = f.lastModified;
    res.people = metaPeople(res.rows);
    if (photoFile === f) { photoMeta = res; $('infoBtn').classList.toggle('warn', !!res.summary.location); }
    return res;
  }).catch(function () { return null; });
  return metaPromise;
}

// Names of people stored in the file (author, owner, people tagged in XMP/IPTC).
function metaPeople(rows) {
  var out = [];
  rows.forEach(function (r) {
    if (/(^|:)(Artist|CameraOwnerName|OwnerName|Creator|By-line|Author|XPAuthor|PersonInImage|Name|Credit|Copyright|Rights|Writer-Editor|Contact)$/i.test(r.name) && r.value && out.indexOf(r.value) < 0) out.push(r.value);
  });
  return out;
}
function metaLatLon(res) {
  var lat = gpsDecimal(res.rows, 'GPSLatitude', 'GPSLatitudeRef'), lon = gpsDecimal(res.rows, 'GPSLongitude', 'GPSLongitudeRef');
  return lat !== null && lon !== null ? [lat, lon] : null;
}
function metaRow(name) { return photoMeta && photoMeta.rows.filter(function (r) { return r.name === name; })[0]; }

function infoLine(icon, label, value, extra) {
  return '<div class="iline"><span class="ii">' + icon + '</span><div><small>' + label + '</small><div>' + value + '</div>' + (extra || '') + '</div></div>';
}
function showInfo() {
  var box = $('infoBody'), h = '';
  var size = original ? srcW(original) + ' × ' + srcH(original) : '';
  if (!photoFile) {
    h = '<p>This picture was made here (' + esc(photoKind.toLowerCase()) + '), so it has no metadata. ' + esc(size) + '</p>';
  } else if (!photoMeta) {
    h = '<p>Reading…</p>';
    if (metaPromise) metaPromise.then(function () { if ($('info').style.display === 'flex') showInfo(); });
  } else {
    var m = photoMeta, s = m.summary, ll = metaLatLon(m);
    h += '<div class="ihead"><b>' + esc(m.name || 'Photo') + '</b><br><small>' + esc(m.format) + ' · ' + kbText(m.size) + ' · ' + esc(size) + '</small></div>';
    if (ll) {
      var alt = metaRow('GPSAltitude');
      h += infoLine('📍', 'Location', ll[0].toFixed(6) + ', ' + ll[1].toFixed(6) + (alt ? ' · ' + esc(alt.value) + ' m' : ''),
        '<a href="https://maps.apple.com/?ll=' + ll[0].toFixed(6) + ',' + ll[1].toFixed(6) + '&q=Photo" target="_blank" rel="noopener">Show on map</a>');
    } else {
      h += infoLine('📍', 'Location', 'None', '<small class="dim">When a photo is chosen from the Photos library, iOS may leave its location out. Photos chosen from Files keep it.</small>');
    }
    h += infoLine('🕒', 'Date taken', s.date ? esc(s.date) : 'None');
    h += infoLine('📱', 'Device', s.device ? esc(s.device) + (s.lens ? '<br><small>' + esc(s.lens) + '</small>' : '') : 'None');
    h += infoLine('👤', 'Names', m.people.length ? m.people.map(esc).join('<br>') : 'None');
    if (s.software) h += infoLine('💻', 'Software', esc(s.software));
    if (s.ai) h += infoLine('🤖', 'AI / provenance', esc(s.ai));
    h += '<div class="ok">Saved copies contain none of this.</div>';
    if (m.rows.length) {
      var groups = {};
      m.rows.forEach(function (r) { (groups[r.group] = groups[r.group] || []).push(r); });
      h += '<div class="isec">All metadata (' + m.rows.length + ')</div>';
      Object.keys(groups).forEach(function (g) {
        h += '<details' + (g === 'GPS' ? ' open' : '') + '><summary>' + esc(g) + ' <span class="dim">' + groups[g].length + '</span></summary><table>';
        groups[g].forEach(function (r) { h += '<tr><td>' + esc(r.name) + '</td><td>' + esc(String(r.value).slice(0, 400)) + '</td></tr>'; });
        h += '</table></details>';
      });
    } else h += '<p class="dim">No metadata in this file.</p>';
  }
  box.innerHTML = h;
  show('info', true);
}
function kbText(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB'; }
$('infoClose').onclick = function () { show('info', false); };
$('info').onclick = function (e) { if (e.target === this) show('info', false); };
