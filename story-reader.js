// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: book-open;

// Story Reader
// English short stories for your level (A1–C2), each about 5–10 minutes long.
// Tap "✓ Read" and that story never comes back. Tap any word to see its meaning.
// Add it as a Home Screen widget to see today's story and your progress;
// tapping the widget opens that story.
// Stories are public-domain classics (Project Gutenberg), graded by difficulty;
// see tools/build-stories.py.

const VERSION = "1.1.1"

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
      s = JSON.parse(store.readString(settingsPath)) || {}
    } catch (e) {
      // Starting over here would overwrite the list of stories already read
      throw new Error("Could not read “Story Reader settings.json” (offline, or the file is damaged). Nothing was changed; try again when online.")
    }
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

// "Today's story": the same unread story all day (until it is read), so the
// widget and the reader agree on it.
function todaysStory(unread) {
  const sorted = [...unread].sort((a, b) => (a.id < b.id ? -1 : 1))
  const d = new Date()
  const day = Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000)
  return sorted[day % sorted.length]
}

async function nextPayload(settings, skipped, wantedId) {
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
  const story = (wantedId && unread.find((s) => s.id === wantedId)) || pool[Math.floor(Math.random() * pool.length)]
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

async function read(settings, firstId) {
  const wv = new WebView()
  wv.shouldAllowRequest = (req) => {
    if (/^https?:\/\//i.test(req.url)) { Safari.openInApp(req.url, true); return false }
    return true
  }
  await wv.loadHTML(PAGE_HTML)

  let open = true
  const closed = wv.present(true).then(() => { open = false })
  const skipped = new Set()
  let wanted = firstId
  const show = async () => {
    const payload = await nextPayload(settings, skipped, wanted)
    wanted = null
    await wv.evaluateJavaScript(`showStory(${JSON.stringify(payload)})`)
  }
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


// ---------- widget ----------

const W = { bg: new Color("#fbf8f2"), bgDark: new Color("#1b1a20"), fg: new Color("#1d1b18"), fgDark: new Color("#ece8e1"), dim: new Color("#8a847a"), accent: new Color("#0f9d8a") }

async function widgetData(settings) {
  if (!settings.level) return { needsLevel: true }
  let stories
  try { stories = await storiesFor(settings.level) } catch (e) { return { error: "Open Story Reader once while online." } }
  const unread = stories.filter((s) => !settings.read[s.id])
  return { level: settings.level, total: stories.length, readCount: stories.length - unread.length, story: unread.length ? todaysStory(unread) : null }
}

function excerpt(story, max) {
  const p = story.paragraphs.find((x) => !x.startsWith("## ") && x.length > 40) || story.paragraphs[0] || ""
  return p.length > max ? p.slice(0, max).replace(/\s+\S*$/, "") + "…" : p
}

function buildWidget(d, family) {
  const w = new ListWidget()
  const base = URLScheme.forRunningScript()
  w.url = d.story ? `${base}?story=${d.story.id}` : base
  const tomorrow = new Date(); tomorrow.setHours(24, 1, 0, 0)
  w.refreshAfterDate = tomorrow

  if (family && family.startsWith("accessory")) {
    if (family === "accessoryInline") w.addText(d.story ? `📖 ${d.level} · ${d.story.title}` : "📖 Story Reader")
    else if (family === "accessoryCircular") {
      const t = w.addText(d.level || "📖"); t.font = Font.boldSystemFont(16); t.centerAlignText()
      if (d.total) { const p = w.addText(`${d.readCount}/${d.total}`); p.font = Font.systemFont(10); p.centerAlignText() }
    } else {
      const h = w.addText(d.level ? `📖 ${d.level} · ${d.readCount}/${d.total} read` : "📖 Story Reader"); h.font = Font.semiboldSystemFont(12)
      if (d.story) { const t = w.addText(d.story.title); t.font = Font.boldSystemFont(14); t.lineLimit = 2 }
    }
    return w
  }

  w.backgroundColor = Color.dynamic(W.bg, W.bgDark)
  const fg = Color.dynamic(W.fg, W.fgDark)
  const small = family === "small"
  w.setPadding(14, 14, 14, 14)

  const top = w.addStack(); top.centerAlignContent()
  if (d.level) {
    const b = top.addStack(); b.backgroundColor = W.accent; b.cornerRadius = 5; b.setPadding(1, 6, 1, 6)
    const bt = b.addText(d.level); bt.font = Font.boldSystemFont(12); bt.textColor = Color.white()
    top.addSpacer(6)
  }
  const head = top.addText(d.total ? `${d.readCount} / ${d.total} read` : "Story Reader")
  head.font = Font.mediumSystemFont(12); head.textColor = W.dim
  w.addSpacer(small ? 6 : 8)

  const say = (text, font, color, lines) => { const t = w.addText(text); t.font = font; t.textColor = color; if (lines) t.lineLimit = lines; return t }
  if (d.needsLevel) say("Tap to choose your level and start reading.", Font.semiboldSystemFont(15), fg, 4)
  else if (d.error) say(d.error, Font.systemFont(13), fg, 4)
  else if (!d.story) say(`🎉 All ${d.level} stories read. Tap to go on.`, Font.semiboldSystemFont(15), fg, 4)
  else {
    say("TODAY'S STORY", Font.semiboldSystemFont(10), W.accent)
    w.addSpacer(2)
    say(d.story.title, new Font("Georgia-Bold", small ? 16 : 18), fg, small ? 3 : 2)
    say(`${d.story.author} · ${d.story.minutes} min`, Font.systemFont(12), W.dim, 1)
    if (!small) {
      w.addSpacer(6)
      say(excerpt(d.story, family === "large" ? 520 : 130), new Font("Georgia", family === "large" ? 14 : 13), fg, family === "large" ? 14 : 3)
    }
    if (d.total && family === "large") {
      w.addSpacer(10)
      const fill = Math.max(0, Math.min(1, d.readCount / d.total))
      const img = new DrawContext(); img.size = new Size(300, 6); img.opaque = false; img.respectScreenScale = true
      const round = (r, c) => { const p = new Path(); p.addRoundedRect(r, 3, 3); img.addPath(p); img.setFillColor(c); img.fillPath() }
      round(new Rect(0, 0, 300, 6), new Color("#8a847a", 0.25))
      if (fill > 0) round(new Rect(0, 0, Math.max(6, 300 * fill), 6), W.accent)
      const bar = w.addImage(img.getImage()); bar.imageSize = new Size(300, 6); bar.resizable = true
    }
  }
  w.addSpacer()
  return w
}

// ---------- app ----------

async function info(title, message) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction("OK")
  await a.present()
}

// "1.10.0" > "1.9.0"; also rejects a cut-off download (no Script.complete() at the end)
function isNewerVersion(remote, local, code) {
  if (!/Script\.complete\(\)\s*\}\s*$/.test(code)) return false
  const a = String(remote).split(".").map((n) => parseInt(n, 10) || 0)
  const b = String(local).split(".").map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0)
  }
  return false
}

async function update() {
  const req = new Request(UPDATE_URL)
  const code = await req.loadString()
  const status = req.response && req.response.statusCode
  if (status !== 200 || !code.includes("Story Reader")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

async function main() {
  const settings = await loadSettings()
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(await widgetData(settings), config.widgetFamily || "medium"))
    return
  }
  if (!settings.level) {
    const level = await chooseLevel()
    if (!level) return
    settings.level = level
    saveSettings(settings)
    return read(settings)
  }
  const q = args.queryParameters || {}
  if (q.story) return read(settings, q.story)
  const a = new Alert()
  a.title = `Story Reader ${VERSION}`
  a.message = `Level ${settings.level} · ${Object.keys(settings.read).length} stories read`
  a.addAction("Read today's story")
  a.addAction("Change level")
  a.addAction("Preview widget")
  a.addAction("Check for updates")
  a.addCancelAction("Close")
  const pick = await a.presentSheet()
  if (pick === 0) {
    const d = await widgetData(settings)
    await read(settings, d.story ? d.story.id : null)
  } else if (pick === 1) {
    const level = await chooseLevel()
    if (level) { settings.level = level; saveSettings(settings); await read(settings) }
  } else if (pick === 2) await buildWidget(await widgetData(settings), "medium").presentMedium()
  else if (pick === 3) await update()
}

try {
  await main()
} catch (e) {
  if (config.runsInWidget) {
    const w = new ListWidget()
    w.addText("Story Reader: " + (e.message || e)).font = Font.systemFont(12)
    Script.setWidget(w)
  } else await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
