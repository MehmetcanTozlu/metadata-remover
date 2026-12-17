# Metadata Remover

A [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) script for iPhone that strips all embedded data from photos:

- GPS location
- Capture date and time
- Device make, model, lens and software
- EXIF, IPTC and XMP blocks
- C2PA / Content Credentials ("made with AI" labels)

The script re-encodes the image from its pixels as a new JPEG, so none of the original file's metadata is carried over to the copy. Everything runs on the device; photos are never uploaded anywhere.

## Installation

1. Install **Scriptable** from the App Store (free).
2. In Scriptable, tap **+** to create a new script, paste the code below and run it once. Replace `YOUR_USERNAME` with your GitHub username:

   ```js
   const r = new Request("https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/metadata-remover.js")
   const code = await r.loadString()
   const fm = FileManager.iCloud()
   fm.writeString(fm.joinPath(fm.documentsDirectory(), "Metadata Remover.js"), code)
   ```

   A script called **Metadata Remover** appears in the list. You can delete the installer script afterwards.
   (Alternatively, copy the contents of `metadata-remover.js` and paste them into a new script directly.)
3. Open **Metadata Remover**, tap the **⚙︎ / ⓘ** (Script Settings) icon at the bottom, and under **Share Sheet Inputs** enable **Images** and **File URLs**.
4. Allow Scriptable to access Photos when asked on first use.

## Usage

**From any other app** (Photos, WhatsApp, Instagram, Files…):
Share → **Run Script** → **Metadata Remover** → *Save to Photos* or *Share…*

> If "Run Script" doesn't show up in the share sheet, add it via **More / Edit Actions** at the end of the action row.

**From inside Scriptable:** run the script → *Choose photo*.

## Updating

In `metadata-remover.js`, replace `YOUR_USERNAME` in the `UPDATE_URL` line with your GitHub username. When you push a new version to GitHub, bump the `VERSION` value. On the phone, run the script and tap **Check for updates** to download the new version from GitHub.

## Known limitations

- **In-pixel watermarks are not removed.** Some AI tools, such as Google SynthID, embed an invisible watermark in the image pixels rather than in the metadata. Removing metadata cannot remove it.
- **Output is always JPEG.** HEIC and PNG files are converted to JPEG.
- iOS gives copies saved to Photos a **new date added** in its own library. That date lives only in your device's library, not inside the file.
- The file may keep the **orientation** tag needed to display the image the right way up. It is not personal data.
- iOS share extensions have a memory limit. Sending many high-resolution photos at once may close the extension; if that happens, send them in smaller batches.
