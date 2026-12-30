// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: red; icon-glyph: newspaper;

// News Reader
// Latest news for the categories you choose, only from hand-picked sources
// (e.g. AI → AI Weekly, MIT Technology Review, DeepMind…). No aggregators,
// no clickbait sites. Add your own websites or Hacker News keywords per category.
//
// Run it in Scriptable to read or manage categories, or add it as a widget:
//   widget parameter = a category name (e.g. "ai"), or empty for all categories.

const VERSION = "1.0.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/news-reader.js"

const MAX_AGE_DAYS = 7         // ignore older articles
const PER_SOURCE_LIMIT = 6     // max articles per source, so big feeds don't drown small ones
const CACHE_MINUTES = 20       // how long a downloaded feed is reused

// ===== CATALOG START =====

const rss = (name, url) => ({ type: "rss", name, url })
const hn = (name, query, points) => ({ type: "hn", name, query, points })

// Built-in categories. Type one of these names (or an alias) when adding a category.
const CATALOG = {
  ai: [
    rss("AI Weekly", "https://aiweekly.co/issues.rss"),
    rss("MIT Tech Review · AI", "https://www.technologyreview.com/topic/artificial-intelligence/feed"),
    rss("Import AI", "https://importai.substack.com/feed"),
    rss("Google DeepMind", "https://deepmind.google/blog/rss.xml"),
    rss("OpenAI", "https://openai.com/news/rss.xml"),
    rss("Hugging Face", "https://huggingface.co/blog/feed.xml"),
    rss("Simon Willison", "https://simonwillison.net/atom/everything/"),
  ],
  technology: [
    rss("Ars Technica", "https://feeds.arstechnica.com/arstechnica/index"),
    rss("The Verge", "https://www.theverge.com/rss/index.xml"),
    rss("MIT Technology Review", "https://www.technologyreview.com/feed/"),
    rss("IEEE Spectrum", "https://spectrum.ieee.org/feeds/feed.rss"),
    rss("Wired", "https://www.wired.com/feed/rss"),
    hn("Hacker News", "", 300),
  ],
  programming: [
    hn("Hacker News", "", 200),
    rss("Lobsters", "https://lobste.rs/rss"),
    rss("The Pragmatic Engineer", "https://newsletter.pragmaticengineer.com/feed"),
    rss("GitHub Blog", "https://github.blog/feed/"),
    rss("Martin Fowler", "https://martinfowler.com/feed.atom"),
  ],
  python: [
    rss("Python Insider", "https://blog.python.org/rss.xml"),
    rss("Real Python", "https://realpython.com/atom.xml"),
    rss("PyCoder's Weekly", "https://pycoders.com/feed"),
    rss("Python Software Foundation", "https://pyfound.blogspot.com/feeds/posts/default"),
    hn("Hacker News", "python", 50),
  ],
  nature: [
    rss("Nature", "https://www.nature.com/nature.rss"),
    rss("Quanta Magazine", "https://www.quantamagazine.org/feed/"),
    rss("NASA Earth Observatory", "https://earthobservatory.nasa.gov/feeds/earth-observatory.rss"),
    rss("Mongabay", "https://news.mongabay.com/feed/"),
    rss("BBC Science & Environment", "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml"),
  ],
  animals: [
    rss("Mongabay", "https://news.mongabay.com/feed/"),
    rss("ScienceDaily · Animals", "https://www.sciencedaily.com/rss/plants_animals/animals.xml"),
    rss("ScienceDaily · Endangered Animals", "https://www.sciencedaily.com/rss/plants_animals/endangered_animals.xml"),
    rss("Smithsonian · Science & Nature", "https://www.smithsonianmag.com/rss/science-nature/"),
  ],
  science: [
    rss("Quanta Magazine", "https://www.quantamagazine.org/feed/"),
    rss("Nature", "https://www.nature.com/nature.rss"),
    rss("ScienceDaily", "https://www.sciencedaily.com/rss/top/science.xml"),
  ],
  space: [
    rss("NASA", "https://www.nasa.gov/news-release/feed/"),
    rss("SpaceNews", "https://spacenews.com/feed/"),
  ],
  security: [
    rss("Krebs on Security", "https://krebsonsecurity.com/feed/"),
    rss("Schneier on Security", "https://www.schneier.com/feed/atom/"),
    rss("The Hacker News", "https://feeds.feedburner.com/TheHackersNews"),
  ],
}

const ALIASES = {
  animal: "animals", wildlife: "animals", tech: "technology", "artificial intelligence": "ai",
  ml: "ai", "machine learning": "ai", coding: "programming", software: "programming",
  dev: "programming", cybersecurity: "security", infosec: "security", astronomy: "space",
  environment: "nature", climate: "nature",
}

function catalogFor(name) {
  const key = String(name).trim().toLowerCase()
  const k = CATALOG[key] ? key : ALIASES[key]
  return k ? CATALOG[k].map((s) => ({ ...s })) : null
}

// ===== CATALOG END =====

// ===== PARSER START =====

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–",
  rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", laquo: "«", raquo: "»", copy: "©", reg: "®", trade: "™",
}

function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return isFinite(n) ? String.fromCodePoint(n) : m
    }
    return ENTITIES[e.toLowerCase()] !== undefined ? ENTITIES[e.toLowerCase()] : m
  })
}

function stripCDATA(s) { return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1") }

function tagInner(block, name) {
  const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i")
  const m = block.match(re)
  return m ? stripCDATA(m[1]).trim() : ""
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"))
  return m ? decodeEntities(m[2] !== undefined ? m[2] : m[3]) : ""
}

function plainText(html) {
  // Feeds often entity-encode their HTML, so decode, strip tags, decode again.
  return decodeEntities(
    decodeEntities(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ").trim()
}

function shorten(s, n) { return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s }

function parseDate(s) {
  if (!s) return null
  let t = Date.parse(s)
  if (isNaN(t)) t = Date.parse(s.replace(/\s+(EST|EDT|CST|CDT|PST|PDT|MST|MDT)$/, (m, z) => " " + { EST: "-0500", EDT: "-0400", CST: "-0600", CDT: "-0500", PST: "-0800", PDT: "-0700", MST: "-0700", MDT: "-0600" }[z]))
  return isNaN(t) ? null : t
}

function findImage(block) {
  let m = block.match(/<media:(?:thumbnail|content)\b[^>]*>/i)
  if (m && attr(m[0], "url") && !/\.(mp4|mp3|webm)(\?|$)/i.test(attr(m[0], "url"))) return attr(m[0], "url")
  m = block.match(/<enclosure\b[^>]*type=["']image\/[^>]*>/i)
  if (m) return attr(m[0], "url")
  m = decodeEntities(stripCDATA(block)).match(/<img\b[^>]*\ssrc=["']([^"']+)["']/i)
  return m ? m[1] : ""
}

// Parse an RSS 2.0, RSS 1.0 (RDF) or Atom feed into articles.
function parseFeed(xml, sourceName, maxItems = 40) {
  const head = xml.slice(0, 3000)
  const isAtom = /<feed[\s>]/i.test(head) && !/<rss[\s>]/i.test(head)
  const re = isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi
  const out = []
  let m
  while ((m = re.exec(xml)) && out.length < maxItems) {
    const b = m[0]
    const title = plainText(tagInner(b, "title"))
    let link = ""
    if (isAtom) {
      const links = b.match(/<link\b[^>]*>/gi) || []
      const alt = links.find((l) => !/rel=/.test(l) || /rel=["']alternate["']/i.test(l)) || links[0]
      link = alt ? attr(alt, "href") : ""
    } else {
      link = decodeEntities(tagInner(b, "feedburner:origLink") || tagInner(b, "link"))
      if (!/^https?:/i.test(link)) {
        const g = b.match(/<guid\b[^>]*>([\s\S]*?)<\/guid>/i)
        if (g && /^https?:/i.test(stripCDATA(g[1]).trim())) link = decodeEntities(stripCDATA(g[1]).trim())
      }
    }
    const date = parseDate(tagInner(b, "pubDate") || tagInner(b, "published") || tagInner(b, "updated") || tagInner(b, "dc:date"))
    const summary = shorten(
      plainText(tagInner(b, "description") || tagInner(b, "summary") || tagInner(b, "content:encoded") || tagInner(b, "content"))
        .replace(/^[^,]{0,60}, Published online: [^;]*; doi:\S+\s*/i, ""), // journal boilerplate (Nature)
      220
    )
    if (title && /^https?:/i.test(link)) {
      out.push({ title, link: link.trim(), date, summary: summary === title ? "" : summary, image: findImage(b), source: sourceName })
    }
  }
  return out
}

// Turn Hacker News (Algolia API) results into articles.
function parseHN(json, sourceName) {
  return (json.hits || []).filter((h) => h.title).map((h) => ({
    title: h.title,
    link: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
    date: (h.created_at_i || 0) * 1000 || parseDate(h.created_at),
    summary: `${h.points} points · ${h.num_comments || 0} comments`,
    image: "",
    source: sourceName,
    discussion: `https://news.ycombinator.com/item?id=${h.objectID}`,
  }))
}

function hnURL(src, now) {
  const since = Math.floor(now / 1000) - MAX_AGE_DAYS * 86400
  if (!src.query) return `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40&numericFilters=points%3E%3D${src.points}`
  return `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(src.query)}&tags=story&hitsPerPage=30&numericFilters=points%3E%3D${src.points},created_at_i%3E${since}`
}

// Merge articles: drop old ones, de-duplicate, cap per source, newest first.
function mergeArticles(lists, now, perSource = PER_SOURCE_LIMIT) {
  const minDate = now - MAX_AGE_DAYS * 86400 * 1000
  const seen = new Set()
  const all = []
  for (const list of lists) {
    let n = 0
    const sorted = list.slice().sort((a, b) => (b.date || 0) - (a.date || 0))
    for (const a of sorted) {
      if (!a.date || a.date < minDate || a.date > now + 3600 * 1000) continue
      const key = "u:" + a.link.replace(/^https?:\/\/(www\.)?/, "").replace(/#.*$/, "").replace(/[?&](utm_[^&]*|ref|fbclid|gclid)=[^&]*/gi, "").replace(/\?$/, "").replace(/\/$/, "").toLowerCase()
      // \p{L} keeps non-Latin titles (Cyrillic, Greek, Arabic, CJK) from all matching ""
      const tkey = "t:" + a.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "").slice(0, 60)
      if (seen.has(key) || (tkey !== "t:" && seen.has(tkey))) continue
      seen.add(key); if (tkey !== "t:") seen.add(tkey)
      all.push(a)
      if (++n >= perSource) break
    }
  }
  return all.sort((a, b) => b.date - a.date)
}

// Find the RSS/Atom feed of a website from its HTML.
function discoverFeeds(html, baseURL) {
  const out = []
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    if (!/rel=["']?alternate/i.test(tag) || !/application\/(rss|atom)\+xml/i.test(tag)) continue
    const href = attr(tag, "href")
    if (href) out.push({ url: resolveURL(baseURL, href), title: attr(tag, "title") })
  }
  return out
}

function resolveURL(base, href) {
  if (/^https?:\/\//i.test(href)) return href
  const m = base.match(/^(https?:)\/\/([^/?#]+)([^?#]*)/i)
  if (!m) return href
  if (href.startsWith("//")) return m[1] + href
  if (href.startsWith("/")) return `${m[1]}//${m[2]}${href}`
  return `${m[1]}//${m[2]}${m[3].replace(/[^/]*$/, "")}${href}`
}

function timeAgo(t, now) {
  const s = Math.max(0, (now - t) / 1000)
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + "m"
  if (s < 86400) return Math.round(s / 3600) + "h"
  return Math.round(s / 86400) + "d"
}

// ===== PARSER END =====

// ---------- settings ----------

const SETTINGS_FILE = "News Reader settings.json"
const store = (() => { try { return FileManager.iCloud() } catch (e) { return FileManager.local() } })()
const settingsPath = store.joinPath(store.documentsDirectory(), SETTINGS_FILE)

function defaultSettings() {
  return { categories: ["ai", "technology", "programming", "python", "nature", "animals"].map((n) => ({ name: n, sources: catalogFor(n) })) }
}

async function loadSettings() {
  if (store.fileExists(settingsPath)) {
    if (store.isFileStoredIniCloud && store.isFileStoredIniCloud(settingsPath) && !store.isFileDownloaded(settingsPath)) {
      await store.downloadFileFromiCloud(settingsPath)
    }
    try {
      const saved = JSON.parse(store.readString(settingsPath))
      if (saved && Array.isArray(saved.categories)) return saved
    } catch (e) {}
    // Unreadable settings: keep a copy so the user's categories are not lost
    const backup = settingsPath.replace(/\.json$/, " (backup).json")
    try {
      if (store.fileExists(backup)) store.remove(backup)
      store.copy(settingsPath, backup)
    } catch (e) {}
  }
  const s = defaultSettings()
  saveSettings(s)
  return s
}

function saveSettings(s) { store.writeString(settingsPath, JSON.stringify(s, null, 2)) }

// ---------- fetching ----------

const cache = FileManager.local()
const cacheDir = cache.joinPath(cache.cacheDirectory(), "news-reader")
if (!cache.fileExists(cacheDir)) cache.createDirectory(cacheDir, true)

function cacheKey(src) {
  const s = src.type + ":" + (src.url || src.query + ":" + src.points)
  let h = 0
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0
  return cache.joinPath(cacheDir, "f" + (h >>> 0).toString(36) + ".json")
}

async function fetchSource(src, now) {
  const p = cacheKey(src)
  const fresh = cache.fileExists(p) && now - cache.modificationDate(p).getTime() < CACHE_MINUTES * 60 * 1000
  if (fresh) { try { return JSON.parse(cache.readString(p)) } catch (e) {} }
  try {
    const req = new Request(src.type === "hn" ? hnURL(src, now) : src.url)
    req.headers = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" }
    req.timeoutInterval = 15
    const body = src.type === "hn" ? await req.loadJSON() : await req.loadString()
    const status = req.response && req.response.statusCode
    // HTTP errors and block pages don't throw: keep the last good copy instead
    if (status !== 200) throw new Error("HTTP " + status)
    const items = src.type === "hn" ? parseHN(body, src.name) : parseFeed(body, src.name)
    if (!items.length && cache.fileExists(p)) throw new Error("empty feed")
    cache.writeString(p, JSON.stringify(items))
    return items
  } catch (e) {
    if (cache.fileExists(p)) { try { return JSON.parse(cache.readString(p)) } catch (e2) {} }
    return []
  }
}

async function fetchCategories(categories) {
  const now = Date.now()
  const result = {}
  await Promise.all(categories.map(async (c) => {
    const lists = await Promise.all(c.sources.map((s) => fetchSource(s, now)))
    result[c.name] = mergeArticles(lists, now)
  }))
  return result
}

// ---------- reading view ----------

function esc(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]))
}

function label(name) {
  return name.length <= 3 ? name.toUpperCase() : name.charAt(0).toUpperCase() + name.slice(1)
}

function buildPage(categories, byCat, startCat) {
  const now = Date.now()
  const chips = ["All", ...categories.map((c) => c.name)]
  const cards = []
  for (const c of categories) {
    for (const a of byCat[c.name] || []) {
      cards.push({ a, cats: [c.name] })
    }
  }
  // An article can be in two categories: show it once, tagged with both.
  const merged = []
  const index = {}
  for (const x of cards) {
    if (index[x.a.link] !== undefined) { merged[index[x.a.link]].cats.push(...x.cats); continue }
    index[x.a.link] = merged.length
    merged.push(x)
  }
  merged.sort((p, q) => q.a.date - p.a.date)

  const items = merged.map(({ a, cats }) => `
    <a class="card" href="${esc(a.link)}" data-cats="${esc(cats.join("|"))}">
      <div class="txt">
        <div class="meta">${esc(a.source)} · ${timeAgo(a.date, now)}</div>
        <div class="title">${esc(a.title)}</div>
        ${a.summary ? `<div class="sum">${esc(a.summary)}</div>` : ""}
      </div>
      ${a.image ? `<img loading="lazy" src="${esc(a.image)}" onerror="this.remove()">` : ""}
    </a>`).join("")

  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
:root { color-scheme: light dark; --line: rgba(128,128,128,.22); --dim: #8e8e93; --accent: #ff3b30; }
body { font: 16px -apple-system, system-ui, sans-serif; margin: 0; padding: 0 0 40px; }
header { position: sticky; top: 0; background: Canvas; padding: 14px 16px 8px; border-bottom: 1px solid var(--line); z-index: 2; }
h1 { font-size: 24px; margin: 0 0 10px; }
.chips { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 4px; }
.chip { flex: none; border: 1px solid var(--line); border-radius: 999px; padding: 6px 14px; font-size: 14px; background: transparent; color: inherit; }
.chip.on { background: var(--accent); border-color: var(--accent); color: #fff; }
.card { display: flex; gap: 12px; padding: 14px 16px; border-bottom: 1px solid var(--line); color: inherit; text-decoration: none; }
.card.hide { display: none; }
.txt { flex: 1; min-width: 0; }
.meta { font-size: 12px; color: var(--dim); margin-bottom: 3px; }
.title { font-weight: 600; line-height: 1.3; }
.sum { font-size: 14px; color: var(--dim); margin-top: 4px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.card img { width: 76px; height: 76px; object-fit: cover; border-radius: 10px; flex: none; background: var(--line); }
.empty { padding: 40px 16px; text-align: center; color: var(--dim); }
</style></head><body>
<header><h1>News</h1><div class="chips">${chips.map((c) => `<button class="chip" data-c="${esc(c)}">${esc(c === "All" ? c : label(c))}</button>`).join("")}</div></header>
<main>${items || ""}<div class="empty" id="empty" style="display:none">No recent articles in this category.</div></main>
<script>
function pick(c) {
  document.querySelectorAll('.chip').forEach(b => b.classList.toggle('on', b.dataset.c === c));
  let n = 0;
  document.querySelectorAll('.card').forEach(el => {
    const show = c === 'All' || el.dataset.cats.split('|').includes(c);
    el.classList.toggle('hide', !show); if (show) n++;
  });
  document.getElementById('empty').style.display = n ? 'none' : 'block';
  window.scrollTo(0, 0);
}
document.querySelectorAll('.chip').forEach(b => b.onclick = () => pick(b.dataset.c));
pick(${JSON.stringify(startCat && chips.includes(startCat) ? startCat : "All")});
</script></body></html>`
}

async function readNews(settings, startCat) {
  if (!settings.categories.length) return info("No categories", "Add a category first.")
  const byCat = await fetchCategories(settings.categories)
  const wv = new WebView()
  wv.shouldAllowRequest = (req) => {
    if (/^https?:\/\//i.test(req.url)) { Safari.openInApp(req.url, true); return false }
    return true
  }
  await wv.loadHTML(buildPage(settings.categories, byCat, startCat))
  await wv.present(true)
}

// ---------- managing categories ----------

async function choose(title, message, actions, cancel = "Back") {
  const a = new Alert()
  a.title = title
  if (message) a.message = message
  actions.forEach((x) => a.addAction(x))
  a.addCancelAction(cancel)
  return await a.presentSheet()
}

async function ask(title, message, placeholder, value = "") {
  const a = new Alert()
  a.title = title
  if (message) a.message = message
  a.addTextField(placeholder, value)
  a.addAction("OK")
  a.addCancelAction("Cancel")
  if ((await a.present()) !== 0) return null
  return a.textFieldValue(0).trim()
}

async function info(title, message) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction("OK")
  await a.present()
}

async function findFeed(siteURL) {
  let url = siteURL.trim()
  if (!/^https?:\/\//i.test(url)) url = "https://" + url
  const get = async (u) => {
    const r = new Request(u)
    r.headers = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" }
    r.timeoutInterval = 15
    const body = await r.loadString()
    return { body, status: r.response && r.response.statusCode }
  }
  const page = await get(url)
  if (/<(rss|feed|rdf:RDF)[\s>]/i.test(page.body.slice(0, 2000))) return { url, title: plainText(tagInner(page.body, "title")) }
  const found = discoverFeeds(page.body, url)
  if (found.length) return found[0]
  for (const path of ["/feed", "/rss", "/feed.xml", "/rss.xml", "/atom.xml", "/index.xml", "/feed/"]) {
    const u = resolveURL(url, path)
    try {
      const r = await get(u)
      if (r.status === 200 && /<(rss|feed|rdf:RDF)[\s>]/i.test(r.body.slice(0, 2000))) return { url: u, title: plainText(tagInner(r.body, "title")) }
    } catch (e) {}
  }
  return null
}

async function addWebsite(cat, settings) {
  const site = await ask("Add a website", "Paste the site address, e.g. aiweekly.co. Its RSS feed is found automatically.", "https://…")
  if (!site) return
  const feed = await findFeed(site)
  if (!feed) return info("No feed found", "This site doesn't publish an RSS or Atom feed.")
  const items = parseFeed((await new Request(feed.url).loadString()), feed.title || site)
  const name = await ask("Source name", `${items.length} recent articles found.`, "Name", feed.title || site)
  if (name === null) return
  cat.sources.push(rss(name || site, feed.url))
  saveSettings(settings)
  await info("Added", `${name || site} → ${cat.name}`)
}

async function addHN(cat, settings) {
  const q = await ask("Hacker News keyword", "Only stories with at least 100 points (well received by readers) are shown.", "e.g. rust", cat.name)
  if (!q) return
  cat.sources.push(hn(`Hacker News · ${q}`, q, 100))
  saveSettings(settings)
}

async function editCategory(cat, settings) {
  while (true) {
    const list = cat.sources.map((s) => "• " + s.name).join("\n") || "No sources yet."
    const pick = await choose(cat.name, list, ["Add a website", "Add a Hacker News keyword", "Remove a source", "Delete this category"])
    if (pick === 0) await addWebsite(cat, settings)
    else if (pick === 1) await addHN(cat, settings)
    else if (pick === 2 && cat.sources.length) {
      const i = await choose("Remove which source?", "", cat.sources.map((s) => s.name), "Cancel")
      if (i >= 0) { cat.sources.splice(i, 1); saveSettings(settings) }
    } else if (pick === 3) {
      settings.categories = settings.categories.filter((c) => c !== cat)
      saveSettings(settings)
      return
    } else if (pick < 0) return
  }
}

async function addCategory(settings) {
  const name = await ask(
    "New category",
    "Built-in: " + Object.keys(CATALOG).join(", ") + ".\nAny other name: you choose the websites.",
    "e.g. space"
  )
  if (!name) return
  if (settings.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) return info("Already added", name)
  const cat = { name: name.toLowerCase(), sources: catalogFor(name) || [] }
  settings.categories.push(cat)
  saveSettings(settings)
  if (!cat.sources.length) await editCategory(cat, settings)
}

async function manage(settings) {
  while (true) {
    const pick = await choose("Categories", "", [...settings.categories.map((c) => `${c.name} (${c.sources.length} sources)`), "+ Add category", "Reset to defaults"])
    if (pick < 0) return
    if (pick < settings.categories.length) await editCategory(settings.categories[pick], settings)
    else if (pick === settings.categories.length) await addCategory(settings)
    else {
      const d = defaultSettings()
      settings.categories = d.categories
      saveSettings(settings)
    }
  }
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
  if (status !== 200 || !code.includes("News Reader")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

// ---------- widget ----------

function buildWidget(articles, title, family) {
  const w = new ListWidget()
  const now = Date.now()
  w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#1c1c1e"))
  w.setPadding(12, 14, 10, 14)
  w.refreshAfterDate = new Date(now + 30 * 60 * 1000)
  w.url = URLScheme.forRunningScript() + "?from=widget&cat=" + encodeURIComponent(title === "News" ? "" : title)

  const head = w.addText(title.toUpperCase())
  head.font = Font.heavySystemFont(11)
  head.textColor = new Color("#ff3b30")
  w.addSpacer(6)

  const max = family === "small" ? 3 : family === "medium" ? 3 : 7
  const dim = Color.dynamic(new Color("#8e8e93"), new Color("#8e8e93"))
  const text = Color.dynamic(new Color("#1c1c1e"), new Color("#f2f2f7"))
  if (!articles.length) {
    const t = w.addText("No recent articles.")
    t.font = Font.systemFont(12)
    t.textColor = dim
  }
  for (const a of articles.slice(0, max)) {
    const s = w.addStack()
    s.layoutVertically()
    if (family !== "small") s.url = a.link
    const meta = s.addText(`${a.source} · ${timeAgo(a.date, now)}`)
    meta.font = Font.systemFont(9)
    meta.textColor = dim
    meta.lineLimit = 1
    const t = s.addText(a.title)
    t.font = Font.semiboldSystemFont(family === "small" ? 11 : 13)
    t.textColor = text
    t.lineLimit = family === "large" ? 2 : 2
    w.addSpacer(family === "small" ? 4 : 6)
  }
  w.addSpacer()
  return w
}

// ---------- main ----------

async function main() {
  const settings = await loadSettings()

  if (config.runsInWidget) {
    const wanted = (args.widgetParameter || "").trim().toLowerCase()
    const cats = wanted ? settings.categories.filter((c) => c.name.toLowerCase() === wanted) : settings.categories
    if (wanted && !cats.length) {
      const w = new ListWidget()
      w.addText(`No category "${wanted}". Add it in News Reader.`).font = Font.systemFont(12)
      Script.setWidget(w)
      return
    }
    const byCat = await fetchCategories(cats)
    const articles = mergeArticles(cats.map((c) => byCat[c.name]), Date.now(), 999)
    Script.setWidget(buildWidget(articles, wanted || "News", config.widgetFamily || "large"))
    return
  }

  const q = args.queryParameters || {}
  if (q.from === "widget") return readNews(settings, q.cat || "All")

  while (true) {
    const pick = await choose(`News Reader ${VERSION}`, "", ["Read news", "Manage categories", "Check for updates"], "Close")
    if (pick === 0) await readNews(settings)
    else if (pick === 1) await manage(settings)
    else if (pick === 2) await update()
    else return
  }
}

try {
  await main()
} catch (e) {
  if (config.runsInWidget) {
    const w = new ListWidget()
    w.addText("News Reader: " + e.message).font = Font.systemFont(11)
    Script.setWidget(w)
  } else {
    await info("Error", String(e && e.message ? e.message : e))
  }
} finally {
  Script.complete()
}
