/* Checks v44 on the demo build (Playwright): a host's own colour for a companion (host.md, Person.colour).
 * Covers: the colour is used when the host gives one (face on the first question, their name on the lines they say while a wardrobe
 * fills), the three tones are kept exactly when it doesn't (and for anything that is not #rrggbb), a colour changed through
 * onPeopleChanged reaches what is showing with no reload, and text keeps at least 4.5:1 on every ground Folded shows it on (the
 * dark finishes and room palettes, the wardrobe's light ground) for the default host person colours and awkward ones (pale
 * yellow, very dark navy, white, black). No page errors. The demo host gives Jude a colour and leaves Rowan on his tone.
 *
 *   python3 tools/build.py && node tools/people-colour-check.cjs
 *
 * Needs Playwright (npm i -g playwright, or NODE_PATH pointing at one). Serves app/ itself on a free port.
 */
const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const APP = path.join(__dirname, '..', 'app')
const TYPES = { '.html': 'text/html', '.png': 'image/png', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' }
const server = http.createServer((req, res) => {
  const file = path.join(APP, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'))
  if (!file.startsWith(APP) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(res)
})

let failed = 0
const check = (ok, what, data) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (data !== undefined) console.log('     got', JSON.stringify(data)) } }

/* the grounds text sits on: the dark finishes' lit centres (questions-base.html), the room palettes (look.html), and the wardrobe's light ground */
const DARK = ['#2B4A3A', '#5A2129', '#235563', '#4A2C31', '#514050', '#2E3140', '#3A4A3E', '#3A3027', '#4A4B30', '#4A2A22']
const LIGHT = ['#E9ECEF', '#FFFFFF']
const COLOURS = [
  ['host rose', '#b86b8f'], ['host blue', '#7f9ab3'], ['host amber', '#c48f63'],
  ['pale yellow', '#f5f0a0'], ['very pale yellow', '#fffde0'], ['very dark navy', '#0b1630'], ['white', '#ffffff'], ['black', '#000000'], ['mid grey', '#808080'],
]
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
const over = (c, g, a) => c.map((v, i) => v * a + g[i] * (1 - a))   // c at opacity a over ground g

async function open(browser, base, query, errors) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${query}: console: ${m.text()}`) })
  page.navs = 0
  page.on('framenavigated', () => { page.navs++ })
  await page.goto(`${base}/index.html${query}`)
  await page.waitForFunction(() => window.FoldedHost && window.FoldedStore && window.demoHere)
  await page.waitForSelector('#people [data-n]')
  return page
}

/* a computed colour as [r,g,b] 0-255 (Chrome gives color(srgb …) for a color-mix) */
const PARSE = `(s) => { const n = s.match(/-?[\\d.]+/g).map(Number); return s.startsWith('color(') ? n.slice(0, 3).map((v) => v * 255) : n.slice(0, 3) }`

async function main() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch()
  const errors = []
  const parse = eval(PARSE)

  /* ---- the demo: Jude has a colour of his own, Rowan doesn't ---- */
  {
    const page = await open(browser, base, '', errors)
    const faces = () => page.$$eval('#people .face', (xs) => xs.map((x) => ({ n: x.closest('[data-n]').dataset.n, cls: x.className, style: x.getAttribute('style') || '', bg: getComputedStyle(x).backgroundImage })))
    const f = await faces()
    const ry = f.find((x) => x.n === 'Rowan'), la = f.find((x) => x.n === 'Jude')
    check(/\bry\b/.test(ry.cls) && !/\btc\b/.test(ry.cls) && ry.style === '', 'no colour from the host: Rowan keeps his tone class', ry)
    check(/rgb\(157, 184, 162\)/.test(ry.bg) && /rgb\(116, 148, 124\)/.test(ry.bg), 'no colour from the host: Rowan\'s face is exactly his own gradient (v44: its darker end is lightened to #74947C so the initial reads at 4.5:1)', ry.bg)
    check(/\btc\b/.test(la.cls) && /--tone:\s*#c48f63/.test(la.style), 'a colour from the host: Jude\'s face uses it', la)
    check(!/\bla\b/.test(la.cls) && !/rgb\(169, 183, 201\)/.test(la.bg), 'and not the old blue', la.bg)

    /* live: the host changes who has a colour, tells Folded, and the tiles update in place */
    await page.evaluate(() => { window.__same = 'same-document'; const h = window.FoldedHost, p = h.people; window.__colours = { Rowan: '#f5f0a0', Jude: undefined }; h.people = async () => (await p.call(h)).map((x) => { const c = { ...x }; delete c.colour; if (window.__colours[x.id]) c.colour = window.__colours[x.id]; return c }) })
    await page.evaluate(() => window.demoHere(['Sam', 'Rowan', 'Jude'])); await page.waitForTimeout(300)
    const g = await faces()
    const ry2 = g.find((x) => x.n === 'Rowan'), la2 = g.find((x) => x.n === 'Jude')
    check(/\btc\b/.test(ry2.cls) && /--tone:\s*#f5f0a0/.test(ry2.style), 'changed live: Rowan now has the host\'s colour', ry2)
    check(/\bla\b/.test(la2.cls) && !/\btc\b/.test(la2.cls) && la2.style === '' && /rgb\(169, 183, 201\)/.test(la2.bg), 'changed live: Jude\'s colour taken away, his tone is back exactly', la2)
    check(await page.evaluate(() => window.__same) === 'same-document' && page.navs === 1, 'changed live: no reload')
    /* a colour that is not #rrggbb is ignored */
    for (const bad of ['red', '#fff', '#12345', 'rgb(1,2,3)', 7, null, '#12345g']) {
      await page.evaluate((b) => { window.__colours = { Rowan: b, Jude: b } }, bad); await page.evaluate(() => window.demoHere(['Sam', 'Rowan', 'Jude'])); await page.waitForTimeout(150)
      const h = await faces()
      check(h.every((x) => !/\btc\b/.test(x.cls) && x.style === ''), `a colour that is not #rrggbb (${JSON.stringify(bad)}) is ignored, the tones stay`, h)
    }
    await page.close()
  }

  /* ---- the names on the lines they say while a wardrobe fills: Rowan's tone, Jude's colour; then the colour changed mid-way ---- */
  {
    const page = await open(browser, base, '?pair=1&place=Australia,AUD', errors)
    await page.selectOption('#skipsel', 'more')
    await page.waitForSelector('#whererow', { state: 'attached', timeout: 15000 })
    await page.click('[data-h="make"]')
    await page.click('#go')
    await page.waitForSelector('#seenew', { timeout: 40000 })
    const spk = () => page.evaluate(() => [...document.getElementById('ward').shadowRoot.querySelectorAll('#lines p[data-who] .spk')].map((b) => ({ who: b.parentElement.dataset.who, cls: b.className, style: b.getAttribute('style') || '', color: getComputedStyle(b).color })))
    const s = await spk()
    const r = s.find((x) => x.who === 'Rowan'), l = s.find((x) => x.who === 'Jude')
    check(r && /\bt-ry\b/.test(r.cls) && !/\btc\b/.test(r.cls) && r.style === '', 'lines: Rowan\'s name keeps his tone class', r)
    check(r && parse(r.color).map(Math.round).join() === '185,211,185', 'lines: and exactly his old colour (#B9D3B9)', r && r.color)
    check(l && /\btc\b/.test(l.cls) && /--tone:\s*#c48f63/.test(l.style), 'lines: Jude\'s name uses the host\'s colour', l)
    const lc = parse(l.color)
    check(DARK.every((g) => ratio(lc, rgbOf(g)) >= 4.5), 'lines: on the room\'s dark grounds his name holds 4.5:1', DARK.map((g) => +ratio(lc, rgbOf(g)).toFixed(2)))
    /* the host changes Jude's colour while the lines are showing: the name updates, no reload */
    await page.evaluate(() => { const h = window.FoldedHost, p = h.people; h.people = async () => (await p.call(h)).map((x) => x.id === 'Jude' ? { ...x, colour: '#0b1630' } : x) })
    await page.evaluate(() => window.demoHere(['Sam', 'Rowan', 'Jude'])); await page.waitForTimeout(300)
    const t = (await spk()).find((x) => x.who === 'Jude')
    check(t && /--tone:\s*#0b1630/.test(t.style), 'lines: a colour changed live reaches a name already on screen', t)
    check(t && DARK.every((g) => ratio(parse(t.color), rgbOf(g)) >= 4.5), 'lines: even a very dark navy holds 4.5:1 there', t && t.color)
    await page.close()
  }

  /* ---- contrast, for every ground, on the real rules (built into a page the way Folded builds its own) ---- */
  {
    const page = await open(browser, base, '', errors)
    const out = await page.evaluate(async (colours) => {
      const host = document.getElementById('ward'), R = host.shadowRoot || host.attachShadow({ mode: 'open' })
      if (!R.querySelector('style')) R.innerHTML = '<style>' + WARD.css + '</style>' + WARD.html   // the wardrobe's own CSS, as built into the page
      const rows = [], ground = host.getAttribute('data-ground'); host.removeAttribute('data-ground')   // the wardrobe's own light ground
      for (const [name, hex] of colours) {
        const t = FoldedStore.toneFrom(hex)
        const vars = `--tone:${t.tone};--tone-hi:${t.hi};--tone-lo:${t.lo};--tone-ink:${t.ink}`
        const mk = (root, html) => { const d = document.createElement('div'); d.innerHTML = html; root.appendChild(d); return d }
        const q1 = mk(document.body, `<div class="ln"><b class="spk tc" style="${vars}">x</b></div>`)
        const q2 = mk(document.body, `<p class="cvoice tc" style="${vars}"><b>x</b> y</p>`)
        const q3 = mk(document.body, `<span class="face tc" style="${vars}">R</span>`)
        const w1 = mk(R, `<div class="lines"><p><b class="spk tc" style="${vars}">x</b></p></div>`)
        const w2 = mk(R, `<div class="nsthink"><div class="lines"><p><b class="spk tc" style="${vars}">x</b></p></div></div>`)
        const col = (el) => getComputedStyle(el).color, op = (el) => +getComputedStyle(el).opacity
        rows.push({ name, hex, t,
          qSpk: col(q1.querySelector('.spk')), qSpkOp: op(q1.querySelector('.spk')),
          qRowan: col(q2.querySelector('b')), qRowanOp: op(q2.querySelector('b')),
          faceInk: col(q3.firstElementChild), faceBg: getComputedStyle(q3.firstElementChild).backgroundImage,
          wLight: col(w1.querySelector('.spk')), wDark: col(w2.querySelector('.spk')) })
        ;[q1, q2, q3, w1, w2].forEach((d) => d.remove())
      }
      if (ground !== null) host.setAttribute('data-ground', ground)
      return rows
    }, COLOURS)
    console.log('\n  colour            hex      tint(hi) shade(lo)  worst on dark (names)  worst on light   face letter')
    for (const r of out) {
      const dark = (c, op) => Math.min(...DARK.map((g) => ratio(over(parse(c), rgbOf(g), op), rgbOf(g))))
      const dq = Math.min(dark(r.qSpk, r.qSpkOp), dark(r.qRowan, r.qRowanOp)), dw = dark(r.wDark, 1)
      const li = Math.min(...LIGHT.map((g) => ratio(parse(r.wLight), rgbOf(g))))
      const ink = ratio(rgbOf(r.t.tone), parse(r.faceInk))
      console.log(`  ${r.name.padEnd(17)} ${r.hex}  ${r.t.hi.padStart(4)}     ${r.t.lo.padStart(4)}       ${dq.toFixed(2).padStart(5)} / wardrobe room ${dw.toFixed(2)}   ${li.toFixed(2).padStart(5)}          ${ink.toFixed(2)}`)
      check(dq >= 4.5 && dw >= 4.5, `contrast ${r.name} ${r.hex}: the light tint holds 4.5:1 on every dark ground (names at their softened opacity)`, { dq, dw })
      check(li >= 4.5, `contrast ${r.name} ${r.hex}: the deep shade holds 4.5:1 on the wardrobe's light grounds`, li)
      check(ink >= 4.5, `contrast ${r.name} ${r.hex}: the letter on their face holds 4.5:1 against the colour`, ink)
    }
    check(out[0] && out[0].wLight !== out[0].wDark, 'the same colour is a deep shade on light and a light tint on dark')
    await page.close()
  }

  check(errors.length === 0, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `\n${failed} FAILED` : '\nall ok')
  process.exit(failed ? 1 : 0)
}
main().catch((e) => { console.error(e); server.close(); process.exit(1) })
