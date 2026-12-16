/* Checks v49 on the demo and starter builds (Playwright), at 360px wide:
 *   - the painter: every "Painted with" picker is Folded's own button (aria-haspopup, aria-expanded), not the system's select; it opens a
 *     listbox of the host's renderers with the current one ticked, inside the window; arrow keys and Enter choose; Escape and a tap outside
 *     close it, focus going back to the button; and the request carries the painter chosen there, exactly as the select sent it
 *   - the colour: the any-colour swatch opens Folded's own grid of the palette's shades and a hex field; a swatch or a typed code previews
 *     that colour as the wheel did, and the repaint carries the same colour (code, name, family) the wheel would have sent
 *   - the demo note: "Pretend shops: in a real app, this searches real ones." on the questions' fetching step (when finding is on), the
 *     looking screen and a found piece, from the demo host's findNote; never on a host without one, and never on the starter
 *   - no page errors
 *
 *   python3 tools/build.py && python3 tools/build.py starter && node tools/popover-check.cjs
 *   SHOTS=<folder> also saves 360px screenshots of both pop-overs and the note.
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
const SHOTS = process.env.SHOTS || ''
const NOTE = 'Pretend shops: in a real app, this searches real ones.'
const W = 360, H = 780

const spy = () => {
  const h = window.FoldedHost; window.__reqs = []
  const f = h.fetchPieces, r = h.repaint
  h.fetchPieces = function (q) { window.__reqs.push({ k: 'fetch', purpose: q.purpose, renderer: q.renderer }); return f.call(this, q) }
  h.repaint = async function* (q) { window.__reqs.push({ k: 'repaint', purpose: q.purpose, renderer: q.renderer, colour: q.colour }); yield* r.call(this, q) }
}
async function open(browser, base, errors, query = '?place=Australia,AUD', file = 'index.html') {
  const page = await browser.newPage({ viewport: { width: W, height: H }, hasTouch: true })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/${file}${query}`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  return page
}
const toWardrobe = async (page) => { await page.evaluate(spy); await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on', { timeout: 15000 }) }
/* what has focus inside the wardrobe */
const focused = (page) => page.evaluate(() => { const a = document.querySelector('#ward').shadowRoot.activeElement; return a ? { cls: a.className, id: a.id, role: a.getAttribute('role'), text: a.textContent.trim() } : null })
const popBox = (page) => page.evaluate(() => { const p = document.querySelector('#ward').shadowRoot.querySelector('.fpop'); if (!p) return null; const r = p.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, vw: innerWidth, vh: innerHeight, sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth } })
const inside = (b) => b && b.left >= 0 && b.right <= b.vw + 0.5 && b.top >= 0 && b.bottom <= b.vh + 0.5 && b.sideways <= 1
const lastReq = (page, k) => page.evaluate((kk) => window.__reqs.filter((x) => x.k === kk).slice(-1)[0], k)
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name) }) } }

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- the painter, in Bring me more ---- */
  {
    const page = await open(browser, base, errors)
    await toWardrobe(page)
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    await page.click('#more'); await page.waitForSelector('.ask .fpbtn')
    const btn = page.locator('.ask .fpbtn')
    const sel = await page.locator('.ask select[data-painter]').evaluate((s) => ({ value: s.value, n: s.options.length, tab: s.tabIndex, shown: s.getBoundingClientRect().width > 2 }))
    check(!sel.shown && sel.tab === -1, 'the system select is out of sight and out of Tab: Folded\'s button stands in its place', sel)
    check(await btn.getAttribute('aria-haspopup') === 'listbox' && await btn.getAttribute('aria-expanded') === 'false', 'the painter button says it opens a list, and that it is closed')
    const start = (await btn.textContent()).trim()
    check(start === sel.value || (!sel.value && /^Default/.test(start)), `the button shows the current painter's name (${start})`, start)
    await btn.click(); await page.waitForSelector('.fpop[role="listbox"]')
    check(await btn.getAttribute('aria-expanded') === 'true', 'open: aria-expanded is true')
    const opts = await page.locator('.fpop [role="option"]').evaluateAll((os) => os.map((o) => ({ t: o.textContent.trim(), sel: o.getAttribute('aria-selected') })))
    check(opts.length === sel.n && opts.filter((o) => o.sel === 'true').length === 1, `it lists every renderer (${opts.length}), one ticked`, opts)
    check(opts.some((o) => /GPT image · API key/.test(o.t)) && opts.some((o) => /Midjourney \(not linked\)/.test(o.t)), 'with each one\'s cost and "not linked", as the select had', opts)
    let f = await focused(page)
    check(f && f.role === 'option' && opts.find((o) => o.sel === 'true').t === f.text, 'focus starts on the ticked one', f)
    const b1 = await popBox(page)
    check(inside(b1), 'the list sits inside the 360px window, nothing sideways', b1)
    await shot(page, 'painter-360.png')
    // Escape closes, nothing changes, focus back on the button
    await page.keyboard.press('Escape'); await page.waitForTimeout(80)
    f = await focused(page)
    check(await page.locator('.fpop').count() === 0 && await btn.getAttribute('aria-expanded') === 'false' && f && /fpbtn/.test(f.cls), 'Escape closes it, focus back on the button', f)
    check(await page.locator('.ask').count() === 1, 'and Escape closes only the list, not Bring me more')
    check(await page.locator('.ask select[data-painter]').inputValue() === sel.value, 'nothing was chosen')
    // a tap outside closes it
    await btn.click(); await page.waitForSelector('.fpop')
    await page.mouse.click(4, H - 4); await page.waitForTimeout(80)
    check(await page.locator('.fpop').count() === 0 && await btn.getAttribute('aria-expanded') === 'false', 'a tap outside closes it')
    // the keyboard: open with Enter, move with the arrows, choose with Enter
    await btn.focus(); await page.keyboard.press('Enter'); await page.waitForSelector('.fpop')
    const names = await page.locator('.ask select[data-painter] option').evaluateAll((os) => os.map((o) => o.value))
    const last = names.indexOf(sel.value) === names.length - 1, want = last ? names[1] : names[names.length - 1]
    if (last) { await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown') } else await page.keyboard.press('End')
    await page.keyboard.press('Enter'); await page.waitForTimeout(80)
    f = await focused(page)
    const now = await page.locator('.ask select[data-painter]').inputValue()
    check(await page.locator('.fpop').count() === 0 && f && /fpbtn/.test(f.cls), 'arrow and Enter choose and close, focus back on the button', f)
    check(now === want && (await btn.textContent()).trim() === want, `the choice is the select's value and the button's name (${now})`, { now, want })
    // a tap on an option, then the fill carries it, as the select's change always did
    await btn.click(); await page.waitForSelector('.fpop')
    await page.locator('.fpop [role="option"]', { hasText: 'ElevenLabs' }).click(); await page.waitForTimeout(80)
    check(await page.locator('.fpop').count() === 0 && await page.locator('.ask select[data-painter]').inputValue() === 'ElevenLabs', 'tapping a painter chooses it and closes the list')
    await page.click('[data-h="make"]'); await page.click('#go')
    await page.waitForFunction(() => window.__reqs.some((x) => x.purpose === 'more'))
    check((await lastReq(page, 'fetch')).renderer === 'ElevenLabs', 'Bring me more carries the painter chosen in the pop-over', await lastReq(page, 'fetch'))
    await page.waitForSelector('#more:not([disabled])', { timeout: 60000 })
    await page.click('#more'); await page.waitForSelector('.ask .fpbtn')
    check((await page.locator('.ask .fpbtn').textContent()).trim() === 'ElevenLabs', 'the next one starts on it, as before')
    await page.click('#nah')

    /* ---- the wardrobe menu's Painter line: inside the menu, choosing keeps the menu's own behaviour ---- */
    await page.click('#wselbtn'); await page.waitForSelector('#wmenu .wpnt .fpbtn')
    await page.click('#wmenu .wpnt .fpbtn'); await page.waitForSelector('.fpop')
    check(inside(await popBox(page)), 'the wardrobe menu\'s painter list fits at 360px', await popBox(page))
    await page.locator('.fpop [role="option"]', { hasText: 'GPT image' }).click(); await page.waitForTimeout(80)
    check(await page.locator('#wmenu .wpnt select').inputValue() === 'GPT image' && (await page.locator('#wmenu .wpnt .fpbtn').textContent()).trim() === 'GPT image', 'the wardrobe menu\'s painter is chosen the same way')

    /* ---- the colour ---- */
    await page.keyboard.press('Escape').catch(() => {})
    const drawn = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => !p.source).map((p) => String(p.id)) })
    const shown = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id)).catch(() => [])).filter((x) => drawn.includes(x))
    if (!shown.length) { await page.click('.slide.on'); await page.waitForSelector('.pz') }
    const ids = (await page.locator('.pz').evaluateAll((bs) => bs.map((b) => b.dataset.id))).filter((x) => drawn.includes(x))
    await page.locator(`.pz[data-id="${ids[0]}"]`).click(); await page.waitForSelector('#tpickbtn')
    const pb = page.locator('#tpickbtn')
    check(await page.locator('#tpick').evaluate((i) => i.hidden && i.type === 'color'), 'the any-colour wheel is Folded\'s own swatch now (the system wheel stays hidden, holding the value)')
    check(await pb.getAttribute('aria-expanded') === 'false' && await pb.getAttribute('aria-label') === 'Pick any colour', 'its button says what it does, and that it is closed')
    await pb.scrollIntoViewIfNeeded(); await pb.click(); await page.waitForSelector('.fcol')
    const grid = await page.locator('.fcol [role="option"]').evaluateAll((os) => os.map((o) => o.getAttribute('aria-label')))
    const pal = await page.evaluate(() => { const S = window.FoldedStore; return S.PALETTE.reduce((n, f) => n + (f[0] === S.NEUTRAL_FAMILY ? S.shadesOf(f).length : 3), 0) })
    check(grid.length === pal && grid.every(Boolean), `a grid of the palette's own shades, each named (${grid.length})`, grid)
    check(await page.locator('.fcol [role="listbox"]').count() === 1 && await page.locator('.fcol .fhex').count() === 1, 'a listbox of swatches, and a hex field for any other colour')
    check(await pb.getAttribute('aria-expanded') === 'true' && inside(await popBox(page)), 'open, and inside the 360px window', await popBox(page))
    f = await focused(page)
    check(f && f.role === 'option', 'focus is on a swatch', f)
    await shot(page, 'colour-360.png')
    await page.keyboard.press('Escape'); await page.waitForTimeout(80)
    f = await focused(page)
    check(await page.locator('.fpop').count() === 0 && f && f.id === 'tpickbtn', 'Escape closes it, focus back on the swatch', f)
    // the keyboard: right twice, down a row, Enter
    await page.keyboard.press('Enter'); await page.waitForSelector('.fcol')
    const first = await focused(page)
    const order = await page.locator('.fcol [role="option"]').evaluateAll((os) => os.map((o) => o.getAttribute('aria-label')))
    const i0 = order.indexOf(await page.evaluate(() => document.querySelector('#ward').shadowRoot.activeElement.getAttribute('aria-label')))
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown')
    const target = order[Math.min(order.length - 1, i0 + 1 + 8)]
    const hexT = await page.locator(`.fcol [role="option"][aria-label="${target}"]`).evaluate((o) => getComputedStyle(o).getPropertyValue('--c').trim())
    await page.keyboard.press('Enter'); await page.waitForTimeout(400)
    const pv = await page.locator('#tpick').inputValue()
    check(first && await page.locator('.fpop').count() === 0 && pv === hexT.toLowerCase(), `arrows move through the grid and Enter chooses (${target}, ${pv})`, { target, hexT, pv })
    check(new RegExp(target.split(' ').slice(-1)[0], 'i').test(await page.textContent('#tnow')) || /only a tint|Add this colour/i.test(await page.textContent('#tnow')), 'it is previewed as the wheel\'s colour was', (await page.textContent('#tnow')).slice(0, 80))
    // the hex field: a bad code says so, a good one is used
    await pb.click(); await page.waitForSelector('.fcol')
    await page.fill('.fcol .fhex', '#12zz')
    check(await page.locator('.fcol .fhexgo').isDisabled(), 'a code that is not a colour cannot be used')
    await page.fill('.fcol .fhex', '#3a7d44'); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
    check(await page.locator('.fpop').count() === 0 && await page.locator('#tpick').inputValue() === '#3a7d44', 'a typed code (Enter) is the colour')
    const named = await page.evaluate(() => { const M = window.FoldedMake; return { name: M.colourName('#3a7d44'), fam: M.familyOf('#3a7d44') } })
    // then add it and paint it: the repaint carries what the wheel would have sent
    await page.click('[data-t="add"]'); await page.waitForSelector('.tnow [data-t="paint"]')
    await page.click('.tnow [data-t="paint"]')
    await page.waitForSelector('.tnow [data-t="both"]', { timeout: 5000 }).then(() => page.click('.tnow [data-t="both"]')).catch(() => {})
    await page.waitForFunction(() => window.__reqs.some((x) => x.k === 'repaint'), null, { timeout: 15000 })
    const rp = await lastReq(page, 'repaint')
    check(rp && rp.colour && String(rp.colour.hex).toLowerCase() === '#3a7d44' && rp.colour.name === named.name && rp.colour.fam === named.fam, 'the repaint carries the same colour the wheel sent: its code, name and family', { rp, named })
    check(rp && rp.renderer === 'GPT image', 'and the painter chosen in the pop-over', rp)
    await page.close()
  }

  /* ---- the demo note ---- */
  {
    const page = await open(browser, base, errors)
    check(await page.evaluate(() => window.FoldedHost.findNote) === NOTE, 'the demo host sets its findNote')
    await page.evaluate(spy)
    await page.waitForSelector('#people [data-n]'); await page.click('#people [data-n="Sam"]'); await page.click('#fwd')
    await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
    await page.waitForSelector('#skipon'); await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon')
    await page.waitForSelector('#ways .tile')
    await page.click('#ways [data-w="make"]'); await page.waitForTimeout(100)
    check(await page.locator('.findnote').count() === 0, 'making only: no note (nothing is found)')
    await page.click('#ways [data-w="both"]'); await page.waitForSelector('.findnote')
    check((await page.textContent('.findnote')).trim() === NOTE, 'finding: the fetching step says the shops are pretend, word for word')
    await page.locator('.findnote').scrollIntoViewIfNeeded()
    await shot(page, 'demo-note-fetching-360.png')
    await page.click('#ways [data-w="find"]'); await page.waitForTimeout(100)
    check(await page.locator('.findnote').count() === 1, 'and with finding alone')
    await page.close()
  }
  {
    const page = await open(browser, base, errors)
    await toWardrobe(page)
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    const found = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => p.source && p.source.kind === 'found').map((p) => String(p.id)) })
    const fid = (await page.locator('.pz').evaluateAll((bs) => bs.map((b) => b.dataset.id))).find((x) => found.includes(x))
    const did = (await page.locator('.pz').evaluateAll((bs) => bs.map((b) => b.dataset.id))).find((x) => !found.includes(x))
    await page.locator(`.pz[data-id="${fid}"]`).click(); await page.waitForSelector('.cwords')
    check((await page.locator('.cwords .findnote').textContent()).trim() === NOTE, 'a found piece says its shop is pretend')
    await page.locator('.cwords .findnote').scrollIntoViewIfNeeded()
    await shot(page, 'demo-note-found-360.png')
    await page.locator(`.pz[data-id="${did}"]`).click(); await page.waitForTimeout(150)
    check(await page.locator('.cwords .findnote').count() === 0, 'a drawn piece does not')
    await page.close()
  }
  /* a host without findNote (the demo with it taken away, as a real host would be): no note anywhere */
  {
    const page = await (async () => {
      const p = await browser.newPage({ viewport: { width: W, height: H } })
      p.on('pageerror', (e) => errors.push(e.message))
      await p.addInitScript(() => { let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { if (v) delete v.findNote; h = v } }) })
      await p.goto(`${base}/index.html?place=Australia,AUD`); await p.waitForFunction(() => window.FoldedHost && window.FoldedMake)
      return p
    })()
    check(await page.evaluate(() => window.FoldedHost.findNote) === undefined, 'a host without a findNote')
    await toWardrobe(page)
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    const found = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => p.source && p.source.kind === 'found').map((p) => String(p.id)) })
    const fid = (await page.locator('.pz').evaluateAll((bs) => bs.map((b) => b.dataset.id))).find((x) => found.includes(x))
    await page.locator(`.pz[data-id="${fid}"]`).click(); await page.waitForSelector('.cwords')
    check(await page.locator('.cwords .src').count() === 1 && await page.locator('.findnote').count() === 0, 'its found piece shows its shop, and no note: Folded never decides it is the demo')
    await page.close()
  }
  {
    const page = await open(browser, base, errors, '', 'starter.html')
    await page.waitForTimeout(800)
    const s = await page.evaluate(() => ({ note: window.FoldedHost.findNote, name: window.FoldedHost.name, text: document.body.innerText + ((document.querySelector('#ward') || {}).shadowRoot ? document.querySelector('#ward').shadowRoot.textContent : '') }))
    check(s.name === 'starter' && s.note === undefined && !/Pretend shops/.test(s.text) && await page.locator('.findnote').count() === 0, 'the starter host has no findNote, and no note shows', { name: s.name, note: s.note })
    await page.close()
  }

  check(!errors.length, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} failed` : '\nall passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
