/* Checks Folded v52 (Playwright), on the demo and starter builds:
 *   - a slow host: until people() and load() answer, the first screen is a quiet dot (no setup message, no tiles, no Next); the demo then
 *     shows its people; a host whose people() really is empty shows the setup message after it answers
 *   - first paint: the page's base colours are the Mountain lake look before any script has run, the old Forest / Oxblood / Petrol picker is
 *     gone, and nothing changes once the look applies
 *   - the men's Inverted triangle has its own shape line (no skirt), the women's keeps its own
 *   - makePrompt leaves the colour out when the name already holds it (whole word, any case)
 *   - the empty card's big button keeps clear of the painter picker and the steppers
 *
 *   python3 tools/build.py && python3 tools/build.py starter && node tools/v52-check.cjs
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.statusCode = 404; return res.end() } res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
/* hold people() and load() back, and say when they answered */
const slow = (ms) => {
  let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => {
    h = Object.assign({}, v); window.__answered = false
    const p = v.people.bind(v), l = v.load.bind(v)
    h.people = () => new Promise((r) => setTimeout(async () => { window.__answered = true; r(await p()) }, ms))
    h.load = () => new Promise((r) => setTimeout(async () => r(await l()), ms))
  } })
}
;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  for (const build of ['index', 'starter']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true })
    page.on('pageerror', (e) => errors.push(`${build}: ${e.message}`))
    await page.addInitScript(slow, 1500)
    await page.goto(`${base}/${build}.html`); await page.waitForSelector('#room .loaddot', { timeout: 5000 }).catch(() => {})
    const early = await page.evaluate(() => ({ dot: !!document.querySelector('#room .loaddot'), answered: window.__answered, text: document.getElementById('room').textContent, nobody: !!document.querySelector('.nobody'), tiles: document.querySelectorAll('#people .tile').length, nextShown: getComputedStyle(document.getElementById('next')).visibility !== 'hidden' }))
    check(early.dot && !early.answered && !early.nobody && early.tiles === 0 && early.text.trim() === '' && !early.nextShown, `${build}: while the host is still answering, the screen is a quiet dot (no setup message)`, early)
    await page.waitForFunction(() => window.__answered); await page.waitForTimeout(2000)
    const late = await page.evaluate(() => ({ dot: !!document.querySelector('.loaddot'), nobody: !!document.querySelector('.nobody'), tiles: document.querySelectorAll('#people .tile').length }))
    if (build === 'index') check(!late.dot && !late.nobody && late.tiles > 0, `${build}: once it has answered, the people are there`, late)
    else check(!late.dot && late.nobody, `${build}: a host whose people() really is empty gets the setup message after it answers`, late)
    await page.close()
  }

  /* first paint: the base colours, before any script, are Mountain lake; no old picker */
  for (const build of ['index', 'starter']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
    await page.route(`**/${build}.html`, async (route) => { const r = await route.fetch(); let b = await r.text(); b = b.replace(/<script[\s\S]*<\/script>/g, ''); await route.fulfill({ response: r, body: b }) })
    await page.goto(`${base}/${build}.html`)
    const c = await page.evaluate(() => { const s = getComputedStyle(document.documentElement); return { bg0: s.getPropertyValue('--bg0').trim(), bg1: s.getPropertyValue('--bg1').trim(), acc: s.getPropertyValue('--acc').trim(), fg: s.getPropertyValue('--fg').trim(), picker: !!document.querySelector('.finish'), html: document.documentElement.outerHTML.match(/Oxblood|Petrol|data-finish/) } })
    check(c.bg0 === '#2E3140' && c.bg1 === '#1C1E28' && c.acc === '#C27B68' && c.fg === '#E8E0D5' && !c.picker && !c.html, `${build}: with no script run, the page's colours are Mountain lake and the old picker is gone`, c)
    await page.close()
    const p2 = await browser.newPage({ viewport: { width: 390, height: 780 } })
    await p2.goto(`${base}/${build}.html`); await p2.waitForTimeout(1500)
    const d = await p2.evaluate(() => { const s = getComputedStyle(document.documentElement); return [s.getPropertyValue('--bg0').trim().toUpperCase(), s.getPropertyValue('--acc').trim().toUpperCase()] })
    check(d[0] === '#2E3140' && d[1] === '#C27B68', `${build}: and the look applying afterwards changes nothing`, d)
    await p2.close()
  }

  const page = await browser.newPage(); await page.goto(`${base}/index.html`); await page.waitForFunction(() => window.FoldedMake && window.FoldedHost)
  const pr = await page.evaluate(() => { const M = window.FoldedMake, w = (piece) => M.makePrompt(piece, {}).prompt.match(/of a single \w+: ([^.]*)\./)[1]
    return [w({ type: 'top', name: 'navy henley', colour: 'navy', fabric: 'cotton' }), w({ type: 'top', name: 'Navy Henley', colour: 'navy' }), w({ type: 'top', name: 'henley', colour: 'navy', fabric: 'cotton' }), w({ type: 'top', name: 'navyish henley', colour: 'navy' }), w({ type: 'top', name: 'pine green knit', colour: 'Pine Green' }), w({ type: 'top', name: 'off-white tee', colour: 'off-white' }), w({ type: 'top', name: 'tee', colour: 'a+b(' })] })
  check(JSON.stringify(pr) === JSON.stringify(['cotton navy henley', 'Navy Henley', 'navy cotton henley', 'navy navyish henley', 'pine green knit', 'off-white tee', 'a+b( tee']), 'makePrompt leaves the colour out when the name already holds it (whole word, any case)', pr)
  await page.close()

  /* the men's Inverted triangle line (the demo's Jude is a man) */
  const lines = await (async () => { const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'questions.js'), 'utf8')
    const f = src.match(/const SHAPELINE=\{[^\n]*\};/)[0], m = src.match(/const SHAPELINE_M=\{[^\n]*\};/)[0]
    return new Function(`${f}\n${m}\nreturn {f:SHAPELINE,m:SHAPELINE_M}`)() })()
  check(/skirt/i.test(lines.f.invtri) && !/skirt|dress/i.test(lines.m.invtri) && /trousers/.test(lines.m.invtri), 'the men\'s Inverted triangle has its own line (trousers, no skirt); the women\'s keeps hers', lines)
  const SH = fs.readFileSync(path.join(__dirname, '..', 'src', 'questions.js'), 'utf8').match(/const SHM=\[([^\n]*)\];/)[1].match(/'(\w+)'/g).map((x) => x.replace(/'/g, '')).filter((k) => /^[a-z]+$/.test(k))
  const menKeys = ['rectangle', 'triangle', 'invtri', 'trapezoid', 'oval']
  check(menKeys.every((k) => SH.includes(k)) && menKeys.filter((k) => /skirt|dress|peplum|blouse|heel/i.test(lines.m[k] || lines.f[k])).length === 0, 'no men\'s shape line mentions a skirt, dress, peplum or blouse', menKeys.map((k) => lines.m[k] || lines.f[k]))

  /* the empty card: the button keeps clear */
  const ep = await browser.newPage({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true })
  await ep.goto(`${base}/index.html`); await ep.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await ep.evaluate(() => { const h = window.FoldedHost, o = h.load; let st = false; h.load = async function () { const d = JSON.parse(JSON.stringify(await o.call(this))); if (!st) { st = true; const a = d.people.Sam.wardrobes[0]; a.sections.push({ name: 'Bare', custom: true }); a.pieces = a.pieces.filter((p) => p.sec !== 'Bare') } return d } })
  await ep.selectOption('#skipsel', 'wardrobe'); await ep.waitForSelector('.slide.on')
  await ep.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; [...r.querySelectorAll('.tablist [role=tab]')].find((b) => b.textContent.startsWith('Bare')).click() })
  await ep.waitForSelector('.efill #efill'); await ep.waitForTimeout(1500)
  const g = await ep.evaluate(() => { const r = document.querySelector('#ward').shadowRoot, q = (s) => { const b = r.querySelector(s).getBoundingClientRect(); return [b.top, b.bottom] }; return { pnt: q('.pntrow'), btn: q('#efill'), steps: q('.fsteps') } })
  check(g.btn[0] - g.pnt[1] >= 28 && g.btn[0] - g.steps[1] >= 40, 'the empty card\'s big button has clear space below the painter picker (and the steppers)', g)
  await ep.close()

  /* several companions for one person, an old single-companion host, and a person's own colour */
  const withPeople = (edit) => { let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { h = Object.assign({}, v); const p = v.people.bind(v); h.people = async () => edit(JSON.parse(JSON.stringify(await p()))); const a = v.ask.bind(v), t = v.talk && v.talk.bind(v); window.__asks = []; h.ask = (who, about, ctx) => { window.__asks.push({ who, about, ctx }); return a(who, about, ctx) }; if (t) h.talk = (q, hear) => { window.__asks.push({ who: q.who, about: 'talk', ctx: q }); return t(q, hear) } } }) }
  const open = async (edit, size = { width: 390, height: 780 }) => {
    const pg = await browser.newPage({ viewport: size, isMobile: size.width < 700, hasTouch: size.width < 700 })
    pg.on('pageerror', (e) => errors.push(e.message))
    await pg.addInitScript(`(${withPeople})(${edit})`)
    await pg.goto(`${base}/index.html`); await pg.waitForSelector('#people .tile')
    return pg
  }
  const toWardrobe = async (pg) => { await pg.selectOption('#skipsel', 'wardrobe'); await pg.waitForSelector('.slide.on'); await pg.waitForTimeout(900) }
  const talkTo = async (pg, name) => { await pg.click('#addtab'); await pg.fill('#nsname', name); await pg.waitForFunction((n) => window.__asks.some((x) => x.about === 'section-react' && x.ctx.name === n), name) ; return pg.evaluate((n) => window.__asks.filter((x) => x.about === 'section-react' && x.ctx.name === n).pop(), name) }
  /* two companions (the list, with the old single field absent), her colour on */
  const two = (ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; sam.colour = '#3a7bd5'; return ps }
  let pg = await open(two)
  const face = await pg.evaluate(() => { const f = document.querySelector('#people .tile[data-n="Sam"] .face'); return { cls: f.className, tone: f.style.getPropertyValue('--tone') } })
  check(/\btc\b/.test(face.cls) && face.tone === '#3a7bd5', 'her own colour is on her face on the first question', face)
  const bgBefore = await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg0'))
  await toWardrobe(pg)
  const pk = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; const b = [...R.querySelectorAll('#sub [data-ask]')]; const r = R.querySelector('#sub .askwho').getBoundingClientRect(); return { names: b.map((x) => x.textContent), on: b.map((x) => x.getAttribute('aria-checked')), r: [r.left, r.right], W: innerWidth, sw: document.documentElement.scrollWidth, hers: !!R.querySelector('#who [data-p="Sam"] .pdot'), rowan: !!R.querySelector('#who [data-p="Rowan"] .pdot') } })
  check(pk.names.join() === 'Jude,Rowan' && pk.on.join() === 'true,false', 'two companions: a "who to ask" picker, in her order, the first picked', pk)
  check(pk.r[0] >= 0 && pk.r[1] <= pk.W && pk.sw <= pk.W, 'and it fits a 390px phone without sideways scroll', pk)
  check(pk.hers && !pk.cvoice, 'her colour is a dot on her name in the switcher (Rowan, with no colour, has none)', pk)
  check(await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg0')) === bgBefore, 'her colour does not retheme the page')
  let a = await talkTo(pg, 'Garden')
  check(a.who === 'Sam' && a.ctx.to === 'Jude', 'an ask for her wardrobe says who she asked (the first, to start)', a)
  await pg.evaluate(() => { document.querySelector('#ward').shadowRoot.querySelector('#nsname').value = '' })
  await pg.close()
  pg = await open(two, { width: 1280, height: 800 }); await toWardrobe(pg)
  await pg.click('#sub [data-ask="Rowan"]')
  check(await pg.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('#sub [data-ask="Rowan"]').getAttribute('aria-checked')) === 'true', 'picking the other companion moves the pick')
  a = await talkTo(pg, 'Library')
  check(a.ctx.to === 'Rowan', 'and the next ask goes to them', a)
  await pg.locator('.slide.on').first().click().catch(() => {})
  await pg.close()
  /* three, and the talk side of it: "You" in her colour */
  const three = (ps) => { const sam = ps.find((x) => x.id === 'Sam'); sam.companions = ['Rowan', 'Jude', 'Mara']; sam.colour = '#3a7bd5'; ps.push({ id: 'Mara', name: 'Mara', initials: 'M', kind: 'companion', figures: 'f', decidesByDefault: 'them', colour: '#8a4fff' }); return ps }
  pg = await open(three); await toWardrobe(pg)
  const t3 = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; const r = R.querySelector('#sub .askwho').getBoundingClientRect(); return { n: R.querySelectorAll('#sub [data-ask]').length, r: [r.left, r.right], W: innerWidth, sw: document.documentElement.scrollWidth } })
  check(t3.n === 3 && t3.r[0] >= 0 && t3.r[1] <= t3.W && t3.sw <= t3.W, 'three companions fit a 390px phone', t3)
  await pg.locator('.slide.on').first().click(); await pg.waitForSelector('.pz'); await pg.locator('.pz').first().click()
  await pg.click('[data-a="talk"]'); await pg.click('[data-q]')
  await pg.waitForSelector('#acts .reply-l')
  const ya = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot, y = R.querySelector('#acts .you-l .ynm'); const bg = (c) => c; return { you: y && y.textContent, color: y && getComputedStyle(y).color, reply: R.querySelector('#acts .reply-l').textContent, ask: window.__asks.filter((x) => x.about === 'question-piece' || x.about === 'talk').pop() } })
  check(ya.you === 'You' && ya.color !== 'rgb(0, 0, 0)' && /^Rowan:/.test(ya.reply) && ya.ask && ya.ask.ctx.to === 'Rowan', 'in the talk: "You" wears her colour, the reply is named, and the ask says who it is for', ya)
  await pg.close()
  /* the old host: a single companion, no colour: nothing new shows */
  pg = await open((ps) => ps); await toWardrobe(pg)
  const old = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return { pick: R.querySelectorAll('#sub [data-ask]').length, dots: R.querySelectorAll('#who .pdot').length } })
  check(old.pick === 0, 'a single companion: no picker', old)
  a = await talkTo(pg, 'Porch')
  check(a.ctx.to === undefined && a.who === 'Sam', 'and no `to` is sent, exactly as before', a)
  await pg.close()
  const oldC = await open((ps) => ps.map((x) => x.id === 'Sam' ? Object.assign(x, { companion: 'Jude' }) : x))
  check(await oldC.evaluate(() => document.querySelector('#people .tile[data-n="Jude"] small').textContent) === 'me', 'the old `companion` alone still names who speaks for her (a list of one)')
  const faceN = await oldC.evaluate(() => document.querySelector('#people .tile[data-n="Sam"] .face').className)
  check(!/\btc\b/.test(faceN), 'no colour given: her face is Folded\'s own', faceN)
  await oldC.close()
  const men = fs.readFileSync(path.join(__dirname, '..', 'src', 'questions.js'), 'utf8').match(/const SUITS_M=\{([^\n]*)\};/)[1]
  check(!/peplum|circle|aline|wrapdress|pleatedskirt|tiered|fitflare/.test(men) && /invtri/.test(men), 'the men\'s Inverted triangle has its own "works with" list, with no women\'s styles', men)
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close(); console.log(failed ? `\n${failed} FAILED` : '\nall ok'); process.exit(failed ? 1 : 0)
})()
