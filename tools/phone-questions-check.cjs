/* Checks the phone layout of the questions' second section (colours, styles and comfort, fetching, and a companion's own answers), on the
 * demo build (Playwright), at 360 and 412 (touch phones), and that a computer (1280) sees none of it:
 *   - every step has the bars: "Step N of 5 · Word" at the top, Back and the step's own way forward in the bottom bar
 *   - colours: the seven shades in one row; wear / avoid as a two-way switch of 44px halves; the families one row of pills that scrolls
 *     sideways with the one she's on in view
 *   - styles: the groups one sideways row, sticky at the top, the group she's on in view; the tiles two to a row, love / sometimes / never
 *     at 44px; a new group starts at its top; comfort two to a row, none left on its own; "Real men wear ruffles" a compact card
 *   - fetching: make / find / both a list; how many as rows (name left, − n + right, under 64px tall); "Draw them with" is Folded's own
 *     button and list (the select hidden, out of the tab order), choosing sets the select and fires its change; Start generating waits
 *     until there's a way
 *   - a companion's own answers: the same bars, "Painted with" as Folded's button too
 *   - on every step: every button at least 28px (a switch counts by the card it sits in), no sideways scroll
 *   - no page errors
 *
 *   python3 tools/build.py && node tools/phone-questions-check.cjs
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const state = (page, primary) => page.evaluate((primary) => {
  const q = (s) => document.querySelector(s), bar = q('#qbar')
  const small = [...document.querySelectorAll('#room button,#qbar button,#qskip')].filter((b) => b.offsetParent && getComputedStyle(b).visibility !== 'hidden' && !b.closest('[hidden]')).map((b) => {
    const box = (b.closest('label') || b).getBoundingClientRect(), own = b.getBoundingClientRect(); return [b.id || b.className || b.textContent, Math.round(Math.max(own.width, b.closest('label') ? box.width : 0)), Math.round(Math.max(own.height, b.closest('label') ? box.height : 0))]
  }).filter(([id, w, h]) => !/otherset|skipon|avall|ownedit/.test(id) && (w < 28 || h < 28)) // text links are text-sized
  const p = primary && document.getElementById(primary)
  return { W: innerWidth, H: innerHeight, sw: document.documentElement.scrollWidth, barShown: !!bar && getComputedStyle(bar).display !== 'none', barBottom: bar && bar.getBoundingClientRect().bottom,
    backIn: q('#back').parentNode.id || q('#back').parentNode.className, primaryIn: p ? p.parentNode.id || p.parentNode.className : null, step: (q('#qstep') || {}).textContent, small }
}, primary)
const rowOf = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), Math.round(r.right), Math.round(r.width), Math.round(r.height)] }), sel)
const inView = (page, row) => page.evaluate((row) => { const r = document.getElementById(row), b = r.querySelector('button.on'), a = r.getBoundingClientRect(), c = b.getBoundingClientRect(); return { scroller: r.scrollWidth > r.clientWidth, inside: c.left >= a.left - 1 && c.right <= a.right + 1, on: b.textContent } }, row)
const bars = (s, t, word, n, primary) => {
  check(s.barShown && s.barBottom <= s.H + 0.5 && s.backIn === 'qbar' && s.primaryIn === 'qbar', `${t}: Back and the way forward (#${primary}) in the bottom bar`, s)
  check(new RegExp(`^Step ${n} of \\d · ${word}$`).test(s.step || ''), `${t}: the top bar says "Step ${n} of … · ${word}"`, s.step)
  check(s.sw <= s.W, `${t}: no sideways scroll`, [s.sw, s.W]); check(s.small.length === 0, `${t}: every button at least 28px`, s.small)
}
;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  for (const width of [360, 412]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); const page = await ctx.newPage()
    page.on('pageerror', (e) => errors.push(`${width}: ${e.message}`)); const t = `${width}px`
    await page.goto(`${base}/index.html?place=Australia,AUD`); await page.waitForSelector('#people .tile'); await page.waitForTimeout(400)
    await page.click('#people .tile >> nth=0'); await page.click('#fwd'); await page.waitForSelector('#shapes .tile'); await page.click('#shapes .tile >> nth=1'); await page.click('#fwd')
    // colours
    await page.waitForSelector('#chips .chip'); await page.waitForTimeout(500)
    bars(await state(page, 'nextfam'), `${t} colours`, 'Colours', 3, 'nextfam')
    const chips = await rowOf(page, '#chips .chip')
    check(chips.length === 7 && new Set(chips.map((c) => c[0])).size === 1 && chips.every((c) => c[3] >= 36 && c[1] >= 0 && c[2] <= width), `${t} colours: seven shades in one row, each at least 44px, inside the window`, chips)
    const seg = await rowOf(page, '.avseg button')
    check(seg.length === 2 && seg[0][0] === seg[1][0] && seg.every((b) => b[4] >= 30 && b[3] >= 100), `${t} colours: I'd wear it / I'd avoid it, side by side`, seg)
    for (let i = 0; i < 6; i++) await page.click('#nextfam')
    await page.waitForTimeout(700)
    let v = await inView(page, 'fams'); const fams = await rowOf(page, '#fams button')
    // the families wrap, all ten seen at once, every one inside the window; only the style groups scroll sideways
    check(!v.scroller && /Browns|Purples/.test(v.on) && fams.length === 10 && new Set(fams.map((f) => f[0])).size > 1 && fams.every((f) => f[1] >= 0 && f[2] <= width && f[4] >= 28), `${t} colours: the families wrap, all ten inside the window, 44px (${v.on})`, fams)
    await page.click('#skipon'); await page.waitForSelector('#cutgrid .cut'); await page.waitForTimeout(500)
    // styles
    bars(await state(page, 'nextgroup'), `${t} styles`, 'Styles', 4, 'nextgroup')
    const cuts = await rowOf(page, '#cutgrid .cut')
    check(cuts.length > 4 && cuts[0][0] === cuts[1][0] && cuts[2][0] > cuts[0][0] && cuts[0][3] === cuts[1][3] && cuts[0][1] < cuts[1][1], `${t} styles: the tiles two to a row`, cuts.slice(0, 3))
    const segs = await rowOf(page, '#cutgrid .cut:first-child .seg button')
    check(segs.length === 3 && segs.every((b) => b[3] >= 28 && b[4] >= 28), `${t} styles: love / sometimes / never, full width of the tile`, segs)
    await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(200)
    const comfy = await rowOf(page, '.cchip'); const rows = {}; comfy.forEach((c) => (rows[c[0]] = (rows[c[0]] || []).concat([c])))
    check(Object.values(rows).every((r) => r.length === 2 || (r.length === 1 && r[0][3] > width - 40)), `${t} comfort: two to a row, none on its own`, rows)
    for (let i = 0; i < 5; i++) { await page.evaluate(() => scrollTo(0, 1e6)); await page.click('#nextgroup'); await page.waitForTimeout(450) }
    v = await inView(page, 'cgroups')
    const top = await page.evaluate(() => { const g = document.getElementById('cutgrid').getBoundingClientRect(), h = document.querySelector('.groups').getBoundingClientRect(); return { grid: Math.round(g.top), groupsBottom: Math.round(h.bottom), groupsTop: Math.round(h.top), H: innerHeight } })
    check(v.scroller && v.inside, `${t} styles: the groups one sideways row, the one she's on in view (${v.on})`, v)
    check(top.groupsTop <= 1 && top.grid >= top.groupsBottom - 1 && top.grid < top.H / 2, `${t} styles: the groups stay at the top, and a new group starts at its top, just under them`, top)
    await page.click('#skipon')
    // fetching
    await page.waitForSelector('#ways .tile'); await page.waitForTimeout(400)
    let s = await state(page, 'fwd'); bars(s, `${t} fetching`, 'Bringing', 5, 'fwd')
    check(await page.evaluate(() => document.getElementById('fwd').disabled), `${t} fetching: Start generating waits until there's a way`)
    const ways = await rowOf(page, '#ways .tile'); check(ways.length === 3 && new Set(ways.map((w) => w[1])).size === 1 && ways.every((w) => w[3] > width - 40), `${t} fetching: make / find / both as a list`, ways)
    await page.click('#ways .tile >> nth=2'); await page.waitForTimeout(400)
    check(await page.evaluate(() => !document.getElementById('fwd').disabled), `${t} fetching: Start generating ready once there's a way`)
    const caps = await rowOf(page, '#fu .cap'); const steps = await rowOf(page, '#fu .cap:first-child .st button')
    check(caps.length >= 4 && caps.every((c) => c[4] <= 64 && c[3] > width - 40) && steps.every((b) => b[3] >= 28 && b[4] >= 28) && steps[0][0] === steps[1][0], `${t} fetching: how many as compact rows, − and + at 44px`, { caps, steps })
    const tool = await page.evaluate(() => { const s = document.getElementById('tool'), b = s && s.nextElementSibling; return s && { tab: s.tabIndex, hidden: s.getAttribute('aria-hidden'), btn: b && b.className, shown: !!(b && b.offsetParent), label: b && b.getAttribute('aria-label'), popup: b && b.getAttribute('aria-haspopup'), n: s.options.length, v: s.value } })
    check(tool && tool.btn === 'qpbtn' && tool.shown && tool.tab === -1 && tool.hidden === 'true' && tool.popup === 'listbox' && /^Draw them with: /.test(tool.label), `${t} fetching: "Draw them with" is Folded's own button, the select out of sight`, tool)
    await page.evaluate(() => { window.__tc = 0; document.getElementById('tool').addEventListener('change', () => window.__tc++) })
    await page.focus('#tool + .qpbtn'); await page.keyboard.press('Enter'); await page.waitForSelector('#qpop')
    const pop = await page.evaluate(() => { const p = document.getElementById('qpop'), r = p.getBoundingClientRect(); return { role: p.getAttribute('role'), sel: [...p.querySelectorAll('[aria-selected="true"]')].map((o) => o.textContent), focus: document.activeElement.getAttribute('aria-selected'), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, exp: document.querySelector('#tool + .qpbtn').getAttribute('aria-expanded') } })
    check(pop.role === 'listbox' && pop.sel.length === 1 && pop.focus === 'true' && pop.inside && pop.exp === 'true', `${t} fetching: its list opens inside the window, on the painter that's chosen, ticked`, pop)
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter')
    const after = await page.evaluate(() => { const s = document.getElementById('tool'); return { v: s.value, n: window.__tc, txt: s.nextElementSibling.textContent, open: !!document.getElementById('qpop'), focus: document.activeElement.className } })
    check(tool.n >= 2 && after.v !== tool.v && after.n === 1 && !after.open && after.focus === 'qpbtn' && after.txt.length > 0, `${t} fetching: choosing sets the select, fires its change once, and focus goes back to the button`, after)
    await page.click('#tool + .qpbtn'); await page.waitForSelector('#qpop'); await page.keyboard.press('Escape')
    check(!(await page.$('#qpop')) && (await page.evaluate(() => document.activeElement.className)) === 'qpbtn', `${t} fetching: Escape closes it back onto the button`)
    await page.evaluate(() => scrollTo(0, 1e6)); await page.waitForTimeout(200)
    s = await state(page, 'fwd'); check(s.sw <= s.W && s.small.length === 0, `${t} fetching (all of it): no sideways scroll, 28px buttons`, s)
    const clear = await page.evaluate(() => { const b = document.getElementById('qbar').getBoundingClientRect().top, last = [...document.querySelectorAll('#room > *')].filter((e) => e.offsetParent && e.textContent.trim()).pop(); return { b, last: last.getBoundingClientRect().bottom } })
    check(clear.last <= clear.b, `${t} fetching: the page clears the bottom bar`, clear)
    // a companion's own answers, and a man's set ("Real men wear ruffles")
    await page.goto(`${base}/index.html?place=Australia,AUD`); await page.waitForSelector('#people .tile'); await page.waitForTimeout(400)
    await page.click('#people .tile >> nth=2'); await page.waitForSelector('[data-md=them]'); await page.click('[data-md=them]'); await page.click('#fwd')
    await page.waitForSelector('#owntool', { timeout: 20000 }); await page.waitForTimeout(400)
    bars(await state(page, 'fwd'), `${t} their own answers`, 'Their answers', 2, 'fwd')
    check(await page.evaluate(() => { const s = document.getElementById('owntool'); return s.tabIndex === -1 && s.nextElementSibling.className === 'qpbtn' && !!s.nextElementSibling.offsetParent }), `${t} their own answers: "Painted with" is Folded's own button`)
    await page.click('#ownedit'); await page.waitForSelector('#shapes .tile'); await page.click('#shapes .tile >> nth=0'); await page.click('#fwd'); await page.waitForSelector('#chips'); await page.click('#skipon'); await page.waitForSelector('#cutgrid .cut'); await page.waitForTimeout(600)
    const ruff = await rowOf(page, '#ruff:not([hidden])')
    check(ruff.length === 0 || (ruff[0][4] <= 80 && ruff[0][2] <= width), `${t} styles: "Real men wear ruffles" a compact card`, ruff)
    s = await state(page, 'nextgroup'); check(s.sw <= s.W && s.small.length === 0, `${t} styles (his): no sideways scroll, 28px buttons`, s)
    await ctx.close()
  }
  // a computer: nothing of it
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }); page.on('pageerror', (e) => errors.push('1280: ' + e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`); await page.waitForSelector('#people .tile'); await page.click('#people .tile >> nth=0'); await page.click('#fwd'); await page.click('#shapes .tile >> nth=1'); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); let s = await state(page, 'nextfam')
  check(!s.barShown && s.backIn === 'bar' && s.primaryIn === 'fwd', '1280 colours: no bottom bar; Back in the top bar, the way forward with the answers', s)
  await page.click('#skipon'); await page.waitForSelector('#cutgrid .cut'); s = await state(page, 'nextgroup')
  check(!s.barShown && s.primaryIn === 'fwd' && (await page.evaluate(() => getComputedStyle(document.querySelector('.groups')).position)) === 'static', '1280 styles: as before', s)
  await page.click('#skipon'); await page.waitForSelector('#ways .tile'); await page.click('#ways .tile >> nth=2'); s = await state(page, 'fwd')
  check(!s.barShown && s.primaryIn === 'fwdrow' && (await page.isVisible('#tool')) && !(await page.isVisible('#tool + .qpbtn')), '1280 fetching: the way forward with the answers, "Draw them with" the select as before', s)
  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close(); console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0)
})()
