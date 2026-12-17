# Metadata Remover

Two [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) scripts for iPhone:

| Script | What it does |
|---|---|
| `metadata-remover.js` | Strips all embedded data from photos and saves or shares a clean copy. |
| `metadata-viewer.js` | Shows what a photo contains, and what is left after Metadata Remover's clean-up, side by side. |

Metadata Remover strips:

- GPS location
- Capture date and time
- Device make, model, lens, serial number and software
- EXIF, IPTC and XMP blocks
- C2PA / Content Credentials ("made with AI" labels)

It re-encodes the image from its pixels as a new JPEG, so none of the original file's metadata is carried over to the copy. Both scripts run entirely on the device; photos are never uploaded anywhere.

## Installation

1. Install **Scriptable** from the App Store (free).
2. In Scriptable, tap **+** to create a new script, paste the code below and run it once. It installs both scripts:

   ```js
   const base = "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/"
   const fm = FileManager.iCloud()
   for (const [file, name] of [["metadata-remover.js", "Metadata Remover"], ["metadata-viewer.js", "Metadata Viewer"]]) {
     const code = await new Request(base + file).loadString()
     fm.writeString(fm.joinPath(fm.documentsDirectory(), name + ".js"), code)
   }
   ```

   **Metadata Remover** and **Metadata Viewer** appear in the list. You can delete the installer script afterwards.
   (Alternatively, copy the contents of each `.js` file and paste them into new scripts directly.)
3. For **each** of the two scripts: open it, tap the **⚙︎ / ⓘ** (Script Settings) icon at the bottom, and under **Share Sheet Inputs** enable **Images** and **File URLs**.
4. Allow Scriptable to access Photos when asked on first use.

## Usage

### Metadata Remover

**From any other app** (Photos, WhatsApp, Instagram, Files…):
Share → **Run Script** → **Metadata Remover** → *Save to Photos* or *Share…*

**From inside Scriptable:** run the script → *Choose photo*.

### Metadata Viewer

**From Photos or Files:** Share → **Run Script** → **Metadata Viewer**.

A report opens with:

- a summary table: location, capture date, device, lens, software, owner/serial and AI/provenance markers, **before** and **after** clean-up
- every field found, grouped by source (EXIF, GPS, XMP, IPTC, C2PA, PNG text)

"After clean-up" is the photo re-encoded exactly the way Metadata Remover does it, so you can see the result without saving anything.

**From inside Scriptable:** run the script → *Choose a file (Files app)*.

Supported formats: JPEG, HEIC/HEIF/AVIF and PNG.

> If "Run Script" doesn't show up in the share sheet, add it via **More / Edit Actions** at the end of the action row.
>
> In the Photos share sheet, the **Options** button at the top controls what iOS sends. If **Location** is off there, iOS removes the location before the script sees the file. Turn on **All Photos Data** to inspect the original.

## Updating

When you push a new version of a script to GitHub, bump its `VERSION` value. On the phone, run the script and tap **Check for updates** to download the new version.

## Known limitations

- **In-pixel watermarks are neither detected nor removed.** Some AI tools, such as Google SynthID, embed an invisible watermark in the image pixels rather than in the metadata.
- AI detection in Metadata Viewer only looks for known labels in the metadata (IPTC DigitalSourceType, C2PA, tool names). A photo without these labels may still be AI-generated.
- **Remover output is always JPEG.** HEIC and PNG files are converted to JPEG.
- iOS gives copies saved to Photos a **new date added** in its own library. If you open a cleaned copy from Photos in Metadata Viewer, iOS may report that save date; it is not the original capture date.
- A few technical fields may remain after clean-up (orientation, color space, pixel size). They are not personal data.
- iOS share extensions have a memory limit. Sending many high-resolution photos at once may close the extension; if that happens, send them in smaller batches.
