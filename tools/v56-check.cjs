/* Checks v56 on the demo build (Playwright), with the demo host as it is:
 *   N1 a new wardrobe made in the demo gets pieces from its first fill, and stays (it is not dropped as "nothing came in")
 *   N2 the wardrobe it was made beside is untouched, and "Start the questions again" on a full wardrobe still only thinks (no pieces)
 *   F1 Start fresh clears the paintings waiting to retry (the unpainted list), saved, so a retry can't drop them into Casual
 *
 *   python3 tools/build.py && node tools/v56-check.cjs      (APP_DIR=... serves another copy of app/)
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
const saved = (page) => page.evaluate(async () => JSON.parse(JSON.stringify(await window.FoldedHost.load())))
const menu = async (page) => { if (!(await page.locator('#wmenu').isVisible())) await page.click('#wselbtn'); await page.waitForSelector('#wmenu:not([hidden])') }
async function open(browser, base, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.waitForTimeout(900)
  return page
}
/* the questions, answered by hand, to the end of the first fill */
async function questions(page) {
  await page.waitForSelector('#people .tile'); if (!(await page.locator('#people .tile.on').count())) await page.locator('#people .tile').first().click()
  await page.click('#fwd')
  await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
  await page.click('#ways [data-w="both"]'); await page.click('#fwd')
  await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 120000 })
}
async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []

  /* ---- N1/N2: a new wardrobe in the demo gets pieces and stays ---- */
  {
    const page = await open(browser, base, errors)
    const before = await saved(page)
    await menu(page); await page.click('#wnew'); await page.waitForSelector('#againask #nwname')
    await page.fill('#nwname', 'Evenings'); await page.click('#nwgo'); await page.waitForSelector('#people [data-n]')
    await questions(page)
    const said = await page.evaluate(() => document.body.innerText)
    check(!/wasn't made/.test(said), 'N1 the first fill does not end with "Nothing came in, so the new wardrobe wasn\'t made"')
    await page.click('#openit'); await page.waitForSelector('.slide.on', { state: 'attached', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(600)
    const after = await saved(page), sam = after.people.Sam
    check(sam.wardrobes.length === 2 && sam.wardrobes[1].name === 'Evenings' && sam.current === sam.wardrobes[1].id, 'N1 Sam now has two wardrobes and Evenings is the one open', sam.wardrobes.map((w) => w.name))
    check(sam.wardrobes[1].pieces.length > 0 && sam.wardrobes[1].pieces.every((p) => p.sec === 'Casual'), 'N1 the new wardrobe has pieces, in its one section', sam.wardrobes[1].pieces.length)
    check(JSON.stringify(sam.wardrobes[0]) === JSON.stringify(before.people.Sam.wardrobes[0]), 'N2 the wardrobe it was made beside is exactly as it was')
  }

  /* ---- N2: the questions again, keeping a full wardrobe: it thinks out loud and brings no pieces ---- */
  {
    const page = await open(browser, base, errors)
    const n0 = (await saved(page)).people.Sam.wardrobes[0].pieces.length
    await page.click('#again'); await page.waitForSelector('#againask')
    await page.click('#againyes')
    await questions(page)
    await page.click('#openit'); await page.waitForSelector('.slide.on', { state: 'attached', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(600)
    check((await saved(page)).people.Sam.wardrobes[0].pieces.length === n0, 'N2 starting the questions again on a full wardrobe still brings no new pieces')
  }

  /* ---- F1: Start fresh clears the paintings waiting to retry ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    await page.click('#more'); await page.waitForSelector('.ask')
    for (let i = 0; i < 30 && (await page.locator('#nval').textContent()) !== '3'; i++) await page.click('[data-st="-1"]')
    await page.click('[data-h="make"]')
    await page.evaluate(() => { let n = 0; window.__demoFail = (w) => w === 'fetch' && n++ < 2 })
    await page.click('#go'); await page.waitForSelector('#okdone', { timeout: 90000 })
    await page.waitForTimeout(700)
    const un = () => page.evaluate(async () => (((await window.FoldedHost.load()).people.Sam.wardrobes[0]).unpainted || []).length)
    check(await un() === 2, 'F1 two paintings are waiting to retry, saved')
    await page.evaluate(() => { window.__demoFail = null })
    check(await page.evaluate(() => window.wardFresh()) === true, 'F1 Start fresh went through')
    await page.waitForTimeout(500)
    check(await un() === 0, 'F1 and it cleared them: nothing is left waiting to be dropped into Casual')
    const strip = await page.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const u = r.querySelector('#unp'); return { hidden: !u || u.hidden, retry: !!r.querySelector('#retryn') } })
    check(strip.hidden && !strip.retry, 'F1 the "Retry" strip and button are gone', strip)
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
