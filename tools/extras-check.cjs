/* Checks v34 and v35 on the demo build (Playwright): "Bottoms & skirts", dresses & one-pieces (in the questions, the first fill and
 * outfits, where a dress stands in for a top and a bottom), and the optional Extras (accessories, sleep & lounge, swim,
 * underwear & lingerie): none of them in the questions (v35); blank, optional cards after Shoes once the first fill is done, a
 * card opening the pop-up for that one kind (how, how many, the whimsy dial, styles), lingerie an ordinary card before Sleep & lounge (v40: no "Show more") and never
 * preselected, a filled kind's card replaced by its real section, the wardrobe-menu route, sections that land, accessories
 * at the end of a stack (and never covering a "with a layer" piece), and old saves loading unchanged. No page errors.
 *
 *   python3 tools/build.py && node tools/extras-check.cjs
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
/* Sam's wardrobe with a dress, a sheer tank (only with a layer) and a bag added, and an outfit saved before v34 */
const stage = () => {
  const h = window.FoldedHost, orig = h.load
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    const w = d.people.Sam.wardrobes[0], sec = w.sections[0].name
    const base = w.pieces.find((p) => p.sec === sec && p.type === 'top')
    const of = (t) => w.pieces.find((p) => p.sec === sec && p.type === t)
    w.pieces.push(
      Object.assign({}, base, { id: 9001, name: 'Sheer tank', withLayer: true, isNew: false, sec }),
      Object.assign({}, base, { id: 9003, type: 'dress', name: 'Linen wrap dress', withLayer: false, isNew: false, sec }),
      Object.assign({}, base, { id: 9004, type: 'accessory', name: 'Canvas tote', withLayer: false, isNew: false, sec }),
    )
    w.outfits = [{ id: 9100, name: 'Old plain', note: '', sec, by: 'you', parts: { top: of('top').id, shoes: of('shoes').id, bottom: of('bottom').id } }]
    window.__ids = { shoes: of('shoes').id, sec }
    return d
  }
}

async function open(browser, base, errors, { skip, withStage, pre } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake && window.FoldedStore && window.FoldedExtras)
  await page.evaluate(spy)
  if (withStage) await page.evaluate(stage)
  if (pre) await page.evaluate(pre)
  if (skip) { await page.selectOption('#skipsel', skip); await page.waitForSelector('.slide.on', { timeout: 15000 }) }
  return page
}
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

const cardTitles = (page) => page.$$eval('.slide', (xs) => xs.map((x) => (x.querySelector('h2') || x.querySelector('.xname')).firstChild.textContent))
/* walk the carousel to a kind's blank card (the arrows, as a person would) */
async function toCard(page, kind) {
  // forward first, then back: since v40 a card can sit before the slide a fill lands on (underwear & lingerie before sleep)
  for (const dir of ['#car #next', '#car #prev'])
    for (let i = 0; i < 12 && !(await page.locator(`.slide.on .xcard[data-xk="${kind}"]`).count()) && await page.locator(dir).isEnabled(); i++) { await page.click(dir); await page.waitForTimeout(80) }
  await page.waitForSelector(`.slide.on .xcard[data-xk="${kind}"]`)
}

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- the words and the store ---- */
  {
    const page = await open(browser, base, errors)
    const r = await page.evaluate(() => {
      const M = window.FoldedMake, S = window.FoldedStore
      const pr = (type) => M.makePrompt({ type, name: 'x', colour: 'tan' }, {}).prompt
      return {
        bottom: pr('bottom'), dress: pr('dress'), top: pr('top'), acc: pr('accessory'), under: pr('under'), sleep: pr('sleep'), swim: pr('swim'),
        main: S.MAIN.map((k) => k[0] + ':' + k[1] + ':' + k[2]), extras: S.EXTRAS.map((k) => k.key + (k.hidden ? '*' : '')),
        everyStyleHasASketch: S.EXTRAS.flatMap((k) => k.styles.map((s) => s[0])),
        old: S.capsOf('10,5,10,5'), oldObj: S.capsOf({ top: 7, layer: 2, bottom: 9, shoes: 4 }), keyed: S.capsOf('top:3,dress:0,shoes:2'), bad: S.capsOf({ top: 'x', dress: 99 }),
        ex: S.extrasOf({ accessory: { on: true, how: 'nope', n: 99, whimsy: 'wild' }, swim: { on: false }, bogus: { on: true }, under: { on: true, how: 'both', n: 2, whimsy: 'extra', queued: true } }),
        outfit: S.outfitOf({ id: 1, parts: { accessory: 6, top: 2, dress: 5, shoes: 1 } }).stack,
        mixed: (() => { const n = S.normalize({ people: { Sam: { profile: { styles: { puff: 'never', robe: 'never', bikini: 'love', square: 'love' } }, extrasStyles: { tote: 'some' }, wardrobes: [] } } }).people.Sam; return { main: n.profile.styles, extras: n.extrasStyles } })(),
        forKind: [S.stylesFor({ puff: 'never', robe: 'never' }, { robe: 'never', bikini: 'love' }, 'top'), S.stylesFor({ puff: 'never' }, { robe: 'never', bikini: 'love' }, 'swim'), S.stylesFor({}, { robe: 'never' }, 'any')],
        kind: [S.kindOf('dress'), S.kindOf('nonsense'), S.kindOf(undefined, 'top'), S.isExtra('swim'), S.isExtra('dress'), S.inOutfit('accessory'), S.inOutfit('under'), S.inOutfit('swim'), S.inOutfit('sleep')],
      }
    })
    check(/skirt/.test(r.bottom) && /whole as one garment|dress, jumpsuit/.test(r.dress), 'the painter is told skirts are bottoms, and a dress is drawn whole')
    check(/one-piece garment, exactly the kind its name says/.test(r.dress) && !/jumpsuit|playsuit|overalls/.test(r.dress) && /one garment/.test(r.dress) && /seen from directly above/.test(r.dress), 'a one-piece is drawn whole, flat lay, same rules, and names no alternatives (v45: a long dress came out as overalls)')
    check(/flat-lay/.test(r.acc) && /on its own/.test(r.acc) && /never worn, held or modelled/.test(r.acc) && /No people, no mannequin/.test(r.acc), 'an accessory is drawn on its own, flat lay, never worn')
    check(/never shown on a body/.test(r.under) && /No people, no mannequin/.test(r.under) && /plain product shot/.test(r.under), 'underwear is a plain flat-lay product shot, never on a body')
    {   // v38: the lingerie styles, each with its sketch, and set / robe wording keeps the flat-lay rule
      const want = ['lingset', 'corset', 'babydoll', 'chemise', 'suspender', 'teddy', 'robeset', 'stockings', 'camiset', 'longlinebra', 'strappy', 'garter'], names = ['Lingerie set', 'Corset / bustier', 'Babydoll', 'Chemise', 'Suspender belt', 'Teddy', 'Robe & set', 'Stockings / thigh-highs', 'Cami & shorts set', 'Longline bra', 'Strappy set', 'Garter']
      const u = await page.evaluate(() => { const k = window.FoldedStore.EXTRAS.find((x) => x.key === 'under'); return { styles: k.styles, hidden: k.hidden, sets: ['Lingerie set', 'Robe & set', 'Corset'].map((n) => window.FoldedMake.makePrompt({ type: 'under', name: n, colour: 'black', details: n === 'Corset' ? '' : 'a matching set' }, {}).prompt) } })
      check(want.every((w, i) => u.styles.some((s) => s[0] === w && s[1] === names[i])), 'the new lingerie styles are offered, each named', u.styles.map((s) => s[0]))
      check(!u.hidden, 'underwear & lingerie is an ordinary optional card (v40: not hidden)')
      check(u.sets.every((p) => /never shown on a body, a mannequin or a bust/.test(p) && /No people, no mannequin/.test(p) && /plain product shot/.test(p) && /directly above/.test(p) && /seventy percent of the frame/.test(p)), 'prompts for the sets keep the flat-lay rule and the cutter\'s staging')
      check(/beside the others/.test(u.sets[0]) && /beside the others/.test(u.sets[1]) && !/beside the others/.test(u.sets[2]), 'a set or robe & set is laid out together; a single piece is not nudged')
    }
    check(/chroma-key|keying colour|plain, flat, even/.test(r.acc) && /keying colour|plain, flat, even/.test(r.under), 'the keying background is unchanged for the new kinds')
    check(r.top === (await page.evaluate(() => window.FoldedMake.makePrompt({ type: 'top', name: 'x', colour: 'tan' }, {}).prompt)) && /garment/.test(r.top), 'a top is worded as before')
    check(JSON.stringify(r.main) === '["top:Tops:10","layer:Layers:5","bottom:Bottoms & skirts:10","dress:Dresses & one-pieces:5","shoes:Shoes:5"]', 'the main kinds, with their usual numbers', r.main)
    check(JSON.stringify(r.extras) === '["accessory","under","sleep","swim"]', 'the extras, with underwear & lingerie just before sleep & lounge, not hidden (v40)', r.extras)
    check(JSON.stringify(r.old) === '{"top":10,"layer":5,"bottom":10,"dress":5,"shoes":5}' && JSON.stringify(r.oldObj) === '{"top":7,"layer":2,"bottom":9,"dress":5,"shoes":4}', 'old caps (four numbers, or four keys) load unchanged, dresses at their usual number', [r.old, r.oldObj])
    check(r.keyed.dress === 0 && r.keyed.top === 3 && r.bad.top === 10 && r.bad.dress === 5, 'dresses can be left at 0; nonsense is ignored', [r.keyed, r.bad])
    check(JSON.stringify(r.ex) === '{"accessory":{"on":true,"how":"make","n":5,"whimsy":"plain"},"under":{"on":true,"how":"both","n":2,"whimsy":"extra","queued":true}}', 'extras are read as offered only: a way, a count, a dial', r.ex)
    check(JSON.stringify(r.outfit) === '[1,5,2,6]', 'an old outfit reads into shoes, bottom, dress, top, layer, accessory order', r.outfit)
    check(JSON.stringify(r.kind) === '["dress","top","top",true,false,true,false,false,false]', 'kinds: unknown is a top; only main kinds and accessories go in outfits', r.kind)
    check(JSON.stringify(r.mixed) === '{"main":{"puff":"never","square":"love"},"extras":{"robe":"never","bikini":"love","tote":"some"}}', 'an older save with extras styles mixed in is pulled apart on load', r.mixed)
    check(JSON.stringify(r.forKind) === '[{"puff":"never"},{"bikini":"love"},{}]', 'a fetch sees the main styles, or only its own extra\'s', r.forKind)
    check(new Set(r.everyStyleHasASketch).size === 68, 'sixty-eight extras styles, each its own (v49: nine more accessories)')
    for (const k of r.everyStyleHasASketch) { const ok = await page.evaluate((x) => fetch(`cuts/${x}.png`).then((r) => r.ok), k); if (!ok) check(false, `a sketch for ${k}`) }
    check(true, 'every extras style has its sketch in app/cuts')
    await page.close()
  }

  /* ---- the questions: bottoms & skirts, dresses, and the optional Extras ---- */
  {
    const page = await open(browser, base, errors)
    await toFetching(page)
    await page.click('#ways [data-w="both"]')
    const labels = await page.$$eval('.caps .cap b', (xs) => xs.map((x) => x.textContent))
    check(JSON.stringify(labels) === '["Tops","Layers","Bottoms & skirts","Dresses & one-pieces","Shoes"]', 'the questions: five kinds, bottoms labelled "Bottoms & skirts", dresses with their own count', labels)
    check(await page.textContent('#cap-dress') === '5', 'dresses start at five, like the others')
    await page.click('[data-c="dress"][data-d="-1"]'); await page.click('[data-c="dress"][data-d="-1"]')
    check(await page.textContent('#cap-dress') === '3', 'and have their own − and +')
    check(await page.locator('.xdlg').count() === 0, 'the Extras pop-up is not in the way until she asks')
    check(!(await page.isDisabled('#next')), 'the questions are ready to go without touching Extras')
    check(await page.locator('#xopen, #xsum, .xtras').count() === 0 && !/extras/i.test(await page.textContent('#room')), 'the questions have no Extras: no button, no summary, nothing about them')
    await page.click('#fwd')
    await page.waitForFunction(() => (window.__reqs || []).length > 0)
    const first = (await page.evaluate(() => window.__reqs))[0]
    check(first.purpose === 'first' && JSON.stringify(first.plan.map((p) => p.type)) === '["top","layer","bottom","dress","shoes"]' && first.plan.find((p) => p.type === 'dress').count === 3, 'the first fill is clothes only, dresses included at her number', first.plan)
    check(first.plan.every((p) => p.chosen === true), 'every number is hers (chosen)')
    check(await page.evaluate(() => !document.getElementById('ward').shadowRoot), 'during the first fill the wardrobe (and so any Extras card) is not there yet')
    await page.waitForSelector('#openit:not([disabled])', { timeout: 60000 })
    await page.click('#openit')
    await page.waitForSelector('.slide.on', { timeout: 60000 })
    await page.waitForTimeout(600)
    let titles = await cardTitles(page)
    check(JSON.stringify(titles.slice(-9)) === '["Tops","Layers","Bottoms & skirts","Dresses & one-pieces","Shoes","Accessories","Underwear & lingerie","Sleep & lounge","Swim"]', 'once the first fill is done, the cards come after Shoes, in order', titles)
    check(await page.locator('.slide.xph').count() === 4 && await page.locator('[data-xk="under"]').count() === 1, 'four blank cards, underwear & lingerie among them (v40)')
    await toCard(page, 'accessory')
    const card = page.locator('.slide.on .xcard')
    check(await card.evaluate((e) => e.tagName) === 'BUTTON' && /Accessories for Casual, optional\. Bags, belts/.test(await card.getAttribute('aria-label')), 'a card is a real button with a sensible label, naming its section', await card.getAttribute('aria-label'))
    check(/Optional/.test(await card.textContent()) && /Bags, belts, hats, scarves, jewellery/.test(await card.textContent()) && /Accessories/.test(await card.textContent()), 'the card says its name, what it is for, and "Optional"')
    check((await page.locator('.slide.xph').first().evaluate((e) => getComputedStyle(e).borderStyle)) === 'dashed' && (await page.locator('.slide.xph img').count()) === 0, 'a card is a dashed, empty placeholder')
    check(await page.locator('.xdlg').count() === 0, 'the Extras pop-up is not in the way until she presses a card')
    await card.click()
    await page.waitForSelector('.xdlg')
    check(/Accessories for Casual/.test(await page.textContent('.xdlg h2')) && !(await page.locator('.xdlg [data-k]').count()) && !(await page.locator('.xdlg [data-more]').count()), 'the card opens the pop-up for that one kind in that section: no chooser, no Show more', await page.textContent('.xdlg h2'))
    check(await page.locator('.xdlg .xopts').count() === 1 && await page.getAttribute('.xdlg [data-h="accessory:make"]', 'aria-checked') === 'true' && await page.locator('.xdlg [data-h="accessory:find"]').count() === 1 && await page.textContent('.xdlg .xstep b') === '5', 'its How (make, find), How many (five) and How far to go are there, preselected')
    {   /* roomy (v37): wide and tall, the styles open with big sketches, and the main buttons stay in reach while it scrolls */
      const box = await page.locator('.xdlg').boundingBox()
      check(box.width >= 700 && box.width <= 890 && box.height >= 0.7 * 900 && box.height <= 0.9 * 900, 'the Extras pop-up is roomy: at least 700px wide on a 1280px window, and tall', box)
      check(await page.locator('.xdlg details').count() === 0 && await page.locator('.xdlg .xs').first().isVisible(), 'the styles are open, not behind a fold')
      const sk = await page.locator('.xdlg .xs img').first().boundingBox(), seg = await page.locator('.xdlg [data-sv]').first().boundingBox()
      check(sk.width >= 96 && sk.height >= 96 && seg.width >= 36 && seg.height >= 36, 'the sketches are big and the love / sometimes / never buttons roomy', [sk, seg])
      const area = page.locator('.xdlg .xscroll')
      const inView = async () => { const b = await page.locator('#xgo').boundingBox(); return !!b && b.y >= 0 && b.y + b.height <= 900 }
      check(await inView(), 'the main button is on screen at the top')
      await area.evaluate((e) => { e.scrollTop = e.scrollHeight })
      check((await area.evaluate((e) => e.scrollTop)) > 300 && await inView() && await page.locator('#xskip').isVisible(), 'and its buttons are still on screen after scrolling to the bottom (a sticky footer)')
      await area.evaluate((e) => { e.scrollTop = 0 })
      await page.setViewportSize({ width: 390, height: 780 })
      const sm = await page.locator('.xdlg').boundingBox()
      check(sm.width >= 390 - 18 && sm.height >= 780 - 20, 'on a phone it is near full screen', sm)
      await page.setViewportSize({ width: 1280, height: 900 })
    }
    await page.click('.xdlg [data-h="accessory:find"]')
    await page.click('.xdlg [data-d="accessory:1"]'); await page.click('.xdlg [data-d="accessory:1"]')
    await page.click('.xdlg [data-w="accessory:extra"]')
    await page.click('.xdlg [data-sv="tote:love"]'); await page.click('.xdlg [data-sv="beanie:never"]')
    check(await page.getAttribute('.xdlg [data-s="tote"]', 'data-v') === 'love' && await page.getAttribute('.xdlg [data-s="beanie"]', 'data-v') === 'never', 'styles take love / sometimes / never like the main ones')
    check(await page.locator('.xdlg .xs img').count() === 29 && (await page.$$eval('.xdlg .xs img', (xs) => xs.every((x) => x.complete && x.naturalWidth === 220))), 'accessories offer twenty-nine styles (v49: nine more), each with its 220 pixel sketch')
    check(/Bring them/.test(await page.textContent('#xgo')), 'its button brings them')
    await page.click('#xgo')
    await page.waitForSelector('#nsopen', { timeout: 60000 })
    // the extras came into the section they were asked for
    const reqs = await page.evaluate(() => window.__reqs)
    const ex = reqs.find((q) => q.plan.some((p) => p.type === 'accessory'))
    check(ex && ex.plan.length === 1 && ex.plan[0].count === 7 && ex.plan[0].chosen === true && ex.how === 'find' && ex.whimsy === 'extra' && ex.section === 'Casual' && ex.extras === 'accessory', 'the extras request: its kind, her count, how, the dial, the section it is for, and extras: kind', ex && { plan: ex.plan, how: ex.how, whimsy: ex.whimsy, section: ex.section, extras: ex.extras })
    check(ex && ex.purpose === 'more' && !('level' in ex) && !('needs' in ex) && ex.wardrobe === 'Everyday', 'a section with none stored sends no level or needs (left out), otherwise an ordinary request for a section', ex && { purpose: ex.purpose, level: ex.level, needs: ex.needs })
    check(ex && JSON.stringify(ex.profile.styles) === '{"tote":"love","beanie":"never"}', 'an extras fetch sees only that kind\'s styles (and none of the main ones)', ex && ex.profile.styles)
    check(first.profile && !Object.keys(first.profile.styles || {}).some((k) => ['tote', 'beanie'].includes(k)), 'the first fill (clothes) sees none of the extras styles', first.profile && first.profile.styles)
    check(first.profile.nevers === 0, 'and her "N nevers" count does not include an extras never', first.profile.nevers)
    check(ex && ex.where && ex.place && ex.place.country === 'Australia', 'finding carries where and place, as everywhere else')
    await page.click('#nsopen')
    await page.waitForSelector('.slide.on')
    check(/Accessories/.test(await page.textContent('.slide.on h2')) && await page.locator('.tablist [data-s="Accessories"]').count() === 0, 'it opens on the new Accessories slide in the same section, and no section of its own appears')
    const saved = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); return window.__saves[window.__saves.length - 1] })
    const w = saved.people.Sam.wardrobes[0]
    const acc = w.pieces.filter((p) => p.type === 'accessory')
    check(acc.length === 7 && acc.every((p) => p.sec === 'Casual'), `seven accessories landed in Casual (${acc.length})`)
    check(!w.sections.some((s) => s.extra || s.name === 'Accessories'), 'no section is made for them, and none is marked as an extra', w.sections.map((s) => s.name))
    const cas = w.sections.find((s) => s.name === 'Casual')
    check(cas.extras && cas.extras.accessory && cas.extras.accessory.n === 7 && cas.extras.accessory.how === 'find' && cas.extrasStyles && cas.extrasStyles.tote === 'love', 'what she chose is kept on the section', cas)
    const e = saved.people.Sam.extras
    check(!e || !e.accessory, 'and nothing is written to the person-level copy shared by all their wardrobes (v40)', e)
    check(!w.pieces.some((p) => ['sleep', 'swim', 'under'].includes(p.type)), 'nothing else came: only what she chose')
    check(!saved.people.Sam.extrasStyles, 'and her extras styles stay on the section, never on the person (v40)', saved.people.Sam.extrasStyles)
    check(saved.people.Sam.profile && !('tote' in (saved.people.Sam.profile.styles || {})) && !('beanie' in (saved.people.Sam.profile.styles || {})), 'and never inside the main styles', saved.people.Sam.profile && saved.people.Sam.profile.styles)
    // the section's carousel: the real Accessories slide stands in the blank card's place, after Shoes
    titles = await cardTitles(page)
    check(JSON.stringify(titles.slice(-5)) === '["Shoes","Accessories","Underwear & lingerie","Sleep & lounge","Swim"]' && await page.locator('.slide.xph').count() === 3 && !(await page.locator('[data-xk="accessory"]').count()), 'a filled kind\'s blank card is gone: its real slide stands in its place after Shoes', titles)
    check(await page.locator('.slide[data-go]').count() === 0, 'and it is a slide of this section, not a link to another one')
    // another section is unaffected: still its own blank accessories card, no pieces, and its pop-up starts from her answers so far
    await page.click('.tablist [data-s="Formal"]')
    await page.waitForSelector('.slide.on')
    titles = await cardTitles(page)
    check(JSON.stringify(titles.slice(-4)) === '["Accessories","Underwear & lingerie","Sleep & lounge","Swim"]' && await page.locator('.slide.xph').count() === 4 && await page.locator('.slide:not(.xph) h2:has-text("Accessories")').count() === 0, 'Formal still has its own blank accessories card: the other section was not touched', titles)
    const formalBefore = (await page.evaluate(() => window.__saves[window.__saves.length - 1])).people.Sam.wardrobes[0].pieces.filter((p) => p.sec === 'Formal' && p.type === 'accessory').length
    check(formalBefore === 0, 'and holds no accessories')
    await toCard(page, 'accessory')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    check(/Accessories for Formal/.test(await page.textContent('.xdlg h2')), 'its pop-up is for that section', await page.textContent('.xdlg h2'))
    check(await page.getAttribute('.xdlg [data-h="accessory:make"]', 'aria-checked') === 'true' && await page.textContent('.xdlg .xstep b') === '5' && await page.getAttribute('.xdlg [data-w="accessory:plain"]', 'aria-checked') === 'true' && await page.locator('.xdlg .xs[data-v]').count() === 0, 'blank: each section gets its own, so what Casual chose is not filled in here (v40)')
    for (let i = 0; i < 3; i++) await page.click('.xdlg [data-d="accessory:-1"]')
    await page.click('.xdlg [data-sv="tote:some"]')
    await page.click('#xgo')
    await page.waitForSelector('#nsopen', { timeout: 60000 })
    const reqF = (await page.evaluate(() => window.__reqs)).filter((q) => q.plan.some((p) => p.type === 'accessory')).at(-1)
    check(reqF.section === 'Formal' && reqF.extras === 'accessory' && reqF.plan[0].count === 2 && JSON.stringify(reqF.profile.styles) === '{"tote":"some"}', 'the fill for Formal carries Formal, accessories, and Formal\'s own styles', reqF && { section: reqF.section, plan: reqF.plan, styles: reqF.profile.styles })
    await page.click('#nsopen')
    await page.waitForSelector('.slide.on')
    const saved2 = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); return window.__saves[window.__saves.length - 1] })
    const w2 = saved2.people.Sam.wardrobes[0]
    const accOf = (sec) => w2.pieces.filter((p) => p.type === 'accessory' && p.sec === sec).length
    check(accOf('Formal') === 2 && accOf('Casual') === 7 && w2.pieces.filter((p) => p.type === 'accessory').length === 9 && accOf('Work') === 0, 'two landed in Formal only; Casual still has its seven, and no other section got any', [accOf('Formal'), accOf('Casual'), accOf('Work')])
    const casual2 = w2.sections.find((s) => s.name === 'Casual'), formal2 = w2.sections.find((s) => s.name === 'Formal')
    check(casual2.extrasStyles.tote === 'love' && formal2.extrasStyles.tote === 'some' && formal2.extras.accessory.n === 2 && casual2.extras.accessory.n === 7, 'each section keeps its own extras choices and styles', [casual2.extrasStyles, formal2.extrasStyles])
    check(!saved2.people.Sam.extras && !saved2.people.Sam.extrasStyles, 'and the person-level copy is still never written (v40)', saved2.people.Sam.extras)
    await page.click('.tablist [data-s="Casual"]'); await page.waitForSelector('.slide.on')
    check((await page.locator('.slide:not(.xph) h2:has-text("Accessories") small').first().textContent()) === '7', 'and Casual\'s Accessories slide still says seven')
    await page.close()
  }
  {
    // the section's level and needs travel with its extras, and its own colours reach them (never its main styles)
    const page = await open(browser, base, errors, {
      pre: () => { const h = window.FoldedHost, ol = h.load; h.load = async function () { const d = JSON.parse(JSON.stringify(await ol.call(this))); const w = d.people.Sam.wardrobes[0], f = w.sections.find((s) => s.name === 'Formal'); f.level = 'dressed'; f.needs = ['warm', 'photos']; f.own = { shades: ['#111111'], styles: { ruffles: 'love' }, comfort: ['Pockets, always'] }; return d } },
      skip: 'wardrobe',
    })
    await page.click('.tablist [data-s="Formal"]'); await page.waitForSelector('.slide.on')
    await toCard(page, 'swim')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    await page.click('.xdlg [data-d="swim:-1"]'); await page.click('.xdlg [data-d="swim:-1"]')
    await page.click('.xdlg [data-sv="bikini:love"]')
    await page.click('#xgo'); await page.waitForSelector('#nsopen', { timeout: 60000 })
    const q = (await page.evaluate(() => window.__reqs)).find((x) => x.plan.some((p) => p.type === 'swim'))
    check(q && q.section === 'Formal' && q.extras === 'swim' && q.level === 'dressed' && JSON.stringify(q.needs) === '["warm","photos"]', 'the request carries the section\'s level and needs, so the chooser knows it is "swim for Formal"', q && { section: q.section, level: q.level, needs: q.needs, extras: q.extras })
    check(q && JSON.stringify(q.profile.shades) === '["#111111"]' && JSON.stringify(q.profile.comfort) === '["Pockets, always"]' && JSON.stringify(q.profile.styles) === '{"bikini":"love"}', 'the section\'s own colours and comfort apply to its extras; its main styles do not, the extras\' styles stay their own', q && q.profile)
    await page.close()
  }

  /* ---- the cards: every main section; underwear & lingerie an ordinary card before Sleep & lounge (v40); a card opens its own kind ---- */
  {
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    // every main section ends with its own blank cards after its Shoes
    const names = await page.$$eval('.tablist [data-s]', (xs) => xs.map((x) => x.dataset.s))
    check(names.length === 7, 'Sam has seven sections', names)
    for (const n of names) {
      await page.click(`.tablist [data-s="${n}"]`); await page.waitForSelector('.slide.on')
      const t = await cardTitles(page)
      check(JSON.stringify(t.slice(-4)) === '["Accessories","Underwear & lingerie","Sleep & lounge","Swim"]' && await page.locator('.slide.xph').count() === 4 && await page.locator('.slide.xph:not(:has(.xcard[data-xk]))').count() === 0 && await page.locator('#xmore, #xmorebtn').count() === 0, `${n} ends with its own four blank cards after its last kind, no Show more`, t)
      check(!['Accessories', 'Underwear & lingerie', 'Sleep & lounge', 'Swim'].includes(t[t.length - 5]), `${n}: the cards come after the clothes`, t)
    }
    await page.click('.tablist [data-s="Casual"]'); await page.waitForSelector('.slide.on')
    await toCard(page, 'under')
    check(/Underwear & lingerie/.test(await page.textContent('.slide.on .xcard')) && /Optional/.test(await page.textContent('.slide.on .xcard')), 'the underwear & lingerie card is there like the others, optional')
    await page.click('.slide.on .xcard')
    await page.waitForSelector('.xdlg')
    check(/Underwear & lingerie for Casual/.test(await page.textContent('.xdlg h2')) && !(await page.locator('.xdlg [data-k]').count()), 'its card opens the pop-up for underwear & lingerie alone, for that section')
    check(await page.locator('.xdlg .xopts').count() === 1 && await page.locator('.xdlg [data-h="under:make"]').count() === 1 && await page.getAttribute('.xdlg [data-h="under:make"]', 'aria-checked') === 'true', 'with its own how, how many and dial, nothing preselected beyond drawing')
    await page.keyboard.press('Escape')
    check(await page.locator('.xdlg').count() === 0 && !(await page.locator('#nsopen').count()) && (await page.evaluate(() => window.__reqs)).length === 0, 'Escape skips: nothing is fetched')
    // an older section that carried extrasMore still loads, and nothing about it shows
    await page.click('.tablist [data-s="Work"]'); await page.waitForSelector('.slide.on')
    check(await page.locator('.slide.xph').count() === 4 && await page.locator('[data-xk="under"]').count() === 1, 'every section has it, whatever an older save said about "Show more"')
    // the new-section card no longer carries an Extras line
    await page.click('#addtab'); await page.waitForSelector('#nscard #nsname')
    check(!(await page.locator('#nsextras').count()) && !/Extras/.test(await page.textContent('#nscard')), 'the new-section card has no Extras line any more')
    await page.close()
  }
  {
    // the cards never show while something is being filled, only after
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    await page.evaluate(() => { const h = window.FoldedHost, f = h.fetchPieces; h.fetchPieces = function (q) { return q.plan.some((p) => p.type === 'sleep') ? (async function* () { await new Promise((r) => setTimeout(r, 1500)); yield* f.call(h, q) })() : f.call(this, q) } })
    await toCard(page, 'sleep')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    await page.click('#xgo')
    await page.waitForSelector('.nsthink')
    check(await page.locator('.slide.xph').count() === 0 || await page.locator('#car').isHidden(), 'while a fill is running no card shows')
    await page.waitForSelector('#nsopen', { timeout: 60000 })
    await page.close()
  }
  {
    // skipping a card changes nothing
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    await toCard(page, 'swim')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(1000)
    check(await page.locator('.xdlg').count() === 0 && (await page.evaluate(() => window.__reqs)).length === 0 && !(await page.locator('.tablist [data-s="Swim"]').count()), 'Escape on a card: nothing chosen, nothing fetched, no Swim section')
    await page.close()
  }

  /* ---- the wardrobe menu has no Extras any more; each kind comes from its card; find obeys the host ---- */
  {
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    await page.click('#wselbtn')
    await page.waitForSelector('#wmenu:not([hidden])')
    check(await page.locator('#wextras').count() === 0 && !/Extras|accessories, sleep|swim…/i.test(await page.textContent('#wmenu')), 'the wardrobe-name menu has no "Extras: accessories, sleep, swim…" (nor any trace of it)', await page.textContent('#wmenu'))
    check(await page.locator('#wmenu button').count() >= 4 && /Import wardrobe/.test(await page.textContent('#wimport')) && await page.locator('#wrename, #wlook, #wimport').count() === 3, 'and keeps its other buttons')
    await page.keyboard.press('Escape')
    // sleep & lounge, then underwear & lingerie, once chosen, come like the others, each into this section
    await toCard(page, 'sleep')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    await page.click('.xdlg [data-h="sleep:both"]')
    await page.click('#xgo'); await page.waitForSelector('#nsopen', { timeout: 60000 })
    await page.click('#nsopen'); await page.waitForSelector('.slide.on')
    await toCard(page, 'under'); await page.waitForSelector('.slide.on .xcard[data-xk="under"]')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    {   // v38: the new lingerie styles are in the pop-up, each with its 220 pixel sketch
      const have = await page.$$eval('.xdlg .xs', (xs) => xs.map((x) => x.getAttribute('data-s')))
      check(['lingset', 'corset', 'babydoll', 'chemise', 'suspender', 'teddy', 'robeset', 'stockings', 'camiset', 'longlinebra', 'strappy', 'garter'].every((k) => have.includes(k)) && await page.locator('.xdlg .xs img').count() === 24 && (await page.$$eval('.xdlg .xs img', (xs) => xs.every((x) => x.complete && x.naturalWidth === 220))), 'the underwear & lingerie pop-up offers the new lingerie styles with their sketches', have)
    }
    await page.click('.xdlg [data-d="under:-1"]')
    await page.click('.xdlg [data-w="under:whimsical"]')
    await page.click('.xdlg [data-h="under:find"]')
    await page.click('#xgo')
    await page.waitForSelector('#nsopen', { timeout: 60000 })
    const reqs = await page.evaluate(() => window.__reqs)
    const sl = reqs.find((q) => q.plan[0].type === 'sleep'), un = reqs.find((q) => q.plan[0].type === 'under')
    check(sl && sl.how === 'both' && sl.plan[0].count === 3 && sl.section === 'Casual' && sl.extras === 'sleep', 'sleep & lounge: both, three, into Casual', sl && { how: sl.how, plan: sl.plan, section: sl.section })
    check(un && un.how === 'find' && un.plan[0].count === 2 && un.whimsy === 'whimsical' && un.section === 'Casual' && un.extras === 'under', 'underwear & lingerie, once chosen, comes like the others', un && { how: un.how, plan: un.plan, whimsy: un.whimsy })
    await page.click('#nsopen')
    await page.waitForSelector('.slide.on')
    const saved = await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); return window.__saves[window.__saves.length - 1] })
    const w = saved.people.Sam.wardrobes[0]
    const under = w.pieces.filter((p) => p.type === 'under')
    check(under.length === 2 && under.every((p) => p.sec === 'Casual'), 'underwear landed in the section it was asked for')
    check(under.every((p) => !p.source || p.source.drawnFromListing || p.source.linkOnly), 'a found piece of underwear is never kept as a shop photo (drawn from the listing, or a link card)', under.map((p) => p.source))
    check(!w.sections.some((s) => s.extrasMore) && !('extrasMore' in saved.people.Sam), 'no "Show more" is remembered any more (v40): nothing writes extrasMore', w.sections.map((s) => [s.name, s.extrasMore]))
    // Bring me more inside an extras slide: the same kind, the same section
    await page.click('#dots button[aria-label="Sleep & lounge"]')
    await page.click('.slide.on')
    await page.click('#more')
    await page.waitForSelector('#go')
    check(await page.textContent('#nval') === '3', 'Bring me more in an extras room starts at its own number')
    await page.click('[data-h="make"]'); await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const more = (await page.evaluate(() => window.__reqs)).at(-1)
    check(more.purpose === 'more' && more.plan[0].type === 'sleep' && more.plan[0].count === 3 && more.section === 'Casual' && more.extras === 'sleep', 'a follow-up round brings the same kind into the same section', more.plan)
    await page.close()
  }
  {
    // find obeys the host: a host that can't find only offers drawing
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    await page.evaluate(() => { window.FoldedHost.canFind = () => false })
    await toCard(page, 'swim')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    check(await page.isDisabled('.xdlg [data-h="swim:find"]') && await page.isDisabled('.xdlg [data-h="swim:both"]') && await page.getAttribute('.xdlg [data-h="swim:make"]', 'aria-checked') === 'true', 'find obeys the host: no finding offered when the host cannot, so drawing')
    await page.keyboard.press('Escape')
    await page.close()
  }
  {
    // the pop-up traps focus and Escape, and the arrow keys never move the carousel behind it
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    await toCard(page, 'accessory')
    const at = await page.evaluate(() => [...document.getElementById('ward').shadowRoot.querySelectorAll('.slide')].findIndex((s) => s.classList.contains('on')))
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft')
    const at2 = await page.evaluate(() => [...document.getElementById('ward').shadowRoot.querySelectorAll('.slide')].findIndex((s) => s.classList.contains('on')))
    check(at === at2, 'the arrow keys do not move the carousel behind the pop-up', [at, at2])
    for (let i = 0; i < 60; i++) await page.keyboard.press('Tab')
    check(await page.evaluate(() => { const r = document.getElementById('ward').shadowRoot, a = r.activeElement; return !!a && !!a.closest('.xdlg') }), 'Tab stays inside the pop-up (a focus trap)')
    await page.keyboard.press('Shift+Tab')
    check(await page.evaluate(() => { const r = document.getElementById('ward').shadowRoot, a = r.activeElement; return !!a && !!a.closest('.xdlg') }), 'and so does Shift+Tab')
    await page.keyboard.press('Escape')
    check(await page.locator('.xdlg').count() === 0 && await page.evaluate(() => { const r = document.getElementById('ward').shadowRoot; return !!r.activeElement && r.activeElement.classList.contains('xcard') }), 'Escape closes it and puts focus back on the card')
    await page.close()
  }

  /* ---- outfits: a dress stands in for a top and a bottom; accessories go at the end ---- */
  {
    const page = await open(browser, base, errors, { skip: 'outfits', withStage: true })
    await page.waitForSelector('.ocard')
    await page.click('#onew')
    await page.waitForSelector('#ptabs')
    const tabs = await page.$$eval('#ptabs [data-pt]', (xs) => xs.map((x) => x.textContent))
    check(JSON.stringify(tabs) === '["Tops","Layers","Bottoms & skirts","Dresses & one-pieces","Shoes","Accessories"]', 'the picker: dresses are a tab, accessories only once there are some, never sleep, swim or underwear', tabs)
    const slots = async () => page.$$eval('#board .slot', (xs) => xs.map((x) => x.textContent))
    check(/Top · or a dress/.test((await slots()).join('|')), 'the empty Top slot says a dress will do')
    await page.click('[data-pt="dress"]'); await page.click('#prail [data-pk="9003"]')
    const after = (await slots()).join('|')
    check(!/Top|Bottom/.test(after) && /Shoes/.test(after), 'with a dress, no top and no bottom is wanted', after)
    await page.click('[data-pt="shoes"]'); await page.click('#prail [data-pk]')
    await page.fill('#oname', 'One piece and boots')
    check(!(await page.isDisabled('#osave')) && (await page.locator('#owhy').count()) === 0, 'a dress and shoes is a valid outfit with no top or bottom')
    check(!/Needs|Still needs/.test(await page.textContent('#pline')), 'and the companion line does not ask for a top or bottom', await page.textContent('#pline'))
    // layer over it
    await page.click('[data-pt="layer"]'); await page.click('#prail [data-pk]')
    const order = await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent))
    check(order[0] === 'Layers' && order.includes('Dresses & one-pieces'), 'a layer goes over the dress', order)
    // a sheer tank that needs a layer, over the dress? covered only by something that covers
    await page.click('[data-pt="top"]'); await page.click('#prail [data-pk="9001"]')
    // the tank (only with a layer) went in over the dress and under the layer: covered by the layer
    check((await page.locator('#owhy').count()) === 0, 'a "with a layer" top under a layer is covered, so it saves')
    // an accessory goes to the end
    await page.click('[data-pt="accessory"]'); await page.click('#prail [data-pk="9004"]')
    const order2 = await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent))
    check(order2[0] === 'Accessories', 'an accessory is added at the end of the stack (outermost)', order2)
    check(!(await page.isDisabled('#osave')), 'and the outfit is still fine')
    await page.click('#osave')
    await page.waitForSelector('.ocard:has-text("One piece and boots")')
    await page.waitForTimeout(900)
    const outs = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].outfits)
    const mine = outs.find((o) => o.name === 'One piece and boots')
    check(mine && mine.stack[0] === (await page.evaluate(() => window.__ids.shoes)) && mine.stack[1] === 9003 && mine.stack.at(-1) === 9004, 'saved as a stack: shoes, dress, ..., accessory last', mine && mine.stack)
    check(outs.every((o) => Array.isArray(o.stack) && !('parts' in o)), 'older outfits are saved back as stacks too')
    await page.close()
  }
  {
    // a bag never covers a "with a layer" piece, and a "with a layer" dress works like any piece
    const page = await open(browser, base, errors, { skip: 'outfits', withStage: true })
    await page.waitForSelector('.ocard')
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await page.click('[data-pt="top"]'); await page.click('#prail [data-pk="9001"]')
    await page.click('[data-pt="shoes"]'); await page.click('#prail [data-pk]')
    await page.click('[data-pt="accessory"]'); await page.click('#prail [data-pk="9004"]')
    await page.fill('#oname', 'Bag over a sheer one')
    check(await page.isDisabled('#osave') && /only with a layer/.test(await page.textContent('#owhy')), 'a bag over a sheer top does not cover it: it still needs a layer', await page.textContent('#pfoot'))
    await page.close()
  }
  {
    // only shoes and an accessory is not an outfit
    const page = await open(browser, base, errors, { skip: 'outfits', withStage: true })
    await page.waitForSelector('.ocard')
    await page.click('#onew'); await page.waitForSelector('#ptabs')
    await page.click('[data-pt="shoes"]'); await page.click('#prail [data-pk]')
    await page.click('[data-pt="accessory"]'); await page.click('#prail [data-pk="9004"]')
    await page.fill('#oname', 'Just a bag and boots')
    check(await page.isDisabled('#osave') && /something to wear/.test(await page.textContent('#owhy')), 'shoes and an accessory alone can not be saved: it needs a top, bottom, dress or layer', await page.textContent('#pfoot'))
    await page.click('[data-pt="dress"]'); await page.click('#prail [data-pk="9003"]')
    check(!(await page.isDisabled('#osave')), 'with a dress it can')
    await page.close()
  }
  {
    // a v34 save that queued an extra in the questions: still brought once, into the home section, and kept queued until it has come in: a failed fill keeps it, a good one clears it
    for (const fail of [true, false]) {
      const page = await open(browser, base, errors)
      await page.evaluate((fail) => {
        const h = window.FoldedHost, ol = h.load, f = h.fetchPieces
        h.load = async function () { const d = JSON.parse(JSON.stringify(await ol.call(this))); d.people.Sam.extras = { accessory: { on: true, how: 'make', n: 2, whimsy: 'plain', queued: true } }; return d }
        if (fail) h.fetchPieces = function (q) { return q.plan.some((p) => p.type === 'accessory') ? (async function* () { throw new Error('painter down') })() : f.call(this, q) }
      }, fail)
      await page.selectOption('#skipsel', 'wardrobe')
      await page.waitForSelector('#nsopen', { timeout: 30000 })
      await page.waitForTimeout(1000)
      const saved = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam)
      const accs = saved.wardrobes[0].pieces.filter((p) => p.type === 'accessory'), n = accs.length
      if (fail) check(n === 0 && saved.extras.accessory.queued === true, 'a fill that failed keeps the choice queued (nothing lost)', saved.extras)
      else check(n === 2 && !saved.extras.accessory.queued && accs.every((p) => p.sec === 'Casual'), 'a fill that came in clears the queue, and the pieces joined the home section (Casual)', saved.extras)
      await page.close()
    }
  }
  {
    // the companion's own outfit: a one-piece where it can, never underwear or swim, accessories at the end
    const page = await open(browser, base, errors, { skip: 'outfits', withStage: true })
    await page.waitForSelector('.ocard')
    await page.evaluate(() => { window.__asked = []; const h = window.FoldedHost, a = h.ask; h.ask = function (w, about, ctx) { if (about === 'outfit') window.__asked.push(ctx.pieces.map((p) => p.type)); return a.apply(this, arguments) } })
    await page.click('#oask')
    await page.waitForSelector('#osave:not([disabled])', { timeout: 20000 })
    const asked = (await page.evaluate(() => window.__asked))[0]
    check(asked && asked.includes('dress') && asked.includes('accessory') && !asked.some((t) => ['sleep', 'swim', 'under'].includes(t)), 'the companion is offered dresses and accessories, never sleep, swim or underwear', asked && [...new Set(asked)])
    await page.close()
  }

  /* ---- old saves, the catalogue and the wardrobe file ---- */
  {
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    const labels = await page.$$eval('.slide h2', (xs) => xs.map((x) => x.firstChild.textContent))
    check(labels.includes('Bottoms & skirts') && !labels.includes('Bottoms'), 'the wardrobe says "Bottoms & skirts"', labels)
    const r = await page.evaluate(async () => {
      const S = window.FoldedStore, d = await window.FoldedHost.load()
      // a v33 save: four caps, no extras, no dresses
      d.people.Sam.caps = { top: 10, layer: 5, bottom: 10, shoes: 5 }; delete d.people.Sam.extras
      const n = S.normalize(d)
      return { caps: S.capsOf(n.people.Sam.caps), kept: n.people.Sam.wardrobes[0].pieces.length === d.people.Sam.wardrobes[0].pieces.length, extras: S.extrasOf(n.people.Sam.extras) }
    })
    check(r.caps.dress === 5 && r.caps.top === 10 && r.kept && JSON.stringify(r.extras) === '{}', 'an older save loads unchanged (dresses at their usual number, no extras)', r)
    await page.close()
  }
  /* ---- (v37) an old save with extras as sections of their own: moved into the home section, nothing lost ---- */
  {
    const page = await open(browser, base, errors)
    const r = await page.evaluate(() => {
      const S = window.FoldedStore
      const pc = (id, type, sec) => ({ id, type, sec, name: 'p' + id, fam: 'Greens', note: 'n' + id, img: { src: 'x' + id }, withLayer: id === 3, whimsy: id === 4 ? 'extra' : undefined })
      const save = (sections, pieces, outfits, extra) => ({ version: 2, started: true, people: { Sam: Object.assign({ wardrobes: [{ id: 'w1', name: 'Everyday', sections, pieces, outfits }] }, extra) } })
      const X = [{ name: 'Accessories', custom: true, extra: 'accessory' }, { name: 'Sleep & lounge', custom: true, extra: 'sleep' }, { name: 'Swim', custom: true, extra: 'swim' }, { name: 'Underwear & lingerie', custom: true, extra: 'under' }]
      const pieces = [pc(1, 'top', 'Formal'), pc(2, 'top', 'Casual'), pc(3, 'accessory', 'Accessories'), pc(4, 'accessory', 'Accessories'), pc(5, 'sleep', 'Sleep & lounge'), pc(6, 'swim', 'Swim'), pc(7, 'under', 'Underwear & lingerie'), pc(8, 'top', 'Swim')]
      const outfits = [{ id: 1, name: 'o1', sec: 'Accessories', by: 'you', note: '', stack: [2, 3] }, { id: 2, name: 'o2', sec: 'Formal', by: 'you', note: '', stack: [1] }, { id: 3, parts: { top: 2, shoes: 3 }, name: 'old', sec: 'Swim', by: 'you', note: '' }]
      const old = save([{ name: 'Casual', custom: false }, { name: 'Formal', custom: false }].concat(X), pieces, outfits, { extrasMore: true, extras: { accessory: { on: true, how: 'make', n: 3, whimsy: 'plain' } }, extrasStyles: { tote: 'love' } })
      const n1 = S.normalize(JSON.parse(JSON.stringify(old))), w = n1.people.Sam.wardrobes[0]
      const n2 = S.normalize(JSON.parse(JSON.stringify(n1)))
      // the first section with pieces is not the first section: home is Formal
      const old2 = save([{ name: 'Casual', custom: false }, { name: 'Formal', custom: false }].concat(X), pieces.filter((p) => p.sec !== 'Casual'), [], {})
      const w2 = S.normalize(JSON.parse(JSON.stringify(old2))).people.Sam.wardrobes[0]
      // no main section has a piece: the first main one takes them
      const w3 = S.normalize(JSON.parse(JSON.stringify(save([{ name: 'Casual', custom: false }].concat(X), pieces.filter((p) => p.sec !== 'Casual' && p.sec !== 'Formal'), [], {})))).people.Sam.wardrobes[0]
      // no main section at all: they stay, as ordinary sections
      const w4 = S.normalize(JSON.parse(JSON.stringify(save(X.slice(0, 1).map((x) => Object.assign({}, x)), pieces.filter((p) => p.sec === 'Accessories'), [], {})))).people.Sam.wardrobes[0]
      // a v1 save (one wardrobe, no wardrobes list)
      const v1 = S.normalize({ people: { Sam: { sections: [{ name: 'Casual' }].concat(X.slice(0, 2)), pieces: pieces.filter((p) => ['Casual', 'Accessories', 'Sleep & lounge'].includes(p.sec)), outfits: [] } } }).people.Sam.wardrobes[0]
      return {
        names: w.sections.map((s) => s.name), marked: w.sections.filter((s) => s.extra).length, count: w.pieces.length, ids: w.pieces.map((p) => p.id).sort().join(),
        secs: Object.fromEntries(w.pieces.map((p) => [p.id, p.sec])), types: Object.fromEntries(w.pieces.map((p) => [p.id, p.type])),
        kept: JSON.stringify(w.pieces.find((p) => p.id === 4)) === JSON.stringify(Object.assign({}, pieces[3], { sec: 'Casual' })) && w.pieces.find((p) => p.id === 3).withLayer === true,
        outs: w.outfits.map((o) => [o.id, o.sec, JSON.stringify(o.stack)]), more: w.sections.find((s) => s.name === 'Casual').extrasMore, personMore: 'extrasMore' in n1.people.Sam,
        answers: JSON.stringify([n1.people.Sam.extras, n1.people.Sam.extrasStyles]), twice: JSON.stringify(n1) === JSON.stringify(n2),
        h2: [w2.sections.map((s) => s.name).join(), w2.pieces.map((p) => p.sec).join()], h3: [w3.sections.map((s) => s.name).join(), w3.pieces.map((p) => p.sec).join()],
        h4: [w4.sections.map((s) => s.name + ':' + (s.extra || '')).join(), w4.pieces.map((p) => p.sec).join()],
        v1: [v1.sections.map((s) => s.name).join(), v1.pieces.map((p) => p.sec).join()],
      }
    })
    check(r.names.join() === 'Casual,Formal' && r.marked === 0, 'an old save\'s global extras sections are gone, and nothing is marked as an extra', r.names)
    check(r.count === 8 && r.ids === '1,2,3,4,5,6,7,8', 'every piece is still there (nothing deleted)', r.ids)
    check(['2', '3', '4', '5', '6', '7', '8'].every((id) => r.secs[id] === 'Casual') && r.secs['1'] === 'Formal', 'the extras pieces moved into the first main section that has pieces; a main piece stays where it was', r.secs)
    check(r.types[3] === 'accessory' && r.types[5] === 'sleep' && r.types[6] === 'swim' && r.types[7] === 'under' && r.types[8] === 'top', 'and keep their own kinds (a top that was in Swim stays a top)', r.types)
    check(r.kept, 'a moved piece is otherwise exactly as it was (picture, note, tag, "with a layer")')
    check(JSON.stringify(r.outs) === '[[1,"Casual","[2,3]"],[2,"Formal","[1]"],[3,"Casual","[3,2]"]]', 'outfits kept in an extras section move with them (an older one is read as a stack)', r.outs)
    check(r.more === true && r.personMore === false && r.answers === '[{"accessory":{"on":true,"how":"make","n":3,"whimsy":"plain"}},{"tote":"love"}]', '"Show more" moves onto the home section; her extras answers so far are untouched', r.answers)
    check(r.twice, 'migrating twice changes nothing more')
    check(r.h2[0] === 'Casual,Formal' && r.h2[1] === 'Formal,Formal,Formal,Formal,Formal,Formal,Formal', 'when Casual has no pieces, the first section that does (Formal) takes them', r.h2)
    check(r.h3[0] === 'Casual' && /^Casual(,Casual)+$/.test(r.h3[1]), 'when no main section has pieces, the first main one takes them', r.h3)
    check(r.h4[0] === 'Accessories:' && r.h4[1] === 'Accessories,Accessories', 'with no main section at all they stay, as ordinary sections, nothing lost', r.h4)
    check(r.v1[0] === 'Casual' && /^Casual(,Casual)+$/.test(r.v1[1]) && r.v1[1].split(',').length === 4, 'a version 1 save is migrated the same way', r.v1)
    await page.close()
  }
  {
    // in the app: Sam's wardrobe with the four old extras sections loads, shows them as slides of the home section, and saves without them
    const page = await open(browser, base, errors, {
      pre: () => {
        const h = window.FoldedHost, ol = h.load
        h.load = async function () {
          const d = JSON.parse(JSON.stringify(await ol.call(this))), w = d.people.Sam.wardrobes[0], base = w.pieces.find((p) => p.type === 'top')
          const add = (sec, type, id, name) => w.pieces.push(Object.assign({}, base, { id, type, name, sec, isNew: false, withLayer: false }))
          w.sections.push({ name: 'Accessories', custom: true, extra: 'accessory' }, { name: 'Sleep & lounge', custom: true, extra: 'sleep' }, { name: 'Swim', custom: true, extra: 'swim' }, { name: 'Underwear & lingerie', custom: true, extra: 'under' })
          add('Accessories', 'accessory', 9501, 'Old tote'); add('Accessories', 'accessory', 9502, 'Old belt'); add('Sleep & lounge', 'sleep', 9503, 'Old robe'); add('Swim', 'swim', 9504, 'Old bikini'); add('Underwear & lingerie', 'under', 9505, 'Old briefs')
          w.outfits.push({ id: 9600, name: 'Old bag day', note: '', sec: 'Accessories', by: 'you', stack: [base.id, 9501] })
          d.people.Sam.extras = { accessory: { on: true, how: 'make', n: 3, whimsy: 'plain' } }; d.people.Sam.extrasMore = false
          window.__old = { pieces: w.pieces.length, outfits: w.outfits.length, ids: w.pieces.map((p) => p.id) }
          return d
        }
      },
      skip: 'wardrobe',
    })
    await page.waitForTimeout(1300)
    const tabs = await page.$$eval('.tablist [data-s]', (xs) => xs.map((x) => x.dataset.s))
    check(JSON.stringify(tabs) === '["Casual","Comfortable","Work","Date","Formal","Sleep","Outdoors"]', 'the old extras sections are no longer tabs', tabs)
    const t = await cardTitles(page)
    check(JSON.stringify(t.slice(-4)) === '["Accessories","Underwear & lingerie","Sleep & lounge","Swim"]' && await page.locator('.slide.xph').count() === 0, 'their pieces show as slides of the home section after Shoes (underwear too, since it was on view before)', t)
    check(await page.locator('.slide:has(h2:has-text("Accessories")) h2 small').textContent() === '2', 'with all their pieces')
    const saved = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam)
    const w = saved.wardrobes[0], old = await page.evaluate(() => window.__old)
    check(w.pieces.length === old.pieces && old.ids.every((id) => w.pieces.some((p) => p.id === id)) && w.outfits.length === old.outfits, 'it saves with every piece and outfit it had', [w.pieces.length, old.pieces])
    check(!w.sections.some((s) => s.extra) && w.sections.length === 7 && w.pieces.filter((p) => [9501, 9502, 9503, 9504, 9505].includes(p.id)).every((p) => p.sec === 'Casual') && w.outfits.find((o) => o.id === 9600).sec === 'Casual', 'in the new shape: no extras sections, the pieces and the outfit in Casual', w.sections.map((s) => s.name))
    check(saved.extras.accessory.n === 3 && !('extrasMore' in saved) && w.sections.find((s) => s.name === 'Casual').extrasMore === true, 'her answers so far are kept; Show more is on for the home section', saved.extras)
    // the outfit still opens with its pieces (an accessory is the old tote)
    await page.click('#outbtn'); await page.waitForSelector('.ocard')
    check(await page.locator('.ocard:has-text("Old bag day")').count() === 1, 'and the old outfit is there in Casual\'s outfits')
    await page.close()
  }
  {
    // a wardrobe file from before v37 (with extras sections) comes in the same way: the pieces join the first main section
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const file = { app: 'Folded', version: 2, wardrobe: 'Imported', trend: 'everyday', sections: [
      { name: 'Casual', pieces: [{ key: 'a', name: 'Tee', type: 'top', colour: 'blues', picture: png }] },
      { name: 'Accessories', extra: 'accessory', pieces: [{ key: 'b', name: 'Bag', type: 'accessory', colour: 'browns', picture: png }], outfits: [{ name: 'Day', stack: ['a', 'b'] }] },
      { name: 'Swim', extra: 'swim', pieces: [{ key: 'c', name: 'Suit', type: 'swim', colour: 'blues', picture: png }] },
    ] }
    await page.click('#wselbtn')
    await page.setInputFiles('#wfile', { name: 'old.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await page.waitForFunction(() => /Brought in/.test(document.getElementById('ward').shadowRoot.querySelector('#wmsg').textContent), null, { timeout: 15000 })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(800)
    const tabs = await page.$$eval('.tablist [data-s]', (xs) => xs.map((x) => x.dataset.s))
    check(JSON.stringify(tabs) === '["Casual"]' && (await page.textContent('.tablist [data-s="Casual"] small')).trim() === '3', 'an older wardrobe file\'s extras sections join its first section: three pieces, one section', [tabs, await page.textContent('.tablist [data-s="Casual"] small')])
    const t = await cardTitles(page)
    check(JSON.stringify(t.slice(0, 5)) === '["Tops","Accessories","Underwear & lingerie","Sleep & lounge","Swim"]' && await page.locator('.slide.xph').count() === 2, 'as slides of that section (the two it has none of keep their blank cards, underwear & lingerie among them since v40)', t)
    await page.close()
  }

  /* ---- review fixes: hidden underwear is not counted; a wardrobe file keeps each section's own settings; no leaking across sections or kinds ---- */
  {
    // underwear & lingerie counts like any other piece in the tab and the subtitle (v40: no more Show more)
    const page = await open(browser, base, errors, {
      pre: () => { const h = window.FoldedHost, ol = h.load; h.load = async function () { const d = JSON.parse(JSON.stringify(await ol.call(this))); const w = d.people.Sam.wardrobes[0], b = w.pieces.find((p) => p.sec === 'Work' && p.type === 'top'); w.pieces.push(Object.assign({}, b, { id: 9801, type: 'under', name: 'Briefs', sec: 'Work', isNew: false }), Object.assign({}, b, { id: 9802, type: 'under', name: 'Boxers', sec: 'Work', isNew: true })); return d } },
      skip: 'wardrobe',
    })
    const count = async (n) => +(await page.locator(`.tablist [data-s="${n}"] small`).textContent())
    check(await count('Work') === 17, 'two underwear pieces are in the section\'s tab count', await count('Work'))
    await page.click('.tablist [data-s="Work"]'); await page.waitForSelector('.slide.on')
    const sub = await page.textContent('#sub')
    check(!/pieces in/.test(sub), 'and no count line under the tabs (v54: the tab says it)', sub)
    check(await page.locator('.tablist [data-s="Work"] ~ *').count() >= 0 && await page.locator('#xmorebtn').count() === 0, 'and there is no Show more to press')
    await page.close()
  }
  {
    // the wardrobe file round trip
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
    const page = await open(browser, base, errors, {
      pre: () => { const h = window.FoldedHost, ol = h.load; h.load = async function () { const d = JSON.parse(JSON.stringify(await ol.call(this))); const f = d.people.Sam.wardrobes[0].sections.find((s) => s.name === 'Formal'); Object.assign(f, { level: 'dressed', needs: ['warm'], own: { shades: ['#111111'], comfort: ['Pockets, always'] }, extras: { accessory: { on: true, how: 'find', n: 4, whimsy: 'extra' } }, extrasStyles: { tote: 'love' }, extrasMore: true }); return d } },
      skip: 'wardrobe',
    })
    await page.click('#expbtn'); await page.click('[data-xf="json"]')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#xsave')])
    const path = await dl.path(), fs = require('fs'), file = JSON.parse(fs.readFileSync(path, 'utf8'))
    const f = file.sections.find((s) => s.name === 'Formal')
    check(f.level === 'dressed' && JSON.stringify(f.needs) === '["warm"]' && f.extrasMore === true && f.extras.accessory.n === 4 && f.extrasStyles.tote === 'love' && JSON.stringify(f.own.shades) === '["#111111"]', 'the wardrobe file carries a section\'s level, needs, extras choices, extra styles, Show more and its own styles & colours', f && { level: f.level, needs: f.needs, extras: f.extras, own: f.own })
    file.sections.push({ name: 'Gym', pieces: [{ key: 'u1', name: 'Briefs', type: 'under', colour: 'blues', picture: png }, { key: 'u2', name: 'Tee', type: 'top', colour: 'blues', picture: png }] })
    file.wardrobe = 'Round trip'
    await page.keyboard.press('Escape')
    await page.click('#wselbtn')
    await page.setInputFiles('#wfile', { name: 'rt.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await page.waitForFunction(() => /Brought in/.test(document.getElementById('ward').shadowRoot.querySelector('#wmsg').textContent), null, { timeout: 30000 })
    await page.waitForTimeout(1200)
    const w = (await page.evaluate(() => window.__saves[window.__saves.length - 1])).people.Sam.wardrobes.find((x) => x.name === 'Round trip')
    const f2 = w.sections.find((s) => s.name === 'Formal'), g = w.sections.find((s) => s.name === 'Gym')
    check(f2.level === 'dressed' && JSON.stringify(f2.needs) === '["warm"]' && f2.extras.accessory.n === 4 && f2.extrasStyles.tote === 'love' && JSON.stringify(f2.own) === JSON.stringify({ shades: ['#111111'], comfort: ['Pockets, always'] }), 'brought back in, each section has its settings again', f2)
    check(g && !g.extrasMore && g.extras === undefined, 'underwear in a section the file says nothing about needs nothing set on the way in (v40)', g)
    check(!w.sections.find((s) => s.name === 'Work').extrasMore, 'and a section with none is left alone')
    await page.close()
  }
  {
    // sections and kinds do not leak into each other
    const page = await open(browser, base, errors, { skip: 'wardrobe' })
    const reqOf = async (kind) => (await page.evaluate(() => window.__reqs)).filter((q) => q.plan.some((p) => p.type === kind)).at(-1)
    const bring = async (kind, n, picks) => {
      await toCard(page, kind)
      await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
      const cur = +(await page.textContent('.xdlg .xstep b'))
      for (let i = cur; i > n; i--) await page.click(`.xdlg [data-d="${kind}:-1"]`)
      for (let i = cur; i < n; i++) await page.click(`.xdlg [data-d="${kind}:1"]`)
      for (const p of picks) await page.click(`.xdlg [data-sv="${p}"]`)
      await page.click('#xgo'); await page.waitForSelector('#nsopen', { timeout: 60000 }); await page.click('#nsopen'); await page.waitForSelector('.slide.on')
    }
    await bring('accessory', 1, ['tote:love'])
    const qa = await reqOf('accessory')
    check(qa.section === 'Casual' && !('level' in qa) && !('needs' in qa), 'a section with no stored level or needs sends none (they are left out, not defaulted)', qa && { level: qa.level, needs: qa.needs })
    await bring('swim', 1, ['bikini:love'])
    const qs = await reqOf('swim')
    check(JSON.stringify(qs.profile.styles) === '{"bikini":"love"}', 'the swim fetch sees only swim styles, none of the accessories\'', qs.profile.styles)
    const s1 = (await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); return window.__saves[window.__saves.length - 1] })).people.Sam
    const cas = s1.wardrobes[0].sections.find((s) => s.name === 'Casual')
    check(JSON.stringify(cas.extrasStyles) === '{"tote":"love","bikini":"love"}' && !(s1.extrasStyles && (s1.extrasStyles.tote || s1.extrasStyles.bikini)), 'each kind\'s styles are stored on the section only, never on her as a whole (v40: nothing carries over)', [cas.extrasStyles, s1.extrasStyles])
    // Formal: swim starts blank (v40: each section its own), and saves only swim keys
    await page.click('.tablist [data-s="Formal"]'); await page.waitForSelector('.slide.on')
    await toCard(page, 'swim')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    check(await page.getAttribute('.xdlg [data-s="bikini"]', 'data-v') !== 'love' && await page.locator('.xdlg [data-s="tote"]').count() === 0, 'Formal\'s swim pop-up starts blank: not Casual\'s bikini (v40)')
    await page.click('.xdlg [data-sv="onepiece:never"]')
    for (let i = 0; i < 2; i++) await page.click('.xdlg [data-d="swim:-1"]')
    await page.click('#xgo'); await page.waitForSelector('#nsopen', { timeout: 60000 }); await page.click('#nsopen'); await page.waitForSelector('.slide.on')
    const qf = await reqOf('swim')
    check(qf.section === 'Formal' && JSON.stringify(qf.profile.styles) === '{"onepiece":"never"}', 'Formal\'s swim fetch carries only its own swim styles', qf.profile.styles)
    const s2 = (await page.evaluate(async () => { await new Promise((r) => setTimeout(r, 700)); return window.__saves[window.__saves.length - 1] })).people.Sam
    const fo = s2.wardrobes[0].sections.find((s) => s.name === 'Formal')
    check(JSON.stringify(fo.extrasStyles) === '{"onepiece":"never"}', 'Formal stores only its own swim keys: no totes, nothing of Casual\'s', fo.extrasStyles)
    check(!(s2.extrasStyles && (s2.extrasStyles.tote || s2.extrasStyles.onepiece || s2.extrasStyles.bikini)), 'nothing is written on her as a whole (v40)', s2.extrasStyles)
    // an accessory in Formal starts blank too, not from Casual's
    await page.click('#dots button[aria-label="Accessories"]'); await page.waitForSelector('.slide.on .xcard[data-xk="accessory"]')
    await page.click('.slide.on .xcard'); await page.waitForSelector('.xdlg')
    check(await page.getAttribute('.xdlg [data-s="tote"]', 'data-v') !== 'love', 'Formal\'s accessories start blank, not from Casual\'s tote (v40)')
    await page.click('.xdlg [data-d="accessory:1"]'); await page.click('.xdlg [data-d="accessory:1"]')
    await page.click('#xgo'); await page.waitForSelector('#nsopen', { timeout: 60000 }); await page.click('#nsopen'); await page.waitForSelector('.slide.on')
    // Bring me more counts are per section
    const roomN = async (sec, kind, title) => {
      await page.click(`.tablist [data-s="${sec}"]`); await page.waitForSelector('.slide.on')
      await page.click(`#dots button[aria-label="${title}"]`); await page.click('.slide.on'); await page.click('#more'); await page.waitForSelector('#nval')
      const n = await page.textContent('#nval'); await page.click('#nah'); await page.click('.rhead #back'); return n
    }
    const ns = [await roomN('Casual', 'accessory', 'Accessories'), await roomN('Formal', 'accessory', 'Accessories'), await roomN('Casual', 'swim', 'Swim'), await roomN('Formal', 'swim', 'Swim')]
    check(ns.join() === '1,7,1,1', 'Bring me more starts at each section\'s own number for a kind (Casual one accessory, Formal seven: a blank card\'s five, plus two; swim one in each)', ns)
    await page.close()
  }

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await browser.close(); server.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
