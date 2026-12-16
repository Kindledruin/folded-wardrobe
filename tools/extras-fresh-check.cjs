/* Checks v40 on the demo build (Playwright): the optional (Extras) cards start blank, per section.
 * X1 an older save whose person carries extras choices (shared by all their wardrobes) still loads, and its card opens blank.
 * X2 bringing an extra writes nothing to the person-level copy (it stays exactly as it was).
 * X3 the same section remembers what it chose; another section of that wardrobe opens blank.
 * X4 a second wardrobe for the same person opens blank, and so does the first after a fresh start.
 *
 *   python3 tools/build.py && node tools/extras-fresh-check.cjs      (APP_DIR=... serves another copy of app/)
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')
const APP = process.env.APP_DIR || path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' }
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const stage = () => {
  const h = window.FoldedHost, orig = h.load
  const sk = window.FoldedStore.extraOf('accessory').styles[0][0]
  window.__old = { extras: { accessory: { on: true, how: 'find', n: 7, whimsy: 'whimsical' } }, extrasStyles: { [sk]: 'love' } }
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    if (window.__staged) return d
    window.__staged = true
    const sam = d.people.Sam
    Object.assign(sam, JSON.parse(JSON.stringify(window.__old)))
    const a = sam.wardrobes[0]
    a.sections = [{ name: 'Casual', custom: false }, { name: 'Work', custom: false }]
    a.pieces = a.pieces.filter((p) => p.sec === 'Casual' || p.sec === 'Work')
    const b = JSON.parse(JSON.stringify(a)); b.id = 'w-second'; b.name = 'Second'
    sam.wardrobes.push(b)
    return d
  }
}
const person = (page) => page.evaluate(async () => { const r = (await window.FoldedHost.load()).people.Sam; return { extras: r.extras, extrasStyles: r.extrasStyles, old: window.__old } })
const tab = (page, name) => page.evaluate((n) => { const r = document.querySelector('#ward').shadowRoot; const t = [...r.querySelectorAll('.tablist [role=tab]')].find((b) => b.textContent.startsWith(n)); if (t) t.click() }, name)
async function openCard(page, section) {
  await tab(page, section); await page.waitForTimeout(500)
  const xk = await page.evaluate(() => { const c = document.querySelector('#ward').shadowRoot.querySelector('.xcard'); return c ? c.dataset.xk : null })
  for (let i = 0; i < 3 && !(await page.locator('.xdlg').count()); i++) { await page.evaluate((k) => document.querySelector('#ward').shadowRoot.querySelector(`[data-xk="${k}"]`).click(), xk); await page.waitForTimeout(600) }
  await page.waitForSelector('.xdlg'); return xk
}
const shown = (page) => page.evaluate(() => {
  const d = document.querySelector('#ward').shadowRoot.querySelector('.xdlg')
  const on = (a) => { const b = d.querySelector(`[${a}][aria-checked="true"]`); return b ? b.getAttribute(a).split(':')[1] : null }
  return { how: on('data-h'), whimsy: on('data-w'), n: +d.querySelector('.xstep b').textContent, marked: d.querySelectorAll('.xs[data-v]').length }
})
async function openFresh(page) {
  /* give the fresh wardrobe one piece through the host so its Casual section shows its optional cards, then open one */
  await page.evaluate(async () => {
    const d = await window.FoldedHost.load(), w = d.people.Sam.wardrobes.find((x) => x.name === 'Everyday'), s = d.people.Sam.wardrobes.find((x) => x.name === 'Second')
    w.pieces = [JSON.parse(JSON.stringify(s.pieces.find((p) => p.sec === 'Casual')))]; w.pieces[0].id = 99990
    await window.FoldedHost.save(d); await window.wardReload('Sam')
  })
  await page.waitForSelector('.slide.on', { timeout: 15000 })
  await openCard(page, 'Casual')
  const s = await shown(page)
  check(s.how === 'make' && s.n === (await page.evaluate(() => window.FoldedStore.extraOf('accessory').n)) && s.marked === 0 && s.whimsy === 'plain', 'X4 and its card, once it has a piece, opens blank', s)
}
const close = (page) => page.click('#xskip')
async function main() {
  await new Promise((r) => server.listen(0, r))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(stage)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 })
  const dflt = await page.evaluate(() => window.FoldedStore.extraOf('accessory').n)

  const xk = await openCard(page, 'Casual')
  let s = await shown(page)
  check(s.how === 'make' && s.whimsy === 'plain' && s.n === dflt && s.marked === 0, 'X1 an older save with person-level extras still loads, and the card opens blank', { s, dflt })
  /* choose: find+draw, one more, a style loved, whimsical; bring them, and stop the fill at once */
  await page.click(`[data-h="${xk}:both"]`); await page.click(`[data-d="${xk}:1"]`)
  await page.click('.xs [data-sv$=":love"]'); await page.click(`[data-w="${xk}:extra"]`)
  await page.click('#xgo'); await page.waitForSelector('#pstop', { timeout: 20000 }); await page.click('#pstop')
  await page.waitForSelector('#nsopen', { timeout: 60000 }); await page.click('#nsopen'); await page.waitForTimeout(800)
  const p = await person(page)
  check(JSON.stringify(p.extras) === JSON.stringify(p.old.extras) && JSON.stringify(p.extrasStyles) === JSON.stringify(p.old.extrasStyles), 'X2 bringing an extra writes nothing to the person-level copy', p)

  await openCard(page, 'Casual')
  s = await shown(page)
  check(s.how === 'both' && s.n === dflt + 1 && s.marked >= 1, 'X3 the same section remembers what it chose', s)
  await close(page)
  await openCard(page, 'Work')
  s = await shown(page)
  check(s.how === 'make' && s.n === dflt && s.marked === 0, 'X3 another section of the same wardrobe opens blank', s)
  await close(page)

  await page.click('#wselbtn'); await page.click('#wmenu [data-w]:has-text("Second")'); await page.waitForTimeout(500)
  await openCard(page, 'Casual')
  s = await shown(page)
  check(s.how === 'make' && s.n === dflt && s.marked === 0 && s.whimsy === 'plain', 'X4 a second wardrobe for the same person opens blank', s)
  await close(page)

  await page.click('#wselbtn'); await page.click('#wmenu [data-w]:has-text("Everyday")'); await page.waitForTimeout(500)
  await page.evaluate(async () => { await window.wardPause(); await window.wardFresh(); await window.wardReload('Sam') })
  await page.waitForSelector('.slide.on', { timeout: 15000 }); await page.waitForTimeout(800)
  /* a fresh wardrobe holds no pieces, so it has no optional cards to open yet: what they would pre-fill from is the section's own meta, and that is empty */
  const fresh = await page.evaluate(async () => { const r = (await window.FoldedHost.load()).people.Sam; const w = r.wardrobes.find((x) => x.name === 'Everyday'); return { sections: w.sections.map((c) => [c.name, !!c.extras, !!c.extrasStyles]), pieces: w.pieces.length, person: r.extras } })
  check(fresh.pieces === 0 && fresh.sections.every(([, e, st]) => !e && !st), 'X4 after a fresh start no section carries any extras choice, so its cards open blank', fresh)
  await openFresh(page)
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
}
main().then(() => { console.log(failed ? `${failed} failed` : 'all ok'); process.exit(failed ? 1 : 0) }).catch((e) => { console.error(e); process.exit(1) })
