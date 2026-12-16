/* Draws the style sketches for the Extras (accessories, sleep & lounge, swim, underwear & lingerie) as line art, in the
 * same hand as the questionnaire's: 220 x 220, transparent, thin cream line (236,231,222), no fill, centred with a
 * little air round it. Product-style outlines only: nothing is ever drawn on a body.
 *   node tools/draw-extras-sketches.cjs --cutouts  writes the demo host's stand-in pieces (app/cut/)
 *   (v48: the Extras' app/cuts drawings come from an image model; --old-sketches would draw the old ones over them)
 *   node tools/draw-extras-sketches.cjs --sheet X  also writes a contact sheet to X (new sketches beside a few old ones)
 * Needs Playwright (chromium). The keys match EXTRAS in src/store.js. */
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const out = path.join(__dirname, '..', 'app', 'cuts')
const P = (d, c = '') => `<path ${c ? `class="${c}" ` : ''}d="${d}"/>`
const C = (x, y, r, c = '') => `<circle ${c ? `class="${c}" ` : ''}cx="${x}" cy="${y}" r="${r}"/>`
const E = (x, y, rx, ry, c = '') => `<ellipse ${c ? `class="${c}" ` : ''}cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`
const R = (x, y, w, h, r = 0, c = '') => `<rect ${c ? `class="${c}" ` : ''}x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`
const mirror = (s) => `<g transform="translate(220,0) scale(-1,1)">${s}</g>`
const shift = (dy, s) => `<g transform="translate(0,${dy})">${s}</g>`
const scallop = (x0, x1, y, n, h = 8) => { const w = (x1 - x0) / n; let d = `M${x0} ${y}`; for (let i = 0; i < n; i++) d += ` q${w / 2} ${h} ${w} 0`; return d }
const lines = (xs, y0, y1, c = 'd') => xs.map((x) => P(`M${x} ${y0} V${y1}`, c)).join('')

const S = {
  // ---- accessories
  tote: P('M40 84 H180 L190 206 H30 Z') + P('M72 84 C72 28 148 28 148 84') + P('M86 84 C86 50 134 50 134 84', 'd') + P('M38 100 H182', 'd') + P('M82 140 H138 V184 H82 Z', 'd'),
  crossbody: P('M62 112 C46 14 174 14 158 112') + P('M72 112 C62 38 158 38 148 112', 'd') + R(50, 110, 120, 92, 14) + P('M50 142 Q110 172 170 142', 'd') + C(110, 158, 5, 'd'),
  backpack: P('M60 62 Q60 22 110 22 Q160 22 160 62 V190 Q160 206 144 206 H76 Q60 206 60 190 Z') + P('M98 24 Q98 8 110 8 Q122 8 122 24', 'd') + P('M75 138 H145 V186 Q145 196 135 196 H85 Q75 196 75 186 Z') + P('M75 152 H145', 'd') + P('M75 84 Q110 96 145 84', 'd') + P('M60 72 Q40 92 42 140 Q43 166 60 172') + P('M160 72 Q180 92 178 140 Q177 166 160 172'),
  clutch: R(20, 66, 180, 96, 12) + P('M20 78 L110 134 L200 78') + C(110, 136, 5, 'd') + P('M34 150 H186', 'd'),
  belt: P('M64 100 H190 L206 110 L190 120 H64') + R(22, 84, 52, 52, 9) + R(34, 96, 28, 28, 5, 'd') + P('M48 110 H100', 'd') + C(132, 110, 2.6, 'd') + C(152, 110, 2.6, 'd') + C(172, 110, 2.6, 'd') + P('M96 100 V120', 'd'),
  beanie: P('M50 124 C50 62 80 50 110 50 C140 50 170 62 170 124') + P('M42 124 H178 V164 Q178 174 168 174 H52 Q42 174 42 164 Z') + lines([62, 80, 98, 116, 134, 152, 170].slice(0, 6).map((x) => x + 2), 130, 168) + C(110, 38, 15) + P('M100 28 L104 44 M112 24 L112 46 M122 30 L118 44', 'd'),
  baseballcap: P('M38 140 C34 84 84 56 130 62 C160 66 172 96 172 132') + P('M38 140 Q90 156 150 150') + P('M172 132 Q205 134 214 148 Q190 160 150 150') + P('M110 62 Q98 100 106 152', 'd') + P('M150 66 Q164 100 160 142', 'd'),
  widebrim: '<g transform="rotate(-6 110 110)">' + P('M10 120 C18 96 60 108 110 108 C160 108 202 96 210 120 C198 150 152 158 110 158 C68 158 22 150 10 120 Z') + P('M72 108 C66 76 78 62 110 62 C142 62 154 76 148 108') + P('M70 98 Q110 112 150 98', 'd') + P('M71 106 Q110 120 149 106', 'd') + P('M72 108 Q110 124 148 108') + '</g>',
  scarf: P('M62 16 H158 V184 H62 Z') + P('M62 32 Q110 44 158 32', 'd') + P('M62 150 H158 M62 162 H158', 'd') + P('M62 58 H158 M62 68 H158', 'd') + [70, 80, 90, 100, 110, 120, 130, 140, 150].map((x) => P(`M${x} 184 V206`, 'd')).join(''),
  hoops: C(62, 118, 44) + C(62, 118, 36, 'd') + C(158, 118, 44) + C(158, 118, 36, 'd') + P('M62 74 Q62 58 70 54', 'd') + P('M158 74 Q158 58 150 54', 'd'),
  studs: P('M36 84 H64 L84 104 V116 L64 136 H36 L16 116 V104 Z') + P('M16 110 H84 M36 84 L50 110 L36 136 M64 84 L50 110 L64 136', 'd') + P('M84 110 H110 M110 100 V120') + C(152, 110, 28) + P('M136 96 Q146 86 160 88', 'd') + P('M180 110 H206 M206 100 V120'),
  pendant: P('M24 14 C34 112 78 146 110 146 C142 146 186 112 196 14') + P('M34 14 C44 104 82 136 110 136 C138 136 176 104 186 14', 'd') + C(110, 150, 5) + P('M110 158 C86 184 88 208 110 208 C132 208 134 184 110 158 Z') + C(110, 188, 9, 'd'),
  rings: C(72, 134, 50) + C(72, 134, 40, 'd') + P('M56 66 L64 46 H80 L88 66 L72 86 Z') + P('M56 66 H88 M64 46 L72 86 M80 46 L72 86', 'd') + C(162, 142, 38) + C(162, 142, 30, 'd'),
  watch: P('M86 78 L92 12 H128 L134 78') + P('M86 142 L92 208 H128 L134 142') + C(110, 110, 40) + C(110, 110, 33, 'd') + P('M110 82 V90 M110 130 V138 M82 110 H90 M130 110 H138', 'd') + P('M110 110 V92 M110 110 L124 118', 'd') + R(150, 103, 9, 14, 3) + C(110, 168, 2.6, 'd') + C(110, 181, 2.6, 'd') + C(110, 194, 2.6, 'd'),
  // ---- sleep & lounge
  pyjamaset: P('M72 10 L92 8 L110 38 L128 8 L148 10 L174 40 L160 56 L150 46 V104 H70 V46 L60 56 L46 40 Z') + P('M110 38 V104', 'd') + C(110, 56, 2, 'd') + C(110, 72, 2, 'd') + C(110, 88, 2, 'd') + P('M80 58 H98 V74 H80 Z', 'd') + P('M72 114 H148 L154 208 H118 L110 144 L102 208 H66 Z') + P('M72 126 H148', 'd'),
  nightie: P('M84 14 Q110 30 136 14 L166 34 L154 62 L148 54 L164 202 H56 L72 54 L66 62 L54 34 Z') + P('M72 56 Q110 70 148 56', 'd') + P('M110 24 V96', 'd') + C(110, 36, 2, 'd') + C(110, 50, 2, 'd') + C(110, 64, 2, 'd') + P(scallop(58, 162, 190, 13, 6), 'd'),
  sleepshorts: shift(18, P('M52 30 H168 L182 140 H116 L110 98 L104 140 H38 Z') + P('M52 52 H168', 'd') + P('M104 52 C104 70 98 76 96 90', 'd') + P('M116 52 C116 70 122 76 124 90', 'd') + P('M42 128 H103 M117 128 H178', 'd') + C(96, 94, 3, 'd') + C(124, 94, 3, 'd')),
  robe: P('M88 12 L70 20 L36 60 L22 152 L50 160 L60 104 L62 208 H158 L160 104 L170 160 L198 152 L184 60 L150 20 L132 12') + P('M88 12 Q92 62 124 124') + P('M132 12 Q126 60 106 124') + P('M96 12 Q102 54 128 108', 'd') + P('M61 122 H159 V138 H61 Z') + P('M112 138 C102 164 106 180 100 194 M124 138 C130 164 128 178 136 192', 'd') + P('M28 132 L56 139', 'd'),
  loungepants: P('M62 14 H158 L174 208 H122 L110 80 L98 208 H46 Z') + P('M63 36 H157', 'd') + P('M104 36 C104 58 96 62 94 76 M116 36 C116 58 124 62 126 76', 'd') + P('M50 192 H100 M120 192 H170', 'd'),
  oversizedtee: P('M78 14 Q110 38 142 14 L198 40 L186 84 L158 72 V198 H62 V72 L34 84 L22 40 Z') + P('M84 16 Q110 42 136 16', 'd') + P('M62 184 H158', 'd'),
  // ---- swim
  onepiece: P('M84 52 L82 104 C82 124 64 138 60 164 Q60 176 74 182 Q96 188 110 202 Q124 188 146 182 Q160 176 160 164 C156 138 138 124 138 104 L136 52') + P('M84 52 Q110 84 136 52') + P('M78 10 L84 52 M142 10 L136 52') + P('M96 104 Q110 114 124 104', 'd') + P('M86 130 Q110 144 134 130', 'd'),
  bikini: P('M56 52 H100 L78 98 Z') + P('M120 52 H164 L142 98 Z') + P('M70 52 Q80 22 104 8 M150 52 Q140 22 116 8', 'd') + C(110, 9, 4, 'd') + P('M56 58 L26 66 M164 58 L194 66', 'd') + P('M56 130 H164 C160 152 140 170 124 182 Q110 192 96 182 C80 170 60 152 56 130 Z') + P('M56 130 Q40 128 26 136 M164 130 Q180 128 194 136', 'd') + P('M56 140 H164', 'd'),
  tankini: P('M86 46 C84 72 74 88 70 112 Q110 126 150 112 C146 88 136 72 134 46') + P('M86 46 Q110 72 134 46') + P('M84 10 L88 46 M136 10 L132 46') + P('M74 100 Q110 114 146 100', 'd') + P('M72 136 H148 C146 158 134 174 122 188 Q110 198 98 188 C86 174 74 158 72 136 Z') + P('M72 146 H148', 'd'),
  boardshorts: shift(22, P('M48 28 H172 L188 148 H122 L110 88 L98 148 H32 Z') + P('M50 50 H170', 'd') + P('M104 50 C104 68 98 74 96 86 M116 50 C116 68 122 74 124 86', 'd') + P('M64 60 Q72 96 62 136', 'd') + P('M156 60 Q148 96 158 136', 'd') + P('M34 136 H98 M122 136 H186', 'd')),
  rashvest: P('M80 18 Q110 36 140 18 L172 36 L202 152 L180 158 L152 82 V178 H68 V82 L40 158 L18 152 L48 36 Z') + P('M84 20 Q110 46 136 20', 'd') + P('M68 118 H152 M68 132 H152', 'd') + P('M68 168 H152', 'd') + P('M110 46 V70', 'd') + C(110, 74, 3, 'd'),
  sarong: P('M62 20 H160 L182 200 Q110 214 38 200 Z') + P('M158 24 C146 90 130 150 118 206', 'd') + P('M60 22 C50 50 40 74 48 100 M70 24 C68 52 62 78 70 102', 'd') + P(scallop(42, 178, 176, 5, -8) + '', 'd'),
  // ---- underwear & lingerie (product outlines)
  bralette: P('M44 72 Q74 62 104 80 Q92 112 76 134 Q54 108 44 72 Z') + mirror(P('M44 72 Q74 62 104 80 Q92 112 76 134 Q54 108 44 72 Z')) + P('M58 66 Q60 40 70 14 M162 66 Q160 40 150 14') + P('M48 96 C36 104 28 118 22 134 Q48 150 76 134 M172 96 C184 104 192 118 198 134 Q172 150 144 134') + P('M76 134 Q110 146 144 134'),
  balconette: P('M36 84 H102 V102 C102 124 88 138 70 138 C50 138 36 122 36 102 Z') + mirror(P('M36 84 H102 V102 C102 124 88 138 70 138 C50 138 36 122 36 102 Z')) + P('M102 84 L110 98 L118 84') + P('M42 84 Q34 50 40 14 M178 84 Q186 50 180 14') + P('M36 112 C28 122 22 134 22 150 Q66 166 110 170 Q154 166 198 150 C198 134 192 122 184 112') + P('M70 138 Q110 152 150 138', 'd') + P('M110 98 V126', 'd'),
  sportsbra: P('M66 24 H92 Q96 70 110 76 Q124 70 128 24 H154 Q164 56 166 80 C168 100 166 112 168 134 Q110 150 52 134 C54 112 52 100 54 80 Q56 56 66 24 Z') + P('M53 116 Q110 132 167 116', 'd') + P('M110 76 V142', 'd') + P('M66 24 Q58 20 52 24 M154 24 Q162 20 168 24', 'd'),
  briefs: shift(22, P('M32 38 H188 C186 74 160 114 134 144 C124 156 116 162 110 164 C104 162 96 156 86 144 C60 114 34 74 32 38 Z') + P('M32 54 Q110 66 188 54', 'd') + P('M42 74 C62 108 86 136 100 148 M178 74 C158 108 134 136 120 148', 'd')),
  boyshorts: shift(40, P('M38 30 H182 L192 108 C168 120 136 120 120 112 Q110 104 100 112 C84 120 52 120 28 108 Z') + P('M37 46 H183', 'd') + P('M110 46 V104', 'd') + P('M32 98 C56 108 80 108 98 102 M188 98 C164 108 140 108 122 102', 'd')),
  lingslip: P('M84 14 Q110 30 136 14 L166 34 L154 62 L148 54 L164 202 H56 L72 54 L66 62 L54 34 Z'),
  lingbodysuit: P('M86 50 C84 80 90 104 88 122 C86 138 62 142 58 156 L102 190 Q110 194 118 190 L162 156 C158 142 134 138 132 122 C130 104 136 80 134 50') + P('M80 10 L86 50 M140 10 L134 50') + P('M86 50 L110 94 L134 50') + P('M90 58 Q98 84 110 94 M130 58 Q122 84 110 94', 'd') + P('M88 122 Q110 130 132 122', 'd') + P('M72 160 Q110 176 148 160', 'd'),
  // ---- menswear and unisex (no dots anywhere: nothing that could read as eyes)
  tie: P('M94 12 H126 L132 44 H88 Z') + P('M88 44 H132 L146 190 L110 208 L74 190 Z') + P('M110 12 V44', 'd') + P('M84 112 L140 92 M80 142 L144 122 M78 172 L146 152', 'd'),
  bowtie: P('M98 94 H122 V128 H98 Z') + P('M98 94 L26 64 Q16 110 26 158 L98 128') + mirror(P('M98 94 L26 64 Q16 110 26 158 L98 128')) + P('M60 84 Q54 111 60 138 M160 84 Q166 111 160 138', 'd'),
  flatcap: P('M24 140 C26 104 56 80 106 74 C150 70 192 92 202 134 Q160 150 110 150 Q60 150 24 140 Z') + P('M24 140 C12 140 8 150 14 156 Q64 170 118 154') + P('M106 74 C100 100 98 126 100 150', 'd') + P('M106 74 Q150 84 178 118', 'd'),
  wallet: R(24, 50, 172, 120, 12) + R(34, 60, 152, 100, 8, 'd') + P('M110 50 V170', 'd') + P('M24 92 H110', 'd'),
  messenger: P('M52 80 C52 8 168 8 168 80') + P('M62 80 C62 24 158 24 158 80', 'd') + P('M40 80 H180 V190 Q180 198 172 198 H48 Q40 198 40 190 Z') + P('M40 80 H180 V128 Q110 158 40 128 Z') + R(96, 126, 28, 26, 5) + P('M54 160 H166', 'd'),
  sleephenley: P('M78 14 Q110 30 142 14 L190 40 L200 150 L178 156 L158 86 V196 H62 V86 L42 156 L20 150 L30 40 Z') + P('M84 16 Q110 36 136 16', 'd') + P('M104 26 V92 M116 26 V92') + P('M104 44 H116 M104 62 H116 M104 80 H116', 'd') + P('M24 138 L50 144 M196 138 L170 144', 'd') + P('M62 182 H158', 'd'),
  swimtrunks: shift(26, P('M48 26 H172 L186 126 H122 L110 82 L98 126 H34 Z') + P('M48 46 H172', 'd') + P('M110 44 C96 26 84 40 100 48 M110 44 C124 26 136 40 120 48', 'd') + P('M108 48 C104 64 100 72 98 84 M112 48 C116 64 120 72 122 84', 'd') + P('M44 56 L38 118 M176 56 L182 118', 'd')),
  swimbriefs: shift(24, P('M40 40 H180 C176 80 150 118 128 140 Q110 152 92 140 C70 118 44 80 40 40 Z') + P('M40 56 H180', 'd') + P('M96 56 C96 72 90 78 88 88 M124 56 C124 72 130 78 132 88', 'd') + P('M48 74 C66 106 86 128 100 138 M172 74 C154 106 134 128 120 138', 'd')),
  boxers: shift(22, P('M34 26 H186 V148 H122 L110 98 L98 148 H34 Z') + P('M34 46 H186', 'd') + P('M110 50 V88', 'd') + P('M34 136 H97 M123 136 H186', 'd')),
  boxerbriefs: shift(18, P('M54 24 H166 C172 70 166 112 160 152 H118 Q112 122 110 108 Q108 122 102 152 H60 C54 112 48 70 54 24 Z') + P('M54 44 H166', 'd') + P('M94 66 Q110 100 126 66', 'd') + P('M62 140 H100 M120 140 H158', 'd')),
  trunks: shift(44, P('M54 30 H166 C172 56 170 80 168 98 H118 Q112 94 110 90 Q108 94 102 98 H52 C50 80 48 56 54 30 Z') + P('M54 48 H166', 'd') + P('M94 62 Q110 94 126 62', 'd')),
  singlet: P('M64 14 H92 Q96 52 110 58 Q124 52 128 14 H156 Q158 56 168 84 L164 200 H56 L52 84 Q62 56 64 14 Z') + P('M56 186 H164', 'd') + P('M96 18 Q100 48 110 52 Q120 48 124 18', 'd'),
  undershirt: P('M80 14 L110 56 L140 14 L190 38 L180 80 L158 68 V198 H62 V68 L40 80 L30 38 Z') + P('M86 18 L110 50 L134 18', 'd') + P('M62 184 H158', 'd'),
}
// the nightie is the buttoned, sleeved one; the slip is the thin-strapped, lace-trimmed one
S.lingslip = P('M80 10 L84 56 M140 10 L136 56') + P('M84 56 Q97 84 110 58 Q123 84 136 56') + P('M84 56 L78 110 L58 192 H162 L142 110 L136 56') + P('M80 84 Q110 98 140 84', 'd') + P('M78 110 Q110 120 142 110', 'd') + P(scallop(60, 160, 192, 10, 8), 'd') + P('M62 176 H158', 'd')

// ---- more lingerie (v38): flat product outlines only, no dots anywhere (a closure or a bow's knot as a dot can read as a face)
// soft, wide-set cups: each a gentle half-moon open at the top (no closed lens shape), a small gore between, straps from the outer and inner top points
const arc = P('M22 34 Q32 82 92 88 Q98 70 94 46')
const strapsL = P('M22 34 L16 4 M94 46 L88 4')
const cups = arc + mirror(arc) + strapsL + mirror(strapsL) + P('M104 92 V102 M116 92 V102', 'd')
const band = P('M30 64 C22 80 14 92 6 102 Q56 114 104 102 M190 64 C198 80 206 92 214 102 Q164 114 116 102 M104 102 H116')
const bra = (dx, dy, k) => `<g transform="translate(${dx},${dy}) scale(${k})">` + cups + band + '</g>'
const briefs = (dx, dy, k) => `<g transform="translate(${dx},${dy}) scale(${k})">` + P('M32 38 H188 C186 74 160 114 134 144 C124 156 116 162 110 164 C104 162 96 156 86 144 C60 114 34 74 32 38 Z') + P('M32 54 Q110 66 188 54', 'd') + P('M42 74 C62 108 86 136 100 148 M178 74 C158 108 134 136 120 148', 'd') + '</g>'
// a matching bra and briefs, one set, laid out together one above the other
S.lingset = bra(30, 2, 0.72) + briefs(30, 66, 0.72)
S.corset = P('M50 26 Q68 14 86 30 Q98 42 110 34 Q122 42 134 30 Q152 14 170 26 C180 66 150 94 150 118 C150 146 172 168 176 192 Q110 208 44 192 C48 168 70 146 70 118 C70 94 40 66 50 26 Z') + P('M110 34 V200', 'd') + P('M86 30 C84 70 92 100 90 132 C88 160 80 182 74 197 M134 30 C136 70 128 100 130 132 C132 160 140 182 146 197', 'd') + P('M68 46 C66 72 80 96 80 112 M152 46 C154 72 140 96 140 112', 'd') + P('M104 50 H116 M104 70 H116 M104 90 H116 M104 110 H116 M104 130 H116 M104 150 H116 M104 170 H116', 'd')
S.babydoll = P('M76 10 L82 44 M144 10 L138 44') + P('M64 44 Q80 70 110 48 Q140 70 156 44') + P('M64 44 L66 70 Q110 86 154 70 L156 44') + P('M66 70 L40 188 H180 L154 70') + P('M62 102 C60 120 52 150 50 174 M158 102 C160 120 168 150 170 174 M110 84 V188', 'd') + P(scallop(40, 180, 188, 8, 7), 'd')
S.chemise = P('M82 10 L88 48 M138 10 L132 48') + P('M88 48 L110 94 L132 48') + P('M88 48 C86 80 82 100 76 126 L56 196 H164 L144 126 C138 100 134 80 132 48') + P('M92 56 Q100 82 110 94 Q120 82 128 56', 'd') + P(scallop(92, 128, 70, 4, 5), 'd') + P('M80 118 Q110 130 140 118', 'd') + P(scallop(58, 162, 196, 12, 6), 'd') + P('M76 126 C74 150 70 172 66 190 M144 126 C146 150 150 172 154 190', 'd')
S.suspender = P('M26 40 Q110 18 194 40 L190 62 Q110 44 30 62 Z') + P(scallop(31, 189, 56, 12, 7).replace('M31 56', 'M31 60'), 'd') + P('M44 58 L32 168 M80 50 L72 176 M140 50 L148 176 M176 58 L188 168') + [[32, 168, -3], [72, 176, -2], [148, 176, 2], [188, 168, 3]].map(([x, y, t]) => `<g transform="rotate(${t} ${x} ${y})">` + R(x - 9, y, 18, 24, 4) + P(`M${x - 9} ${y + 10} H${x + 9}`, 'd') + '</g>').join('') + P('M110 46 V84', 'd')
S.teddy = P('M60 8 L66 40 M160 8 L154 40') + P('M66 40 L106 64 Q102 90 80 90 Q62 86 66 40 Z') + mirror(P('M66 40 L106 64 Q102 90 80 90 Q62 86 66 40 Z')) + P('M84 90 C86 106 86 118 82 130 C78 148 48 152 38 172 Q64 164 92 174 Q110 182 128 174 Q156 164 182 172 C172 152 142 148 138 130 C134 118 134 106 136 90') + P('M92 174 Q104 192 110 198 Q116 192 128 174') + P('M84 112 Q110 122 136 112', 'd') + P('M88 128 Q110 136 132 128', 'd')
// a short matching robe beside a bra and briefs, side by side, nothing touching
S.robeset = P('M42 16 L22 26 L6 76 L18 82 L30 58 V150 H102 V58 L114 82 L126 76 L110 26 L90 16') + P('M42 16 Q46 52 66 90 M90 16 Q86 50 74 88', 'd') + P('M30 94 H102 V108 H30 Z') + P('M66 108 C58 126 60 138 54 146 M72 108 C78 126 78 134 84 142', 'd') + P('M12 74 L22 78', 'd') + bra(118, 20, 0.45) + briefs(114, 92, 0.46)

// ---- and five more (v38, second batch)
const leg = P('M42 12 H92 C90 70 84 110 80 142 Q78 170 86 184 Q96 204 74 206 H48 Q36 206 38 194 Q42 176 52 160 Q56 130 52 100 Q46 60 42 12 Z') + P(scallop(42, 92, 30, 5, 5), 'd') + P('M42 30 H92', 'd') + P('M60 150 Q70 168 62 182', 'd')
S.stockings = shift(0, `<g transform="translate(14,0) scale(0.92)">` + leg + `</g>`) + `<g transform="translate(206,0) scale(-0.92,0.92)">` + leg + `</g>`
const cami = `<g transform="translate(26,0) scale(0.72)">` + P('M80 8 L86 42 M140 8 L134 42') + P('M86 42 Q98 70 110 46 Q122 70 134 42') + P('M86 42 C84 70 76 96 70 126 L64 150 H156 L150 126 C144 96 136 70 134 42') + P(scallop(86, 134, 52, 4, 5), 'd') + P('M70 126 Q110 138 150 126', 'd') + '</g>'
const shorts = `<g transform="translate(30,100) scale(0.72)">` + P('M32 20 H188 L200 100 H124 L110 66 L96 100 H20 Z') + P('M32 38 H188', 'd') + P('M22 90 H96 M124 90 H198', 'd') + '</g>'
S.camiset = cami + shorts
S.longlinebra = `<g transform="translate(22,6) scale(0.78)">` + cups + P('M30 64 C24 110 26 140 30 172 Q110 196 190 172 C194 140 196 110 190 64 Q160 112 116 102 H104 Q60 112 30 64 Z') + P('M54 92 V182 M82 98 V192 M138 98 V192 M166 92 V182', 'd') + P('M30 158 Q110 182 190 158', 'd') + '</g>'
S.strappy = `<g transform="translate(26,2) scale(0.72)">` + cups + band + P('M70 100 L150 150 M150 100 L70 150') + '</g>'
  + P('M36 138 Q110 152 184 138') + P('M86 148 H134 L110 190 Z') + P('M86 148 Q60 146 38 142 M134 148 Q160 146 182 142') + P('M92 152 L66 176 M128 152 L154 176', 'd')
S.garter = R(22, 72, 176, 46, 12) + P('M22 92 H198', 'd') + P(scallop(30, 190, 118, 13, 9), 'd') + P('M110 84 C92 66 74 70 80 90 C86 100 100 96 110 92 C120 96 134 100 140 90 C146 70 128 66 110 84 Z') + P('M104 98 L90 132 M116 98 L130 132', 'd')

/* a few are small things drawn small: scaled up round the middle so they fill the frame like the garments do */
const FIT = { swimtrunks: 1.2, swimbriefs: 1.15, boxers: 1.1, trunks: 1.3, lingset: 1.0, robeset: 1.0, boxerbriefs: 1.1, baseballcap: 1.0, sleepshorts: 1.3, boardshorts: 1.25, briefs: 1.2, boyshorts: 1.2, bikini: 1.0, beanie: 1.1, studs: 1.1, belt: 1.0 }
/* the demo host's stand-in pieces (app/cut/): the same shapes filled in, one per new kind. Only for the pretend host. */
const CUTOUTS = {
  dress: P('M80 14 Q110 30 140 14 L160 26 L152 52 L146 46 L172 206 H48 L74 46 L68 52 L60 26 Z') + P('M74 78 Q110 90 146 78', 'd'),
  tote: S.tote,
  // the shirt and the trousers overlap, so it reads (and cuts out) as one set
  pjs: P('M72 10 L92 8 L110 38 L128 8 L148 10 L174 40 L160 56 L150 46 V100 H152 L158 208 H118 L110 144 L102 208 H62 L68 100 H70 V46 L60 56 L46 40 Z') + P('M68 100 H152', 'd') + P('M110 38 V100', 'd'), swimsuit: S.onepiece, briefs: S.briefs,
}
// a chain: links along a hanging curve, alternate links turned to follow it
S.chain = (() => { let out = ''; const n = 15; for (let i = 0; i < n; i++) { const t = i / (n - 1), x = 22 + 176 * t, y = 24 + 150 * (1 - (1 - 2 * t) ** 2), slope = 600 * (1 - 2 * t) / 176, a = Math.atan(slope) * 180 / Math.PI; out += E(x.toFixed(1), y.toFixed(1), i % 2 ? 6 : 11, i % 2 ? 6 : 4.5).replace('/>', ` transform="rotate(${a.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`) } return out })()
const svg = (body, k) => { const f = FIT[k] || 1; body = f === 1 ? body : `<g transform="translate(110 110) scale(${f}) translate(-110 -110)">${body}</g>`; return svg0(body) }
const svg0 = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220"><style>*{fill:none;stroke:#ECE7DE;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;vector-effect:non-scaling-stroke}.d{stroke-width:1.9}</style>${body}</svg>`
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 220, height: 220 }, deviceScaleFactor: 1 })
  // (v48) The Extras' drawings in app/cuts are made by an image model now (tools/fit-style-drawings.py): this no longer
  // writes them, so it can't draw over them. It's kept for the demo's stand-in pieces (--cutouts) and the old sketches
  // as a sheet (--sheet).
  for (const [k, body] of process.argv.includes('--old-sketches') ? Object.entries(S) : []) {
    await page.setContent(`<body style="margin:0;background:transparent">${svg(body, k)}</body>`)
    await page.screenshot({ path: path.join(out, `${k}.png`), omitBackground: true, clip: { x: 0, y: 0, width: 220, height: 220 } })
  }
  if (process.argv.includes('--cutouts')) {
    const big = await browser.newPage({ viewport: { width: 220, height: 220 }, deviceScaleFactor: 1.8 })
    for (const [k, body] of Object.entries(CUTOUTS)) {
      const fill = `<style>*{fill:#9C6B45;stroke:#4A2F1D;stroke-width:3}.d{fill:none;stroke-width:2.2}</style>`
      await big.setContent(`<body style="margin:0;background:transparent">${svg(body, k).replace('</style>', '</style>' + fill)}</body>`)
      await big.screenshot({ path: path.join(__dirname, '..', 'app', 'cut', `${k}.png`), omitBackground: true, clip: { x: 0, y: 0, width: 220, height: 220 } })
    }
  }
  const at = process.argv.indexOf('--sheet')
  if (at > 0) {
    const old = ['alinedress', 'tshirt', 'straight', 'cardigan', 'ankleboots']
    const all = [...old, ...Object.keys(S)]
    const cell = (k) => `<figure style="margin:0;text-align:center;color:#ccc;font:11px sans-serif"><img src="data:image/png;base64,${fs.readFileSync(path.join(out, k + '.png')).toString('base64')}" width="150">${k}</figure>`
    await page.setViewportSize({ width: 1000, height: 1200 })
    await page.setContent(`<body style="margin:0;background:#2a323b;display:grid;grid-template-columns:repeat(6,1fr);gap:4px;padding:6px">${all.map(cell).join('')}</body>`)
    await page.waitForTimeout(400)
    await page.screenshot({ path: process.argv[at + 1], fullPage: true })
  }
  await browser.close()
  console.log('drew', Object.keys(S).length, 'sketches')
})()
