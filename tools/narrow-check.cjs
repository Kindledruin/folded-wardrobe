/* v41 (the bring-in-more window and the painter picker): on a narrow
 * window, with a painter whose name is long, Bring me more, the recolour card and the new-section card stay inside their width:
 * no sideways scroll, and the "Painted with" select is cut short instead of pushing the card wide.
 * v44 (the UI audit of Folded inside a host app): the same at a 978px frame inside a 1100px host window, where
 * the top row (section tabs, Export, Outfits, Sort) and the close-up panel both ran off the right edge; and the carousel's slide is
 * centred in its space at every width (it was off to the right on a phone: the script and the CSS disagreed about its width).
 * Run: node tools/narrow-check.cjs (builds nothing; run python3 tools/build.py first).
 * A page wider by one pixel or less is a sub-pixel rounding left by an earlier screen, not a sideways scroll: allowed, like the +1 on "inside".
 * (v49) the painter is measured by its Folded button (.fpbtn), the select being hidden behind it
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const LONG = 'GPT Image 2.6 Sunburst · OpenRouter (pay as you go, a rather long name)'
;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  for (const width of [360, 420, 978, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/index.html?place=Australia,AUD`); await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
    await page.evaluate((long) => { const h = window.FoldedHost, r = h.renderers; h.renderers = async () => [{ name: long, ready: true, cost: 'about 4c each' }, ...(await r.call(h))] }, LONG)
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 })
    // v44: the carousel's slide is centred in its stage (the gap on the left is the gap on the right), and nothing pushes it
    await page.waitForTimeout(1000) // the track slides into place first
    const cen = await page.evaluate(() => { const sr = document.querySelector('#ward').shadowRoot, s = sr.querySelector('.slide.on').getBoundingClientRect(), st = sr.querySelector('.stagewrap').getBoundingClientRect(); return { left: Math.round(s.left - st.left), right: Math.round(st.right - s.right), stage: Math.round(st.width) } })
    check(Math.abs(cen.left - cen.right) <= 1, `${width}px: the carousel slide is centred (gaps ${cen.left} and ${cen.right})`, cen)
    // v44: the whole top row stays inside the window; the tabs scroll in their own strip, say so when more are out of sight, and the + is always there
    const top = await page.evaluate(() => { const sr = document.querySelector('#ward').shadowRoot, W = document.documentElement.clientWidth, within = (q) => { const e = sr.querySelector(q); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= W + 1 }, strip = sr.querySelector('.tablist'), tabs = sr.querySelector('#tabs'); return { all: ['#who', '#wsel', '#tabs', '#addtab', '#expbtn', '#outbtn', '#sort'].filter((q) => !within(q)), more: tabs.dataset.more || '', overflowing: strip.scrollWidth > strip.clientWidth + 2, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 } })
    check(top.all.length === 0 && top.page, `${width}px: the top row stays inside the window`, top)
    check(!top.overflowing || top.more.includes('r'), `${width}px: tabs that are out of sight are signalled`, top)
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    // v44: the room's close-up panel (and the larger view beside it) stay inside the window
    await page.locator('.pz').first().click(); await page.waitForSelector('#cshowbtn')
    const roomFit = () => page.evaluate(() => { const sr = document.querySelector('#ward').shadowRoot, W = document.documentElement.clientWidth, bad = ['.rp', '.rgrid', '.close', '.big:not([hidden])'].filter((q) => { const e = sr.querySelector(q); if (!e) return q === '.close'; const r = e.getBoundingClientRect(); return r.left < -1 || r.right > W + 1 }), g = sr.querySelector('.rgrid').getBoundingClientRect().width; return { bad, grid: Math.round(g), page: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 } })
    const rf = await roomFit(); check(rf.bad.length === 0 && rf.page && rf.grid >= 100, `${width}px: the close-up panel fits beside the room's grid`, rf)
    await page.click('#cshowbtn'); await page.waitForSelector('.big:not([hidden])'); await page.waitForTimeout(300)
    const rb = await roomFit(); check(rb.bad.length === 0 && rb.page, `${width}px: the larger view fits with the close-up`, rb)
    await page.click('#cshowbtn').catch(() => {}); await page.locator('.bigx').click().catch(() => {})
    await page.click('#more'); await page.waitForSelector('.ask [data-painter]')
    await page.selectOption('.ask [data-painter]', { label: new RegExp('^' + LONG.slice(0, 20)) }).catch(() => page.selectOption('.ask [data-painter]', { index: 1 }))
    const m = await page.evaluate(() => { const sr = document.querySelector('#ward').shadowRoot, a = sr.querySelector('.ask'), s = sr.querySelector('.ask .fpbtn'), ar = a.getBoundingClientRect(), r = s.getBoundingClientRect(); return { sw: a.scrollWidth, cw: a.clientWidth, inside: r.right <= ar.right + 1 } })
    check(m.sw <= m.cw && m.inside, `${width}px: Bring me more stays its own width with a long painter's name`, m)
    await page.click('#nah')
    const wide = (sel) => page.evaluate((q) => { const sr = document.querySelector('#ward').shadowRoot, a = sr.querySelector(q), s = a && a.querySelector('.fpbtn'); if (!a || !s) return null; const ar = a.getBoundingClientRect(), r = s.getBoundingClientRect(); return { sw: a.scrollWidth, cw: a.clientWidth, inside: r.right <= ar.right + 1 && r.left >= ar.left - 1, page: document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 } }, sel)
    // The recolour card: a piece, then a colour
    await page.locator('.pz').first().click(); await page.waitForSelector('.tints [data-tint]')
    await page.locator('.tints [data-tint]').first().click(); await page.waitForSelector('.close [data-painter]')
    const rc = await wide('.close')
    check(rc && rc.sw <= rc.cw && rc.inside && rc.page, `${width}px: the recolour card stays its own width`, rc)
    // The new-section card
    await page.goto(`${base}/index.html?place=Australia,AUD`); await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
    await page.evaluate((long) => { const h = window.FoldedHost, r = h.renderers; h.renderers = async () => [{ name: long, ready: true, cost: 'about 4c each' }, ...(await r.call(h))] }, LONG)
    await page.selectOption('#skipsel', 'newsec'); await page.waitForSelector('#nscard [data-painter]', { timeout: 15000 })
    await page.selectOption('#nscard [data-painter]', { index: 1 })
    const ns = await wide('#nscard')
    check(ns && ns.inside && ns.page, `${width}px: the new-section card keeps the painter inside it`, ns)
    await page.close()
  }
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `${failed} failed` : 'all ok'); process.exit(failed ? 1 : 0)
})()
