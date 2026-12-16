/* Checks finding pieces in shops on the demo build (Playwright): the where toggles, asking for the country once, links
 * shown on found pieces, a worn shop photo kept uncut and said, and no page errors.
 *
 *   python3 tools/build.py && node tools/find-check.cjs
 *
 * Needs Playwright (npm i -g playwright, or NODE_PATH pointing at one). Serves app/ itself on a free port. The demo
 * host scripts found pieces from its own local drawings (src/hosts/demo.js); ?place=Country,CUR gives it a place,
 * ?worn=1 makes the first of every five found photos one of someone wearing it.
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

let failed = 0
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++ }

/* every fetch request the host is handed, kept for checking */
const spy = () => { const h = window.FoldedHost, f = h.fetchPieces; window.__reqs = []; h.fetchPieces = function (r) { window.__reqs.push(JSON.parse(JSON.stringify(r))); return f.call(this, r) } }

async function open(browser, base, query, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${query}: console: ${m.text()}`) })
  await page.goto(`${base}/index.html${query}`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(spy)
  return page
}

async function bringMore(page) {
  await page.selectOption('#skipsel', 'more')
  await page.waitForSelector('#whererow', { state: 'attached', timeout: 15000 })
}

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- Bring me more, with no place from the host: the toggles, asking once, links, a worn photo said ---- */
  {
    const page = await open(browser, base, '?worn=1', errors)
    await bringMore(page)
    check(await page.locator('#whererow').isHidden() === (await page.getAttribute('[data-h="find"]', 'aria-checked') !== 'true' && await page.getAttribute('[data-h="both"]', 'aria-checked') !== 'true'), 'where row shows only for find or both')
    await page.click('[data-h="make"]')
    check(await page.locator('#whererow').isHidden(), 'make hides where from')
    await page.click('[data-h="find"]')
    check(await page.locator('#whererow').isVisible(), 'find shows where from')
    const pressed = async () => Object.fromEntries(await Promise.all(['near', 'ships', 'anywhere'].map(async (k) => [k, await page.getAttribute(`#whererow [data-wh="${k}"]`, 'aria-pressed')])))
    check(JSON.stringify(await pressed()) === JSON.stringify({ near: 'true', ships: 'true', anywhere: 'false' }), 'near me and ships here on to start, everywhere off')
    await page.click('#whererow [data-wh="near"]')
    await page.click('#whererow [data-wh="ships"]')
    check((await pressed()).ships === 'true', 'the last one on stays on')
    check(/One has to stay on/.test(await page.textContent('#wheretip')), 'and says why')
    await page.click('#whererow [data-wh="anywhere"]')
    check(JSON.stringify(await pressed()) === JSON.stringify({ near: 'false', ships: 'true', anywhere: 'true' }), 'several at once')
    check(/ask which country/.test(await page.textContent('#wheretip')), 'says it will ask for the country')
    for (let i = 0; i < 6; i++) await page.click('[data-st="-1"]')
    await page.click('#go')
    await page.waitForSelector('#pcountry')
    check(await page.isDisabled('#pgo'), 'no country, no going on')
    await page.fill('#pcountry', '  New   Zealand ')
    await page.click('#pgo')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const req = (await page.evaluate(() => window.__reqs)).at(-1)
    check(req.how === 'find' && JSON.stringify(req.where) === '["ships","anywhere"]', `the request carries where (${JSON.stringify(req.where)})`)
    check(JSON.stringify(req.place) === '{"country":"New Zealand"}', `and only the country (${JSON.stringify(req.place)})`)
    const lines = await page.textContent('#lines')
    check(/photographed on someone/.test(lines), 'a worn shop photo is kept uncut, and said')
    check(!/cleanly off the shop's photo/.test(lines), 'product shots on a plain backdrop are cut out')
    check((lines.match(/photographed on someone/g) || []).length === 1, 'only the worn one is kept uncut')
    await page.click('#seenew')
    await page.locator('.pz').first().click()
    const href = await page.getAttribute('.shoplink', 'href')
    check(/^https:\/\/example\.com\//.test(href || ''), `a found piece shows its link (${href})`)
    check(await page.getAttribute('.shoplink', 'target') === '_blank' && /noopener/.test(await page.getAttribute('.shoplink', 'rel')), 'opened safely, in a new window')
    check(/Field & Fen|Northwool|The Linen Room|Harbour Supply|Mossgate/.test(await page.textContent('.cwords .src')), 'with its shop')
    // asked once: the next fetch that finds goes straight on, with the same country
    await page.click('#more')
    await page.waitForSelector('#whererow')
    check(/Shops for New Zealand/.test(await page.textContent('#wheretip')), 'the country is remembered')
    for (let i = 0; i < 9; i++) await page.click('[data-st="-1"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    check(await page.locator('#pcountry').count() === 0, 'and not asked again')
    const again = (await page.evaluate(() => window.__reqs)).at(-1)
    check(JSON.stringify(again.place) === '{"country":"New Zealand"}', 'the second request carries it too')
    // what's saved keeps the country, and nothing more about where she is
    const saved = await page.evaluate(() => window.FoldedHost.load())
    check(JSON.stringify(saved.place) === '{"country":"New Zealand"}', 'saved with the wardrobe, country only')
    // a drawn piece never asks
    await page.click('#more')
    await page.waitForSelector('#whererow', { state: 'attached' })
    await page.click('[data-h="make"]')
    for (let i = 0; i < 9; i++) await page.click('[data-st="-1"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const drawn = (await page.evaluate(() => window.__reqs)).at(-1)
    check(drawn.how === 'make' && !('where' in drawn) && !('place' in drawn), 'make sends neither where nor place')
    await page.close()
  }

  /* ---- The questions: the host gives the place ---- */
  async function toFetching(page) {
    await page.waitForSelector('#people [data-n]')
    await page.click('#people [data-n="Sam"]')
    await page.click('#fwd')
    await page.waitForSelector('#shapes .tile')
    await page.locator('#shapes .tile').first().click()
    await page.locator('#builds .tile').first().click()
    await page.click('#fwd')
    await page.waitForSelector('#skipon')
    await page.click('#skipon')
    await page.waitForSelector('#cutgrid')
    await page.click('#skipon')
    await page.waitForSelector('#ways .tile')
  }
  {
    const page = await open(browser, base, '?place=Australia,AUD', errors)
    await toFetching(page)
    await page.click('#ways [data-w="both"]')
    const tog = async (k) => page.getAttribute(`.where [data-wh="${k}"]`, 'aria-checked')
    check(await tog('near') === 'true' && await tog('ships') === 'true' && await tog('anywhere') === 'false', 'questions: three toggles, near me and ships here on')
    check(/Shops for Australia, prices in AUD/.test(await page.textContent('.placeline')), 'questions: the host\'s place is shown, not asked')
    check(await page.locator('#country').count() === 0, 'questions: no country asked when the host gives one')
    await page.click('.where [data-wh="near"]')
    await page.click('.where [data-wh="ships"]')
    check(await tog('ships') === 'true', 'questions: the last one stays on')
    await page.click('.where [data-wh="anywhere"]')
    const waiting = async () => /\bwait\b/.test(await page.getAttribute('#fwdrow', 'class'))
    check(!(await waiting()) && !(await page.isDisabled('#next')), 'questions: ready to start')
    await page.click('#fwd')
    await page.waitForFunction(() => (window.__reqs || []).length > 0)
    const req = (await page.evaluate(() => window.__reqs))[0]
    check(req.purpose === 'first' && JSON.stringify(req.where) === '["ships","anywhere"]', `questions: the first fill carries where (${JSON.stringify(req.where)})`)
    check(JSON.stringify(req.place) === '{"country":"Australia","currency":"AUD"}', `questions: and the host's place (${JSON.stringify(req.place)})`)
    await page.close()
  }

  /* ---- The questions: no place from the host, so the country is asked once ---- */
  {
    const page = await open(browser, base, '', errors)
    await toFetching(page)
    await page.click('#ways [data-w="find"]')
    check(await page.locator('#country').count() === 1, 'questions: asks for the country when the host gives none')
    const waiting = async () => /\bwait\b/.test(await page.getAttribute('#fwdrow', 'class'))
    check(await page.isDisabled('#next') && await waiting(), 'questions: and waits for it')
    await page.fill('#country', 'Canada')
    check(!(await page.isDisabled('#next')) && !(await waiting()), 'questions: then goes on')
    await page.click('#fwd')
    await page.waitForFunction(() => (window.__reqs || []).length > 0)
    const req = (await page.evaluate(() => window.__reqs))[0]
    check(JSON.stringify(req.place) === '{"country":"Canada"}', `questions: the country goes with the request (${JSON.stringify(req.place)})`)
    const saved = await page.evaluate(() => window.FoldedHost.load())
    check(JSON.stringify(saved.place) === '{"country":"Canada"}', 'questions: and is kept with the wardrobe')
    await page.close()
  }

  /* how many to bring this time, in Bring me more */
  async function setCount(page, n) {
    for (let i = 0; i < 12; i++) await page.click('[data-st="-1"]')
    for (let i = 1; i < n; i++) await page.click('[data-st="1"]')
  }
  /* the new piece whose panel matches, or null */
  async function openPiece(page, test) {
    const n = await page.locator('.pz').count()
    for (let i = 0; i < n; i++) {
      await page.locator('.pz').nth(i).click()
      if (await test()) return true
    }
    return false
  }

  /* ---- v31: a find with no photo is kept: drawn from the shop's listing, labelled, its link real ---- */
  {
    const page = await open(browser, base, '?place=Australia,AUD', errors)
    await bringMore(page)
    await page.click('[data-h="find"]')
    await setCount(page, 3)
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const lines = await page.textContent('#lines')
    check(/drawn from the shop's listing\. The link is real/.test(lines), 'listing: said plainly while it fetches')
    check(/That's 3\. 3 found \(1 of them drawn from the shop's listing\), links kept/.test(lines), `listing: the count says how many were drawn from the listing (${(lines.match(/That's.*/) || [''])[0]})`)
    await page.click('#seenew')
    const got = await openPiece(page, async () => (await page.locator('.cwords .lsttag').count()) > 0)
    check(got, 'listing: the piece is in the wardrobe')
    check((await page.textContent('.cwords .lsttag')) === "drawn from the shop's listing", 'listing: labelled "drawn from the shop\'s listing"')
    check(/piece and the link are real/.test(await page.textContent('.cwords .lstwhy')), 'listing: and says why')
    const href = await page.getAttribute('.shoplink', 'href')
    check(/^https:\/\/example\.com\//.test(href || ''), `listing: its link opens the real product (${href})`)
    check(/^cut\//.test(await page.getAttribute('.cshow img', 'src')), 'listing: drawn through the painter (the demo\'s drawing)')
    const saved = await page.evaluate(() => window.FoldedHost.load())
    const all = Object.values(saved.people).flatMap((e) => e.wardrobes.flatMap((w) => w.pieces))
    const one = all.find((x) => x.source && x.source.drawnFromListing)
    check(!!one && one.source.kind === 'found' && /^https:/.test(one.source.url) && !!one.source.shop && !!one.source.price, 'listing: saved as found, with its shop, link and price')
    check(!!one && one.made && /cotton|wool|leather|twill/.test(one.made.fabric || ''), 'listing: the listing\'s words kept with it')
    const reqs = await page.evaluate(() => window.__reqs)
    check(reqs.at(-1).fetchId && /^f/.test(reqs.at(-1).fetchId), 'every fetch carries an id')
    // other colours: a found piece, so only ever keep both
    await page.locator('.cwords [data-tint]').first().click()
    await page.click('#tnow [data-t="paint"]')
    check(await page.locator('#tnow [data-t="replace"]').count() === 0 && await page.locator('#tnow [data-t="both"]').count() === 1, 'listing: a repaint only keeps both, like any find')
    await page.close()
  }

  /* ---- v31: a host that can't paint keeps a find with no photo as a link card ---- */
  {
    const page = await open(browser, base, '?place=Australia,AUD&paint=0', errors)
    await bringMore(page)
    await page.click('[data-h="find"]')
    await setCount(page, 3)
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    check(/in as a link to the shop/.test(await page.textContent('#lines')), 'link card: said while it fetches')
    await page.click('#seenew')
    const got = await openPiece(page, async () => /a link to the shop, no picture/.test(await page.textContent('.cwords')))
    check(got, 'link card: kept, labelled as a link')
    check(/^blob:/.test(await page.getAttribute('.cshow img', 'src')), 'link card: a card of its own, kept like a picture')
    check(/^https:\/\/example\.com\//.test((await page.getAttribute('.shoplink', 'href')) || ''), 'link card: its link opens the product')
    const saved = await page.evaluate(() => window.FoldedHost.load())
    const all = Object.values(saved.people).flatMap((e) => e.wardrobes.flatMap((w) => w.pieces))
    check(all.some((x) => x.source && x.source.linkOnly && x.source.kind === 'found'), 'link card: saved as found, link only')
    await page.close()
  }

  /* ---- v31: Stop, mid-fetch: what's in stays, nothing more lands, the host is told ---- */
  {
    const page = await open(browser, base, '', errors)
    await page.evaluate(() => { const h = window.FoldedHost, s = h.stop; window.__stops = []; h.stop = (id) => { window.__stops.push(id); return s(id) } })
    await bringMore(page)
    await page.click('[data-h="make"]')
    await setCount(page, 12)
    await page.click('#go')
    await page.waitForFunction(() => { const r = document.getElementById('ward').shadowRoot; const c = r.getElementById('pcount'); return c && /^[1-9]/.test(c.textContent) }, null, { timeout: 30000 })
    check(await page.locator('#pstop').isVisible(), 'stop: a Stop button while it fetches')
    await page.click('#pstop')
    await page.waitForSelector('#seenew', { timeout: 10000 })
    const at = await page.textContent('#pcount')
    const lines = await page.textContent('#lines')
    check(/Stopped\. The .* kept, and nothing more is coming\./.test(lines), 'stop: a line says it was stopped')
    check(await page.locator('#pstop').count() === 0 && await page.locator('#pnow').count() === 0, 'stop: the button and the dots go')
    const id = (await page.evaluate(() => window.__reqs)).at(-1).fetchId
    check(JSON.stringify(await page.evaluate(() => window.__stops)) === JSON.stringify([id]), 'stop: the host is told which fetch')
    await page.waitForTimeout(2500)
    check(await page.textContent('#pcount') === at, `stop: nothing more lands (${at})`)
    const kept = +at.split(' ')[0]
    const saved = await page.evaluate(() => window.FoldedHost.load())
    const fresh = Object.values(saved.people).flatMap((e) => e.wardrobes.flatMap((w) => w.pieces)).filter((x) => x.isNew && x.sec === 'Casual')
    check(kept > 0 && kept < 12, `stop: some came in before it stopped (${kept})`)
    await page.close()
  }

  /* ---- v31: two companions choosing: each line and piece says whose it is ---- */
  {
    const page = await open(browser, base, '?pair=1', errors)
    await bringMore(page)
    await page.click('[data-h="make"]')
    await setCount(page, 4)
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const whos = await page.evaluate(() => [...document.getElementById('ward').shadowRoot.querySelectorAll('#lines p[data-who]')].map((p) => p.dataset.who))
    check(whos.includes('Rowan') && whos.includes('Jude'), `pair: lines from both, by name (${[...new Set(whos)].join(', ')})`)
    check(await page.locator('#lines .spk.t-ry').count() > 0 && await page.locator('#lines .spk.tc').count() > 0, 'pair: each in their own colour (Rowan\'s tone, Jude\'s from the host)')
    await page.click('#seenew')
    const got = await openPiece(page, async () => /New from Jude,/.test(await page.textContent('.cwords small')))
    check(got, 'pair: a piece Jude brought says so')
    check(/new from Jude/.test(await page.textContent('.cshow .tape')), 'pair: and its tape says it too')
    const saved = await page.evaluate(() => window.FoldedHost.load())
    const all = Object.values(saved.people).flatMap((e) => e.wardrobes.flatMap((w) => w.pieces))
    check(all.some((x) => x.by === 'Jude') && all.some((x) => x.by === 'Rowan'), 'pair: who brought each piece is saved')
    await page.close()
  }

  /* ---- Folded's own check that a person isn't kept as a garment ---- */
  {
    const page = await open(browser, base, '', errors)
    const out = await page.evaluate(async () => {
      const draw = (fn) => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const g = c.getContext('2d'); fn(g); return new Promise((ok) => c.toBlob(ok, 'image/png')) }
      const person = await draw((g) => { g.fillStyle = '#E0AC8A'; g.beginPath(); g.ellipse(150, 60, 34, 42, 0, 0, 7); g.fill(); g.fillRect(135, 95, 30, 30); g.fillRect(70, 130, 22, 120); g.fillRect(208, 130, 22, 120); g.fillRect(110, 300, 30, 100); g.fillRect(160, 300, 30, 100); g.fillStyle = '#2B3A55'; g.fillRect(92, 120, 116, 190) })
      const beige = await draw((g) => { g.fillStyle = '#D9A982'; g.fillRect(60, 60, 180, 260); g.fillRect(20, 60, 40, 120); g.fillRect(240, 60, 40, 120) })
      const navy = await draw((g) => { g.fillStyle = '#2B3A55'; g.fillRect(60, 60, 180, 260); g.fillRect(20, 60, 40, 120); g.fillRect(240, 60, 40, 120) })
      return { person: await window.FoldedMake.worn(person), beige: await window.FoldedMake.worn(beige), navy: await window.FoldedMake.worn(navy) }
    })
    check(out.person === true, 'someone wearing it is seen as worn')
    check(out.beige === false, 'a skin-coloured garment on its own is not')
    check(out.navy === false, 'a navy garment on its own is not')
    await page.close()
  }

  check(errors.length === 0, `no page errors${errors.length ? ':\n  ' + errors.join('\n  ') : ''}`)
  await browser.close()
  server.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); server.close(); process.exit(1) })
