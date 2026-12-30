//
// Document Editor
// Version: 0.1.1
// Platform: Scriptable (iOS)
// OCR: Disabled
//

const VERSION = "0.1.1"
const APP_NAME = "Document Editor"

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

function getFileName(path) {
  return path.split("/").pop()
}

function ensurePdfExtension(filename) {
  return /\.pdf$/i.test(filename) ? filename : filename + ".pdf"
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown"
  if (bytes < 1024) return bytes + " B"
  if (bytes < 1024 * 1024) {
    return (bytes / 1024).toFixed(2) + " KB"
  }

  return (bytes / (1024 * 1024)).toFixed(2) + " MB"
}

// Scriptable'daki Data nesnesinin .length özelliği yoktur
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

// ---------- file picker ----------

async function selectPDF() {
  try {
    const files = await DocumentPicker.open(["com.adobe.pdf"])

    if (!files || !files.length) return null

    return files[0]

  } catch (error) {
    // Kullanıcı seçimi iptal etti
    return null
  }
}

// ---------- file reader ----------

function readPDF(path) {
  let data = null

  try {
    data = Data.fromFile(path)
  } catch (error) {
    data = null
  }

  if (!data) {
    throw new Error("Could not read PDF file.")
  }

  return data
}

// ---------- document information ----------

function documentInfo(path, data) {
  return {
    name: ensurePdfExtension(getFileName(path)),
    size: formatFileSize(getByteCount(data)),
    format: "PDF",
    ocr: false,
    version: VERSION
  }
}

async function showDocumentInfo(doc) {
  const message = [
    "Filename: " + doc.name,
    "Format: " + doc.format,
    "Size: " + doc.size,
    "OCR: " + (doc.ocr ? "Enabled" : "Disabled"),
    "Version: " + doc.version
  ].join("\n")

  await info("Document Information", message)
}

// ---------- PDF preview ----------

async function previewPDF(data, filename) {
  const tempPath = writeTempFile(data, filename)

  const webView = new WebView()
  await webView.loadFile(tempPath)
  await webView.present(true)
}

// ---------- save copy ----------

function getSaveLocation() {
  try {
    const fm = FileManager.iCloud()
    const directory = fm.documentsDirectory()
    return { fm, directory, label: "Scriptable iCloud Documents" }
  } catch (error) {
    const fm = FileManager.local()
    const directory = fm.documentsDirectory()
    return { fm, directory, label: "Scriptable Local Documents" }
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
  const outputPath = uniquePath(fm, directory, "Edited_" + filename)

  fm.write(outputPath, data)

  return { outputPath, label }
}

// ---------- export / share ----------

async function exportPDF(data, filename) {
  // Dosyalar uygulamasında konum seçtirir
  await DocumentPicker.exportData(data, filename)
}

async function sharePDF(data, filename) {
  const tempPath = writeTempFile(data, filename)
  await ShareSheet.present([tempPath])
}

// ---------- main menu ----------

async function documentMenu(path, data) {
  const doc = documentInfo(path, data)

  while (true) {
    const action = await choose(
      APP_NAME,
      doc.name + "\n" + doc.size,
      [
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
        await previewPDF(data, doc.name)
      }

      else if (action === 1) {
        await showDocumentInfo(doc)
      }

      else if (action === 2) {
        const { outputPath, label } = saveCopy(data, doc.name)

        await info(
          "Saved",
          "Copy saved to " + label + ":\n\n" + getFileName(outputPath)
        )
      }

      else if (action === 3) {
        await exportPDF(data, doc.name)
      }

      else if (action === 4) {
        await sharePDF(data, doc.name)
      }

    } catch (error) {
      await info("Error", String((error && error.message) || error))
    }
  }
}

// ---------- main ----------

async function main() {
  const action = await choose(
    APP_NAME + " " + VERSION,
    "Select a PDF document to get started.",
    ["Choose PDF", "About"]
  )

  if (action === 1) {
    await info(
      APP_NAME,
      "PDF document utility for Scriptable.\n\n" +
      "OCR: Disabled\n" +
      "Platform: iOS\n" +
      "Version: " + VERSION
    )
    return
  }

  if (action !== 0) return

  const path = await selectPDF()

  if (!path) {
    await info("No document", "No PDF document was selected.")
    return
  }

  const data = readPDF(path)

  await documentMenu(path, data)
}

// ---------- execute ----------

try {
  await main()

} catch (error) {
  await info("Application Error", String((error && error.message) || error))

} finally {
  Script.complete()
}
