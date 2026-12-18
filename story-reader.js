// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: book-open;

// Story Reader
// English short stories for your level (A1–C2), each about 5–10 minutes long.
// Tap "✓ Read" and that story never comes back. Tap any word to see its meaning.
// Stories are public-domain classics (Project Gutenberg), graded by difficulty;
// see tools/build-stories.py.

const VERSION = "1.0.0"

const REPO = "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/"
const UPDATE_URL = REPO + "story-reader.js"

// Language for word translations (ISO code, e.g. "tr", "de"). Empty = definitions only.
const TRANSLATE_TO = "tr"

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]

// ===== PAGE START =====

const PAGE_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
:root { color-scheme: light dark; --bg: #fbf8f2; --fg: #1d1b18; --dim: #8a847a; --line: rgba(128,128,128,.25); --accent: #0f9d8a; --card: #fff; }
@media (prefers-color-scheme: dark) { :root { --bg: #16151a; --fg: #ece8e1; --dim: #8e8a84; --card: #232229; } }
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 17px -apple-system, system-ui, sans-serif; }
header { position: sticky; top: 0; z-index: 3; background: var(--bg); border-bottom: 1px solid var(--line); padding: calc(10px + env(safe-area-inset-top)) 14px 10px; display: flex; gap: 8px; align-items: center; }
.levels { display: flex; gap: 6px; flex: 1; overflow-x: auto; scrollbar-width: none; }
.lv, .fs { font: 600 14px -apple-system, sans-serif; border: 1px solid var(--line); background: transparent; color: var(--fg); border-radius: 999px; padding: 6px 11px; flex: none; }
.lv.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.fs { padding: 6px 10px; }
article { max-width: 680px; margin: 0 auto; padding: 22px 22px 130px; font-family: "New York", "Iowan Old Style", Georgia, serif; line-height: 1.6; -webkit-user-select: text; user-select: text; }
.meta { font: 13px -apple-system, sans-serif; color: var(--dim); display: flex; flex-wrap: wrap; gap: 6px 12px; }
.badge { background: var(--accent); color: #fff; border-radius: 6px; padding: 1px 7px; font-weight: 700; }
h1 { font-size: 1.6em; line-height: 1.2; margin: 14px 0 4px; }
.author { color: var(--dim); font-style: italic; margin-bottom: 4px; }
.credit { color: var(--dim); font-size: .8em; margin-bottom: 8px; }
h3 { font-size: 1.15em; margin: 1.6em 0 .4em; }
p { margin: 0 0 1em; }
.sep { text-align: center; color: var(--dim); letter-spacing: .5em; }
.source { font: 12px -apple-system, sans-serif; color: var(--dim); margin-top: 28px; }
.source a { color: var(--dim); }
footer { position: fixed; left: 0; right: 0; bottom: 0; z-index: 3; display: flex; gap: 10px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom)); background: var(--bg); border-top: 1px solid var(--line); }
footer button { flex: 1; font: 600 16px -apple-system, sans-serif; border-radius: 12px; padding: 13px; border: 1px solid var(--line); background: transparent; color: var(--fg); }
footer button.read { flex: 2; background: var(--accent); border-color: var(--accent); color: #fff; }
.center { text-align: center; padding: 60px 10px; font-family: -apple-system, sans-serif; }
.center button { font: 600 16px -apple-system, sans-serif; border-radius: 12px; padding: 12px 18px; margin: 6px; border: 0; background: var(--accent); color: #fff; }
.center button.alt { background: transparent; color: var(--fg); border: 1px solid var(--line); }
#sheet { position: fixed; left: 0; right: 0; bottom: 0; z-index: 5; background: var(--card); border-radius: 18px 18px 0 0; box-shadow: 0 -6px 30px rgba(0,0,0,.25); padding: 18px 20px calc(20px + env(safe-area-inset-bottom)); transform: translateY(110%); transition: transform .2s; font-family: -apple-system, sans-serif; max-height: 60vh; overflow-y: auto; }
#sheet.on { transform: none; }
#sheet .w { font-size: 24px; font-weight: 700; }
#sheet .ph { color: var(--dim); margin-left: 8px; font-size: 15px; }
#sheet .tr { font-size: 19px; color: var(--accent); font-weight: 600; margin: 6px 0 10px; }
#sheet .pos { font-size: 12px; text-transform: uppercase; color: var(--dim); margin-top: 10px; letter-spacing: .05em; }
#sheet .def { font-size: 15px; margin: 3px 0; line-height: 1.4; }
#sheet .ex { font-size: 14px; color: var(--dim); font-style: italic; }
#veil { position: fixed; inset: 0; z-index: 4; display: none; }
</style></head><body>
<header><div class="levels" id="levels"></div><button class="fs" id="smaller">A−</button><button class="fs" id="bigger">A+</button></header>
<article id="story"><div class="center">Loading…</div></article>
<footer id="foot" style="display:none"><button id="skip">Skip</button><button class="read" id="read">✓ Read</button></footer>
<div id="veil"></div><div id="sheet"></div>
<script>
var state = { level: 'B1', font: 19, story: null, translateTo: '' };
var waiter = null, queue = [];
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

// ---- talking to Scriptable ----
function send(a) { if (waiter) { var w = waiter; waiter = null; w(a); } else queue.push(a); }
function waitForAction(cb) { if (queue.length) cb(queue.shift()); else waiter = cb; }

function renderLevels() {
  $('levels').innerHTML = ${JSON.stringify(LEVELS)}.map(function (l) {
    return '<button class="lv' + (l === state.level ? ' on' : '') + '" data-l="' + l + '">' + l + '</button>';
  }).join('');
  document.querySelectorAll('.lv').forEach(function (b) {
    b.onclick = function () { if (b.dataset.l !== state.level) { state.level = b.dataset.l; renderLevels(); $('story').innerHTML = '<div class="center">Loading…</div>'; send({ type: 'level', level: state.level }); } };
  });
}
function applyFont() { $('story').style.fontSize = state.font + 'px'; }
$('smaller').onclick = function () { state.font = Math.max(14, state.font - 1); applyFont(); send({ type: 'font', size: state.font }); };
$('bigger').onclick = function () { state.font = Math.min(30, state.font + 1); applyFont(); send({ type: 'font', size: state.font }); };
$('read').onclick = function () { if (state.story) { $('foot').style.display = 'none'; send({ type: 'read', id: state.story.id }); } };
$('skip').onclick = function () { if (state.story) { $('foot').style.display = 'none'; send({ type: 'skip', id: state.story.id }); } };

function showStory(d) {
  state.level = d.level; state.font = d.font || state.font; state.translateTo = d.translateTo || '';
  renderLevels(); applyFont(); closeSheet(); window.scrollTo(0, 0);
  if (d.error) { state.story = null; $('foot').style.display = 'none'; $('story').innerHTML = '<div class="center">' + esc(d.error) + '<br><br><button onclick="send({type:\\'level\\',level:state.level})">Try again</button></div>'; return; }
  if (d.done) {
    state.story = null; $('foot').style.display = 'none';
    var next = d.nextLevel ? '<button onclick="send({type:\\'level\\',level:\\'' + d.nextLevel + '\\'})">Go to ' + d.nextLevel + '</button>' : '';
    $('story').innerHTML = '<div class="center"><div style="font-size:44px">🎉</div><h2>You have read all ' + d.total + ' ' + d.level + ' stories.</h2>' + next +
      '<button class="alt" onclick="send({type:\\'reset\\',level:state.level})">Read ' + d.level + ' again</button></div>';
    return;
  }
  var s = d.story; state.story = s;
  var html = '<div class="meta"><span class="badge">' + esc(s.level) + '</span><span>' + s.minutes + ' min</span><span>' + s.words + ' words</span><span>' + d.readCount + ' / ' + d.total + ' read</span></div>' +
    '<h1>' + esc(s.title) + '</h1><div class="author">' + esc(s.author) + '</div>' + (s.credit ? '<div class="credit">' + esc(s.credit) + '</div>' : '');
  s.paragraphs.forEach(function (p) {
    if (p.indexOf('## ') === 0) html += '<h3>' + esc(p.slice(3)) + '</h3>';
    else if (p === '* * *') html += '<p class="sep">* * *</p>';
    else html += '<p>' + esc(p) + '</p>';
  });
  html += '<div class="source">Public domain · <a href="' + esc(s.source) + '">Project Gutenberg</a></div>';
  $('story').innerHTML = html;
  $('foot').style.display = 'flex';
}

// ---- tap a word for its meaning ----
function wordAt(x, y) {
  var r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
  if (!r || r.startContainer.nodeType !== 3) return null;
  var node = r.startContainer, t = node.textContent, i = r.startOffset, a = i, b = i;
  var isL = function (ch) { return /[A-Za-z\\u00C0-\\u024F'’-]/.test(ch); };
  while (a > 0 && isL(t[a - 1])) a--;
  while (b < t.length && isL(t[b])) b++;
  var w = t.slice(a, b).replace(/^['’-]+|['’-]+$/g, '');
  if (!/[A-Za-z]/.test(w)) return null;
  var off = t.slice(a, b).indexOf(w);
  var range = document.createRange(); range.setStart(node, a + off); range.setEnd(node, a + off + w.length);
  return { word: w, range: range };
}
function closeSheet() { $('sheet').classList.remove('on'); $('veil').style.display = 'none'; var s = window.getSelection(); if (s) s.removeAllRanges(); }
$('veil').onclick = closeSheet;
$('story').addEventListener('click', function (e) {
  if (e.target.closest('a, button')) return;
  var hit = wordAt(e.clientX, e.clientY);
  if (!hit) return;
  var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(hit.range);
  lookup(hit.word);
});
function lookup(word) {
  var w = word.replace(/’/g, "'"), lower = w.toLowerCase();
  var sheet = $('sheet');
  sheet.innerHTML = '<div class="w">' + esc(w) + '</div><div class="def" style="color:var(--dim)">Looking up…</div>';
  sheet.classList.add('on'); $('veil').style.display = 'block';
  var defs = fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(lower.replace(/'s$/, '')))
    .then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  var tr = state.translateTo ? fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + state.translateTo + '&dt=t&q=' + encodeURIComponent(lower))
    .then(function (r) { return r.json(); }).then(function (j) { return j && j[0] ? j[0].map(function (x) { return x[0]; }).join('') : ''; }).catch(function () { return ''; }) : Promise.resolve('');
  Promise.all([defs, tr]).then(function (res) {
    var d = res[0], t = res[1], e = Array.isArray(d) && d[0] ? d[0] : null;
    var ph = e && (e.phonetic || (e.phonetics || []).map(function (p) { return p.text; }).filter(Boolean)[0]) || '';
    var html = '<div><span class="w">' + esc(e ? e.word : w) + '</span>' + (ph ? '<span class="ph">' + esc(ph) + '</span>' : '') + '</div>';
    if (t && t.toLowerCase() !== lower) html += '<div class="tr">' + esc(t) + '</div>';
    if (e) {
      e.meanings.slice(0, 3).forEach(function (m) {
        html += '<div class="pos">' + esc(m.partOfSpeech) + '</div>';
        m.definitions.slice(0, 2).forEach(function (df) {
          html += '<div class="def">• ' + esc(df.definition) + '</div>' + (df.example ? '<div class="ex">“' + esc(df.example) + '”</div>' : '');
        });
      });
    } else if (!t) html += '<div class="def" style="color:var(--dim)">No definition found (it may be a name or an old spelling).</div>';
    sheet.innerHTML = html;
  });
}
renderLevels();
</script></body></html>`

// ===== PAGE END =====

// ---------- settings ----------

const store = (() => { try { return FileManager.iCloud() } catch (e) { return FileManager.local() } })()
const settingsPath = store.joinPath(store.documentsDirectory(), "Story Reader settings.json")

async function loadSettings() {
  let s = {}
  if (store.fileExists(settingsPath)) {
    try {
      if (!store.isFileDownloaded(settingsPath)) await store.downloadFileFromiCloud(settingsPath)
      s = JSON.parse(store.readString(settingsPath))
    } catch (e) {}
  }
  return { level: s.level || null, font: s.font || 19, read: s.read || {} }
}

function saveSettings(s) { store.writeString(settingsPath, JSON.stringify(s)) }

// ---------- stories ----------

const cache = FileManager.local()
const cacheDir = cache.joinPath(cache.cacheDirectory(), "story-reader")
if (!cache.fileExists(cacheDir)) cache.createDirectory(cacheDir, true)
const loaded = {}

async function storiesFor(level) {
  if (loaded[level]) return loaded[level]
  const path = cache.joinPath(cacheDir, level.toLowerCase() + ".json")
  const fresh = cache.fileExists(path) && Date.now() - cache.modificationDate(path).getTime() < 7 * 86400 * 1000
  if (!fresh) {
    try {
      const req = new Request(REPO + "stories/" + level.toLowerCase() + ".json")
      req.timeoutInterval = 30
      const text = await req.loadString()
      if (req.response.statusCode === 200 && text.trim().startsWith("[")) cache.writeString(path, text)
    } catch (e) {}
  }
  if (!cache.fileExists(path)) throw new Error("Could not download the stories. Check your internet connection.")
  loaded[level] = JSON.parse(cache.readString(path))
  return loaded[level]
}

async function nextPayload(settings, skipped) {
  const level = settings.level
  const base = { level, font: settings.font, translateTo: TRANSLATE_TO }
  let stories
  try { stories = await storiesFor(level) } catch (e) { return { ...base, error: e.message } }
  const unread = stories.filter((s) => !settings.read[s.id])
  const readCount = stories.length - unread.length
  if (!unread.length) {
    const i = LEVELS.indexOf(level)
    return { ...base, done: true, total: stories.length, nextLevel: LEVELS[i + 1] || null }
  }
  let pool = unread.filter((s) => !skipped.has(s.id))
  if (!pool.length) { skipped.clear(); pool = unread }
  const story = pool[Math.floor(Math.random() * pool.length)]
  return { ...base, story, readCount, total: stories.length }
}

// ---------- reader ----------

async function chooseLevel() {
  const a = new Alert()
  a.title = "Choose your level"
  a.message = "A1–A2 beginner · B1–B2 intermediate · C1–C2 advanced. You can change it any time at the top of the reader."
  LEVELS.forEach((l) => a.addAction(l))
  a.addCancelAction("Cancel")
  const i = await a.presentSheet()
  return i >= 0 ? LEVELS[i] : null
}

async function read(settings) {
  const wv = new WebView()
  wv.shouldAllowRequest = (req) => {
    if (/^https?:\/\//i.test(req.url)) { Safari.openInApp(req.url, true); return false }
    return true
  }
  await wv.loadHTML(PAGE_HTML)

  let open = true
  const closed = wv.present(true).then(() => { open = false })
  const skipped = new Set()
  const show = async () => wv.evaluateJavaScript(`showStory(${JSON.stringify(await nextPayload(settings, skipped))})`)
  await show()

  while (open) {
    const act = await Promise.race([wv.evaluateJavaScript("waitForAction(completion)", true), closed.then(() => null)])
    if (!act || !open) break
    if (act.type === "read") {
      settings.read[act.id] = Date.now()
      saveSettings(settings)
      await show()
    } else if (act.type === "skip") {
      skipped.add(act.id)
      await show()
    } else if (act.type === "level" && LEVELS.includes(act.level)) {
      settings.level = act.level
      skipped.clear()
      saveSettings(settings)
      await show()
    } else if (act.type === "reset") {
      const ids = new Set((await storiesFor(act.level)).map((s) => s.id))
      for (const id of Object.keys(settings.read)) if (ids.has(id)) delete settings.read[id]
      saveSettings(settings)
      await show()
    } else if (act.type === "font") {
      settings.font = act.size
      saveSettings(settings)
    }
  }
}

// ---------- app ----------

async function info(title, message) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction("OK")
  await a.present()
}

async function update() {
  const req = new Request(UPDATE_URL)
  const code = await req.loadString()
  const status = req.response && req.response.statusCode
  if (status !== 200 || !code.includes("Story Reader")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (remote === VERSION) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

async function main() {
  const settings = await loadSettings()
  if (!settings.level) {
    const level = await chooseLevel()
    if (!level) return
    settings.level = level
    saveSettings(settings)
    return read(settings)
  }
  const a = new Alert()
  a.title = `Story Reader ${VERSION}`
  a.message = `Level ${settings.level} · ${Object.keys(settings.read).length} stories read`
  a.addAction("Read a story")
  a.addAction("Change level")
  a.addAction("Check for updates")
  a.addCancelAction("Close")
  const pick = await a.presentSheet()
  if (pick === 0) await read(settings)
  else if (pick === 1) {
    const level = await chooseLevel()
    if (level) { settings.level = level; saveSettings(settings); await read(settings) }
  } else if (pick === 2) await update()
}

try {
  await main()
} catch (e) {
  await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
