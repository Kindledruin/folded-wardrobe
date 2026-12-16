/* How a piece is made, and how it's lifted off its background.
 *
 * makePrompt(): the one prompt every image tool is given, so every piece comes back staged the same way:
 *   one garment, flat lay, seen from straight above, evenly lit, on a flat chroma-key background (green, or magenta
 *   for a green-ish garment), with room around it. That staging is what lets the cutter below work without a model.
 *
 * cutOut(): Folded's own cutter. On a chroma-key background it keys on that hue (anything not key-coloured stays,
 *   however grey, white or black) and takes the key's cast back off the edges. Otherwise (pieces made before, or a
 *   plain background) it reads the background from the image's edges, floods inward from the edges
 *   through the background and its shadows (never across the garment's sharp outline), and makes it transparent,
 *   matting the boundary and taking the background's tint back out of the edge pixels. It runs in the page, needs no model download and no key,
 *   and works in every host. It's built for made pieces on a plain background. It also takes found shop photos,
 *   which are usually on white or light grey: a found piece is only kept cut when the cut is trusted (a plain
 *   background, a sensible share of the frame) and doesn't look worn by someone (worn()); otherwise the shop's photo
 *   is kept uncut and that's said. A host can offer a heavier cutter as host.cutOut(), and Folded uses it first.
 */
(function () {
  const LIGHT_FAMILIES = new Set(['Whites', 'Creams'])
  const LIGHT_WORDS = /\b(white|cream|ivory|ecru|oatmeal|bone|stone|pale|light|pastel|sand|beige|natural)\b/i

  const GREY_WORDS = /\b(grey|gray|marl|heather|silver|ash|dove|smoke|pewter)\b/i
  const DARK_FAMILIES = new Set(['Blacks', 'Navies'])
  const DARK_WORDS = /\b(black|navy|charcoal|dark|midnight|ink|indigo|espresso|chocolate|oxblood|burgundy|forest|slate|graphite|jet|onyx)\b/i

  const GREEN_FAMILIES = new Set(['Greens'])
  const GREEN_WORDS = /\b(green|greens|teal|olive|sage|mint|emerald|khaki|lime|jade|moss|pine|forest|chartreuse|seafoam|bottle|turquoise|aqua|avocado|pistachio)\b/i
  const MAGENTA_FAMILIES = new Set(['Pinks', 'Purples'])
  const MAGENTA_WORDS = /\b(magenta|pink|pinks|fuchsia|purple|purples|violet|plum|lilac|lavender|mauve|berry|raspberry|orchid|cerise|rose)\b/i
  const KEYS = {
    green: { name: 'chroma green', hex: '#00FF00', key: 'green', words: 'pure, flat, evenly lit chroma-key green (#00FF00)', avoid: 'green' },
    magenta: { name: 'chroma magenta', hex: '#FF00FF', key: 'magenta', words: 'pure, flat, evenly lit chroma-key magenta (#FF00FF)', avoid: 'magenta or pink' },
  }

  /** The background a piece is made on: a loud chroma-key colour the cutter can key on by hue, so a garment's own
   *  greys, whites, blacks and two-tones never look like background. Chroma green, unless the garment is green-ish
   *  (green, teal, olive…), then hot magenta. A garment that's both green-ish and pink-ish has no safe key, and gets
   *  the plain background from before (plainBackgroundFor). */
  function backgroundFor(piece) {
    const words = `${piece.colour || ''} ${piece.name || ''} ${piece.details || ''}`, fam = piece.family || piece.fam
    const green = GREEN_FAMILIES.has(fam) || GREEN_WORDS.test(words), magenta = MAGENTA_FAMILIES.has(fam) || MAGENTA_WORDS.test(words)
    if (green && magenta) return plainBackgroundFor(piece)
    return green ? KEYS.magenta : KEYS.green
  }

  /** The plain background, for a piece no key colour suits: white, unless the garment itself is pale, then charcoal.
   *  A garment that's both pale and dark (a cream tee with navy raglan sleeves) gets mid grey, so neither part sits on
   *  a background close to its own colour. A grey that isn't dark (grey marl, heather, silver) counts as pale. */
  function plainBackgroundFor(piece) {
    const words = `${piece.colour || ''} ${piece.name || ''} ${piece.details || ''}`
    const dark = DARK_FAMILIES.has(piece.family || piece.fam) || DARK_WORDS.test(words)
    // a grey that isn't a dark one (grey marl, heather, silver) is pale enough to want the dark background
    const pale = LIGHT_FAMILIES.has(piece.family || piece.fam) || LIGHT_WORDS.test(words) || (GREY_WORDS.test(words) && !dark)
    if (pale && dark) return { name: 'mid grey', hex: '#8C8C8C', words: 'plain, flat, even mid grey (#8C8C8C)' }
    return pale ? { name: 'charcoal', hex: '#2B2B2B', words: 'plain, flat, even charcoal grey (#2B2B2B)' } : { name: 'white', hex: '#FFFFFF', words: 'plain, flat, even pure white (#FFFFFF)' }
  }

  /* What each kind is called to the painter (v34). A skirt is a bottom. A one-piece (dress, jumpsuit, playsuit, overalls) is drawn
   * whole, as one garment. The extras are items that lie on their own: an accessory is never worn, held or shown on anyone.
   * (v45) A one-piece names no alternatives to the painter: listing "a dress, jumpsuit, playsuit or overalls" had it paint overalls for a
   * long or full-length piece. The piece's own name says which it is.
   * (v49) the accessory list also names v49's sunglasses, gloves, hair accessories, tights and socks, so the painter knows each is an accessory, laid out on its own. */
  const TYPE_WORDS = {
    top: 'top', layer: 'layer (a jacket, overshirt or cardigan)', bottom: 'bottom: a pair of trousers, jeans or shorts, or a skirt', shoes: 'pair of shoes, side by side',
    dress: 'one-piece garment, exactly the kind its name says, laid out whole as one garment',
    accessory: 'accessory (a bag, belt, hat or cap, scarf, tie, wallet, piece of jewellery or watch, sunglasses, gloves, hair accessory, tights or socks), on its own', sleep: 'piece of sleepwear or loungewear', swim: 'piece of swimwear',
    under: 'item or set of underwear or lingerie',
  }
  /* (v46) A one-piece she chose (the questions' One-pieces group: jumpsuit, playsuit, overalls / dungarees, boilersuit) is painted as exactly
   * that, said in plain words, never as a dress or as a separate top and trousers. Read from the piece's own name, first match. */
  const ONE_PIECES = [
    [/\b(boiler ?suits?)\b/i, 'boilersuit', 'It is a boilersuit: one long-sleeved, front-fastening work suit with full-length trouser legs, a single garment. It is not a dress, and not a separate jacket and trousers.'],
    [/\b(overalls|dungarees)\b/i, 'overalls', 'It is a pair of overalls (dungarees): trousers with a bib front and shoulder straps, all one garment. It is not a dress, and not separate trousers.'],
    [/\b(play ?suits?|rompers?)\b/i, 'playsuit', 'It is a playsuit: one garment, a top joined at the waist to shorts. It is not a dress or a skirt, and not a separate top and shorts.'],
    [/\b(jump ?suits?)\b/i, 'jumpsuit', 'It is a jumpsuit: one garment, a top joined at the waist to full-length trouser legs. It is not a dress, and not a separate top and trousers.'],
  ]
  /** (v46) Which one-piece a piece is, from its own name only (details can mention other things: "wear it over overalls"): { key, words } or null. */
  function onePieceOf(piece) {
    const f = ONE_PIECES.find(([re]) => re.test(String((piece && piece.name) || '')))
    return f ? { key: f[1], words: f[2] } : null
  }
  /** The kinds that aren't clothes lying out with sleeves and legs: shown as an item, straps and chains laid out. */
  const ITEM_KINDS = new Set(['accessory'])

  /**
   * piece: { type, name, colour, fabric?, details?, fit? }
   * profile (optional): { loves: ['square neck', …], nevers: ['puffed sleeves', …], whimsy?: 'plain' | 'extra' | 'whimsical' }
   * whimsy (v32): how much creative licence the painter has with the garment itself (docs/host.md, "How far to go").
   * Plain (or nothing) is the prompt as it always was. The licence only ever touches the garment: the keying
   * background, the framing, the light, her nevers and "one garment only" are the same at every level.
   */
  const LICENCE = {
    extra: `Give it one small, unexpected touch of its own: an unusual trim, a strange button, or a colour accent she would not have picked herself. It is still an ordinary, wearable garment.`,
    whimsical: `Let the design run loose: fantastical touches, odd shapes and details that probably should not exist, but that someone would happily wear. It is still one single garment that a person could actually put on and be comfortable in.`,
  }
  function makePrompt(piece, profile = {}) {
    const bg = backgroundFor(piece)
    // (v52) a name that already says its colour ("navy henley") isn't given the colour a second time: whole word, any case
    const hue = String(piece.colour || '').trim()
    const said = !!hue && !!piece.name && new RegExp('(^|[^a-z0-9])' + hue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+') + '($|[^a-z0-9])', 'i').test(String(piece.name))
    const what = [said ? '' : piece.colour, piece.fabric, piece.name].filter(Boolean).join(' ')
    const item = ITEM_KINDS.has(piece.type), thing = item ? 'item' : 'garment'
    const one = ['dress', 'top', 'bottom', 'layer'].includes(piece.type) ? onePieceOf(piece) : null   // (v46) a one-piece is drawn as exactly that kind
    const lines = [
      `A photorealistic flat-lay product photograph of a single ${TYPE_WORDS[one ? 'dress' : piece.type] || 'garment'}: ${what}.`,
      one ? one.words : '',
      piece.details ? `Details: ${piece.details}.` : '',
      piece.fit ? `Cut and fit: ${piece.fit}.` : '',
      // (v53) the section's brief, one short line, so the picture matches the section's look (the host caps the whole prompt, so this is cut at 240)
      profile.brief && String(profile.brief).trim() ? `Section: ${profile.section ? String(profile.section).replace(/\s+/g, ' ').trim().slice(0, 40) + ': ' : ''}${String(profile.brief).replace(/\s+/g, ' ').trim().slice(0, 240)}` + (String(profile.brief).replace(/\s+/g, ' ').trim().length > 240 ? '…' : '') + '.' : '',
      LICENCE[profile.whimsy] ? `${LICENCE[profile.whimsy]} The creative licence is for the garment alone: everything said about the background, the framing and the light still applies exactly, and no part of the ${thing} may be the background's own colour, or it would be cut away with it.` : '',
      item ? `The item lies flat and neatly arranged on its own, seen from directly above, centred in the frame, with straps, chains and fastenings laid out naturally so its whole shape reads clearly. It is never worn, held or modelled by anyone.`
        : piece.type === 'under' ? `The piece lies flat and neatly arranged on its own, seen from directly above, centred in the frame, as a plain product shot with straps and edges laid out so its whole shape reads clearly. It is never shown on a body, a mannequin or a bust, and nothing about it is suggestive.${/\b(set|matching|robe)\b/i.test(what + ' ' + (piece.details || '')) ? ` Where it is a set, or a robe with a set, every part is laid out flat beside the others, each fully visible and none overlapping or touching, so the whole arrangement stays one compact group in the centre of the frame.` : ''}`
        : `The garment lies flat and neatly arranged, seen from directly above, centred in the frame, with sleeves and legs laid out naturally so its whole shape reads clearly.`,
      `It sits on a ${bg.words} background that fills the entire frame edge to edge: no surface texture, no props, no hangers, no tags, no other objects.`,
      `Soft, even, shadowless studio light from above, so the background stays one uniform colour right up to the garment's edges.`,
      bg.key ? `The background is a keying colour only, one flat colour with no gradient: nothing on the ${thing} is ${bg.avoid}, and none of the background's colour reflects onto it.` : '',
      `The ${thing} takes up about seventy percent of the frame, with clear empty background on every side; nothing touches or crosses the edges.`,
      `True-to-life colour and fabric texture, sharp focus throughout.`,
      profile.nevers && profile.nevers.length ? `It has none of these: ${profile.nevers.join(', ')}.` : '',
      `No people, no mannequin, no text, no logos, no watermark. Square 1:1 image.`,
    ]
    return { prompt: lines.filter(Boolean).join(' '), background: bg }
  }

  /* ---------- the cutter ---------- */
  async function toCanvas(input, max) {
    const bmp = input instanceof Blob ? await createImageBitmap(input) : input
    const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight, s = Math.min(1, max / Math.max(w0, h0))
    const c = document.createElement('canvas'); c.width = Math.round(w0 * s); c.height = Math.round(h0 * s)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    return c
  }

  /* Colours are compared as lightness and two colour axes (red–green, yellow–blue), not as raw RGB, so a dark navy
   * sleeve reads as clearly blue against charcoal, and a cream body as clearly warm against light grey. */
  const opp = (r, g, b) => [0.299 * r + 0.587 * g + 0.114 * b, r - g, (r + g) / 2 - b]
  const far = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)
  const pct = (list, q) => { const v = Float32Array.from(list).sort(); return v.length ? v[Math.min(v.length - 1, Math.floor(v.length * q))] : 0 }

  /**
   * input: a Blob or a loaded image. Resolves { blob, ok, coverage } where blob is a transparent WebP (PNG where WebP
   * can't be made), at most 700px on its long side, cropped to
   * the garment, ok says whether the background was plain enough to trust the cut, and coverage is how much of
   * the frame the garment filled.
   *
   * How it decides what's background: never by colour alone across the whole picture. It floods in from the edges,
   * and a pixel only joins the background when it's reached from background next to it and is either
   *   - close to the background's own colour (read from a band around the edges), or
   *   - a soft cast shadow: the background darker, reached by a gentle step from its neighbour and still
   *     darkening, never across a sharp edge and never far across anything flat (a grey garment is flat).
   * A garment's outline is a sharp edge, so a part of it close in colour to the background (navy sleeves on
   * charcoal, a cream body on light grey) is kept, because the flood can't step over its outline to reach it.
   */
  async function cutOut(input, { max = 1024, pad = 0.04, outMax = 700 } = {}) {
    const c = await toCanvas(input, max), W = c.width, H = c.height, ctx = c.getContext('2d', { willReadFrequently: true })
    const img = ctx.getImageData(0, 0, W, H), d = img.data, N = W * H
    // 0. A softened copy, three pixels across, for every decision, so noise and grain don't steer the flood.
    const O = new Float32Array(N * 3), Bl = new Float32Array(N * 3)
    {
      const row = new Float32Array(N * 3)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let r = 0, g = 0, b = 0, n = 0
        for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= W) continue; const i = (y * W + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++ }
        const p = (y * W + x) * 3; row[p] = r / n; row[p + 1] = g / n; row[p + 2] = b / n
      }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let r = 0, g = 0, b = 0, n = 0
        for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; const p = (yy * W + x) * 3; r += row[p]; g += row[p + 1]; b += row[p + 2]; n++ }
        const p = (y * W + x) * 3, o = opp(r / n, g / n, b / n); O[p] = o[0]; O[p + 1] = o[1]; O[p + 2] = o[2]; Bl[p] = r / n; Bl[p + 1] = g / n; Bl[p + 2] = b / n
      }
    }
    const at = (p) => [O[p * 3], O[p * 3 + 1], O[p * 3 + 2]]
    // How sharply the colour changes at each pixel, whichever way the edge runs (a slanted sleeve as much as a
    // straight hem).
    const G = new Float32Array(N)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x, l = x > 0 ? p - 1 : p, r = x < W - 1 ? p + 1 : p, u = y > 0 ? p - W : p, dn = y < H - 1 ? p + W : p
      let gx = 0, gy = 0
      for (let k = 0; k < 3; k++) { gx += (O[r * 3 + k] - O[l * 3 + k]) ** 2; gy += (O[dn * 3 + k] - O[u * 3 + k]) ** 2 }
      G[p] = Math.sqrt(gx + gy) / 2
    }
    // 1. The background, read from a band around the edges: its colour, how even it is, and how much it changes
    //    from one pixel to the next (grain and light falling off).
    const band = Math.max(2, Math.round(Math.min(W, H) * 0.01)), edge = []
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (x >= band && x < W - band && y >= band && y < H - band) continue
      edge.push(y * W + x)
    }
    const medO = [0, 1, 2].map((k) => pct(edge.map((p) => O[p * 3 + k]), 0.5))
    const spread = pct(edge.map((p) => far(at(p), medO)), 0.9)
    const grain = pct(edge.map((p) => G[p]), 0.99)
    const med = [0, 1, 2].map((k) => { const v = edge.map((p) => d[p * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1] })
    // A chroma-key background (how pieces are made now): green or magenta all round the edges. Then the cutter keys
    // on that hue, not on lightness: anything that isn't the key colour stays, however grey, white or black it is.
    const exG = (r, g, b) => g - Math.max(r, b), exM = (r, g, b) => Math.min(r, b) - g
    const key = exG(...med) > 50 ? 'green' : exM(...med) > 50 ? 'magenta' : null
    const ex = key === 'green' ? exG : exM
    const kx = (p) => ex(Bl[p * 3], Bl[p * 3 + 1], Bl[p * 3 + 2]), kRatio = (p) => kx(p) / Math.max(1, Bl[p * 3], Bl[p * 3 + 1], Bl[p * 3 + 2])
    const kBg = key ? ex(...med) : 0, rBg = key ? kBg / Math.max(1, ...med) : 0
    const keyed = key && edge.filter((p) => kx(p) >= kBg * 0.5).length >= edge.length * 0.9
    // key-coloured: the key, or the key in shadow (darker, same hue): never a garment's own colour
    const keyish = (p) => kx(p) >= Math.max(20, kBg * 0.35) && kRatio(p) >= rBg * 0.6
    const plain = keyed || spread < 24
    const tCore = Math.max(9, Math.min(40, spread * 1.4 + 5))
    const tStep = Math.max(3, Math.min(8, grain * 1.6 + 0.8))
    // A cast shadow: the background, darker (never lighter, never by more than about half), its colour dimmed in
    // proportion, never a new colour. A shadow is a slope: it darkens steadily towards what casts it. So the flood only
    // follows it while it keeps getting darker (or holds), and only for a few pixels where it goes flat. A grey
    // garment is flat all the way across, and stops it there, even when a shadow runs right up to it in its own tone.
    const bgL = Math.max(1, medO[0]), tHue = Math.max(6, Math.min(24, spread * 1.2 + 4))
    const shade = (n) => { const L = O[n * 3], k = L / bgL; return L >= bgL * 0.5 && L <= bgL + tCore * 0.5 && Math.abs(O[n * 3 + 1] - medO[1] * k) <= tHue && Math.abs(O[n * 3 + 2] - medO[2] * k) <= tHue }
    const kG = Math.max(0.8, grain * 0.6), drop = Math.max(1.5, grain), FLAT = Math.max(3, Math.round(Math.min(W, H) / 200)), mono = Math.max(1.5, grain)
    // 2. Flood in from every edge pixel.
    const bg = new Uint8Array(N), q = new Int32Array(N), run = new Uint8Array(N), ref = new Float32Array(N)
    let qh = 0, qt = 0
    const core = (n) => far(at(n), medO) <= tCore
    if (keyed) {
      for (const p of edge) if ((p % W === 0 || p % W === W - 1 || p < W || p >= N - W) && !bg[p] && keyish(p)) { bg[p] = 1; q[qt++] = p }
      while (qh < qt) {
        const p = q[qh++], x = p % W, y = (p / W) | 0
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (n >= 0 && !bg[n] && keyish(n)) { bg[n] = 1; q[qt++] = n }
      }
      // Key caught inside the garment, where the edges can't reach: a neck hole, the gap under an arm. Nothing made
      // here is ever the key colour (makePrompt says so), so solid key anywhere is background too; it's grown out
      // over its own shadow the same way as from the edges.
      const seeds = qt
      for (let p = 0; p < N; p++) if (!bg[p] && kx(p) >= kBg * 0.6 && kRatio(p) >= rBg * 0.75) { bg[p] = 1; q[qt++] = p }
      if (qt > seeds) while (qh < qt) {
        const p = q[qh++], x = p % W, y = (p / W) | 0
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (n >= 0 && !bg[n] && keyish(n)) { bg[n] = 1; q[qt++] = n }
      }
    } else for (const p of edge) if ((p % W === 0 || p % W === W - 1 || p < W || p >= N - W) && !bg[p] && core(p)) { bg[p] = 1; ref[p] = O[p * 3]; q[qt++] = p }
    while (qh < qt) {
      const p = q[qh++], x = p % W, y = (p / W) | 0
      for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (n < 0 || bg[n]) continue
        const dn = far(at(n), medO)
        if (dn <= tCore) { bg[n] = 1; ref[n] = O[n * 3]; q[qt++] = n; continue }
        if (G[n] > tStep || !shade(n) || O[n * 3] > O[p * 3] + mono) continue
        // a shadow's slope eases off gradually; stepping over a garment's edge onto its flat face, it collapses at once
        if (G[n] < G[p] - kG) continue
        // how far since it last got noticeably darker: a shadow keeps darkening, a flat garment doesn't
        const darker = O[n * 3] <= ref[p] - drop, r = darker ? 0 : run[p] + 1
        if (r > FLAT) continue
        run[n] = r; ref[n] = darker ? O[n * 3] : ref[p]; bg[n] = 2; q[qt++] = n
      }
    }
    // 3. Alpha. The background goes clear. Along its edge, a band a few pixels deep is matted: each pixel there is
    //    read as part background (the nearest background colour, shadow included) and part garment (the nearest
    //    colour from inside it), so it fades by how much of each it holds, and the background's tint is taken back
    //    out of what's left.
    //    On a key background, a band a little deeper loses the key colour's cast (spill), so no edge glows.
    const RING = Math.max(3, Math.round(Math.min(W, H) / 220)), DEEP = keyed ? RING + 3 : RING, ring = new Uint8Array(N), from = new Int32Array(N).fill(-1), inner = new Int32Array(N).fill(-1)
    qh = 0; qt = 0
    for (let p = 0; p < N; p++) if (bg[p]) { q[qt++] = p; from[p] = p }
    while (qh < qt) {
      const p = q[qh++], x = p % W, y = (p / W) | 0, r = bg[p] ? 0 : ring[p]
      if (r >= DEEP) continue
      for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (n >= 0 && !bg[n] && !ring[n]) { ring[n] = r + 1; from[n] = from[p]; q[qt++] = n }
    }
    qh = 0; qt = 0
    const mat = (p) => ring[p] > 0 && ring[p] <= RING
    for (let p = 0; p < N; p++) if (!bg[p] && !mat(p)) { const x = p % W, y = (p / W) | 0; if ((x > 0 && mat(p - 1)) || (x < W - 1 && mat(p + 1)) || (y > 0 && mat(p - W)) || (y < H - 1 && mat(p + W))) { inner[p] = p; q[qt++] = p } }
    while (qh < qt) {
      const p = q[qh++], x = p % W, y = (p / W) | 0
      for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (n >= 0 && mat(n) && inner[n] < 0) { inner[n] = inner[p]; q[qt++] = n }
    }
    // the garment's own key-colour excess near each edge pixel (an olive's own green stays), from deeper inside
    const deep = new Int32Array(keyed ? N : 0).fill(-1)
    if (keyed) {
      qh = 0; qt = 0
      for (let p = 0; p < N; p++) if (!bg[p] && !ring[p]) { const x = p % W, y = (p / W) | 0; if ((x > 0 && ring[p - 1]) || (x < W - 1 && ring[p + 1]) || (y > 0 && ring[p - W]) || (y < H - 1 && ring[p + W])) { deep[p] = p; q[qt++] = p } }
      while (qh < qt) {
        const p = q[qh++], x = p % W, y = (p / W) | 0
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (n >= 0 && ring[n] && deep[n] < 0) { deep[n] = deep[p]; q[qt++] = n }
      }
    }
    const ownEx = (p) => (deep[p] >= 0 ? Math.max(0, kx(deep[p])) : 0)
    const despill = (o, p) => {
      const lim = ownEx(p)
      if (key === 'green') { const m = Math.max(o[0], o[2]) + lim; if (o[1] > m) o[1] = m }
      else { const m = Math.min(o[0], o[2]) - o[1] - lim; if (m > 0) { o[0] -= m; o[2] -= m } }
    }
    const rgbOf = (p) => { const i = p * 4; return [d[i], d[i + 1], d[i + 2]] }
    const bgRgb = new Map()
    const bgAt = (p) => { const s = from[p]; if (s < 0) return med; let v = bgRgb.get(s); if (!v) { v = rgbOf(s); bgRgb.set(s, v) } return v }
    let minX = W, minY = H, maxX = -1, maxY = -1, solid = 0
    const out = new Uint8ClampedArray(d)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x, i = p * 4
      if (bg[p]) { out[i + 3] = 0; continue }
      if (keyed && ring[p]) {
        // keyed: how much key colour it holds, against the nearest key (shadow included) and the garment inside
        const b = bgAt(p), px = rgbOf(p), kb = from[p] >= 0 ? kx(from[p]) : kBg, kf = inner[p] >= 0 ? Math.min(kx(inner[p]), kb - 10) : 0
        let a = 1
        if (mat(p) && kb - kf > 10) a = Math.max(0, Math.min(1, 1 - (kx(p) - kf) / (kb - kf)))
        if (a < 0.04) { out[i + 3] = 0; continue }
        const o = px.map((v, k) => (v - (1 - a) * b[k]) / a)
        despill(o, p)
        for (let k = 0; k < 3; k++) out[i + k] = Math.max(0, Math.min(255, Math.round(o[k])))
        out[i + 3] = Math.round(a * 255)
      } else if (mat(p)) {
        const b = bgAt(p), f = inner[p] >= 0 ? rgbOf(inner[p]) : null, px = rgbOf(p)
        let a = 1
        if (f) {
          // how much of each it holds, read on the softened copy so grain doesn't fray the edge
          const ob = from[p] >= 0 ? at(from[p]) : medO, of = at(inner[p]), op = at(p)
          const fb = [of[0] - ob[0], of[1] - ob[1], of[2] - ob[2]], len = fb[0] ** 2 + fb[1] ** 2 + fb[2] ** 2
          if (len > 36) a = Math.max(0, Math.min(1, ((op[0] - ob[0]) * fb[0] + (op[1] - ob[1]) * fb[1] + (op[2] - ob[2]) * fb[2]) / len))
        }
        if (a < 0.04) { out[i + 3] = 0; continue }
        for (let k = 0; k < 3; k++) out[i + k] = Math.round((px[k] - (1 - a) * b[k]) / a)
        out[i + 3] = Math.round(a * 255)
      }
      solid++
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y
    }
    img.data.set(out)
    ctx.putImageData(img, 0, 0)
    if (maxX < 0) return { blob: null, ok: false, coverage: 0 }
    const p = Math.round(Math.max(maxX - minX, maxY - minY) * pad), x0 = Math.max(0, minX - p), y0 = Math.max(0, minY - p), x1 = Math.min(W, maxX + p + 1), y1 = Math.min(H, maxY + p + 1)
    // kept small: at most outMax on the long side, WebP where the browser can make it (PNG otherwise), still transparent
    const sc = Math.min(1, outMax / Math.max(x1 - x0, y1 - y0)), cv = document.createElement('canvas')
    cv.width = Math.round((x1 - x0) * sc); cv.height = Math.round((y1 - y0) * sc)
    const og = cv.getContext('2d'); og.imageSmoothingQuality = 'high'
    og.drawImage(c, x0, y0, x1 - x0, y1 - y0, 0, 0, cv.width, cv.height)
    let blob = await new Promise((r) => cv.toBlob(r, 'image/webp', 0.9))
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => cv.toBlob(r, 'image/png'))
    const coverage = solid / N
    return { blob, ok: plain && coverage > 0.03 && coverage < 0.95, coverage, background: med, keyed: !!keyed }
  }

  /**
   * A fetched piece arrives either already cut (piece.img) or as a raw picture beside it (ev.raw). A raw picture is
   * cut (the host's own cutter first, Folded's otherwise; ev.cut === false skips cutting), handed to the host to keep,
   * and shown from what the host gives back. Resolves the piece, or null if the picture couldn't be kept. If no cutter
   * kept a believable garment, the picture is kept as it came and the piece carries uncut: true, so it can be said.
   */
  /**
   * A cut that kept next to nothing: only then is it thrown away. A small piece cut well (jeans drawn narrow can cover
   * a tenth of the frame) is kept; a cut the cutter itself doubts is held to a little more.
   */
  const thin = (c) => !c || !c.blob || (typeof c.coverage === 'number' && (c.coverage < 0.03 || (c.ok === false && c.coverage < 0.1)))
  /** A cut that cleared nothing: the picture is still on its background, so it's said, like an uncut one. */
  const uncleared = (c) => typeof c.coverage === 'number' && c.coverage > 0.97

  /**
   * Whether a cut-out looks like someone wearing the piece rather than the piece on its own: skin at the top (a face, a
   * neck) or at the bottom (legs) of what was kept, well beyond the skin-coloured share in its middle. A garment that's
   * skin-coloured all over (a beige knit) reads the same top to bottom, and isn't taken for a person. Shop photos are
   * often worn by a model; a cut of one would hang a person in the wardrobe, so it's never kept as a garment silently.
   */
  async function worn(input) {
    try {
      const c = await toCanvas(input, 256), W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data
      let y0 = H, y1 = -1
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] >= 200) { if (y < y0) y0 = y; if (y > y1) y1 = y }
      if (y1 - y0 < 8) return false
      // skin, as the usual YCbCr rule has it: never a garment's grey, white, black, navy or green
      const skin = (i) => { const r = d[i], g = d[i + 1], b = d[i + 2], Y = 0.299 * r + 0.587 * g + 0.114 * b, cb = 128 - 0.169 * r - 0.331 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.419 * g - 0.081 * b
        return Y > 60 && cb >= 77 && cb <= 127 && cr >= 137 && cr <= 173 && r > g && r > b }
      const band = (from, to) => { let n = 0, s = 0; for (let y = Math.round(from); y < Math.round(to); y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3] < 200) continue; n++; if (skin(i)) s++ } return n ? s / n : 0 }
      const h = y1 - y0 + 1, top = band(y0, y0 + h * 0.22), mid = band(y0 + h * 0.3, y0 + h * 0.7), bottom = band(y0 + h * 0.8, y1 + 1)
      return (top > 0.12 && top > mid * 2 + 0.03) || (bottom > 0.15 && bottom > mid * 2 + 0.03 && top > 0.05)
    } catch (e) { return false }
  }

  /** A shop's photo kept as it came (uncut): made smaller first, at most 900 pixels on its long side. */
  async function shrink(blob) {
    try {
      const c = await toCanvas(blob, 900)
      let out = await new Promise((r) => c.toBlob(r, 'image/webp', 0.88))
      if (!out || out.type !== 'image/webp') out = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88))
      return out && out.size < blob.size ? out : blob
    } catch (e) { return blob }
  }

  /** What whoever's thinking out loud says about a piece that came in uncut (land() marks it). */
  function uncutLine(p) {
    if (p && p.uncut === 'worn') return "That one's only photographed on someone, so it's in as the shop's photo, uncut."
    if (p && p.uncut === 'shop') return "Couldn't lift that one cleanly off the shop's photo, so it's in as the shop took it."
    return "Couldn't lift that one off its background, so it's in as it came."
  }

  /* ---------- a find with no photo ----------
   * A companion found a real piece, with its shop's page, but no photo it could hand over (the shop wouldn't show it to
   * their tools, or there wasn't a direct image link). The find is kept, never dropped: Folded asks the host to paint it
   * from the listing (the companion's words for the actual product, as the shop lists it: colour, fabric, details, fit)
   * through the same making path as any drawn piece (host.repaint, purpose 'listing'), and it keeps its shop, link and
   * price, marked drawnFromListing so it's said plainly. A host that can't paint gets a small link card in its place
   * (listingCard), marked linkOnly. Folded never goes looking for the photo itself.
   */
  const LISTING_LABEL = "drawn from the shop's listing"
  const LINK_LABEL = 'a link to the shop, no picture'
  /** The words a find is drawn from: the listing as the companion gave it (piece.made), and its name. */
  function listingWords(p) {
    const m = (p && p.made && typeof p.made === 'object') ? p.made : {}
    const w = (v, n) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')
    const out = { type: p.type, name: w(p.name, 80), fam: p.fam, family: p.fam }
    ;['colour', 'fabric', 'details', 'fit'].forEach((k) => { const v = w(m[k], 160); if (v) out[k] = v })
    return out
  }
  const realLink = (u) => typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u)
  /** A find that came with no photo, but with a real shop page: kept, drawn from its listing or as a link card. */
  const listingFind = (p) => !!(p && p.source && p.source.kind === 'found' && realLink(p.source.url) && !(p.img && p.img.src))

  /** Wraps words to a width on a canvas, at most `most` lines (the last one clipped with an ellipsis). */
  function wrap(g, text, width, most) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = []
    let line = ''
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width <= width || !line) line = t; else { lines.push(line); line = w } }
    if (line) lines.push(line)
    if (lines.length > most) { lines.length = most; let l = lines[most - 1]; while (l && g.measureText(l + '…').width > width) l = l.slice(0, -1); lines[most - 1] = l.trimEnd() + '…' }
    return lines
  }
  /**
   * A find kept as a link only (the host can't paint, or the painting didn't come): a small paper tag on its string, in
   * Folded's own language (the tape, the cream), with the piece's colour family as its band, its name, the shop and the
   * price, and a plain "Link only". Made as a picture so it hangs on the rail, in outfits and in exports like any piece.
   */
  async function listingCard(p) {
    const W = 480, H = 600, c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d'), band = FAMILY_HEX[p.fam] || '#8A8F96'
    const sans = '"Instrument Sans", "Figtree", system-ui, sans-serif'
    // the tag: a card with its top corners cut, a reinforced hole, and a loop of string
    const x0 = 40, y0 = 70, x1 = W - 40, y1 = H - 30, cut = 70
    const shape = () => { g.beginPath(); g.moveTo(x0 + cut, y0); g.lineTo(x1 - cut, y0); g.lineTo(x1, y0 + cut); g.lineTo(x1, y1 - 18); g.quadraticCurveTo(x1, y1, x1 - 18, y1); g.lineTo(x0 + 18, y1); g.quadraticCurveTo(x0, y1, x0, y1 - 18); g.lineTo(x0, y0 + cut); g.closePath() }
    g.save(); g.shadowColor = 'rgba(20,24,28,.28)'; g.shadowBlur = 18; g.shadowOffsetY = 6; shape(); g.fillStyle = '#F1EADC'; g.fill(); g.restore()
    g.save(); shape(); g.clip(); g.fillStyle = band; g.fillRect(x0, y0, x1 - x0, 150); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0, y0 + 146, x1 - x0, 4); g.restore()
    g.beginPath(); g.arc(W / 2, y0 + 48, 22, 0, Math.PI * 2); g.fillStyle = '#F1EADC'; g.fill()
    g.beginPath(); g.arc(W / 2, y0 + 48, 12, 0, Math.PI * 2); g.globalCompositeOperation = 'destination-out'; g.fill(); g.globalCompositeOperation = 'source-over'
    g.strokeStyle = '#B89F7A'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(W / 2, y0 + 40); g.bezierCurveTo(W / 2 - 60, 10, W / 2 + 70, -6, W / 2 + 18, y0 + 30); g.stroke()
    // the words
    const ink = '#2A2620', mut = '#6E655A'
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    g.font = `600 20px ${sans}`; g.fillStyle = 'rgba(255,255,255,.92)'
    g.fillText(String(p.type === 'shoes' ? 'SHOES' : p.type === 'under' ? 'UNDERWEAR' : p.type === 'sleep' ? 'SLEEP & LOUNGE' : p.type === 'dress' ? 'ONE-PIECE' : (p.type || 'piece').toUpperCase()) + '  ·  LINK ONLY', W / 2, y0 + 118)
    g.fillStyle = ink; g.font = `600 36px ${sans}`
    const name = wrap(g, p.name || 'A piece from a shop', x1 - x0 - 60, 4)
    let y = y0 + 210
    name.forEach((l) => { g.fillText(l, W / 2, y); y += 44 })
    const src = p.source || {}, shop = String(src.shop || src.label || 'a shop').slice(0, 40), price = typeof src.price === 'string' ? src.price.replace(/\s+/g, ' ').trim().slice(0, 24) : ''
    y += 18; g.fillStyle = mut; g.font = `500 24px ${sans}`
    wrap(g, `from ${shop}`, x1 - x0 - 60, 2).forEach((l) => { g.fillText(l, W / 2, y); y += 32 })
    if (price) { g.fillStyle = ink; g.font = `600 28px ${sans}`; g.fillText(price, W / 2, y + 6); y += 40 }
    g.strokeStyle = 'rgba(110,101,90,.35)'; g.lineWidth = 2; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(x0 + 34, y1 - 74); g.lineTo(x1 - 34, y1 - 74); g.stroke(); g.setLineDash([])
    g.fillStyle = mut; g.font = `500 19px ${sans}`; g.fillText("No photo, so it's here as a link.", W / 2, y1 - 38)
    let blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.9))
    if (!blob || blob.type !== 'image/webp') blob = await new Promise((r) => c.toBlob(r, 'image/png'))
    return blob
  }

  /**
   * Draws a photo-less find from its listing, through the host's painter (host.repaint, purpose 'listing'), and cuts
   * the result out like any drawn piece. Falls back to the link card when the host can't paint, or nothing came.
   * The piece keeps its source (kind 'found', shop, url, price), with drawnFromListing or linkOnly added.
   */
  async function fromListing(host, ev, req) {
    const p = ev.piece, src = Object.assign({}, p.source)
    delete src.drawnFromListing; delete src.linkOnly
    const words = listingWords(p)
    p.made = Object.assign({}, p.made || {}, ...['colour', 'fabric', 'details', 'fit'].filter((k) => words[k]).map((k) => ({ [k]: words[k] })))
    if (typeof host.repaint === 'function') {
      const r = req || {}
      const ask = { purpose: 'listing', fetchId: r.fetchId, who: r.who, decides: r.decides || null, section: r.section || p.sec, wardrobe: r.wardrobe, trend: r.trend, renderer: r.renderer || null, profile: r.profile,
        how: 'make', plan: [{ type: p.type, count: 1, chosen: true }], have: [], piece: Object.assign({}, p, { source: Object.assign({}, src) }), listing: words }
      try {
        for await (const e of host.repaint(ask)) {
          if (!e || e.kind !== 'piece' || !e.piece) continue
          // drawn: cut out like any drawn piece (not held to a shop photo's rules), then it's the find again
          const drawn = Object.assign({}, e.piece, { source: null })
          const got = await land(host, Object.assign({}, e, { piece: drawn }))
          if (got && got.img && got.img.src) {
            p.img = got.img; if (got.w) p.w = got.w; if (got.drawing && !p.drawing) p.drawing = got.drawing
            if (got.uncut) p.uncut = got.uncut
            p.source = Object.assign(src, { drawnFromListing: true }); p.listing = 'drawn'
            return p
          }
          break
        }
      } catch (e) { /* the painter couldn't: the link card, below */ }
    }
    try {
      const blob = await listingCard(Object.assign({}, p, { source: src }))
      const ref = await host.keepImage(blob)
      p.img = { src: await host.imageUrl(ref), filter: '', ref }
      p.source = Object.assign(src, { linkOnly: true }); p.listing = 'card'
      return p
    } catch (e) { return null }
  }
  /** What whoever's thinking out loud says about a find that came with no photo (land() marks it p.listing). */
  function listingLine(p) {
    const shop = (p && p.source && (p.source.shop || p.source.label)) || 'the shop'
    if (p && p.listing === 'card') return `The ${p.name || 'piece'} from ${shop} came with no photo and couldn't be drawn here, so it's in as a link to the shop.`
    return `The ${(p && p.name) || 'piece'} is real, from ${shop}, but I couldn't get its photo, so it's drawn from the shop's listing. The link is real.`
  }

  /** A picture's bytes with the type they really are. A host that hands a painter's result over as bytes may send it with no type ("")
   *  (some hosts' frames do), and a host that keeps pictures refuses anything that isn't an image: so the picture Folded keeps as it
   *  came (when it can't make a believable cut of it) was thrown away, and nothing ever landed. The type is read from the file's own
   *  first bytes; a blob that already says it is an image is left alone. */
  async function typed(blob) {
    if (!(blob instanceof Blob) || /^image\//.test(blob.type)) return blob
    try {
      const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
      const at = (s, o = 0) => [...s].every((c, i) => b[o + i] === c.charCodeAt(0))
      const type = b[0] === 0x89 && at('PNG', 1) ? 'image/png' : b[0] === 0xFF && b[1] === 0xD8 ? 'image/jpeg' : at('RIFF') && at('WEBP', 8) ? 'image/webp' : at('GIF8') ? 'image/gif' : ''
      return type ? new Blob([blob], { type }) : blob
    } catch (e) { return blob }
  }
  async function land(host, ev, req) {
    if (ev && ev.raw) ev = Object.assign({}, ev, { raw: await typed(ev.raw) })
    const p = ev.piece
    // (v46) a jumpsuit, playsuit, pair of overalls or boilersuit is a one-piece, whatever kind it was sent as: it stands in for a top and a bottom
    if (p && (p.type === 'top' || p.type === 'bottom') && onePieceOf(p)) p.type = 'dress'
    // Underwear & lingerie (v34): a shop's photo is never kept (it could be on a body). The find is drawn from its listing, flat, or kept as a link card.
    if (p && p.type === 'under' && p.source && p.source.kind === 'found' && (ev.raw || p.img)) { delete p.img; ev = Object.assign({}, ev, { raw: undefined }) }
    if (!ev.raw) return listingFind(p) ? fromListing(host, ev, req) : p
    // A found piece is a shop's photo: kept only as a believable cut of the garment on its own, else uncut and said.
    const found = !!(p.source && p.source.kind === 'found')
    try {
      let c = ev.cut === false ? { blob: ev.raw, ok: true } : null
      if (!c) {
        // The host's cutter first, if it has one; Folded's own if it hasn't, or if the host's says it couldn't.
        if (host.cutOut) { c = await host.cutOut(ev.raw).catch(() => null); if (c && (c.ok === false || !c.blob)) c = null }
        if (!c) { c = await cutOut(ev.raw).catch(() => null); if (c && (thin(c) || (found && c.ok === false))) c = null }
        const onSomeone = found && c && await worn(c.blob)
        if (found && c && (onSomeone || uncleared(c))) { p.uncut = onSomeone ? 'worn' : 'shop'; c = { blob: await shrink(ev.raw), ok: false } }
        // Neither kept a believable garment (next to nothing left): keep the picture as it came rather than an empty
        // one, and say so (p.uncut, for whoever's thinking out loud).
        else if (!c) { c = { blob: found ? await shrink(ev.raw) : ev.raw, ok: false }; p.uncut = found ? 'shop' : true }
        else if (uncleared(c)) p.uncut = true
      }
      if (!c.blob) return null
      const ref = await host.keepImage(c.blob)
      p.img = { src: await host.imageUrl(ref), filter: '', ref }
      return p
    } catch (e) { return null }
  }

  /* ---------- other colours ----------
   * A piece isn't stuck in the colour it was painted. tint() is the free, quick look: a CSS filter that moves a piece
   * from its own colour towards another (hue, then saturation, then brightness), only ever an approximation, and never
   * touching the picture itself. colourName() and familyOf() say what a colour is, in words and as one of Folded's
   * families, so a free pick can be asked for by name. The real thing is a repaint, through the host (host.md, repaint).
   */
  const FAMILY_HEX = { Greens: '#5E8A5A', Blues: '#4F6E9A', Reds: '#A33B3B', Oranges: '#C26A33', Yellows: '#D2A93A', Browns: '#7A5A3E', Purples: '#7A5A99', Pinks: '#C0607E', Greys: '#9AA0A6', 'Blacks & whites': '#4A4A4A' }
  const FAMILY_WORD = { Greens: 'green', Blues: 'blue', Reds: 'red', Oranges: 'orange', Yellows: 'yellow', Browns: 'brown', Purples: 'purple', Pinks: 'pink', Greys: 'grey', 'Blacks & whites': 'black and white' }
  function hsl(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
    if (!m) return [0, 0, 0.5]
    const n = parseInt(m[1], 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
    let h = 0, s = 0
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360 }
    return [h, Math.min(1, s), l]
  }
  /** The filter that moves a piece from `from` (its own colour, a hex) towards `to`. A grey has no hue to turn, so it's
   *  warmed a little first (sepia) and turned from there. */
  function tint(from, to) {
    const [h1, s1, l1] = hsl(from), [h2, s2, l2] = hsl(to)
    const grey = s1 < 0.18, base = grey ? 38 : h1, sat = grey ? 0.45 : s1
    const rot = ((Math.round(h2 - base) % 360) + 540) % 360 - 180
    const s = s2 < 0.12 ? 0.08 : Math.max(0.3, Math.min(2.4, s2 / Math.max(0.1, sat)))
    const b = Math.max(0.45, Math.min(1.7, (l2 + 0.08) / (l1 + 0.08)))
    return `${grey ? 'sepia(0.7) ' : ''}hue-rotate(${rot}deg) saturate(${s.toFixed(2)}) brightness(${b.toFixed(2)})`
  }
  /** Which of Folded's families a colour belongs to. */
  function familyOf(hex) {
    const [h, s, l] = hsl(hex)
    if (s < 0.14 || l > 0.93 || l < 0.08) return 'Greys'
    if (h >= 15 && h < 50 && l < 0.4) return 'Browns'
    if (h < 15 || h >= 345) return 'Reds'
    if (h < 40) return 'Oranges'
    if (h < 68) return 'Yellows'
    if (h < 170) return 'Greens'
    if (h < 255) return 'Blues'
    if (h < 345) return 'Purples'
    return 'Reds'
  }
  /** A colour in words, for asking: "deep blue", "pale pink", "grey". */
  function colourName(hex) {
    const [h, s, l] = hsl(hex), fam = familyOf(hex)
    let word = FAMILY_WORD[fam]
    if (fam === 'Greys') word = l > 0.85 ? 'off-white' : l < 0.18 ? 'near-black' : 'grey'
    else if (fam === 'Reds' && l > 0.62) word = 'pink'
    else if (fam === 'Purples' && h > 300 && l > 0.55) word = 'pink'
    else if (fam === 'Greens' && h > 150) word = 'teal'
    else if (fam === 'Blues' && h < 200) word = 'teal blue'
    const shade = fam === 'Greys' ? '' : l > 0.72 ? 'pale ' : l > 0.58 ? 'light ' : l < 0.25 ? 'dark ' : l < 0.38 ? 'deep ' : s < 0.35 ? 'muted ' : ''
    return shade + word
  }

  window.FoldedMake = { typed, makePrompt, onePieceOf, backgroundFor, plainBackgroundFor, cutOut, land, worn, uncutLine, listingLine, listingCard, listingFind, listingWords, LISTING_LABEL, LINK_LABEL, tint, familyOf, colourName, FAMILY_HEX, FAMILY_WORD }
})()
