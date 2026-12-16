/* Checks v30 on the demo build (Playwright): other colours (a free look, a repaint that replaces or keeps both, and in
 * a companion's wardrobe when they decide, asking them, who can say no), Talk about it as a conversation (the box comes
 * back, the talk so far goes with each ask, a settled swap is applied), a host's own chat window (host.talk), and the
 * numbers she chooses going with every fetch. No page errors.
 *
 *   python3 tools/build.py && node tools/colours-talk-check.cjs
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
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++ }

/* every fetch, repaint and ask the host is handed, kept for checking */
const spy = () => {
  const h = window.FoldedHost; window.__reqs = []; window.__asks = []; window.__paints = []
  const f = h.fetchPieces, r = h.repaint, a = h.ask
  h.fetchPieces = function (q) { window.__reqs.push(JSON.parse(JSON.stringify(q))); return f.call(this, q) }
  h.repaint = function (q) { window.__paints.push(JSON.parse(JSON.stringify(q))); return r.call(this, q) }
  h.ask = function (who, about, ctx, heard) { window.__asks.push({ who, about, ctx: JSON.parse(JSON.stringify(ctx || {})) }); return a.call(this, who, about, ctx, heard) }
}

async function open(browser, base, errors, before) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  if (before) await page.addInitScript(before)
  await page.goto(`${base}/index.html`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake)
  await page.evaluate(spy)
  await page.selectOption('#skipsel', 'wardrobe')
  await page.waitForSelector('.slide.on', { timeout: 15000 })
  return page
}
const asks = (page, about) => page.evaluate((k) => window.__asks.filter((x) => x.about === k), about)

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- her wardrobe: other colours, and talking it over ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('.slide.on')
    await page.waitForSelector('.pz')
    // a drawn piece (a found one only ever keeps both: checked below)
    const drawnIds = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return Object.values(d.people.Sam.wardrobes)[0].pieces.filter((p) => !p.source).map((p) => String(p.id)) })
    const ids = await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))
    const first = ids.find((x) => drawnIds.includes(x))
    await page.locator(`.pz[data-id="${first}"]`).click()
    await page.waitForSelector('.tints [data-tint]')
    const before = await page.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('.cshow img').getAttribute('src'))
    const own = await page.locator('.cshow img').evaluate((i) => i.style.filter)
    const fam = await page.$$eval('.tints [data-tint]', (bs) => bs.map((b) => b.dataset.tint))
    check(fam.length === 9, `other colours: the nine other families (ten in all, v57) (${fam.join(', ')})`)
    const target = fam.includes('Blues') ? 'Blues' : fam[0]
    await page.click(`.tints [data-tint="${target}"]`)
    await page.waitForTimeout(500)
    const look = await page.locator('.cshow img').evaluate((i) => i.src.slice(0, 22) + '|' + i.dataset.look)
    check(/^data:image\/png/.test(look), `a free look recolours the close-up (${look})`)
    check(await page.locator('.tints [data-tint="' + target + '"]').evaluate((b) => b.classList.contains('prev')), 'the swatch shows it is the one being looked at')
    check(await page.evaluate(() => window.__paints.length) === 0, 'and nothing is painted for a look')
    await page.click('[data-t="back"]')
    check(await page.locator('.cshow img').evaluate((i) => i.style.filter) === own && !(await page.locator('.cshow img').getAttribute('src')).startsWith('data:'), 'As it is puts it back')
    // any colour
    await page.locator('#tpick').evaluate((i) => { i.value = '#d4789a'; i.dispatchEvent(new Event('input', { bubbles: true })) })
    check(/pink/.test(await page.textContent('#tnow')), `a free pick is named (${(await page.textContent('#tnow')).slice(0, 40)})`)
    // keep both (v38: swatches tick, so clear the wheel's tick first)
    await page.click('[data-t="back"]')
    await page.click(`.tints [data-tint="${target}"]`)
    const count0 = await page.locator('.pz').count()
    await page.click('[data-t="paint"]')
    await page.click('[data-t="both"]')
    await page.waitForFunction(() => /first one stays/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 15000 })
    const paint = (await page.evaluate(() => window.__paints)).at(-1)
    check(paint.purpose === 'recolour' && paint.colour.fam === target && paint.keep === 'both' && paint.piece.id === +first, 'the repaint asks for the same piece in the new colour, keeping both')
    check(paint.plan[0].count === 1 && paint.how === 'make', 'one piece, made')
    check(await page.locator('.pz').count() === count0 + 1, 'keep both: one more piece')
    const told = await asks(page, 'recoloured')
    check(told.length === 1 && told[0].ctx.colour.fam === target, 'whoever picked it is told, in one short ask')
    // replace
    await page.locator(`.pz[data-id="${first}"]`).click()
    const fam2 = (await page.$$eval('.tints [data-tint]', (bs) => bs.map((b) => b.dataset.tint))).find((f) => f !== target)
    await page.click(`.tints [data-tint="${fam2}"]`)
    await page.click('[data-t="paint"]')
    await page.click('[data-t="replace"]')
    await page.waitForFunction(() => /^Painted in/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 15000 })
    check(await page.locator('.pz').count() === count0 + 1, 'replace: no more pieces than before')
    const saved = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 600)); return window.FoldedHost.load() })
    const sam = Object.values(saved.people.Sam.wardrobes)[0].pieces.find((p) => p.id === +first)
    check(sam && sam.fam === fam2, `the replaced piece keeps its id, in its new colour (${sam && sam.fam})`)
    check(await page.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('.cshow img').getAttribute('src')) === before, 'the original picture is never changed by a look')

    // talk about it: a conversation
    await page.locator('.pz').nth(2).click()
    await page.click('[data-a="talk"]')
    await page.click('[data-q="colour"]')
    await page.waitForSelector('#acts .reply-l')
    check(await page.locator('#qtext').isVisible(), 'after a reply the box comes back')
    await page.fill('#qtext', 'It reads a bit flat to me')
    await page.click('#qask')
    await page.waitForFunction(() => document.querySelector('#ward').shadowRoot.querySelectorAll('#acts .reply-l').length === 2)
    await page.fill('#qtext', 'Still not sure about it')
    await page.press('#qtext', 'Enter')
    await page.waitForFunction(() => document.querySelector('#ward').shadowRoot.querySelectorAll('#acts .reply-l').length === 3)
    const talk = await asks(page, 'question-piece')
    check(talk.length === 3 && talk[2].ctx.turns.length === 4 && talk[2].ctx.turns[0].who === 'you' && talk[2].ctx.turns[1].who === 'them', `each ask carries the talk so far (${talk.map((t) => t.ctx.turns.length).join(', ')})`)
    check(await page.locator('#acts [data-a="keep"], #acts [data-a="no"]').count() >= 0 && await page.locator('#qtext').isVisible(), 'and it keeps going as long as she likes')
    await page.close()
  }

  /* ---- a companion's wardrobe, they decide: asking for a colour, a talk that settles on swap, Bring me more ---- */
  {
    const page = await open(browser, base, errors)
    await page.click('.who button:nth-child(2)')
    await page.waitForFunction(() => /decides/.test(document.querySelector('#ward').shadowRoot.querySelector('#sub').textContent))
    await page.click('.slide.on')
    await page.waitForSelector('.pz')
    await page.locator('.pz').first().click()
    await page.click('.tints [data-tint="Yellows"]').catch(() => page.click('.tints [data-tint="Purples"]'))
    check(await page.locator('[data-t="ask"]').count() === 1 && await page.locator('[data-t="paint"]').count() === 0, 'they decide: she asks, she doesn\'t paint')
    await page.click('[data-t="ask"]')
    await page.waitForSelector('#tnow .reply-l')
    check(/No/.test(await page.textContent('#tnow .reply-l')) && (await page.evaluate(() => window.__paints.length)) === 0, 'they can say no, and nothing is painted')
    await page.click('.tints [data-tint="Yellows"]').catch(() => page.click('.tints [data-tint="Purples"]'))   // v38: untick the one they refused
    await page.click('.tints [data-tint="Blues"]')
    await page.click('[data-t="ask"]')
    await page.waitForFunction(() => window.__paints.length === 1)
    const p = (await page.evaluate(() => window.__paints))[0]
    check(p.told === true && p.keep === 'both', 'a yes paints it, their way (keep both), and they aren\'t told twice')
    check((await asks(page, 'recoloured')).length === 0, 'no second ask to tell them')
    await page.waitForFunction(() => /first one stays/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 15000 })

    // talk: question this, then carry on until they settle on swapping
    const n0 = await page.locator('.pz').count()
    await page.locator('.pz').nth(1).click()
    await page.click('[data-a="q"]')
    await page.fill('#qtext', 'Why this one?')
    await page.click('#qask')
    await page.waitForSelector('#acts .reply-l')
    check(await page.locator('#qtext').isVisible(), 'they decide: not a dead end, the box comes back')
    await page.fill('#qtext', 'I think it should go')
    await page.click('#qask')
    await page.waitForFunction((n) => document.querySelector('#ward').shadowRoot.querySelectorAll('.pz').length === n - 1, n0, { timeout: 8000 })
    check(true, 'they settle on swap, and their swap is applied')

    // Bring me more honours her number, whoever decides
    await page.click('#more')
    await page.waitForSelector('#nval')
    for (let i = 0; i < 3; i++) await page.click('[data-st="1"]')
    const want = +(await page.textContent('#nval'))
    await page.click('[data-h="make"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const req = (await page.evaluate(() => window.__reqs)).at(-1)
    check(req.plan[0].count === want && req.plan[0].chosen === true && req.decides === 'them', `Bring me more carries her number, marked hers (${req.plan[0].count} of ${want})`)
    // a new section, too
    await page.click('#rhead #back')
    await page.waitForFunction(() => document.querySelector('#ward').shadowRoot.querySelector('#room').hidden)
    await page.click('#addtab')
    await page.fill('#nsname', 'Garden')
    const top0 = +(await page.textContent('#ntn-top')), shoes0 = +(await page.textContent('#ntn-shoes'))
    await page.click('[data-tc="top"][data-d="1"]')
    await page.click('[data-tc="shoes"][data-d="1"]')
    await page.click('[data-tc="shoes"][data-d="1"]')
    await page.click('#nsgo')
    await page.waitForFunction(() => window.__reqs.some((r) => r.purpose === 'new-section'), null, { timeout: 10000 })
    const ns = (await page.evaluate(() => window.__reqs)).find((r) => r.purpose === 'new-section')
    check(ns.plan.every((x) => x.chosen) && ns.plan.find((x) => x.type === 'top').count === top0 + 1 && ns.plan.find((x) => x.type === 'shoes').count === shoes0 + 2, `a new section carries her numbers (${ns.plan.map((x) => x.type + ' ' + x.count).join(', ')})`)
    await page.close()
  }

  /* ---- the empty card, on a section with nothing in it ---- */
  {
    const page = await open(browser, base, errors, () => {
      let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { h = v; const l = v.load; v.load = async () => { const d = await l(); const w = d.people.Sam.wardrobes[0]; if (!w.sections.some((x) => x.name === 'Bare')) w.sections.push({ name: 'Bare', custom: true }); return d } } })
    })
    await page.click('[data-s="Bare"]')
    await page.waitForSelector('[data-fc]')
    await page.click('[data-fc="top"][data-d="1"]')
    await page.click('[data-fc="top"][data-d="1"]')
    for (let i = 0; i < 5; i++) await page.click('[data-fc="shoes"][data-d="-1"]')
    await page.click('#efill')
    await page.click('#pno')
    await page.waitForFunction(() => window.__reqs.some((r) => r.purpose === 'fill'), null, { timeout: 10000 })
    const fill = (await page.evaluate(() => window.__reqs)).find((r) => r.purpose === 'fill')
    check(fill.plan.find((x) => x.type === 'top').count === 12 && !fill.plan.some((x) => x.type === 'shoes') && fill.plan.every((x) => x.chosen), `filling an empty section carries her numbers (${fill.plan.map((x) => x.type + ' ' + x.count).join(', ')})`)
    await page.close()
  }

  /* ---- a host with its own chat window ---- */
  {
    const page = await open(browser, base, errors, () => {
      let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { h = v; v.talk = (args) => { window.__talk = args; return new Promise((ok) => { window.__settle = ok }) } } })
    })
    await page.click('.who button:nth-child(2)')
    await page.click('.slide.on')
    await page.waitForSelector('.pz')
    const n0 = await page.locator('.pz').count()
    await page.locator('.pz').first().click()
    await page.click('[data-a="q"]')
    const args = await page.evaluate(() => window.__talk)
    check(args && args.who === 'Rowan' && args.piece && args.piece.name && args.decides === 'them', 'Question this opens the host\'s chat window, for the right person and piece')
    check(await page.locator('#qtext').count() === 0, 'and not Folded\'s own box')
    check((await asks(page, 'question-piece')).length === 0, 'with no ask of Folded\'s own')
    await page.evaluate(() => window.__settle({ outcome: 'swap' }))
    await page.waitForFunction((n) => document.querySelector('#ward').shadowRoot.querySelectorAll('.pz').length === n - 1, n0, { timeout: 5000 })
    check(true, 'a swap settled there comes back and is applied')
    await page.close()
  }

  /* ---- a host's window hears each outcome, is told what Folded did, and the latest word wins ---- */
  {
    const page = await open(browser, base, errors, () => {
      let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { h = v; v.talk = (args, hear) => { window.__hear = hear; return new Promise((ok) => { window.__settle = ok }) } } })
    })
    await page.click('.who button:nth-child(2)')
    await page.click('.slide.on')
    await page.waitForSelector('.pz')
    const n0 = await page.locator('.pz').count()
    await page.locator('.pz').first().click()
    await page.click('[data-a="q"]')
    check(await page.evaluate(() => typeof window.__hear === 'function'), 'the host is handed a way to say each outcome')
    const swap1 = await page.evaluate(() => window.__hear('swap'))
    const keep1 = await page.evaluate(() => window.__hear('keep'))
    check(swap1.applied === true && /swapping/.test(swap1.text), `a swap is applied, and said (${swap1.text})`)
    check(keep1.applied === true && /stays after all/.test(keep1.text), `a keep straight after stops it going (${keep1.text})`)
    await page.waitForTimeout(2000)
    check(await page.locator('.pz').count() === n0, 'the latest word won: nothing went')
    await page.evaluate(() => window.__hear('swap'))
    await page.waitForFunction((n) => document.querySelector('#ward').shadowRoot.querySelectorAll('.pz').length === n - 1, n0, { timeout: 5000 })
    const late = await page.evaluate(() => window.__hear('keep'))
    check(late.applied === false && /isn't in the wardrobe any more/.test(late.text), `a word about a piece that's gone is plainly not applied (${late.text})`)
    await page.evaluate(() => window.__settle({ outcome: 'swap' }))
    await page.waitForTimeout(1800)
    check(await page.locator('.pz').count() === n0 - 1, 'and what the window resolves with afterwards isn\'t applied twice')
    await page.close()
  }

  /* ---- a found piece is repainted only beside itself, as a drawn one; a piece sent away mid-paint stays gone ---- */
  {
    const page = await open(browser, base, errors, () => {
      let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => { h = v; const load = v.load; v.load = async () => { const d = await load(); const w = d && d.people && d.people.Sam && d.people.Sam.wardrobes[0]; if (w && w.pieces[0]) { w.pieces[0].source = { kind: 'found', label: 'Northwool', shop: 'Northwool', url: 'https://example.com/p/found-one', price: '$80' }; window.__foundId = w.pieces[0].id } return d } } })
    })
    await page.click('.slide.on')
    await page.waitForSelector('.pz')
    const id = await page.evaluate(() => window.__foundId)
    const n0 = await page.locator('.pz').count()
    await page.locator(`.pz[data-id="${id}"]`).click()
    await page.waitForSelector('.tints [data-tint]')
    const fam = (await page.$$eval('.tints [data-tint]', (bs) => bs.map((b) => b.dataset.tint)))[0]
    await page.click(`.tints [data-tint="${fam}"]`)
    await page.click('[data-t="paint"]')
    check(await page.locator('[data-t="replace"]').count() === 0 && await page.locator('[data-t="both"]').count() === 1, 'a found piece: keep both only, never replace')
    check(/stays exactly as it was found/.test(await page.textContent('#tnow')) && /drawn version/.test(await page.textContent('#tnow')), 'and it says plainly the new one is a drawn version')
    await page.click('[data-t="both"]')
    await page.waitForFunction(() => /one from the shop stays too/.test(document.querySelector('#ward').shadowRoot.querySelector('#said').textContent), null, { timeout: 15000 })
    check(await page.locator('.pz').count() === n0 + 1, 'one more piece beside it')
    const saved = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 600)); return window.FoldedHost.load() })
    const pieces = saved.people.Sam.wardrobes[0].pieces
    const orig = pieces.find((p) => p.id === id)
    const drawn = pieces.find((p) => /A drawn version/.test(p.note || ''))
    check(orig && orig.source && orig.source.kind === 'found' && orig.source.url === 'https://example.com/p/found-one' && orig.source.price === '$80', 'the found piece keeps its shop, link and price')
    check(drawn && drawn.source === null && drawn.fam === fam, `the drawn version is drawn, in the new colour (${drawn && drawn.fam})`)
    // a drawn piece sent away while it's painting: the replacement isn't added
    const other = await page.locator('.pz').nth(2).getAttribute('data-id')
    await page.locator(`.pz[data-id="${other}"]`).click()
    const fam2 = (await page.$$eval('.tints [data-tint]', (bs) => bs.map((b) => b.dataset.tint)))[0]
    await page.click(`.tints [data-tint="${fam2}"]`)
    await page.click('[data-t="paint"]')
    await page.click('[data-t="replace"]')
    const n1 = await page.locator('.pz').count()
    await page.click('[data-a="no"]')
    await page.waitForTimeout(2500)
    check(await page.locator('.pz').count() === n1 - 1, 'sent away mid-paint: it stays gone, and no replacement turns up')
    const after = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 600)); return window.FoldedHost.load() })
    check(!after.people.Sam.wardrobes[0].pieces.some((p) => p.id === +other), 'nor in what\'s saved')
    await page.close()
  }

  /* ---- the questions, when they answer their own: she still says how many ---- */
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/index.html`)
    await page.waitForFunction(() => window.FoldedHost)
    await page.evaluate(spy)
    await page.waitForSelector('#people [data-n]')
    await page.click('#people [data-n="Rowan"]')
    const them = page.locator('[data-m="them"]')
    if (await them.count()) await them.click()
    await page.click('#fwd')
    await page.waitForSelector('[data-oc]', { timeout: 15000 })
    await page.click('[data-oc="top"][data-d="1"]')
    await page.click('[data-oc="top"][data-d="1"]')
    await page.click('#fwd')
    await page.waitForFunction(() => window.__reqs.some((r) => r.purpose === 'first'), null, { timeout: 10000 })
    const first = (await page.evaluate(() => window.__reqs)).find((r) => r.purpose === 'first')
    check(first.plan.find((x) => x.type === 'top').count === 12 && first.plan.every((x) => x.chosen), `their own answers: the first fill still carries her numbers (${first.plan.map((x) => x.type + ' ' + x.count).join(', ')})`)
    // v43: how far to go is on their summary too, and untouched it's Plain
    check(first.whimsy === 'plain', `untouched, their first fill asks for plain (got ${first.whimsy})`)
    await page.close()
  }
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/index.html`)
    await page.waitForFunction(() => window.FoldedHost)
    await page.evaluate(spy)
    await page.waitForSelector('#people [data-n]')
    await page.click('#people [data-n="Rowan"]')
    const them = page.locator('[data-m="them"]')
    if (await them.count()) await them.click()
    await page.click('#fwd')
    await page.waitForSelector('[data-owz]', { timeout: 15000 })
    check(await page.getAttribute('[data-owz="plain"]', 'aria-checked') === 'true', 'their summary shows How far to go, on Plain')
    await page.click('[data-owz="whimsical"]')
    await page.click('#fwd')
    await page.waitForFunction(() => window.__reqs.some((r) => r.purpose === 'first'), null, { timeout: 10000 })
    const first = (await page.evaluate(() => window.__reqs)).find((r) => r.purpose === 'first')
    check(first.whimsy === 'whimsical', `picked on their summary, the first fill asks for it (got ${first.whimsy})`)
    await page.close()
  }

  check(!errors.length, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await browser.close()
  server.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
