/* Checks Folded v53 (Playwright), on the demo build:
 *   A. the who-to-ask picker says what it is
 *      - a plain label ("Asking:"), the names as a labelled radio group, the picked one ticked, ringed and in their colour where there is one
 *      - picking another changes visible words at once (the line under the picker, Talk it over with ..., the Bring me more button, the empty
 *        card's button), with no call to the host at all
 *      - the picked companion's name is on Talk, Bring me more (button, its options, while it fills), a new section's heading and the
 *        recolour's "will hear about it"; the short name is used when the host gives one
 *      - a single companion: none of it, words as before
 *      - it all fits a 390px phone
 *   B. photos (`photo` on a person: data:image URL, blob or https; display only)
 *      - in the first screen's tiles, the faces strip and the speaker chip, the wardrobe's switcher and the picker, cropped round
 *      - no photo, a broken photo, and a URL that isn't an image URL: the initials and colour (or nothing, in the switcher) as before
 *      - the photo is never in anything the host is sent, nor in what's saved
 *
 *   python3 tools/build.py && node tools/v53-check.cjs
 */
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path')
const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json', '.svg': 'image/svg+xml' }
const server = http.createServer((req, res) => { const f = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(APP) || !fs.existsSync(f)) { res.statusCode = 404; return res.end() } res.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); res.end(fs.readFileSync(f)) })
let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }
const SHOT = process.env.SHOT || ''

/* two photos that really draw, as data URLs, and three that can't: an unreachable https address, a data URL that isn't an image, and a
   plain http one (not allowed) */
const svg = (c) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" fill="${c}"/><circle cx="32" cy="20" r="9" fill="#fff"/></svg>`)}`
const PH = { sam: svg('#d6336c'), jude: svg('#2f9e44'), broken: 'https://127.0.0.1:1/nope.png', notimg: 'data:image/png;base64,AAAA', http: 'http://127.0.0.1:1/a.png' }

/* people(): edit the host's answer, and note everything the host is asked or told */
const setup = (edit) => {
  let h; Object.defineProperty(window, 'FoldedHost', { configurable: true, get: () => h, set: (v) => {
    h = Object.assign({}, v); const p = v.people.bind(v); h.people = async () => (new Function('ps', `return (${edit})(ps)`))(JSON.parse(JSON.stringify(await p())))
    window.__calls = []
    const note = (name, args) => { try { window.__calls.push({ name, json: JSON.stringify(args) }) } catch (e) { window.__calls.push({ name, json: '' }) } }
    for (const k of ['ask', 'talk', 'save', 'fetchPieces', 'repaint']) if (typeof v[k] === 'function') { const f = v[k].bind(v); h[k] = (...a) => { note(k, a); return f(...a) } }
  } })
}
const two = `(ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; sam.photo = '${PH.sam}'; ps.find((x) => x.id === 'Jude').photo = '${PH.jude}'; ps.find((x) => x.id === 'Rowan').photo = '${PH.broken}'; return ps }`
const plain = `(ps) => { const sam = ps.find((x) => x.id === 'Sam'); delete sam.companion; sam.companions = ['Jude', 'Rowan']; return ps }`
const one = `(ps) => { ps.find((x) => x.id === 'Rowan').photo = '${PH.sam}'; return ps }`
const bad = `(ps) => { ps.find((x) => x.id === 'Sam').photo = '${PH.http}'; ps.find((x) => x.id === 'Jude').photo = 'javascript:alert(1)'; ps.find((x) => x.id === 'Rowan').photo = '${PH.notimg}'; return ps }`

;(async () => {
  await new Promise((r) => server.listen(0, r)); const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(); const errors = []
  const open = async (edit, { size = { width: 390, height: 780 }, qs = '' } = {}) => {
    const pg = await browser.newPage({ viewport: size, isMobile: size.width < 700, hasTouch: size.width < 700 })
    pg.on('pageerror', (e) => errors.push(e.message))
    await pg.addInitScript(`(${setup})(${JSON.stringify(edit)})`)
    await pg.goto(`${base}/index.html${qs}`); await pg.waitForSelector('#people .tile')
    return pg
  }
  const toWardrobe = async (pg) => { await pg.selectOption('#skipsel', 'wardrobe'); await pg.waitForSelector('.slide.on'); await pg.waitForTimeout(900) }
  const inR = (pg, fn, arg) => pg.evaluate(`(${fn})(document.querySelector('#ward').shadowRoot, ${JSON.stringify(arg === undefined ? null : arg)})`)
  /* what a photo holder looks like: has the image drawn (loaded, real size), is it round, the initials hidden */
  const probe = (el) => { const i = el && el.querySelector('img.ph'); if (!i) return { img: false, cls: el ? el.className : null, text: el ? el.textContent : null }
    const cs = getComputedStyle(i), r = i.getBoundingClientRect(), hr = el.getBoundingClientRect(), ec = getComputedStyle(el)
    return { img: true, loaded: i.complete && i.naturalWidth > 0, hasph: el.classList.contains('hasph'), round: cs.borderRadius === '50%' || parseFloat(cs.borderRadius) >= r.width / 2, cover: cs.objectFit === 'cover', fills: Math.abs(r.width - hr.width) < 1.5 && Math.abs(r.height - hr.height) < 1.5, w: Math.round(r.width), textHidden: ec.color === 'rgba(0, 0, 0, 0)' || ec.color === 'transparent' } }
  const okPhoto = (p) => p.img && p.loaded && p.hasph && p.round && p.cover && p.fills
  const probeSrc = `${probe}`

  /* ---------- B: photos on the first screen ---------- */
  let pg = await open(two)
  const first = await pg.evaluate(`(() => { const probe = ${probeSrc}; const f = (id) => probe(document.querySelector('#people .tile[data-n="' + id + '"] .face')); const w = (id) => probe(document.querySelector('#whos [data-wh="' + id + '"] i')); return { Sam: f('Sam'), Jude: f('Jude'), Rowan: f('Rowan'), wJude: w('Jude'), wRowan: w('Rowan'), ryText: document.querySelector('#people .tile[data-n="Rowan"] .face').textContent } })()`)
  await pg.waitForTimeout(300)
  const first2 = await pg.evaluate(`(() => { const probe = ${probeSrc}; const f = (id) => probe(document.querySelector('#people .tile[data-n="' + id + '"] .face')); const w = (id) => probe(document.querySelector('#whos [data-wh="' + id + '"] i')); return { Sam: f('Sam'), Jude: f('Jude'), Rowan: f('Rowan'), wJude: w('Jude'), wRowan: w('Rowan'), ryText: document.querySelector('#people .tile[data-n="Rowan"] .face').textContent } })()`)
  check(okPhoto(first2.Sam) && okPhoto(first2.Jude), 'first screen: a photo fills her tile and Jude\'s, cropped round', first2)
  check(first2.Sam.textHidden && first2.Jude.textHidden, 'and hides the initials behind it', first2)
  check(okPhoto(first2.wJude), 'the faces strip above the question shows the photo too', first2)
  check(!first2.Rowan.img && first2.ryText === 'Ro' && !first2.wRowan.img, 'a photo that will not load: the initials stay on the tile and the strip', first2)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-first.png` })
  /* the speaker chip alone (one companion here), and again on the looking screen once the questions are done */
  await pg.close(); pg = await open(one, { qs: '?here=Sam,Rowan' }); await pg.waitForTimeout(300)
  const chip = await pg.evaluate(`(() => { const probe = ${probeSrc}; return probe(document.querySelector('#whos [data-wh="Rowan"] i')) })()`)
  check(okPhoto(chip) && chip.w >= 24, 'the speaker chip above the question (one companion here) shows the photo, round', chip)
  await pg.click('#people [data-n="Sam"]'); await pg.click('#fwd'); await pg.waitForSelector('#shapes .tile')
  await pg.locator('#shapes .tile').first().click(); await pg.locator('#builds .tile').first().click(); await pg.click('#fwd')
  await pg.waitForSelector('#skipon'); await pg.click('#skipon'); await pg.waitForSelector('#cutgrid'); await pg.click('#skipon'); await pg.waitForSelector('#ways .tile')
  await pg.locator('#ways .tile').first().click(); await pg.click('#fwd'); await pg.waitForSelector('#lookhead i'); await pg.waitForTimeout(300)
  const look = await pg.evaluate(`(() => { const probe = ${probeSrc}; return probe(document.querySelector('#lookhead i')) })()`)
  check(okPhoto(look) && look.w >= 30, 'and so does the chip on the looking screen', look)
  await pg.close()
  /* no photo given at all: exactly the initials, no image */
  pg = await open(plain)
  const none = await pg.evaluate(() => ({ imgs: document.querySelectorAll('img.ph').length, hasph: document.querySelectorAll('.hasph').length, face: document.querySelector('#people .tile[data-n="Sam"] .face').textContent }))
  check(none.imgs === 0 && none.hasph === 0 && none.face === 'S', 'no photo given: initials and colour only, as before', none)
  await pg.close()
  /* an address that is not an image URL (http, javascript:, a data URL that is not a picture): the picture is never asked for, or it fails */
  pg = await open(bad); await pg.waitForTimeout(500)
  const badr = await pg.evaluate(() => ({ imgs: [...document.querySelectorAll('img.ph')].map((i) => i.src.slice(0, 30)), hasph: document.querySelectorAll('.hasph').length, sam: document.querySelector('#people .tile[data-n="Sam"] .face').textContent }))
  check(!badr.imgs.some((s) => /^(http:|javascript:)/.test(s)) && badr.hasph === 0 && badr.sam === 'S', 'a photo that is plain http, javascript: or not a picture is never shown', badr)
  await pg.close()

  /* ---------- A + B in the wardrobe ---------- */
  pg = await open(two); await toWardrobe(pg); await pg.waitForTimeout(400)
  const sw = await inR(pg, `(R) => { const probe = ${probeSrc}; const q = (s) => probe(R.querySelector(s)); return { Sam: q('#who [data-p="Sam"] .pdot'), Jude: q('#who [data-p="Jude"] .pdot'), RowanDot: !!R.querySelector('#who [data-p="Rowan"] .pdot'), RowanText: R.querySelector('#who [data-p="Rowan"]').textContent, RedText: R.querySelector('#who [data-p="Sam"]').textContent,
    pJude: q('#sub [data-ask="Jude"] .pdot'), pRowanDot: !!R.querySelector('#sub [data-ask="Rowan"] .pdot'), pRowanText: R.querySelector('#sub [data-ask="Rowan"]').textContent } }`)
  check(okPhoto(sw.Sam) && okPhoto(sw.Jude) && sw.Sam.w === 20, 'the person switcher shows the photo as a round dot (her and Jude)', sw)
  check(!sw.RowanDot && sw.RowanText === 'Rowan' && sw.RedText === 'Sam', 'a broken photo and no colour: the switcher is just the name', sw)
  check(okPhoto(sw.pJude) && !sw.pRowanDot && sw.pRowanText === 'Rowan', 'the picker shows Jude\'s photo; Rowan\'s broken one leaves just his name', sw)

  /* the label, the group, the selected state */
  const lab = await inR(pg, `(R) => { const g = R.querySelector('#sub .askwho'), l = R.querySelector('#asklbl'), b = [...g.querySelectorAll('[data-ask]')], on = b.find((x) => x.getAttribute('aria-checked') === 'true'), off = b.find((x) => x !== on)
    const bef = getComputedStyle(on, '::before'), cs = getComputedStyle(on), co = getComputedStyle(off); return { label: l.textContent, labelled: g.getAttribute('aria-labelledby') === 'asklbl', role: g.getAttribute('role'), names: b.map((x) => x.textContent), on: on.textContent, tick: bef.content, weight: cs.fontWeight, outline: cs.outlineStyle + ' ' + cs.outlineWidth, bg: cs.backgroundColor, offTick: getComputedStyle(off, '::before').content, offOutline: co.outlineStyle, offBg: co.backgroundColor, line: R.querySelector('#askline').textContent } }`)
  check(lab.label === 'Asking:' && lab.labelled && lab.role === 'radiogroup' && lab.names.join() === 'Jude,Rowan', 'the picker has a plain label, "Asking:", and the names (short name when given)', lab)
  check(lab.on === 'Jude' && /✓/.test(lab.tick) && +lab.weight >= 600 && /solid 2px/.test(lab.outline) && lab.bg === 'rgb(196, 143, 99)', 'the picked one is ticked, bold, ringed and in their own colour', lab)
  check(!/✓/.test(lab.offTick) && lab.offOutline === 'none' && lab.offBg !== lab.bg, 'the other one is plain', lab)
  /* (v59) with both with her, Bring me more is shared between them; questions and talks stay with the one asked */
  check(lab.line === "Jude's answering for now: questions and talks. Jude and Rowan share Bring me more.", 'a line under it says who is answering and for what', lab)
  const fit = await inR(pg, `(R) => { const r = R.querySelector('#sub .askbox').getBoundingClientRect(); return { l: r.left, r: r.right, W: innerWidth, sw: document.documentElement.scrollWidth, h: Math.round(r.height) } }`)
  check(fit.l >= 0 && fit.r <= fit.W && fit.sw <= fit.W, 'the label, picker and line fit a 390px phone', fit)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-picker-jude.png` })

  /* switching changes visible words at once, without the host being asked anything */
  await inR(pg, `(R) => { const c = R.querySelector('.slide.on'); c.click() }`).catch(() => {})
  await pg.waitForSelector('.pz'); await pg.waitForTimeout(700)
  const roomBefore = await inR(pg, `(R) => R.querySelector('#more').textContent`)
  check(/Bring me more/.test(roomBefore) && /Jude and Rowan bring/.test(roomBefore), 'Bring me more says who is bringing (both, v59)', roomBefore)
  await pg.click('#rhead #back'); await pg.waitForSelector('.slide.on'); await pg.waitForTimeout(500)
  const callsBefore = await pg.evaluate(() => window.__calls.length)
  const t0 = await inR(pg, `(R) => R.querySelector('#askline').textContent`)
  await pg.click('#sub [data-ask="Rowan"]')
  const t1 = await pg.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('#askline').textContent)   /* no waiting: straight after the tap */
  const after = await inR(pg, `(R) => ({ on: [...R.querySelectorAll('#sub [data-ask]')].map((b) => b.getAttribute('aria-checked')).join(), bg: getComputedStyle(R.querySelector('#sub [data-ask="Rowan"]')).backgroundColor, tick: getComputedStyle(R.querySelector('#sub [data-ask="Rowan"]'), '::before').content, judeTick: getComputedStyle(R.querySelector('#sub [data-ask="Jude"]'), '::before').content }) `)
  check(t0 !== t1 && /^Rowan's answering for now/.test(t1) && !/^Jude/.test(t1), 'picking the other companion changes the line at once', { t0, t1 })
  check(after.on === 'false,true' && /✓/.test(after.tick) && !/✓/.test(after.judeTick) && after.bg !== 'rgb(196, 143, 99)', 'and moves the tick, the ring and the fill to them', after)
  check(await pg.evaluate(() => window.__calls.length) === callsBefore, 'switching asks the host nothing (no model call)', await pg.evaluate(() => window.__calls.map((c) => c.name)))
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-picker-rowan.png` })

  /* the room's Bring me more button, its options, and the fill's heading follow the pick */
  await pg.click('.slide.on'); await pg.waitForSelector('.pz'); await pg.waitForTimeout(700)
  const more = await inR(pg, `(R) => { const m = R.querySelector('#more'), r = m.getBoundingClientRect(), h = R.querySelector('#rhead').getBoundingClientRect(); return { t: m.textContent, r: r.right, l: r.left, W: innerWidth, sw: document.documentElement.scrollWidth, hh: Math.round(h.height) } }`)
  check(/Bring me more/.test(more.t) && /Jude and Rowan bring/.test(more.t) && more.r <= more.W && more.l >= 0 && more.sw <= more.W, 'in the room, Bring me more names both (v59), and fits the phone', more)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-room.png` })
  await pg.click('#more'); await pg.waitForSelector('#go')
  const opt = await inR(pg, `(R) => R.querySelector('.ask .byline').textContent`)
  check(opt === 'Jude and Rowan will choose these, each bringing their own.', 'the options for Bring me more say who will choose', opt)
  await pg.click('[data-h="make"]'); await pg.click('#go'); await pg.waitForSelector('.thinkby')
  const think = await inR(pg, `(R) => ({ by: R.querySelector('.thinkby').textContent, h3: R.querySelector('.think h3').textContent })`)
  check(think.by === 'Jude and Rowan are choosing', 'while pieces are filling, the heading says who is choosing', think)
  const tos = await pg.evaluate(() => window.__calls.filter((c) => c.name === 'fetchPieces').map((c) => /"with":\["Jude","Rowan"\]/.test(c.json) && !/"to":/.test(c.json)))
  check(tos.length === 1 && tos[0], 'and the fetch really goes to both (`with`, v59)', tos)
  await pg.click('.stopbtn, #stop, [data-stop]').catch(() => {})
  await pg.close()

  /* Talk it over with ...; the recolour's "will hear about it"; a new section's heading; the empty card's button */
  pg = await open(two); await toWardrobe(pg)
  await pg.click('.slide.on'); await pg.waitForSelector('.pz'); await pg.locator('.pz').first().click(); await pg.waitForSelector('[data-a="talk"]')
  const talk = await inR(pg, `(R) => R.querySelector('[data-a="talk"]').textContent`)
  check(talk === 'Talk it over with Jude', 'Talk about it becomes "Talk it over with Jude"', talk)
  await pg.click('[data-a="talk"]'); await pg.waitForSelector('.qto')
  const qto = await inR(pg, `(R) => R.querySelector('.qto').textContent`)
  check(qto === 'Talking it over with Jude.', 'and the box says who is listening', qto)
  await pg.close()

  pg = await open(two); await toWardrobe(pg)
  await pg.click('#sub [data-ask="Rowan"]')
  await pg.click('.slide.on'); await pg.waitForSelector('.pz'); await pg.locator('.pz').first().click(); await pg.waitForSelector('.tints [data-tint]')
  check(await inR(pg, `(R) => R.querySelector('[data-a="talk"]').textContent`) === 'Talk it over with Rowan', 'after switching, Talk it over with Rowan')
  await pg.locator('.tints [data-tint]').nth(2).click(); await pg.waitForSelector('[data-t="paint"]')
  await pg.click('[data-t="paint"]'); await pg.waitForSelector('[data-t="both"], [data-t="replace"]'); await pg.locator('[data-t="both"]').first().click()
  await pg.waitForFunction(() => /will hear about it/.test(document.querySelector('#ward').shadowRoot.querySelector('#tnow').textContent), null, { timeout: 5000 }).catch(() => {})
  const rc = await inR(pg, `(R) => R.querySelector('#tnow').textContent`)
  check(/Rowan will hear about it\./.test(rc), 'the recolour says who will hear about it', rc)
  await pg.close()

  pg = await open(two); await toWardrobe(pg)
  await pg.click('#addtab'); await pg.waitForSelector('.nshead span')
  check(await inR(pg, `(R) => R.querySelector('.nshead span').textContent`) === 'Jude', 'a new section\'s heading names Jude (the short name)')
  await pg.close()

  /* a single companion: no label, no line, the old words */
  pg = await open(plain.replace("['Jude', 'Rowan']", "['Rowan']"), {}); await toWardrobe(pg)
  const solo = await inR(pg, `(R) => ({ box: !!R.querySelector('.askbox'), lbl: !!R.querySelector('#asklbl'), more: null })`)
  await pg.click('.slide.on'); await pg.waitForSelector('.pz')
  const m1 = await inR(pg, `(R) => R.querySelector('#more').textContent`); await pg.locator('.pz').first().click(); await pg.waitForSelector('[data-a="talk"]')
  const t1x = await inR(pg, `(R) => R.querySelector('[data-a="talk"]').textContent`)
  check(!solo.box && !solo.lbl && m1 === '+ Bring me more' && t1x === 'Talk about it', 'a single companion: no picker, and the words are as they were', { solo, m1, t1x })
  await pg.close()

  /* an empty section's button follows the pick (and is named in the first place), on the phone */
  pg = await open(two); await pg.evaluate(() => { const h = window.FoldedHost, o = h.load; let st = false; h.load = async function () { const d = JSON.parse(JSON.stringify(await o.call(this))); if (!st) { st = true; const a = d.people.Sam.wardrobes[0]; a.sections.push({ name: 'Bare', custom: true }); a.pieces = a.pieces.filter((p) => p.sec !== 'Bare') } return d } })
  await toWardrobe(pg)
  await pg.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; [...r.querySelectorAll('.tablist [role=tab]')].find((b) => b.textContent.startsWith('Bare')).click() })
  await pg.waitForSelector('.efill #efill'); await pg.waitForTimeout(600)
  const e1 = await inR(pg, `(R) => R.querySelector('#efill').textContent`)
  await pg.click('#sub [data-ask="Rowan"]')
  const e2 = await inR(pg, `(R) => { const b = R.querySelector('#efill').getBoundingClientRect(); return { t: R.querySelector('#efill').textContent, r: b.right, W: innerWidth } }`)
  check(/Bring me more/.test(e1) && /Jude brings/.test(e1) && /Rowan brings/.test(e2.t) && !/Jude/.test(e2.t) && e2.r <= e2.W, 'the empty section\'s button names who brings, and changes the moment she picks', { e1, e2 })
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-empty.png` })
  await pg.close()

  pg = await open(two, { size: { width: 1280, height: 800 } }); await toWardrobe(pg)
  const wide = await inR(pg, `(R) => { const a = R.querySelector('#sub .askbox').getBoundingClientRect(); return { h: Math.round(a.height), txt: R.querySelector('#sub').textContent.replace(/\\s+/g, ' ') } }`)
  check(/Asking:/.test(wide.txt) && /Rename/.test(wide.txt) && wide.h < 70, 'on a wide window the picker keeps to its own tidy block', wide)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-wide.png` })
  await pg.click('[data-ask="Rowan"]')
  await pg.click('#outbtn'); await pg.waitForSelector('#oask')
  const oask = await inR(pg, `(R) => R.querySelector('#oask').textContent`)
  check(/Rowan/.test(oask) && !/Jude/.test(oask), 'the outfits button names the one picked', oask)
  await pg.close()

  /* ---------- the photo is display only ---------- */
  pg = await open(two); await toWardrobe(pg)
  await pg.click('#addtab'); await pg.fill('#nsname', 'Garden'); await pg.waitForTimeout(700)
  await pg.click('.slide.on').catch(() => {})
  const sent = await pg.evaluate(() => window.__calls.map((c) => c.json).join(' '))
  const saved = await pg.evaluate(async () => JSON.stringify(await window.FoldedHost.load()))
  check(sent.length > 0 && !/svg\+xml|127\.0\.0\.1:1|data:image/.test(sent) && !/svg\+xml|data:image/.test(saved), 'the photo is in nothing sent to the host and nothing saved', { sent: sent.slice(0, 120) })
  await pg.close()

  /* ---------- a brief per section ---------- */
  const inj = (brief) => { const h = window.FoldedHost, f = h.fetchPieces; window.__reqs = []; h.fetchPieces = async function* (req) { window.__reqs.push(JSON.parse(JSON.stringify(req))); let sent = false; for await (const ev of f.call(h, req)) { if (!sent && brief) { sent = true; yield { kind: 'count', brief } } yield ev } } }
  const savedBrief = (pg, sec) => pg.evaluate(async (n) => { const d = await window.FoldedHost.load(), w = d.people.Sam.wardrobes[0]; const x = w.sections.find((q) => q.name === n); return x ? x.brief || null : 'nosection' }, sec)
  const bringMore = async (pg) => { await pg.click('.slide.on'); await pg.waitForSelector('.pz'); await pg.waitForTimeout(500); await pg.click('#more'); await pg.waitForSelector('#go'); await pg.click('[data-h="make"]'); await pg.click('#go'); await pg.waitForFunction(() => window.__reqs.length > 0); await pg.waitForTimeout(1500) }
  const stopFetch = async (pg) => { await pg.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const b = r.querySelector('.stopbtn, #stop'); b && b.click() }).catch(() => {}) }
  const sec1 = async (pg) => inR(pg, `(R) => R.querySelector('.tablist [aria-selected="true"]').textContent.replace(/[0-9]+$/, '')`)

  /* the rule itself, and an old save */
  pg = await open(plain); await pg.waitForFunction(() => window.FoldedStore)
  const rule = await pg.evaluate(() => { const S = window.FoldedStore; return { a: S.briefOf('  smart <b>`and`</b> tailored  '), long: S.briefOf('x'.repeat(1200)).length, n: S.briefOf(5), none: 'brief' in S.metaOf({ level: 'smart' }), kept: S.metaOf({ level: 'smart', brief: ' Formal: dressy ' }), cut: S.briefOf('<>`') } })
  check(rule.a === 'smart band/b tailored', 'a brief is a trimmed string with < > and backticks stripped', rule)
  check(rule.long === 900 && rule.n === '' && rule.cut === '' && !rule.none && rule.kept.brief === 'Formal: dressy' && rule.kept.level === 'smart', 'at most 900 characters; not a string is none; an old section (no brief) reads as before; the brief sits beside level', rule)
  /* the painter's line */
  const mp = await pg.evaluate(() => { const M = window.FoldedMake, pc = { type: 'top', name: 'silk shirt', colour: 'ivory' }, a = M.makePrompt(pc, { brief: 'Formal: tailored and dressy, never smart-casual.', section: 'Formal' }).prompt, b = M.makePrompt(pc, {}).prompt, c = M.makePrompt(pc, { brief: 'z'.repeat(900), section: 'Formal' }).prompt; return { a: a.includes('Section: Formal: Formal: tailored and dressy, never smart-casual.'), b: /Section:/.test(b), growth: c.length - b.length, cut: /z{241}/.test(c) } })
  check(mp.a && !mp.b, 'the painter\'s prompt has one "Section: Formal: <brief>" line when there is a brief, and nothing when there is none', mp)
  check(mp.growth <= 300 && !mp.cut, 'and it stays short even for a 900-character brief', mp)
  await pg.close()

  /* the fold, empty state, editing and saving; the brief sent; a returned one saved only when there is none, and never over one */
  pg = await open(plain, { size: { width: 390, height: 780 } }); await toWardrobe(pg); await pg.evaluate(inj, 'From the host: smart and tailored.')
  const SEC = await sec1(pg)
  const f0 = await inR(pg, `(R) => { const h = R.querySelector('#briefhd'), b = R.querySelector('#briefbody'); return { label: h.textContent.trim(), exp: h.getAttribute('aria-expanded'), hidden: b.hidden, vis: b.getBoundingClientRect().height, ta: R.querySelector('#briefta').getBoundingClientRect().height } }`)
  check(/View the prompt/.test(f0.label) && /▸/.test(f0.label) && f0.exp === 'false' && f0.hidden && f0.vis === 0, 'the fold is closed by default (View the prompt, ▸)', f0)
  await pg.click('#briefhd')
  const f1 = await inR(pg, `(R) => { const t = R.querySelector('#briefta'), r = t.getBoundingClientRect(), n = R.querySelector('#briefno'); return { exp: R.querySelector('#briefhd').getAttribute('aria-expanded'), arrow: R.querySelector('#briefhd .bri').textContent, empty: !n.hidden && n.textContent, val: t.value, l: r.left, r: r.right, h: Math.round(r.height), W: innerWidth, sw: document.documentElement.scrollWidth, rows: t.rows } }`)
  check(f1.exp === 'true' && f1.arrow === '▾' && f1.empty === "No prompt yet. It's written the first time this section is filled." && f1.val === '', 'opened: ▾, the empty state says when it gets written, and the box is there to write in', f1)
  check(f1.l >= 0 && f1.r <= f1.W && f1.sw <= f1.W && f1.h >= 60 && f1.h <= 150 && f1.rows === 5, 'it sits inline, about 5 rows, and fits a 390px phone with no sideways scroll', f1)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-brief-open.png` })
  /* a request with no brief leaves the field out; a host's brief comes back and is saved (the section had none) */
  await pg.click('#briefhd')
  await bringMore(pg)
  const r1 = await pg.evaluate(() => window.__reqs[0])
  check(r1 && !('brief' in r1) && r1.section === SEC, 'a section with no brief: the request has no `brief` at all', r1 && Object.keys(r1))
  await stopFetch(pg); await pg.waitForTimeout(1200)
  check(await savedBrief(pg, SEC) === 'From the host: smart and tailored.', 'the host\'s brief, sent when there was none, is saved to that section', await savedBrief(pg, SEC))
  /* the next fetch carries it, and a different one from the host never replaces it */
  await pg.evaluate(inj, 'A different brief from the host.')
  await pg.waitForTimeout(300)
  const again = await pg.evaluate(() => !!document.querySelector('#ward').shadowRoot.querySelector('#more'))
  if (!again) await pg.waitForTimeout(0)
  await pg.evaluate(() => { const r = document.querySelector('#ward').shadowRoot; const b = r.querySelector('#rhead #back'); b && b.click() }); await pg.waitForTimeout(500)
  await bringMore(pg)
  const r2 = await pg.evaluate(() => window.__reqs[0])
  check(r2 && r2.brief === 'From the host: smart and tailored.', 'the next fetch for the section carries its brief', r2 && r2.brief)
  await stopFetch(pg); await pg.waitForTimeout(1200)
  check(await savedBrief(pg, SEC) === 'From the host: smart and tailored.', 'and a different brief sent back later never overwrites it', await savedBrief(pg, SEC))
  await pg.close()

  /* she edits it: Save, "Saved", and it persists (after a fresh open too) and is what the fetch then carries */
  pg = await open(plain); await toWardrobe(pg); await pg.evaluate(inj, '')
  await pg.click('#briefhd'); await pg.fill('#briefta', 'Formal means suited and polished. Never smart-casual.')
  await pg.click('#briefsave')
  const msg = await inR(pg, `(R) => R.querySelector('#briefmsg').textContent`)
  check(msg === 'Saved', 'Save says "Saved"', msg)
  await pg.waitForTimeout(1200)
  const SEC2 = await sec1(pg)
  check(await savedBrief(pg, SEC2) === 'Formal means suited and polished. Never smart-casual.', 'the edit is saved in the section\'s meta', await savedBrief(pg, SEC2))
  await pg.click('#briefhd'); await pg.click('#briefhd')   /* closed, opened again: the same words */
  check(await inR(pg, `(R) => R.querySelector('#briefta').value`) === 'Formal means suited and polished. Never smart-casual.', 'and the box shows it again')
  await pg.fill('#briefta', 'Edited on leaving the box.'); await pg.evaluate(() => document.querySelector('#ward').shadowRoot.querySelector('#briefta').blur()); await pg.waitForTimeout(1200)
  check(await savedBrief(pg, SEC2) === 'Edited on leaving the box.', 'leaving the box saves too', await savedBrief(pg, SEC2))
  await bringMore(pg)
  const r3 = await pg.evaluate(() => window.__reqs[0])
  check(r3 && r3.brief === 'Edited on leaving the box.', 'and the request carries what she wrote', r3 && r3.brief)
  await stopFetch(pg); await pg.close()
  /* emptying it takes it away again (the request leaves the field out) */
  pg = await open(plain); await toWardrobe(pg); await pg.evaluate(inj, '')
  await pg.click('#briefhd'); await pg.fill('#briefta', 'Something.'); await pg.click('#briefsave'); await pg.fill('#briefta', '   '); await pg.click('#briefsave'); await pg.waitForTimeout(1200)
  check(await savedBrief(pg, await sec1(pg)) === null, 'emptying the box removes the brief', await savedBrief(pg, await sec1(pg)))
  await pg.close()

  /* a companion's wardrobe has it too, and fits a phone */
  pg = await open(plain); await pg.selectOption('#skipsel', 'companion'); await pg.waitForSelector('.slide.on'); await pg.waitForTimeout(900)
  await pg.click('#briefhd'); await pg.fill('#briefta', 'Q'.repeat(900))
  const cw = await inR(pg, `(R) => { const t = R.querySelector('#briefta').getBoundingClientRect(); return { has: !!R.querySelector('#briefhd'), l: t.left, r: t.right, h: Math.round(t.height), W: innerWidth, sw: document.documentElement.scrollWidth, len: R.querySelector('#briefta').value.length } }`)
  check(cw.has && cw.l >= 0 && cw.r <= cw.W && cw.sw <= cw.W && cw.h <= 220 && cw.len === 900, 'a companion\'s wardrobe has the fold too; 900 characters stay inside a 390px card', cw)
  if (SHOT) await pg.screenshot({ path: `${SHOT}/v53-brief-companion.png` })
  await pg.close()

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close(); console.log(failed ? `\n${failed} FAILED` : '\nall ok'); process.exit(failed ? 1 : 0)
})()
