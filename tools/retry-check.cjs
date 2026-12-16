/* Checks v40 on the demo build (Playwright): pieces that didn't paint can be painted again.
 * R1 a fill with failures ends with "Retry the N that didn't paint" beside the done buttons, and what landed is kept.
 * R2 the described pieces are kept on the wardrobe (saved), and show again, in the strip, when the wardrobe is read afresh.
 * R3 a retry repaints only those pieces (purpose 'retry', the picked painter) and makes no choosing turn (no fetchPieces).
 * R4 a piece that fails again stays retryable; a partial success lands what succeeded and keeps the rest.
 * R5 Stop leaves what hasn't landed waiting; "Let them go" clears them (saved).
 * R6 Other colours: a colour that couldn't be painted is kept and retried as the same repaint.
 *
 *   python3 tools/build.py && node tools/retry-check.cjs      (APP_DIR=... serves another copy of app/)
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
  const h = window.FoldedHost
  window.__reqs = []
  const f = h.fetchPieces, r = h.repaint
  h.fetchPieces = function (q) { window.__reqs.push({ k: 'fetch', purpose: q.purpose }); return f.call(this, q) }
  h.repaint = async function* (q) { window.__reqs.push({ k: 'repaint', purpose: q.purpose, retry: q.retry, renderer: q.renderer, name: q.piece && q.piece.name }); yield* r.call(this, q) }
}
const saved = (page) => page.evaluate(async () => { const d = await window.FoldedHost.load(); const w = d.people.Sam.wardrobes[0]; return { un: (w.unpainted || []).length, pieces: w.pieces.length, names: (w.unpainted || []).map((u) => u.piece.name) } })
const live = (page) => page.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; return { strip: (r.querySelector('#unp') || {}).textContent || '', hidden: r.querySelector('#unp') ? r.querySelector('#unp').hidden : true } })
async function main() {
  await new Promise((r) => server.listen(0, r))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(stage)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 })
  const before = (await saved(page)).pieces
  await page.click('.slide.on'); await page.waitForSelector('.pz')

  /* R1: Bring me more, three pieces, the first two fail to paint */
  await page.click('#more'); await page.waitForSelector('.ask')
  for (let i = 0; i < 30 && (await page.locator('#nval').textContent()) !== '3'; i++) await page.click('[data-st="-1"]')
  await page.click('[data-h="make"]')
  await page.evaluate(() => { let n = 0; window.__demoFail = (w) => w === 'fetch' && n++ < 2 })
  await page.click('#go'); await page.waitForSelector('#okdone', { timeout: 90000 })
  const btn = await page.locator('#retryn').textContent().catch(() => '')
  check(btn === "Retry the 2 that didn't paint", 'R1 the done screen offers "Retry the 2 that didn\'t paint"', btn)
  let st = await saved(page)
  await page.waitForTimeout(700)
  st = await saved(page)
  check(st.pieces === before + 1 && st.un === 2, 'R1/R2 the one that painted landed, the two that didn\'t are kept on the wardrobe (saved)', st)

  /* R2: read afresh (as coming back to it): the strip offers them again */
  await page.evaluate(() => window.wardReload('Sam'))
  await page.waitForSelector('.slide.on'); await page.waitForTimeout(500)
  let lv = await live(page)
  check(!lv.hidden && lv.strip.includes("2 didn't paint") && lv.strip.includes('Retry the 2'), 'R2 coming back to the wardrobe shows them again, with Retry and Let them go', lv)

  /* R3/R4: a retry that fails again: the same two, no choosing turn, the picked painter, both stay */
  const f0 = await page.evaluate(() => window.__reqs.filter((x) => x.k === 'fetch').length)
  await page.evaluate(() => { window.__demoFail = (w) => w === 'retry' })
  await page.selectOption('#unp [data-painter]', 'GPT image')
  await page.click('#unpgo'); await page.waitForFunction(() => !document.querySelector('#ward').shadowRoot.querySelector('#unpstop'), null, { timeout: 60000 })
  let rq = await page.evaluate(() => window.__reqs.filter((x) => x.k === 'repaint' && x.purpose === 'retry'))
  check(rq.length === 2 && rq.every((x) => x.retry === true && x.renderer === 'GPT image'), 'R3 the retry repaints those two, with the painter in the picker', rq)
  check((await page.evaluate(() => window.__reqs.filter((x) => x.k === 'fetch').length)) === f0, 'R3 no choosing turn: fetchPieces is not called')
  st = await saved(page)
  check(st.un === 2 && st.pieces === before + 1, 'R4 both failed again and stay retryable (saved), nothing added', st)

  /* R4: partial success: the first fails, the second paints */
  await page.evaluate(() => { let n = 0; window.__demoFail = (w) => w === 'retry' && n++ < 1 })
  await page.click('#unpgo'); await page.waitForFunction(() => !document.querySelector('#ward').shadowRoot.querySelector('#unpstop'), null, { timeout: 60000 })
  await page.waitForTimeout(700)
  st = await saved(page); lv = await live(page)
  check(st.un === 1 && st.pieces === before + 2, 'R4 partial success lands what painted and keeps the other', st)
  check(lv.strip.includes('1 painted') || lv.strip.includes("1 didn't paint"), 'R4 and says so', lv)

  /* R5: Stop leaves it waiting, Let them go clears it */
  await page.evaluate(() => { window.__demoFail = null })
  await page.click('#unpgo'); await page.click('#unpstop')
  await page.waitForFunction(() => !document.querySelector('#ward').shadowRoot.querySelector('#unpstop'), null, { timeout: 60000 })
  await page.waitForTimeout(700)
  st = await saved(page)
  check(st.un === 1 && st.pieces === before + 2, 'R5 Stop: nothing lands, the piece still waits', st)
  await page.click('#unplet'); await page.waitForTimeout(700)
  st = await saved(page)
  check(st.un === 0, 'R5 "Let them go" clears them (saved)', st)

  /* R6: Other colours: a colour that fails is kept, and the retry is the same repaint */
  if (!(await page.locator('.pz:visible').count())) { await page.click('.slide.on'); await page.waitForSelector('.pz') }
  await page.locator('.pz:visible').first().click(); await page.waitForSelector('.tints [data-tint]')
  await page.evaluate(() => { window.__demoFail = (w) => w === 'recolour' })
  await page.locator('.tints [data-tint]').nth(1).click(); await page.waitForSelector('.tnow [data-t="paint"]')
  await page.click('.tnow [data-t="paint"]'); await page.waitForSelector('.tnow [data-t="both"]'); await page.click('.tnow [data-t="both"]')
  await page.waitForTimeout(3500)
  st = await saved(page)
  check(st.un === 1, 'R6 a colour that could not be painted is kept to retry', st)
  const r0 = await page.evaluate(() => window.__reqs.filter((x) => x.k === 'repaint').length)
  await page.evaluate(() => { window.__demoFail = null })
  await page.click('#retryn'); for (let i = 0; i < 60 && (await saved(page)).un; i++) await page.waitForTimeout(500)
  await page.waitForTimeout(700)
  const rr = await page.evaluate(() => window.__reqs.filter((x) => x.k === 'repaint').slice(-1)[0])
  st = await saved(page)
  check(rr.purpose === 'recolour' && st.un === 0 && st.pieces === before + 3, 'R6 the retry is the same recolour repaint, and it lands', { rr, st })
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
}
main().then(() => { console.log(failed ? `${failed} failed` : 'all ok'); process.exit(failed ? 1 : 0) }).catch((e) => { console.error(e); process.exit(1) })
