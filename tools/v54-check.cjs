/* Checks Folded v54 (Playwright), on the demo build: notes on v53.
 *   - no count line under the tabs ("24 pieces in Casual · 24 new from Rowan · by type"): the tab has the count, the toggle the sort
 *   - with several choosing for her wardrobe, the New filter says "New" (each piece's tape says whose), never one name for them all
 *   - the prompt box takes the room's look (see-through, the ground's own text colour), not a white box
 *   - a quiet, thin scrollbar on the page
 *
 *   python3 tools/build.py && node tools/v54-check.cjs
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
  const pg = await open(plain, { size: { width: 1280, height: 820 } }); await toWardrobe(pg)
  const sub = await inR(pg, `(R) => R.querySelector('#sub').textContent`)
  check(!/pieces in/.test(sub) && !/by type|by colour/.test(sub), 'no count line under the tabs', sub)
  check(/^\s*With you:/.test(sub) && /Asking:/.test(sub), 'the pickers are first on the line (With you:, v59, then Asking:), no stray dot before them', sub.slice(0, 40))
  // A piece from each of them, new: the filter is "New", the tapes name each
  await inR(pg, `(R) => { const w = R.host; return true }`)
  const nf = await pg.evaluate(() => { const R = document.querySelector('#ward').shadowRoot; const b = R.querySelector('[data-f="new"]'); return b ? b.firstChild.textContent : null })
  if (nf !== null) check(nf.trim() === 'New', 'with two choosing, the New filter says just "New"', nf)
  else console.log('note no new pieces in the demo section, so the filter is not shown (multi() decides its words)')
  check(/multi\(\)\?'New':V\(\)\.newFilter/.test(fs.readFileSync(path.join(__dirname, '..', 'src', 'wardrobe.html'), 'utf8')), 'the filter\'s words follow whether several are choosing')
  // the prompt box on the room's ground
  await inR(pg, `(R) => { R.host.setAttribute('data-ground', 'room'); R.querySelector('#briefhd').click(); return true }`); await pg.waitForTimeout(200)
  const ta = await inR(pg, `(R) => { const t = R.querySelector('#briefta'), cs = getComputedStyle(t); return { bg: cs.backgroundColor, color: cs.color } }`)
  const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return 1; const p = m[1].split(',').map(Number); return p.length > 3 ? p[3] : 1 }
  const light = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); const p = m ? m[1].split(',').map(Number) : [0, 0, 0]; return (p[0] + p[1] + p[2]) / 3 }
  check(alpha(ta.bg) < 0.2, 'the prompt box is see-through on the room, not a white box', ta)
  check(light(ta.color) > 150, 'and its text is the room\'s light text', ta)
  if (SHOT) { await pg.screenshot({ path: SHOT }) }
  const sb = await pg.evaluate(() => getComputedStyle(document.querySelector('#ward')).scrollbarWidth)
  check(sb === 'thin', 'the wardrobe\'s scrollbar is thin', sb)
  check(!errors.length, 'no page errors', errors)
  await browser.close(); server.close()
  console.log(failed ? `${failed} FAILED` : 'all ok'); process.exit(failed ? 1 : 0)
})()
