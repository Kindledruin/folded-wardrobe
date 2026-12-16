/* Checks v46 (and v47's second batch) on the demo build (Playwright): the style drawings are neutral on a man's set, with "Real men wear ruffles" to show the rest.
 *   - the switch shows only on a man's set (a companion with the men's figures, or a companion switched to them with "Show the other set"),
 *     never on a woman's set and never on the person's own wardrobe (even on the men's set), with its wording exactly
 *   - off, the listed options (and Skirts and Dresses whole) are hidden; on, they are all back
 *   - picks survive toggling: a love and a never made with it on are still there when it goes off and on again, and still sent
 *   - the new groups (One-pieces beside Dresses, Prints & patterns) and every new option exist, each with its own drawing
 *   - the switch is remembered with the answers (and read back when the questions start again), and a section's own
 *     Styles & colours pop-up follows it
 *   - the request carries plain words for every style (profile.styleNames), never the switch itself
 *   - (v47) the second batch: every option is in its own group, the ones for everyone show on a man's set with the switch off, the
 *     ones behind the switch wait there; close neighbours (corset top and dress, puffed sleeves and shoulders, platforms and platform
 *     sneakers) are told apart in their plain words, and no style's words say the same word twice ("Fringe detail detail")
 *   - (v49) the third batch: nine more, each in its group with its drawing and words; the tube top and the cargo skirt behind the
 *     switch; thongs said plainly as flip-flops, never underwear
 *   - nothing scrolls sideways at 360px or 412px, switch off or on. No page errors.
 *
 *   python3 tools/build.py && node tools/style-switch-check.cjs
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

const TITLE = 'Real men wear ruffles'
const NOTE = 'Get in touch with your feminine side: skirts, silk and puff sleeves, no judgement.'
/* the owner's lists, as the code calls them */
const BEHIND = ['sweetheart', 'offshoulder', 'halter', 'oneshoulder', 'wrapneck', 'puff', 'bishop', 'bell', 'flutter', 'cold', 'cami', 'blouse', 'crop', 'bodysuit',
  'ruffles', 'peplum', 'lacetrim', 'cutouts', 'tiefront', 'smocking', 'ruching', 'sheer', 'leggings', 'heels', 'flats', 'mules', 'kneehigh',
  'corsettop', 'sundress', 'mididress', 'kaftan', 'mermaid', 'bows', 'mesh']
const NEW_FOR_ALL = ['jumpsuit', 'playsuit', 'overalls', 'boilersuit', 'plain', 'stripes', 'check', 'floral', 'graphic', 'animal', 'polkadot', 'bandcollar', 'campcollar',
  'oxford', 'campshirt', 'rugby', 'quarterzip', 'waffle', 'singlettop', 'tailoredtrousers', 'carpenter', 'linen', 'harrington', 'trucker', 'coach', 'waxed', 'fleece', 'rainshell', 'puffervest',
  'embroidery', 'contrast', 'patches', 'distressed', 'quilting', 'desertboots', 'hikingboots', 'boatshoes', 'brogues', 'slides', 'uggs']
const NEW_BEHIND = ['corsettop', 'sundress', 'mididress', 'kaftan', 'mermaid', 'bows', 'mesh']
/* (v47) the second batch, group by group: for everyone, and behind the switch on a man's set */
const V47_FOR_ALL = { Necklines: ['funnel'], Tops: ['linenshirt', 'muscletee', 'sweatervest', 'waistcoat', 'shacket'], Trousers: ['barrel', 'kickflare', 'sweatpants', 'bermuda', 'cargoshorts'],
  Jackets: ['varsity', 'suede', 'duffle', 'teddycoat', 'raincoat'], Footwear: ['combatboots', 'cowboyboots', 'hightops', 'platformsneakers', 'oxfordshoes', 'clogs', 'espadrilles'], Fit: ['athletic'],
  Details: ['rawhem', 'fringe', 'studded', 'toggles'], 'Prints & patterns': ['camo', 'paisley', 'tiedye', 'houndstooth', 'gingham'] }
const V47_BEHIND = { Necklines: ['keyhole', 'plunge', 'laceup'], Sleeves: ['lantern'], Tops: ['peasant', 'wraptop', 'bralettetop'], Skirts: ['bubble', 'handkerchief', 'skort'],
  Dresses: ['babydolldress', 'corsetdress', 'sweaterdress', 'cocktail', 'gown'], Footwear: ['platforms', 'wedges', 'kittenheels', 'strappysandals', 'maryjanes'], Details: ['sequins', 'puffshoulders', 'feathers'] }
/* (v49) the third batch: the tube top behind the switch, the cargo skirt behind it with its group (Skirts) */
const V49_FOR_ALL = { Jackets: ['poncho', 'kimonojacket', 'gilet'], Trousers: ['palazzo', 'harem'], Footwear: ['thongs', 'gumboots'] }
const V49_BEHIND = { Tops: ['tubetop'], Skirts: ['cargoskirt'] }
const flat = (m) => Object.values(m).flat()
NEW_FOR_ALL.push(...flat(V47_FOR_ALL), ...flat(V49_FOR_ALL))
BEHIND.push(...flat(V47_BEHIND).filter((k) => !V47_BEHIND.Skirts.includes(k) && !V47_BEHIND.Dresses.includes(k)), 'tubetop')
NEW_BEHIND.push(...flat(V47_BEHIND), ...flat(V49_BEHIND))

const spy = () => {
  const h = window.FoldedHost; window.__reqs = []; window.__saves = []
  const sv = h.save
  h.save = function (d) { window.__saves.push(JSON.parse(JSON.stringify(d))); return sv.call(this, d) }
  /* the first fill only needs to start and end: what matters is what it was asked */
  const fp = h.fetchPieces
  h.fetchPieces = function (q) {
    window.__reqs.push(JSON.parse(JSON.stringify(q)))
    if (q.purpose !== 'first') return fp.call(this, q)
    return (async function* () { yield { kind: 'thought', text: 'Looking.' } })()
  }
}

async function open(browser, base, errors, width = 360) {
  const page = await browser.newPage({ viewport: { width, height: 780 }, hasTouch: width < 600, isMobile: width < 600 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`) })
  await page.goto(`${base}/index.html?place=Australia,AUD`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore)
  await page.evaluate(spy)
  return page
}
/* from the first screen to the styles, for `who`; `other` presses "Show the other set" first */
async function toStyles(page, who, { other = false } = {}) {
  await page.waitForSelector('#people [data-n]')
  await page.click(`#people [data-n="${who}"]`)
  if (await page.$('#modes [data-md="together"]')) await page.click('#modes [data-md="together"]')
  await page.click('#fwd')
  await page.waitForSelector('#shapes .tile')
  if (other) { await page.click('#otherset'); await page.waitForTimeout(100) }
  await page.locator('#shapes .tile').first().click(); await page.locator('#builds .tile').first().click(); await page.click('#fwd')
  await page.waitForSelector('#chips .chip'); await page.locator('#chips .chip').first().click()
  await page.click('#skipon'); await page.waitForSelector('#cutgrid .cut')
}
const groups = (page) => page.$$eval('#cgroups [data-gi]', (bs) => bs.map((b) => b.childNodes[0].textContent))
const sw = (page) => page.evaluate(() => { const r = document.getElementById('ruff'), t = document.getElementById('rufftog'); return { shown: !!r && !r.hidden && r.offsetParent !== null, on: t && t.getAttribute('aria-checked'), title: r && r.querySelector('#rufftitle').textContent, note: r && r.querySelector('#ruffnote').textContent, noteItalic: r && getComputedStyle(r.querySelector('#ruffnote')).fontStyle } })
/* every key the styles step shows, group by group (it is walked, not read from the code) */
async function allShown(page) {
  const n = (await groups(page)).length, keys = []
  for (let i = 0; i < n; i++) {
    await page.click(`#cgroups [data-gi="${i}"]`); await page.waitForTimeout(30)
    keys.push(...await page.$$eval('#cutgrid .cut', (xs) => xs.map((x) => x.dataset.cut)))
  }
  return keys
}
const goGroup = async (page, name) => { const g = await groups(page); const i = g.indexOf(name); if (i < 0) return false; await page.click(`#cgroups [data-gi="${i}"]`); await page.waitForTimeout(30); return true }
const sideways = (page) => page.evaluate(() => { const se = document.scrollingElement; return se.scrollWidth - se.clientWidth })

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []

  /* ---- the groups and the drawings ---- */
  {
    const page = await open(browser, base, errors, 1280)
    const g = await page.evaluate(() => window.FoldedStore.STYLE_GROUPS.map(([n, its]) => [n, its.map(([k]) => k)]))
    const names = g.map((x) => x[0]), all = g.flatMap((x) => x[1])
    check(names.includes('One-pieces') && names.indexOf('One-pieces') === names.indexOf('Dresses') + 1, 'One-pieces is a group of its own, beside Dresses', names)
    check(names.includes('Prints & patterns'), 'Prints & patterns is a group of its own', names)
    check(JSON.stringify(g.find((x) => x[0] === 'One-pieces')[1]) === JSON.stringify(['jumpsuit', 'playsuit', 'overalls', 'boilersuit']), 'One-pieces: jumpsuit, playsuit, overalls / dungarees, boilersuit')
    check(JSON.stringify(g.find((x) => x[0] === 'Prints & patterns')[1]) === JSON.stringify(['plain', 'stripes', 'check', 'floral', 'graphic', 'animal', 'polkadot', 'camo', 'paisley', 'tiedye', 'houndstooth', 'gingham']), 'Prints & patterns: plain, stripes, check, floral, graphic, animal, polka dot (v46); camo, paisley, tie-dye, houndstooth, gingham (v47)')
    const missing = NEW_FOR_ALL.concat(NEW_BEHIND).filter((k) => !all.includes(k))
    check(!missing.length, `every new option is in the styles (${NEW_FOR_ALL.length + NEW_BEHIND.length})`, missing)
    check(new Set(all).size === all.length, 'no style key is used twice')
    const clash = await page.evaluate((ks) => ks.filter((k) => window.FoldedStore.EXTRA_STYLE_KIND[k]), all)
    check(!clash.length, 'no main style key is also an extra\'s (it would be filed with the extras)', clash)
    const behind = await page.evaluate(() => [...window.FoldedStore.SWITCH_STYLES])
    const skirtsDresses = g.filter((x) => x[0] === 'Skirts' || x[0] === 'Dresses').flatMap((x) => x[1])
    check(BEHIND.concat(skirtsDresses).every((k) => behind.includes(k)) && behind.length === new Set(BEHIND.concat(skirtsDresses)).size, 'exactly the listed options (and every skirt and dress) wait behind the switch', behind.filter((k) => !BEHIND.includes(k) && !skirtsDresses.includes(k)))
    // every drawing loads, and is a real picture of the same size as the others
    const pics = await page.evaluate(async (ks) => Promise.all(ks.map((k) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([k, i.naturalWidth, i.naturalHeight]); i.onerror = () => ok([k, 0, 0]); i.src = `cuts/${k}.png` }))), NEW_FOR_ALL.concat(NEW_BEHIND))
    check(pics.every(([, w, h]) => w === 220 && h === 220), 'every new option has its own 220 x 220 drawing', pics.filter(([, w]) => w !== 220))
    // (v47) each of the second batch is in the group it belongs to
    const wrong = Object.entries(V47_FOR_ALL).concat(Object.entries(V47_BEHIND)).flatMap(([gr, ks]) => ks.filter((k) => !(g.find((x) => x[0] === gr) || [, []])[1].includes(k)).map((k) => `${k} not in ${gr}`))
    check(!wrong.length, `v47: every new option is in its own group (${flat(V47_FOR_ALL).length} for everyone, ${flat(V47_BEHIND).length} behind the switch)`, wrong)
    check(all.length === 248, 'v49: 248 style options in all (239, and nine more)', all.length)
    const wrong49 = Object.entries(V49_FOR_ALL).concat(Object.entries(V49_BEHIND)).flatMap(([gr, ks]) => ks.filter((k) => !(g.find((x) => x[0] === gr) || [, []])[1].includes(k)).map((k) => `${k} not in ${gr}`))
    check(!wrong49.length, `v49: every new option is in its own group (${flat(V49_FOR_ALL).length} for everyone, ${flat(V49_BEHIND).length} behind the switch)`, wrong49)
    const sw49 = flat(V49_BEHIND).filter((k) => !behind.includes(k)), open49 = flat(V49_FOR_ALL).filter((k) => behind.includes(k))
    check(!sw49.length && !open49.length, 'v49: the switch hides the tube top and the cargo skirt, and none of the others', { notBehind: sw49, wronglyBehind: open49 })
    const sw47 = flat(V47_BEHIND).filter((k) => !behind.includes(k)), open47 = flat(V47_FOR_ALL).filter((k) => behind.includes(k))
    check(!sw47.length && !open47.length, 'v47: the switch hides exactly the new ones listed for it', { notBehind: sw47, wronglyBehind: open47 })
    const words = await page.evaluate((ks) => ks.map((k) => [k, window.FoldedStore.styleWords(k)]), NEW_FOR_ALL.concat(NEW_BEHIND))
    check(words.every(([, w]) => w && w.length > 3), 'every new option has plain words for the companion and the painter', words.filter(([, w]) => !w))
    // (v47) close neighbours are told apart in their words, and no style's words repeat a word ("Fringe detail detail", "Gingham print print")
    const wd = Object.fromEntries(await page.evaluate((ks) => ks.map((k) => [k, window.FoldedStore.styleWords(k)]), all))
    const apart = [['corsettop', 'corsetdress', /dress/, /top/], ['puff', 'puffshoulders', /shoulders/, /puffed sleeves|short/], ['platformsneakers', 'platforms', /not dressy platforms/, /not platform sneakers/], ['oxford', 'oxfordshoes', /./, /not the Oxford shirt/], ['bralettetop', 'babydolldress', /not the underwear/, /not the lingerie/]]
    check(apart.every(([a, b, ra, rb]) => wd[a] !== wd[b] && ra.test(wd[a]) && rb.test(wd[b])), 'v47: close neighbours say which is which (corset top and dress, puffed sleeves and shoulders, platforms and platform sneakers)', apart.map(([a, b]) => [wd[a], wd[b]]))
    // (v49) thongs are the Australian flip-flops: their words say sandal, between the toes, and never underwear
    check(/sandal/.test(wd.thongs) && /between the toes/.test(wd.thongs) && /never underwear/.test(wd.thongs), 'v49: thongs are said plainly as flip-flop sandals, never underwear', wd.thongs)
    check(/not kimono sleeves/.test(wd.kimonojacket) && /not a puffer/.test(wd.gilet), 'v49: the kimono jacket is not kimono sleeves, the gilet not a puffer vest', [wd.kimonojacket, wd.gilet])
    const twice = Object.entries(wd).filter(([, w]) => /\b(\w+)\b\W+\1\b/i.test(w))
    check(!twice.length, 'v47: no style\'s plain words say the same word twice in a row', twice)
    const one = await page.evaluate(() => { const M = window.FoldedMake; return ['Navy jumpsuit', 'Linen playsuit', 'Denim dungarees', 'Cotton overalls', 'Khaki boilersuit', 'Wrap dress'].map((n) => { const r = M.makePrompt({ type: 'dress', name: n, colour: 'navy' }).prompt; return [n, (M.onePieceOf({ name: n }) || {}).key || null, /It is (a|a pair of) (jumpsuit|playsuit|overalls|boilersuit)/.test(r)] }) })
    check(one.slice(0, 5).every(([, k, said]) => k && said) && one[5][1] === null && !one[5][2], 'the painter is told a one-piece is exactly that kind (and a dress is left a dress)', one)
    await page.close()
  }

  /* ---- a man's set: Rowan, a companion with the men's figures, at 360px ---- */
  {
    const page = await open(browser, base, errors, 360)
    await toStyles(page, 'Rowan')
    let s = await sw(page)
    check(s.shown, "a man's set: the switch shows", s)
    check(s.title === TITLE && s.note === NOTE, 'its wording, exactly', s)
    check(s.noteItalic === 'italic', 'the note under it is in italics', s.noteItalic)
    check(s.on === 'false', 'it starts off', s.on)
    let g = await groups(page)
    check(!g.includes('Skirts') && !g.includes('Dresses') && g.includes('One-pieces') && g.includes('Prints & patterns'), 'off: no Skirts or Dresses; One-pieces and Prints & patterns are there', g)
    let shown = await allShown(page)
    check(!shown.some((k) => BEHIND.includes(k)), 'off: none of the listed options is shown', shown.filter((k) => BEHIND.includes(k)))
    check(NEW_FOR_ALL.every((k) => shown.includes(k)), 'off: every new option for everyone is shown', NEW_FOR_ALL.filter((k) => !shown.includes(k)))
    check(await sideways(page) <= 0, 'off: nothing scrolls sideways at 360px', await sideways(page))
    await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'switch-check-off-360.png') }).catch(() => {})

    // on
    await page.click('#rufftog')
    s = await sw(page)
    check(s.on === 'true', 'tapping it turns it on', s.on)
    g = await groups(page)
    check(g.includes('Skirts') && g.includes('Dresses'), 'on: Skirts and Dresses are back', g)
    shown = await allShown(page)
    check(BEHIND.every((k) => shown.includes(k)), 'on: every listed option is shown', BEHIND.filter((k) => !shown.includes(k)))
    check(await sideways(page) <= 0, 'on: nothing scrolls sideways at 360px', await sideways(page))

    // picks made while it's on
    await goGroup(page, 'Footwear'); await page.click('#cutgrid [data-k="heels"][data-v="love"]')
    await goGroup(page, 'Skirts'); await page.click('#cutgrid [data-k="mermaid"][data-v="never"]')
    await goGroup(page, 'One-pieces'); await page.click('#cutgrid [data-k="jumpsuit"][data-v="love"]')
    await goGroup(page, 'Footwear')
    await page.click('#rufftog')
    s = await sw(page)
    check(s.on === 'false', 'tapping it again turns it off', s.on)
    const onFoot = await page.$$eval('#cutgrid .cut', (xs) => xs.map((x) => x.dataset.cut))
    check(!onFoot.includes('heels') && (await groups(page)).indexOf('Footwear') >= 0, 'off again: heels are hidden, and she stays on Footwear', onFoot)
    check(!(await groups(page)).includes('Skirts'), 'off again: Skirts hidden', await groups(page))
    await page.click('#rufftog')
    await goGroup(page, 'Footwear')
    const heels = await page.$eval('#cutgrid [data-cut="heels"]', (x) => x.dataset.v)
    await goGroup(page, 'Skirts')
    const mermaid = await page.$eval('#cutgrid [data-cut="mermaid"]', (x) => x.dataset.v)
    check(heels === 'love' && mermaid === 'never', 'picks survive toggling: heels still loved, mermaid still never', { heels, mermaid })
    // off for good: the picks still go with the answers
    await page.click('#rufftog')
    await page.click('#skipon').catch(() => {})
    await page.waitForSelector('#ways .tile')
    await page.click('#ways [data-w="make"]'); await page.click('#fwd')
    await page.waitForSelector('#openit:not([disabled])', { timeout: 60000 })
    const req = await page.evaluate(() => window.__reqs.find((r) => r.purpose === 'first'))
    check(req && req.profile.styles.heels === 'love' && req.profile.styles.mermaid === 'never' && req.profile.styles.jumpsuit === 'love', 'hidden picks are kept and sent (off only hides)', req && req.profile.styles)
    check(req && req.profile.styleNames && /jumpsuit: one garment/.test(req.profile.styleNames.jumpsuit) && req.profile.styleNames.heels === 'Heels', 'the request says each style in plain words (styleNames)', req && req.profile.styleNames)
    check(req && !('allStyles' in req.profile) && !('set' in req.profile), 'the request never carries the switch or the set', req && Object.keys(req.profile))
    let saved = await page.evaluate(() => { const d = window.__saves[window.__saves.length - 1], e = d.people.Rowan; return (e.wardrobes.find((w) => w.id === e.current).answers || e).profile })
    check(saved && saved.set === 'm' && !saved.allStyles && saved.styles.heels === 'love', 'saved with the answers: the set, the picks, and the switch off', saved && { set: saved.set, all: saved.allStyles })

    // the switch remembered: start again, turn it on, save; start again and it's on
    for (const want of [true, false]) {
      await page.click('#openit'); await page.waitForTimeout(400)
      await page.click('#again'); await page.waitForSelector('#againask'); await page.click('#againyes')
      await toStyles(page, 'Rowan')
      s = await sw(page)
      check(s.on === String(!want), `starting again, the switch is as it was saved (${!want ? 'on' : 'off'})`, s.on)
      await page.click('#rufftog')
      await page.click('#skipon').catch(() => {}); await page.waitForSelector('#ways .tile')
      await page.click('#ways [data-w="make"]'); await page.click('#fwd')
      await page.waitForSelector('#openit:not([disabled])', { timeout: 60000 })
      saved = await page.evaluate(() => { const d = window.__saves[window.__saves.length - 1], e = d.people.Rowan; return (e.wardrobes.find((w) => w.id === e.current).answers || e).profile })
      check(!!saved.allStyles === want, `saved: the switch ${want ? 'on' : 'off'}`, saved.allStyles)
    }
    await page.close()
  }

  /* ---- (v47) a man's set at 412px: nothing scrolls sideways, switch off or on; a phone shot of three groups with new options ---- */
  {
    const page = await open(browser, base, errors, 412)
    await toStyles(page, 'Rowan')
    // straight away, while the screen is still sliding in (v47: that slide used to widen the page by 12px on a phone)
    check(await sideways(page) <= 0, "412px, a man's set, switch off: nothing scrolls sideways, even as the screen slides in", await sideways(page))
    await page.click('#rufftog')
    let worst = 0
    for (const gr of await groups(page)) { await goGroup(page, gr); worst = Math.max(worst, await sideways(page)) }
    check(worst <= 0, "412px, switch on: no group scrolls sideways", worst)
    await page.close()
  }
  if (process.env.SHOTS) {
    const page = await open(browser, base, errors, 360)
    await toStyles(page, 'Rowan')
    await page.click('#rufftog')
    for (const gr of ['Footwear', 'Dresses', 'Prints & patterns']) {
      await goGroup(page, gr)
      check(await sideways(page) <= 0, `360px, ${gr}: nothing scrolls sideways`, await sideways(page))
      await page.waitForTimeout(1200)
      await page.screenshot({ path: path.join(process.env.SHOTS, `v47-${gr.replace(/\W+/g, '-').toLowerCase()}-360.png`), fullPage: true })
    }
    await page.close()
  }

  /* ---- a section's own Styles & colours pop-up follows the switch ---- */
  {
    const page = await open(browser, base, errors, 1280)
    await toStyles(page, 'Rowan')
    await goGroup(page, 'Trousers'); await page.click('#cutgrid [data-k="linen"][data-v="love"]')
    await page.click('#skipon').catch(() => {}); await page.waitForSelector('#ways .tile')
    await page.click('#ways [data-w="make"]'); await page.click('#fwd')
    await page.waitForSelector('#openit:not([disabled])', { timeout: 60000 })
    await page.click('#openit')
    await page.waitForFunction(() => { const r = document.querySelector('#ward').shadowRoot; return r && r.getElementById('sty') }, null, { timeout: 30000 })
    await page.waitForTimeout(300)
    const pop = async (person) => page.evaluate(async (p) => {
      const R = document.querySelector('#ward').shadowRoot
      const b = [...R.querySelectorAll('.who button')].find((x) => x.dataset.p === p); if (b && !b.classList.contains('on')) { b.click(); await new Promise((ok) => setTimeout(ok, 400)) }
      R.getElementById('sty').click(); await new Promise((ok) => setTimeout(ok, 150))
      const dlg = R.querySelector('.xdlg.xsec'), sw = dlg.querySelector('#xruff'), vis = (k) => { const d = dlg.querySelector(`.xs[data-s="${k}"]`); return !!d && !d.hidden && d.offsetParent !== null }
      const out = { sw: !!sw, on: sw && sw.getAttribute('aria-checked'), heels: vis('heels'), jumpsuit: vis('jumpsuit'), skirts: [...dlg.querySelectorAll('details[data-g]')].filter((d) => !d.hidden).length }
      if (sw) { sw.click(); out.after = { on: sw.getAttribute('aria-checked'), heels: vis('heels') } }
      dlg.querySelector('#xscancel').click()
      return out
    }, person)
    const ry = await pop('Rowan')
    check(ry.sw && ry.on === 'false' && !ry.heels && ry.jumpsuit, "a man's section pop-up: the switch, off, heels hidden, jumpsuit shown", ry)
    check(ry.after && ry.after.on === 'true' && ry.after.heels, 'turning it on there shows them', ry.after)
    const kept = await page.evaluate(() => new Promise((ok) => setTimeout(() => { const d = window.__saves[window.__saves.length - 1]; const e = d && d.people.Rowan; ok(e && ((e.wardrobes.find((w) => w.id === e.current) || {}).answers || e).profile) }, 900)))
    check(kept && kept.allStyles === true && kept.styles && kept.styles.linen === 'love', 'and it is remembered with his answers, his picks untouched', kept)
    const sam = await pop('Sam')
    check(!sam.sw && sam.heels, "the person's own pop-up: no switch, everything shown", sam)
    await page.close()
  }

  /* ---- a woman's set, and the person's own ---- */
  {
    const page = await open(browser, base, errors, 412)
    await toStyles(page, 'Sam')
    let s = await sw(page)
    check(!s.shown, "the person's own (a woman's set): no switch", s)
    let g = await groups(page)
    check(g.length === 12 && g.includes('Skirts') && g.includes('Dresses'), "everything shown as normal (all twelve groups)", g)
    const shown = await allShown(page)
    check(BEHIND.every((k) => shown.includes(k)), 'every listed option is shown', BEHIND.filter((k) => !shown.includes(k)))
    check(await sideways(page) <= 0, 'nothing scrolls sideways at 412px', await sideways(page))
    await page.close()
  }
  {
    const page = await open(browser, base, errors, 360)
    await toStyles(page, 'Sam', { other: true })
    const s = await sw(page)
    check(!s.shown && (await groups(page)).includes('Skirts'), "the person's own on the men's set: still no switch, everything shown", s)
    await page.close()
  }
  {
    const page = await open(browser, base, errors, 360)
    await toStyles(page, 'Jude', { other: true })
    const s = await sw(page)
    check(!s.shown && (await groups(page)).includes('Dresses'), "a companion switched to the women's set: no switch, everything shown", s)
    await page.close()
  }
  {
    const page = await open(browser, base, errors, 360)
    await toStyles(page, 'Jude')
    const s = await sw(page)
    check(s.shown && !(await groups(page)).includes('Dresses'), "another companion on the men's set: the switch, Dresses hidden", s)
    await page.close()
  }
  {
    // a companion answering their own is offered what the questions would show them, with plain words
    const page = await open(browser, base, errors, 1280)
    await page.evaluate(() => { const h = window.FoldedHost, a = h.ask; h.ask = function (who, about, c) { if (about === 'own-answers') window.__ctx = JSON.parse(JSON.stringify(c)); return a.apply(this, arguments) } })
    await page.waitForSelector('#people [data-n]')
    await page.click('#people [data-n="Rowan"]')
    if (await page.$('#modes [data-md="them"]')) await page.click('#modes [data-md="them"]')
    await page.click('#fwd')
    await page.waitForFunction(() => window.__ctx, null, { timeout: 30000 })
    const ctx = await page.evaluate(() => window.__ctx)
    const keys = ctx.styles.flatMap((g) => g.styles.map((x) => x.key)), gs = ctx.styles.map((g) => g.group)
    check(!keys.some((k) => BEHIND.includes(k)) && !gs.includes('Skirts') && gs.includes('One-pieces'), "own answers on a man's set: offered the neutral set", gs)
    check(ctx.styles.every((g) => g.styles.every((x) => x.words)), 'own answers: every style comes with plain words', null)
    await page.close()
  }

  check(!errors.length, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `${failed} failed` : 'all ok')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); process.exit(1) })
