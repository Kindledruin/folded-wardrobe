/* Checks v57 on the demo build (Playwright), with the demo host as it is:
 *   L1 a load that fails (once) during the first fill: Folded says so and NEVER calls save after it (nothing is wiped)
 *   S1 a save that fails during the first fill: said plainly, no empty wardrobe opened, "Try saving again" works
 *   S2 the guard (FoldedStore.guard): a bad load shape blocks saves; a failed save says why, a good one clears it
 *   P1 a save that fails as the questions start again (wardPause): the wardrobe stays open, the banner says why
 *   S3 the starter host: save rejects when storage throws, load rejects on unreadable text, null when nothing saved
 *   C1 Pinks and Blacks & whites pieces show in the colour sort and the filters, and export/import as themselves
 *   R1 export -> import gives equal pieces (shop, price, styles, made, by, family, note...)
 *
 *   python3 tools/build.py && node tools/v57-check.cjs      (APP_DIR=... serves another copy of app/)
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')
const APP = process.env.APP_DIR || path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' }
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const savedOf = (page) => page.evaluate(async () => JSON.parse(JSON.stringify(await window.FoldedHost.load())))
const menu = async (page) => { if (!(await page.locator('#wmenu').isVisible())) await page.click('#wselbtn'); await page.waitForSelector('#wmenu:not([hidden])') }
async function open(browser, base, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.waitForTimeout(900)
  return page
}
/* the questions, answered by hand, to the end of the first fill */
async function questions(page) {
  await page.waitForSelector('#people .tile'); if (!(await page.locator('#people .tile.on').count())) await page.locator('#people .tile').first().click()
  await page.click('#fwd')
  await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
  await page.click('#ways [data-w="both"]'); await page.click('#fwd')
  await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 120000 })
}

const spy = () => { const h = window.FoldedHost, sv = h.save; window.__saves = []; h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) } }
async function open(browser, base, errors, pre) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.evaluate(spy)
  if (pre) await page.evaluate(pre)
  await page.selectOption('#skipsel', 'wardrobe'); await page.waitForSelector('.slide.on'); await page.waitForTimeout(900)
  return page
}
/* the questions by hand, stopping before the last button so a failure can be set up first */
async function toWays(page) {
  await page.click('#again'); await page.waitForSelector('#againask'); await page.click('#againyes')
  await page.waitForSelector('#people .tile'); if (!(await page.locator('#people .tile.on').count())) await page.locator('#people .tile').first().click()
  await page.click('#fwd')
  await page.waitForSelector('#shapes .tile'); await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid'); await page.click('#skipon'); await page.waitForSelector('#ways .tile')
  await page.click('#ways [data-w="both"]')
}
const counts = (d) => ({ people: Object.keys(d.people).length, pieces: Object.values(d.people).reduce((a, e) => a + e.wardrobes.reduce((b, w) => b + w.pieces.length, 0), 0) })

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []

  /* ---- L1: load fails during the first fill ---- */
  {
    const page = await open(browser, base, errors)
    const before = counts(await savedOf(page))
    await toWays(page)
    await page.evaluate(() => { const h = window.FoldedHost, ol = h.load; let n = 0; window.__saves.length = 0; h.load = async function () { if (n++ === 0) throw new Error('disk hiccup'); return ol.call(this) } })
    await page.click('#fwd'); await page.waitForTimeout(4000)
    const saves = await page.evaluate(() => window.__saves)
    const worst = saves.length ? Math.min(...saves.map((d) => counts2(d))) : null
    function counts2(d) { return Object.values(d.people).reduce((a, e) => a + e.wardrobes.reduce((b, w) => b + w.pieces.length, 0), 0) }
    check(saves.length === 0, `L1 after a failed load, save is never called (was ${saves.length} saves, fewest pieces ${worst}, there were ${before.pieces})`)
    const said = await page.evaluate(() => document.body.innerText)
    check(/saved wardrobes couldn't be read, so nothing will be saved over them\. Close Folded and try again\./.test(said), 'L1 and it says so, plainly')
    check(await page.locator('#openit.ready').count() === 0, 'L1 and the wardrobe does not open on nothing')
    const kept = counts(await savedOf(page))
    check(kept.pieces === before.pieces && kept.people === before.people, 'L1 what was saved is untouched', { kept, before })
    await page.close()
  }

  /* ---- S1: save fails during the first fill ---- */
  {
    const page = await open(browser, base, errors)
    const before = counts(await savedOf(page))
    await toWays(page)
    await page.evaluate(() => { const h = window.FoldedHost, os = h.save; window.__full = true; h.save = function (d) { if (window.__full) return Promise.reject(new Error('storage is full')); return os.call(this, d) } })
    await page.click('#fwd'); await page.waitForTimeout(4000)
    const said = await page.evaluate(() => document.body.innerText)
    check(/Couldn't save: storage is full\. What's here is kept on screen; nothing's lost yet\./.test(said), 'S1 a failed save is said where she is, with the reason')
    check(await page.locator('#openit.ready').count() === 0 && await page.locator('#retrysave').count() === 1, 'S1 no empty wardrobe is opened: there is a "Try saving again" instead')
    await page.evaluate(() => { window.__full = false }); await page.click('#retrysave')
    await page.waitForSelector('#openit.ready:not([disabled])', { timeout: 30000 })
    check(!/Couldn't save/.test(await page.evaluate(() => document.body.innerText)), 'S1 once it saves, the message goes')
    const after = counts(await savedOf(page))
    check(after.pieces >= before.pieces && after.pieces > 0, 'S1 and what came in is saved', { after, before })
    await page.close()
  }

  /* ---- P1: a save that fails as the questions start again: the wardrobe stays open, nothing moves on ---- */
  {
    const page = await open(browser, base, errors)
    await page.evaluate(() => { const h = window.FoldedHost; h.save = () => Promise.reject(new Error('storage is full')) })
    await page.click('#again'); await page.waitForSelector('#againask'); await page.click('#againyes'); await page.waitForTimeout(800)
    check(await page.locator('#againask').count() === 1 && await page.locator('#ward.on').count() === 1, 'P1 Keep this wardrobe with a failed save: the wardrobe stays open')
    check(/Couldn't save: storage is full/.test(await page.evaluate(() => document.body.innerText)), 'P1 and the banner says why')
    await page.close()
  }

  /* ---- S2: the guard ---- */
  {
    const page = await open(browser, base, errors)
    const r = await page.evaluate(async () => {
      const mk = (load, save) => FoldedStore.guard({ load, save }), out = {}
      const a = mk(async () => ({ junk: 1 }), async () => {}); out.shapeRejects = await a.host.load().then(() => false, () => true); out.shapeBlocks = await a.host.save({}).then(() => false, () => true)
      const b = mk(async () => null, async () => {}); out.nullOk = (await b.host.load()) === null; out.nullSaves = await b.host.save({}).then(() => true, () => false)
      const c = mk(async () => undefined, async () => {}); out.undefOk = (await c.host.load()) === undefined
      const msgs = []; let full = true; const d = mk(async () => null, async () => { if (full) throw new Error('quota'); }); d.onProblem((m) => msgs.push(m))
      await d.host.save({}).catch(() => {}); full = false; await d.host.save({}); out.msgs = msgs
      const e = mk(async () => { throw new Error('x') }, async () => {}); await e.host.load().catch(() => {}); out.rejectBlocks = await e.host.save({}).then(() => false, () => true)
      return out
    })
    check(r.shapeRejects && r.shapeBlocks, 'S2 something that is not a saved object counts as unreadable and blocks saving', r)
    check(r.nullOk && r.undefOk && r.nullSaves, 'S2 null / undefined means nothing saved yet, and saving is fine', r)
    check(r.msgs.length === 2 && /^Couldn't save: quota\. What's here is kept on screen; nothing's lost yet\.$/.test(r.msgs[0]) && r.msgs[1] === '', 'S2 a failed save says why, and the next good one clears it', r.msgs)
    check(r.rejectBlocks, 'S2 a load that rejected blocks every later save')
    await page.close()
  }

  /* ---- S3: the starter host ---- */
  {
    const page = await browser.newPage(); page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${base}/starter.html`); await page.waitForFunction(() => window.FoldedHost)
    const r = await page.evaluate(async () => {
      const h = window.FoldedHost, out = {}
      localStorage.removeItem('folded.wardrobe.v1'); out.empty = await h.load()
      const set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new Error('full') }
      out.saveRejects = await h.save({ a: 1 }).then(() => false, (e) => e.message); Storage.prototype.setItem = set
      localStorage.setItem('folded.wardrobe.v1', '{not json'); out.badLoad = await h.load().then(() => 'resolved', () => 'rejected')
      localStorage.setItem('folded.wardrobe.v1', '{"people":{}}'); out.good = JSON.stringify(await h.load())
      localStorage.removeItem('folded.wardrobe.v1'); return out
    })
    check(r.empty === null && r.saveRejects === 'full' && r.badLoad === 'rejected' && r.good === '{"people":{}}', 'S3 starter: null when nothing saved, save rejects when storage throws, load rejects on unreadable text', r)
    await page.close()
  }

  /* ---- C1 / R1: ten colour families, and a backup that comes back whole ---- */
  {
    const page = await open(browser, base, errors, () => {
      const h = window.FoldedHost, ol = h.load
      h.load = async function () {
        const d = JSON.parse(JSON.stringify(await ol.call(this))), w = d.people.Sam.wardrobes[0], ps = w.pieces
        const a = ps.find((p) => p.type === 'top'), b = ps.find((p) => p.type === 'bottom'), c = ps.find((p) => p.type === 'shoes')
        Object.assign(a, { fam: 'Pinks', name: 'Rose knit', note: 'A soft one.', styles: ['square', 'jumper'], by: 'Rowan', made: { colour: 'dusty rose', fabric: 'wool', details: 'ribbed hem', fit: 'relaxed' }, source: { kind: 'found', label: 'Found at a shop', shop: 'Linen House', url: 'https://example.com/rose', price: '$89' } })
        Object.assign(b, { fam: 'Blacks & whites', name: 'Ink trousers' })
        Object.assign(c, { fam: 'Pinks', name: 'Blush flats' })
        return d
      }
    })
    await page.waitForTimeout(500)
    const R = (fn, arg) => page.evaluate(fn, arg)
    const ward = () => document.querySelector('#ward').shadowRoot
    await page.click('#ward >> css=#sort'); await page.waitForTimeout(500)
    const titles = await R(() => [...document.querySelector('#ward').shadowRoot.querySelectorAll('.rcard h3, .rgrid h3, .rgrid .stitle, [data-room] h3')].map((x) => x.textContent))
    const text = await R(() => document.querySelector('#ward').shadowRoot.textContent)
    check(/Pinks/.test(text) && /Blacks & whites/.test(text), 'C1 sorted by colour, the Pinks and Blacks & whites pieces have their own groups', titles)
    await page.click('#ward >> css=#sort'); await page.waitForTimeout(300)
    const mk = await R(() => FoldedMake.FAMILY_WORD)
    check(mk.Pinks === 'pink' && mk['Blacks & whites'], 'C1 the colour words know both families')

    /* export (JSON, notes and links on), then bring it back in as a new wardrobe */
    await page.click('#ward >> css=#expbtn'); await page.click('#ward >> css=[data-xf="json"]')
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#ward >> css=#xsave')])
    const file = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'))
    const flat = file.sections.flatMap((s) => s.pieces)
    check(flat.some((p) => p.family === 'Pinks' && p.colour === 'pinks') && flat.some((p) => p.family === 'Blacks & whites'), 'C1 the file carries each colour family as itself', flat.slice(0, 2).map((p) => p.colour))
    file.wardrobe = 'Backup'
    await page.keyboard.press('Escape'); await page.click('#wselbtn')
    await page.setInputFiles('#wfile', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await page.waitForFunction(() => /Brought in/.test(document.getElementById('ward').shadowRoot.querySelector('#wmsg').textContent), null, { timeout: 60000 })
    await page.waitForTimeout(1200)
    const sam = (await page.evaluate(() => window.__saves[window.__saves.length - 1])).people.Sam
    const o = sam.wardrobes[0], n = sam.wardrobes.find((x) => x.name === 'Backup')
    const pick = (p) => ({ name: p.name, type: p.type, fam: p.fam, sec: p.sec, styles: p.styles, note: p.note, isNew: !!p.isNew, withLayer: !!p.withLayer, whimsy: p.whimsy || null, source: p.source || null, made: p.made || null, by: p.by || null, w: p.w })
    const key = (p) => p.name + '|' + p.sec
    const was = new Map(o.pieces.map((p) => [key(p), pick(p)])), now = new Map(n.pieces.map((p) => [key(p), pick(p)]))
    let diff = null
    for (const [k, v] of was) if (JSON.stringify(now.get(k)) !== JSON.stringify(v)) { diff = { k, was: v, now: now.get(k) }; break }
    check(was.size === now.size && was.size > 0 && !diff, `R1 export -> import gives the same ${was.size} pieces, field for field`, diff)
    const rose = now.get('Rose knit|' + o.pieces.find((p) => p.name === 'Rose knit').sec)
    check(rose && rose.source.shop === 'Linen House' && rose.source.price === '$89' && rose.made.fabric === 'wool' && rose.styles.length === 2 && rose.fam === 'Pinks', 'R1 shop, price, styles, painting description and Pinks survive', rose)
    check(n.pieces.filter((p) => p.fam === 'Blacks & whites').length === 1 && n.pieces.filter((p) => p.fam === 'Pinks').length === 2, 'R1 nothing turned grey on the way in')
    await page.close()
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} failed` : '\nall passed'); process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
