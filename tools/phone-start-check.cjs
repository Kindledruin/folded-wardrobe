/* Checks the phone layout of the questions' first section (who, then shape and how full), on the demo and starter builds (Playwright):
 *   - at 360 and 412 (touch phones): the people are one full-width row each (none orphaned beside another), with a 44px face; one bar
 *     at the bottom holds Back and the way forward, inside the window, with nothing of the page left under it at the end of the scroll;
 *     the way forward is there but disabled until someone is picked; the top bar says "Step 1 of 5 · Who" (no dots); the five shapes sit
 *     in one row and how full in another; every button at least 28px (sizes as they were, Sam); no sideways scroll
 *   - the demo's Skip menu is Folded's own button and list on a phone: Enter opens it on its first choice, arrows move, Escape closes it
 *     back onto the button, a choice opens the wardrobe through the same select; the starter has no Skip menu at all
 *   - at 1280 none of it applies: the dots show, Back is in the top bar, the way forward with the answers, no bottom bar
 *   - no page errors
 *
 *   python3 tools/build.py && python3 tools/build.py starter && node tools/phone-start-check.cjs
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const geom = (page) => page.evaluate(() => {
  const r = (q) => { const e = document.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height, shown: !!e.offsetParent || getComputedStyle(e).position === 'fixed' && getComputedStyle(e).display !== 'none' } }
  const small = [...document.querySelectorAll('#room button,#qbar button,#qskip')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map((b) => { const x = b.getBoundingClientRect(); return [b.id || b.className, Math.round(x.width), Math.round(x.height)] }).filter(([id, w, h]) => !/otherset|skipon|avall/.test(id) && (w < 28 || h < 28)) // text links are text-sized
  return { W: innerWidth, H: innerHeight, sw: document.documentElement.scrollWidth, bar: r('#qbar'), barShown: getComputedStyle(document.getElementById('qbar') || document.body).display !== 'none' && !!document.getElementById('qbar'),
    backIn: document.getElementById('back').parentNode.id || document.getElementById('back').parentNode.className, fwdIn: document.getElementById('fwd') && (document.getElementById('fwd').parentNode.id), fwdDis: document.getElementById('fwd') && document.getElementById('fwd').disabled,
    step: (document.getElementById('qstep') || {}).textContent, stepShown: !!(document.getElementById('qstep') || {}).offsetParent, dots: !!document.getElementById('prog').offsetParent,
    tiles: [...document.querySelectorAll('#people .tile')].map((t) => { const b = t.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width)] }),
    face: r('#people .tile .face'), shapes: [...document.querySelectorAll('#shapes .tile')].map((t) => Math.round(t.getBoundingClientRect().top)), builds: [...document.querySelectorAll('#builds .tile')].map((t) => Math.round(t.getBoundingClientRect().top)),
    small }
})
;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  for (const build of ['index', 'starter']) {
    for (const width of [360, 412]) {
      const ctx = await browser.newContext({ viewport: { width, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const page = await ctx.newPage()
      page.on('pageerror', (e) => errors.push(`${build} ${width}: ${e.message}`))
      await page.goto(`${base}/${build}.html`); await page.waitForSelector(build === 'index' ? '#people .tile' : '.nobody'); await page.waitForTimeout(600)
      const t = `${build} ${width}px`
      let g = await geom(page)
      if (build === 'starter') {
        // the starter has nobody here yet: the same bars, its line about people() clear of the bottom bar, and no Skip menu
        const nb = await page.evaluate(() => document.querySelector('.nobody').getBoundingClientRect().bottom)
        check(g.barShown && g.backIn === 'qbar' && g.fwdIn === 'qbar' && g.fwdDis === true && /^Step 1 of \d · Who$/.test(g.step) && nb <= g.bar.t && g.sw <= g.W && !(await page.$('#qskip')), `${t}: the same bars, the "no one is here yet" line clear of them, no Skip menu`, { g, nb })
        await ctx.close(); continue
      }
      check(g.barShown && g.bar.b <= g.H + 0.5 && g.bar.l >= 0 && g.bar.r <= g.W + 0.5, `${t}: one bar at the bottom, inside the window`, g.bar)
      check(g.backIn === 'qbar' && g.fwdIn === 'qbar', `${t}: Back and the way forward are in it`, [g.backIn, g.fwdIn])
      check(g.fwdDis === true, `${t}: the way forward waits (disabled) until someone is picked`, g.fwdDis)
      check(/^Step 1 of \d · Who$/.test(g.step) && g.stepShown && !g.dots, `${t}: the top bar says the step in words, no dots`, [g.step, g.dots])
      check(g.tiles.length >= 2 && g.tiles.every(([l, , w]) => l === g.tiles[0][0] && w === g.tiles[0][2] && w >= g.W - 34) && new Set(g.tiles.map((x) => x[1])).size === g.tiles.length, `${t}: the people are full-width rows, one each`, g.tiles)
      check(g.face && Math.round(g.face.w) === 44, `${t}: each with a 44px face`, g.face)
      check(g.sw <= g.W, `${t}: no sideways scroll`, [g.sw, g.W])
      check(g.small.length === 0, `${t}: every button at least 28px`, g.small)
      await page.click('#people .tile >> nth=0'); g = await geom(page)
      check(g.fwdDis === false, `${t}: picked, the way forward is ready`)
      // nothing of the page stays under the bar at the end of the scroll
      const under = await page.evaluate(async () => { scrollTo(0, 1e6); await new Promise((r) => setTimeout(r, 100)); const top = document.getElementById('qbar').getBoundingClientRect().top; const last = [...document.querySelectorAll('#room > *')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0 && e.textContent.trim()).pop(); return { top, last: last && last.getBoundingClientRect().bottom } })
      check(under.last <= under.top, `${t}: the page clears the bar`, under)
      {
        await page.focus('#qskip'); await page.keyboard.press('Enter'); await page.waitForSelector('#qpop')
        const k = await page.evaluate(() => ({ exp: document.getElementById('qskip').getAttribute('aria-expanded'), role: document.getElementById('qpop').getAttribute('role'), first: document.activeElement.textContent, r: document.getElementById('qpop').getBoundingClientRect().right }))
        check(k.exp === 'true' && k.role === 'listbox' && k.first === 'The wardrobe' && k.r <= width, `${t}: Skip to opens Folded's own list, inside the window, on its first choice`, k)
        await page.keyboard.press('ArrowDown'); const second = await page.evaluate(() => document.activeElement.textContent)
        await page.keyboard.press('Escape'); const back = await page.evaluate(() => [document.activeElement.id, !!document.getElementById('qpop'), document.getElementById('qskip').getAttribute('aria-expanded')])
        check(second === 'Inside a section (Tops)' && back[0] === 'qskip' && !back[1] && back[2] === 'false', `${t}: arrows move, Escape closes it back onto the button`, [second, back])
        const sel = await page.evaluate(() => [document.getElementById('skipsel').tabIndex, document.getElementById('skipsel').getAttribute('aria-hidden')])
        check(sel[0] === -1 && sel[1] === 'true', `${t}: the phone's own select is out of the way`, sel)
      }
      await page.click('#fwd'); await page.waitForSelector('#shapes .tile'); await page.click('#shapes .tile >> nth=1'); await page.waitForTimeout(400); g = await geom(page)
      check(/^Step 2 of \d · Shape$/.test(g.step) && g.backIn === 'qbar' && g.fwdIn === 'qbar' && !g.fwdDis, `${t}: shape has the same bars, Back ready`, g)
      check(g.shapes.length === 5 && new Set(g.shapes).size === 1 && g.builds.length === 3 && new Set(g.builds).size === 1, `${t}: five shapes in one row, how full in another`, [g.shapes, g.builds])
      check(g.sw <= g.W && g.small.length === 0, `${t}: shape step: no sideways scroll, 28px targets`, [g.sw, g.small])
      await page.click('#otherset'); await page.click('#shapes .tile >> nth=0'); g = await geom(page)
      check(g.shapes.length === 5 && new Set(g.shapes).size === 1 && g.sw <= g.W, `${t}: the other set fits the same way`, [g.shapes, g.sw])
      await page.click('#fwd'); await page.waitForSelector('#chips'); g = await geom(page)
      check(g.barShown && g.backIn === 'qbar' && !g.dots && /^Step 3 of \d · Colours$/.test(g.step) && (await page.evaluate(() => document.getElementById('nextfam').parentNode.id)) === 'qbar', `${t}: colours (section 2) has the same bars, its way forward lent to the bottom bar`, g)
      { await page.click('#back'); await page.waitForSelector('#shapes .tile'); await page.click('#back'); await page.waitForSelector('#people .tile'); await page.click('#qskip'); await page.click('.qpop [role=option] >> nth=0'); await page.waitForSelector('#ward.on', { timeout: 15000 }); check(true, `${t}: a choice in the list opens the wardrobe`) }
      await ctx.close()
    }
  }
  // a computer: nothing of it
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', (e) => errors.push('1280: ' + e.message))
  await page.goto(`${base}/index.html`); await page.waitForSelector('#people .tile'); await page.click('#people .tile >> nth=0')
  let g = await geom(page)
  check(!g.barShown && g.backIn === 'bar' && g.fwdIn === 'fwdrow' && g.dots && !g.stepShown && !(await page.isVisible('#qskip')) && (await page.isVisible('#skipsel')), '1280px: the dots, Back in the top bar, the way forward with the answers, the Skip select as before', g)
  check(g.tiles.length && new Set(g.tiles.map((x) => x[1])).size === 1 && g.tiles[0][2] === 150, '1280px: the people are tiles side by side, as before', g.tiles)
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0)
})()
