/* Checks Folded v59 (Playwright) on the demo build, with Sam given two companions (companions: ['Jude', 'Rowan']):
 *   W1 the line of names at the top of her questions is a set of toggles (aria-pressed), all of hers ticked to start
 *   W2 she can leave Rowan out (Jude speaks), but never the last one: Jude stays ticked, marked aria-disabled
 *   W3 the fetch step says who brings them; the first fill sends `with` (just Jude, or both), and the wardrobe keeps it
 *   W4 the wardrobe's Asking: offers only those with her; with both, Bring me more sends `with` both, with one `to` them
 *   W5 dressing a companion: the line is names again, not a picker; with one companion it never is
 *   W6 when the people change while she's on the questions, the redrawn picker still answers
 *   W8 the wardrobe's own With you: toggles change it there (never none), kept on the wardrobe
 *   W7 by keyboard, focus stays on the name she toggled; the faces in the picker are hidden from screen readers
 *
 *   python3 tools/build.py && node tools/v59-check.cjs      (SHOT=dir keeps screenshots)
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.statusCode = 404; return res.end() } res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const SHOT = process.env.SHOT || ''

const setup = (edit) => {
  let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => {
    h = Object.assign({}, v); const p = v.people.bind(v); h.people = async () => (new Function('ps', `return (${edit})(ps)`))(JSON.parse(JSON.stringify(await p())))
    window.__calls = []
    const note = (name, args) => { try { window.__calls.push({ name, json: JSON.stringify(args) }) } catch (e) { window.__calls.push({ name, json: '' }) } }
    if (typeof v.onPeopleChanged === 'function') h.onPeopleChanged = (cb) => { window.__changed = cb; return v.onPeopleChanged(cb) }
    else h.onPeopleChanged = (cb) => { window.__changed = cb }
    for (const k of ['ask', 'talk', 'fetchPieces']) if (typeof v[k] === 'function') { const f = v[k].bind(v); h[k] = (...a) => { note(k, a); return f(...a) } }
  } })
}
const two = `(ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; return ps }`
const plain = `(ps) => ps`

;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  const open = async (edit, size = { width: 1280, height: 900 }) => {
    const pg = await browser.newPage({ viewport: size, isMobile: size.width < 700, hasTouch: size.width < 700 })
    pg.on('pageerror', (e) => errors.push(e.message))
    await pg.addInitScript(`(${setup})(${JSON.stringify(edit)})`)
    await pg.goto(`${base}/index.html`); await pg.waitForSelector('#people .tile'); await pg.waitForTimeout(300)
    return pg
  }
  const line = (pg) => pg.evaluate(() => { const w = document.querySelector('#whos'); return { pick: w.classList.contains('pick'), role: w.getAttribute('role'), buttons: [...w.querySelectorAll('button[data-wh]')].map((b) => [b.dataset.wh, b.getAttribute('aria-pressed'), b.getAttribute('aria-disabled')]), spans: w.querySelectorAll('span[data-wh]').length } })
  const ticks = (l) => l.buttons.map((b) => `${b[0]}:${b[1]}${b[2] === 'true' ? '!' : ''}`).join(' ')
  const tiles = (pg) => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('#people .tile')].map((t) => [t.dataset.n, t.getAttribute('aria-label')])))
  /* her questions, to the fetch step */
  const toFetch = async (pg) => {
    await pg.click('#fwd'); await pg.waitForSelector('#shapes .tile'); await pg.locator('#shapes .tile').first().click(); await pg.locator('#builds .tile').first().click(); await pg.click('#fwd')
    await pg.waitForSelector('#chips .chip'); await pg.locator('#chips .chip').first().click()
    await pg.click('#skipon'); await pg.waitForSelector('#cutgrid'); await pg.click('#skipon'); await pg.waitForSelector('#ways .tile')
  }
  const firstFill = (pg) => pg.evaluate(() => window.__calls.filter((c) => c.name === 'fetchPieces').map((c) => JSON.parse(c.json)[0]).find((r) => r.purpose === 'first'))

  /* ---------- W1, W2 ---------- */
  let pg = await open(two)
  await pg.click('#people .tile[data-n="Sam"]'); await pg.waitForTimeout(300)
  let l = await line(pg)
  check(l.pick && l.role === 'group' && ticks(l) === 'Rowan:true Jude:true', 'W1 her line at the top is toggles, all of hers ticked', l)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v59-line.png` })
  await pg.click('#whos button[data-wh="Rowan"]'); await pg.waitForTimeout(400)
  l = await line(pg)
  check(ticks(l) === 'Rowan:false Jude:true!', 'W2 Rowan left out: Jude alone, and he stays', l)
  check(/Jude/.test(await pg.evaluate(() => document.querySelector('#ry').textContent)), 'W2 and it is Jude who speaks')
  await pg.click('#whos button[data-wh="Jude"]', { force: true }); await pg.waitForTimeout(300)
  check(ticks(await line(pg)) === 'Rowan:false Jude:true!', 'W2 the last one stays: tapping Jude leaves him with her')

  /* ---------- W7 keyboard ---------- */
  await pg.focus('#whos button[data-wh="Rowan"]'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(300)
  const foc = await pg.evaluate(() => { const a = document.activeElement; return { wh: a && a.dataset && a.dataset.wh, hidden: [...document.querySelectorAll('#whos button i')].every((i) => i.getAttribute('aria-hidden') === 'true') } })
  check(foc.wh === 'Rowan' && foc.hidden && ticks(await line(pg)) === 'Rowan:true Jude:true', 'W7 Rowan back in by keyboard, focus stays on him, faces aria-hidden', foc)

  /* ---------- W6 the people change while she's on the questions: the picker still answers ---------- */
  await pg.evaluate(() => window.__changed && window.__changed()); await pg.waitForTimeout(600)
  await pg.click('#whos button[data-wh="Rowan"]'); await pg.waitForTimeout(400)
  check(ticks(await line(pg)) === 'Rowan:false Jude:true!', 'W6 after the people change, the toggles still work', await line(pg))

  /* ---------- W3 just Jude ---------- */
  await toFetch(pg)
  const bl = await pg.evaluate(() => (document.querySelector('#bringwho') || {}).textContent)
  check(bl === 'Jude brings them.' && !(await pg.evaluate(() => document.querySelector('#bring'))), 'W3 the fetch step says Jude brings them, no separate choice', bl)
  await pg.click('#whos button[data-wh="Rowan"]'); await pg.waitForTimeout(300)
  const bl2 = await pg.evaluate(() => document.querySelector('#bringwho').textContent)
  check(/Jude and Rowan share them/.test(bl2), 'W3 ticking Rowan there: the line says they share them', bl2)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v59-bring.png` })
  await pg.click('#whos button[data-wh="Rowan"]'); await pg.waitForTimeout(300)
  await pg.click('#ways [data-w="make"]'); await pg.click('#fwd')
  await pg.waitForSelector('#openit.ready:not([disabled])', { timeout: 120000 })
  const fill = await firstFill(pg)
  check(fill && JSON.stringify(fill.with) === JSON.stringify(['Jude']) && !('to' in fill) && fill.who === 'Sam', 'W3 just Jude: the first fill carries with: [Jude]', fill && { who: fill.who, to: fill.to, with: fill.with })

  /* ---------- W4 one with her ---------- */
  await pg.click('#openit'); await pg.waitForTimeout(1500)
  const ward = () => pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return { asking: [...R.querySelectorAll('[data-ask]')].map((b) => b.dataset.ask) } })
  check((await ward()).asking.length === 0, 'W4 one with her: no Asking: row (only Jude to ask)', await ward())
  await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; const r = R.querySelector('.slide.on') || R.querySelector('.slide:not(.xph)'); if (r) r.click() })
  await pg.waitForTimeout(800)
  const more = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; const m = R.querySelector('#more'); return m ? m.textContent : null })
  check(/Jude brings/.test(more || ''), 'W4 one with her: Bring me more still names Jude', more)
  await pg.close()

  /* ---------- W3/W4 both ---------- */
  pg = await open(two)
  await pg.click('#people .tile[data-n="Sam"]'); await pg.waitForTimeout(200)
  await toFetch(pg); await pg.click('#ways [data-w="make"]'); await pg.click('#fwd')
  await pg.waitForSelector('#openit.ready:not([disabled])', { timeout: 120000 })
  const both = await firstFill(pg)
  check(both && JSON.stringify([...(both.with || [])].sort()) === JSON.stringify(['Jude', 'Rowan']) && !('to' in both), 'W3 both: the first fill carries with both', both && both.with)
  await pg.click('#openit'); await pg.waitForTimeout(1500)
  const w2 = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return [...R.querySelectorAll('[data-ask]')].map((b) => b.dataset.ask).sort() })
  check(JSON.stringify(w2) === JSON.stringify(['Jude', 'Rowan']), 'W4 both with her: Asking: offers both', w2)

  /* ---------- W8 changing who's with her inside the wardrobe ---------- */
  const inW = (f) => pg.evaluate(`(${f})(document.querySelector('#ward').shadowRoot)`)
  const withRow = () => inW(`(R) => [...R.querySelectorAll('[data-with]')].map((b) => b.dataset.with + ':' + b.getAttribute('aria-pressed') + (b.getAttribute('aria-disabled') === 'true' ? '!' : '')).join(' ')`)
  check((await withRow()) === 'Jude:true Rowan:true', 'W8 the wardrobe has its own With you: toggles, both ticked', await withRow())
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v59-ward-with.png` })
  await inW(`(R) => R.querySelector('[data-with="Rowan"]').click()`); await pg.waitForTimeout(400)
  const after = await inW(`(R) => ({ row: [...R.querySelectorAll('[data-with]')].map((b) => b.dataset.with + ':' + b.getAttribute('aria-pressed') + (b.getAttribute('aria-disabled') === 'true' ? '!' : '')).join(' '), asking: R.querySelectorAll('[data-ask]').length, focus: R.activeElement && R.activeElement.dataset.with, say: (R.querySelector('#withsay') || {}).textContent })`)
  check(after.row === 'Jude:true! Rowan:false' && after.asking === 0 && after.focus === 'Rowan' && /Jude is with you/.test(after.say), 'W8 leaving Rowan out there: Jude alone, no Asking: row, focus kept, said', after)
  await inW(`(R) => R.querySelector('[data-with="Jude"]').click()`); await pg.waitForTimeout(300)
  check((await withRow()) === 'Jude:true! Rowan:false', 'W8 and Jude, the last, stays', await withRow())
  await pg.waitForTimeout(1200)
  const saved = await pg.evaluate(async () => { const d = await window.FoldedHost.load(); const e = d && d.people && d.people.Sam; const w = e && (e.wardrobes.find((x) => x.id === e.current) || e.wardrobes[0]); return w && w.with })
  check(JSON.stringify(saved) === JSON.stringify(['Jude']), 'W8 and it is kept on the wardrobe', saved)

  /* ---------- W9 "Who brings these" on Bring me more (any kind) and a new section ---------- */
  await inW(`(R) => R.querySelector('[data-with="Rowan"]').click()`); await pg.waitForTimeout(400)
  await pg.click('.slide.on'); await pg.waitForSelector('.pz'); await pg.waitForTimeout(700)
  const byRowOf = (k) => inW(`(R) => [...R.querySelectorAll('[data-bw="${k}"]')].map((b) => b.dataset.bid + ':' + b.getAttribute('aria-pressed') + (b.getAttribute('aria-disabled') === 'true' ? '!' : '')).join(' ')`)
  await inW(`(R) => R.querySelector('#more').click()`); await pg.waitForTimeout(400)
  check((await byRowOf('ask')) === 'Jude:true Rowan:true', 'W9 Bring me more has Who brings these, starting on who is with her', await byRowOf('ask'))
  await inW(`(R) => R.querySelector('[data-bw="ask"][data-bid="Rowan"]').click()`); await pg.waitForTimeout(200)
  const say9 = await inW(`(R) => ({ row: [...R.querySelectorAll('[data-bw="ask"]')].map((b) => b.dataset.bid + ':' + b.getAttribute('aria-pressed') + (b.getAttribute('aria-disabled') === 'true' ? '!' : '')).join(' '), say: R.querySelector('#by-ask-say').textContent })`)
  check(say9.row === 'Jude:true! Rowan:false' && say9.say === 'Jude will choose these.', 'W9 leaving Rowan out of this batch: Jude alone, said', say9)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v59-bring-who.png` })
  const before9 = await pg.evaluate(() => window.__calls.length)
  await inW(`(R) => R.querySelector('[data-h="make"]').click()`); await inW(`(R) => R.querySelector('#go').click()`)
  await pg.waitForTimeout(1500)
  const req9 = await pg.evaluate((n) => window.__calls.slice(n).filter((c) => c.name === 'fetchPieces').map((c) => JSON.parse(c.json)[0])[0], before9)
  check(req9 && req9.to === 'Jude' && !('with' in req9), 'W9 and that batch goes to Jude only', req9)
  const ward9 = await pg.evaluate(async () => { const d = await window.FoldedHost.load(); const e = d.people.Sam; const w = e.wardrobes.find((x) => x.id === e.current) || e.wardrobes[0]; return w.with || null })
  check(ward9 === null, 'W9 and the wardrobe still has both with her (the pick is for that batch only)', ward9)
  for (let i = 0; i < 40 && await inW(`(R) => !!R.querySelector('.thinkby')`); i++) await pg.waitForTimeout(500)
  await inW(`(R) => R.querySelector('#more').click()`); await pg.waitForTimeout(400)
  check((await byRowOf('ask')) === 'Jude:true Rowan:true', 'W9 opening Bring me more again starts fresh: the last pick was for that batch only', await byRowOf('ask'))
  await inW(`(R) => { const n = R.querySelector('#nah'); if (n) n.click() }`); await pg.waitForTimeout(300)
  await inW(`(R) => R.querySelector('#addtab').click()`); await pg.waitForTimeout(500)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v59-newsec-who.png` })
  check((await byRowOf('ns')) === 'Jude:true Rowan:true', 'W9 a new section has Who brings these too, both again (fresh each time)', await byRowOf('ns'))
  await inW(`(R) => R.querySelector('[data-bw="ns"][data-bid="Jude"]').click()`); await pg.waitForTimeout(200)
  await inW(`(R) => { const i = R.querySelector('#nsname'); i.value = 'Gym'; i.dispatchEvent(new Event('input', { bubbles: true })) }`); await pg.waitForTimeout(200)
  const before9b = await pg.evaluate(() => window.__calls.length)
  await inW(`(R) => R.querySelector('#nsgo').click()`); await pg.waitForTimeout(600)
  const ns9 = await inW(`(R) => (R.querySelector('.nsthink .nshead span') || {}).textContent`)
  check(ns9 === 'Rowan', 'W9 a new section filling names whoever she picked to bring it', ns9)
  await pg.waitForTimeout(1500)
  const req9b = await pg.evaluate((n) => window.__calls.slice(n).filter((c) => c.name === 'fetchPieces').map((c) => JSON.parse(c.json)[0])[0], before9b)
  check(req9b && req9b.to === 'Rowan' && !('with' in req9b), 'W9 and that section is filled by Rowan only', req9b)
  await pg.close()

  /* ---------- W5 ---------- */
  pg = await open(two)
  await pg.click('#people .tile[data-n="Rowan"]'); await pg.waitForTimeout(300)
  l = await line(pg)
  check(!l.pick && l.buttons.length === 0 && l.spans === 2, 'W5 dressing a companion: the line is names, not a picker', l)
  await pg.click('#people .tile[data-n="Sam"]'); await pg.waitForTimeout(300)
  check((await line(pg)).pick, 'W5 and back to her: a picker again')
  await pg.close()
  pg = await open(plain)
  await pg.click('#people .tile[data-n="Sam"]'); await pg.waitForTimeout(300)
  l = await line(pg)
  check(!l.pick && l.buttons.length === 0, 'W5 one companion of hers: never a picker', l)
  const fetchStep = async () => { await toFetch(pg); return pg.evaluate(() => !!document.querySelector('#bring')) }
  check(!(await fetchStep()), 'W5 and no "who brings them" either')
  await pg.close()

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0)
})()
