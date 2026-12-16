/* Checks v37 on the demo build (Playwright): layering in the outfit builder is obvious. Pieces worn on the same part of the body
 * overlap on the board in the order of the outfit's stack (the one worn under sits behind and a little smaller, the one worn over
 * sits in front, down and to the right), each tagged "under" / "over" / "over 2"; tapping a piece (or pressing Enter) brings it one
 * step further out; the list says it in words ("On top", "Underneath", "Underneath that") with clearly labelled further out /
 * further in buttons; a dress and shoes is still an outfit, accessories stay last, "only with a layer" still blocks a save and is
 * marked; saved outfits and the companion's laying out use the same overlapping look. No page errors.
 *
 *   python3 tools/build.py && node tools/outfit-layers-check.cjs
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

const spy = () => {
  const h = window.FoldedHost; window.__saves = []
  const sv = h.save
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
}
/* Sam's first section with a tank, an oversized tee, a sheer cami (only with a layer), a dress and a tote added */
const stage = () => {
  const h = window.FoldedHost, orig = h.load
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    const w = d.people.Sam.wardrobes[0], sec = w.sections[0].name
    const base = w.pieces.find((p) => p.sec === sec && p.type === 'top')
    const add = (id, type, name, withLayer) => w.pieces.push(Object.assign({}, base, { id, type, name, withLayer: !!withLayer, isNew: false, sec }))
    add(9501, 'top', 'Tank top'); add(9502, 'top', 'Oversized tee'); add(9503, 'dress', 'Wrap dress'); add(9504, 'accessory', 'Canvas tote'); add(9505, 'top', 'Sheer cami', true)
    w.outfits = []
    return d
  }
}

async function open(browser, base, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.evaluate(spy); await page.evaluate(stage)
  await page.selectOption('#skipsel', 'outfits')
  await page.waitForSelector('#onew', { timeout: 15000 })
  return page
}
const pick = async (page, tab, id) => { await page.click(`[data-pt="${tab}"]`); await page.click(id ? `#prail [data-pk="${id}"]` : '#prail [data-pk]') }
const box = (page, id, sel = '#board') => page.locator(`${sel} .fp[data-pid="${id}"]`).boundingBox()
const z = (page, id, sel = '#board') => page.locator(`${sel} .fp[data-pid="${id}"]`).evaluate((e) => +getComputedStyle(e).zIndex)
const tag = async (page, id) => { const t = page.locator(`#board .fp[data-pid="${id}"] .ltag`); return (await t.count()) ? (await t.textContent()).trim() : null }
const overlap = (a, b) => { const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y); return w > 0 && h > 0 ? (w * h) / Math.min(a.width * a.height, b.width * b.height) : 0 }
const list = (page) => page.$$eval('#stk li', (xs) => xs.map((x) => [x.querySelector('.pos').textContent, x.querySelector('.nm').textContent]))
/* tap a piece: its tag if it has one (the over piece covers most of the one under it), else the piece itself */
const tap = async (page, id) => { const t = page.locator(`#board .fp[data-pid="${id}"] .ltag`); if (await t.count()) await t.click(); else await page.locator(`#board .fp[data-pid="${id}"]`).click() }
const stackNames = (page) => page.$$eval('#stk li .nm', (xs) => xs.map((x) => x.textContent).reverse().join())

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- a tank under an oversized tee ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await pick(page, 'shoes'); await pick(page, 'bottom'); await pick(page, 'top', 9501); await pick(page, 'top', 9502)
    await page.waitForTimeout(800)   // the last piece drops in (an animation) before it is measured
    const tank = await box(page, 9501), tee = await box(page, 9502)
    check((await z(page, 9502)) > (await z(page, 9501)), 'on the board the tee (worn over) is in front of the tank (worn under)')
    check(overlap(tank, tee) > 0.35, 'they actually overlap, so both read as layered', overlap(tank, tee))
    check(tee.x > tank.x && tee.y > tank.y, 'the one worn over is offset down and to the right of the one worn under', [tank, tee])
    check(tank.width < tee.width, 'and the one behind is a little smaller', [tank.width, tee.width])
    check((await tag(page, 9501)) === 'under' && (await tag(page, 9502)) === 'over', 'the tags say "under" and "over"', [await tag(page, 9501), await tag(page, 9502)])
    check(await page.locator('#board .fp .ltag').count() === 2, 'nothing else is tagged: only pieces that are layered')
    check(await page.locator('#board .fp[data-pid="9501"]').getAttribute('role') === 'button' && await page.locator('#board .fp[data-pid="9501"]').getAttribute('tabindex') === '0' && /Tank top, worn under/.test(await page.locator('#board .fp[data-pid="9501"]').getAttribute('aria-label')), 'a piece on the board is a real, focusable button that says where it is worn', await page.locator('#board .fp[data-pid="9501"]').getAttribute('aria-label'))
    // the list, in words
    const l = await list(page)
    check(JSON.stringify([l[0], l[1], l[2][0], l[3][0]]) === JSON.stringify([['On top', 'Oversized tee'], ['Underneath', 'Tank top'], 'On the legs', 'On the feet']), 'the list says it by body area: On top and Underneath for the upper-body layers, then On the legs, On the feet (the jeans are not "underneath" the tank)', l)
    check(/^Worn|^What/.test(await page.textContent('#stkh')) && /outermost first/.test(await page.textContent('#stkh')), 'under a heading that says outermost first', await page.textContent('#stkh'))
    const out = page.locator('#stk li:first-child [data-mv="-1"]'), inn = page.locator('#stk li:nth-child(2) [data-mv="1"]')
    check(/Further in/.test(await out.textContent()) && /further in/.test(await out.getAttribute('aria-label')) && await out.getAttribute('title') === 'Wear further in', 'the ▼ button is labelled "Further in", with an aria-label and a title', [await out.textContent(), await out.getAttribute('aria-label')])
    check(/Further out/.test(await inn.textContent()) && /further out/.test(await inn.getAttribute('aria-label')) && await inn.getAttribute('title') === 'Wear further out', 'the ▲ button is labelled "Further out", with an aria-label and a title', [await inn.textContent(), await inn.getAttribute('aria-label')])
    check(await page.locator('#stk li:first-child [data-mv="1"]').isDisabled(), 'the outermost piece cannot be worn further out')
    check(await page.locator('#stk li:nth-child(3) [data-mv]').evaluateAll((bs) => bs.every((b) => b.disabled)) && await page.locator('#stk li:nth-child(4) [data-mv]').evaluateAll((bs) => bs.every((b) => b.disabled)), 'a lone piece in its area (the jeans, the boots) has both move buttons disabled')
    check(await page.locator('#stk li:nth-child(2) [data-mv="-1"]').isDisabled(), 'and the innermost upper-body piece cannot go further in (it does not slip under the jeans)')
    // tap the tank: it comes one step further out
    await tap(page, 9501)
    check((await stackNames(page)).endsWith('Oversized tee,Tank top') && (await z(page, 9501)) > (await z(page, 9502)), 'tapping a piece on the board brings it one step further out', await stackNames(page))
    check((await tag(page, 9501)) === 'over' && (await tag(page, 9502)) === 'under', 'and the tags follow', [await tag(page, 9501), await tag(page, 9502)])
    const l2 = await list(page)
    check(l2[0][0] === 'On top' && l2[0][1] === 'Tank top' && l2[1][0] === 'Underneath' && l2[1][1] === 'Oversized tee', 'and so does the list', l2.slice(0, 2))
    check(await page.evaluate(() => { const r = document.getElementById('ward').shadowRoot; return r.activeElement && r.activeElement.dataset.pid === '9501' }), 'focus stays on the piece you moved')
    // the outermost one has nowhere further to go
    await tap(page, 9501)
    check((await stackNames(page)).endsWith('Oversized tee,Tank top') && /furthest out/.test(await page.textContent('#bstat')), 'tapping the outermost one changes nothing, and says so', await page.textContent('#bstat'))
    // keyboard
    await page.locator('#board .fp[data-pid="9502"]').focus()
    await page.keyboard.press('Enter')
    check((await stackNames(page)).endsWith('Tank top,Oversized tee'), 'Enter on a focused piece does the same (keyboard access)', await stackNames(page))
    await page.keyboard.press('Space')
    check((await stackNames(page)).endsWith('Tank top,Oversized tee') && /furthest out/.test(await page.textContent('#bstat')), 'Space too (and it is already the outermost)')
    // the buttons in the list
    await page.click('#stk li:first-child [data-mv="-1"]')
    check((await stackNames(page)).endsWith('Oversized tee,Tank top'), 'the ▼ button wears the outermost piece further in', await stackNames(page))
    await page.click('#stk li:nth-child(2) [data-mv="1"]')
    check((await stackNames(page)).endsWith('Tank top,Oversized tee'), 'and the ▲ button wears one further out', await stackNames(page))
    // a third piece in the same place
    await pick(page, 'layer')
    const layer = await page.locator('#prail [data-pk].on').count()
    const tags = await page.$$eval('#board .ltag', (xs) => xs.map((x) => x.textContent.trim()))
    check(JSON.stringify(tags.sort()) === '["over","over 2","under"]', 'three pieces in one place read "under", "over" and "over 2"', tags)
    check(layer === 1, 'the layer joined at its usual place, over the tops')
    // taking one off from the list
    await page.click('#stk li:first-child [data-off]')
    check(await page.locator('#board .fp .ltag').count() === 2, 'a piece can be taken off from the list')
    // save it, and see it laid out the same way in the saved outfits
    await page.fill('#oname', 'Tank under tee')
    check(!(await page.isDisabled('#osave')), 'the outfit can be saved')
    await page.click('#osave'); await page.waitForSelector('.ocard:has-text("Tank under tee")')
    await page.waitForTimeout(900)
    const outs = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].outfits)
    const mine = outs.find((o) => o.name === 'Tank under tee')
    check(mine && mine.stack.indexOf(9501) >= 0 && mine.stack.indexOf(9501) < mine.stack.indexOf(9502), 'it is saved as a stack with the tank under the tee', mine && mine.stack)
    const card = '.ocard:has-text("Tank under tee")'
    const a = await box(page, 9501, card), b = await box(page, 9502, card)
    check((await z(page, 9502, card)) > (await z(page, 9501, card)) && overlap(a, b) > 0.35 && b.x > a.x && b.y > a.y, 'a saved outfit shows the same overlapping look, tee in front', [a, b])
    check(await page.locator(`${card} .ltag`).count() === 0, 'without the little tags (they are for the board)')
    await page.close()
  }

  /* ---- a dress and shoes, and a top over a dress ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await pick(page, 'dress', 9503); await pick(page, 'shoes')
    await page.fill('#oname', 'Dress and boots')
    check(await page.locator('#board .fp').count() === 2 && await page.locator('#board .ltag').count() === 0 && !(await page.isDisabled('#osave')), 'a dress and shoes is still a whole outfit, with nothing tagged', await page.locator('#board .ltag').count())
    check(!/Top|Bottom/.test((await page.$$eval('#board .slot', (xs) => xs.map((x) => x.textContent))).join('|')), 'and no top or bottom is asked for')
    const l = await list(page)
    check(l[0][0] === 'Worn' && l[1][0] === 'On the feet', 'the list does not pretend one worn piece is layered', l)
    await pick(page, 'top', 9501)
    check((await tag(page, 9503)) === 'under' && (await tag(page, 9501)) === 'over' && (await z(page, 9501)) > (await z(page, 9503)), 'a top over a dress: the dress is under, the top over', [await tag(page, 9503), await tag(page, 9501)])
    check(overlap(await box(page, 9503), await box(page, 9501)) > 0.3, 'and they overlap')
    await page.click('#osave')
    await page.waitForSelector('.ocard:has-text("Dress and boots")')
    await page.close()
  }

  /* ---- accessories stay last ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await pick(page, 'shoes'); await pick(page, 'bottom'); await pick(page, 'top', 9501); await pick(page, 'top', 9502); await pick(page, 'accessory', 9504)
    const names = await stackNames(page)
    check(names.endsWith('Tank top,Oversized tee,Canvas tote'), 'an accessory goes on the end of the stack', names)
    check((await tag(page, 9504)) === null && (await tag(page, 9501)) === 'under' && (await tag(page, 9502)) === 'over', 'it is never tagged, and does not disturb the tags', [await tag(page, 9504), await tag(page, 9501), await tag(page, 9502)])
    const l = await list(page)
    check(l[0][1] === 'Canvas tote' && l[0][0] === 'To finish' && l[1][0] === 'On top' && l[1][1] === 'Oversized tee' && l[2][0] === 'Underneath', 'the list puts it first as "To finish", and counts the clothes from there', l)
    check(await page.locator('#stk li:first-child [data-mv]').evaluateAll((bs) => bs.every((b) => b.disabled)) && await page.locator('#stk li:nth-child(2) [data-mv="1"]').isDisabled(), 'it can not be worn under anything, and nothing can be worn further out than it')
    await tap(page, 9502)
    check((await stackNames(page)).endsWith('Tank top,Oversized tee,Canvas tote') && /furthest out/.test(await page.textContent('#bstat')), 'tapping the outermost top does not slip it past the bag', await stackNames(page))
    await tap(page, 9501)
    check((await stackNames(page)).endsWith('Oversized tee,Tank top,Canvas tote'), 'tapping the tank swaps it with the tee, and the bag is still last', await stackNames(page))
    await page.fill('#oname', 'Tote day')
    await page.click('#osave'); await page.waitForSelector('.ocard:has-text("Tote day")')
    await page.waitForTimeout(900)
    const mine = (await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].outfits)).find((o) => o.name === 'Tote day')
    check(mine && mine.stack.at(-1) === 9504 && mine.stack.indexOf(9502) < mine.stack.indexOf(9501), 'saved with the accessory last', mine && mine.stack)
    await page.close()
  }

  /* ---- "only with a layer" ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await pick(page, 'shoes'); await pick(page, 'bottom'); await pick(page, 'top', 9505)
    await page.fill('#oname', 'Cami day')
    check(await page.isDisabled('#osave') && /only with a layer/.test(await page.textContent('#owhy')), 'a "with a layer" piece alone cannot be saved, and says why', await page.textContent('#pfoot'))
    check(/needs a layer/.test(await page.locator('#board .fp[data-pid="9505"] .wltag').textContent()) && await page.locator('#board .fp[data-pid="9505"] .wltag.bare').count() === 1, 'and it is marked on the board as needing a layer')
    await pick(page, 'top', 9502)
    check(!(await page.isDisabled('#osave')) && /with a layer/.test(await page.locator('#board .fp[data-pid="9505"] .wltag').textContent()) && !/needs/.test(await page.locator('#board .fp[data-pid="9505"] .wltag').textContent()), 'with the tee over it, it is covered, and the mark says only "with a layer"')
    check((await tag(page, 9505)) === 'under' && (await tag(page, 9502)) === 'over', 'tagged under and over as well', [await tag(page, 9505), await tag(page, 9502)])
    await tap(page, 9505)
    check(await page.isDisabled('#osave') && /only with a layer/.test(await page.textContent('#owhy')) && await page.locator('#board .fp[data-pid="9505"] .wltag.bare').count() === 1, 'tapping the cami over the tee leaves it bare again: save blocked, and marked', await page.textContent('#pfoot'))
    await tap(page, 9502)
    check(!(await page.isDisabled('#osave')), 'tapping the tee back over it can be saved again')
    await page.close()
  }

  /* ---- the companion lays an outfit out onto the same board ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('#oask')
    await page.waitForSelector('#osave:not([disabled])', { timeout: 30000 })
    const n = await page.locator('#board .fp').count(), lay = await page.locator('#board .fp.lay').count()
    check(n >= 2, 'the companion laid pieces onto the board', n)
    const kinds = await page.evaluate(() => [...document.getElementById('ward').shadowRoot.querySelectorAll('#stk li small')].map((x) => x.textContent))
    const ups = kinds.filter((k) => ['Tops', 'Layers', 'Dresses & one-pieces'].includes(k)).length
    const lows = kinds.filter((k) => k === 'Bottoms & skirts').length
    const want = ups > 1 ? ups : 0   // only layered upper-body pieces are tagged
    check(lay === want && (await page.locator('#board .ltag').count()) === want, 'the same overlapping look and tags as one you laid out yourself', { lay, want, kinds })
    if (lay > 1) { const ids = await page.$$eval('#board .fp.lay', (xs) => xs.map((x) => x.dataset.pid)); check(overlap(await box(page, ids[0]), await box(page, ids[1])) > 0.2, 'and the layered ones overlap') }
    await page.close()
  }

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await browser.close(); server.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
