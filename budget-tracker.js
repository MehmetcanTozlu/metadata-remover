// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: green; icon-glyph: wallet;

// Budget Tracker
// Track income and expenses month by month. Your remaining budget is shown in
// large type at the top, with the month's income and expenses below it.
// Expenses are subtracted from income automatically. "Analyze" forecasts how
// much you will spend by the end of the month, how much you can safely spend
// per day, and shows your spending by category, weekday and month.
// Add it as a Home Screen or Lock Screen widget to see what is left.
// Your data stays in iCloud Drive → Scriptable → "Budget Tracker.json".

const VERSION = "1.2.1"

const UPDATE_URL =
  "https://raw.githubusercontent.com/MehmetcanTozlu/metadata-remover/main/budget-tracker.js"
const DATA_FILE = "Budget Tracker.json"

// "fixed" bills usually come once a month; the forecast treats them that way.
const EXPENSE_TYPES = [
  { id: "groceries", name: "Groceries", icon: "🛒" },
  { id: "food", name: "Food & dining", icon: "🍽️" },
  { id: "transport", name: "Transport", icon: "🚌" },
  { id: "electricity", name: "Electricity", icon: "💡", fixed: true },
  { id: "water", name: "Water", icon: "🚰", fixed: true },
  { id: "heating", name: "Heating & gas", icon: "🔥", fixed: true },
  { id: "internet", name: "Internet", icon: "🌐", fixed: true },
  { id: "phone", name: "Phone", icon: "📱", fixed: true },
  { id: "rent", name: "Rent", icon: "🏠", fixed: true },
  { id: "entertainment", name: "Entertainment", icon: "🎬" },
  { id: "health", name: "Health", icon: "💊" },
  { id: "clothing", name: "Clothing", icon: "👕" },
  { id: "other", name: "Other", icon: "📦" },
]
const INCOME_TYPES = [
  { id: "budget", name: "Monthly budget", icon: "💰" },
  { id: "carry", name: "Carried over", icon: "🔁", hidden: true },
  { id: "salary", name: "Salary", icon: "💼" },
  { id: "side", name: "Side income", icon: "➕" },
  { id: "gift", name: "Gift", icon: "🎁" },
  { id: "other-in", name: "Other income", icon: "💵" },
]
const CURRENCIES = ["TRY", "USD", "EUR", "GBP"]
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

const GREEN = new Color("#30d158"), RED = new Color("#ff453a"), GREY = new Color("#8e8e93")

// ===== DATA =====

const fm = (() => { try { const f = FileManager.iCloud(); f.documentsDirectory(); return f } catch (e) { return FileManager.local() } })()
const dataPath = fm.joinPath(fm.documentsDirectory(), DATA_FILE)

async function loadData() {
  let d = null
  if (fm.fileExists(dataPath)) {
    if (fm.isFileStoredIniCloud && fm.isFileStoredIniCloud(dataPath) && !fm.isFileDownloaded(dataPath)) await fm.downloadFileFromiCloud(dataPath)
    try { d = JSON.parse(fm.readString(dataPath)) } catch (e) { d = null }
    if (!d || typeof d !== "object") {
      // Never start over on top of a file that exists but can't be read:
      // that would overwrite every entry. Keep a copy and stop instead.
      const backup = dataPath.replace(/\.json$/, " (backup).json")
      try { if (!fm.fileExists(backup)) fm.copy(dataPath, backup) } catch (e) {}
      throw new Error(`Could not read ${DATA_FILE}. Nothing was changed; a copy was kept as “${fm.fileName(backup, true)}”. Check the file in iCloud Drive → Scriptable, then run the script again.`)
    }
  }
  if (!d) d = { currency: defaultCurrency(), monthlyBudget: 0, autoMonths: [], resets: [], tx: [], started: false }
  d.tx = d.tx || []; d.autoMonths = d.autoMonths || []; d.resets = d.resets || []
  return d
}
function saveData(d) { fm.writeString(dataPath, JSON.stringify(d)) }
function defaultCurrency() {
  const loc = (Device.locale() || "").replace("-", "_")
  if (/^tr/.test(loc)) return "TRY"
  if (/_US$/.test(loc)) return "USD"
  if (/_GB$/.test(loc)) return "GBP"
  if (/^(de|fr|es|it|nl|pt|fi|el|sk|sl|et|lv|lt)/.test(loc)) return "EUR"
  return "TRY"
}

// The monthly budget is added as income once at the start of every month,
// as long as periods follow calendar months (no "New period" yet).
function addMonthlyBudget(d, month) {
  if (!d.monthlyBudget || d.resets.length || d.autoMonths.includes(month) || month > monthKey(new Date())) return false
  d.autoMonths.push(month)
  d.tx.push({ id: newId(), type: "in", cat: "budget", amount: d.monthlyBudget, note: "", date: month + "-01", auto: true })
  return true
}

function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }
function pad(n) { return String(n).padStart(2, "0") }
function dayKey(dt) { return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) + "-" + pad(dt.getDate()) }
function monthKey(dt) { return dt.getFullYear() + "-" + pad(dt.getMonth() + 1) }
function parseDay(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d) }
function shiftMonth(month, n) { const [y, m] = month.split("-").map(Number); return monthKey(new Date(y, m - 1 + n, 1)) }
function daysIn(month) { const [y, m] = month.split("-").map(Number); return new Date(y, m, 0).getDate() }
function monthName(month) {
  const [y, m] = month.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" })
}
function shortDate(s) { return parseDay(s).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" }) }

function typeOf(t) {
  return (t.type === "in" ? INCOME_TYPES : EXPENSE_TYPES).find((x) => x.id === t.cat) || { id: t.cat, name: t.cat, icon: "•" }
}

// Accepts "1250", "1250.5", "1.250,50", "1,250.50", "₺ 1 250".
function parseAmount(s) {
  s = String(s || "").replace(/[^\d.,-]/g, "")
  if (!s) return NaN
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",")
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ","
    s = s.split(dec === "." ? "," : ".").join("").replace(dec, ".")
  } else if (lastComma >= 0) {
    // "1,250" / "1,250,000" (thousands) vs "12,5" (decimal)
    s = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.split(",").join("") : s.replace(",", ".")
  } else if (lastDot >= 0 && /\.\d{3}$/.test(s) && s.indexOf(".") !== lastDot) {
    s = s.split(".").join("")
  } else if (lastDot >= 0 && /^[1-9]\d{0,2}\.\d{3}$/.test(s)) {
    s = s.replace(".", "") // "1.250" written the Turkish way
  }
  const v = Math.round(parseFloat(s) * 100) / 100
  return v > 0 ? v : NaN
}

let CURRENCY = "TRY"
function money(v, sign) {
  const digits = Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2
  let s
  try { s = new Intl.NumberFormat(undefined, { style: "currency", currency: CURRENCY, minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Math.abs(v)) }
  catch (e) { s = Math.abs(v).toFixed(digits) + " " + CURRENCY }
  return (v < 0 ? "−" : sign && v > 0 ? "+" : "") + s
}

// ===== PERIODS =====
// A budget period is a calendar month until you first tap "New period":
// from then on a period runs from one reset to the day before the next (for
// example from payday to payday). Earlier periods are kept for the analysis.

function addDays(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n) }
function dayDiff(a, b) { return Math.round((parseDay(b) - parseDay(a)) / 86400000) }
function resetsOf(d) { return (d.resets || []).slice().sort() }

function periods(d, today) {
  const resets = resetsOf(d), todayK = dayKey(today)
  const first = d.tx.reduce((m, t) => (t.date < m ? t.date : m), resets[0] || todayK)
  const lastMonth = resets.length ? resets[0].slice(0, 7) : monthKey(today)
  const starts = []
  for (let m = first.slice(0, 7); m <= lastMonth; m = shiftMonth(m, 1)) {
    const s = m + "-01"
    if (!resets.length || s < resets[0]) starts.push(s)
  }
  resets.forEach((r) => { if (!starts.includes(r)) starts.push(r) })
  starts.sort()
  return starts.map((s, i) => {
    const next = starts[i + 1], byMonth = !resets.length || s < resets[0]
    let end
    if (next) end = dayKey(addDays(parseDay(next), -1))
    else if (byMonth) end = s.slice(0, 7) + "-" + pad(daysIn(s.slice(0, 7)))
    else { const p = parseDay(s); end = dayKey(addDays(new Date(p.getFullYear(), p.getMonth() + 1, p.getDate()), -1)) } // about a month
    return { start: s, end, ongoing: !next, byMonth, index: i }
  })
}
function currentPeriod(d, today) { const l = periods(d, today); return l[l.length - 1] }
function dayLabel(s) {
  const dt = parseDay(s), o = { day: "numeric", month: "short" }
  if (dt.getFullYear() !== new Date().getFullYear()) o.year = "numeric"
  return dt.toLocaleDateString("en-US", o)
}
function periodLabel(p) {
  if (p.byMonth && p.start.endsWith("-01") && p.end === p.start.slice(0, 7) + "-" + pad(daysIn(p.start.slice(0, 7)))) return monthName(p.start.slice(0, 7))
  return p.ongoing && !p.byMonth ? "Since " + dayLabel(p.start) : dayLabel(p.start) + " – " + dayLabel(p.end)
}
function periodWord(p) { return p.byMonth ? "month" : "period" }

// ===== NUMBERS =====

function periodTx(d, p) { return d.tx.filter((t) => t.date >= p.start && (p.ongoing || t.date <= p.end)) }
function sum(list) { return Math.round(list.reduce((s, t) => s + t.amount, 0) * 100) / 100 }

function periodTotals(d, p) {
  const list = periodTx(d, p)
  const income = sum(list.filter((t) => t.type === "in")), spent = sum(list.filter((t) => t.type === "out"))
  return { income, spent, left: Math.round((income - spent) * 100) / 100 }
}

// Days of the period that have passed (today counts) and that are left.
function periodDays(p, today) {
  const total = dayDiff(p.start, p.end) + 1, t = dayKey(today)
  if (t < p.start) return { total, passed: 0, left: total }
  const passed = Math.min(total, dayDiff(p.start, t) + 1)
  return { total, passed, left: p.ongoing ? total - passed : 0 }
}

// The forecast. Bills (fixed types) come once a period: one already paid
// counts as done; one not paid yet is expected at its average of the three
// periods before. Everything else is spent day by day: the pace so far
// continues for the days left (early on, the pace of earlier periods helps).
function analyze(d, p, today) {
  const all = periods(d, today)
  const days = periodDays(p, today), tot = periodTotals(d, p), list = periodTx(d, p).filter((t) => t.type === "out")
  const history = all.slice(Math.max(0, p.index - 3), p.index).filter((q) => periodTx(d, q).some((t) => t.type === "out"))
  const byCat = {}
  EXPENSE_TYPES.forEach((c) => { byCat[c.id] = { type: c, spent: 0, expected: 0, upcoming: 0 } })
  list.forEach((t) => { (byCat[t.cat] || byCat.other).spent += t.amount })

  let upcoming = 0, varSpent = 0, histVarDaily = 0
  EXPENSE_TYPES.forEach((c) => {
    const b = byCat[c.id]
    if (c.fixed) {
      const avg = history.length ? history.reduce((s, q) => s + sum(periodTx(d, q).filter((t) => t.type === "out" && t.cat === c.id)), 0) / history.length : 0
      b.upcoming = b.spent > 0 || days.left === 0 ? 0 : Math.round(avg * 100) / 100
      upcoming += b.upcoming
    } else varSpent += b.spent
  })
  if (history.length) {
    histVarDaily = history.reduce((s, q) => {
      const v = sum(periodTx(d, q).filter((t) => t.type === "out" && !typeOf(t).fixed))
      return s + v / periodDays(q, today).total
    }, 0) / history.length
  }
  let rate = days.passed ? varSpent / days.passed : histVarDaily
  if (days.passed && days.passed < 7 && history.length) rate = (varSpent + histVarDaily * (7 - days.passed)) / 7
  const varLeft = rate * days.left
  EXPENSE_TYPES.forEach((c) => {
    const b = byCat[c.id]
    b.expected = c.fixed ? b.spent + b.upcoming : b.spent + (varSpent > 0 ? varLeft * (b.spent / varSpent) : 0)
  })
  const projected = tot.spent + varLeft + upcoming
  const freeToSpend = tot.left - upcoming
  const safeDaily = days.left > 0 ? freeToSpend / days.left : 0

  // Spending per weekday over the last 90 days (average per such day).
  const from = addDays(today, -89)
  const wd = WEEKDAYS.map(() => ({ total: 0, days: 0 }))
  for (let i = 0; i < 90; i++) wd[addDays(from, i).getDay()].days++
  d.tx.forEach((t) => {
    if (t.type !== "out" || typeOf(t).fixed) return
    const dt = parseDay(t.date)
    if (dt >= parseDay(dayKey(from)) && t.date <= dayKey(today)) wd[dt.getDay()].total += t.amount
  })
  const weekdays = wd.map((w, i) => ({ name: WEEKDAYS[i], avg: w.days ? w.total / w.days : 0 }))

  // The last 7 days.
  const last7 = []
  for (let i = 6; i >= 0; i--) {
    const k = dayKey(addDays(today, -i))
    last7.push({ day: k, spent: sum(d.tx.filter((t) => t.type === "out" && t.date === k)) })
  }
  // The last 6 periods, newest first.
  const recent = all.slice(Math.max(0, p.index - 5), p.index + 1).reverse()
    .map((q) => Object.assign({ p: q }, periodTotals(d, q))).filter((q) => q.income || q.spent)

  const cats = Object.values(byCat).filter((b) => b.spent || b.expected || b.upcoming).sort((a, b) => b.expected - a.expected)
  return { p, days, tot, rate, upcoming, projected, endBalance: tot.income - projected, safeDaily, freeToSpend, cats, weekdays, last7, recent, history: history.length }
}

// Short sentences that sum up the analysis.
function insights(a) {
  const out = [], w = periodWord(a.p)
  if (a.days.left > 0 && (a.tot.spent || a.history)) {
    if (a.endBalance >= 0) out.push(`At this pace you will end this ${w} with ${money(a.endBalance)} left.`)
    else out.push(`At this pace you will overspend by ${money(-a.endBalance)} this ${w}.`)
    if (a.safeDaily > 0) out.push(`To stay within budget, spend at most ${money(a.safeDaily)} a day for the next ${a.days.left} days.`)
    else out.push(`Your budget is already used up${a.upcoming ? " once upcoming bills are paid" : ""}.`)
  }
  if (a.upcoming > 0) out.push(`Bills still expected this ${w}: ${money(a.upcoming)}.`)
  const top = a.cats.filter((c) => c.spent > 0).sort((x, y) => y.spent - x.spent)[0]
  if (top && a.tot.spent) out.push(`${top.type.name} is your largest expense (${Math.round(top.spent / a.tot.spent * 100)}%).`)
  const wd = a.weekdays.slice().sort((x, y) => y.avg - x.avg)[0]
  if (wd && wd.avg > 0) out.push(`You spend the most on ${wd.name}s (about ${money(wd.avg)}).`)
  const prev = a.recent[1]
  if (prev && prev.spent && a.days.left === 0) {
    const ch = (a.tot.spent - prev.spent) / prev.spent * 100
    out.push(`You spent ${Math.abs(Math.round(ch))}% ${ch >= 0 ? "more" : "less"} than in ${periodLabel(prev.p)}.`)
  }
  if (!out.length) out.push("Add a few expenses to see a forecast.")
  return out
}

// ===== INPUT =====

async function info(title, message) { const a = new Alert(); a.title = title; a.message = message; a.addAction("OK"); await a.present() }
async function choose(title, message, actions, cancel) {
  const a = new Alert(); a.title = title; if (message) a.message = message
  actions.forEach((x) => a.addAction(x)); a.addCancelAction(cancel || "Cancel")
  return await a.presentSheet()
}
async function confirm(title, message, action) {
  const a = new Alert(); a.title = title; a.message = message; a.addDestructiveAction(action); a.addCancelAction("Cancel")
  return (await a.present()) === 0
}
// Ask for an amount (and a note). Returns null when cancelled.
async function askAmount(title, message, amount, note, withDate) {
  for (;;) {
    const a = new Alert(); a.title = title; a.message = message || ""
    const f = a.addTextField("Amount", amount ? String(amount) : ""); f.setDecimalPadKeyboard()
    if (note !== undefined) a.addTextField("Note (optional)", note || "")
    a.addAction("Save")
    if (withDate) a.addAction("Save with another date…")
    a.addCancelAction("Cancel")
    const i = await a.present()
    if (i < 0) return null
    const v = parseAmount(a.textFieldValue(0))
    if (!isFinite(v)) { await info("Amount", "Type an amount greater than zero, e.g. 250 or 99.90."); continue }
    return { amount: v, note: note !== undefined ? a.textFieldValue(1).trim() : "", otherDate: i === 1 && withDate }
  }
}
async function pickDate(initial) {
  const p = new DatePicker(); p.initialDate = initial
  try { return await p.pickDate() } catch (e) { return null }
}
// The default date for a new entry in the month on screen.
function defaultDay(p, today) {
  const t = dayKey(today)
  if (p.ongoing) return t < p.start ? p.start : t
  return p.end
}

async function addEntry(d, type, p) {
  const types = type === "out" ? EXPENSE_TYPES : INCOME_TYPES
  const shown = types.filter((t) => !t.hidden)
  const i = await choose(type === "out" ? "Expense type" : "Income type", null, shown.map((t) => `${t.icon}  ${t.name}`))
  if (i < 0) return false
  const t = shown[i]
  const v = await askAmount(`${t.icon} ${t.name}`, type === "out" ? "How much did you spend?" : "How much did you receive?", null, "", true)
  if (!v) return false
  let date = defaultDay(p, new Date())
  if (v.otherDate) { const p = await pickDate(parseDay(date)); if (!p) return false; date = dayKey(p) }
  d.tx.push({ id: newId(), type, cat: t.id, amount: v.amount, note: v.note, date })
  saveData(d)
  return true
}

async function editEntry(d, t) {
  const ty = typeOf(t)
  const i = await choose(`${ty.icon} ${ty.name} · ${money(t.amount)}`, `${shortDate(t.date)}${t.note ? " · " + t.note : ""}`,
    ["Change amount or note", "Change type", "Change date"], "Close")
  if (i === 0) {
    const v = await askAmount(ty.name, null, t.amount, t.note || "", false)
    if (!v) return false
    t.amount = v.amount; t.note = v.note
  } else if (i === 1) {
    const types = (t.type === "out" ? EXPENSE_TYPES : INCOME_TYPES).filter((x) => !x.hidden)
    const j = await choose("Type", null, types.map((x) => `${x.icon}  ${x.name}`))
    if (j < 0) return false
    t.cat = types[j].id
  } else if (i === 2) {
    const p = await pickDate(parseDay(t.date)); if (!p) return false
    t.date = dayKey(p)
  } else return false
  saveData(d)
  return true
}

// ===== SCREENS =====

function addText(row, title, subtitle, opts) {
  const c = subtitle == null ? row.addText(String(title)) : row.addText(String(title), String(subtitle))
  opts = opts || {}
  if (opts.font) c.titleFont = opts.font
  if (opts.color) c.titleColor = opts.color
  if (opts.subFont) c.subtitleFont = opts.subFont
  if (opts.subColor) c.subtitleColor = opts.subColor
  if (opts.align === "center") c.centerAligned(); else if (opts.align === "right") c.rightAligned()
  if (opts.weight) c.widthWeight = opts.weight
  return c
}
function header(table, title) {
  const r = new UITableRow(); r.isHeader = true; r.height = 40
  addText(r, title, null, { font: Font.semiboldSystemFont(15), color: GREY })
  table.addRow(r)
}
// Buttons close the table; the screen loop then runs the action.
function button(row, title, onTap, weight) {
  const b = row.addButton(title); b.dismissOnTap = true; b.centerAligned(); b.onTap = onTap
  if (weight) b.widthWeight = weight
  return b
}

// "New period": start again from zero today (e.g. on payday). Entries are
// kept; the earlier period stays in the analysis.
async function startNewPeriod(d) {
  const today = dayKey(new Date()), cur = currentPeriod(d, new Date())
  // Today's entries move to the new period with it, so what is left is
  // counted from the entries before today.
  const before = periodTx(d, cur).filter((t) => t.date < today)
  const tot = { left: Math.round((sum(before.filter((t) => t.type === "in")) - sum(before.filter((t) => t.type === "out"))) * 100) / 100 }
  const movedToday = periodTx(d, cur).filter((t) => t.date === today).length
  if (cur.start === today && resetsOf(d).includes(today)) return info("New period", "A new period already started today. Add your income with “➕ Add income”.")
  const actions = ["Start from zero"]
  if (tot.left > 0) actions.push(`Start and carry over ${money(tot.left)}`)
  const i = await choose("Start a new period?",
    `Left before today: ${money(tot.left)}. The new period starts today at zero; your earlier entries are kept and still used in the analysis.` +
    (movedToday ? ` Today's ${movedToday} entr${movedToday === 1 ? "y moves" : "ies move"} to the new period.` : "") +
    (d.resets.length ? "" : " From now on, periods run from one “New period” to the next (e.g. payday to payday) instead of calendar months."), actions)
  if (i < 0) return false
  d.resets = resetsOf(d).concat([today])
  // On the 1st the automatic monthly budget is dated today and would move to
  // the new period on top of the income asked for below: take it out first.
  const autoToday = d.tx.filter((t) => t.auto && t.cat === "budget" && t.date === today)
  d.tx = d.tx.filter((t) => !autoToday.includes(t))
  if (i === 1) d.tx.push({ id: newId(), type: "in", cat: "carry", amount: tot.left, note: "from " + periodLabel(cur), date: today })
  saveData(d)
  const v = await askAmount("New income", "Your salary or budget for the new period. Skip to add it later.", d.monthlyBudget || null, "", false)
  if (v) { d.tx.push({ id: newId(), type: "in", cat: "salary", amount: v.amount, note: v.note, date: today }); saveData(d) }
  else if (autoToday.length) { d.tx = d.tx.concat(autoToday); saveData(d) } // skipped: keep the budget entry
  return true
}

// Screens work as a loop: tapping a button or row closes the table, the
// action runs (its questions appear on their own), and the table opens again
// with fresh numbers. Changing a table while it is on screen, from inside
// its own button, can leave the buttons unresponsive in Scriptable.
function wait(ms) { return new Promise((r) => Timer.schedule(ms, false, r)) }
async function safely(action) {
  try { await action() } catch (e) { await info("Something went wrong", String(e && e.message ? e.message : e)) }
}

async function mainScreen(d) {
  let index = null // null = the current period
  for (;;) {
    let next = null
    const act = (fn) => () => { next = fn }
    const table = new UITable(); table.showSeparators = true
    if (addMonthlyBudget(d, monthKey(new Date()))) saveData(d)
    const all = periods(d, new Date())
    if (index !== null && index >= all.length - 1) index = null
    const p = all[index === null ? all.length - 1 : index], isCurrent = p.index === all.length - 1
    const tot = periodTotals(d, p), days = periodDays(p, new Date())

    const nav = new UITableRow(); nav.height = 50
    if (p.index > 0) button(nav, "‹", act(() => { index = p.index - 1 }), 15); else addText(nav, " ", null, { weight: 15 })
    addText(nav, periodLabel(p), isCurrent ? null : "earlier period", { font: Font.semiboldSystemFont(17), align: "center", weight: 70, subFont: Font.systemFont(11), subColor: GREY })
    if (!isCurrent) button(nav, "›", act(() => { index = p.index + 1 }), 15); else addText(nav, " ", null, { weight: 15 })
    table.addRow(nav)

    // The remaining budget, large.
    const big = new UITableRow(); big.height = 120
    addText(big, money(tot.left), tot.income ? "left of " + money(tot.income) : `No income yet this ${periodWord(p)}`,
      { font: Font.boldRoundedSystemFont(46), color: tot.left < 0 ? RED : GREEN, subFont: Font.systemFont(14), subColor: GREY, align: "center" })
    table.addRow(big)

    // Income and expenses, smaller.
    const ie = new UITableRow(); ie.height = 64
    addText(ie, money(tot.income), "Income ↑", { font: Font.semiboldSystemFont(19), color: GREEN, subFont: Font.systemFont(13), subColor: GREY, align: "center", weight: 50 })
    addText(ie, money(tot.spent), "Expenses ↓", { font: Font.semiboldSystemFont(19), color: RED, subFont: Font.systemFont(13), subColor: GREY, align: "center", weight: 50 })
    table.addRow(ie)

    if (tot.income > 0 && days.left > 0) {
      const r = new UITableRow(); r.height = 40
      const pct = Math.round(tot.spent / tot.income * 100)
      const safe = Math.max(0, analyze(d, p, new Date()).safeDaily)
      addText(r, `${pct}% spent · ${days.left} day${days.left === 1 ? "" : "s"} left · ${money(safe)} a day safe to spend`, null,
        { font: Font.systemFont(13), color: GREY, align: "center" })
      table.addRow(r)
    }

    const b1 = new UITableRow(); b1.height = 54
    button(b1, "➖ Add expense", act(() => addEntry(d, "out", p)), 50)
    button(b1, "➕ Add income", act(() => addEntry(d, "in", p)), 50)
    table.addRow(b1)
    const b2 = new UITableRow(); b2.height = 54
    button(b2, "📊 Analyze", act(() => analysisScreen(d, p)), 50)
    button(b2, "⚙️ Settings", act(() => settings(d)), 50)
    table.addRow(b2)
    if (isCurrent) {
      const b3 = new UITableRow(); b3.height = 50
      button(b3, "🔄 New period · reset to 0", act(async () => { if (await startNewPeriod(d)) index = null }))
      table.addRow(b3)
    }

    // The period's entries, newest first. Tap one to edit or delete it.
    const list = periodTx(d, p).slice().sort((a, b) => b.date.localeCompare(a.date) || (b.id > a.id ? 1 : -1))
    header(table, `Entries · ${periodLabel(p)} (${list.length})`)
    if (!list.length) {
      const r = new UITableRow(); r.height = 60
      addText(r, "No entries yet", "Tap “Add expense” or “Add income”.", { color: GREY, align: "center", subColor: GREY })
      table.addRow(r)
    }
    list.forEach((t) => {
      const ty = typeOf(t), r = new UITableRow(); r.height = 56
      addText(r, ty.icon, null, { font: Font.systemFont(24), weight: 12, align: "center" })
      addText(r, ty.name, shortDate(t.date) + (t.note ? " · " + t.note : ""), { font: Font.systemFont(16), subFont: Font.systemFont(12), subColor: GREY, weight: 58 })
      addText(r, money(t.type === "in" ? t.amount : -t.amount, true), null, { font: Font.semiboldSystemFont(16), color: t.type === "in" ? GREEN : null, align: "right", weight: 30 })
      r.dismissOnSelect = true
      r.onSelect = act(async () => {
        const i = await choose(`${ty.icon} ${ty.name} · ${money(t.amount)}`, shortDate(t.date) + (t.note ? " · " + t.note : ""), ["Edit", "Delete"], "Close")
        if (i === 0) await editEntry(d, t)
        if (i === 1 && await confirm("Delete this entry?", `${ty.name} · ${money(t.amount)} · ${shortDate(t.date)}`, "Delete")) {
          d.tx = d.tx.filter((x) => x !== t)
          saveData(d)
        }
      })
      table.addRow(r)
    })

    await table.present(false)
    if (!next) return // closed
    await wait(300) // let the table finish closing
    await safely(next)
  }
}

function reportRow(table, cells, opts) {
  opts = opts || {}
  const r = new UITableRow(); r.height = opts.height || 44
  const weights = opts.weights || cells.map(() => Math.round(100 / cells.length))
  cells.forEach((c, i) => {
    const cell = r.addText(String(c))
    cell.widthWeight = weights[i]
    cell.titleFont = opts.bold ? Font.semiboldSystemFont(14) : Font.systemFont(14)
    if (opts.color && opts.color[i]) cell.titleColor = opts.color[i]
    if (i > 0) cell.rightAligned()
  })
  table.addRow(r)
}

async function analysisScreen(d, p) {
  const a = analyze(d, p, new Date())
  const t = new UITable(); t.showSeparators = true
  const title = new UITableRow(); title.height = 60
  addText(title, "Analysis · " + periodLabel(p), `${a.days.passed} of ${a.days.total} days passed`, { font: Font.boldSystemFont(20), subColor: GREY, align: "center" })
  t.addRow(title)

  header(t, "In short")
  insights(a).forEach((s) => {
    const r = new UITableRow(); r.height = Math.max(44, 22 * Math.ceil(s.length / 42))
    addText(r, s, null, { font: Font.systemFont(15) }); t.addRow(r)
  })

  header(t, "Summary")
  const W = [55, 45]
  reportRow(t, ["Income", money(a.tot.income)], { weights: W, color: [null, GREEN] })
  reportRow(t, ["Spent so far", money(a.tot.spent)], { weights: W, color: [null, RED] })
  reportRow(t, ["Left now", money(a.tot.left)], { weights: W, bold: true, color: [null, a.tot.left < 0 ? RED : GREEN] })
  if (a.days.left > 0) {
    reportRow(t, ["Average spent a day", money(a.rate)], { weights: W })
    reportRow(t, ["Bills still expected", money(a.upcoming)], { weights: W })
    reportRow(t, [`Expected spending this ${periodWord(p)}`, money(a.projected)], { weights: W, bold: true })
    reportRow(t, [`Expected left at ${periodWord(p)} end`, money(a.endBalance)], { weights: W, bold: true, color: [null, a.endBalance < 0 ? RED : GREEN] })
    reportRow(t, [`Safe to spend a day (${a.days.left} days)`, money(Math.max(0, a.safeDaily))], { weights: W, bold: true })
  }

  if (a.cats.length) {
    header(t, "By category")
    const CW = [40, 20, 12, 28]
    reportRow(t, ["Type", "Spent", "%", a.days.left ? "Expected" : "Total"], { weights: CW, bold: true, color: [GREY, GREY, GREY, GREY] })
    a.cats.forEach((c) => reportRow(t, [`${c.type.icon} ${c.type.name}`, money(c.spent), a.tot.spent ? Math.round(c.spent / a.tot.spent * 100) + "%" : "–", money(c.expected)], { weights: CW }))
  }

  if (a.weekdays.some((w) => w.avg > 0)) {
    header(t, "By weekday (last 90 days, bills not counted)")
    const max = Math.max(...a.weekdays.map((w) => w.avg))
    ;[1, 2, 3, 4, 5, 6, 0].forEach((i) => {
      const w = a.weekdays[i]
      reportRow(t, [w.name, money(w.avg) + " a day", bar(w.avg, max)], { weights: [32, 38, 30], color: [null, null, w.avg === max ? RED : GREY] })
    })
  }

  header(t, "Last 7 days")
  a.last7.forEach((x) => reportRow(t, [shortDate(x.day), money(x.spent)], { weights: W }))

  if (a.recent.length) {
    header(t, a.recent.every((q) => q.p.byMonth) ? "Months" : "Periods")
    const MW = [31, 23, 23, 23]
    reportRow(t, ["Period", "Income", "Spent", "Saved"], { weights: MW, bold: true, color: [GREY, GREY, GREY, GREY] })
    a.recent.forEach((m) => reportRow(t, [periodLabel(m.p).replace(/ (\d{2})(\d{2})$/, " ’$2"), money(m.income), money(m.spent), money(m.left)], { weights: MW, color: [null, null, null, m.left < 0 ? RED : GREEN] }))
  }

  let copy = false
  const cr = new UITableRow(); cr.height = 54
  button(cr, "Copy report as text", () => { copy = true })
  t.addRow(cr)
  await t.present(false)
  if (copy) { Pasteboard.copyString(reportText(a)); await wait(300); await info("Copied", "The report is on the clipboard; paste it anywhere.") }
}
function bar(v, max) { const n = max ? Math.round(v / max * 8) : 0; return "▇".repeat(n) || "·" }

function reportText(a) {
  const L = [`Budget analysis · ${periodLabel(a.p)}`, ""]
  insights(a).forEach((s) => L.push("• " + s))
  L.push("", `Income: ${money(a.tot.income)}`, `Spent: ${money(a.tot.spent)}`, `Left: ${money(a.tot.left)}`)
  if (a.days.left) L.push(`Expected spending: ${money(a.projected)}`, `Expected left at ${periodWord(a.p)} end: ${money(a.endBalance)}`, `Safe a day: ${money(Math.max(0, a.safeDaily))}`)
  if (a.cats.length) { L.push("", "By category:"); a.cats.forEach((c) => L.push(`  ${c.type.name}: ${money(c.spent)}${a.days.left ? " (expected " + money(c.expected) + ")" : ""}`)) }
  return L.join("\n")
}

async function settings(d) {
  const i = await choose("Settings", `Monthly budget: ${d.monthlyBudget ? money(d.monthlyBudget) : "off"} · Currency: ${d.currency}`,
    ["Monthly budget", "Currency", "Export as CSV", "Delete all data", "Preview widget", "Check for updates"].concat(d.resets.length ? ["Undo last “New period”"] : []), "Close")
  if (i === 0) await askBudget(d, false)
  else if (i === 1) {
    const j = await choose("Currency", null, CURRENCIES.concat(["Other…"]))
    if (j < 0) return
    let code = CURRENCIES[j]
    if (j === CURRENCIES.length) {
      const a = new Alert(); a.title = "Currency code"; a.message = "Three letters, e.g. CHF, JPY, AZN."; a.addTextField("Code", ""); a.addAction("Save"); a.addCancelAction("Cancel")
      if ((await a.present()) < 0) return
      code = a.textFieldValue(0).trim().toUpperCase()
      if (!/^[A-Z]{3}$/.test(code)) return info("Currency", "Use a three-letter code such as CHF.")
    }
    d.currency = CURRENCY = code; saveData(d)
  } else if (i === 2) {
    const rows = [["date", "type", "category", "amount", "currency", "note"]].concat(
      d.tx.slice().sort((a, b) => a.date.localeCompare(b.date)).map((t) => [t.date, t.type === "in" ? "income" : "expense", typeOf(t).name, t.amount, d.currency, t.note || ""]))
    // Excel in Turkish (and most European) locales expects ";" and a decimal
    // comma; the BOM makes it read ş, ğ, ı and emoji as UTF-8.
    const commaDecimal = /^(tr|de|fr|es|it|nl|pt|ru|pl|cs|da|fi|el|sv|nb|hu|ro|sk|sl|hr|bg|uk)/.test(Device.locale() || "")
    const sep = commaDecimal ? ";" : ","
    const cell = (v) => {
      let t = typeof v === "number" ? (commaDecimal ? String(v).replace(".", ",") : String(v)) : String(v)
      if (typeof v !== "number" && /^[=+\-@]/.test(t)) t = "'" + t // not a formula
      return new RegExp('["\\n\\r' + sep + ']').test(t) ? '"' + t.replace(/"/g, '""') + '"' : t
    }
    const csv = "\uFEFF" + rows.map((r) => r.map(cell).join(sep)).join("\r\n")
    try { await DocumentPicker.exportString(csv, "Budget " + dayKey(new Date()) + ".csv") } catch (e) {}
  } else if (i === 3) {
    if (await confirm("Delete all data?", `All ${d.tx.length} entries and your settings will be deleted. This cannot be undone.`, "Delete everything")) {
      d.tx = []; d.autoMonths = []; d.resets = []; d.monthlyBudget = 0; d.started = false; saveData(d)
      await askBudget(d, true)
    }
  } else if (i === 4) await buildWidget(d, "medium").presentMedium()
  else if (i === 5) await update()
  else if (i === 6) {
    const last = resetsOf(d).pop()
    if (await confirm("Undo the last new period?", `The period that started on ${dayLabel(last)} is joined back to the one before. Your entries are kept; only the carried-over amount is removed, since it would count twice.`, "Undo")) {
      d.resets = resetsOf(d).filter((r) => r !== last)
      d.tx = d.tx.filter((t) => !(t.cat === "carry" && t.date === last))
      // Back to calendar months: the income entered at the reset already
      // covers this month, so don't add the monthly budget on top of it.
      const month = monthKey(new Date())
      if (!d.resets.length && !d.autoMonths.includes(month)) d.autoMonths.push(month)
      saveData(d)
    }
  }
}

// Asked on the first run; can be changed in Settings.
async function askBudget(d, first) {
  const a = new Alert()
  a.title = first ? "Welcome to Budget Tracker" : "Monthly budget"
  a.message = (first ? "Enter your budget for the month (e.g. your salary). " : "") +
    (d.resets.length ? "It is suggested as the income when you start a new period. " : "It is added as income at the start of every month, and every expense is subtracted from it. ") +
    "Leave it empty to add income yourself."
  const f = a.addTextField("Monthly budget", d.monthlyBudget ? String(d.monthlyBudget) : ""); f.setDecimalPadKeyboard()
  a.addAction("Save")
  a.addCancelAction(first ? "Skip" : "Cancel")
  const i = await a.present()
  d.started = true
  if (i === 0) {
    const raw = a.textFieldValue(0).trim(), v = parseAmount(raw)
    const month = monthKey(new Date())
    if (!raw) d.monthlyBudget = 0
    else if (isFinite(v)) {
      d.monthlyBudget = v
      // Update this month's automatic entry, or add it.
      const cur = d.tx.find((t) => t.cat === "budget" && (t.auto || t.date === month + "-01") && t.date.startsWith(month))
      if (cur && !d.resets.length) cur.amount = v
      else if (!d.resets.length) { d.autoMonths = d.autoMonths.filter((m) => m !== month); addMonthlyBudget(d, month) }
    } else await info("Monthly budget", "Type an amount greater than zero.")
  }
  saveData(d)
}

// ===== WIDGET =====

function buildWidget(d, family) {
  const p = currentPeriod(d, new Date()), tot = periodTotals(d, p), days = periodDays(p, new Date())
  const w = new ListWidget()
  w.url = URLScheme.forRunningScript()
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000)
  const leftColor = tot.left < 0 ? RED : GREEN
  // Safe to spend a day: what is left after the bills still expected, per day left.
  const daily = days.left > 0 ? Math.max(0, analyze(d, p, new Date()).safeDaily) : 0

  if (family === "accessoryInline") { w.addText(`💰 ${money(tot.left)} left`); return w }
  if (family === "accessoryCircular") {
    const pct = tot.income ? Math.max(0, Math.round((1 - tot.spent / tot.income) * 100)) : 0
    w.addAccessoryWidgetBackground = true
    const t = w.addText(pct + "%"); t.font = Font.boldRoundedSystemFont(18); t.centerAlignText()
    const s = w.addText("left"); s.font = Font.systemFont(10); s.centerAlignText()
    return w
  }
  if (family === "accessoryRectangular") {
    const a = w.addText("Budget"); a.font = Font.semiboldSystemFont(12)
    const b = w.addText(money(tot.left)); b.font = Font.boldRoundedSystemFont(20); b.minimumScaleFactor = 0.6
    const c = w.addText(`Spent ${money(tot.spent)}`); c.font = Font.systemFont(11)
    return w
  }

  const g = new LinearGradient(); g.colors = [new Color("#1c1c1e"), new Color("#2c2c2e")]; g.locations = [0, 1]; w.backgroundGradient = g
  w.setPadding(14, 14, 14, 14)
  const body = w.addStack(); body.layoutHorizontally()
  const left = body.addStack(); left.layoutVertically()
  const lab = left.addText("BUDGET · " + (p.byMonth ? monthName(p.start.slice(0, 7)).split(" ")[0] : "since " + dayLabel(p.start)).toUpperCase()); lab.font = Font.semiboldSystemFont(10); lab.textColor = GREY
  left.addSpacer(4)
  const big = left.addText(money(tot.left)); big.font = Font.boldRoundedSystemFont(family === "small" ? 26 : 30); big.textColor = leftColor; big.minimumScaleFactor = 0.5; big.lineLimit = 1
  const sub = left.addText(tot.income ? "left of " + money(tot.income) : "No income yet"); sub.font = Font.systemFont(11); sub.textColor = GREY; sub.lineLimit = 1; sub.minimumScaleFactor = 0.7
  left.addSpacer()
  const inc = left.addText("↑ " + money(tot.income)); inc.font = Font.semiboldSystemFont(12); inc.textColor = GREEN; inc.lineLimit = 1; inc.minimumScaleFactor = 0.7
  const exp = left.addText("↓ " + money(tot.spent)); exp.font = Font.semiboldSystemFont(12); exp.textColor = RED; exp.lineLimit = 1; exp.minimumScaleFactor = 0.7
  if (days.left > 0 && tot.income) { const dl = left.addText(money(daily) + " a day safe"); dl.font = Font.systemFont(11); dl.textColor = Color.white(); dl.lineLimit = 1; dl.minimumScaleFactor = 0.7 }

  if (family !== "small") {
    body.addSpacer(14)
    const right = body.addStack(); right.layoutVertically()
    const h = right.addText("TOP EXPENSES"); h.font = Font.semiboldSystemFont(10); h.textColor = GREY
    right.addSpacer(4)
    const cats = {}
    periodTx(d, p).filter((t) => t.type === "out").forEach((t) => { cats[t.cat] = (cats[t.cat] || 0) + t.amount })
    const top = Object.keys(cats).sort((a, b) => cats[b] - cats[a]).slice(0, family === "large" ? 8 : 4)
    if (!top.length) { const n = right.addText("No expenses yet"); n.font = Font.systemFont(12); n.textColor = GREY }
    top.forEach((id) => {
      const ty = EXPENSE_TYPES.find((x) => x.id === id) || { icon: "•", name: id }
      const r = right.addStack(); r.layoutHorizontally(); r.centerAlignContent()
      const a = r.addText(ty.icon + " " + ty.name); a.font = Font.systemFont(12); a.textColor = Color.white(); a.lineLimit = 1
      r.addSpacer()
      const b = r.addText(money(cats[id])); b.font = Font.semiboldSystemFont(12); b.textColor = Color.white(); b.lineLimit = 1
      right.addSpacer(3)
    })
    right.addSpacer()
    const add = right.addStack(); add.url = URLScheme.forRunningScript() + "?add=expense"
    add.backgroundColor = new Color("#3a3a3c"); add.cornerRadius = 8; add.setPadding(4, 10, 4, 10)
    const at = add.addText("➖ Add expense"); at.font = Font.semiboldSystemFont(12); at.textColor = Color.white()
  }
  return w
}

// ===== UPDATE / MAIN =====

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
  if (status !== 200 || !code.includes("Budget Tracker")) throw new Error(`Could not download from GitHub (HTTP ${status}).`)
  const m = code.match(/const VERSION = "([^"]+)"/)
  const remote = m ? m[1] : "?"
  if (!isNewerVersion(remote, VERSION, code)) return info("Up to date", `You are already on the latest version (${VERSION}).`)
  const path = module.filename
  const f = path.includes("Mobile Documents") ? FileManager.iCloud() : FileManager.local()
  f.writeString(path, code)
  await info("Updated", `${VERSION} → ${remote}. Run the script again.`)
}

async function main() {
  const d = await loadData()
  CURRENCY = d.currency || "TRY"
  if (addMonthlyBudget(d, monthKey(new Date()))) saveData(d)
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(d, config.widgetFamily || "small"))
    return
  }
  if (!d.started) await askBudget(d, true)
  // From the widget's button (?add=expense) or a Shortcuts parameter
  // ("expense" or "income"): ask for the entry right away.
  const q = args.queryParameters || {}
  const sp = String(q.add || args.shortcutParameter || (args.plainTexts || [])[0] || "").toLowerCase()
  if (/expense/.test(sp)) await safely(() => addEntry(d, "out", currentPeriod(d, new Date())))
  else if (/income/.test(sp)) await safely(() => addEntry(d, "in", currentPeriod(d, new Date())))
  await mainScreen(d)
}

try {
  await main()
} catch (e) {
  if (config.runsInWidget) {
    const w = new ListWidget()
    w.addText("Budget Tracker: " + (e.message || e)).font = Font.systemFont(12)
    Script.setWidget(w)
  } else await info("Error", String(e && e.message ? e.message : e))
} finally {
  Script.complete()
}
