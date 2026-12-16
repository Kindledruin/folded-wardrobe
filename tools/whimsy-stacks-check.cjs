/* Checks v32 on the demo build (Playwright): the "wonderful, weird and whimsical" dial (Plain to start, remembered per
 * wardrobe, sent on every fetch, its tags on drawn pieces, the painter's wording with the keying background intact), and
 * outfits as stacks (a shirt over a tank satisfies a "with a layer" tank, reordering, older saved outfits still open and
 * are saved back as stacks). No page errors.
 *
 *   python3 tools/build.py && node tools/whimsy-stacks-check.cjs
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

/* every fetch the host is handed, and every save, kept for checking */
const spy = () => {
  const h = window.FoldedHost; window.__reqs = []; window.__saves = []
  const f = h.fetchPieces, sv = h.save
  h.fetchPieces = function (q) { window.__reqs.push(JSON.parse(JSON.stringify(q))); return f.call(this, q) }
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
}
/* Sam's wardrobe with a sheer tank (only with a layer), an oversized shirt, and two outfits saved the old way (parts) */
const stage = () => {
  const h = window.FoldedHost, orig = h.load
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    const w = d.people.Sam.wardrobes[0], sec = w.sections[0].name
    const of = (t) => w.pieces.find((p) => p.sec === sec && p.type === t)
    const base = of('top')
    w.pieces.push(Object.assign({}, base, { id: 9001, name: 'Sheer tank', withLayer: true, isNew: false, sec }), Object.assign({}, base, { id: 9002, name: 'Oversized shirt', withLayer: false, isNew: false, sec }))
    w.outfits = [
      { id: 9100, name: 'Old plain', note: 'from before', sec, by: 'you', parts: { top: of('top').id, shoes: of('shoes').id, bottom: of('bottom').id } },
      { id: 9101, name: 'Old layered', note: '', sec, by: 'you', parts: { layer: of('layer').id, top: 9001, bottom: of('bottom').id } },
    ]
    window.__ids = { top: of('top').id, shoes: of('shoes').id, bottom: of('bottom').id, layer: of('layer').id, sec }
    return d
  }
}

async function open(browser, base, errors, skip, withStage) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedMake && window.FoldedStore)
  await page.evaluate(spy)
  if (withStage) await page.evaluate(stage)
  await page.selectOption('#skipsel', skip)
  await page.waitForSelector('.slide.on', { timeout: 15000 })
  return page
}
const names = (page) => page.$$eval('#stk li .nm', (xs) => xs.map((x) => x.textContent))

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- the painter's words, and the store's reading of old outfits ---- */
  {
    const page = await open(browser, base, errors, 'wardrobe')
    const r = await page.evaluate(() => {
      const M = window.FoldedMake, S = window.FoldedStore, piece = { type: 'top', name: 'tee', colour: 'rust' }
      const plain = M.makePrompt(piece, { nevers: ['puffed sleeves'] }).prompt
      return {
        same: plain === M.makePrompt(piece, { nevers: ['puffed sleeves'], whimsy: 'plain' }).prompt && plain === M.makePrompt(piece, { nevers: ['puffed sleeves'], whimsy: 'nonsense' }).prompt,
        extra: M.makePrompt(piece, { nevers: ['puffed sleeves'], whimsy: 'extra' }).prompt,
        wild: M.makePrompt(piece, { nevers: ['puffed sleeves'], whimsy: 'whimsical' }).prompt,
        plainP: plain,
        stack: S.outfitOf({ id: 1, parts: { layer: 4, top: 2, shoes: 1, bottom: 3 } }),
        dup: S.outfitOf({ id: 2, stack: [5, 6, 5, null, 7] }).stack,
        tag: [S.whimsyFor({ source: null }, { whimsy: 'whimsical' }), S.whimsyFor({ source: { kind: 'found' } }, { whimsy: 'whimsical' }), S.whimsyFor({ source: null, whimsy: 'whimsical' }, { whimsy: 'extra' }), S.whimsyFor({ source: null }, { whimsy: 'plain' }), S.whimsyFor({ source: null, whimsy: 'plain' }, { whimsy: 'extra' })],
      }
    })
    check(r.same, 'plain (or no) dial: the painter prompt is exactly what it was')
    for (const [k, p] of [['extra', r.extra], ['whimsical', r.wild]]) {
      check(p !== r.plainP && p.includes('creative licence'), `${k}: the prompt carries creative licence wording`)
      check(p.includes('chroma-key green (#00FF00)') && p.includes('keying colour only') && p.includes('single'), `${k}: the chroma key background and one-garment lines are intact`)
      check(p.includes('puffed sleeves') && p.includes('No people'), `${k}: her nevers and the no-people rule stay`)
    }
    check(r.wild.includes('fantastical') && r.extra.includes('unexpected') && !r.extra.includes('fantastical'), 'the two steps say different things')
    check(JSON.stringify(r.stack.stack) === '[1,3,2,4]' && !('parts' in r.stack), 'an old outfit (parts) is read as a stack: shoes, bottom, top, layer')
    check(JSON.stringify(r.dup) === '[5,6,7]', 'a stack has no repeats and no gaps')
    check(JSON.stringify(r.tag) === '["whimsical",null,"extra",null,null]', 'tags: drawn pieces at the level asked, never a find, never more than asked, never when plain')
    await page.close()
  }

  /* ---- the dial: Bring me more ---- */
  {
    const page = await open(browser, base, errors, 'more')
    await page.waitForSelector('[data-wd]')
    check((await page.getAttribute('[data-wd="plain"]', 'aria-checked')) === 'true', 'Bring me more: the dial starts on Plain')
    await page.click('[data-wd="whimsical"]')
    check((await page.getAttribute('[data-wd="whimsical"]', 'aria-checked')) === 'true' && (await page.getAttribute('[data-wd="plain"]', 'aria-checked')) === 'false', 'it moves to Wonderful, weird and whimsical')
    for (let i = 0; i < 8; i++) await page.click('[data-st="-1"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const req = await page.evaluate(() => window.__reqs[window.__reqs.length - 1])
    check(req.purpose === 'more' && req.whimsy === 'whimsical', `the fetch carries whimsy: ${req.whimsy}`)
    const tags = await page.$$eval('.pz .wh', (xs) => xs.map((x) => x.textContent))
    await page.waitForTimeout(900)
    const drawn = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].pieces.filter((p) => p.isNew))
    check(tags.length > 0 && tags.every((t) => t === 'whimsical'), `drawn pieces wear the tag (${tags.length})`)
    check(drawn.some((p) => !p.source && p.whimsy === 'whimsical') && drawn.filter((p) => p.source).every((p) => !p.whimsy) && drawn.filter((p) => p.whimsy).every((p) => !p.source), 'saved: drawn pieces keep whimsical, finds carry none', drawn.map((p) => [p.name, p.source && 1, p.whimsy]))
    check(drawn.some((p) => !p.source && p.whimsy === 'whimsical' && /Going for/.test(p.note)), "the companion's note says what they were going for", drawn.map((p) => p.note))
    const saved = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].whimsy)
    check(saved === 'whimsical', 'the choice is saved with the wardrobe')
    await page.click('#okdone')
    await page.click('#more')
    await page.waitForSelector('[data-wd]')
    check((await page.getAttribute('[data-wd="whimsical"]', 'aria-checked')) === 'true', 'asking again remembers the last choice')
    await page.click('[data-wd="extra"]')
    for (let i = 0; i < 8; i++) await page.click('[data-st="-1"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 30000 })
    const r2 = await page.evaluate(() => window.__reqs[window.__reqs.length - 1].whimsy)
    check(r2 === 'extra', 'A little extra goes with the next fetch')
    await page.click('#seenew')
    check((await page.$$eval('.pz .wh', (xs) => xs.filter((x) => x.textContent === 'a little extra').length)) > 0, 'a little extra pieces carry their own tag')
    await page.close()
  }

  /* ---- the dial: a new section ---- */
  {
    const page = await open(browser, base, errors, 'newsec')
    await page.waitForSelector('[data-wn]')
    check((await page.getAttribute('[data-wn="plain"]', 'aria-checked')) === 'true', 'a new section: the dial starts on Plain')
    await page.click('[data-wn="extra"]')
    await page.fill('#nsname', 'Garden party')
    await page.click('#nsgo')
    await page.waitForSelector('#nsopen', { timeout: 60000 })
    const req = await page.evaluate(() => window.__reqs[window.__reqs.length - 1])
    check(req.purpose === 'new-section' && req.whimsy === 'extra', 'a new section sends whimsy: extra')
    await page.close()
  }

  /* ---- stacks ---- */
  {
    const page = await open(browser, base, errors, 'outfits', true)
    await page.waitForSelector('.ocard')
    const cards = await page.$$eval('.ocard b', (xs) => xs.map((x) => x.textContent))
    check(cards.includes('Old plain') && cards.includes('Old layered'), `older saved outfits still show (${cards.join(', ')})`)
    await page.click('.ocard:has-text("Old plain")')
    await page.waitForSelector('#stk li')
    check((await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent))).join() === 'Tops,Bottoms & skirts,Shoes', 'an old outfit opens as a stack: top over bottom over shoes', await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent)))
    await page.click('#ocancel')
    await page.click('.ocard:has-text("Old layered")')
    await page.waitForSelector('#stk li')
    check((await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent))).join() === 'Layers,Tops,Bottoms & skirts', 'an old outfit with a layer: the layer is outermost', await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent)))
    await page.click('#ocancel')

    await page.click('#onew')
    await page.click('[data-pk="9001"]')
    check(/only with a layer/.test(await page.textContent('#owhy')) || /Pick at least/.test(await page.textContent('#owhy')), 'a "with a layer" tank alone cannot be saved')
    await page.click('[data-pk="9002"]')
    await page.fill('#oname', 'Slipping off one shoulder')
    check(!(await page.isDisabled('#osave')) && (await page.$('#owhy')) === null, 'a shirt over the tank satisfies it (no layer from Layers needed)')
    check((await names(page)).join() === 'Oversized shirt,Sheer tank', 'outermost first: the shirt, then the tank')
    await page.click('#stk li:first-child [data-mv="-1"]')
    check((await names(page)).join() === 'Sheer tank,Oversized shirt' && (await page.isDisabled('#osave')) && /only with a layer/.test(await page.textContent('#owhy')), 'putting the tank over the shirt leaves the tank bare: save blocked, and it says why')
    await page.click('#stk li:first-child [data-mv="-1"]')
    check((await names(page)).join() === 'Oversized shirt,Sheer tank' && !(await page.isDisabled('#osave')), 'moving the tank back under the shirt works, and it can be saved again')
    await page.click('[data-pt="shoes"]'); await page.click('#prail [data-pk]')
    check((await page.$$eval('#stk li small', (xs) => xs.map((x) => x.textContent))).slice(-1)[0] === 'Shoes', 'shoes join at the bottom of the stack')
    await page.click('#osave')
    await page.waitForSelector('.ocard:has-text("Slipping off one shoulder")')
    await page.waitForTimeout(900)
    const o = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam.wardrobes[0].outfits)
    const mine = o.find((x) => x.name === 'Slipping off one shoulder')
    check(mine && JSON.stringify(mine.stack.filter((x) => x > 9000)) === '[9001,9002]', 'saved as a stack, tank under shirt', o)
    check(o.every((x) => Array.isArray(x.stack) && !('parts' in x)) && o.length === 3, 'every saved outfit, old ones too, is a stack now (nothing lost)', o)
    check(JSON.stringify(o.find((x) => x.name === 'Old plain').stack) === JSON.stringify(await page.evaluate(() => [window.__ids.shoes, window.__ids.bottom, window.__ids.top])), 'an old outfit kept all its pieces, in order')
    await page.close()
  }

  /* ---- the companion's outfit, laid out as a stack ---- */
  {
    const page = await open(browser, base, errors, 'outfits', true)
    await page.waitForSelector('.ocard')
    await page.click('#oask')
    await page.waitForSelector('#osave:not([disabled])', { timeout: 20000 })
    const n = await page.$$eval('#stk li', (xs) => xs.length)
    check(n >= 2, `the companion's outfit lays out as a stack (${n} pieces)`)
    await page.close()
  }

  check(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join(' | ') : ''}`)
  await browser.close(); server.close()
  console.log(failed ? `${failed} failed` : 'all passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
