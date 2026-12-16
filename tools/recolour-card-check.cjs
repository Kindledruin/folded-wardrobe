/* Checks v39 on the demo build (Playwright): the piece's side card in the room.
 * B1 a tap on a swatch (or the wheel) only previews; "+ Add this colour" lists it; chips only once something is listed; the same colour is
 *    never listed twice (by name, so a red from a swatch and a red from the wheel are one).
 * B2 the preview recolours the picture keeping its light and shade (a deep red reads as red) and still says it is only a quick look; the
 *    colour's plain name ("deep red") is what the painter is asked for.
 * B3 the picture keeps its size when chips and buttons are added; the card grows and scrolls inside the room.
 * B4 the piece's note is smaller (0.88rem), still italic.
 * B5 clicking the picture opens a larger view in a second card beside it (over everything when narrow, v45): a labelled button, it follows the preview,
 *    the real picture and another piece, and closes with ✕ or Escape, focus back on the picture button. No page errors.
 *
 *   python3 tools/build.py && node tools/recolour-card-check.cjs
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
const SHOT = process.env.SHOT || ''

const spy = () => {
  const h = window.FoldedHost; window.__paints = []
  const r = h.repaint
  h.repaint = async function* (q) { window.__paints.push(JSON.parse(JSON.stringify(q))); yield* r.call(this, q) }
}
async function open(browser, base, errors, size = { width: 1280, height: 760 }) {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: SHOT ? 2 : 1 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(spy)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 })
  await page.click('.slide.on'); await page.waitForSelector('.pz')
  /* (mobile 3) the room grows out of its slide (about half a second): measure once it has, or B3's first size is taken mid-way */
  await page.waitForFunction(() => { const r = document.querySelector('#ward').shadowRoot.querySelector('#rp'); return r && !r.getAnimations().length && getComputedStyle(r).transform === 'none' }, null, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(150)
  return page
}
const pickNth = async (page, nth) => {
  const ids = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => !p.source && !['Reds', 'Blues', 'Greens'].includes(p.fam)).map((p) => String(p.id)) })
  const shown = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))).filter((x) => ids.includes(x))
  await page.locator(`.pz[data-id="${shown[nth]}"]`).click(); await page.waitForSelector('.tints [data-tint]')
}
const sw = (f) => `.tints [data-tint="${f}"]`
const wheel = (page, v) => page.locator('#tpick').evaluate((i, x) => { i.value = x; i.dispatchEvent(new Event('input', { bubbles: true })) }, v)
const imgSrc = (page) => page.locator('.cshow img').getAttribute('src')
/* the average colour of the picture the card shows (its opaque pixels) */
const avg = (page) => page.evaluate(async () => {
  const img = document.querySelector('#ward').shadowRoot.querySelector('.cshow img'); const i = new Image(); i.src = img.src; await i.decode()
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 64); const d = g.getImageData(0, 0, 64, 64).data
  let r = 0, gg = 0, b = 0, n = 0; for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; n++ } return [r / n, gg / n, b / n]
})
const box = (page, sel) => page.locator(sel).boundingBox()

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- B1, B2, B3, B4 ---- */
  {
    const page = await open(browser, base, errors)
    await pickNth(page, 0)
    const plainSrc = await imgSrc(page)
    const h0 = (await box(page, '.cshow')).height, w0 = (await box(page, '.cshow')).width
    check(await page.locator('.ttick').count() === 0 && await page.locator('[data-t="add"]').count() === 0, 'B1: nothing is previewed or listed to start')
    await page.click(sw('Reds')); await page.waitForTimeout(500)
    check(await page.locator('.ttick').count() === 0, 'B1: tapping a swatch does not add it to the list (no chips)')
    check(await page.locator('.prow [data-t="add"]').count() === 1 && /Add this colour/.test(await page.textContent('[data-t="add"]')) && /only a tint/.test(await page.textContent('#tnow')), 'B1: a "+ Add this colour" button sits beside the preview line, which still says it is only a quick look')
    check(await page.locator(sw('Reds')).getAttribute('aria-pressed') === 'false', 'B1: the swatch is not "on the list" yet')
    /* B2: the preview reads as red */
    const src = await imgSrc(page), [r, g, b] = await avg(page)
    check(src !== plainSrc && /^data:image\/png/.test(src), 'B2: the preview is the picture recoloured (not a filter chain)', src.slice(0, 30))
    check(r > g + 35 && r > b + 35, 'B2: a red preview reads as red', { r, g, b })
    await page.click(sw('Blues')); await page.waitForTimeout(500)
    const [r2, g2, b2] = await avg(page)
    check(b2 > r2 + 20 && b2 > g2, 'B2: and blue reads as blue', { r2, g2, b2 })
    await page.click(sw('Reds')); await page.waitForTimeout(300)
    await page.click('[data-t="add"]')
    check(await page.locator('.ttick').count() === 1 && await page.locator(sw('Reds')).getAttribute('aria-pressed') === 'true', 'B1: Add lists it, and only then do the chips appear')
    /* dedupe: the same red from the wheel */
    await wheel(page, '#b02020'); await page.waitForTimeout(300)
    check(await page.locator('[data-t="add"]').isDisabled(), 'B1: a red from the wheel is the same colour: Add says it is on the list already')
    await page.evaluate(() => { const b = document.querySelector('#ward').shadowRoot.querySelector('[data-t="add"]'); b.removeAttribute('disabled'); b.removeAttribute('aria-disabled'); b.click() })
    check(await page.locator('.ttick').count() === 1 && /already on the list/.test(await page.textContent('.tdup')), 'B1: and it is never listed twice, even when forced', await page.locator('.ttick').count())
    /* the painter's words for a deep colour */
    await wheel(page, '#8b1a1a'); await page.waitForTimeout(300)
    const [r3, g3, b3] = await avg(page)
    check(r3 > g3 + 25 && r3 > b3 + 25, 'B2: a deep red from the wheel still reads as red', { r3, g3, b3 })
    await page.click('[data-t="add"]')
    check(await page.locator('.ttick').count() === 2, 'B1: a different red (deep) can be added')
    await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction(() => window.__paints.filter((p) => p.purpose === 'recolour').length === 2, null, { timeout: 20000 })
    const names = (await page.evaluate(() => window.__paints.filter((p) => p.purpose === 'recolour').map((p) => p.colour.name)))
    check(JSON.stringify(names) === JSON.stringify(['red', 'deep red']), 'B2: the painter is asked for each colour by its plain name (red, deep red)', names)
    const pr = await page.evaluate(() => window.FoldedMake.makePrompt({ type: 'top', name: 'knit', colour: 'deep red' }).prompt)
    check(/deep red knit/.test(pr), 'B2: and the making prompt carries it', pr.slice(0, 120))
    await page.waitForTimeout(1500)
    await page.close()
  }
  {
    const page = await open(browser, base, errors)
    await pickNth(page, 0)
    const h0 = (await box(page, '.cshow')).height, w0 = (await box(page, '.cshow')).width
    const img0 = await page.locator('.cshow img').evaluate((i) => [i.getBoundingClientRect().width, i.getBoundingClientRect().height])
    if (SHOT) await page.click(sw('Blues')), await page.waitForTimeout(500), await page.screenshot({ path: SHOT.replace('.png', '-preview.png') })
    for (const f of ['Blues', 'Purples', 'Yellows']) { await page.click(sw(f)); await page.waitForTimeout(250); await page.click('[data-t="add"]') }
    const h1 = (await box(page, '.cshow')).height, w1 = (await box(page, '.cshow')).width
    const img1 = await page.locator('.cshow img').evaluate((i) => [i.getBoundingClientRect().width, i.getBoundingClientRect().height])
    check(Math.abs(h1 - h0) < 1 && Math.abs(w1 - w0) < 1, 'B3: the picture\'s frame keeps its size when chips and buttons are added', { h0, h1, w0, w1 })
    check(Math.abs(img1[0] - img0[0]) < 2 && Math.abs(img1[1] - img0[1]) < 2, 'B3: and so does the picture', { img0, img1 })
    const sc = await page.locator('#close').evaluate((c) => ({ ov: getComputedStyle(c).overflowY, sh: c.scrollHeight, ch: c.clientHeight }))
    const rp = await box(page, '#rp'), cl = await box(page, '#close')
    check(sc.ov === 'auto' && cl.y >= rp.y && cl.y + cl.height <= rp.y + rp.height + 1, 'B3: the card grows but stays inside the room, scrolling when it is taller', { sc, cl, rp })
    const q = await page.locator('.cwords q').evaluate((e) => ({ fs: parseFloat(getComputedStyle(e).fontSize), st: getComputedStyle(e).fontStyle }))
    check(Math.abs(q.fs - 14.08) < 0.3 && q.st === 'italic', 'B4: the note is 0.88rem (about 14px) and still italic', q)
    if (SHOT) {
      await page.click(sw('Reds')); await page.waitForTimeout(500); await page.click('[data-t="add"]')
      await page.click('#cshowbtn'); await page.waitForTimeout(500)
      await page.screenshot({ path: SHOT })
    }
    await page.close()
  }

  /* ---- B5 ---- */
  {
    const page = await open(browser, base, errors)
    await pickNth(page, 0)
    const btn = page.locator('#cshowbtn')
    check(await btn.evaluate((b) => b.tagName === 'BUTTON') && /View .* larger/.test(await btn.getAttribute('aria-label')) && await btn.getAttribute('aria-expanded') === 'false', 'B5: the picture is a button with a label')
    check(await page.locator('#big').isHidden(), 'B5: no larger view to start')
    await btn.click(); await page.waitForTimeout(300)
    const big = await box(page, '#big'), cl = await box(page, '#close'), gr = await box(page, '#rgrid')
    check(await page.locator('#big').isVisible() && big.x + big.width <= cl.x + 2 && big.x >= gr.x, 'B5: a second card opens beside the piece\'s card (not a modal)', { big, cl })
    check(await page.locator('#bigimg').getAttribute('src') === await imgSrc(page) && await btn.getAttribute('aria-expanded') === 'true', 'B5: it shows the same picture')
    check(await page.locator('.rp').isVisible() && await page.locator('.pz').first().isVisible(), 'B5: and the room is still there to click in')
    await page.click(sw('Reds')); await page.waitForTimeout(600)
    check(await page.locator('#bigimg').getAttribute('src') === await imgSrc(page) && /^data:/.test(await page.locator('#bigimg').getAttribute('src')), 'B5: it follows the preview as swatches are tapped')
    const name0 = await page.textContent('#bigname')
    await pickNth(page, 1); await page.waitForTimeout(400)
    const name1 = await page.textContent('#bigname')
    check(name0 !== name1 && name1 === (await page.textContent('.cwords b')) && await page.locator('#big').isVisible(), 'B5: it follows her to another piece', { name0, name1 })
    check(await page.locator('#bigimg').getAttribute('src') === await imgSrc(page), 'B5: with that piece\'s picture')
    /* the real picture once it lands */
    await page.click(sw('Purples')); await page.click('[data-t="add"]'); await page.click('[data-t="paint"]'); await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /Painted in/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 20000 })
    await page.waitForTimeout(500)
    const fo = await page.locator('.cshow img').evaluate((i) => i.style.filter), bf = await page.locator('#bigimg').evaluate((i) => i.style.filter)
    check(await page.locator('#bigimg').getAttribute('src') === await imgSrc(page) && fo === bf && !/^data:/.test(await imgSrc(page)), 'B5: and the real repainted picture once it lands', { fo, bf })
    await page.keyboard.press('Escape'); await page.waitForTimeout(300)
    check(await page.locator('#big').isHidden() && await page.locator('.rp').isVisible(), 'B5: Escape closes the larger view first, and not the room')
    check(await page.evaluate(() => document.querySelector('#ward').shadowRoot.activeElement && document.querySelector('#ward').shadowRoot.activeElement.id) === 'cshowbtn', 'B5: focus goes back to the picture button')
    await page.click('#cshowbtn'); await page.waitForTimeout(200)
    check(await page.evaluate(() => document.querySelector('#ward').shadowRoot.activeElement.id) === 'bigx', 'B5: opening it puts focus on its ✕')
    await page.click('#bigx'); await page.waitForTimeout(200)
    check(await page.locator('#big').isHidden() && await page.evaluate(() => document.querySelector('#ward').shadowRoot.activeElement.id) === 'cshowbtn', 'B5: ✕ closes it and focus returns to the picture')
    await page.close()
  }
  {
    const page = await open(browser, base, errors, { width: 390, height: 800 })
    await pickNth(page, 0)
    await page.click('#cshowbtn'); await page.waitForTimeout(400)
    const big = await box(page, '#big'), cl = await box(page, '#close')
    // v45 (Tris: it dropped the big picture below the piece): with no room beside, it opens over everything, and a tap on the dim closes it
    const onTop = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot, b = R.getElementById('big'); return getComputedStyle(b).position === 'fixed' && b.contains(R.elementFromPoint(innerWidth / 2, innerHeight / 2)) })
    check(await page.locator('#big').isVisible() && onTop && big.x <= 16 && big.y <= 16 && big.width >= 390 - 32 && big.height >= 800 - 32, 'B5: with no room beside, it opens over everything (v45)', { big, cl, onTop })
    await page.mouse.click(195, 4); await page.waitForTimeout(200)
    check(await page.locator('#big').isHidden() && await page.evaluate(() => document.querySelector('#ward').shadowRoot.activeElement.id) === 'cshowbtn', 'B5: a tap on the dimmed page closes it, focus back on the picture')
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'B5: and nothing scrolls sideways')
    await page.close()
  }

  await browser.close(); server.close()
  check(errors.length === 0, 'no page errors', errors)
  console.log(failed ? `\n${failed} FAILED` : '\nall passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
