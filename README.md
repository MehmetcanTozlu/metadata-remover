# iPhone Privacy & Market Scripts

A set of [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) scripts for iPhone:

| Script | What it does |
|---|---|
| `metadata-remover.js` | Strips all embedded data from photos and saves or shares a clean copy. |
| `metadata-viewer.js` | Shows what a photo contains, and what is left after clean-up, side by side. |
| `screenshot-cleaner.js` | Crops the status bar (time, battery, carrier, notification icons) and home bar from screenshots and strips metadata. |
| `link-cleaner.js` | Removes tracking parameters from links, unwraps redirect links and expands short links. |
| `market-widget.js` | Home Screen widget: exchange rates, gold/silver/platinum/palladium and fuel prices for your district in Turkey. |

Everything runs on the device. The photo tools never upload anything; the widget and the short-link expander only fetch public data.

## Installation

1. Install **Scriptable** from the App Store (free).
2. In Scriptable, tap **+** to create a new script, paste the code below and run it once. It installs all scripts:

   ```js
   const base = "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/"
   const scripts = [
     ["metadata-remover.js", "Metadata Remover"],
     ["metadata-viewer.js", "Metadata Viewer"],
     ["screenshot-cleaner.js", "Screenshot Cleaner"],
     ["link-cleaner.js", "Link Cleaner"],
     ["market-widget.js", "Market Widget"],
   ]
   const fm = FileManager.iCloud()
   for (const [file, name] of scripts) {
     const code = await new Request(base + file).loadString()
     fm.writeString(fm.joinPath(fm.documentsDirectory(), name + ".js"), code)
   }
   ```

   The scripts appear in the list. You can delete the installer script afterwards.
3. Share sheet settings: open each script, tap the **⚙︎ / ⓘ** (Script Settings) icon at the bottom and under **Share Sheet Inputs** enable:
   - Metadata Remover, Metadata Viewer, Screenshot Cleaner: **Images** and **File URLs**
   - Link Cleaner: **URLs** and **Text**
4. Allow Scriptable to access Photos (and Location, for the widget's fuel prices) when asked.

> If "Run Script" doesn't show up in the share sheet, add it via **More / Edit Actions** at the end of the action row.

## Metadata Remover

Share a photo → **Run Script** → **Metadata Remover** → *Save to Photos* or *Share…*

Removes GPS location, capture date and time, device make/model/lens/serial number, software, EXIF, IPTC and XMP blocks and C2PA / Content Credentials ("made with AI" labels). The image is re-encoded from its pixels as a new JPEG, so none of the original metadata is carried over.

## Metadata Viewer

Open a photo in **Photos** (or **Files**) → Share → **Run Script** → **Metadata Viewer**.

The report shows a before/after summary (location, date, device, lens, software, owner/serial, AI markers) and every field found, grouped by source (EXIF, GPS, XMP, IPTC, C2PA, PNG text). "After clean-up" is the photo re-encoded exactly the way Metadata Remover does it. Supports JPEG, HEIC/HEIF/AVIF and PNG.

Scriptable cannot read the original file when picking from the photo library inside the app, so use the share sheet. In the Photos share sheet, tap **Options** at the top and turn on **All Photos Data** and **Location** to inspect the original.

## Screenshot Cleaner

Share a screenshot → **Run Script** → **Screenshot Cleaner**, then choose:

- **Crop status bar + home bar**
- **Crop status bar only**
- **Don't crop** (metadata is still removed)

The crop size is picked from the screenshot's pixel size, for every iPhone from the SE to the 17 Pro Max. Landscape screenshots, iPad screenshots and unknown sizes are cleaned but not cropped.

## Link Cleaner

Share a link from any app → **Run Script** → **Link Cleaner**. Or copy a link, open the script in Scriptable and tap *Clean link in clipboard*.

The cleaned link is copied to the clipboard. It removes:

- common trackers everywhere: `utm_*`, `fbclid`, `gclid`, `msclkid`, `igsh`, `mc_eid`, `_hsenc`, …
- site-specific trackers: YouTube `si`, X `s`/`t`, Spotify `si`, TikTok share parameters, LinkedIn `trk`, Reddit `share_id`, Google search noise, Trendyol, Hepsiburada and more
- Amazon product links are shortened to `/dp/ASIN`

Redirect links (`google.com/url`, `l.facebook.com`, `l.instagram.com`, YouTube redirects, …) are unwrapped. Short links (`t.co`, `bit.ly`, `amzn.to`, `vm.tiktok.com`, …) are expanded first; this contacts the short-link service once. Set `EXPAND_SHORT_LINKS = false` at the top of the script to turn that off.

It also works in the Shortcuts app with the "Run Script" action; the cleaned text is returned as output.

## Market Widget

Shows:

- **Exchange rates:** USD, EUR, GBP in TRY
- **Precious metals:** gold (gram in TRY and ounce in USD), silver (gram), platinum and palladium (ounce)
- **Fuel:** petrol 95 and diesel for your district (Opet price list)

Green/red arrows show the change since the previous close. Rates and metals come from Yahoo Finance (a few minutes delayed); gram prices are calculated from the ounce price and the USD/TRY rate. Gold, silver and exchange rates are the same everywhere in Turkey; fuel prices differ by province and district.

### Adding the widget

1. Long-press an empty area of the Home Screen until the icons jiggle.
2. Tap **Edit** (top left) → **Add Widget**.
3. Search for **Scriptable**, pick a size (small, medium or large) and tap **Add Widget**.
4. While the icons are still jiggling, tap the new widget (or long-press it → **Edit Widget**):
   - **Script:** Market Widget
   - **When Interacting:** Run Script
   - **Parameter:** optional, see below
5. Tap outside the widget, then **Done**.

### Widget parameter

| Parameter | Shows |
|---|---|
| *(empty)* | small: rates · medium: rates + metals · large: everything |
| `fx` | exchange rates |
| `metals` | precious metals |
| `fuel` | fuel prices for your current location |
| `metals,fuel` | any combination, comma separated |
| `fuel,city:Giresun` | fuel prices for another city |
| `fuel,city:Giresun/Bulancak` | fuel prices for a district |

You can add several Market Widgets with different parameters, e.g. one small `metals` widget and one small `fuel` widget.

**Another city without changing the widget:** open Market Widget in Scriptable → *Prices for another city…* and type a city (and optionally a district).

iOS decides how often widgets refresh, usually every 15–30 minutes. Tap the widget to open a large live view with the latest prices.

## Updating

When you push a new version of a script to GitHub, bump its `VERSION` value. On the phone, run the script and tap **Check for updates** to download the new version. (Market Widget: run it from the Scriptable list, not from the widget.)

## Known limitations

- **In-pixel watermarks are neither detected nor removed.** Some AI tools, such as Google SynthID, embed an invisible watermark in the image pixels rather than in the metadata.
- AI detection in Metadata Viewer only looks for known labels in the metadata. A photo without these labels may still be AI-generated.
- **Metadata Remover output is always JPEG.** HEIC and PNG files are converted to JPEG.
- iOS gives copies saved to Photos a **new date added** in its own library. If you open a cleaned copy from Photos in Metadata Viewer, iOS may report that save date; it is not the original capture date.
- A few technical fields may remain after clean-up (orientation, color space, pixel size). They are not personal data.
- Market data comes from unofficial public endpoints (Yahoo Finance, Opet). If one changes, the widget shows the last cached prices and "some prices offline" until the script is updated. Metal prices are based on futures and can differ slightly from jewelers' prices.
- iOS share extensions have a memory limit. Sending many high-resolution photos at once may close the extension; send them in smaller batches.
