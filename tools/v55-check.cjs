/* Checks Folded v55 (Playwright), on the demo build:
 *   - "View the prompt" on the new-section card: closed to start, her own words sent with the first fill and kept on the section;
 *     left empty, nothing is sent and the prompt is written on the first fill, as before
 *   - the suggested sections start with Commute
 *
 *   python3 tools/build.py && node tools/v55-check.cjs
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.statusCode = 404; return res.end() } res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const SHOT = process.env.SHOT || ''

/* two photos that really draw, as data URLs, and three that can't: an unreachable https address, a data URL that isn't an image, and a
   plain http one (not allowed) */
const svg = (c) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" fill="${c}"/><circle cx="32" cy="20" r="9" fill="#fff"/></svg>`)}`
const PH = { sam: svg('#d6336c'), jude: svg('#2f9e44'), broken: 'https://127.0.0.1:1/nope.png', notimg: 'data:image/png;base64,AAAA', http: 'http://127.0.0.1:1/a.png' }

/* people(): edit the host's answer, and note everything the host is asked or told */
const setup = (edit) => {
  let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => {
    h = Object.assign({}, v); const p = v.people.bind(v); h.people = async () => (new Function('ps', `return (${edit})(ps)`))(JSON.parse(JSON.stringify(await p())))
    window.__calls = []
    const note = (name, args) => { try { window.__calls.push({ name, json: JSON.stringify(args) }) } catch (e) { window.__calls.push({ name, json: '' }) } }
    for (const k of ['ask', 'talk', 'save', 'fetchPieces', 'repaint']) if (typeof v[k] === 'function') { const f = v[k].bind(v); h[k] = (...a) => { note(k, a); return f(...a) } }
  } })
}
const two = `(ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; sam.photo = '${PH.sam}'; ps.find((x) => x.id === 'Jude').photo = '${PH.jude}'; ps.find((x) => x.id === 'Rowan').photo = '${PH.broken}'; return ps }`
const plain = `(ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; return ps }`
const one = `(ps) => { ps.find((x) => x.id === 'Rowan').photo = '${PH.sam}'; return ps }`
const bad = `(ps) => { ps.find((x) => x.id === 'Sam').photo = '${PH.http}'; ps.find((x) => x.id === 'Jude').photo = 'javascript:alert(1)'; ps.find((x) => x.id === 'Rowan').photo = '${PH.notimg}'; return ps }`


;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  const pg = await browser.newPage({ viewport: { width: 1280, height: 860 } })
  pg.on('pageerror', (e) => errors.push(e.message))
  await pg.addInitScript(`(${setup})(${JSON.stringify(plain)})`)
  await pg.goto(`${base}/index.html?place=Australia,AUD`); await pg.waitForSelector('#people .tile')
  await pg.selectOption('#skipsel', 'wardrobe'); await pg.waitForSelector('.slide.on'); await pg.waitForTimeout(900)
  await pg.click('#addtab'); await pg.waitForSelector('#nsname')
  check(await pg.locator('#nsbriefhd').isVisible() && !(await pg.locator('#nsbriefta').isVisible()), 'the new-section card has "View the prompt", closed to start')
  check(!(await pg.locator('#nsyours').isVisible()), 'with no "yours" tag while it is empty')
  const sugg = await pg.locator('[data-sg]').allTextContents()
  check(!sugg.includes('Riding') && sugg[0] === 'Commute', 'the suggested sections start with Commute', sugg)
  await pg.fill('#nsname', 'Dinosaurs')
  await pg.click('#nsbriefhd')
  check(await pg.locator('#nsbriefta').isVisible() && (await pg.locator('#nsbriefhd').getAttribute('aria-expanded')) === 'true', 'it opens in the card')
  const ph = await pg.locator('#nsbriefta').getAttribute('placeholder')
  check(/Leave this empty/.test(ph) && /“Dinosaurs”/.test(ph), 'the empty box says what happens if it is left, and names the section', ph)
  const mine = 'Prehistoric fun for adults: scaled textures, spine ridges, fossil prints. <b>Never</b> a costume.'
  await pg.fill('#nsbriefta', mine)
  check(await pg.locator('#nsyours').isVisible(), 'writing in it shows "yours"')
  await pg.click('#nsgo'); await pg.waitForTimeout(1500)
  await pg.waitForFunction(() => window.__calls.some((c) => c.name === 'fetchPieces'), null, { timeout: 30000 })
  const req = JSON.parse((await pg.evaluate(() => window.__calls.filter((c) => c.name === 'fetchPieces').pop().json)))[0]
  check(req.section === 'Dinosaurs' && req.brief === 'Prehistoric fun for adults: scaled textures, spine ridges, fossil prints. bNever/b a costume.', 'the first fill is sent her prompt (cleaned the usual way)', req.brief)
  await pg.waitForSelector('#openit:not([disabled])', { timeout: 90000 }).catch(() => {})
  const saved = await pg.evaluate(() => window.__calls.filter((c) => c.name === 'save').map((c) => JSON.parse(c.json)[0]).pop())
  const meta = saved && saved.people.Sam.wardrobes[0].sections.find((x) => x.name === 'Dinosaurs')
  check(meta && meta.brief === req.brief, 'and it is kept on the section, so later fills follow it too', meta)
  /* left empty: nothing is sent, so the one bringing them writes it, as before */
  await pg.click('#addtab').catch(async () => { if (await pg.locator('#openit').count()) await pg.click('#openit'); await pg.click('#addtab') }); await pg.waitForSelector('#nsname')
  check(!(await pg.locator('#nsbriefta').isVisible()) && (await pg.locator('#nsbriefta').inputValue()) === '', 'opened again, it starts closed and empty')
  await pg.fill('#nsname', 'Fairies'); await pg.click('#nsgo')
  await pg.waitForFunction(() => window.__calls.filter((c) => c.name === 'fetchPieces').length > 1, null, { timeout: 30000 })
  const req2 = JSON.parse((await pg.evaluate(() => window.__calls.filter((c) => c.name === 'fetchPieces').pop().json)))[0]
  check(req2.section === 'Fairies' && !req2.brief, 'left empty, no prompt is sent: it is written on the first fill', req2.brief)
  /* on a phone: the fold and the box fit the card, nothing runs off the side, and "Make it" is still reachable below it */
  const ph2 = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
  ph2.on('pageerror', (e) => errors.push(e.message))
  await ph2.addInitScript(`(${setup})(${JSON.stringify(plain)})`)
  await ph2.goto(`${base}/index.html?place=Australia,AUD`); await ph2.waitForSelector('#people .tile')
  await ph2.selectOption('#skipsel', 'wardrobe'); await ph2.waitForSelector('.slide.on'); await ph2.waitForTimeout(900)
  await ph2.click('#addtab'); await ph2.waitForSelector('#nsname'); await ph2.fill('#nsname', 'Dinosaurs'); await ph2.tap('#nsbriefhd')
  await ph2.fill('#nsbriefta', 'Prehistoric fun for adults: scaled textures, spine ridges down the back, claw-print and fossil patterns, earthy greens and ambers. Playful, wearable out, never a costume.')
  const fit = await ph2.evaluate(() => { const R = document.querySelector('#ward').shadowRoot, t = R.querySelector('#nsbriefta').getBoundingClientRect(), c = R.querySelector('#nscard').getBoundingClientRect(); return { t: [t.left, t.right, t.height], c: [c.left, c.right], sw: document.documentElement.scrollWidth, fs: parseFloat(getComputedStyle(R.querySelector('#nsbriefta')).fontSize) } })
  check(fit.t[0] >= fit.c[0] && fit.t[1] <= fit.c[1] + 0.5 && fit.sw <= 390 && fit.t[2] >= 70, 'on a phone the box fits inside the card, with no sideways scroll', fit)
  await ph2.locator('#nsbriefta').scrollIntoViewIfNeeded()
  if (SHOT) await ph2.screenshot({ path: SHOT })
  await ph2.locator('#nsgo').scrollIntoViewIfNeeded()
  check(await ph2.locator('#nsgo').isVisible(), 'and "Make it" can still be reached below it')
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0)
})()
