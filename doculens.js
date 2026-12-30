// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: file-pdf;

// DocuLens
// Open a PDF, preview it, edit it (rotate, delete and reorder pages, merge,
// add text, a signature or a watermark), save a copy, export it to Files or
// share it. Works from the share sheet too (Share a PDF → Run Script →
// DocuLens). The PDF never leaves the device: the editor page
// (doculens.html on GitHub Pages) does all its work on the phone.

const VERSION = "0.3.0"
const APP_NAME = "DocuLens"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/doculens.js"
const EDITOR_URL = "https://mehmetcantozlu.github.io/metadata-remover/doculens.html"

// ---------- helpers ----------

async function choose(title, message, actions) {
  const alert = new Alert()
  alert.title = title
  alert.message = message

  actions.forEach(action => alert.addAction(action))
  alert.addCancelAction("Cancel")

  return await alert.presentSheet()
}

async function info(title, message) {
  const alert = new Alert()
  alert.title = title
  alert.message = message
  alert.addAction("OK")

  await alert.present()
}

function errorText(error) {
  return String((error && error.message) || error)
}

function getFileName(path) {
  return decodeURIComponent(path.split("/").pop())
}

function ensurePdfExtension(filename) {
  return /\.pdf$/i.test(filename) ? filename : filename + ".pdf"
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown"
  if (bytes < 1024) return bytes + " B"
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB"
  return (bytes / (1024 * 1024)).toFixed(2) + " MB"
}

// Scriptable's Data object has no .length property
function getByteCount(data) {
  try {
    return data.getBytes().length
  } catch (error) {
    return NaN
  }
}

function writeTempFile(data, filename) {
  const fm = FileManager.local()
  const path = fm.joinPath(fm.temporaryDirectory(), filename)

  if (fm.fileExists(path)) fm.remove(path)
  fm.write(path, data)

  return path
}

// "1.10.0" > "1.9.0"
function compareVersions(a, b) {
  const pa = String(a).split(".").map(n => parseInt(n, 10) || 0)
  const pb = String(b).split(".").map(n => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d !== 0) return d > 0 ? 1 : -1
  }
  return 0
}

// ---------- input ----------

function sharedPdfPath() {
  const urls = (typeof args !== "undefined" && args.fileURLs) || []
  const pdf = urls.find(u => /\.pdf$/i.test(u))
  if (!pdf) return null
  return pdf.replace(/^file:\/\//, "")
}

async function selectPDF() {
  try {
    const files = await DocumentPicker.open(["com.adobe.pdf"])
    if (!files || !files.length) return null
    return files[0]
  } catch (error) {
    // User cancelled the picker
    return null
  }
}

function readPDF(path) {
  let data = null

  try {
    data = Data.fromFile(path)
  } catch (error) {
    data = null
  }

  if (!data) throw new Error("Could not read PDF file.")

  return data
}

// ---------- document information ----------

function documentInfo(path, data) {
  return {
    name: ensurePdfExtension(getFileName(path)),
    size: formatFileSize(getByteCount(data)),
    format: "PDF",
    version: VERSION
  }
}

async function showDocumentInfo(doc) {
  const message = [
    "Filename: " + doc.name,
    "Format: " + doc.format,
    "Size: " + doc.size,
    "DocuLens version: " + doc.version
  ].join("\n")

  await info("Document Information", message)
}

// ---------- actions ----------

async function previewPDF(data, filename) {
  const tempPath = writeTempFile(data, filename)

  const webView = new WebView()
  await webView.loadFile(tempPath)
  await webView.present(true)
}

function getSaveLocation() {
  try {
    const fm = FileManager.iCloud()
    const directory = fm.documentsDirectory()
    return { fm, directory, label: "iCloud Drive → Scriptable" }
  } catch (error) {
    const fm = FileManager.local()
    const directory = fm.documentsDirectory()
    return { fm, directory, label: "On My iPhone → Scriptable" }
  }
}

function uniquePath(fm, directory, filename) {
  const dot = filename.lastIndexOf(".")
  const base = dot > 0 ? filename.slice(0, dot) : filename
  const ext = dot > 0 ? filename.slice(dot) : ".pdf"

  let candidate = fm.joinPath(directory, base + ext)
  let counter = 2

  while (fm.fileExists(candidate)) {
    candidate = fm.joinPath(directory, base + " (" + counter + ")" + ext)
    counter++
  }

  return candidate
}

function saveCopy(data, filename) {
  const { fm, directory, label } = getSaveLocation()
  const outputPath = uniquePath(fm, directory, "Copy_" + filename)

  fm.write(outputPath, data)

  return { outputPath, label }
}

async function exportPDF(data, filename) {
  try {
    await DocumentPicker.exportData(data, filename)
  } catch (error) {
    // User cancelled the export
  }
}

async function sharePDF(data, filename) {
  const tempPath = writeTempFile(data, filename)
  await ShareSheet.present([tempPath])
}

// ---------- editor ----------

const TIMEOUT = "timeout"
function sleep(ms) { return new Promise((resolve) => Timer.schedule(ms, false, resolve)) }
function within(ms, promise) { return Promise.race([promise, sleep(ms).then(() => TIMEOUT)]) }

// Opens the PDF in the editor page. Returns the edited PDF when it was saved
// at least once, otherwise null.
async function editPDF(data, filename) {
  const wv = new WebView()
  await within(20000, wv.loadURL(EDITOR_URL))
  let ready = false
  try { ready = (await within(5000, wv.evaluateJavaScript("typeof bridgeReady === 'function' && bridgeReady()"))) === true } catch (e) {}
  if (!ready) {
    await info("Editor not available",
      "The editor page could not be opened. Check your internet connection.\n\n" +
      "If doculens.html was just uploaded to GitHub, GitHub Pages can take a few minutes.")
    return null
  }

  // Give a closing picker or menu time to go away before showing the page.
  await sleep(700)
  let open = true
  const closed = wv.present(true).then(() => { open = false })
  await sleep(1200)

  const CHUNK = 256 * 1024
  const b64 = data.toBase64String()
  const parts = Math.ceil(b64.length / CHUNK)
  for (let i = 0; i < parts && open; i++) {
    const r = await within(15000, wv.evaluateJavaScript(`addChunk(${JSON.stringify(b64.slice(i * CHUNK, (i + 1) * CHUNK))})`))
    if (r === TIMEOUT) { await closed; return null }
  }
  if (!open) return null

  const started = await Promise.race([
    within(90000, wv.evaluateJavaScript(`startWithChunks(${JSON.stringify(filename)}, completion)`, true)),
    closed.then(() => null),
  ])
  if (!started || started === TIMEOUT || !started.ok) { await closed; return null }

  let result = null
  while (open) {
    const req = await Promise.race([wv.evaluateJavaScript("waitForSave(completion)", true), closed.then(() => null)])
    if (!req || !open) break
    try {
      let out = ""
      const n = Math.ceil(req.length / CHUNK)
      for (let i = 0; i < n; i++) out += await wv.evaluateJavaScript(`getChunk(${i}, ${CHUNK})`)
      const pdf = Data.fromBase64String(out)
      if (!pdf) throw new Error("Could not read the edited PDF.")
      result = pdf
      let saved = null
      try { saved = await DocumentPicker.exportData(pdf, req.name) } catch (e) { saved = null }
      await wv.evaluateJavaScript(`savedInApp(${JSON.stringify(saved && saved.length ? "Saved to Files ✓" : "Not saved to Files · the edits stay in DocuLens")})`)
    } catch (e) {
      await wv.evaluateJavaScript(`toast(${JSON.stringify("Error: " + errorText(e))})`)
    }
  }
  return result
}

// ---------- update ----------

async function update() {
  const req = new Request(UPDATE_URL)
  req.timeoutInterval = 20
  const code = await req.loadString()
  const status = req.response && req.response.statusCode

  if (status !== 200 || !code || !code.includes("DocuLens")) {
    throw new Error("Could not download from GitHub (HTTP " + status + ").")
  }

  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : null

  if (!remote || compareVersions(remote, VERSION) <= 0) {
    await info("Up to date", "You are already on the latest version (" + VERSION + ").")
    return
  }

  const path = module.filename
  const fm = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  fm.writeString(path, code)

  await info("Updated", VERSION + " → " + remote + ". Run the script again.")
}

// ---------- document menu ----------

async function documentMenu(path, data) {
  let doc = documentInfo(path, data)

  while (true) {
    const action = await choose(
      APP_NAME,
      doc.name + "\n" + doc.size,
      [
        "Edit PDF",
        "Preview PDF",
        "Document Information",
        "Save a Copy",
        "Export to Files",
        "Share PDF"
      ]
    )

    if (action === -1) return

    try {
      if (action === 0) {
        const edited = await editPDF(data, doc.name)
        if (edited) {
          // Keep working with the edited version: preview, share, save…
          data = edited
          const name = doc.name.replace(/( \(edited\))?\.pdf$/i, "") + " (edited).pdf"
          doc = Object.assign(documentInfo(name, data), { name })
        }
      } else if (action === 1) {
        await previewPDF(data, doc.name)
      } else if (action === 2) {
        await showDocumentInfo(doc)
      } else if (action === 3) {
        const { outputPath, label } = saveCopy(data, doc.name)
        await info("Saved", "Copy saved to " + label + ":\n\n" + getFileName(outputPath))
      } else if (action === 4) {
        await exportPDF(data, doc.name)
      } else if (action === 5) {
        await sharePDF(data, doc.name)
      }
    } catch (error) {
      await info("Error", errorText(error))
    }
  }
}

// ---------- main ----------

async function main() {
  // Opened from the share sheet with a PDF
  const shared = sharedPdfPath()
  if (shared) {
    await documentMenu(shared, readPDF(shared))
    return
  }

  if (!config.runsInApp) {
    await info("No PDF found", "Share a PDF file, then choose Run Script → DocuLens.")
    return
  }

  const action = await choose(
    APP_NAME + " " + VERSION,
    "Select a PDF document to get started.",
    ["Choose PDF", "Edit in Safari", "Check for updates", "About"]
  )

  if (action === 1) {
    // Same editor as a web page; choose the PDF again there.
    Safari.open(EDITOR_URL)
    return
  }

  if (action === 2) {
    await update()
    return
  }

  if (action === 3) {
    await info(
      APP_NAME,
      "Edit, preview, inspect, save, export and share PDF files.\n\n" +
      "The PDF never leaves the device. The editor's libraries (pdf-lib, pdf.js) are downloaded from jsDelivr the first time.\n" +
      "Version: " + VERSION
    )
    return
  }

  if (action !== 0) return

  const path = await selectPDF()
  if (!path) return

  await documentMenu(path, readPDF(path))
}

// ---------- execute ----------

try {
  await main()
} catch (error) {
  await info("Error", errorText(error))
} finally {
  Script.complete()
}
