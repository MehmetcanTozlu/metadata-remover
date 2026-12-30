// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: purple; icon-glyph: link;

// Link Cleaner
// Removes tracking parameters (utm_*, fbclid, gclid, igsh, si, …) from links,
// unwraps redirect links (google.com/url, l.facebook.com, …) and, optionally,
// expands short links (t.co, bit.ly, …) before cleaning them.
// Input: share sheet (URLs or text), Shortcuts, or the clipboard.
// The cleaned link is copied to the clipboard.

const VERSION = "1.0.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/link-cleaner.js"

// Expanding a short link contacts the link service (e.g. bit.ly) once.
const EXPAND_SHORT_LINKS = true

// ===== CLEANER START =====

// Removed from every link.
const GLOBAL_PARAMS = [
  "fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "yclid", "twclid", "ttclid",
  "li_fat_id", "mc_cid", "mc_eid", "igshid", "igsh", "_hsenc", "_hsmi", "__hssc", "__hstc", "__hsfp",
  "hsctatracking", "mkt_tok", "srsltid", "ref_src", "ref_url", "spm", "scm", "_branch_match_id",
  "_branch_referrer", "epik", "s_cid", "cmpid", "ncid", "ocid", "sr_share", "wt.mc_id", "wt_mc",
  "at_medium", "at_campaign", "at_custom1", "at_custom2", "at_custom3", "at_custom4", "vero_id",
  "rb_clickid", "sccid", "irclickid", "irgwc", "awc", "ranmid", "raneaid", "ransiteid", "zanpid",
  "_ga", "_gl", "oly_anon_id", "oly_enc_id", "rtid", "share_id", "si_source", "trk_source",
]
const GLOBAL_PREFIXES = ["utm_", "pk_", "mtm_", "hsa_", "ga_", "itm_", "vero_", "oly_", "__s"]

// Extra parameters removed only on specific sites. "*" removes every parameter.
const SITE_RULES = [
  { host: /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/, params: ["si", "feature", "pp", "ab_channel", "embeds_referring_euri", "source_ve_path"] },
  { host: /(^|\.)(x\.com|twitter\.com)$/, params: ["s", "t", "ref_src", "ref_url", "twgr"] },
  { host: /(^|\.)instagram\.com$/, params: ["igsh", "igshid", "utm_source", "ig_rid", "ig_mid"] },
  { host: /(^|\.)threads\.(net|com)$/, params: ["xmt", "slof", "igshid"] },
  { host: /(^|\.)tiktok\.com$/, params: ["*"] },
  { host: /(^|\.)open\.spotify\.com$/, params: ["si", "context", "nd", "dl_branch", "pt"] },
  { host: /(^|\.)(facebook\.com|fb\.watch)$/, params: ["mibextid", "rdid", "share_url", "sfnsn", "extid", "ref", "__tn__", "__cft__[0]", "__xts__[0]", "comment_tracking", "paipv", "eav"] },
  { host: /(^|\.)linkedin\.com$/, params: ["trk", "trackingid", "lipi", "lici", "rcm", "refid", "midtoken", "midsig", "trkemail", "eid", "otptoken", "original_referer"] },
  { host: /(^|\.)reddit\.com$/, params: ["share_id", "rdt", "ref", "ref_source", "ref_campaign", "correlation_id", "post_fullname", "post_index"] },
  { host: /(^|\.)google\.[a-z.]+$/, params: ["ved", "ei", "oq", "gs_lcrp", "sourceid", "sca_esv", "sxsrf", "uact", "gs_lp", "sclient", "iflsig", "rlz", "bih", "biw", "dpr", "aqs", "client", "ie", "sa", "usg", "gs_ssp", "fbs", "source", "ictx", "stick", "lei", "mstk"] },
  // Only the shop itself: aws.amazon.com, sellercentral etc. need their parameters
  { host: /^(www\.|smile\.|m\.)?amazon\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/, params: ["*"], amazon: true },
  { host: /(^|\.)(aliexpress\.[a-z.]+)$/, params: ["*"] },
  { host: /(^|\.)(trendyol\.com)$/, params: ["boutiqueid", "sav", "adjust_campaign", "adjust_adgroup", "adjust_creative", "adjust_tracker"] },
  { host: /(^|\.)(hepsiburada\.com)$/, params: ["wt_af", "wt_gl", "wt_ds", "wt_mc"] },
  { host: /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, params: ["invite_code", "sender", "sfo", "mweb_unauth_id"] },
  { host: /(^|\.)medium\.com$/, params: ["source"] }, // "sk" is the free friend-link key
  { host: /(^|\.)(news\.ycombinator\.com)$/, params: [] },
]

// Links that wrap another link: [host regex, path regex, parameter holding the real link].
const REDIRECTS = [
  [/(^|\.)google\.[a-z.]+$/, /^\/url$/, ["q", "url"]],
  [/^l\.facebook\.com$|^lm\.facebook\.com$/, /^\/l\.php$/, ["u"]],
  [/^l\.instagram\.com$/, /^\/?$/, ["u"]],
  [/^l\.threads\.(net|com)$/, /^\/?$/, ["u"]],
  [/(^|\.)youtube\.com$/, /^\/redirect$/, ["q"]],
  [/^out\.reddit\.com$/, /.*/, ["url"]],
  [/^t\.umblr\.com$/, /^\/redirect$/, ["z"]],
  [/^href\.li$/, /.*/, []],
  [/(^|\.)linkedin\.com$/, /^\/redir\/redirect/, ["url"]],
  [/^slack-redir\.net$/, /^\/link$/, ["url"]],
  [/^www\.bing\.com$/, /^\/ck\/a$/, ["u"]],
]

// Parameters kept on "remove all" sites (search terms, paging).
const KEEP_ON_REMOVE_ALL = ["k", "q", "keywords", "node", "i", "rh", "page", "search", "searchtext", "lang"]

const SHORTENERS = /^(t\.co|bit\.ly|bitly\.com|tinyurl\.com|ow\.ly|buff\.ly|lnkd\.in|amzn\.to|amzn\.eu|a\.co|goo\.gl|rb\.gy|is\.gd|trib\.al|shorturl\.at|cutt\.ly|tiny\.cc|vm\.tiktok\.com|vt\.tiktok\.com|pin\.it|spoti\.fi|dlvr\.it|fb\.me|on\.fb\.me|s\.id|t\.ly|qr\.ae|ift\.tt|g\.co|maps\.app\.goo\.gl|share\.google|ty\.gl|rebrand\.ly|bl\.ink|tr\.ee)$/

function safeDecode(s) {
  try { return decodeURIComponent(s.replace(/\+/g, " ")) } catch (e) { return s }
}

function parseURL(u) {
  const m = String(u).match(/^([a-z][a-z0-9+.-]*:\/\/)([^\/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i)
  if (!m) return null
  const hostPart = m[2].replace(/^.*@/, "").replace(/:\d+$/, "").toLowerCase()
  return {
    scheme: m[1], authority: m[2], host: hostPart, bare: hostPart.replace(/^(www|m|mobile)\./, ""),
    path: m[3], query: m[4] ? m[4].slice(1) : "", hash: m[5] || "",
  }
}

function buildURL(p, params) {
  const q = params.map((x) => x.raw).join("&")
  return p.scheme + p.authority + p.path + (q ? "?" + q : "") + p.hash
}

function queryParams(query) {
  return query.split("&").filter(Boolean).map((raw) => {
    const i = raw.indexOf("=")
    const key = safeDecode(i < 0 ? raw : raw.slice(0, i))
    return { raw, key, lower: key.toLowerCase(), value: i < 0 ? "" : safeDecode(raw.slice(i + 1)) }
  })
}

function isShortLink(url) {
  const p = parseURL(url)
  return !!p && SHORTENERS.test(p.host)
}

// Clean one URL without network access. Returns { url, removed: [names], unwrapped: bool }.
function cleanURL(url, depth = 0) {
  const p = parseURL(url)
  if (!p || !/^https?:\/\/$/i.test(p.scheme)) return { url, removed: [], unwrapped: false }
  let params = queryParams(p.query)

  // 1. Unwrap redirect links.
  if (depth < 5) {
    for (const [h, path, keys] of REDIRECTS) {
      if (!h.test(p.host) || !path.test(p.path)) continue
      let inner = null
      for (const k of keys) {
        const hit = params.find((x) => x.key === k && /^https?:\/\//i.test(x.value))
        if (hit) { inner = hit.value; break }
      }
      if (!inner && !keys.length) {
        const rest = (p.query ? p.query : p.path.slice(1))
        if (/^https?:\/\//i.test(safeDecode(rest))) inner = safeDecode(rest)
      }
      if (inner) {
        const r = cleanURL(inner, depth + 1)
        return { url: r.url, removed: r.removed, unwrapped: true }
      }
    }
  }

  // 2. Site rules.
  const removed = []
  let path = p.path
  let removeAll = false
  const siteParams = []
  for (const rule of SITE_RULES) {
    if (!rule.host.test(p.bare) && !rule.host.test(p.host)) continue
    if (rule.params.includes("*")) removeAll = true
    siteParams.push(...rule.params)
    if (rule.amazon) {
      const asin = path.match(/\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/asin)\/([A-Z0-9]{10})/i)
      if (asin) path = "/dp/" + asin[1].toUpperCase()
      else path = path.replace(/\/ref=[^/]*$/i, "")
    }
  }
  if (path !== p.path) removed.push("(path tracking)")

  // On "remove all" sites, search pages still need their search terms.
  const isProductPage = path.indexOf("/dp/") === 0
  const keep = []
  for (const x of params) {
    const drop =
      GLOBAL_PARAMS.includes(x.lower) ||
      GLOBAL_PREFIXES.some((pre) => x.lower.startsWith(pre)) ||
      siteParams.includes(x.lower) ||
      (removeAll && (isProductPage || !KEEP_ON_REMOVE_ALL.includes(x.lower)))
    if (drop) removed.push(x.key)
    else keep.push(x)
  }

  // Tracking in the fragment, e.g. #utm_source=…
  let hash = p.hash
  if (/^#.*\b(utm_|fbclid|gclid)/i.test(hash)) {
    const hp = queryParams(hash.slice(1))
    const hk = hp.filter((x) => !GLOBAL_PARAMS.includes(x.lower) && !GLOBAL_PREFIXES.some((pre) => x.lower.startsWith(pre)))
    if (hk.length !== hp.length) {
      hp.filter((x) => !hk.includes(x)).forEach((x) => removed.push("#" + x.key))
      hash = hk.length ? "#" + hk.map((x) => x.raw).join("&") : ""
    }
  }

  return { url: buildURL({ ...p, path, hash }, keep), removed, unwrapped: false }
}

// Find links in free text. Trailing punctuation is not part of the link.
function findURLs(text) {
  const out = []
  const re = /https?:\/\/[^\s<>"'`]+/gi
  let m
  while ((m = re.exec(text))) {
    let u = m[0]
    while (/[.,;:!?)\]}»”’]$/.test(u)) {
      if (u.endsWith(")") && (u.match(/\(/g) || []).length >= (u.match(/\)/g) || []).length) break
      u = u.slice(0, -1)
    }
    out.push({ index: m.index, url: u })
  }
  return out
}

// ===== CLEANER END =====

// ---------- network (short links) ----------

async function expand(url) {
  let last = url
  const req = new Request(url)
  req.method = "GET"
  req.timeoutInterval = 10
  req.onRedirect = (r) => { last = r.url; return r }
  try {
    const body = await req.loadString()
    const final = (req.response && req.response.url) || last
    if (final && final !== url && !isShortLink(final)) return final
    // Some services answer with an HTML redirect instead of a 301.
    const m = body && (body.match(/http-equiv=["']?refresh["']?[^>]*url=([^"'>]+)/i) || body.match(/location\.replace\(["']([^"']+)["']\)/i))
    if (m) return m[1].replace(/&amp;/g, "&").replace(/\\\//g, "/")
    return final || url
  } catch (e) {
    return last
  }
}

async function cleanFully(url) {
  let current = url
  let expanded = false
  for (let i = 0; i < 3; i++) {
    const r = cleanURL(current)
    current = r.url
    if (EXPAND_SHORT_LINKS && isShortLink(current)) {
      const next = await expand(current)
      if (next === current) break
      current = next
      expanded = true
      continue
    }
    break
  }
  const final = cleanURL(current)
  return { url: final.url, expanded }
}

async function cleanText(text) {
  const found = findURLs(text)
  let out = ""
  let pos = 0
  const results = []
  for (const f of found) {
    const r = await cleanFully(f.url)
    results.push({ before: f.url, after: r.url, expanded: r.expanded })
    out += text.slice(pos, f.index) + r.url
    pos = f.index + f.url.length
  }
  out += text.slice(pos)
  return { text: out, results }
}

// ---------- UI ----------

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
  if (status !== 200 || !code.includes("Link Cleaner")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

function collectInput() {
  const parts = []
  if (args.urls && args.urls.length) parts.push(...args.urls)
  // Many apps send the same link as both a URL and text: use the text only when it adds something
  if (args.plainTexts && args.plainTexts.length) parts.push(...args.plainTexts.filter((t) => !parts.some((u) => String(t).trim() === String(u).trim())))
  if (!parts.length && args.shortcutParameter) parts.push(String(args.shortcutParameter))
  return parts.join("\n")
}

async function main() {
  let text = collectInput()
  let fromClipboard = false

  if (!text && config.runsInApp) {
    const a = new Alert()
    a.title = `Link Cleaner ${VERSION}`
    a.message = "Tip: share a link to Run Script → Link Cleaner from any app."
    a.addAction("Clean link in clipboard")
    a.addAction("Check for updates")
    a.addCancelAction("Cancel")
    const pick = await a.presentSheet()
    if (pick === 1) return update()
    if (pick !== 0) return
    text = Pasteboard.pasteString() || ""
    fromClipboard = true
  }

  if (!findURLs(text).length) {
    Script.setShortcutOutput(text)
    return info("No link found", fromClipboard ? "The clipboard has no link in it." : "No link was received.")
  }

  const res = await cleanText(text)
  Pasteboard.copyString(res.text)
  Script.setShortcutOutput(res.text)

  const changed = res.results.filter((r) => r.before !== r.after)
  const a = new Alert()
  if (!changed.length) {
    a.title = "Already clean"
    a.message = res.text.length > 400 ? res.text.slice(0, 400) + "…" : res.text
  } else {
    a.title = `${changed.length} link${changed.length === 1 ? "" : "s"} cleaned · copied`
    a.message = changed
      .slice(0, 3)
      .map((r) => `${r.after}${r.expanded ? "\n(short link expanded)" : ""}\n− ${r.before.length - r.after.length} characters`)
      .join("\n\n")
  }
  a.addAction("Share…")
  if (res.results.length === 1) a.addAction("Open")
  a.addCancelAction("Done")
  const pick = await a.present()
  if (pick === 0) await ShareSheet.present([res.results.length === 1 ? res.results[0].after : res.text])
  else if (pick === 1 && res.results.length === 1) Safari.open(res.results[0].after)
}

try {
  await main()
} catch (e) {
  await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
