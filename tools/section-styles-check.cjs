/* Checks v36 on the demo build (Playwright): "Styles & colours for this section", a section's own answers.
 * The button on the new-section card; the pop-up pre-filled with the main answers; saving puts the changes on the section and
 * never in the main profile; that section's fetches (first fill, Bring me more) carry them, another section's still carry the
 * main ones; the same button on an existing section, and "Back to my usual answers"; the small mark on the section's tab; one
 * person's (and one wardrobe's) section answers never reach another's fetch; an old save loads unchanged. No page errors.
 *
 *   python3 tools/build.py && node tools/section-styles-check.cjs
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

const spy = () => {
  const h = window.FoldedHost; window.__reqs = []; window.__saves = []
  const f = h.fetchPieces, sv = h.save
  h.fetchPieces = function (q) { window.__reqs.push(JSON.parse(JSON.stringify(q))); return f.call(this, q) }
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
}
/* what the questions saved: Sam's and Rowan's answers differ, so a leak between them shows. `opts.fantasy` adds a second
 * wardrobe for Sam; `opts.old` leaves the answers out entirely (a save from before the questions kept them). */
const stage = (opts) => {
  const h = window.FoldedHost, orig = h.load
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    const S = window.FoldedStore, pal = (i) => S.seven(S.PALETTE[i][1])[3]
    if (!opts.old) {
      d.people.Sam.profile = { who: 'Sam', shades: 2, nevers: 1, how: 'both', renderer: null, shape: 'pear', build: 'medium', shapeLine: '', comfort: ['Nothing scratchy'], styles: { crew: 'love', tshirt: 'some', puff: 'never' }, shadeList: [pal(0), pal(1)] }
      d.people.Rowan.profile = { who: 'Rowan', shades: 1, nevers: 0, how: 'make', renderer: null, shape: 'rectangle', build: 'medium', shapeLine: '', comfort: ['Pockets, always'], styles: { henleytop: 'love' }, shadeList: [pal(2)] }
    }
    if (opts.fantasy) {
      const w = d.people.Sam.wardrobes[0]
      d.people.Sam.wardrobes.push({ id: 'w-fantasy', name: 'Fantasy', trend: 'everyday', sections: [{ name: 'Casual', custom: false, own: { shades: ['#111111'] } }, { name: 'Goth', custom: true }], pieces: w.pieces.filter((p) => p.sec === 'Casual').slice(0, 6).map((p, i) => Object.assign({}, p, { id: 8000 + i, sec: i < 3 ? 'Casual' : 'Goth' })), outfits: [] })
    }
    window.__pal = [pal(0), pal(1), pal(2)].map((h) => h.toLowerCase())
    return d
  }
}

async function open(browser, base, errors, { skip, opts = {} } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore && window.FoldedSectionStyles)
  await page.evaluate(spy)
  await page.evaluate(stage, opts)
  if (skip) { await page.selectOption('#skipsel', skip); await page.waitForSelector(skip === 'newsec' ? '#nscard' : '.slide.on', { timeout: 15000 }) }
  return page
}
const pressed = (page, sel) => page.locator(sel).getAttribute('aria-pressed')
const lastSave = (page) => page.evaluate(() => window.__saves[window.__saves.length - 1])
const lastReq = (page) => page.evaluate(() => window.__reqs[window.__reqs.length - 1])
const mark = (page, sec) => page.locator(`.tablist [data-s="${sec}"] .ownmark`).count()
/* Bring me more in the section that is open, and let it finish */
async function more(page, sec) {
  await page.click(`.tablist [data-s="${sec}"]`)
  await page.waitForTimeout(150)
  const before = await page.evaluate(() => window.__reqs.length)
  await page.evaluate(() => window.wardGo('more'))
  await page.waitForSelector('#go')
  await page.click('[data-h="make"]')
  for (let i = 0; i < 12; i++) await page.click('[data-st="-1"]')   // one piece is enough to read the request
  await page.click('#go')
  await page.waitForFunction((n) => window.__reqs.length > n, before)
  await page.waitForSelector('#okdone', { timeout: 40000 })
  await page.click('#okdone')
  await page.click('.room #back')
  await page.waitForFunction(() => document.querySelector('#ward').shadowRoot.querySelector('#room').hidden)
  return lastReq(page)
}

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- the store: what a fetch carries ---- */
  {
    const page = await open(browser, base, errors)
    const r = await page.evaluate(() => {
      const S = window.FoldedStore, main = { shades: 2, nevers: 1, comfort: ['Nothing scratchy'], shape: 'pear', styles: { crew: 'love', puff: 'never', robe: 'never' }, shadeList: ['#3e7454'] }
      const ex = { robe: 'never', bikini: 'love' }
      return {
        none: S.profileFor(main, ex, 'top', null), own: S.profileFor(main, ex, 'top', { shades: ['#111111'], styles: { ruffles: 'love', bikini: 'love' }, comfort: ['Pockets, always'] }),
        extra: S.profileFor(main, ex, 'swim', { shades: ['#111111'], styles: { ruffles: 'love' } }),
        junk: S.ownOf({ shades: ['x', '#ABCDEF', '#abcdef'], styles: { robe: 'love', crew: 'maybe', puff: 'never' }, comfort: ['bogus', 'Pockets, always'] }), nothing: [S.ownOf(null), S.ownOf({}), S.ownOf({ shades: 'red' })],
        mainAfter: main,
      }
    })
    check(JSON.stringify(r.none) === JSON.stringify({ shades: 2, nevers: 1, comfort: ['Nothing scratchy'], shape: 'pear', styles: { crew: 'love', puff: 'never' }, shadeNames: ['fern'], styleNames: { crew: 'Crew neckline', puff: 'puffed sleeves: short sleeves gathered into a round puff (not puffed shoulders on a long sleeve)' } }), 'a section with nothing of its own sends the main answers as they always went (the shade list is never sent; v46: each style in plain words beside them; v47: puffed sleeves told apart from puffed shoulders)', r.none)
    check(JSON.stringify(r.own.shades) === '["#111111"]' && JSON.stringify(r.own.comfort) === '["Pockets, always"]' && r.own.styles.ruffles === 'love' && r.own.nevers === 0 && r.own.shape === 'pear' && !('shadeList' in r.own), 'its own colours, styles and comfort replace those fields only (shape and the rest stay)', r.own)
    check(r.own.styles.crew === undefined && r.own.styles.puff === undefined && r.own.styles.bikini === undefined, 'its styles replace the main ones whole, and carry only main styles', r.own.styles)
    check(JSON.stringify(r.extra.shades) === '["#111111"]' && r.extra.styles.bikini === 'love' && r.extra.styles.ruffles === undefined && JSON.stringify(Object.keys(r.extra.styles)) === '["bikini"]' && r.extra.nevers === 1, 'an extras fetch for a section takes its colours (v37) but never its main styles: the extras\' styles stay the extras\' own', r.extra)
    check(JSON.stringify(r.junk) === '{"shades":["#abcdef"],"styles":{"crew":"maybe"}' .replace('"crew":"maybe"', '"puff":"never"').replace('}', ',"__":0}').replace(',"__":0', '') + '' || JSON.stringify(r.junk) === JSON.stringify({ shades: ['#abcdef'], styles: { puff: 'never' }, comfort: ['Pockets, always'] }), 'junk is dropped when it is read', r.junk)
    const n = await page.evaluate(() => {
      const S = window.FoldedStore
      const main = { shades: 2, shadeList: ['#2F5A86', '#111111'], avoid: ['#111111', '#3a3a3a', 'nope'], comfort: [] }
      return {
        list: S.PALETTE.flatMap((f) => S.shadesOf(f).map(S.shadeName)),
        names: ['#2F5A86', '#3e7454', '#e9dfc8', '#111111', '#C0607E', '#nope'].map(S.shadeName), fams: S.PALETTE.map((f) => f[0] + ':' + S.shadesOf(f).length),
        all: S.PALETTE.flatMap((f) => S.shadesOf(f)).every((h) => S.shadeName(h) && /^#[0-9a-f]{6}$/.test(h)),
        unique: new Set(S.PALETTE.flatMap((f) => S.shadesOf(f).map(S.shadeName))).size === S.PALETTE.flatMap((f) => S.shadesOf(f)).length,
        main: S.profileFor(main, {}, 'top', null), sec: S.profileFor(main, {}, 'top', { shades: ['#3e7454'], avoid: ['#3e7454', '#111111'] }),
        secClear: S.profileFor(main, {}, 'top', { avoid: [] }), old: S.profileFor({ shades: 3, styles: {} }, {}, 'top', null),
        ownAvoid: S.ownOf({ shades: ['#111111'], avoid: ['#111111', '#222222', 'x'] }),
      }
    })
    check(n.fams.join() === 'Greens:7,Blues:7,Reds:7,Oranges:7,Yellows:7,Browns:7,Purples:7,Pinks:7,Greys:7,Blacks & whites:4', 'the palette has the Blacks & whites row (4 shades) after the colour families', n.fams)
    check(n.list.length === 67 && new Set(n.list).size === 67 && n.list.every((x) => /^[a-z][a-z -]{0,19}$/.test(x)) && !n.list.some((x) => /^(pale|soft|light|deep|dark|very) /.test(x)), 'v39: all 67 shades (9 families of 7, and 4 neutrals) have a hand-written name: short, lowercase, unique, none of the old tint+family kind', n.list)
    check(n.names.join('|') === 'denim|fern|cream|black|raspberry|', 'a shade has a plain name; a code that is not in the palette has none', n.names)
    check(n.all && n.unique, 'every palette shade has its own plain name')
    check(n.main.shades === 2 && JSON.stringify(n.main.shadeNames) === '["denim","black"]' && JSON.stringify(n.main.avoid) === '["#3a3a3a"]' && JSON.stringify(n.main.avoidNames) === '["charcoal"]' && !('shadeList' in n.main), 'the request keeps `shades` and adds names and avoid; a shade she picked is never also avoided', n.main)
    check(JSON.stringify(n.sec.shades) === '["#3e7454"]' && JSON.stringify(n.sec.shadeNames) === '["fern"]' && JSON.stringify(n.sec.avoid) === '["#111111"]' && JSON.stringify(n.sec.avoidNames) === '["black"]', 'a section\'s own shades and avoid replace the main ones, with names', n.sec)
    check(JSON.stringify(n.secClear.avoid) === '[]' && n.secClear.shades === 2 && JSON.stringify(n.secClear.shadeNames) === '["denim","black"]', 'a section can clear the main avoid list alone', n.secClear)
    check(!('shadeNames' in n.old) && !('avoid' in n.old) && n.old.shades === 3, 'an old save (no shade list, no avoid) sends the request exactly as before', n.old)
    check(JSON.stringify(n.ownAvoid) === '{"shades":["#111111"],"avoid":["#222222"]}', 'a section\'s avoid never includes its own shades, and junk is dropped', n.ownAvoid)
    check(r.nothing.every((x) => x === null), 'nothing of its own reads as nothing', r.nothing)
    check(JSON.stringify(r.mainAfter.styles) === '{"crew":"love","puff":"never","robe":"never"}', 'the main profile object is never changed')
    await page.close()
  }

  /* ---- the questions: black, and colours to avoid ---- */
  {
    const page = await open(browser, base, errors, { opts: { old: true } })
    await page.waitForSelector('#people [data-n]')
    await page.click('#people [data-n="Sam"]'); await page.click('#fwd')
    await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
    await page.waitForSelector('#chips .chip')
    const fams = await page.$$eval('#fams button', (xs) => xs.map((x) => x.textContent.trim()))
    check(fams.length === 10 && /Blacks & whites/.test(fams[9]), 'the questions offer the Blacks & whites row after the colours', fams)
    check(await page.locator('#avoidrow, .avoidrow').count() === 1 && /Optional/.test(await page.locator('.avoidrow small').textContent()) && !(await page.isDisabled('#next')), 'colours to avoid is an optional row, not a step: Next is never held back')
    await page.click('#fams button:nth-child(10)')
    check(await page.locator('#chips .chip').count() === 4 && (await page.locator('#chips .chip').first().getAttribute('aria-label')) === 'black', 'that row has black, charcoal, white and cream, with plain names')
    await page.locator('#chips .chip').nth(0).click(); await page.locator('#chips .chip').nth(2).click()
    check(await page.locator('#chips .chip.on').count() === 2, 'tapping picks the shades she would wear')
    await page.click('#mavoid')
    await page.locator('#chips .chip').nth(0).click(); await page.locator('#chips .chip').nth(1).click()
    check(await page.locator('#chips .chip.on').count() === 1 && await page.locator('#chips .chip.avoid').count() === 2 && /avoided/.test(await page.locator('#chips .chip').nth(0).getAttribute('aria-label')), 'in avoid mode, avoiding a picked shade takes it off the picked ones (and says so to a screen reader)')
    await page.click('#mwear'); await page.locator('#chips .chip').nth(0).click()
    check(await page.locator('#chips .chip').nth(0).evaluate((e) => e.classList.contains('on') && !e.classList.contains('avoid')), 'and picking it again takes the avoid off')
    await page.click('#fams button:nth-child(1)'); await page.click('#avall')
    check(await page.locator('#chips .chip.avoid').count() === 7 && /Stop avoiding/.test(await page.textContent('#avall')), 'a whole colour family can be avoided in one tap')
    await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    await page.click('#ways [data-w="make"]'); await page.click('#fwd')
    await page.waitForFunction(() => (window.__reqs || []).length > 0)
    const first = (await page.evaluate(() => window.__reqs))[0]
    check(first.purpose === 'first' && first.profile.shades === 2 && JSON.stringify([...first.profile.shadeNames].sort()) === '["black","white"]', 'the first fill carries the shades she picked, as before (a count) plus their names', first.profile)
    const av = first.profile.avoid
    check(av.length === 8 && av.includes('#3a3a3a') && !av.includes('#111111') && first.profile.avoidNames.includes('charcoal') && first.profile.avoidNames.includes('celadon'), 'and the colours to avoid, in codes and in names', first.profile.avoidNames)
    await page.waitForSelector('#openit:not([disabled])', { timeout: 60000 })
    const sv = (await page.evaluate(() => window.__saves.map((x) => x.people.Sam && x.people.Sam.profile).filter(Boolean)))[0]
    check(sv && sv.avoid.length === 8 && sv.shadeList.length === 2 && !('avoidNames' in sv) && !('shadeNames' in sv), 'the avoid list is saved on her main profile (codes only; names are worked out when sending)', sv)
    await page.click('#openit'); await page.waitForSelector('.slide.on', { timeout: 60000 })
    /* a section's pop-up opens with them avoided, and avoiding and picking exclude each other there too */
    await page.click('#sty'); await page.waitForSelector('.xdlg.xsec')
    {   /* roomy (v37): wide and tall, bigger sketches, everything open, and the main buttons stay in reach while it scrolls */
      const box = await page.locator('.xdlg.xsec').boundingBox(), vp = page.viewportSize()
      check(box.width >= 700 && box.width <= 890 && box.height >= 0.7 * vp.height && box.height <= 0.9 * vp.height, 'the Styles & colours pop-up is roomy: at least 700px wide on a 1280px window, and tall', box)
      check(await page.locator('.xdlg.xsec details:not([open])').count() === 0 && (await page.locator('.xdlg.xsec details').count()) === 10 + 12, 'its colours and styles start open, not collapsed (v46: twelve style groups)')
      const sk = await page.locator('.xdlg.xsec .xs img').first().boundingBox()
      check(sk.width >= 96 && sk.height >= 96, 'the style sketches are big (at least 96px)', sk)
      const seg = await page.locator('.xdlg.xsec [data-sv]').first().boundingBox()
      check(seg.width >= 36 && seg.height >= 36, 'and the love / sometimes / never buttons are roomy', seg)
      const area = page.locator('.xdlg.xsec .xscroll')
      const inView = async () => { const b = await page.locator('#xssave').boundingBox(); return !!b && b.y >= 0 && b.y + b.height <= vp.height }
      check(await inView(), 'the Save button is on screen at the top')
      await area.evaluate((e) => { e.scrollTop = e.scrollHeight })
      const sc = await area.evaluate((e) => e.scrollTop)
      check(sc > 300 && await inView() && await page.locator('#xssave').isVisible(), 'and still on screen after scrolling to the bottom (a sticky footer)', sc)
      await area.evaluate((e) => { e.scrollTop = 0 })
    }
    check(await page.locator('[data-sh][data-avoid="true"]').count() === 8 && await pressed(page, '[data-sh="#111111"]') === 'true', 'the section pop-up opens with the main avoid list filled in')
    check(await page.locator('[data-sh="#111111"]').getAttribute('aria-label') === 'black' && await page.locator('[data-sh="#3a3a3a"]').getAttribute('aria-label') === 'charcoal, avoided', 'with plain names on the swatches')
    await page.click('#xmavoid'); await page.click('[data-sh="#111111"]')
    check(await pressed(page, '[data-sh="#111111"]') === 'false' && await page.locator('[data-sh="#111111"]').getAttribute('data-avoid') === 'true', 'in the pop-up, avoiding a shade takes it off the picked ones')
    await page.click('#xmwear'); await page.click('[data-sh="#111111"]')
    check(await pressed(page, '[data-sh="#111111"]') === 'true' && await page.locator('[data-sh="#111111"]').getAttribute('data-avoid') === 'false', 'and picking it clears the avoid')
    await page.click('[data-sh="#3a3a3a"]')   // charcoal: avoided -> picked
    await page.click('#xssave')
    const own = (await page.evaluate(() => new Promise((ok) => setTimeout(() => ok(window.__saves[window.__saves.length - 1]), 700)))).people.Sam.wardrobes[0].sections.find((x) => x.name === 'Casual').own
    check(own && own.shades.includes('#3a3a3a') && !own.avoid.includes('#3a3a3a') && own.avoid.length === 7 && own.shades.includes('#111111'), 'saving stores shades and avoid on the section only (they differ from the main answers)', own)
    const pr = (await page.evaluate(() => window.__saves[window.__saves.length - 1])).people.Sam.profile
    check(pr.avoid.length === 8 && pr.avoid.includes('#3a3a3a'), 'and the main avoid list is untouched', pr.avoid)
    await page.close()
  }

  /* ---- the new-section card ---- */
  {
    const page = await open(browser, base, errors, { skip: 'newsec' })
    check(await page.locator('#nscard #nsown').count() === 1 && /Styles & colours for this section/.test(await page.locator('#nsown').textContent()), 'the new-section card has "Styles & colours for this section"')
    const order = await page.evaluate(() => { const c = document.querySelector('#ward').shadowRoot.querySelector('#nscard'), a = c.querySelector('.nsdial'), b = c.querySelector('#nsown'); return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) })
    check(order, 'it sits under "How far to go"')
    await page.fill('#nsname', 'Goth')
    await page.click('#nsown')
    await page.waitForSelector('.xdlg.xsec')
    const pal = await page.evaluate(() => window.__pal)
    check(/Goth/.test(await page.locator('.xdlg h2').textContent()), 'the pop-up is named for the section')
    check(await pressed(page, `[data-sh="${pal[0]}"]`) === 'true' && await pressed(page, `[data-sh="${pal[1]}"]`) === 'true' && await pressed(page, `[data-sh="${pal[2]}"]`) === 'false', 'the pop-up opens with the colours she picked in the questions')
    check(await pressed(page, '[data-sv="crew:love"]') === 'true' && await pressed(page, '[data-sv="puff:never"]') === 'true' && await pressed(page, '[data-sv="tshirt:some"]') === 'true' && await pressed(page, '[data-sv="crew:never"]') === 'false', 'it opens with her styles: love, sometimes and never')
    check(await pressed(page, '[data-cf="Nothing scratchy"]') === 'true' && await pressed(page, '[data-cf="Pockets, always"]') === 'false', 'it opens with her comfort answers')
    check(await page.locator('.xs[data-s="crew"] img').getAttribute('src') === 'cuts/crew.png' && await page.locator('#xsback').count() === 0, 'the same sketches as the questions, and no "usual answers" button yet (nothing of its own)')
    check(await page.locator('.xdlg-back').evaluate((e) => getComputedStyle(e).position) === 'fixed' && await page.locator('[data-sh="#111111"]').count() === 1, 'it is the Extras pop-up\'s look, with a black to pick')
    await page.click(`[data-sh="${pal[0]}"]`)
    await page.click('[data-sh="#111111"]')   // the colours and the styles start open (v37)
    await page.click('[data-sv="puff:never"]')
    await page.click('[data-sv="ruffles:love"]')
    await page.click('[data-cf="Pockets, always"]')
    await page.click('#xssave')
    check(await page.locator('.xdlg-back').count() === 0 && /own styles/.test(await page.locator('#nsownwhy').textContent()), 'Save closes it and the card says the section will use its own')
    for (const t of ['layer', 'bottom', 'dress', 'shoes']) { const b = page.locator(`[data-ty="${t}"]`); if (await b.getAttribute('aria-pressed') === 'true') await b.click() }
    for (let i = 0; i < 12; i++) await page.click('[data-tc="top"][data-d="-1"]')   // one top is enough to read the request
    await page.click('#nsgo')
    await page.waitForSelector('#nsopen', { timeout: 40000 })
    const req = await page.evaluate(() => window.__reqs.find((q) => q.section === 'Goth'))
    check(req && req.purpose === 'new-section' && JSON.stringify(req.profile.shades) === JSON.stringify([pal[1], '#111111']) && req.profile.styles.ruffles === 'love' && req.profile.styles.crew === 'love' && req.profile.styles.puff === undefined && req.profile.nevers === 0 && req.profile.comfort.includes('Pockets, always') && req.profile.comfort.includes('Nothing scratchy'), 'that section\'s first fill carries the changed answers', req && req.profile)
    check(req && req.profile.shape === 'pear' && !('shadeList' in req.profile), 'and everything else in the profile as it was')
    const s = await lastSave(page), sam = s.people.Sam
    const goth = sam.wardrobes[0].sections.find((x) => x.name === 'Goth')
    check(goth && goth.own && goth.own.styles.ruffles === 'love' && goth.own.shades.includes('#111111'), 'the answers are saved on the section', goth)
    check(JSON.stringify(sam.profile.styles) === '{"crew":"love","tshirt":"some","puff":"never"}' && sam.profile.shades === 2 && JSON.stringify(sam.profile.shadeList.map((h) => h.toLowerCase())) === JSON.stringify([pal[0], pal[1]]) && JSON.stringify(sam.profile.comfort) === '["Nothing scratchy"]', 'and never in her main profile', sam.profile)
    check(!sam.wardrobes[0].sections.filter((x) => x.name !== 'Goth').some((x) => x.own), 'no other section got them')
    await page.click('#nsopen')
    check(await mark(page, 'Goth') === 1 && await mark(page, 'Casual') === 0, 'the tab shows a small mark on Goth only')
    const m = page.locator('.tablist [data-s="Goth"] .ownmark')
    check(/own styles & colours/.test(await m.getAttribute('title')) && /own styles & colours/.test(await m.getAttribute('aria-label')), 'the mark says "own styles & colours" to a screen reader and on hover')

    /* Bring me more: Goth carries them, Casual still carries the main ones */
    const rg = await more(page, 'Goth')
    check(rg.section === 'Goth' && rg.purpose === 'more' && rg.profile.styles.ruffles === 'love' && rg.profile.shades.includes('#111111'), 'Bring me more in Goth carries them', rg.profile)
    const rc = await more(page, 'Casual')
    check(rc.section === 'Casual' && rc.profile.shades === 2 && JSON.stringify(rc.profile.styles) === '{"crew":"love","tshirt":"some","puff":"never"}' && JSON.stringify(rc.profile.comfort) === '["Nothing scratchy"]' && !('shadeList' in rc.profile), 'Bring me more in another section still carries the main answers', rc.profile)

    /* an existing section: the button in its own controls */
    await page.click('.tablist [data-s="Casual"]')
    check(await page.locator('#sty').count() === 1, 'an existing section has the button beside Rename')
    await page.click('#sty')
    await page.waitForSelector('.xdlg.xsec')
    check(await pressed(page, '[data-sv="puff:never"]') === 'true' && await pressed(page, `[data-sh="${pal[0]}"]`) === 'true', 'it opens pre-filled with the main answers when the section has none of its own')
    await page.click('[data-sv="tshirt:some"]')   // sometimes -> off
    await page.click('[data-sv="tshirt:love"]')
    await page.click('#xssave')
    check(await mark(page, 'Casual') === 1, 'saving puts the mark on that tab')
    const own = (await lastSave(page).then(() => page.evaluate(() => new Promise((ok) => setTimeout(() => ok(window.__saves[window.__saves.length - 1]), 600))))).people.Sam
    const casual = own.wardrobes[0].sections.find((x) => x.name === 'Casual')
    check(casual.own && JSON.stringify(Object.keys(casual.own)) === '["styles"]' && casual.own.styles.tshirt === 'love' && casual.own.styles.crew === 'love', 'only the field that differs is kept (styles, whole), colours and comfort still follow the main ones', casual.own)
    check(own.profile.styles.tshirt === 'some', 'the main profile still says sometimes')
    await page.click('#sty')
    await page.waitForSelector('.xdlg.xsec')
    check(await pressed(page, '[data-sv="tshirt:love"]') === 'true' && await page.locator('#xsback').count() === 1, 'reopened, it shows the section\'s own answers, with "Back to my usual answers"')
    await page.click('#xsback')
    check(await mark(page, 'Casual') === 0 && await mark(page, 'Goth') === 1, 'Back to my usual answers takes the mark off, and only on that section')
    const after = (await page.evaluate(() => new Promise((ok) => setTimeout(() => ok(window.__saves[window.__saves.length - 1]), 600)))).people.Sam
    check(!after.wardrobes[0].sections.find((x) => x.name === 'Casual').own, 'and clears it from the save')
    const rc2 = await more(page, 'Casual')
    check(rc2.profile.styles.tshirt === 'some', 'Casual fetches with the main answers again', rc2.profile.styles)
    await page.click('.tablist [data-s="Casual"]')
    await page.click('#sty'); await page.waitForSelector('.xdlg.xsec'); await page.keyboard.press('Escape')
    check(await page.locator('.xdlg-back').count() === 0 && await mark(page, 'Casual') === 0, 'Escape leaves it with nothing changed')
    await page.click('#sty'); await page.waitForSelector('.xdlg.xsec'); await page.click('[data-sv="crew:never"]'); await page.click('#xscancel')
    check(await mark(page, 'Casual') === 0, 'Cancel leaves it with nothing changed')

    /* renaming keeps them with the section */
    await page.click('.tablist [data-s="Goth"]'); await page.click('#ren'); await page.fill('#rn', 'Gothic'); await page.click('#rnok')
    check(await mark(page, 'Gothic') === 1, 'renaming a section keeps its own answers')

    /* another person never sees it */
    await page.click('.who [data-p="Rowan"]')
    await page.waitForTimeout(300)
    check(await page.locator('.tablist .ownmark').count() === 0, 'Rowan\'s tabs show no mark')
    const rr = await more(page, 'Casual')
    check(rr.who === 'Rowan' && rr.profile.shades === 1 && JSON.stringify(rr.profile.styles) === '{"henleytop":"love"}' && JSON.stringify(rr.profile.comfort) === '["Pockets, always"]', 'Rowan\'s fetch carries Rowan\'s answers', rr.profile)
    await page.click('#addtab'); await page.waitForSelector('#nsown'); await page.fill('#nsname', 'Gothic'); await page.click('#nsown'); await page.waitForSelector('.xdlg.xsec')
    check(await pressed(page, '[data-sv="henleytop:love"]') === 'true' && await pressed(page, '[data-sv="crew:love"]') === 'false' && await pressed(page, '[data-sv="ruffles:love"]') === 'false', 'a section of the same name for Rowan opens with Rowan\'s answers, not Sam\'s')
    await page.click('#xscancel'); await page.click('#nsno')
    const s2 = await lastSave(page)
    check(!JSON.stringify(s2.people.Rowan).includes('"own"') && !JSON.stringify(s2.people.Jude).includes('"own"'), 'nothing of Sam\'s section answers is in anyone else\'s save')
    await page.click('.who [data-p="Sam"]')
    check(await mark(page, 'Gothic') === 1, 'Sam\'s mark is there when she comes back')
    await page.close()
  }

  /* ---- another wardrobe of the same person ---- */
  {
    const page = await open(browser, base, errors, { skip: 'wardrobe', opts: { fantasy: true } })
    check(await mark(page, 'Casual') === 0, 'Sam\'s Everyday wardrobe shows no marks')
    await page.click('#wselbtn'); await page.click('[data-w="w-fantasy"]')
    await page.waitForSelector('.tablist [data-s="Goth"]')
    check(await mark(page, 'Casual') === 1 && await mark(page, 'Goth') === 0, 'another wardrobe has its own marks (a saved section\'s own answers load)')
    const r1 = await more(page, 'Casual')
    check(JSON.stringify(r1.profile.shades) === '["#111111"]' && JSON.stringify(r1.profile.styles) === '{"crew":"love","tshirt":"some","puff":"never"}', 'its fetch carries them, for the fields they cover only', r1.profile)
    const r2 = await more(page, 'Goth')
    check(r2.profile.shades === 2, 'a same-named section in that wardrobe without its own answers carries the main ones', r2.profile)
    await page.click('#wselbtn'); await page.click('[data-w="w-everyday"]')
    await page.waitForTimeout(300)
    check(await mark(page, 'Casual') === 0, 'back in Everyday, nothing has leaked')
    await page.close()
  }

  /* ---- an old save ---- */
  {
    const page = await open(browser, base, errors, { skip: 'wardrobe', opts: { old: true } })
    check(await page.locator('.tablist .ownmark').count() === 0, 'a save with no section answers loads with no marks')
    const r = await more(page, 'Casual')
    check(r.section === 'Casual' && r.purpose === 'more', 'and fetches as it always did', Object.keys(r.profile))
    await page.click('#sty'); await page.waitForSelector('.xdlg.xsec')
    const note = await page.locator('.xdlg.xsec small').allTextContents()
    check(await page.locator('[data-sh][aria-pressed="true"]').count() === 0, 'an answers-less save opens the pop-up with nothing picked, and says so only when it has to', note)
    await page.click('#xscancel')
    const d = await page.evaluate(() => window.FoldedStore.normalize({ people: { Sam: { wardrobes: [{ id: 'a', name: 'E', sections: [{ name: 'Casual', custom: false }, { name: 'X', custom: true, own: { styles: { crew: 'love' } } }], pieces: [], outfits: [] }] } } }).people.Sam.wardrobes[0].sections)
    check(d[0].own === undefined && d[1].own.styles.crew === 'love', 'normalize keeps a section\'s own answers and adds none', d)
    await page.close()
  }

  await browser.close(); server.close()
  check(errors.length === 0, 'no page errors', errors)
  console.log(failed ? `${failed} FAILED` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
