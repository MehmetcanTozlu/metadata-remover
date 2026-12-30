// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: orange; icon-glyph: crop;

// Screenshot Cleaner
// Crops the status bar (time, battery, carrier, signal, notification icons)
// and optionally the home indicator from iPhone screenshots, and strips all
// metadata. Output is a clean PNG copy; the original is not changed.

const VERSION = "1.0.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/screenshot-cleaner.js"

// ===== PROFILES START =====

// Portrait screenshot size in pixels → [scale, status bar height pt, home indicator height pt].
const PROFILES = {
  "1320x2868": [3, 62, 34], // 16 Pro Max, 17 Pro Max
  "1206x2622": [3, 62, 34], // 16 Pro, 17, 17 Pro
  "1260x2736": [3, 62, 34], // iPhone Air
  "1290x2796": [3, 59, 34], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  "1179x2556": [3, 59, 34], // 14 Pro, 15, 15 Pro, 16
  "1284x2778": [3, 47, 34], // 12 Pro Max, 13 Pro Max, 14 Plus
  "1170x2532": [3, 47, 34], // 12, 12 Pro, 13, 13 Pro, 14, 16e
  "1080x2340": [3, 50, 34], // 12 mini, 13 mini
  "1242x2688": [3, 44, 34], // XS Max, 11 Pro Max
  "1125x2436": [3, 44, 34], // X, XS, 11 Pro
  "828x1792": [2, 48, 34],  // XR, 11
  "1242x2208": [3, 20, 0],  // 6s/7/8 Plus
  "1080x1920": [3, 20, 0],  // 6s/7/8 Plus (zoomed)
  "750x1334": [2, 20, 0],   // 6s, 7, 8, SE (2nd/3rd gen)
  "640x1136": [2, 20, 0],   // SE (1st gen)
}

// Pixel rows to remove from the top and bottom. null = unknown device or landscape.
function cropFor(width, height, withHomeBar) {
  const p = PROFILES[`${width}x${height}`]
  if (!p) return null
  const [scale, top, bottom] = p
  return { top: top * scale, bottom: withHomeBar ? bottom * scale : 0 }
}

// Read the pixel size from the first bytes of a PNG, given as base64.
function pngSize(base64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  const bytes = []
  const s = base64.slice(0, 32)
  for (let i = 0; i < s.length; i += 4) {
    const n = (chars.indexOf(s[i]) << 18) | (chars.indexOf(s[i + 1]) << 12) | (chars.indexOf(s[i + 2]) << 6) | chars.indexOf(s[i + 3])
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255)
  }
  const u32 = (o) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0
  return { width: u32(16), height: u32(20) }
}

// ===== PROFILES END =====

// ---------- image ----------

function collectSharedImages() {
  const images = []
  if (args.images && args.images.length) images.push(...args.images)
  else if (args.fileURLs && args.fileURLs.length) {
    for (const url of args.fileURLs) {
      const img = Image.fromFile(decodeURIComponent(url.replace(/^file:\/\//, "")))
      if (img) images.push(img)
    }
  }
  return images
}

function pixelSize(img) {
  return pngSize(Data.fromPNG(img).toBase64String())
}

// Redraw the image (this alone drops all metadata), cropping top/bottom rows.
function render(img, size, crop) {
  const top = crop ? crop.top : 0
  const bottom = crop ? crop.bottom : 0
  const ctx = new DrawContext()
  ctx.respectScreenScale = false
  ctx.opaque = false
  ctx.size = new Size(size.width, size.height - top - bottom)
  ctx.drawImageInRect(img, new Rect(0, -top, size.width, size.height))
  return ctx.getImage()
}

// ---------- UI ----------

async function choose(title, message, actions) {
  const a = new Alert()
  a.title = title
  a.message = message
  actions.forEach((x) => a.addAction(x))
  a.addCancelAction("Cancel")
  return await a.presentSheet()
}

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
  if (status !== 200 || !code.includes("Screenshot Cleaner")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

async function main() {
  let images = collectSharedImages()

  if (!images.length) {
    if (!config.runsInApp) return info("No screenshot found", "Share at least one screenshot.")
    const pick = await choose(`Screenshot Cleaner ${VERSION}`, "", ["Choose screenshot", "Check for updates"])
    if (pick === 1) return update()
    if (pick !== 0) return
    try { images = [await Photos.fromLibrary()] } catch (e) { return }
  }

  const mode = await choose(
    "Clean screenshot",
    "Metadata is always removed.",
    ["Crop status bar + home bar", "Crop status bar only", "Don't crop"]
  )
  if (mode < 0) return

  const out = []
  let skipped = 0
  for (const img of images) {
    const size = pixelSize(img)
    const crop = mode === 2 ? null : cropFor(size.width, size.height, mode === 0)
    if (mode !== 2 && !crop) skipped++
    out.push(render(img, size, crop))
  }

  const note = skipped
    ? `\n${skipped} image${skipped === 1 ? " was" : "s were"} not cropped (landscape, iPad or unknown device), only cleaned.`
    : ""
  const next = await choose(
    `${out.length} screenshot${out.length === 1 ? "" : "s"} cleaned`,
    "Status bar and metadata removed." + note,
    ["Save to Photos", "Share…"]
  )
  if (next === 0) {
    for (const img of out) await Photos.save(img)
    await info("Saved", `${out.length} clean cop${out.length === 1 ? "y" : "ies"} saved to Photos.`)
  } else if (next === 1) {
    await ShareSheet.present(out)
  }
}

try {
  await main()
} catch (e) {
  await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
