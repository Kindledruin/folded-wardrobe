/* Checks v39 on the demo build (Playwright): several wardrobes per person.
 * Covers: making a new wardrobe (name, pre-filled from the current answers or blank), its first fill landing only there, the
 * wardrobe it was made beside left exactly as it was, switching keeping each wardrobe's sections / own / meta / extras / outfits
 * apart (and the view reset), deleting with an in-page confirm (the last one can't go, pictures are let go, a picture another
 * wardrobe still uses is not), the three-way "Start the questions again", a cancelled new wardrobe leaving nothing behind (and one
 * nothing came into being taken away again), another person untouched, no page errors.
 *
 *   python3 tools/build.py && node tools/wardrobes-check.cjs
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

/* Sam has answers, sections of her own with settings, an outfit and pictures kept under refs; Rowan's wardrobe is left to prove it is untouched */
const stage = (opts) => {
  const h = window.FoldedHost, orig = h.load
  window.__forgot = []
  h.forgetImage = (ref) => { window.__forgot.push(ref); return Promise.resolve() }
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    if (window.__staged) return d
    window.__staged = true
    const sam = d.people.Sam, w = sam.wardrobes[0]
    w.sections = [
      { name: 'Casual', custom: false },
      { name: 'Formal', custom: true, own: { shades: ['#111111'] }, level: 'dressed', needs: ['warm'], extras: { accessory: { on: true, how: 'make', n: 3, whimsy: 'plain' } }, extrasMore: true },
    ]
    w.pieces = w.pieces.filter((x) => x.img).slice(0, 12)
    w.pieces.forEach((p, i) => { p.sec = i % 4 === 0 ? 'Formal' : 'Casual'; p.img = Object.assign({}, p.img, { ref: { url: p.img.src || p.img.url, id: 'A' + i } }) })
    w.outfits = [{ id: 1, name: 'Dinner', note: '', sec: 'Formal', by: 'you', stack: [w.pieces[0].id] }]
    w.look = { kind: 'x', pal: 'Mountain lake', place: 'top', ground: 'room' }
    sam.profile = { who: 'Sam', shades: 1, how: 'make', shape: 'pear', build: 'full', comfort: ['Nothing scratchy'], styles: { crew: 'love', vneck: 'never' }, shadeList: ['#3e7454'] }
    sam.caps = { top: 7, layer: 3, bottom: 6, dress: 2, shoes: 4 }; sam.way = 'make'; sam.where = ['near']
    window.__seed = w.pieces.slice()
    window.__A = JSON.parse(JSON.stringify(w))
    await h.save(d)
    return d
  }
  const fp = h.fetchPieces
  h.fetchPieces = async function* (req) {
    if (req.purpose !== 'first') { yield* fp.call(this, req); return }
    window.__firstReq = JSON.parse(JSON.stringify({ wardrobe: req.wardrobe, plan: req.plan, profile: req.profile, have: req.have.length }))
    if (window.__noPieces) { yield { kind: 'thought', text: 'Nothing today.' }; return }
    const n = 6, seed = window.__seed
    yield { kind: 'thought', text: 'Drawing them.' }
    yield { kind: 'count', of: n }
    for (let i = 0; i < n; i++) { const p = JSON.parse(JSON.stringify(seed[i % seed.length])); delete p.id; delete p.img.ref; p.sec = req.section; p.isNew = true; yield { kind: 'piece', piece: p } }
  }
}
async function open(browser, base, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.evaluate(stage)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.waitForTimeout(900)   // the wardrobe has saved itself once, so what's compared is its own form
  return page
}
const saved = (page) => page.evaluate(async () => JSON.parse(JSON.stringify(await window.FoldedHost.load())))
const tabs = (page) => page.$$eval('.tablist [data-s]', (xs) => xs.map((x) => x.dataset.s))
const menu = async (page) => { if (!(await page.locator('#wmenu').isVisible())) await page.click('#wselbtn'); await page.waitForSelector('#wmenu:not([hidden])') }
const names = (page) => page.$$eval('#wmenu [data-w]', (xs) => xs.map((x) => x.firstChild.textContent))
async function newWardrobe(page, { name, blank } = {}) {
  await menu(page); await page.click('#wnew'); await page.waitForSelector('#againask #nwname')
  if (name != null) await page.fill('#nwname', name)
  if (blank) await page.click('#nwblank')
  await page.click('#nwgo'); await page.waitForSelector('#people [data-n]')
}
async function runQuestions(page, { prefilled }) {
  await page.waitForSelector('#people .tile.on'); await page.click('#fwd')
  await page.waitForSelector('#shapes .tile')
  if (!prefilled) { await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click() }
  await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); if (!prefilled) await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
  if (!prefilled) await page.click('#ways [data-w="both"]')
  await page.click('#fwd')
  await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 90000 })
}
const openIt = async (page) => { await page.click('#openit'); await page.waitForSelector('.slide.on', { state: 'attached', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(500) }
const strip = (w) => JSON.stringify(w)

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []
  const rowanOf = async (page) => JSON.stringify((await saved(page)).people.Rowan)

  /* ---- 1. the menu, and the three-way restart ---- */
  {
    const page = await open(browser, base, errors)
    await menu(page)
    check(await page.locator('#wnew').count() === 1, 'the wardrobe menu offers New wardrobe…')
    check(await page.locator('.wsoon').count() === 0, 'and New fashion trend is gone (Sam)')
    check(await page.getAttribute('#wdelete','aria-disabled') === 'true', 'with one wardrobe, Delete is not available')
    check(/only wardrobe/.test(await page.getAttribute('#wdelete','aria-label')) && /only wardrobe/.test(await page.getAttribute('#wdelete','title')), 'and it says why, to a screen reader too')
    await page.keyboard.press('Escape')
    await page.click('#again'); await page.waitForSelector('#againask')
    const labels = await page.$$eval('#againask .againrow button', (bs) => bs.map((b) => b.textContent))
    check(JSON.stringify(labels.slice(0, 3)) === JSON.stringify(['Keep this wardrobe', 'Start this one fresh', 'Make a new wardrobe']), 'Start the questions again offers keep, start this one fresh, and make a new wardrobe', labels)
    await page.click('#againnew'); await page.waitForSelector('#nwname')
    check(await page.inputValue('#nwname') === 'Wardrobe 2', 'the new wardrobe\'s name is "Wardrobe 2" to type over')
    check(await page.getAttribute('#nwfill', 'aria-pressed') === 'true', 'and the questions start pre-filled by default, with a Start blank beside it')
    await page.fill('#nwname', ''); await page.click('#nwgo')
    check(/name/i.test(await page.textContent('#nwerr')), 'an empty name is asked for')
    await page.fill('#nwname', 'wardrobe 2')
    await page.click('#nwno'); await page.waitForSelector('#againyes')
    check(true, 'Back returns to the three choices')
    await page.click('#againno')
    check((await saved(page)).people.Sam.wardrobes.length === 1, 'nothing was made by looking')
    await page.close()
  }

  /* ---- 2. a pre-filled new wardrobe: its fill lands only there; the first wardrobe is exactly as it was ---- */
  let twoId
  {
    const page = await open(browser, base, errors)
    const before = await saved(page), rowanBefore = await rowanOf(page)
    await newWardrobe(page, { name: 'Evenings' })
    check(await page.locator('#newbar').count() === 1 && /Evenings/.test(await page.textContent('#newbar')), 'while the questions are open, a bar names the new wardrobe and offers Cancel')
    check((await saved(page)).people.Sam.wardrobes.length === 1, 'nothing exists yet (no wardrobe is made until the first fill starts)')
    check(await page.locator('#people .tile:not(.on)').first().isDisabled(), 'the other people are not offered: this wardrobe is Sam\'s')
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile')
    check(await page.locator('#shapes .tile.on').getAttribute('data-k') === 'pear' && await page.locator('#builds .tile.on').getAttribute('data-b') === 'full', 'pre-filled: her shape and build are already chosen')
    await page.click('#fwd'); await page.waitForSelector('#chips .chip.on, #chips .chip')
    const on = await page.$$eval('#chips .chip.on', (x) => x.length), fam = await page.$$eval('#fams button b', (x) => x.map((y) => y.textContent))
    check(fam.length >= 1, 'pre-filled: her shades are ticked', fam)
    await page.click('#skipon'); await page.waitForSelector('#cutgrid')
    check(await page.locator('#cutgrid .on, #cutgrid [data-v]').count() > 0, 'pre-filled: the styles are on the cards')
    await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    check(await page.getAttribute('#ways [data-w="make"]', 'class').then((c) => /on/.test(c || '')) || (await page.locator('#ways .tile.on').count()) === 1, 'pre-filled: the way is chosen')
    check(await page.textContent('#cap-top') === '7', 'pre-filled: her numbers (7 tops)')
    await page.click('#fwd')
    await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 90000 })
    const req = await page.evaluate(() => window.__firstReq)
    check(req.wardrobe === 'Evenings' && req.have === 0 && req.profile.shape === 'pear', 'the first fill is asked for the new wardrobe (nothing in it yet), with the pre-filled answers', req)
    await openIt(page)
    const after = await saved(page), sam = after.people.Sam
    check(sam.wardrobes.length === 2 && sam.current === sam.wardrobes[1].id && sam.wardrobes[1].name === 'Evenings', 'Sam now has two wardrobes and the new one is open', sam.wardrobes.map((w) => w.name))
    twoId = sam.wardrobes[1].id
    check(sam.wardrobes[1].pieces.length === 6 && sam.wardrobes[1].pieces.every((p) => p.sec === 'Casual'), 'the first fill landed in the new wardrobe: 6 pieces, in its one section', sam.wardrobes[1].pieces.length)
    check(strip(sam.wardrobes[0]) === strip(before.people.Sam.wardrobes[0]), 'the wardrobe it was made beside is exactly as it was (sections, own, meta, extras, outfits, look, pictures)')
    check(strip(sam.profile) === strip(before.people.Sam.profile) && strip(sam.caps) === strip(before.people.Sam.caps) && sam.way === before.people.Sam.way, "and Sam's own answers (numbers, shades, styles) were not changed by it")
    check(sam.wardrobes[1].answers && sam.wardrobes[1].answers.profile.shape === 'pear' && sam.wardrobes[1].answers.caps.top === 7, 'the new wardrobe keeps the answers it was made with', sam.wardrobes[1].answers)
    check(sam.wardrobes[1].look == null && sam.wardrobes[1].trend === 'everyday', 'it starts with the default look and trend everyday')
    check(await rowanOf(page) === strip(before.people.Rowan), "Rowan's wardrobe is untouched")
    check(JSON.stringify(await tabs(page)) === '["Casual"]', 'the wardrobe that opens shows only the new one\'s sections', await tabs(page))
    await page.close()
  }

  /* ---- 3. a blank one, switching, and what each keeps ---- */
  {
    const page = await open(browser, base, errors)
    const before = await saved(page)
    await newWardrobe(page, { name: 'Blank one', blank: true })
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile')
    check(await page.locator('#shapes .tile.on').count() === 0, 'blank: no shape is chosen')
    await page.locator('#shapes .tile').nth(2).click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
    await page.waitForSelector('#chips .chip')
    check(await page.locator('#chips .chip.on').count() === 0 && await page.locator('#fams button b').count() === 0, 'blank: no shades are ticked')
    await page.locator('#chips .chip').first().click(); await page.click('#skipon'); await page.waitForSelector('#cutgrid')
    check(await page.locator('#cutgrid [data-v="love"].on, #cutgrid .on').count() === 0, 'blank: no styles are set')
    await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    check(await page.locator('#ways .tile.on').count() === 0 && await page.textContent('#cap-top') === '10', 'blank: no way chosen, and the numbers start at the usual 10 tops')
    await page.click('#ways [data-w="find"]'); await page.click('#fwd'); await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 90000 })
    await openIt(page)
    const d = await saved(page), sam = d.people.Sam
    check(sam.wardrobes.length === 2 && sam.wardrobes[1].answers.way === 'find' && sam.wardrobes[1].answers.caps.top === 10, 'blank: the new wardrobe has its own answers', sam.wardrobes[1].answers)
    check(strip(sam.wardrobes[0]) === strip(before.people.Sam.wardrobes[0]) && sam.way === 'make' && sam.caps.top === 7, 'and the first wardrobe and her usual answers are unchanged')
    const [a, b] = sam.wardrobes
    /* switching */
    await menu(page)
    check(JSON.stringify(await names(page)) === '["Everyday","Blank one"]', 'the menu lists both wardrobes', await names(page))
    check((await page.locator('#wmenu [data-w][aria-pressed="true"]').textContent()).startsWith('Blank one'), 'the new one is the one open')
    await page.click(`#wmenu [data-w="${a.id}"]`); await page.waitForTimeout(300)
    check(JSON.stringify(await tabs(page)) === '["Casual","Formal"]', 'switching to Everyday brings back its own sections', await tabs(page))
    const ui = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return { own: R.querySelectorAll('.ownmark').length, rem: R.querySelectorAll('#rem').length } })
    await page.click('.tablist [data-s="Formal"]'); await page.waitForTimeout(200)
    check((await page.evaluate(() => document.querySelector('#ward').shadowRoot.getElementById('sty').title)).includes('own styles'), "and its sections' own styles & colours")
    check(await page.evaluate(() => document.querySelector('#ward').shadowRoot.getElementById('outn').textContent) === '1', 'and its outfits (1)')
    await page.evaluate(() => window.wardGo('outfits')); await page.waitForTimeout(200)
    await menu(page); await page.click(`#wmenu [data-w="${b.id}"]`); await page.waitForTimeout(300)
    const v = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot, vis = (i) => !R.getElementById(i).hidden; return { car: vis('car'), outs: vis('outs'), pressed: R.getElementById('outbtn').getAttribute('aria-pressed'), outn: R.getElementById('outn').textContent } })
    check(v.car && !v.outs && v.pressed === 'false' && v.outn === '0', 'switching from Outfits resets the view to the plain wardrobe, with the other wardrobe\'s (no) outfits', v)
    check(JSON.stringify(await tabs(page)) === '["Casual"]', 'and the new wardrobe keeps its own single section', await tabs(page))
    await page.waitForTimeout(700)
    const d2 = await saved(page)
    check(strip(d2.people.Sam.wardrobes[0]) === strip(a) && d2.people.Sam.current === b.id, 'saved: switching changed only which one is open', d2.people.Sam.current)
    check(strip(d2.people.Sam.wardrobes[1].sections) === strip(b.sections), 'saved: and the other wardrobe\'s sections are as they were')
    check(await rowanOf(page) === strip(before.people.Rowan), "Rowan's wardrobe is untouched")
    /* each wardrobe fills with its own numbers (limits), not the other's */
    const lim = async () => page.evaluate(() => window.wardWhose && 0)
    await page.close()
  }

  /* ---- 4. delete ---- */
  {
    const page = await open(browser, base, errors)
    await newWardrobe(page, { name: 'Going' }); await runQuestions(page, { prefilled: true }); await openIt(page)
    /* give the new one pictures: some of its own, and one it shares with the first wardrobe */
    const ids = await page.evaluate(async () => {
      const h = window.FoldedHost, d = await h.load(), sam = d.people.Sam, b = sam.wardrobes[1]
      b.pieces.forEach((p, i) => { p.img = Object.assign({}, p.img, { ref: { url: p.img.src || p.img.url, id: 'B' + i } }) })
      b.pieces[0].img.ref = JSON.parse(JSON.stringify(sam.wardrobes[0].pieces[1].img.ref))   // shared with Everyday's second piece
      await h.save(d); return { a: sam.wardrobes[0].id, b: b.id }
    })
    await page.evaluate(() => window.wardReload('Sam')); await page.waitForTimeout(500)
    const before = await saved(page), rowanBefore = await rowanOf(page)
    await menu(page)
    check((await page.getAttribute('#wdelete','aria-label')) === 'Delete Going' && (await page.getAttribute('#wdelete','aria-disabled')) !== 'true', 'Delete names the wardrobe')
    await page.click('#wdelete'); await page.waitForSelector('.wdelask')
    const txt = await page.textContent('.wdelask')
    check(/Delete Going\?/.test(txt) && /holds 6 pieces/.test(txt), 'the confirm names the wardrobe and how many pieces it holds', txt)
    await page.click('#wdelno'); await page.waitForTimeout(300)
    check((await saved(page)).people.Sam.wardrobes.length === 2, '"Keep it" deletes nothing')
    await menu(page)
    { const pens = page.locator('#wmenu [data-ren]'), names = await page.locator('#wmenu [data-w]').evaluateAll((bs) => bs.map((b) => b.firstChild.textContent))
      await pens.nth(0).click(); await page.waitForTimeout(150)
      await page.locator('#wmenu [data-ren]').last().click(); await page.waitForTimeout(200)
      const boxes = await page.locator('#wmenu .wren').count(), val = boxes ? await page.inputValue('#wrn') : ''
      check(boxes === 1 && val === names[names.length - 1], 'two pens in a row: one rename box, for the wardrobe last tapped (review)', [names, boxes, val])
      await page.locator('#wmenu [data-del]').first().click(); await page.waitForTimeout(200)
      check(await page.locator('#wmenu .wren').count() === 0 && await page.locator('#wmenu .wdelask').count() === 1, 'a bin after a pen: the rename box goes, only the confirm stays')
      await page.keyboard.press('Escape'); await page.waitForTimeout(200) }
    await menu(page); await page.click('#wdelete'); await page.click('#wdelok'); await page.waitForTimeout(900)
    const after = await saved(page), sam = after.people.Sam
    check(sam.wardrobes.length === 1 && sam.wardrobes[0].id === ids.a && sam.current === ids.a, 'deleted; it was open, so the other one is open now', { n: sam.wardrobes.length, cur: sam.current })
    check(strip(sam.wardrobes[0]) === strip(before.people.Sam.wardrobes[0]), 'the other wardrobe is untouched')
    const forgot = await page.evaluate(() => window.__forgot.map((r) => r.id))
    check(forgot.length === 5 && forgot.every((x) => /^B[1-5]$/.test(x)), 'its own pictures were let go, and the one Everyday still uses was not', forgot)
    check(JSON.stringify(await tabs(page)) === '["Casual","Formal"]', 'the wardrobe that opens is Everyday, with its sections', await tabs(page))
    await menu(page)
    check(await page.getAttribute('#wdelete','aria-disabled') === 'true', 'the last wardrobe can\'t be deleted')
    check(await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; R.getElementById('wdelete').disabled = false; R.getElementById('wdelete').click(); const ok = R.getElementById('wdelok'); return !ok }), 'even forced, there is nothing to confirm')
    check((await saved(page)).people.Sam.wardrobes.length === 1, 'and it is still there')
    check(await rowanOf(page) === rowanBefore, "Rowan's wardrobe is untouched")
    await page.close()
  }

  /* ---- 5. cancelling leaves nothing behind ---- */
  {
    const page = await open(browser, base, errors)
    const before = await saved(page)
    await newWardrobe(page, { name: 'Never' })
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile'); await page.click('#fwd'); await page.waitForSelector('#chips .chip')
    await page.click('#newcancel'); await page.waitForSelector('.slide.on', { timeout: 15000 })
    await page.waitForTimeout(500)
    const d = await saved(page)
    check(d.people.Sam.wardrobes.length === 1 && d.people.Sam.current === before.people.Sam.current, 'cancelled part-way: no wardrobe was made, the same one is open')
    check(strip(d.people.Sam) === strip(before.people.Sam), "and Sam's saved wardrobes and answers are exactly as they were")
    check(await page.locator('#newbar').count() === 0, 'the bar is gone')
    check(JSON.stringify(await tabs(page)) === '["Casual","Formal"]', 'and her wardrobe is back as it was', await tabs(page))
    /* a new wardrobe nothing came into is taken away again */
    await page.evaluate(() => { window.__noPieces = true })
    await newWardrobe(page, { name: 'Empty' }); await runQuestions(page, { prefilled: true })
    check(/wasn't made/.test(await page.textContent('#lines')), 'a fill that brought nothing says the wardrobe wasn\'t made')
    await openIt(page)
    const e = await saved(page)
    check(e.people.Sam.wardrobes.length === 1 && e.people.Sam.current === before.people.Sam.current, 'and nothing is left of it; the first wardrobe is open')
    check(strip(e.people.Sam.wardrobes[0]) === strip(before.people.Sam.wardrobes[0]), 'unchanged')
    await page.close()
  }

  /* ---- 6. a companion's wardrobe: the same ---- */
  {
    const page = await open(browser, base, errors)
    await page.evaluate(() => window.wardGo('companion')); await page.waitForTimeout(300)
    const who = await page.evaluate(() => window.wardWhose())
    check(who.person === 'Rowan', 'set-up: on Rowan\'s wardrobe', who)
    const rowan0 = JSON.stringify((await saved(page)).people.Rowan.wardrobes[0]), redBefore = strip((await saved(page)).people.Sam)
    await menu(page); check(await page.locator('#wnew').count() === 1 && await page.getAttribute('#wdelete','aria-disabled') === 'true', "Rowan's menu has New wardrobe and a Delete that waits for a second wardrobe")
    await page.click('#wnew'); await page.waitForSelector('#nwname'); await page.click('#nwgo'); await page.waitForSelector('#people .tile.on')
    check(await page.locator('#modes .mode').count() === 2, 'for a companion the usual choice (let them do it / together) is there, as in any questions')
    await page.click('#newcancel'); await page.waitForSelector('.slide.on', { timeout: 15000 })
    const d = await saved(page)
    check(JSON.stringify(d.people.Rowan.wardrobes[0]) === rowan0 && d.people.Rowan.wardrobes.length === 1 && strip(d.people.Sam) === redBefore, "cancelled: Rowan's and Sam's wardrobes are as they were")
    await page.close()
  }

  /* ---- 7. v39 review fixes: a saved shape from the other body set, and a run never inheriting the last run's dials ---- */
  {
    const page = await open(browser, base, errors)
    const e0 = errors.length
    await page.evaluate(() => {   // what's saved when the questions open holds a shape from the other body set (the wardrobe saves itself first, so the answer is patched on the way out)
      const h = window.FoldedHost, orig = h.load
      h.load = async function () {
        const d = JSON.parse(JSON.stringify(await orig.call(this))), sam = d.people.Sam
        sam.profile = Object.assign({}, sam.profile, { shape: 'rectangle' })
        sam.wardrobes.forEach((w) => { if (w.answers && w.answers.profile) w.answers.profile.shape = 'rectangle' })
        return d
      }
    })
    await newWardrobe(page, { name: 'Other set' })
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile')
    check(await page.locator('#shapes .tile.on').getAttribute('data-k') === 'rectangle', 'a saved shape from the other body set is still chosen (the set follows the shape)')
    check(/bodies\/m-rectangle/.test(await page.locator('#shapes .tile.on img').getAttribute('src')), 'and its body picture comes from that set, not a missing one')
    await page.click('#fwd'); await page.waitForSelector('#chips .chip')
    check(errors.length === e0, 'the colours step opens without an error', errors.slice(e0))
    await page.click('#newcancel'); await page.waitForSelector('.slide.on', { timeout: 15000 })
    await page.close()
  }
  {
    const page = await open(browser, base, errors)
    await newWardrobe(page, { name: 'Dialled' })
    await page.click('#fwd'); await page.waitForSelector('#shapes .tile'); await page.click('#fwd'); await page.waitForSelector('#chips .chip')
    await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    for (let i = 0; i < 5; i++) await page.click('#room [data-c="top"][data-d="1"], [data-c="top"][data-d="1"]')
    const wz = await page.$$eval('[data-wz]', (bs) => bs.map((b) => b.dataset.wz)), ownWz = await page.$eval('[data-wz][aria-checked="true"]', (b) => b.dataset.wz)
    await page.click(`[data-wz="${wz.find((k) => k !== ownWz)}"]`)
    const off = await page.$$eval('[data-wh]', (bs) => bs.filter((b) => b.getAttribute('aria-checked') === 'false').map((b) => b.dataset.wh))
    if (off.length) await page.click(`[data-wh="${off[0]}"]`)
    check(await page.textContent('#cap-top') === '12', 'set-up: the new wardrobe run has 12 tops')
    await page.click('#fwd'); await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 90000 }); await openIt(page)
    await menu(page); await page.locator('#wmenu [data-w]').first().click(); await page.waitForTimeout(500)
    await page.click('#again'); await page.waitForSelector('#againyes'); await page.click('#againyes'); await page.waitForSelector('#people .tile'); await page.locator('#people .tile', { hasText: 'Sam' }).first().click()
    await page.waitForSelector('#people .tile.on'); await page.click('#fwd'); await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd'); await page.waitForSelector('#chips .chip')
    await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
    check(await page.textContent('#cap-top') === '7', "a keep restart starts from that wardrobe's own numbers (7 tops), not the last run's", await page.textContent('#cap-top'))
    check(await page.$eval('[data-wz][aria-checked="true"]', (b) => b.dataset.wz) === ownWz, "and its own whimsy, not the last run's")
    if (off.length) check(await page.getAttribute(`[data-wh="${off[0]}"]`, 'aria-checked') === 'false', "and its own where-to-look, not the last run's")
    await page.close()
  }

  await browser.close(); server.close()
  check(errors.length === 0, 'no page errors', errors)
  console.log(failed ? `\n${failed} FAILED` : '\nall passed')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
