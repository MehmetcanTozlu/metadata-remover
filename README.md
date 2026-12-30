# iPhone Privacy, Reading, Budget, Market & PDF Scripts

A set of [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) scripts for iPhone:

| Script | What it does |
|---|---|
| `metadata-remover.js` | Strips all embedded data from photos and saves or shares a clean copy. |
| `metadata-viewer.js` | Shows what a photo contains, and what is left after clean-up, side by side. |
| `screenshot-cleaner.js` | Crops the status bar (time, battery, carrier, notification icons) and home bar from screenshots and strips metadata. |
| `link-cleaner.js` | Removes tracking parameters from links, unwraps redirect links and expands short links. |
| `market-widget.js` | Home Screen widget: exchange rates, gold/silver/platinum/palladium and fuel prices for your district in Turkey. |
| `news-reader.js` | Latest news for categories you choose, only from hand-picked quality sources. Reader view and widget. |
| `photo-editor.js` | Full-screen photo editor: draw, blur, pixelate, add text, then save to Photos or Files. |
| `photo-editor.html` | The photo editor as a web page for Safari (no Scriptable needed), via GitHub Pages: automatic face and private-text blurring, a check before sharing, the photo's metadata, crop, shapes, watermark, merge, screenshot stitching and batch processing. |
| `budget-tracker.js` | Monthly budget: income and expenses by type, what is left in large type, a spending forecast and report, and a widget. |
| `story-reader.js` | English short stories for your level (A1–C2), 5–10 minutes each. Tap a word for its meaning; mark stories as read. |
| `doculens.js` | PDF editor: rotate, delete and reorder pages, merge PDFs, add text, a signature or a watermark; preview, save, export and share. |
| `doculens.html` | The DocuLens editor as a web page (GitHub Pages). The script opens it, and it also works on its own in Safari. |

Everything runs on the device. The photo tools never upload anything; the widgets, the news reader and the short-link expander only fetch public data.

## Installation

1. Install **Scriptable** from the App Store (free).
2. In Scriptable, tap **+** to create a new script, paste the code below and run it once. It installs all scripts:

   ```js
   // Script Installer
   // Downloads / updates all scripts from GitHub

   const base = "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/"

   const scripts = [
     ["metadata-remover.js", "Metadata Remover"],
     ["metadata-viewer.js", "Metadata Viewer"],
     ["screenshot-cleaner.js", "Screenshot Cleaner"],
     ["link-cleaner.js", "Link Cleaner"],
     ["market-widget.js", "Market Widget"],
     ["news-reader.js", "News Reader"],
     ["photo-editor.js", "Photo Editor"],
     ["story-reader.js", "Story Reader"],
     ["budget-tracker.js", "Budget Tracker"],
     ["doculens.js", "DocuLens"],
   ]

   // Fall back to local storage when iCloud is off
   let fm
   try {
     fm = FileManager.iCloud()
     fm.documentsDirectory()
   } catch (e) {
     fm = FileManager.local()
   }

   const dir = fm.documentsDirectory()
   const installed = []
   const failed = []

   for (const [file, name] of scripts) {
     try {
       const req = new Request(base + file)
       req.timeoutInterval = 20
       const code = await req.loadString()
       const status = req.response ? req.response.statusCode : 0

       // Don't write an error page (404 etc.) over a script
       if (status !== 200 || !code || !code.trim()) {
         throw new Error("HTTP " + status)
       }

       fm.writeString(fm.joinPath(dir, name + ".js"), code)
       installed.push(name)
     } catch (error) {
       failed.push(name + " (" + ((error && error.message) || error) + ")")
     }
   }

   const alert = new Alert()
   alert.title = failed.length ? "Installed with errors" : "All scripts installed"
   alert.message =
     "Installed (" + installed.length + "):\n" + (installed.join("\n") || "-") +
     (failed.length ? "\n\nFailed (" + failed.length + "):\n" + failed.join("\n") : "")
   alert.addAction("OK")
   await alert.present()

   Script.complete()
   ```

   The scripts appear in the list. You can delete the installer script afterwards.
3. Share sheet settings: open each script, tap the **⚙︎ / ⓘ** (Script Settings) icon at the bottom and under **Share Sheet Inputs** enable:
   - Metadata Remover, Metadata Viewer, Screenshot Cleaner, Photo Editor: **Images** and **File URLs**
   - Link Cleaner: **URLs** and **Text**
   - DocuLens: **File URLs**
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

## News Reader

Run **News Reader** in Scriptable → *Read news*. Articles from all your categories are listed newest first; tap a category chip to filter, tap an article to open it in reader view.

**Only hand-picked sources.** Each category is fed by a short list of quality publications, not by a news aggregator:

| Category | Sources |
|---|---|
| `ai` | AI Weekly, MIT Technology Review (AI), Import AI, Google DeepMind, OpenAI, Hugging Face, Simon Willison |
| `technology` | Ars Technica, The Verge, MIT Technology Review, IEEE Spectrum, Wired, Hacker News (300+ points) |
| `programming` | Hacker News (200+ points), Lobsters, The Pragmatic Engineer, GitHub Blog, Martin Fowler |
| `python` | Python Insider, Real Python, PyCoder's Weekly, Python Software Foundation, Hacker News "python" (50+ points) |
| `nature` | Nature, Quanta Magazine, NASA Earth Observatory, Mongabay, BBC Science & Environment |
| `animals` | Mongabay, ScienceDaily (Animals, Endangered Animals), Smithsonian Science & Nature |
| `science` | Quanta Magazine, Nature, ScienceDaily |
| `space` | NASA, SpaceNews |
| `security` | Krebs on Security, Schneier on Security, The Hacker News |

The first six are set up by default. Articles older than 7 days are hidden, duplicates are removed and each source shows at most 6 articles, so one busy site doesn't drown the others.

**Your own categories and sources:** *Manage categories* →

- **+ Add category**: type a built-in name (aliases like `animal`, `tech`, `ml`, `coding` work too) or any other name.
- Open a category → **Add a website**: paste a site address (e.g. `aiweekly.co`); its RSS/Atom feed is found automatically.
- **Add a Hacker News keyword**: e.g. `rust`; only stories with 100+ points are shown.
- **Remove a source**, **Delete this category**, **Reset to defaults**.

Your categories are saved in iCloud Drive → Scriptable → `News Reader settings.json`.

**Widget:** add a Scriptable widget (see *Adding the widget* below), choose **News Reader** as the script and type a category name as the parameter (e.g. `ai`), or leave it empty for all categories. In medium and large widgets each headline opens its article; tapping elsewhere opens the reader on that category.

## Photo Editor

Run **Photo Editor** in Scriptable and choose **Open editor in Safari** (recommended): the editor opens as a web page in Safari, see [Photo Editor in Safari](#photo-editor-in-safari-web-version). The menu also has the built-in Scriptable editor (choose from Photos, the latest screenshot or a file); on iOS 27 it can show only a black screen. From the share sheet (**Run Script** → **Photo Editor**) you can pick either; in Safari, choose the photo again.

| Tool | Use |
|---|---|
| **Draw** | Freehand pen, 7 colors, adjustable width |
| **Blur** | Paint over an area to blur it |
| **Pixelate** | Drag a box; turns the area into large blocks. Best for faces, plates and names (blur can sometimes be partly reversed, pixelation this coarse cannot) |
| **Text** | Tap where the text goes, type, tap *Add*. Drag the text to move it; change color and size while it is selected |

**Undo / Redo** at the top left. **Save** stores a copy in Photos, **Files** lets you pick a folder. You can save several times while editing; close the editor with Scriptable's *Close* button. **Full quality:** the saved photo is the original at full resolution; only the pixels you edited are changed, every other pixel stays exactly as it was. While you edit, the screen shows a working copy of at most 2048 px, or smaller if the web view is short on memory (full-size canvases use more memory than iOS gives Scriptable's web view); when you save, your edits are scaled onto the full-resolution original, so the photo itself keeps all its detail. Saved copies contain no metadata.

If the photo does not appear, the editor shows what it is doing (version, photo size, step); send a screenshot of that screen when reporting the problem.

**Widget:** add a Scriptable widget with *Script: Photo Editor* (steps under [Adding the widget](#adding-the-widget)). Tapping it opens the editor in Safari.

### Photo Editor in Safari (web version)

The editor also runs as a web page in Safari, with no Scriptable needed. The Scriptable script and its widget open this page, because on iOS 27 Scriptable's own web view can show the editor as a black screen.

**One-time setup:** on GitHub open the repository → **Settings** → **Pages** → *Build and deployment*: Source **Deploy from a branch**, Branch **main** and **/ (root)** → **Save**. After a few minutes the editor is at:

`https://mehmetcantozlu.github.io/metadata-remover/photo-editor.html`

The start screen offers **Edit a photo**, **Check before sharing**, **Merge photos**, **Stitch screenshots** and **Batch**. To edit: choose a photo → edit → **Save** → **Save to Photos…** (opens the share sheet; pick *Save Image*) or **Download to Files**. To use it like an app: Safari → Share → **Add to Home Screen**.

**Editor tools** (scroll the bottom bar for all of them):

| Tool | Use |
|---|---|
| **Draw, Blur, Pixelate, Text** | As in the Scriptable editor above |
| **Auto** | **Faces** finds every face; **Text** finds phone numbers, emails, IBANs, card numbers, Turkish ID numbers and licence plates. Found areas get a red frame (tap one to skip it); **Hide** blurs or pixelates them all in one step (one Undo brings them back) |
| **Shapes** | Arrow, box, highlighter marker and numbered markers (1, 2, 3…) in any color and width |
| **Crop** | Free or fixed shape (1:1, 4:5, 3:4, 9:16, 16:9); drag the corners or move the frame, then **Apply**. **⟲ ⟳** rotate, **⇋** mirrors. Undo reverts the last crop/rotation |
| **Mark** | Watermark text, tiled, in the corner or in the middle, with size, opacity and color. Useful on ID copies ("Only for X Bank, 2026") |

**ⓘ button** (top right of the photo): lists everything stored in the file: location (with a map link), date taken, device and lens, names (artist, owner, creator), software, AI/provenance markers and every other EXIF, GPS, XMP, IPTC tag. It turns orange when the photo contains its location. Saved copies contain none of it. (When a photo is chosen from the Photos library, iOS may leave the location out of the file Safari receives; photos chosen from Files keep it.)

**Check before sharing**: choose a photo and one screen checks its location and other metadata, faces and private text, then says **✓ Looks clean** or lists what it found (numbers are shown masked). **Clean all & save** blurs every face and private text item and saves a copy without metadata; **Clean & keep editing** does the same and leaves you in the editor.

**Automatic detection runs on the phone's processor** (WebAssembly; no GPU or graphics chip needed) and the photo is never uploaded:
- Faces: the YuNet face detector from OpenCV Zoo (MIT licence, 230 KB, in `models/face-detector.onnx`), run with ONNX Runtime Web. Big photos are also checked in four overlapping parts, so small faces in group photos are found.
- Text: Tesseract.js (Apache 2.0). Licence plates are found from their text (Turkish plates such as *34 ABC 123*, and *AB-123-CD* / *AB12 CDE* styles), so a plate must be readable in the photo.
- The two libraries are downloaded from jsDelivr the first time (about 3 MB for faces, about 5 MB for text) and then cached by Safari. Finding text takes a few seconds.
- Detection can miss things (faces in profile or very small, blurry or angled text): always look at the result before sharing.

**Stitch screenshots**: choose 2 or more scrolling screenshots in order (top to bottom). The status bar and fixed bars at the top and bottom are kept once, the part two screenshots share is found automatically, and the long image opens in the editor (e.g. to blur names in a chat). Very long results are scaled to stay within Safari's 16 MP limit.

**Batch**: choose many photos and pick the size (original, 4096, 2048 or 1080 px on the longest side), JPEG quality, an optional watermark and **Blur faces**. **Process** makes clean copies without metadata; **Save N photos to Photos…** saves them all at once from the share sheet, or **Download all to Files**.

**Merge photos** puts 2–6 photos together in one picture:

1. Tap **Merge photos** and choose how many (2–6). The screen is split into that many boxes, e.g. 4 → two on top, two below.
2. Tap **Upload** in each box to choose its photo, or **Add photos** to pick several at once (they fill the empty boxes in order). **↻** replaces a photo.
3. Adjust if you like:
   - **Layout** switches the arrangement (2: side by side or stacked; 3: one on top and two below, two and one, in a row or in a column; 4: 2·2, 1·3, 3·1, in a row; 5: 2·3 or 3·2; 6: 3·3 or 2·2·2).
   - **Even grid** gives every box the shape of your photos (square photos make squares, portrait photos tall boxes); drag a photo inside its box to choose what is shown. **Whole photos** keeps each photo's own shape, with nothing cropped.
   - **Border** none, thin or thick, in **White** or **Black**.
4. Tap **Merge**. The result opens in the editor, where you can draw, blur or add text, then **Save** as usual. **Home** goes back to the start screen.

The merged picture is built from the full-resolution photos, up to about 16 megapixels in total (Safari's canvas limit), at maximum JPEG quality.

- Your photo never leaves the phone: everything happens in Safari, nothing is uploaded.
- Photos up to about 16 megapixels (all normal 12 MP iPhone photos) are saved at full resolution; 24/48 MP photos are saved at about 16 MP, Safari's canvas limit. Saved at maximum JPEG quality, with no location or other metadata.
- `photo-editor.html` is generated from the editor in `photo-editor.js`, the files in `tools/web/` and the metadata parser in `metadata-viewer.js`: after changing any of them, run `python3 tools/build-web-editor.py`. Upload `models/face-detector.onnx` too: the page loads it from the same site.

## Budget Tracker

Run **Budget Tracker** in Scriptable. The first time, enter your **monthly budget** (for example your salary): it is added as income at the start of every month. Leave it empty if you prefer to add income yourself.

The main screen shows the budget period (‹ › switch to earlier periods), then:

- **What is left** in large type (green, or red when you have spent more than your income), and under it, smaller, the month's **Income ↑** and **Expenses ↓**. Every expense is subtracted from income automatically.
- How much of the budget is spent, the days left and how much you can safely spend per day.
- **➖ Add expense**: pick the type, type the amount (`250`, `99.90` and `1.250,50` all work) and an optional note. **Save with another date…** for an earlier day.
- **➕ Add income**: monthly budget, salary, side income, gift or other.
- **🔄 New period · reset to 0**: start again from zero today, e.g. when your new salary arrives. You can **carry over** what is left (it becomes an income entry in the new period) or start from zero, then enter the new income. Earlier entries are never deleted: earlier periods stay viewable with ‹ and are used in the analysis.
- The period's entries, newest first. Tap one to edit its amount, note, type or date, or to delete it.

**Budget periods:** until you first tap **New period**, a period is a calendar month and the monthly budget is added on the 1st. From the first reset on, a period runs from one **New period** to the next (for example payday to payday), the monthly budget is no longer added automatically (it is suggested as the income when you start a new period), and the forecast expects a period to last about a month. Entries dated on the day of a reset belong to the new period. **Settings → Undo last “New period”** joins a period back to the one before (a carried-over amount is removed, so nothing counts twice).

Expense types: 🛒 Groceries, 🍽️ Food & dining, 🚌 Transport, 💡 Electricity, 🚰 Water, 🔥 Heating & gas, 🌐 Internet, 📱 Phone, 🏠 Rent, 🎬 Entertainment, 💊 Health, 👕 Clothing, 📦 Other.

**📊 Analyze** shows a simple report in tables:

| Section | Shows |
|---|---|
| In short | Whether you will end the month with money left or overspend, the safe daily amount, bills still to come, your largest expense and the weekday you spend most |
| Summary | Income, spent so far, left now, average spent a day, bills still expected, expected spending and balance at month end, safe to spend a day |
| By category | Spent so far, share and expected total for the month per type |
| By weekday | Average spending per weekday over the last 90 days (bills not counted) |
| Last 7 days | Spending per day |
| Months / Periods | Income, spending and savings for the last 6 periods |

How the forecast works: bills (electricity, water, heating, internet, phone, rent) come once a period. One already paid counts as done; one not paid yet is expected at its average over the previous three periods. Everything else continues at this period's daily pace for the days left (in the first week, earlier periods' pace is mixed in). **Copy report as text** copies the report to paste anywhere.

**⚙️ Settings:** monthly budget, undo last new period, currency (TRY, USD, EUR, GBP or any three-letter code), **Export as CSV** (to Files, opens in Numbers or Excel), delete all data, preview widget, check for updates.

**Widget:** add a Scriptable widget with *Script: Budget Tracker*. Small: what is left, income, expenses and the safe daily amount. Medium/large: also your top expenses and an **➖ Add expense** button. On the Lock Screen: what is left (inline, rectangular) or the share left (circular).

**Home Screen icon:** in Shortcuts, make a shortcut with Scriptable's **Run Script** action, pick *Budget Tracker*, turn on **Show When Run**, then **Add to Home Screen**. Put `expense` or `income` in the action's **Parameter** to open straight into adding an expense or income.

Your data is saved in iCloud Drive → Scriptable → `Budget Tracker.json`, so it is kept when you update the script and shared with your other devices.

## Story Reader

Run **Story Reader** in Scriptable. The first time, choose your level (A1–C2); you can switch level any time with the buttons at the top of the reader.

- Every story takes about **5–10 minutes** to read at its level.
- **✓ Read** marks the story as read: it will never be shown again and the next unread story opens. **Skip** shows another story without marking it.
- **Tap any word** to see its meaning, pronunciation and examples, plus a translation (Turkish by default; change `TRANSLATE_TO` at the top of the script, or set it to `""` for English definitions only).
- **A− / A+** change the text size. Your level, text size and read stories are saved in iCloud Drive → Scriptable → `Story Reader settings.json`.
- When you finish every story of a level, you can move to the next level or read the level again.

**Where the stories come from:** 201 public-domain stories from Project Gutenberg: children's readers and fables (Baldwin, Aesop for Children, Sara Cone Bryant, Beatrix Potter), fairy tales and myths (Grimm, Andersen, Perrault, Lang, Kipling) and classic short stories (O. Henry, Saki, Kate Chopin, Jack London, Joyce, Chekhov, Hawthorne, Poe, Gilman).

| Level | Stories | Mostly |
|---|---|---|
| A1 | 36 | simple retold history stories and fables |
| A2 | 37 | fables, folk tales, simple fairy tales |
| B1 | 28 | fairy tales and fables |
| B2 | 22 | fairy tales, myths, first short stories |
| C1 | 29 | Saki, O. Henry, Kipling, myths |
| C2 | 49 | Saki, Poe, Hawthorne, O. Henry, Joyce |

Levels are estimated from sentence length, word length and how rare the words are (`tools/build-stories.py`), so they are approximate. A1 and A2 use the simplest classic texts available, written for children; they are easier than the other levels but not modern graded readers. Stories are downloaded per level from this repository and kept on the phone for offline reading.

To rebuild the library (e.g. after adding books to `BOOKS` in the build script): `python3 tools/build-stories.py`, then upload the `stories/` folder.

**Widget:** add a Scriptable widget with *Script: Story Reader* (steps under [Adding the widget](#adding-the-widget)). It shows your level, how many stories you have read and **today's story** (title, author, minutes; medium and large sizes also show the opening lines). Tapping it opens that story. Today's story stays the same all day until you mark it as read; *Read today's story* in the app opens the same one. Lock Screen widgets work too. Run the app once while online before adding the widget, so the stories are on the phone.

## DocuLens

Run **DocuLens** in Scriptable → *Choose PDF*, or share a PDF from Files, Mail or Safari → **Run Script** → **DocuLens**. Then:

- **Edit PDF**: opens the editor (below). When you tap **Save** there, the edited PDF goes to the Files app, and DocuLens keeps working with the edited version, so you can preview or share it after closing the editor.
- **Preview PDF**: opens the document full screen.
- **Document Information**: file name, format and size.
- **Save a Copy**: saves `Copy_<name>.pdf` to iCloud Drive → Scriptable (or On My iPhone → Scriptable when iCloud is off). An existing copy is never overwritten; a number is added instead.
- **Export to Files**: pick any folder in the Files app.
- **Share PDF**: opens the share sheet. If an app receives only the file path as text, use *Export to Files* instead.

### Editing

| Tool | Use |
|---|---|
| **Rotate** | Turns the selected page 90° clockwise |
| **◀ Move / Move ▶** | Moves the selected page one place earlier or later |
| **Delete** | Removes the selected page |
| **Add PDF** | Adds every page of another PDF at the end (merge) |
| **Edit page** | Opens the selected page large (zoom with **+** / **−**). **Tap a word** to correct it: a box covers exactly that word in the page's own color (also on tinted backgrounds), and you type the correct text, which sits on the original line at a matching size. Choose from about 70 **fonts** (the iPhone's own, plus free web fonts with Turkish letters marked ↓, downloaded the first time you use them), **bold**, **italic**, the text **size** (type any value such as 15.5, or use A− / A+), text color and box color (A = page color, white, black, or none). Type the box's exact **width × height** in points, or drag the handles on each side and the corner: there is no minimum or maximum, even a 1 × 1 box works. The text always stays inside the box: if the box gets too small for it, it is drawn smaller, and it grows back to your size when the box gets bigger. **Align** places it left, center or right and top, middle or bottom. **Fit** shrinks the box back around its text. **Box** adds an empty cover box, **Text** a text without a box, **Signature** your signature drawn with a finger. Drag to move, tap a box to change it, **✕** to remove it, then **Apply** |
| **Watermark** | Puts a diagonal text on every page, with color, size and opacity (e.g. "Only for X Bank, 2026") |

Tap a page to select it (double-tap opens it for editing). **Undo** reverts the last change, up to 15 steps.

Corrections cover the old text rather than changing it inside the PDF (that is how PDF works, see the question below). New text and signatures are added as sharp images, so every language and emoji works, but they are not selectable or searchable afterwards. If the new word is shorter, a small gap stays where the old one was; the font is the closest one you pick, not necessarily the PDF's own. For a perfect result, fix the original document (Word, Pages, Google Docs…) and export the PDF again. Password-protected PDFs cannot be edited.

**Why can't the existing text just be edited?** A PDF stores each page as drawing instructions ("draw these letters at this spot"), not as paragraphs. Words are often split into pieces, fonts usually contain only the letters the document uses, and nothing reflows when text gets longer. Desktop editors guess their way around this; DocuLens covers and rewrites instead.

**In Safari:** DocuLens → *Edit in Safari*, or open `https://mehmetcantozlu.github.io/metadata-remover/doculens.html` (Safari → Share → **Add to Home Screen** to use it like an app). Choose the PDF there; **Save** → *Share / Save to Files…* or *Download*. This also works when the editor inside Scriptable shows a black screen.

The PDF never leaves the phone. The editor uses pdf-lib (MIT) to change the PDF and pdf.js (Apache 2.0) to show its pages; both are downloaded from jsDelivr the first time (about 2.5 MB) and then cached. GitHub Pages must be turned on for the repository (see [Photo Editor in Safari](#photo-editor-in-safari-web-version)); `doculens.html` is a plain file, nothing needs to be built.

## Market Widget

Shows:

- **Exchange rates:** USD, EUR, GBP in TRY
- **Precious metals:** gold (gram in TRY and ounce in USD), silver (gram), platinum and palladium (ounce)
- **Fuel:** petrol 95, diesel and LPG for your district (Opet price list)

Green/red arrows show the change since the previous close. Rates and metals come from Yahoo Finance (a few minutes delayed); gram prices are calculated from the ounce price and the USD/TRY rate. Gold, silver and exchange rates are the same everywhere in Turkey; fuel prices differ by province and district.

### Adding the widget

1. Long-press an empty area of the Home Screen until the icons jiggle.
2. Tap **Edit** (top left) → **Add Widget**.
3. Search for **Scriptable**, pick a size (small, medium or large) and tap **Add Widget**.
4. While the icons are still jiggling, tap the new widget (or long-press it → **Edit Widget**):
   - **Script:** Market Widget (or News Reader / Story Reader / Photo Editor / Budget Tracker)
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

Running the installer again downloads the latest version of every script (your saved data, such as `Budget Tracker.json`, is kept). To update one script: when you push a new version of a script to GitHub, bump its `VERSION` value. On the phone, run the script and tap **Check for updates** to download the new version. (Market Widget: run it from the Scriptable list, not from the widget.)

## Known limitations

- **In-pixel watermarks are neither detected nor removed.** Some AI tools, such as Google SynthID, embed an invisible watermark in the image pixels rather than in the metadata.
- AI detection in Metadata Viewer only looks for known labels in the metadata. A photo without these labels may still be AI-generated.
- **Metadata Remover output is always JPEG.** HEIC and PNG files are converted to JPEG.
- iOS gives copies saved to Photos a **new date added** in its own library. If you open a cleaned copy from Photos in Metadata Viewer, iOS may report that save date; it is not the original capture date.
- A few technical fields may remain after clean-up (orientation, color space, pixel size). They are not personal data.
- News feeds and market data come from public endpoints that can change. If a feed stops working, News Reader keeps showing its last downloaded articles; remove or replace the source under *Manage categories*.
- Market data comes from unofficial public endpoints (Yahoo Finance, Opet). If one changes, the widget shows the last cached prices and "some prices offline" until the script is updated. Metal prices are based on futures and can differ slightly from jewelers' prices.
- iOS share extensions have a memory limit. Sending many high-resolution photos at once may close the extension; send them in smaller batches.
