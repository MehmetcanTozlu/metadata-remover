// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-gray; icon-glyph: user-secret;

// Metadata Remover
// Strips all embedded data from photos: EXIF, GPS location, capture date,
// device info, XMP and C2PA / "made with AI" labels.
// The image is re-encoded from its pixels, so none of the original metadata
// is carried over to the copy. Everything runs on the device; photos are
// never uploaded anywhere.

const VERSION = "1.0.1"

// After uploading to GitHub, replace YOUR_USERNAME with your GitHub username.
const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/metadata-remover.js"

// ---------- helpers ----------

async function choose(title, message, actions) {
  const a = new Alert()
  a.title = title
  a.message = message
  actions.forEach((x) => a.addAction(x))
  a.addCancelAction("Cancel")
  return await a.presentSheet() // cancel: -1
}

async function info(title, message) {
  const a = new Alert()
  a.title = title
  a.message = message
  a.addAction("OK")
  await a.present()
}

// Collect images passed in from the share sheet.
function collectSharedImages() {
  const images = []
  if (args.images && args.images.length) {
    images.push(...args.images)
  } else if (args.fileURLs && args.fileURLs.length) {
    for (const url of args.fileURLs) {
      const path = decodeURIComponent(url.replace(/^file:\/\//, ""))
      const img = Image.fromFile(path)
      if (img) images.push(img)
    }
  }
  return images
}

// Re-encode the image as JPEG from its pixels only.
// The original file's EXIF/GPS/XMP/C2PA blocks are dropped in this step.
function strip(image) {
  const clean = Image.fromData(Data.fromJPEG(image))
  if (!clean) throw new Error("Could not re-encode the image.")
  return clean
}

async function deliver(cleanImages) {
  const n = cleanImages.length
  const pick = await choose(
    `${n} photo${n === 1 ? "" : "s"} cleaned`,
    "Location, date, device and AI data removed. What next?",
    ["Save to Photos", "Share…"]
  )
  if (pick === 0) {
    for (const img of cleanImages) await Photos.save(img)
    await info("Saved", `${n} clean cop${n === 1 ? "y" : "ies"} saved to Photos.`)
  } else if (pick === 1) {
    await ShareSheet.present(cleanImages)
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
  if (UPDATE_URL.includes("YOUR_USERNAME")) {
    await info("Updates not configured", "Set your GitHub username in the UPDATE_URL line of the script.")
    return
  }
  const req = new Request(UPDATE_URL)
  const code = await req.loadString()
  const status = req.response && req.response.statusCode
  if (status !== 200 || !code.includes("Metadata Remover")) {
    throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  }
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) {
    await info("Up to date", `You are already on the latest version (${VERSION}).`)
    return
  }
  const path = module.filename
  const fm = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  fm.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

// ---------- main ----------

async function main() {
  let images = collectSharedImages()

  if (!images.length) {
    if (!config.runsInApp) {
      await info("No photos found", "Send at least one photo from the share sheet.")
      return
    }
    const pick = await choose(`Metadata Remover ${VERSION}`, "", [
      "Choose photo",
      "Check for updates",
    ])
    if (pick === 0) {
      try {
        images = [await Photos.fromLibrary()]
      } catch (e) {
        return // user cancelled the picker
      }
    } else if (pick === 1) {
      await update()
      return
    } else {
      return
    }
  }

  // Process one at a time to stay within the share extension's memory limit.
  const cleanImages = []
  for (const img of images) cleanImages.push(strip(img))

  await deliver(cleanImages)
}

try {
  await main()
} catch (e) {
  await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
