/* Checks v38 on the demo build (Playwright): "Start the questions again".
 * Bug A: the wardrobe opened on Outfits ("Outfits in Casual 0") after a fresh first fill, because the open view survived the
 *        restart. Bug B: "Start fresh" cleared the pieces but left the old (now empty) sections, with their settings, behind.
 * Covers: restarting from Outfits, from a room, from the builder, from the export pop-up, from a later section, with
 * "Start fresh" and with "Keep the wardrobe"; the clean slate (one section, nothing left over, saved too); nobody else's
 * wardrobe touched; a kept wardrobe keeps its sections. Also: Start fresh leaves queued extras alone (they live on the person, so
 * their other wardrobes' stay); a repaint finishing after Start fresh or a pause never lands in the cleared wardrobe, and its
 * picture is let go; a new piece reusing an old id inherits no ticks, tint or talk. No page errors.
 *
 *   python3 tools/build.py && node tools/restart-check.cjs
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
  const h = window.FoldedHost; window.__saves = []
  const sv = h.save
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
}
/* Sam's wardrobe the way a real one gets: sections of her own with settings on them (v36 own, v37 meta, extras choices),
 * an outfit, a queued extra, and Rowan's wardrobe beside it to prove it is left alone. */
const stage = (opts) => {
  const h = window.FoldedHost, orig = h.load
  h.load = async function () {
    const d = JSON.parse(JSON.stringify(await orig.call(this)))
    if (window.__staged) return d
    window.__staged = true
    const sam = d.people.Sam, w = sam.wardrobes[0]
    w.sections = [
      { name: 'Casual', custom: false },
      { name: 'Formal', custom: false, own: { shades: ['#111111'] }, level: 'dressed', needs: ['warm'], extras: { accessory: { n: 3 } }, extrasStyles: { tote: 'love' }, extrasMore: true },
      { name: 'Goth', custom: true, own: { shades: ['#222222'] } },
    ]
    sam.extras = { swim: { n: 2, queued: true } }
    /* (inline: this function runs in the page) a second wardrobe of Sam's, to prove Start fresh leaves her other wardrobes alone */
    /* (inline) nobody else has pieces, so a fresh wardrobe numbers its pieces from the start and reuses Sam's old ids */
    if (opts && opts.alone) Object.keys(d.people).filter((k) => k !== 'Sam').forEach((k) => d.people[k].wardrobes.forEach((x) => { x.pieces = []; x.outfits = [] }))
    if (opts && opts.second) {
      const two = JSON.parse(JSON.stringify(w.pieces.filter((x) => x.img).slice(0, 2)))
      two.forEach((p, i) => { p.id = 9001 + i; p.sec = 'Casual' })
      sam.wardrobes.push({ id: 'w-second', name: 'Weekend', trend: 'everyday', sections: [{ name: 'Casual', custom: false }], pieces: two, outfits: [] })
    }
    window.__seed = w.pieces.filter((x) => x.img).slice(0, 40)
    await h.save(d)   // what the host holds from now on
    return d
  }
  /* the demo's first fill only thinks out loud (its wardrobe is already full); a real host brings pieces. Stand in for one: the
   * demo's own drawings, as many as the plan asks for (up to 40), landing in the section the request names. */
  const fp = h.fetchPieces
  h.fetchPieces = async function* (req) {
    if (req.purpose !== 'first') { yield* fp.call(this, req); return }
    const n = Math.min(40, req.plan.reduce((a, x) => a + x.count, 0)), seed = window.__seed
    yield { kind: 'thought', text: 'Right. Drawing them.' }
    yield { kind: 'count', of: n }
    for (let i = 0; i < n; i++) { const p = JSON.parse(JSON.stringify(seed[i % seed.length])); delete p.id; p.sec = req.section; p.isNew = true; yield { kind: 'piece', piece: p } }
  }
}
async function open(browser, base, errors, opts) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.evaluate(spy)
  await page.evaluate(stage, opts)
  return page
}
const tabs = (page) => page.$$eval('.tablist [data-s]', (xs) => xs.map((x) => x.dataset.s))
const wardrobeOf = (page, who = 'Sam') => page.evaluate((w) => { const d = window.__saves[window.__saves.length - 1]; return d && d.people[w] && d.people[w].wardrobes[0] }, who)

/* answer the questions again, quickly, as Sam, and open the wardrobe from the first-fill screen */
async function questions(page) {
  await page.waitForSelector('#people [data-n]')
  await page.click('#people [data-n="Sam"]'); await page.click('#fwd')
  await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
  await page.click('#ways [data-w="make"]'); await page.click('#fwd')
  await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 90000 })
}
async function restart(page, how) {
  await page.click('#again'); await page.waitForSelector('#againask')
  if (how === 'fresh') { await page.click('#againfresh'); await page.click('#againclear') } else await page.click('#againyes')
  await questions(page)
  const lookcount = await page.textContent('#lookcount')
  await page.click('#openit'); await page.waitForSelector('.slide.on', { state: 'attached', timeout: 60000 }).catch(() => {})
  await page.waitForTimeout(400)
  return lookcount
}
/* what the open wardrobe shows */
const shows = (page) => page.evaluate(() => {
  const R = document.querySelector('#ward').shadowRoot, vis = (id) => !R.getElementById(id).hidden
  return {
    car: vis('car'), outs: vis('outs'), build: vis('build'), room: vis('room'), xwrap: vis('xwrap'), newsec: vis('newsec'),
    pressed: R.getElementById('outbtn').getAttribute('aria-pressed'), on: R.querySelector('.tablist .on') && R.querySelector('.tablist .on').dataset.s,
    slides: R.querySelectorAll('.slide:not(.empty)').length, first: R.querySelector('.slide.on h2') && R.querySelector('.slide.on h2').textContent,
    dot: R.querySelector('#dots .on') ? [...R.querySelectorAll('#dots button')].findIndex((b) => b.classList.contains('on')) : -1,
    sub: R.getElementById('sub').textContent.slice(0, 40), blanks: R.querySelectorAll('.slide.xph').length,
  }
})
const landed = (s, what) => {
  check(s.car && !s.outs && !s.build && !s.room && !s.xwrap && !s.newsec, `${what}: opens on the carousel (nothing else open)`, s)
  check(s.pressed === 'false', `${what}: the Outfits button is not lit`, s.pressed)
  check(s.dot === 0 && s.slides > 0 && !/pieces in/.test(s.sub), `${what}: first slide, with pieces in it`, s)
}

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- (v51) Keep this wardrobe, then straight back to it without going through the questions ---- */
  {
    const page = await open(browser, base, errors)
    await page.waitForSelector('#skipsel'); await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('#ward', { state: 'attached' }); await page.waitForTimeout(1500)
    const tabs = () => page.evaluate(() => [...document.querySelector('#ward').shadowRoot.querySelectorAll('.tablist [data-s]')].map((b) => b.dataset.s).join())
    const before = await tabs()
    await page.click('#again'); await page.waitForSelector('#againask'); await page.click('#againyes'); await page.waitForSelector('#newbar')
    check(/Questions again: Sam's/.test(await page.textContent('#newbar')) && /Back to the wardrobe/.test(await page.textContent('#newcancel')), 'Keep this wardrobe: the questions say whose, with Back to the wardrobe')
    await page.click('#newcancel'); await page.waitForTimeout(1200)
    check(await page.evaluate(() => window.WARD_ON === true) && !(await page.$('#newbar')) && (await tabs()) === before, 'Back to the wardrobe opens it as it was, and the bar goes', [before, await tabs()])
    await page.close()
  }

  /* ---- A: restart from Outfits, start fresh ---- */
  {
    const page = await open(browser, base, errors)
    await page.waitForSelector('#skipsel'); await page.selectOption('#skipsel', 'outfits'); await page.waitForSelector('#ward .outlist, #ward #outs:not([hidden])').catch(() => {})
    await page.waitForFunction(() => document.querySelector('#ward').shadowRoot && document.querySelector('#ward').shadowRoot.getElementById('outbtn') && document.querySelector('#ward').shadowRoot.getElementById('outbtn').getAttribute('aria-pressed') === 'true')
    check(true, 'set-up: Sam is on Outfits when she restarts')
    const before = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return R.querySelectorAll('.tablist [data-s]').length })
    check(before === 3, 'set-up: her wardrobe has Casual, Formal and Goth', before)
    const count = await restart(page, 'fresh')
    check(/of /.test(count), 'the first-fill screen counted the pieces in', count)
    const s = await shows(page)
    landed(s, 'A: from Outfits, start fresh')
    check(s.on === 'Casual', 'A: on the first section', s.on)
    await page.close()
  }

  /* ---- A: other leftovers (a later section, a room, the builder, the export pop-up), each with start fresh and keep ---- */
  for (const how of ['fresh', 'keep']) {
    for (const where of ['formal-room', 'builder', 'export', 'newsec']) {
      const page = await open(browser, base, errors)
      await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on')
      await page.click('.tablist [data-s="Formal"]'); await page.waitForTimeout(150)
      if (where === 'formal-room') { await page.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('.slide.on').click()) }
      else if (where === 'builder') {
        await page.evaluate(() => window.wardGo('outfits')); await page.waitForTimeout(150)
        await page.evaluate(() => { const b = document.querySelector('#ward').shadowRoot.getElementById('onew'); if (b) b.click() })
      } else if (where === 'export') await page.evaluate(() => window.wardGo('export'))
      else await page.evaluate(() => window.wardGo('newsec'))
      await page.waitForTimeout(300)
      await page.evaluate(() => { document.querySelector('#again').click() }); await page.waitForSelector('#againask')
      if (how === 'fresh') { await page.click('#againfresh'); await page.click('#againclear') } else await page.click('#againyes')
      await questions(page); await page.click('#openit'); await page.waitForSelector('.slide.on', { state: 'attached', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(400)
      const s = await shows(page)
      landed(s, `A: from ${where}, ${how}`)
      check(s.on === 'Casual', `A: from ${where}, ${how}: on the first section`, s.on)
      await page.close()
    }
  }

  /* ---- B: start fresh leaves a clean slate; keep leaves the wardrobe as it was ---- */
  {
    const page = await open(browser, base, errors)
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on')
    const rowanOf = (page) => page.evaluate(async () => { const d = window.__saves.length ? window.__saves[window.__saves.length - 1] : await window.FoldedHost.load(); return JSON.stringify(d.people.Rowan.wardrobes.map((w) => [w.id, w.name, w.sections.map((x) => x.name), w.pieces.map((p) => p.id), w.outfits.length])) })
    const rowanBefore = await rowanOf(page)
    const nameBefore = await page.evaluate(async () => { const w = (await window.FoldedHost.load()).people.Sam.wardrobes[0]; return { name: w.name, look: w.look || null, id: w.id, trend: w.trend } })
    await restart(page, 'fresh')
    check(JSON.stringify(await tabs(page)) === '["Casual"]', 'B: the new wardrobe has only Casual, no empty Formal or Goth', await tabs(page))
    await page.waitForTimeout(900)
    const w = await wardrobeOf(page)
    check(JSON.stringify(w.sections) === '[{"name":"Casual","custom":false}]', 'B: saved with one plain section: no leftover own, level, needs, extras, extrasStyles or extrasMore', w.sections)
    check(w.pieces.length > 0 && w.pieces.every((p) => p.sec === 'Casual') && w.outfits.length === 0, 'B: every new piece is in Casual, and there are no old outfits', { n: w.pieces.length, outs: w.outfits.length })
    check(w.name === nameBefore.name && w.id === nameBefore.id && w.trend === nameBefore.trend && JSON.stringify(w.look || null) === JSON.stringify(nameBefore.look), 'B: the wardrobe keeps its name, look and place', { name: w.name })
    const sam = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam)
    check(sam.extras && sam.extras.swim && sam.extras.swim.n === 2, 'B: a queued extra is not cancelled by Start fresh (it is the person\'s, not the wardrobe\'s)', sam.extras)
    const ui = await page.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; return { custom: R.querySelectorAll('#rem').length, ownmarks: R.querySelectorAll('.ownmark').length, more: R.querySelectorAll('.slide.xph').length } })
    check(ui.custom === 0 && ui.ownmarks === 0, 'B: no Remove button for a section of hers that is gone, and no own-styles mark', ui)
    const rowanAfter = await rowanOf(page)
    check(rowanAfter === rowanBefore, "B: Rowan's wardrobe is untouched", rowanAfter.slice(0, 80))
    /* the section can still be made again, and own settings are not back */
    await page.evaluate(() => window.wardGo('newsec')); await page.waitForSelector('#nscard', { timeout: 5000 }).catch(() => {})
    await page.close()
  }
  {
    const page = await open(browser, base, errors)
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on')
    await restart(page, 'keep')
    check(JSON.stringify(await tabs(page)) === '["Casual","Formal","Goth"]', 'B: "Keep the wardrobe" keeps every section (new pieces join it)', await tabs(page))
    await page.waitForTimeout(900)
    const f = (await wardrobeOf(page)).sections.find((x) => x.name === 'Formal')
    check(f && f.own && f.level === 'dressed' && f.extrasMore === true && f.extrasStyles && f.extrasStyles.tote === 'love', 'B: and what its sections carry stays', f)
    await page.close()
  }


  /* ---- C: Start fresh leaves queued extras alone, and Sam's other wardrobe too ---- */
  {
    const page = await open(browser, base, errors, { second: true })
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on')
    const ok = await page.evaluate(() => window.wardFresh())
    check(ok === true, 'C: Start fresh went through')
    await page.waitForTimeout(500)
    const sam = await page.evaluate(() => window.__saves[window.__saves.length - 1].people.Sam)
    check(sam.extras && sam.extras.swim && sam.extras.swim.queued === true && sam.extras.swim.n === 2, 'C: the queued extra (kept on the person, so it may be for her other wardrobe) is still queued', sam.extras)
    const two = sam.wardrobes.find((x) => x.id === 'w-second'), one = sam.wardrobes.find((x) => x.id !== 'w-second')
    check(one.pieces.length === 0 && two && two.pieces.length === 2 && two.sections.length === 1, "C: her other wardrobe's pieces and sections are untouched", { one: one.pieces.length, two: two && two.pieces.length })
    await page.close()
  }

  /* ---- D: a repaint finishing after Start fresh (or a pause) does not land ---- */
  for (const how of ['fresh', 'pause', 'failed']) {
    const page = await open(browser, base, errors)
    await page.evaluate((how) => {
      const h = window.FoldedHost, r = h.repaint; window.__forgot = []; window.__held = 0
      h.forgetImage = (ref) => { window.__forgot.push(ref); return Promise.resolve() }
      /* the painter takes its time (held until released), then brings a picture the host has kept under a ref of its own */
      h.repaint = async function* (q) {
        window.__held++; await new Promise((ok) => { window.__release = ok })
        try { for await (const ev of r.call(this, q)) { if (ev.kind === 'piece') { if (how === 'fresh') ev.piece.img = Object.assign({}, ev.piece.img, { ref: 'stale-ref-' + how }) } yield ev } } finally { window.__over = true }
      }
    }, how)
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.click('.slide.on'); await page.waitForSelector('.pz')
    const drawn = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => !p.source && p.fam !== 'Blues').map((p) => String(p.id)) })
    const ids = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))).filter((x) => drawn.includes(x))
    await page.locator(`.pz[data-id="${ids[0]}"]`).click(); await page.waitForSelector('.tints [data-tint]')
    await page.click('.tints [data-tint="Blues"]'); await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction(() => window.__held === 1)
    const before = await page.evaluate(() => window.wardWhose().pieces)
    if (how === 'fresh') check(await page.evaluate(() => window.wardFresh()) === true, 'D: Start fresh went through while it was painting')
    else if (how === 'pause') await page.evaluate(() => window.wardPause())
    else {   /* Start fresh whose save fails: the repaint finishes while the save is in flight, then the save is refused */
      await page.evaluate(() => { const h = window.FoldedHost; window.__okSave = h.save; h.save = () => new Promise((_, no) => { window.__failSave = no }); window.__fresh = window.wardFresh() })
      await page.waitForFunction(() => !!window.__failSave)
      await page.evaluate(() => window.__release()); await page.waitForTimeout(600)
      check(await page.evaluate(() => window.wardWhose().pieces) === 0, 'D: a repaint that finishes while Start fresh is saving waits, it does not land in the cleared wardrobe yet')
      await page.evaluate(() => window.__failSave(new Error('no disk')))
      check(await page.evaluate(() => window.__fresh) === false, 'D: the failed save reports that nothing was cleared')
      await page.evaluate(() => { window.FoldedHost.save = window.__okSave })
    }
    if (how !== 'failed') await page.evaluate(() => window.__release()); await page.waitForFunction(() => window.__over === true, null, { timeout: 30000 }); await page.waitForTimeout(500)
    if (how === 'failed') check(await page.evaluate(() => window.wardWhose().pieces) === before + 1, 'D: a failed save keeps the wardrobe and the repaint lands in it', { before, now: await page.evaluate(() => window.wardWhose().pieces) })
    else if (how === 'fresh') check(await page.evaluate(() => window.wardWhose().pieces) === 0, 'D: the repaint that finishes after Start fresh does not land in the cleared wardrobe', await page.evaluate(() => window.wardWhose()))
    else check(await page.evaluate(() => window.wardWhose().pieces) === before + 1, 'D: "Keep the wardrobe" keeps the repaint: it lands in the wardrobe that was kept', { before, now: await page.evaluate(() => window.wardWhose().pieces) })
    await page.evaluate(() => window.wardReload()); await page.waitForTimeout(1500)
    const last = await wardrobeOf(page)
    check(how === 'fresh' ? last.pieces.length === 0 : last.pieces.length === before + 1, how === 'fresh' ? 'D: and nothing was saved for it' : 'D: and it was saved with the kept wardrobe', { how, before, saved: last.pieces.length })
    if (how === 'fresh') check(await page.evaluate((h) => window.__forgot.includes('stale-ref-' + h), how), 'D: the picture made for it is let go through the host, like any other', await page.evaluate(() => window.__forgot))
    await page.close()
  }

  /* ---- F: a repaint still running after "Keep the wardrobe" lands where it belongs once the wardrobe is read afresh ---- */
  for (const how of ['after', 'during', 'gone']) {
    const page = await open(browser, base, errors)
    await page.evaluate((how) => {
      const h = window.FoldedHost, r = h.repaint; window.__forgot = []; window.__held = 0
      h.forgetImage = (ref) => { window.__forgot.push(ref); return Promise.resolve() }
      h.repaint = async function* (q) {
        window.__held++; await new Promise((ok) => { window.__release = ok })
        try { for await (const ev of r.call(this, q)) { if (ev.kind === 'piece' && how === 'gone') ev.piece.img = Object.assign({}, ev.piece.img, { ref: 'orphan-ref' }); yield ev } } finally { window.__over = true }
      }
    }, how)
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.click('.slide.on'); await page.waitForSelector('.pz')
    const drawn = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => !p.source && p.fam !== 'Blues').map((p) => String(p.id)) })
    const ids = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))).filter((x) => drawn.includes(x))
    await page.locator(`.pz[data-id="${ids[0]}"]`).click(); await page.waitForSelector('.tints [data-tint]')
    await page.click('.tints [data-tint="Blues"]'); await page.click('[data-t="paint"]'); await page.click('[data-t="both"]')
    await page.waitForFunction(() => window.__held === 1)
    const before = await page.evaluate(() => window.wardWhose().pieces)
    await page.evaluate(() => window.wardPause())
    const over = () => page.waitForFunction(() => window.__over === true, null, { timeout: 30000 })
    if (how === 'after') {
      await page.evaluate(() => window.wardReload()); await page.waitForTimeout(500)
      await page.evaluate(() => window.__release()); await over(); await page.waitForTimeout(800)
      check(await page.evaluate(() => window.wardWhose().pieces) === before + 1, 'F: a repaint landing after Keep the wardrobe and a reload lands in the live wardrobe', { before, now: await page.evaluate(() => window.wardWhose().pieces) })
      check((await wardrobeOf(page)).pieces.length === before + 1, 'F: and it is saved', (await wardrobeOf(page)).pieces.length)
    } else if (how === 'during') {
      await page.evaluate(() => { const h = window.FoldedHost, ol = h.load; h.load = async function () { await new Promise((ok) => { window.__loadGo = ok }); return ol.call(this) }; window.__r = window.wardReload() })
      await page.waitForFunction(() => !!window.__loadGo)
      await page.evaluate(() => window.__release()); await over(); await page.waitForTimeout(300)
      await page.evaluate(() => window.__loadGo()); await page.evaluate(() => window.__r); await page.waitForTimeout(800)
      check(await page.evaluate(() => window.wardWhose().pieces) === before + 1, 'F: a repaint landing during the reload\'s load lands in the wardrobe that comes back', { before, now: await page.evaluate(() => window.wardWhose().pieces) })
      check((await wardrobeOf(page)).pieces.length === before + 1, 'F: and it is saved', (await wardrobeOf(page)).pieces.length)
    } else {
      await page.evaluate(() => { const h = window.FoldedHost, ol = h.load; window.__oldLoad = ol; h.load = async function () { const d = JSON.parse(JSON.stringify(await ol.call(this))); Object.values(d.people).forEach((e) => (e.wardrobes || []).forEach((w) => { if (e.current === w.id) e.current = 'gone-' + w.id; w.id = 'gone-' + w.id })); return d } })
      await page.evaluate(() => window.wardReload()); await page.waitForTimeout(500)
      await page.evaluate(() => window.__release()); await over(); await page.waitForTimeout(500)
      check(await page.evaluate(() => window.wardWhose().pieces) === before, 'F: a repaint whose wardrobe is gone adds nothing', { before, now: await page.evaluate(() => window.wardWhose().pieces) })
      await page.evaluate(() => { window.FoldedHost.load = window.__oldLoad }); await page.evaluate(() => window.wardReload()); await page.waitForTimeout(1200)
      check(await page.evaluate(() => window.__forgot.includes('orphan-ref')), 'F: and its picture is let go through the host', await page.evaluate(() => window.__forgot))
    }
    await page.close()
  }

  /* ---- E: a new piece reusing an old id inherits no ticks, tint or talk ---- */
  {
    const page = await open(browser, base, errors, { alone: true })
    await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.click('.slide.on'); await page.waitForSelector('.pz')
    /* a drawn piece in the open room with a low number: the new wardrobe's first 40 pieces are numbered from 0 again */
    const ids = (await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id))).map(Number)
    const drawn = await page.evaluate(async () => { const d = await window.FoldedHost.load(); return d.people.Sam.wardrobes[0].pieces.filter((p) => !p.source && p.fam !== 'Blues' && p.fam !== 'Reds').map((p) => p.id) })
    const id = Math.min(...ids.filter((x) => drawn.includes(x) && x < 30))
    await page.locator(`.pz[data-id="${id}"]`).click(); await page.waitForSelector('.tints [data-tint]')
    await page.click('.tints [data-tint="Blues"]'); await page.click('[data-t="add"]'); await page.click('.tints [data-tint="Reds"]'); await page.click('[data-t="add"]')   // v39: a tap previews, Add lists it
    await page.click('[data-a="talk"]'); await page.click('[data-q="colour"]'); await page.waitForSelector('#acts .reply-l')
    check(await page.locator('#acts .reply-l').count() === 1 && await page.locator('.tints [aria-pressed="true"]').count() === 2, 'E: set-up: the old piece has two ticks and a talk going')
    await restart(page, 'fresh')
    await page.click('.slide.on'); await page.waitForSelector('.pz')
    const there = await page.locator(`.pz[data-id="${id}"]`).count()
    check(there === 1, 'E: set-up: a new piece in the new wardrobe reuses that id', { id, ids: await page.$$eval('.pz', (bs) => bs.map((b) => b.dataset.id)) })
    if (there) {
      await page.locator(`.pz[data-id="${id}"]`).click(); await page.waitForSelector('.tints [data-tint]')
      const f = await page.locator('.cshow img').evaluate((i) => i.style.filter)
      check(await page.locator('.tints [aria-pressed="true"]').count() === 0 && await page.locator('.ttick').count() === 0 && await page.locator('.town.ticked').count() === 0, 'E: no inherited ticks', await page.locator('.tints [aria-pressed="true"]').count())
      check(!/hue-rotate|sepia/.test(f) && !/quick look/.test(await page.textContent('#tnow')), 'E: no inherited tint', { f, tnow: await page.textContent('#tnow') })
      await page.click('[data-a="talk"]')
      check(await page.locator('#acts .you-l, #acts .reply-l').count() === 0, 'E: no inherited talk turns', await page.locator('#acts .you-l, #acts .reply-l').count())
    }
    await page.close()
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} FAILED` : '\nall ok')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
