/* Checks v39 on the demo build (Playwright): repainting through a host that behaves like a sandboxed frame script
 * (a host script in an iframe): the painter's result comes back as bytes with NO type (blobOf drops an empty one), the
 * piece has no picture of its own (`raw` only), and the keeper (the host's `keep`) refuses anything that isn't an `image/…` type.
 *
 * The bug this guards: when the cutter could not make a believable cut of a painted picture (a plain or busy background), Folded
 * kept the picture as it came, still with no type; the host refused it ("That picture can't be kept."), nothing landed, and the card
 * said nothing came: five colours, no new pieces. Folded now gives a picture the type its own bytes say before keeping it.
 * Also: a host whose `ask` throws at once (not a rejected promise) must not leave the piece "being painted" for ever.
 *
 *   python3 tools/build.py && node tools/repaint-host-check.cjs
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

/* a frame-like host: bytes cross with no type; the keeper wants an image type */
const stage = (mode) => {
  const h = window.FoldedHost
  window.__kept = []; window.__refused = 0; window.__asks = []
  const files = new Map(); let n = 0
  const png = (hex, bg) => new Promise((ok) => { const c = document.createElement('canvas'); c.width = c.height = 600; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, 600, 600); x.fillStyle = hex; x.beginPath(); x.roundRect(150, 120, 300, 360, 40); x.fill(); c.toBlob((b) => b.arrayBuffer().then(ok), 'image/png') })
  h.keepImage = async (blob) => { if (!/^image\//.test(blob.type)) { window.__refused++; throw new Error("That picture can't be kept.") } const f = 'file' + (++n); files.set(f, blob); window.__kept.push({ f, type: blob.type }); return { file: f } }
  h.imageUrl = async (ref) => { const b = files.get(ref.file); return b ? URL.createObjectURL(b) : '' }
  h.forgetImage = async () => {}
  h.repaint = async function* (req) {
    window.__asks.push('repaint ' + req.colour.name)
    yield { kind: 'starting', type: req.piece.type }
    await new Promise((o) => setTimeout(o, 300))
    /* 'flat': the painter ignored the plain background, so the cutter finds no garment; 'cut': a garment on the chroma-key green */
    const bytes = await png(req.colour.hex, mode.flat ? req.colour.hex : '#00b140')
    const raw = new Blob([bytes])   // no type, as such a frame hands it over
    yield { kind: 'piece', raw, piece: { type: req.piece.type, name: req.piece.name, fam: req.colour.fam, note: req.piece.note || '', source: null, styles: req.piece.styles || [], made: { colour: req.colour.name } } }
    yield { kind: 'done', made: 1, found: 0 }
  }
  if (mode.syncAsk) h.ask = function (who, about) { if (about === 'recoloured') throw new Error('the frame is not ready'); return Promise.resolve({ text: 'ok' }) }
  const sv = h.save; window.__saves = []
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
}
async function open(browser, base, errors, mode) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(stage, mode)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on')
  await page.click('.slide.on'); await page.waitForSelector('.pz')
  const id = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return String(d.people.Sam.wardrobes[0].pieces.find((p) => !p.source && p.fam !== 'Reds' && p.fam !== 'Blues').id) })
  await page.locator(`.pz[data-id="${id}"]`).click(); await page.waitForSelector('.tints [data-tint]')
  return page
}
const count = (page) => page.evaluate(async () => (await window.FoldedHost.load()).people.Sam.wardrobes[0].pieces.length)

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  for (const [name, mode] of [['a picture the cutter can make nothing of (kept as it came)', { flat: true }], ['a garment on the chroma-key green', { flat: false }]]) {
    const page = await open(browser, base, errors, mode)
    const before = await count(page)
    for (const f of ['Reds', 'Blues', 'Greens', 'Purples', 'Yellows']) if (await page.locator(`.tints [data-tint="${f}"]`).count()) { await page.click(`.tints [data-tint="${f}"]`); await page.click('[data-t="add"]') }
    await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction(() => /Painted in/.test(document.querySelector('#ward').shadowRoot.getElementById('said').textContent) || /None of them/.test(document.querySelector('#ward').shadowRoot.getElementById('tnow').textContent), null, { timeout: 60000 }).catch(() => {})
    await page.waitForTimeout(800)
    const after = await count(page), refused = await page.evaluate(() => window.__refused)
    check(refused === 0, `${name}: the host never refused a picture for having no type`, refused)
    check(after >= before + 4, `${name}: the new pieces landed (and were saved)`, { before, after })
    check(await page.evaluate(() => window.__kept.every((k) => /^image\//.test(k.type))), `${name}: every picture was kept with an image type`)
    const shown = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return R.querySelectorAll('.pz img[src^="blob:"]').length })
    check(shown >= after - before, `${name}: and they show in the room`, shown)
    await page.close()
  }

  /* a host whose ask throws at once: painting still happens, and the piece is not left "being painted" */
  {
    const page = await open(browser, base, errors, { flat: false, syncAsk: true })
    const before = await count(page)
    await page.click('.tints [data-tint="Reds"]'); await page.click('[data-t="add"]'); await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForTimeout(3500)
    check(await count(page) === before + 1, 'a host whose ask throws at once: the colour is still painted and lands')
    const stuck = await page.evaluate(() => /Being painted/.test(document.querySelector('#ward').shadowRoot.getElementById('close').textContent))
    check(!stuck, 'and the card does not say "Being painted" for ever')
    await page.close()
  }

  await browser.close(); server.close()
  check(errors.length === 0, 'no page errors', errors)
  console.log(failed ? `\n${failed} FAILED` : '\nall passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
