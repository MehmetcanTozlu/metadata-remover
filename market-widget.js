// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: chart-line;

// Market Widget
// Home Screen widget with exchange rates, precious metals and fuel prices
// for your district in Turkey.
//
// Widget parameter (long-press the widget → Edit Widget → Parameter):
//   empty   → small: fx · medium: fx + metals · large: fx + metals + fuel
//   fx      → USD, EUR, GBP in TRY
//   metals  → gold, silver, platinum, palladium
//   fuel    → petrol and diesel prices for your district (Opet)
//   combine with commas, e.g. "metals,fuel"
//   city:NAME or city:NAME/DISTRICT → fuel prices for that place instead of
//            your location, e.g. "fuel,city:Giresun" or "city:Giresun/Bulancak"
//
// Gold, silver and exchange rates are the same everywhere in Turkey;
// fuel prices differ by province and district.
//
// Sources: Yahoo Finance (rates and metal futures, a few minutes delayed),
// Opet public price list (fuel, per district).

const VERSION = "1.0.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/market-widget.js"

// Leave empty to use your current location. Otherwise e.g. "ANKARA" / "ÇANKAYA".
const FUEL_CITY = ""
const FUEL_DISTRICT = ""

// How often to ask iOS for a refresh. iOS decides the real interval
// (usually every 15–30 minutes for widgets).
const REFRESH_MINUTES = 5

const OZ = 31.1034768 // grams per troy ounce
const UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"

// ---------- cache ----------

const fm = FileManager.local()
const cacheDir = fm.joinPath(fm.cacheDirectory(), "market-widget")
if (!fm.fileExists(cacheDir)) fm.createDirectory(cacheDir, true)

function cacheRead(name, maxAgeMs) {
  const p = fm.joinPath(cacheDir, name + ".json")
  if (!fm.fileExists(p)) return null
  if (maxAgeMs && Date.now() - fm.modificationDate(p).getTime() > maxAgeMs) return null
  try { return JSON.parse(fm.readString(p)) } catch (e) { return null }
}
function cacheWrite(name, obj) {
  fm.writeString(fm.joinPath(cacheDir, name + ".json"), JSON.stringify(obj))
}

// ---------- helpers ----------

async function getJSON(url) {
  const r = new Request(url)
  r.headers = { "User-Agent": UA, Accept: "application/json" }
  r.timeoutInterval = 15
  return await r.loadJSON()
}

function fmt(n, d = 2) {
  if (n == null || !isFinite(n)) return "–"
  const [i, f] = Math.abs(n).toFixed(d).split(".")
  return (n < 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (f ? "," + f : "")
}

function norm(s) {
  return String(s || "")
    .toLocaleUpperCase("tr-TR")
    .replace(/Ç/g, "C").replace(/Ğ/g, "G").replace(/[İI]/g, "I")
    .replace(/Ö/g, "O").replace(/Ş/g, "S").replace(/Ü/g, "U")
    .replace(/[^A-Z0-9]/g, "")
}

function titleCase(s) {
  return String(s || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/(^|[\s\-/])(\S)/g, (m, a, b) => a + b.toLocaleUpperCase("tr-TR"))
}

function row(label, price, prev, prefix, dec = 2) {
  return {
    label,
    value: prefix + fmt(price, dec),
    change: prev && price ? ((price - prev) / prev) * 100 : null,
  }
}

// ---------- markets ----------

const SYMBOLS = ["USDTRY=X", "EURTRY=X", "GBPTRY=X", "GC=F", "SI=F", "PL=F", "PA=F"]

async function quote(symbol) {
  const j = await getJSON(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`
  )
  const m = j.chart.result[0].meta
  if (!m.regularMarketPrice) throw new Error("no price for " + symbol)
  return { price: m.regularMarketPrice, prev: m.chartPreviousClose || m.previousClose || null }
}

async function loadMarkets() {
  const cached = cacheRead("markets") || {}
  const results = await Promise.allSettled(SYMBOLS.map(quote))
  const q = {}
  let stale = false
  SYMBOLS.forEach((s, i) => {
    if (results[i].status === "fulfilled") q[s] = results[i].value
    else if (cached[s]) { q[s] = cached[s]; stale = true }
  })
  if (!Object.keys(q).length) throw new Error("Prices unavailable")
  cacheWrite("markets", q)
  return { q, stale }
}

function fxRows(q) {
  const r = []
  if (q["USDTRY=X"]) r.push(row("USD", q["USDTRY=X"].price, q["USDTRY=X"].prev, "₺", 3))
  if (q["EURTRY=X"]) r.push(row("EUR", q["EURTRY=X"].price, q["EURTRY=X"].prev, "₺", 3))
  if (q["GBPTRY=X"]) r.push(row("GBP", q["GBPTRY=X"].price, q["GBPTRY=X"].prev, "₺", 3))
  return r
}

function metalRows(q) {
  const r = []
  const usd = q["USDTRY=X"]
  const gram = (s) =>
    q[s] && usd
      ? { price: (q[s].price * usd.price) / OZ, prev: q[s].prev && usd.prev ? (q[s].prev * usd.prev) / OZ : null }
      : null
  const g = gram("GC=F"), sv = gram("SI=F")
  if (g) r.push(row("Gold (g)", g.price, g.prev, "₺"))
  if (q["GC=F"]) r.push(row("Gold (oz)", q["GC=F"].price, q["GC=F"].prev, "$", 0))
  if (sv) r.push(row("Silver (g)", sv.price, sv.prev, "₺"))
  if (q["PL=F"]) r.push(row("Platinum (oz)", q["PL=F"].price, q["PL=F"].prev, "$", 0))
  if (q["PA=F"]) r.push(row("Palladium (oz)", q["PA=F"].price, q["PA=F"].prev, "$", 0))
  return r
}

// ---------- fuel ----------

// Set from FUEL_CITY, the widget parameter (city:…) or the in-app city prompt.
let MANUAL_PLACE = FUEL_CITY ? { city: FUEL_CITY, districts: [FUEL_DISTRICT].filter(Boolean) } : null

function parsePlace(text) {
  const [city, district] = String(text).split("/").map((x) => x.trim())
  return city ? { city, districts: district ? [district] : [] } : null
}

async function whereAmI() {
  if (MANUAL_PLACE) return MANUAL_PLACE
  let loc = null
  try {
    Location.setAccuracyToThreeKilometers()
    loc = await Location.current()
    cacheWrite("location", { latitude: loc.latitude, longitude: loc.longitude })
  } catch (e) {
    loc = cacheRead("location")
  }
  if (!loc) throw new Error("Location unavailable. Allow location for Scriptable or set FUEL_CITY.")

  const geoCache = cacheRead("geocode")
  if (geoCache && Math.abs(geoCache.lat - loc.latitude) < 0.01 && Math.abs(geoCache.lon - loc.longitude) < 0.01) {
    return geoCache.place
  }
  const g = (await Location.reverseGeocode(loc.latitude, loc.longitude, "tr"))[0] || {}
  const place = {
    city: g.administrativeArea || "",
    districts: [g.subAdministrativeArea, g.locality, g.subLocality].filter(Boolean),
  }
  cacheWrite("geocode", { lat: loc.latitude, lon: loc.longitude, place })
  return place
}

const FUEL_PRODUCTS = [
  { re: /BENZIN/, label: "Petrol 95" },
  { re: /^MOTORIN/, label: "Diesel" },
  { re: /OTOGAZ|LPG/, label: "LPG" },
]

async function loadFuel() {
  const cached = cacheRead("fuel", 30 * 60 * 1000)
  const place = await whereAmI()
  if (cached && cached.key === norm(place.city) + "|" + place.districts.map(norm).join(",")) return cached.data

  let provinces = cacheRead("provinces", 7 * 86400 * 1000)
  if (!provinces) {
    provinces = await getJSON("https://api.opet.com.tr/api/fuelprices/provinces")
    if (!Array.isArray(provinces)) throw new Error("Fuel prices are unavailable right now.")
    cacheWrite("provinces", provinces)
  }
  const nc = norm(place.city)
  // An empty city would match every province and fetch all ~80 price lists
  if (!nc) throw new Error("Could not find your city. Set one with “Prices for another city…”.")
  const candidates = provinces.filter((p) => {
    const np = norm(p.name)
    return np === nc || np.startsWith(nc) || nc.startsWith(np)
  })
  if (!candidates.length) throw new Error(`No fuel prices for "${place.city}".`)

  const wanted = place.districts.map(norm)
  let best = null, fallback = null
  for (const p of candidates) {
    const list = await getJSON(
      `https://api.opet.com.tr/api/fuelprices/prices?ProvinceCode=${p.code}&IncludeAllProducts=true`
    )
    if (!Array.isArray(list)) continue
    const hit = list.find((d) => wanted.includes(norm(d.districtName)))
    if (hit) { best = { p, d: hit }; break }
    if (!fallback && list.length) fallback = { p, d: list.find((d) => /MERKEZ/.test(norm(d.districtName))) || list[0] }
    if (fallback && !wanted.length) break // no district asked for: the first match is enough
  }
  const pick = best || fallback
  if (!pick) throw new Error("No fuel prices found.")

  const rows = []
  for (const fp of FUEL_PRODUCTS) {
    const prod = pick.d.prices.find((x) => fp.re.test(norm(x.productName).replace(/\d+/g, "")))
    if (prod) rows.push({ label: fp.label, value: "₺" + fmt(prod.amount), change: null })
  }
  const district = /_Y_MERKEZ|MERKEZ/.test(pick.d.districtName) ? "" : titleCase(pick.d.districtName) + ", "
  const data = {
    title: `Fuel · ${district}${titleCase(pick.p.name.replace(/ (ANADOLU|AVRUPA)$/, ""))}${best || !wanted.length ? "" : " (approx.)"}`,
    rows,
  }
  cacheWrite("fuel", { key: nc + "|" + wanted.join(","), data })
  return data
}

// ---------- sections ----------

async function loadSections(names) {
  const out = []
  let stale = false
  let markets = null
  if (names.includes("fx") || names.includes("metals")) {
    try { markets = await loadMarkets(); stale = markets.stale } catch (e) { markets = { error: e.message } }
  }
  for (const n of names) {
    if (n === "fx") out.push(markets.error ? { title: "Exchange rates", error: markets.error } : { title: "Exchange rates", rows: fxRows(markets.q) })
    if (n === "metals") out.push(markets.error ? { title: "Precious metals", error: markets.error } : { title: "Precious metals", rows: metalRows(markets.q) })
    if (n === "fuel") {
      try { const f = await loadFuel(); out.push({ title: f.title, rows: f.rows }) }
      catch (e) {
        // Opet or location unavailable: show the last prices instead of an error
        const last = cacheRead("fuel", 0)
        if (last && last.data) { out.push({ title: last.data.title, rows: last.data.rows }); stale = true }
        else out.push({ title: "Fuel", error: e.message })
      }
    }
  }
  return { sections: out, stale }
}

// ---------- widget UI ----------

const C = {
  bg: Color.dynamic(new Color("#ffffff"), new Color("#1c1c1e")),
  text: Color.dynamic(new Color("#1c1c1e"), new Color("#f2f2f7")),
  dim: Color.dynamic(new Color("#8e8e93"), new Color("#8e8e93")),
  up: Color.dynamic(new Color("#1a7f37"), new Color("#30d158")),
  down: Color.dynamic(new Color("#d1242f"), new Color("#ff453a")),
}

function addSection(stack, sec, opts) {
  const h = stack.addText(sec.title.toUpperCase())
  h.font = Font.semiboldSystemFont(opts.small ? 9 : 10)
  h.textColor = C.dim
  h.lineLimit = 1
  h.minimumScaleFactor = 0.7
  stack.addSpacer(3)
  if (sec.error) {
    const t = stack.addText(sec.error)
    t.font = Font.systemFont(11)
    t.textColor = C.down
    t.lineLimit = 3
    return
  }
  for (const r of sec.rows.slice(0, opts.maxRows)) {
    const s = stack.addStack()
    s.centerAlignContent()
    const l = s.addText(r.label)
    l.font = Font.systemFont(opts.small ? 12 : 13)
    l.textColor = C.text
    l.lineLimit = 1
    l.minimumScaleFactor = 0.7
    s.addSpacer()
    const v = s.addText(r.value)
    v.font = Font.semiboldMonospacedSystemFont(opts.small ? 12 : 13)
    v.lineLimit = 1
    v.minimumScaleFactor = 0.6
    const color = r.change == null ? C.text : r.change >= 0 ? C.up : C.down
    if (opts.small || r.change == null) {
      v.textColor = color
    } else {
      v.textColor = C.text
      s.addSpacer(5)
      const c = s.addText((r.change >= 0 ? "▲" : "▼") + fmt(Math.abs(r.change), 2) + "%")
      c.font = Font.mediumMonospacedSystemFont(10)
      c.textColor = color
      c.lineLimit = 1
    }
    stack.addSpacer(opts.small ? 2 : 3)
  }
}

function timeNow() {
  const d = new Date()
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
}

function buildWidget(data, family) {
  const w = new ListWidget()
  w.backgroundColor = C.bg
  w.setPadding(12, 14, 10, 14)
  w.url = URLScheme.forRunningScript() + "?from=widget"
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000)

  const secs = data.sections
  if (family === "small") {
    addSection(w, secs[0], { small: true, maxRows: 4 })
  } else if (family === "medium" && secs.length > 1) {
    const row = w.addStack()
    row.topAlignContent()
    secs.slice(0, 2).forEach((sec, i) => {
      if (i) row.addSpacer(14)
      const col = row.addStack()
      col.layoutVertically()
      addSection(col, sec, { maxRows: 5 })
    })
  } else {
    secs.forEach((sec, i) => {
      if (i) w.addSpacer(8)
      addSection(w, sec, { maxRows: family === "medium" ? 5 : 6 })
    })
  }

  w.addSpacer()
  const f = w.addText(`Updated ${timeNow()}${data.stale ? " · some prices offline" : ""}`)
  f.font = Font.systemFont(9)
  f.textColor = C.dim
  f.lineLimit = 1
  return w
}

function sectionsFor(family) {
  const tokens = (args.widgetParameter || "").split(",").map((x) => x.trim()).filter(Boolean)
  const p = []
  for (const t of tokens) {
    const city = t.match(/^city\s*[:=]\s*(.+)$/i)
    if (city) MANUAL_PLACE = parsePlace(city[1]) || MANUAL_PLACE
    else if (["fx", "metals", "fuel"].includes(t.toLowerCase())) p.push(t.toLowerCase())
  }
  if (p.length) return p
  if (MANUAL_PLACE && family === "small") return ["fuel"]
  if (MANUAL_PLACE && family === "medium") return ["metals", "fuel"]
  if (family === "small") return ["fx"]
  if (family === "medium") return ["fx", "metals"]
  return ["fx", "metals", "fuel"]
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
  if (status !== 200 || !code.includes("Market Widget")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

async function preview(family) {
  const w = buildWidget(await loadSections(sectionsFor(family)), family)
  if (family === "small") await w.presentSmall()
  else if (family === "medium") await w.presentMedium()
  else await w.presentLarge()
}

async function otherCity() {
  const a = new Alert()
  a.title = "Prices for another city"
  a.message = "Fuel prices differ by province and district. Gold, silver and exchange rates are the same everywhere in Turkey."
  a.addTextField("City, e.g. Giresun")
  a.addTextField("District (optional), e.g. Bulancak")
  a.addAction("Show")
  a.addCancelAction("Cancel")
  if ((await a.present()) !== 0) return
  const city = a.textFieldValue(0).trim()
  if (!city) return
  const district = a.textFieldValue(1).trim()
  MANUAL_PLACE = { city, districts: district ? [district] : [] }
  const w = buildWidget(await loadSections(["fx", "metals", "fuel"]), "large")
  await w.presentLarge()
}

async function main() {
  if (config.runsInWidget) {
    const family = config.widgetFamily || "medium"
    Script.setWidget(buildWidget(await loadSections(sectionsFor(family)), family))
    return
  }
  if (args.queryParameters && args.queryParameters.from === "widget") return preview("large")

  const a = new Alert()
  a.title = `Market Widget ${VERSION}`
  a.message = "Add it to your Home Screen as a Scriptable widget. Here you can preview it."
  ;["Prices for another city…", "Preview small", "Preview medium", "Preview large", "Check for updates"].forEach((x) => a.addAction(x))
  a.addCancelAction("Cancel")
  const pick = await a.presentSheet()
  if (pick === 0) await otherCity()
  else if (pick === 1) await preview("small")
  else if (pick === 2) await preview("medium")
  else if (pick === 3) await preview("large")
  else if (pick === 4) await update()
}

try {
  await main()
} catch (e) {
  if (config.runsInWidget) {
    const w = new ListWidget()
    w.backgroundColor = C.bg
    const t = w.addText("Market Widget: " + e.message)
    t.font = Font.systemFont(11)
    t.textColor = C.down
    Script.setWidget(w)
  } else {
    await info("Error", String(e && e.message ? e.message : e))
  }
} finally {
  Script.complete()
}
