/* Checks Folded's own cutter (src/make.js) on drawn test pictures, where the true garment is known exactly.
 *
 *   node tools/cutter-check.cjs                 the cutter in src/make.js
 *   node tools/cutter-check.cjs path/to/make.js another copy of it (an older one, to compare)
 *
 * Needs Playwright (npm i -g playwright, or NODE_PATH pointing at one). Each picture is a garment on a plain
 * background with a soft cast shadow and a little noise, drawn in the page. The cutter runs on it as it would on a
 * made piece; its full-size mask (the picture just before it's cropped) is compared with the truth:
 *   kept      share of the garment that stays solid
 *   dark      share of the dark parts (sleeves, trims) that stay solid
 *   cleared   share of the background that goes clear
 *   shadow    share of the cast shadow that goes clear
 *   spill     on a chroma key: how much key colour is left along the garment's edge beyond its own (levels, 0–255)
 * It fails (exit 1) when a garment loses more than 3% of itself, a dark part more than 5%, or 3% of the background
 * or 10% of a shadow stays behind, or more than 6 levels of key colour stay on an edge.
 */
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')

const make = fs.readFileSync(process.argv[2] || path.join(__dirname, '..', 'src', 'make.js'), 'utf8')

const KG = [20, 205, 50], KM = [225, 30, 215] // chroma green and magenta, as a painter gives them
// Each case: the background, the body's colour and the dark parts' colour (null for a one-colour garment).
const CASES = [
  { name: 'raglan tee on charcoal', bg: [43, 43, 43], body: [236, 228, 208], dark: [27, 35, 64] },
  { name: 'raglan tee on mid grey', bg: [140, 140, 140], body: [236, 228, 208], dark: [27, 35, 64] },
  { name: 'raglan tee on light grey', bg: [228, 228, 228], body: [236, 228, 208], dark: [27, 35, 64] },
  { name: 'raglan tee on white', bg: [255, 255, 255], body: [236, 228, 208], dark: [27, 35, 64] },
  { name: 'charcoal-grey sleeves on charcoal', bg: [43, 43, 43], body: [236, 228, 208], dark: [62, 62, 66] },
  { name: 'cream knit on charcoal', bg: [43, 43, 43], body: [236, 228, 208], dark: null },
  { name: 'navy top on white', bg: [255, 255, 255], body: [30, 40, 72], dark: null },
  { name: 'pine knit on white', bg: [255, 255, 255], body: [38, 82, 60], dark: [24, 52, 38] },
  // Neutrals: a shadow is grey too, so a grey garment mustn't be taken for one.
  { name: 'light grey tee on white', bg: [255, 255, 255], body: [200, 200, 200], dark: null },
  { name: 'pale grey tee on white', bg: [255, 255, 255], body: [225, 225, 225], dark: null },
  { name: 'black tee on charcoal', bg: [43, 43, 43], body: [18, 18, 18], dark: null },
  { name: 'dark grey tee on white', bg: [255, 255, 255], body: [30, 30, 30], dark: null },
  { name: 'grey marl tee on charcoal', bg: [43, 43, 43], body: [150, 150, 150], dark: null },
  { name: 'grey tee on mid grey', bg: [140, 140, 140], body: [110, 110, 110], dark: null },
  { name: 'light grey on mid grey', bg: [140, 140, 140], body: [195, 195, 195], dark: null },
  // Soft outlines (a 3px blur), as a painter sometimes gives
  { name: 'blurred grey on white', bg: [255, 255, 255], body: [190, 190, 190], dark: null, blur: 3 },
  { name: 'blurred navy on white', bg: [255, 255, 255], body: [30, 40, 72], dark: null, blur: 3 },
  // On a chroma key (how pieces are made now), with a 2–3px fringe of the key colour spilling onto the garment
  { name: 'grey marl on green key', bg: KG, body: [150, 150, 150], dark: null, spill: true },
  { name: 'white tee on green key', bg: KG, body: [246, 246, 246], dark: null, spill: true },
  { name: 'black tee on green key', bg: KG, body: [18, 18, 18], dark: null, spill: true },
  { name: 'raglan tee on green key', bg: KG, body: [236, 228, 208], dark: [27, 35, 64], spill: true },
  { name: 'navy top on green key', bg: KG, body: [30, 40, 72], dark: null, spill: true },
  { name: 'olive tee on magenta key', bg: KM, body: [107, 112, 50], dark: null, spill: true },
  { name: 'pine raglan on magenta key', bg: KM, body: [38, 82, 60], dark: [24, 52, 38], spill: true },
  // key caught inside the garment, out of the edges' reach: a halter's neck hole, a gap under an arm
  { name: 'tee with a hole, green key', bg: KG, body: [214, 150, 40], dark: null, spill: true, hole: true },
  { name: 'tee with a hole, magenta key', bg: KM, body: [107, 112, 50], dark: null, spill: true, hole: true },
  // Never made this way (makePrompt puts a pale piece on charcoal): shown, not held to the bar
  { name: 'white tee on white (never made)', bg: [255, 255, 255], body: [246, 246, 246], dark: null, info: true },
  { name: 'dark grey tee on charcoal (never made)', bg: [43, 43, 43], body: [30, 30, 30], dark: null, info: true },
]

async function run(page, c) {
  return page.evaluate(async (c) => {
    const W = 640, H = 640
    const canvas = () => { const t = document.createElement('canvas'); t.width = W; t.height = H; return t }
    // the garment on its own: a drawn raglan tee (body, then sleeves and neck band in the dark colour), or one of the
    // demo's real cut-outs, laid in the middle of the frame
    const piece = canvas(), pg = piece.getContext('2d'), darkMask = canvas(), dg = darkMask.getContext('2d')
    if (c.photo) {
      const im = new Image(); im.src = c.photo; await im.decode()
      const s = Math.min(W * 0.68 / im.width, H * 0.68 / im.height), w = im.width * s, h = im.height * s
      pg.drawImage(im, (W - w) / 2, (H - h) / 2, w, h)
    } else {
      const body = new Path2D('M250 150 Q320 185 390 150 L430 175 L440 520 Q320 540 200 520 L210 175 Z')
      const sleeves = new Path2D('M250 150 L210 175 L205 300 L150 330 L95 250 Z M390 150 L430 175 L435 300 L490 330 L545 250 Z')
      const neck = new Path2D('M250 150 Q320 185 390 150 L392 162 Q320 200 248 162 Z')
      if (c.blur) pg.filter = `blur(${c.blur}px)`; pg.fillStyle = `rgb(${c.body})`; pg.fill(body)
      pg.fillStyle = `rgb(${c.dark || c.body})`; pg.fill(sleeves); pg.fill(neck)
      const shade = pg.createLinearGradient(0, 150, 0, 540); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.08)')
      pg.save(); pg.clip(body); pg.fillStyle = shade; pg.fillRect(0, 0, W, H); pg.restore()
      dg.fillStyle = '#000'; dg.fill(sleeves); dg.fill(neck)
      if (c.hole) { pg.save(); pg.globalCompositeOperation = 'destination-out'; pg.beginPath(); pg.arc(320, 330, 45, 0, Math.PI * 2); pg.fill(); pg.restore() }
    }
    const whole = pg.getImageData(0, 0, W, H).data, darkOnly = dg.getImageData(0, 0, W, H).data
    // the shadow: the garment's silhouette, offset and blurred
    const sh = canvas(), sg = sh.getContext('2d'); sg.filter = 'blur(12px)'; sg.drawImage(piece, 10, 14)
    const shadow = sg.getImageData(0, 0, W, H).data
    // the picture: background with a faint fall-off towards the corners, the shadow, the garment, then noise
    const cv = canvas(), g = cv.getContext('2d', { willReadFrequently: true })
    g.fillStyle = `rgb(${c.bg})`; g.fillRect(0, 0, W, H)
    const vg = g.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.75)
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.05)')
    g.fillStyle = vg; g.fillRect(0, 0, W, H)
    const img = g.getImageData(0, 0, W, H), d = img.data
    for (let p = 0; p < W * H; p++) { const a = shadow[p * 4 + 3] / 255 * 0.32; for (let k = 0; k < 3; k++) d[p * 4 + k] *= 1 - a }
    g.putImageData(img, 0, 0)
    g.drawImage(piece, 0, 0)
    const clean = g.getImageData(0, 0, W, H).data.slice()
    // spill: the key colour cast onto the garment's last few pixels, strongest at the edge
    let near = null
    {
      const o = canvas(), og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, W, H); og.globalCompositeOperation = 'destination-out'; og.drawImage(piece, 0, 0)
      const b = canvas(), bgc = b.getContext('2d'); bgc.filter = 'blur(2px)'; bgc.drawImage(o, 0, 0); near = bgc.getImageData(0, 0, W, H).data
    }
    if (c.spill) {
      const im = g.getImageData(0, 0, W, H), dd = im.data
      for (let p = 0; p < W * H; p++) { if (whole[p * 4 + 3] < 250) continue; const w = near[p * 4 + 3] / 255 * 0.7; if (w <= 0) continue; for (let k = 0; k < 3; k++) dd[p * 4 + k] = dd[p * 4 + k] * (1 - w) + c.bg[k] * w }
      g.putImageData(im, 0, 0)
    }
    const im2 = g.getImageData(0, 0, W, H), d2 = im2.data
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    for (let i = 0; i < d2.length; i += 4) { const n = (rnd() - 0.5) * 10; for (let k = 0; k < 3; k++) d2[i + k] = Math.max(0, Math.min(255, d2[i + k] + n + (rnd() - 0.5) * 4)) }
    g.putImageData(im2, 0, 0)
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'))
    // the cutter's own mask: the first full-size picture it writes back, just before it crops
    let mask = null
    const put = CanvasRenderingContext2D.prototype.putImageData
    CanvasRenderingContext2D.prototype.putImageData = function (im, ...rest) { if (!mask && im.width === W && im.height === H) mask = new Uint8ClampedArray(im.data); return put.call(this, im, ...rest) }
    let out
    try { out = await window.FoldedMake.cutOut(blob) } finally { CanvasRenderingContext2D.prototype.putImageData = put }
    // spill left: along the garment's edge, how much more key colour the cut-out holds than the garment really has
    const keyEx = (r, gg, b) => (c.bg[1] > c.bg[0] ? gg - Math.max(r, b) : Math.min(r, b) - gg)
    let sp = 0, spn = 0
    for (let p = 0; p < W * H; p++) {
      if (whole[p * 4 + 3] < 250 || near[p * 4 + 3] < 20 || mask[p * 4 + 3] < 128) continue
      const i = p * 4; sp += Math.max(0, keyEx(mask[i], mask[i + 1], mask[i + 2]) - Math.max(0, keyEx(clean[i], clean[i + 1], clean[i + 2]))); spn++
    }
    let g1 = 0, g2 = 0, dk1 = 0, dk2 = 0, b1 = 0, b2 = 0, s1 = 0, s2 = 0
    for (let p = 0; p < W * H; p++) {
      const solid = mask[p * 4 + 3] >= 128, inG = whole[p * 4 + 3] >= 250, outG = whole[p * 4 + 3] === 0
      if (inG) { g1++; if (solid) g2++ }
      if (darkOnly[p * 4 + 3] >= 250 && c.dark) { dk1++; if (solid) dk2++ }
      if (outG) {
        b1++; if (!solid) b2++
        if (shadow[p * 4 + 3] > 40) { s1++; if (!solid) s2++ }
      }
    }
    const pc = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null)
    return { kept: pc(g2, g1), dark: c.dark ? pc(dk2, dk1) : null, cleared: pc(b2, b1), shadow: pc(s2, s1), ok: out.ok, spill: c.spill ? Math.round(sp / Math.max(1, spn) * 10) / 10 : null }
  }, c)
}

// The demo's own cut-outs (real made pieces: knit, wrap top, flannel, jacket, jeans, boots), laid back on white and
// on charcoal, as a check that real fabric and real outlines still come out whole.
const CUT = path.join(__dirname, '..', 'app', 'cut')
for (const f of fs.readdirSync(CUT).filter((x) => x.endsWith('.png')).sort()) {
  const photo = 'data:image/png;base64,' + fs.readFileSync(path.join(CUT, f)).toString('base64')
  for (const [bn, bg] of [['white', [255, 255, 255]], ['charcoal', [43, 43, 43]]]) CASES.push({ name: `${f.replace('.png', '')} on ${bn}`, bg, photo, dark: null })
}

;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setContent('<!doctype html><meta charset="utf-8"><body></body>')
  await page.addScriptTag({ content: make })
  let bad = 0
  console.log('case'.padEnd(36), 'kept'.padStart(6), 'dark'.padStart(6), 'cleared'.padStart(8), 'shadow'.padStart(7), 'spill'.padStart(6), '  ok')
  for (const c of CASES) {
    const r = await run(page, c)
    const fail = !c.info && (r.kept < 97 || (r.dark != null && r.dark < 95) || r.cleared < 97 || r.shadow < 90 || (r.spill != null && r.spill > 6))
    if (fail) bad++
    const f = (v) => (v == null ? '-' : v + '%')
    console.log(c.name.padEnd(36), f(r.kept).padStart(6), f(r.dark).padStart(6), f(r.cleared).padStart(8), f(r.shadow).padStart(7), String(r.spill ?? '-').padStart(6), ' ', r.ok, fail ? '  ← fails' : '')
  }
  await browser.close()
  if (errors.length) { console.log('page errors:', errors); bad++ }
  console.log(bad ? `${bad} failing` : 'all pass')
  process.exit(bad ? 1 : 0)
})()
