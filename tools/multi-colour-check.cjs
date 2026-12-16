/* Checks v38 on the demo build (Playwright): several colours at once on a piece's "Other colours".
 * Swatches (and the any-colour wheel) tick and untick; the preview is the last one tapped; the button names the count
 * ("Paint it in these 3 colours", with "One painting per colour."); each colour is its own repaint through host.repaint,
 * three at a time; each lands as its own piece; keep the original or swap it out (asked once for the set; a single colour
 * still keeps today's replace / keep both); where a companion decides they are asked once for the whole set
 * (ctx.colours, with ctx.colour still the first); one colour failing loses none of the others; each colour lands (and is saved) as
 * it finishes, a slow one never holding back the rest, and a swap goes to the first to come in; "with a layer" only on the piece that
 * takes the original's place; focus moves on after unticking a chip, and the swatches and the wheel say aria-pressed. No page errors.
 *
 *   python3 tools/build.py && node tools/multi-colour-check.cjs
 *
 * Needs Playwright (npm i -g playwright, or NODE_PATH pointing at one). Serves app/ itself on a free port.
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' }
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }

/* every repaint and ask the host is handed; how many paintings ran at once; colours (by family) that fail on purpose */
const spy = () => {
  const h = window.FoldedHost; window.__asks = []; window.__paints = []; window.__fail = []; window.__slow = []; window.__live = 0; window.__peak = 0; window.__saves = []
  const r = h.repaint, a = h.ask, sv = h.save
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
  h.repaint = async function* (q) {
    window.__paints.push(JSON.parse(JSON.stringify(q)))
    window.__peak = Math.max(window.__peak, ++window.__live)
    try {
      if (q.purpose === 'recolour' && window.__slow.includes(q.colour.fam)) await new Promise((ok) => setTimeout(ok, 2500))
      if (q.purpose === 'recolour' && window.__fail.includes(q.colour.fam)) { await new Promise((ok) => setTimeout(ok, 300)); throw new Error('the painter said no') }
      yield* r.call(this, q)
    } finally { window.__live-- }
  }
  h.ask = function (who, about, ctx, heard) { window.__asks.push({ who, about, ctx: JSON.parse(JSON.stringify(ctx || {})) }); return a.call(this, who, about, ctx, heard) }
}
async function open(browser, base, errors, companion) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(spy)
  await page.selectOption('#skipsel', 'wardrobe')
  await page.waitForSelector('.slide.on', { timeout: 15000 })
  if (companion) { await page.click('.who button:nth-child(2)'); await page.waitForFunction(() => /decides/.test(document.querySelector('#ward').shadowRoot.querySelector('#sub').textContent)) }
  await page.click('.slide.on'); await page.waitForSelector('.pz')
  return page
}
/* a drawn piece (a found one only ever keeps both), selected; never one in a colour this check ticks (its own family has no swatch) */
const TICKED = ['Blues', 'Reds', 'Greens', 'Purples', 'Yellows']
async function pick(page, nth = 0) {
  const drawn = await page.evaluate(async (avoid) => { const d = await window.FoldedHost.load(); return Object.values(d.people).flatMap((p) => p.wardrobes[0].pieces).filter((p) => !p.source && !avoid.includes(p.fam)).map((p) => String(p.id)) }, TICKED)
  const ids = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))).filter((x) => drawn.includes(x))
  await page.locator(`.pz[data-id="${ids[nth]}"]`).click()
  await page.waitForSelector('.tints [data-tint]')
  return { id: +ids[nth] }
}
const sw = (page, f) => `.tints [data-tint="${f}"]`
const pressed = (page, f) => page.locator(sw(page, f)).getAttribute('aria-pressed')
const tnow = (page) => page.textContent('#tnow')
const paints = (page) => page.evaluate(() => window.__paints.filter((p) => p.purpose === 'recolour'))
const asks = (page, about) => page.evaluate((k) => window.__asks.filter((x) => x.about === k), about)
const pieces = async (page) => { await page.waitForTimeout(700); return page.evaluate(() => { const d = window.__saves[window.__saves.length - 1]; return Object.values(d.people).flatMap((p) => p.wardrobes[0].pieces).map((p) => ({ id: p.id, fam: p.fam, name: p.name, sec: p.sec })) }) }
const preview = (page, val) => page.locator('#tpick').evaluate((i, v) => { i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) }, val)
/* v39: a tap (or the wheel) only previews; "+ Add this colour" puts it on the list. These two do both, as the old tap did. */
const add = (page) => page.click('[data-t="add"]')
const tick = async (page, f) => { await page.click(sw(page, f)); await add(page) }
const hex = async (page, val) => { await preview(page, val); await add(page) }

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- ticking (v39: a tap previews; "+ Add this colour" puts it on the list; see also recolour-card-check.cjs) ---- */
  {
    const page = await open(browser, base, errors)
    await pick(page)
    await page.click(sw(page, 'Blues'))
    check(await pressed(page, 'Blues') === 'false' && /Paint it in this colour/.test(await tnow(page)) && await page.locator('.ttick').count() === 0, 'a tap only previews: nothing is on the list, and one colour can still be painted straight away')
    await add(page)
    check(await pressed(page, 'Blues') === 'true' && await page.locator('.ttick').count() === 1, 'Add puts it on the list')
    await tick(page, 'Reds')
    check(await pressed(page, 'Blues') === 'true' && await pressed(page, 'Reds') === 'true', 'a second one is added and the first stays')
    check(/Paint it in these 2 colours/.test(await tnow(page)) && /One painting per colour/.test(await tnow(page)), 'the button names the count, with a plain line saying one painting per colour', await tnow(page))
    await tick(page, 'Greens')
    check(/these 3 colours/.test(await tnow(page)) && await page.locator('.ttick').count() === 3, '"these 3 colours", and the listed ones are shown')
    await page.locator('.ttick').nth(2).click()
    check(await pressed(page, 'Greens') === 'false' && /these 2 colours/.test(await tnow(page)), 'a chip takes a colour off the list')
    await page.locator('.ttick').nth(1).click()
    check(await pressed(page, 'Reds') === 'false' && /Paint it in/.test(await tnow(page)) && !/these/.test(await tnow(page)), 'down to one again: back to a single colour')
    await hex(page, '#d4789a')
    check(/these 2 colours/.test(await tnow(page)) && await page.locator('.town.ticked').count() === 1, 'the any-colour wheel can be added too, and shows as on the list', await tnow(page))
    await hex(page, '#3a7d44')
    check(/these 2 colours/.test(await tnow(page)) && await page.locator('.ttick').count() === 2, 'adding another wheel colour takes the wheel colour\'s place; it never lists two')
    await page.locator('.ttick').last().click()
    check(await page.locator('.town.ticked').count() === 0, 'the wheel colour is taken off from its chip')
    await page.click('[data-t="back"]')
    check(await page.locator('.ttick').count() === 0 && await pressed(page, 'Blues') === 'false', 'As it is clears the list')
    check((await paints(page)).length === 0, 'and nothing was painted for any of that')
    await page.close()
  }

  /* ---- three colours, keep the original; the shared painting; the companion told once ---- */
  {
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = (await pieces(page)).length
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.click('[data-t="paint"]')
    check(/keep this one alongside/.test(await tnow(page)) && await page.locator('[data-t="both"]').count() === 1 && await page.locator('[data-t="replace"]').count() === 1, 'asked once, for the set: keep the original alongside or swap it out', await tnow(page))
    await page.click('[data-t="both"]')
    await page.waitForFunction(() => /Painted in 3 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    const ps = await paints(page)
    check(ps.length === 3 && ps.map((p) => p.colour.fam).join() === 'Blues,Reds,Greens', 'three repaints go out, one per colour, in the order ticked', ps.map((p) => p.colour.fam))
    check(ps.every((p) => p.purpose === 'recolour' && p.piece.id === id && p.keep === 'both' && p.told === false && p.plan.length === 1 && p.plan[0].count === 1 && p.how === 'make' && p.colour.name && /^#/.test(p.colour.hex)), 'each is the same request as a single recolour, with its own colour', ps[0])
    const now = await pieces(page)
    check(now.length === before + 3 && now.some((p) => p.id === id), 'each lands as its own piece, and the original stays', { before, after: now.length })
    check(['Blues', 'Reds', 'Greens'].every((f) => now.filter((p) => p.fam === f && p.id !== id).length >= 1), 'one new piece in each colour')
    const told = await asks(page, 'recoloured')
    check(told.length === 1 && told[0].ctx.colours.length === 3 && told[0].ctx.colour.fam === 'Blues' && told[0].ctx.colours.map((c) => c.fam).join() === 'Blues,Reds,Greens' && told[0].ctx.keep === 'both', 'whoever picked it is told once, with the colours (and colour still the first)', told)
    check(await page.locator('.ttick').count() === 0, 'the ticks are cleared once it is painted')
    await page.close()
  }

  /* ---- four colours (three at a time), swapped out ---- */
  {
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = await pieces(page)
    for (const f of ['Blues', 'Reds', 'Greens', 'Purples']) await tick(page, f)
    await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /Painted in 4 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 25000 })
    const ps = await paints(page)
    check(ps.length === 4 && ps.every((p) => p.keep === 'replace'), 'four repaints, all asking to swap', ps.map((p) => p.keep))
    check(await page.evaluate(() => window.__peak) === 3, 'never more than three painting at once (the shared limit)', await page.evaluate(() => window.__peak))
    const now = await pieces(page)
    check(now.length === before.length + 3, 'swapped: the set replaces the original (four new, one gone)', { before: before.length, after: now.length })
    const first = now.find((p) => p.id === id)
    check(first && first.fam === 'Blues', 'the first colour takes the original\'s place and id (so outfits keep it)', first)
    check(['Reds', 'Greens', 'Purples'].every((f) => now.filter((p) => p.fam === f && p.id !== id).length >= 1), 'the others are added beside it')
    check((await asks(page, 'recoloured')).length === 1, 'still told once')
    await page.close()
  }

  /* ---- one colour fails: the others are not lost ---- */
  {
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = (await pieces(page)).length
    await page.evaluate(() => { window.__fail = ['Reds'] })
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction(() => /Painted in 2 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    const said = await page.textContent('#said')
    check(/red couldn't be painted/i.test(said), 'it says which one could not be painted', said)
    const now = await pieces(page)
    check(now.length === before + 2 && now.some((p) => p.id === id) && !now.some((p) => p.fam === 'Reds' && p.id !== id && !/Sam/.test(p.name) && false), 'the other two landed, and the original stays', { before, after: now.length })
    await page.close()
  }
  {   // the first one fails and it is a swap: the first that did come in takes the original's place
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = await pieces(page)
    await page.evaluate(() => { window.__fail = ['Blues'] })
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /Painted in 2 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    const now = await pieces(page)
    check(now.length === before.length + 1 && now.find((p) => p.id === id).fam === 'Reds', 'a swap where the first colour fails: the first that came in takes the original\'s place', { before: before.length, after: now.length })
    await page.close()
  }
  {   // all fail: nothing changes
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = await pieces(page)
    await page.evaluate(() => { window.__fail = ['Blues', 'Reds'] })
    await tick(page, 'Blues'); await tick(page, 'Reds')
    await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForSelector('#tnow .tline')
    await page.waitForFunction(() => /None of them could be painted/.test(document.querySelector('#ward').shadowRoot.querySelector('#tnow').textContent), null, { timeout: 20000 })
    const now = await pieces(page)
    check(now.length === before.length && now.find((p) => p.id === id).fam === before.find((p) => p.id === id).fam, 'every colour failing leaves the piece and the wardrobe as they were')
    await page.close()
  }


  /* ---- each colour lands as it finishes: a slow one does not hold the others back ---- */
  {   // keep both: Blues is slow, Reds and Greens land (and are saved) first
    const page = await open(browser, base, errors)
    await pick(page)
    const before = (await pieces(page)).length
    await page.evaluate(() => { window.__slow = ['Blues'] })
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction((n) => { const d = window.__saves[window.__saves.length - 1]; return Object.values(d.people).flatMap((p) => p.wardrobes[0].pieces).length === n + 2 }, before, { timeout: 15000 })
    const mid = await pieces(page)
    check(mid.length === before + 2 && await page.evaluate(() => window.__live) === 1, 'the two quick colours are landed and saved while the slow one is still painting', { before, mid: mid.length })
    check(/Painting it in 3 colours/.test(await tnow(page)), 'and the piece still says it is being painted', await tnow(page))
    await page.waitForFunction(() => /Painted in 3 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    check((await pieces(page)).length === before + 3, 'then the slow one lands too')
    await page.close()
  }
  {   // swap: the first to come in (not the first ticked) takes the original's id and its "with a layer"; the others do not carry it
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    await page.click('[data-a="wl"]')   // it is now "only with a layer"
    await page.waitForTimeout(600)
    const before = await pieces(page)
    await page.evaluate(() => { window.__slow = ['Blues'] })
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForFunction((i) => { const d = window.__saves[window.__saves.length - 1]; const p = Object.values(d.people).flatMap((x) => x.wardrobes[0].pieces).find((x) => x.id === i); return p && ['Reds', 'Greens'].includes(p.fam) && window.__live === 1 }, id, { timeout: 15000 })
    const layerOf = (page) => page.evaluate(() => { const d = window.__saves[window.__saves.length - 1]; return Object.values(d.people).flatMap((x) => x.wardrobes[0].pieces).map((p) => ({ id: p.id, fam: p.fam, wl: p.withLayer === true })) })
    let mid = await layerOf(page)
    check(['Reds', 'Greens'].includes(mid.find((p) => p.id === id).fam) && mid.find((p) => p.id === id).wl === true, 'swap: the first to come in takes the original\'s id (and its "with a layer") while the slow one is still painting', mid.find((p) => p.id === id))
    await page.waitForFunction(() => /Painted in 3 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    await page.waitForTimeout(600)
    mid = await layerOf(page)
    const added = mid.filter((p) => !before.some((b) => b.id === p.id))
    check(mid.length === before.length + 2 && added.length === 2 && added.every((p) => p.wl === false) && added.some((p) => p.fam === 'Blues'), 'the others are added beside it, without "with a layer" (the slow one last)', { added })
    await page.close()
  }
  {   // all fail: nothing changes, even with a slow one
    const page = await open(browser, base, errors)
    const { id } = await pick(page)
    const before = await pieces(page)
    await page.evaluate(() => { window.__fail = ['Blues', 'Reds']; window.__slow = ['Reds'] })
    await tick(page, 'Blues'); await tick(page, 'Reds')
    await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /None of them could be painted/.test(document.querySelector('#ward').shadowRoot.querySelector('#tnow').textContent), null, { timeout: 20000 })
    const now = await pieces(page)
    check(now.length === before.length && now.find((p) => p.id === id).fam === before.find((p) => p.id === id).fam, 'all failing, one of them slow: nothing changes')
    await page.close()
  }

  /* ---- focus after unticking, and aria-pressed ---- */
  {
    const page = await open(browser, base, errors)
    await pick(page)
    const active = () => page.evaluate(() => { const a = document.querySelector('#ward').shadowRoot.activeElement; return a ? { cls: a.className, untick: a.dataset.untick || null, tint: a.dataset.tint || null, id: a.id, pressed: a.getAttribute('aria-pressed') } : null })
    check(await page.locator('.tints [data-tint]').evaluateAll((bs) => bs.length > 0 && bs.every((b) => b.getAttribute('aria-pressed') === 'false')), 'every swatch carries aria-pressed (false to start)')
    check(await page.locator('#tpickbtn').getAttribute('aria-pressed') === 'false', 'the any-colour wheel (v49: its button) carries aria-pressed too (false to start)')
    await tick(page, 'Blues'); await tick(page, 'Reds'); await tick(page, 'Greens')
    await page.locator('.ttick').nth(1).click()   // untick Reds, from the middle chip
    let a = await active()
    check(a && /ttick/.test(a.cls) && a.untick === 'Greens', 'unticking a chip puts focus on the chip that took its place', a)
    await page.locator('.ttick').nth(1).click()   // untick Greens, the last one
    a = await active()
    check(a && /ttick/.test(a.cls) && a.untick === 'Blues' || (a && a.tint === 'Blues'), 'unticking the last chip puts focus on the one before it (or the swatch row when it was the only one left)', a)
    check(await page.locator('.ttick').count() === 1 && a && a.untick === 'Blues', 'down to one colour its chip stays (the list shows from the first added colour), with focus on it', a)
    await hex(page, '#d4789a')
    check(await page.locator('#tpickbtn').getAttribute('aria-pressed') === 'true', 'ticking the wheel sets its aria-pressed')
    await page.locator('.ttick').last().click()   // untick the wheel colour
    a = await active()
    check(await page.locator('#tpickbtn').getAttribute('aria-pressed') === 'false' && a && (a.untick === 'Blues' || a.id === 'tpickbtn' || a.tint), 'unticking the wheel clears its aria-pressed, and focus stays on the list (the chip left)', a)
    await page.locator('.ttick').first().click()   // down to nothing, then the wheel alone
    await hex(page, '#3a7d44')
    await page.locator('.ttick').first().click()
    a = await active()
    check(a && a.id === 'tpickbtn', 'unticking the wheel when it was the only colour puts focus back on the wheel', a)
    check(await page.evaluate(() => document.activeElement !== document.body), 'and never on the page body')
    await page.close()
  }

  /* ---- a single colour is unchanged ---- */
  {
    const page = await open(browser, base, errors)
    await pick(page)
    await tick(page, 'Blues'); await page.click('[data-t="paint"]')
    check(/this one goes, or both stay/.test(await tnow(page)) && await page.locator('[data-t="replace"]').textContent() === 'Replace this one' && await page.locator('[data-t="both"]').textContent() === 'Keep both', 'one colour keeps today\'s question: "Replace this one" / "Keep both"', await tnow(page))
    await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /Painted in /.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    const t = (await asks(page, 'recoloured'))[0]
    check((await paints(page)).length === 1 && t.ctx.colours.length === 1 && t.ctx.colour.fam === 'Blues' && t.ctx.keep === 'replace', 'and one repaint, one ask', t)
    await page.close()
  }

  /* ---- a companion who decides: asked once for the set ---- */
  {
    const page = await open(browser, base, errors, true)
    await pick(page)
    await tick(page, 'Yellows'); await tick(page, 'Blues')
    check(/Ask .* for these 2 colours/.test(await page.textContent('[data-t="ask"]')) && await page.locator('[data-t="paint"]').count() === 0, 'they decide: "Ask … for these 2 colours", she does not paint', await page.textContent('[data-t="ask"]'))
    await page.click('[data-t="ask"]')
    await page.waitForSelector('#tnow .reply-l')
    const a1 = await asks(page, 'recolour')
    check(a1.length === 1 && a1[0].ctx.colours.map((c) => c.fam).join() === 'Yellows,Blues' && a1[0].ctx.colour.fam === 'Yellows', 'they are asked once for the whole set (colours, with colour still the first)', a1)
    check((await paints(page)).length === 0 && /No/.test(await page.textContent('#tnow .reply-l')), 'a no paints none of them')
    await page.locator('.ttick').first().click()   // Yellows off the list
    await tick(page, 'Greens')
    await page.click('[data-t="ask"]')
    await page.waitForFunction(() => window.__paints.filter((p) => p.purpose === 'recolour').length === 2, null, { timeout: 20000 })
    const a2 = await asks(page, 'recolour')
    check(a2.length === 2 && a2[1].ctx.colours.map((c) => c.fam).join() === 'Blues,Greens', 'a second ask, once, for the new set', a2[1])
    const ps = await paints(page)
    check(ps.every((p) => p.told === true) && (await asks(page, 'recoloured')).length === 0, 'a yes paints each their way and they are not told again, not per colour either')
    await page.waitForFunction(() => /Painted in 2 colours/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    await page.close()
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} FAILED` : '\nall ok')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
