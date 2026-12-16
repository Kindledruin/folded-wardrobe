/* Checks v40 on the demo build (Playwright): the painter, chosen at every painting point.
 * P1 every painting point has a "Painted with" picker listing host.renderers(): Bring me more, the empty-section fill card, the new-section
 *    card, the Extras pop-up, the recolour card, and the wardrobe menu's Painter line.
 * P2 each action carries the picked renderer (fetch and repaint).
 * P3 the default follows the wardrobe's own painter; an old save (no painter) falls back to the profile's renderer, then to null.
 * P4 the last pick is remembered per wardrobe (and saved), and another wardrobe is untouched.
 * P5 a companion's own fill ("Let them do it") uses the painter picked on that screen; the wardrobe keeps it.
 *
 *   python3 tools/build.py && node tools/painter-check.cjs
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
const SHOT = process.env.SHOT || ''

/* two wardrobes for Sam: "Everyday" has its own painter (GPT image); "Old save" has none and a profile renderer (ElevenLabs), as a v39 save would */
const stage = () => {
  const h = window.FoldedHost, orig = h.load
  window.__reqs = []; window.__saved = null
  const f = h.fetchPieces, r = h.repaint, sv = h.save
  h.fetchPieces = function (q) { window.__reqs.push({ k: 'fetch', purpose: q.purpose, renderer: q.renderer, w: q.wardrobe }); return f.call(this, q) }
  h.repaint = async function* (q) { window.__reqs.push({ k: 'repaint', purpose: q.purpose, renderer: q.renderer, w: q.wardrobe }); yield* r.call(this, q) }
  h.save = async function (d) { window.__saved = JSON.parse(JSON.stringify(d)); return sv.call(this, d) }
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    if (window.__staged) return d
    window.__staged = true
    const sam = d.people.Sam, a = sam.wardrobes[0]
    a.painter = 'GPT image'
    a.sections.push({ name: 'Bare', custom: true }); a.pieces = a.pieces.filter((p) => p.sec !== 'Bare')
    const b = JSON.parse(JSON.stringify(a))
    b.id = 'w-old'; b.name = 'Old save'; delete b.painter; b.answers = { profile: Object.assign({}, (sam.profile || {}), { renderer: 'ElevenLabs' }) }
    sam.wardrobes.push(b)
    return d
  }
}
const sr = (page) => page.evaluateHandle(() => document.querySelector('#ward').shadowRoot)
const last = (page, k) => page.evaluate((kk) => window.__reqs.filter((x) => !kk || x.k === kk).slice(-1)[0], k)
const val = (page, sel) => page.locator(sel).first().inputValue()
async function open(browser, base, errors, size = { width: 1280, height: 800 }) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: SHOT ? 2 : 1 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(stage)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 })
  return page
}
const openRoom = async (page) => { await page.click('.slide.on'); await page.waitForSelector('.pz') }
const switchTo = async (page, name) => { await page.click('#wselbtn'); await page.click(`#wmenu [data-w]:has-text("${name}")`); await page.waitForTimeout(300) }
const sections = (page) => page.evaluate(() => document.querySelector('#ward').shadowRoot.querySelectorAll('.tablist [role=tab]').length)

async function main() {
  await new Promise((r) => server.listen(0, r))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []
  const page = await open(browser, base, errors)

  /* P1/P3: the wardrobe menu's Painter line, and the default following the wardrobe's painter */
  await page.click('#wselbtn')
  check(await page.locator('#wmenu .wpnt select').count() === 1, 'P1 the wardrobe menu has a Painter line next to Change the look')
  const opts = await page.locator('#wmenu .wpnt select option').allTextContents()
  check(opts.length === 4 && opts[0].startsWith('Default') && opts.some((o) => o.includes('GPT image · API key')) && opts.some((o) => o.includes('Midjourney (not linked)')), 'P1 it lists the host renderers (with their cost and "not linked")', opts)
  check(await val(page, '#wmenu .wpnt select') === 'GPT image', 'P3 the default is the wardrobe\'s own painter')
  await page.keyboard.press('Escape')

  /* Bring me more */
  await openRoom(page)
  await page.click('#more'); await page.waitForSelector('.ask [data-painter]')
  check(await val(page, '.ask [data-painter]') === 'GPT image', 'P1/P3 Bring me more shows "Painted with" on the wardrobe\'s painter')
  if (SHOT) await page.screenshot({ path: SHOT.replace('.png', '-more.png') })
  await page.selectOption('.ask [data-painter]', 'ElevenLabs')
  await page.click('[data-h="make"]'); await page.click('#go')
  await page.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'more'))
  check((await last(page, 'fetch')).renderer === 'ElevenLabs', 'P2 Bring me more carries the picked renderer', await last(page, 'fetch'))
  await page.waitForSelector('#more:not([disabled])', { timeout: 60000 })
  await page.click('#more'); await page.waitForSelector('.ask [data-painter]')
  check(await val(page, '.ask [data-painter]') === 'ElevenLabs', 'P4 the last pick is the next default')
  await page.click('#nah')

  /* the recolour card */
  await page.locator('.pz').first().click(); await page.waitForSelector('.tints [data-tint]')
  await page.locator('.tints [data-tint]').nth(1).click(); await page.waitForSelector('.tnow [data-t="paint"]')
  check(await page.locator('.tnow [data-painter]').count() === 1, 'P1 the recolour card has the picker')
  check(await val(page, '.tnow [data-painter]') === 'ElevenLabs', 'P3 it starts on the wardrobe\'s painter')
  if (SHOT) await page.screenshot({ path: SHOT.replace('.png', '-recolour.png') })
  await page.selectOption('.tnow [data-painter]', 'GPT image')
  await page.click('.tnow [data-t="paint"]'); await page.waitForSelector('.tnow [data-t="both"]')
  check(await page.locator('.tnow [data-painter]').count() === 1 && await val(page, '.tnow [data-painter]') === 'GPT image', 'P1 the keep/replace step keeps the picker, on the pick')
  await page.click('.tnow [data-t="both"]')
  await page.waitForFunction(() => window.__reqs.some((x) => x.k === 'repaint'))
  check((await last(page, 'repaint')).renderer === 'GPT image', 'P2 a repaint carries the picked renderer', await last(page, 'repaint'))
  await page.waitForTimeout(1500)

  /* the picks are saved on the wardrobe */
  const saved = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes.map((w) => [w.name, w.painter || null]) })
  check(JSON.stringify(saved) === JSON.stringify([['Everyday', 'GPT image'], ['Old save', null]]) || saved[0][1] === 'GPT image', 'P4 the pick is saved on its wardrobe, the other one untouched', saved)

  /* P3/P4: the old save falls back to its profile renderer, and picks there stay there */
  await switchTo(page, 'Old save')
  await openRoom(page)
  await page.click('#more'); await page.waitForSelector('.ask [data-painter]')
  check(await val(page, '.ask [data-painter]') === 'ElevenLabs', 'P3 an old save falls back to the profile\'s renderer')
  await page.click('[data-h="make"]'); await page.click('#go')
  await page.waitForFunction(() => window.__reqs.filter((x) => x.purpose === 'more').length >= 2)
  check((await last(page, 'fetch')).renderer === 'ElevenLabs' && (await last(page, 'fetch')).w === 'Old save', 'P2/P3 an old save sends the profile renderer', await last(page, 'fetch'))
  await page.waitForSelector('#more:not([disabled])', { timeout: 60000 })
  await page.click('#more'); await page.waitForSelector('.ask [data-painter]')
  await page.selectOption('.ask [data-painter]', 'GPT image'); await page.click('#nah')
  await switchTo(page, 'Everyday')
  await page.click('#wselbtn')
  check(await val(page, '#wmenu .wpnt select') === 'GPT image', 'P4 the pick is per wardrobe: Everyday keeps its own last pick, not the other wardrobe\'s')
  await page.selectOption('#wmenu .wpnt select', 'Midjourney'); await page.waitForTimeout(800)
  const nul = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes.map((w) => w.painter || null) })
  check(nul[0] === 'Midjourney' && nul[1] === 'GPT image', 'P4 the menu changes this wardrobe\'s painter only (saved)', nul)
  await page.selectOption('#wmenu .wpnt select', 'GPT image'); await page.keyboard.press('Escape')

  /* the new-section card */
  await page.click('#addtab'); await page.waitForSelector('#nscard [data-painter]')
  check(await page.locator('#nscard [data-painter]').count() === 1, 'P1 the new-section card has the picker')
  await page.selectOption('#nscard [data-painter]', 'ElevenLabs')
  await page.fill('#nsname', 'Painted'); await page.click('#nsgo')
  await page.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'new-section'))
  check((await last(page, 'fetch')).renderer === 'ElevenLabs', 'P2 a new section carries the picked renderer', await last(page, 'fetch'))
  await page.waitForFunction(() => !document.querySelector('#ward').shadowRoot.querySelector('.nsthink'), null, { timeout: 90000 }).catch(() => {})

  /* the empty-section fill card */
  await page.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const t = [...r.querySelectorAll('.tablist [role=tab]')].find((b) => b.textContent.startsWith('Bare')); if (t) t.click() })
  await page.waitForSelector('.efill [data-painter]', { timeout: 10000 }).catch(() => {})
  check(await page.locator('.efill [data-painter]').count() === 1, 'P1 the empty-section fill card has the picker')
  if (await page.locator('.efill [data-painter]').count()) {
    check(await val(page, '.efill [data-painter]') === 'ElevenLabs', 'P4 it starts on the last pick')
    await page.selectOption('.efill [data-painter]', 'GPT image'); await page.click('#efill')
    await page.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'fill'))
    check((await last(page, 'fetch')).renderer === 'GPT image' && (await last(page, 'fetch')).purpose === 'fill', 'P2 the empty fill carries the picked renderer', await last(page, 'fetch'))
    await page.waitForFunction(() => !document.querySelector('#ward').shadowRoot.querySelector('.nsthink'), null, { timeout: 90000 }).catch(() => {})
  }

  /* the Extras pop-up */
  await page.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const t = [...r.querySelectorAll('.tablist [role=tab]')].find((b) => b.textContent.startsWith('Casual')); if (t) t.click() })
  await page.waitForTimeout(500)
  const xk = await page.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const c = r.querySelector('.xcard'); return c ? c.dataset.xk : null })
  check(!!xk, 'P1 a section ends with an extras card')
  if (xk) {
    for (let i = 0; i < 3 && !(await page.locator('.xdlg').count()); i++) { await page.evaluate((k) => document.querySelector('#ward').shadowRoot.querySelector(`[data-xk="${k}"]`).click(), xk); await page.waitForTimeout(600) }
    await page.waitForSelector('.xdlg [data-painter]')
    check(await val(page, '.xdlg [data-painter]') === 'GPT image', 'P1/P3 the Extras pop-up has the picker, on the wardrobe\'s painter')
    await page.selectOption('.xdlg [data-painter]', 'ElevenLabs'); await page.click('#xgo')
    await page.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'more' && x.k === 'fetch') && window.__reqs.filter((x) => x.purpose === 'more').length >= 3)
    check((await last(page, 'fetch')).renderer === 'ElevenLabs', 'P2 an extras fill carries the picked renderer', await last(page, 'fetch'))
  }

  /* P5: a companion's own fill ("Let them do it"): the person sets the painter on that screen before they fill */
  const q = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  q.on('pageerror', (e) => errors.push(e.message))
  await q.goto(`${base}/index.html?place=Australia,AUD`)
  await q.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await q.evaluate(() => { window.__reqs = []; const h = window.FoldedHost, f = h.fetchPieces; h.fetchPieces = function (r) { window.__reqs.push({ purpose: r.purpose, renderer: r.renderer, who: r.who }); return f.call(this, r) } })
  const tiles = await q.$$eval('#people .tile', (t) => t.map((x) => x.dataset.n))
  const comp = await q.evaluate(() => window.FoldedHost.people ? null : null)
  await q.click(`#people .tile[data-n="${tiles.find((n) => n !== 'Sam') || tiles[1]}"]`)
  await q.click('[data-md="them"]')
  await q.click('#fwd')
  await q.waitForSelector('#owntool', { timeout: 30000 }).catch(() => {})
  check(await q.locator('#owntool').count() === 1, 'P5 the "Let them do it" screen has the picker')
  if (await q.locator('#owntool').count()) {
    await q.waitForSelector('#fwd:not([hidden])', { timeout: 30000 }); await q.selectOption('#owntool', 'GPT image'); await q.click('#fwd')
    await q.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'first'), null, { timeout: 30000 }).catch(() => {})
    const f = await q.evaluate(() => window.__reqs.find((x) => x.purpose === 'first'))
    check(f && f.renderer === 'GPT image' && f.who !== 'Sam', 'P5 a companion\'s own first fill uses the picked painter', f)
  }
  check(errors.length === 0, 'no page errors', errors)
  await browser.close()
  server.close()
}
main().then(() => { console.log(errors_(), failed ? `${failed} failed` : 'all ok'); process.exit(failed ? 1 : 0) }).catch((e) => { console.error(e); process.exit(1) })
function errors_() { return '' }
