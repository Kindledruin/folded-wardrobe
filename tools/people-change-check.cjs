/* Checks v42 on the demo build (Playwright): the host says who's here changed (host.md, onPeopleChanged), and Folded updates in place.
 * Bug: Sam restarted the questions keeping her wardrobe, then took Rowan out of the room; the host reloaded Folded, which started
 * with a saved wardrobe and dropped her into it, her half-done questions lost.
 * Covers: mid-questions after "keep the wardrobe", a person removed and another added, answers kept, no reload (same document,
 * no navigation), the person tiles redrawn only on the step that shows them, Sam never removed, the person she is answering for
 * stepping out (answers kept, said plainly, fetching waits) and coming back, the wardrobe's person switcher updating (the open
 * wardrobe's person leaving opens the first person's, nothing saved lost), and a host without the hook working as before. No page errors.
 *
 *   python3 tools/build.py && node tools/people-change-check.cjs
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

async function open(browser, base, errors, query = '') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  page.navs = 0
  page.on('framenavigated', () => { page.navs++ })
  await page.goto(`${base}/index.html?place=Australia,AUD${query}`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore && window.demoHere)
  await page.evaluate(() => {
    window.__same = 'same-document'
    const h = window.FoldedHost; window.__saves = []
    const sv = h.save
    h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
  })
  return page
}
const here = (page, ids) => page.evaluate((x) => window.demoHere(x), ids)
const settle = (page) => page.waitForTimeout(250)
const tiles = (page) => page.$$eval('#people [data-n]', (xs) => xs.map((x) => x.dataset.n))
const same = (page) => page.evaluate(() => window.__same)
const switcher = (page) => page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return { all: [...R.querySelectorAll('#who button')].map((b) => b.dataset.p), on: [...R.querySelectorAll('#who button.on')].map((b) => b.dataset.p) } })

/* the demo's wardrobe is full already: open it, then "Start the questions again" and keep it, as Sam did */
async function keepAndRestart(page) {
  await page.waitForSelector('#skipsel'); await page.selectOption('#skipsel', 'wardrobe')
  await page.waitForFunction(() => document.querySelector('#ward').shadowRoot && document.querySelector('#ward').shadowRoot.querySelector('.slide.on'), null, { timeout: 60000 })
  await page.click('#again'); await page.waitForSelector('#againask'); await page.click('#againyes')
  await page.waitForSelector('#people [data-n]')
}
const nextOff = (page) => page.evaluate(() => document.getElementById('next').disabled)

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- A: mid-questions after "keep the wardrobe": Rowan taken out, answers kept, nothing reloads ---- */
  {
    const page = await open(browser, base, errors)
    await keepAndRestart(page)
    check(JSON.stringify(await tiles(page)) === '["Sam","Rowan","Jude"]', 'A: the questions open with everyone here', await tiles(page))
    await page.click('#people [data-n="Sam"]'); await page.click('#fwd')
    await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
    await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').nth(2).click()
    await page.evaluate(() => { window.__chips = document.getElementById('chips') })
    const navs = page.navs
    await here(page, ['Sam', 'Jude']); await settle(page)
    check((await same(page)) === 'same-document' && page.navs === navs, 'A: nothing reloaded when Rowan was taken out', { navs: page.navs, was: navs })
    check(await page.evaluate(() => !document.getElementById('ward').classList.contains('on')), 'A: she is still in the questions, not dropped into her wardrobe')
    check(await page.evaluate(() => document.getElementById('chips') === window.__chips), 'A: the step she is on is untouched (same chips, no redraw)')
    check((await page.locator('#chips .chip.on').count()) === 1 && (await page.locator('#chips .chip').nth(2).evaluate((x) => x.classList.contains('on'))), 'A: the shade she ticked is kept')
    check(!(await page.$('#leftnote')), 'A: no notice: Sam is who she is answering for, and she is still here')
    /* back to the first screen: only the people here are offered, Sam still chosen */
    await page.click('#back'); await page.click('#back')
    await page.waitForSelector('#people [data-n]')
    check(JSON.stringify(await tiles(page)) === '["Sam","Jude"]', 'A: the first screen offers only who is here now', await tiles(page))
    check(await page.evaluate(() => document.querySelector('#people [data-n="Sam"]').classList.contains('on')), 'A: Sam is still the one chosen')
    check((await page.locator('#whos .wh').allTextContents()).every((t) => !/Rowan/.test(t)), 'A: the header no longer shows Rowan')
    /* someone is added back while she is on this step: the tiles update in place */
    const redTile = await page.evaluate(() => (window.__tile = document.querySelector('#people')) && true)
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    check(JSON.stringify(await tiles(page)) === '["Sam","Rowan","Jude"]', 'A: Rowan comes back as a tile', await tiles(page))
    check(await page.evaluate(() => document.querySelector('#people [data-n="Sam"]').classList.contains('on')), 'A: Sam is still chosen after the tiles were redrawn', redTile)
    /* Sam is a person, never removed, even if the host forgets her */
    await here(page, ['Jude']); await settle(page)
    check(JSON.stringify(await tiles(page)) === '["Sam","Jude"]' || JSON.stringify(await tiles(page)) === '["Jude","Sam"]', 'A: Sam is never removed', await tiles(page))
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    /* forwards again: every answer is still there */
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile')
    check((await page.locator('#shapes .tile.on').count()) === 1 && (await page.locator('#builds .tile.on').count()) === 1, 'A: her shape and build are kept')
    await page.click('#fwd'); await page.waitForSelector('#chips .chip')
    check(await page.locator('#chips .chip').nth(2).evaluate((x) => x.classList.contains('on')), 'A: her shade is still ticked')
    await page.close()
  }

  /* ---- B: the person she is answering for steps out and comes back ---- */
  {
    const page = await open(browser, base, errors)
    await keepAndRestart(page)
    await page.click('#people [data-n="Rowan"]'); await page.click('[data-md="together"]'); await page.click('#fwd')
    await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').nth(1).click(); await page.locator('#builds .tile').nth(2).click()
    const navs = page.navs
    await here(page, ['Sam', 'Jude']); await settle(page)
    const note = await page.textContent('#leftnote').catch(() => '')
    check(/Rowan has stepped out/.test(note) && /answers for Rowan are kept/.test(note), 'B: she is told plainly, and that her answers are kept', note)
    check((await same(page)) === 'same-document' && page.navs === navs, 'B: nothing reloaded')
    check((await page.locator('#shapes .tile.on').count()) === 1 && (await page.locator('#builds .tile.on').count()) === 1, 'B: the shape and build she picked for Rowan are kept')
    await page.click('#fwd'); await page.waitForSelector('#chips .chip'); await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    check(/stepped out/.test(await page.textContent('#leftnote')), 'B: the notice follows her to the last question')
    await page.click('#ways [data-w="make"]')
    check(await nextOff(page), 'B: bringing pieces waits while Rowan is out (nothing could answer)')
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    check(!(await page.$('#leftnote')), 'B: the notice goes when Rowan is back')
    check(!(await nextOff(page)), 'B: and she can carry on, with the same answers')
    await page.click('#back'); await page.click('#back'); await page.click('#back')
    await page.waitForSelector('#shapes .tile.on')
    check(await page.locator('#builds .tile').nth(2).evaluate((x) => x.classList.contains('on')), 'B: still the build she picked')
    await page.close()
  }

  /* ---- C: the wardrobe's person switcher ---- */
  {
    const page = await open(browser, base, errors)
    await page.waitForSelector('#skipsel'); await page.selectOption('#skipsel', 'companion')
    await page.waitForFunction(() => { const R = document.querySelector('#ward').shadowRoot; const b = R && R.querySelector('#who button.on'); return b && b.dataset.p === 'Rowan' && R.querySelector('.slide.on') }, null, { timeout: 60000 })
    let sw = await switcher(page)
    check(JSON.stringify(sw.all) === '["Sam","Rowan","Jude"]' && sw.on[0] === 'Rowan', 'C: the wardrobe opens on Rowan, with all three in the switcher', sw)
    const before = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return R.querySelectorAll('.slide:not(.empty)').length })
    const navs = page.navs
    await here(page, ['Sam', 'Jude']); await settle(page)
    sw = await switcher(page)
    check(JSON.stringify(sw.all) === '["Sam","Jude"]', 'C: Rowan is gone from the switcher', sw)
    check(JSON.stringify(sw.on) === '["Sam"]', 'C: the first person is open, as on load', sw)
    check((await same(page)) === 'same-document' && page.navs === navs, 'C: nothing reloaded')
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    sw = await switcher(page)
    check(JSON.stringify(sw.all) === '["Sam","Rowan","Jude"]' && JSON.stringify(sw.on) === '["Sam"]', 'C: Rowan is back in the switcher, Sam still open', sw)
    await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; R.querySelector('#who [data-p="Rowan"]').click() })
    await settle(page)
    check(JSON.stringify((await switcher(page)).on) === '["Rowan"]', 'C: his button works again')
    check((await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return R.querySelectorAll('.slide:not(.empty)').length })) === before, 'C: his wardrobe is just as it was', before)
    /* someone new: Jude starts out of the room, and is added */
    await here(page, ['Sam', 'Rowan']); await settle(page)
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; R.querySelector('#who [data-p="Jude"]').click() })
    await settle(page)
    check(JSON.stringify((await switcher(page)).on) === '["Jude"]', 'C: someone brought back opens their wardrobe')
    /* what was saved for someone who stepped out stays in every save */
    await here(page, ['Sam']); await settle(page)
    await page.evaluate(() => window.wardPause())
    const saved = await page.evaluate(() => window.__saves[window.__saves.length - 1])
    const pieces = (id) => saved && saved.people[id] && saved.people[id].wardrobes.reduce((n, w) => n + w.pieces.length, 0)
    check(pieces('Rowan') > 0 && pieces('Jude') > 0 && pieces('Sam') > 0, 'C: Rowan and Jude stepped out, and every save still holds their wardrobes', { rowan: pieces('Rowan'), jude: pieces('Jude') })
    await page.close()
  }

  /* ---- C2: someone new, who was never here this opening: their saved wardrobe is there ---- */
  {
    const page = await open(browser, base, errors, '&here=Sam,Rowan')
    await page.waitForSelector('#skipsel'); await page.selectOption('#skipsel', 'wardrobe')
    await page.waitForFunction(() => { const R = document.querySelector('#ward').shadowRoot; return R && R.querySelector('#who button') && R.querySelector('.slide.on') }, null, { timeout: 60000 })
    check(JSON.stringify((await switcher(page)).all) === '["Sam","Rowan"]', 'C2: it starts with Sam and Rowan', await switcher(page))
    await here(page, ['Sam', 'Rowan', 'Jude']); await settle(page)
    check(JSON.stringify((await switcher(page)).all) === '["Sam","Rowan","Jude"]' && (await switcher(page)).on[0] === 'Sam', 'C2: Jude is added, Sam stays open', await switcher(page))
    await page.evaluate(() => { document.querySelector('#ward').shadowRoot.querySelector('#who [data-p="Jude"]').click() }); await settle(page)
    const slides = await page.evaluate(() => document.querySelector('#ward').shadowRoot.querySelectorAll('.slide:not(.empty)').length)
    check(slides > 0, 'C2: his wardrobe opens, with what was saved for him', slides)
    await page.close()
  }

  /* ---- D: a host without the hook works exactly as before ---- */
  {
    const page = await open(browser, base, errors, '&hook=0')
    check(await page.evaluate(() => window.FoldedHost.onPeopleChanged === undefined), 'D: this host has no onPeopleChanged')
    await keepAndRestart(page)
    await page.click('#people [data-n="Sam"]'); await page.click('#fwd')
    await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click()
    await here(page, ['Sam', 'Jude']); await settle(page)
    check(await page.evaluate(() => !document.getElementById('ward').classList.contains('on')), 'D: she stays in the questions')
    check((await page.locator('#shapes .tile.on').count()) === 1, 'D: her answers are as they were')
    await page.close()
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close()
  server.close()
  if (failed) { console.log(`\n${failed} failed`); process.exit(1) }
  console.log('\nall passed')
}
main().catch((e) => { console.error(e); process.exit(1) })
