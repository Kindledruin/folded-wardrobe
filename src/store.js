/* The shape of what's saved, in one place, so the questions and the wardrobe read and write it the same way.
 *
 *   { version: 2, started, last, place?, people: { [personId]: {
 *       decides, current, profile?, caps?, way?, where?,
 *       wardrobes: [ { id, name, trend, with?, sections: [{ name, custom, own?, level?, needs?, extras?, extrasStyles?, extrasMore? }], pieces, outfits } ] } } }
 *
 * started: the questions have been done once, so Folded opens straight into the wardrobe from now on.
 * last:    whose wardrobe was open last. current: which of that person's wardrobes is open.
 * trend:   which kind of fashion a wardrobe was made for ('everyday' for now; fantasy, sci-fi and so on later).
 * look:    the wardrobe's own palette and pattern, { kind, pal, place, ground }, or null for the default.
 * An outfit (v32): { id, name, note, sec, by, stack: [pieceId, …] }, a stack, under to over (any piece over any other).
 *          An older outfit kept parts by type ({ top, layer, bottom, shoes }); it's read into a stack (outfitOf) and
 *          written back as one.
 * unpainted (v40): on a wardrobe, optional: the pieces that were chosen and described but never painted, kept until they are painted or let go
 *          (unpaintedItem). Without it (every older save) there are none.
 * painter (v40): on a wardrobe, optional: the name of the image model it paints with (host.renderers()). Every request for that wardrobe
 * carries it as `renderer`. Without it (every older save) the profile's renderer is used, then the host's own default.
 * answers (v39): on a wardrobe, optional: { profile?, caps?, way?, where? }, the questions' answers THIS wardrobe was made with (a wardrobe
 *          made from "Make a new wardrobe" has them, so its numbers, shades and styles never change the wardrobe beside it). Absent, which is every
 *          older save and the person's first wardrobe, the wardrobe reads the person's own `profile`, `caps`, `way` and `where` as before
 *          (answersOf). A host that stores the object whole needs to change nothing; one that drops the field gives that wardrobe the
 *          person's answers instead, which only means its fills are asked as the first wardrobe's are.
 * whimsy:  on a wardrobe (v32), the last "wonderful, weird and whimsical" dial she chose: 'plain', 'extra' or 'whimsical'.
 * A piece: { id, type, name, fam, img, w, styles, note, isNew, withLayer?, whimsy?, source, sec }. withLayer: true means it was
 *          kept "only with a layer": never worn without something over it, so no outfit uses it without a layer.
 * kinds (v34): the main kinds (MAIN: top, layer, bottom, dress, shoes) and the optional extras (EXTRAS: accessory, sleep, swim,
 *          under). A piece's `type` is one of them; an older save only has the first four and loads unchanged. people[id].extras holds
 *          what she chose in the Extras pop-up ({ [kind]: { on, how, n, whimsy, queued? } }): her answers so far, which pre-fill the
 *          next section's pop-up.
 * extras per section (v37): an extra's pieces live INSIDE the section they were brought for (a piece with type 'accessory' and
 *          `sec: 'Formal'`), shown as their own slides after that section's Shoes. A section carries, optionally, what it needs to
 *          bring them (see metaOf): level / needs (how dressed up and what for, as when the section was made), extras (this
 *          section's own how / count / whimsy choices, { [kind]: { on, how, n, whimsy } }), extrasStyles (this section's love /
 *          sometimes / never on the extras' styles) and extrasMore (this section's "Show more", underwear & lingerie).
 *          Before v37 each extra was a section of its own ({ name: 'Accessories', extra: 'accessory' }); normalize moves those
 *          pieces into the first main section that has pieces and drops the marker (migrateExtras). Nothing is deleted.
 * extrasStyles (v34): her love / sometimes / never on the extras' styles, kept apart from profile.styles. A fetch for an extra
 *          is sent only that kind's; every other fetch only the main ones (stylesFor).
 * own (v36): on a section, its own styles & colours (see ownOf): { shades?, styles?, comfort? }, only the fields that differ from the
 *          main answers. Every fetch for that section carries them in place of those fields; no `own`, nothing changes. (v37: an
 *          extras fetch for the section takes its shades, colours to avoid and comfort too, but never its main styles.)
 * set, allStyles (v46): in a person's (or a wardrobe's) profile, which body set the questions showed ('f' or 'm') and, only when on, the
 *          "Real men wear ruffles" switch (allStyles: true), which shows a man's set the style drawings that wait behind it. Neither is sent.
 * shadeList (v36): in a person's profile, the shades picked in the questions (the request keeps sending the count, `shades`).
 * avoid (v36): in a person's profile, the shades she'd rather avoid, as hex codes; absent on older saves. The request adds `avoid`,
 *          `shadeNames` and `avoidNames` (plain names alongside the codes) when it has them.
 * place:   { country, currency? }, only when the person typed their country because the host gave none (host.md,
 *          place()). Only ever the country (and its currency when a host says it): never a town or a name.
 * where:   on a person, where they like found pieces to come from: any of 'near' (shops in their own country), 'ships'
 *          (anywhere that delivers to them), 'anywhere' (no limit). At least one; near and ships to start.
 * A version 1 save (one wardrobe per person) is read as a single wardrobe called Everyday.
 */
(function () {
  const newId = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  /** The "wonderful, weird and whimsical" dial (v32): three steps, Plain to start. */
  const WHIMSY = [['plain', 'Plain', 'As it is now'], ['extra', 'A little extra', 'An unexpected trim, a strange button, a colour you would not have picked'], ['whimsical', 'Wonderful, weird and whimsical', 'Fantastical touches, odd shapes, things that probably should not exist but you would wear']]
  const whimsyOf = (v) => (WHIMSY.some((w) => w[0] === v) ? v : 'plain')
  /** A tag only for the two steps that add something; anything else is plain and carries none. */
  const tagOf = (v) => (v === 'extra' || v === 'whimsical' ? v : undefined)

  /** What a drawn piece carries as its tag (v32): the level the host says it went to, never more than she asked, else the
   *  level she asked at. Plain asks, finds (a shop's piece) and plain pieces carry none. */
  const RANKW = { plain: 0, extra: 1, whimsical: 2 }
  function whimsyFor(piece, req) {
    const asked = whimsyOf(req && req.whimsy)
    if (!piece || piece.source || asked === 'plain') return undefined
    const said = piece.whimsy
    if (said === 'plain') return undefined
    return tagOf(RANKW[said] !== undefined && RANKW[said] <= RANKW[asked] ? said : asked)
  }

  /* ---------- the kinds of piece (v34) ----------
   * MAIN kinds are in the questions and the first fill. A one-piece (a dress, jumpsuit, playsuit, overalls) is its own kind
   * and stands in for a top and a bottom in an outfit. EXTRAS are optional and never part of the main questions: they come
   * from the Extras pop-up (opened from a blank, optional card at the end of every section, v35; each into the section it was opened from, v37). `styles` are the sketches offered for each extra (the keys name
   * app/cuts/<key>.png). Underwear & lingerie sits just before Sleep & lounge like any other card (v40: no more "Show more"), and is never preselected. */
  const MAIN = [['top', 'Tops', 10], ['layer', 'Layers', 5], ['bottom', 'Bottoms & skirts', 10], ['dress', 'Dresses & one-pieces', 5], ['shoes', 'Shoes', 5]]
  const EXTRAS = [
    { key: 'accessory', label: 'Accessories', sec: 'Accessories', n: 5, hint: 'Bags, belts, hats, scarves, jewellery',
      styles: [['tote', 'Tote'], ['crossbody', 'Crossbody'], ['backpack', 'Backpack'], ['clutch', 'Clutch'], ['belt', 'Belt'], ['beanie', 'Beanie'], ['baseballcap', 'Cap'], ['widebrim', 'Wide-brim hat'], ['scarf', 'Scarf'], ['hoops', 'Hoop earrings'], ['studs', 'Studs'], ['pendant', 'Pendant'], ['rings', 'Rings'], ['watch', 'Watch'], ['tie', 'Tie'], ['bowtie', 'Bow tie'], ['flatcap', 'Flat cap'], ['wallet', 'Wallet'], ['messenger', 'Messenger bag'], ['chain', 'Chain'],
        /* (v49) nine more; corsetbelt has words of its own in STYLE_WORDS, the rest are said by their label */
        ['sunglasses', 'Sunglasses'], ['buckethat', 'Bucket hat'], ['beret', 'Beret'], ['headband', 'Headband'], ['hairclips', 'Hair clips'], ['gloves', 'Gloves'], ['tights', 'Tights'], ['socks', 'Socks'], ['corsetbelt', 'Corset belt']] },
    { key: 'under', label: 'Underwear & lingerie', sec: 'Underwear & lingerie', n: 3, hint: 'Flat-lay product shots only, never on a body',
      styles: [['bralette', 'Bralette'], ['balconette', 'Balconette'], ['sportsbra', 'Sports bra'], ['briefs', 'Briefs'], ['boyshorts', 'Boyshorts'], ['lingslip', 'Slip'], ['lingbodysuit', 'Bodysuit'], ['lingset', 'Lingerie set'], ['corset', 'Corset / bustier'], ['babydoll', 'Babydoll'], ['chemise', 'Chemise'], ['suspender', 'Suspender belt'], ['teddy', 'Teddy'], ['robeset', 'Robe & set'], ['stockings', 'Stockings / thigh-highs'], ['camiset', 'Cami & shorts set'], ['longlinebra', 'Longline bra'], ['strappy', 'Strappy set'], ['garter', 'Garter'], ['boxers', 'Boxers'], ['boxerbriefs', 'Boxer briefs'], ['trunks', 'Trunks'], ['singlet', 'Singlet'], ['undershirt', 'Undershirt']] },
    { key: 'sleep', label: 'Sleep & lounge', sec: 'Sleep & lounge', n: 3, hint: 'Pyjamas, robes, lounge sets',
      styles: [['pyjamaset', 'Pyjama set'], ['nightie', 'Nightie'], ['sleepshorts', 'Sleep shorts'], ['robe', 'Robe'], ['loungepants', 'Lounge & pyjama pants'], ['oversizedtee', 'Oversized tee'], ['sleephenley', 'Henley']] },
    { key: 'swim', label: 'Swim', sec: 'Swim', n: 3, hint: 'Swimsuits, boardshorts, cover-ups',
      styles: [['onepiece', 'One-piece'], ['bikini', 'Bikini'], ['tankini', 'Tankini'], ['boardshorts', 'Boardshorts'], ['rashvest', 'Rash vest'], ['sarong', 'Sarong'], ['swimtrunks', 'Swim trunks'], ['swimbriefs', 'Swim briefs']] },
  ]
  const MAIN_KEYS = MAIN.map((k) => k[0])
  const EXTRA_KEYS = EXTRAS.map((k) => k.key)
  const KIND_KEYS = MAIN_KEYS.concat(EXTRA_KEYS)
  const isExtra = (t) => EXTRA_KEYS.includes(t)
  const extraOf = (t) => EXTRAS.find((k) => k.key === t) || null
  const kindLabel = (t) => { const m = MAIN.find((k) => k[0] === t); return m ? m[1] : (extraOf(t) || {}).label || '' }
  /** A piece kind Folded knows, else `fallback`. */
  const kindOf = (t, fallback = 'top') => (KIND_KEYS.includes(t) ? t : fallback)
  /** What counts as one of these: how many to start with. */
  const DEFAULTS = Object.fromEntries(MAIN.map((k) => [k[0], k[2]]).concat(EXTRAS.map((k) => [k.key, k.n])))
  /** Kinds an outfit can use: the main ones, and accessories at the end of the stack. Sleep, swim and underwear never go
   *  into an outfit, and are never offered to a companion putting one together. */
  const outfitKinds = ['shoes', 'bottom', 'dress', 'top', 'layer', 'accessory']
  const inOutfit = (t) => outfitKinds.includes(t)
  /** How many of each main kind to start with, from a saved `caps` (older saves have no dress) or a query string. */
  function capsOf(v) {
    const out = Object.fromEntries(MAIN.map((k) => [k[0], k[2]]))
    if (typeof v === 'string') {
      const parts = v.split(',')
      if (parts.length === 4 && parts.every((x) => /^\d+$/.test(x))) v = { top: +parts[0], layer: +parts[1], bottom: +parts[2], shoes: +parts[3] }   // before v34
      else v = Object.fromEntries(parts.map((x) => x.split(':')))
    }
    if (v && typeof v === 'object') for (const k of MAIN_KEYS) { const n = Math.round(Number(v[k])); if (Number.isFinite(n) && n >= (k === 'dress' ? 0 : 1) && n <= 50) out[k] = n }
    return out
  }
  /** What she chose in the Extras pop-up, as Folded keeps it: only kinds it offers, a way, a count and a dial for each. */
  function extrasOf(v) {
    const out = {}
    if (!v || typeof v !== 'object') return out
    for (const k of EXTRAS) {
      const e = v[k.key]
      if (!e || typeof e !== 'object' || e.on !== true) continue
      const n = Math.round(Number(e.n))
      out[k.key] = { on: true, how: ['make', 'find', 'both'].includes(e.how) ? e.how : 'make', n: Number.isFinite(n) && n >= 1 && n <= 50 ? n : k.n, whimsy: whimsyOf(e.whimsy), ...(e.queued === true ? { queued: true } : {}) }
    }
    return out
  }
  /** The style keys the extras offer, and which kind each belongs to. */
  const EXTRA_STYLE_KIND = Object.fromEntries(EXTRAS.flatMap((k) => k.styles.map((s) => [s[0], k.key])))
  /** Style answers in two maps: the main styles (profile.styles, what every ordinary fetch sees) and the extras' (kept apart,
   *  `extrasStyles`, so a "never" on a robe or a bikini never lands under NEVER for tops and bottoms). Anything mixed in one
   *  map (a save from while they were together) is pulled apart here. */
  function splitStyles(...maps) {
    const main = {}, extras = {}
    for (const m of maps) for (const [k, v] of Object.entries(m && typeof m === 'object' ? m : {})) {
      if (!['love', 'some', 'never'].includes(v)) continue
      if (EXTRA_STYLE_KIND[k]) extras[k] = v; else main[k] = v
    }
    return { main, extras }
  }
  /** What a fetch for this kind sees of her styles: only the main ones, or, for an extra, only that kind's. */
  function stylesFor(main, extras, kind) {
    const out = {}
    if (isExtra(kind)) { for (const [k, v] of Object.entries(extras || {})) if (EXTRA_STYLE_KIND[k] === kind) out[k] = v } else Object.assign(out, splitStyles(main).main)
    return out
  }

  /* ---------- the questions' own answers, shared (v36) ----------
   * The colour families (each with its seven shades), the style sketches by group (the keys name app/cuts/<key>.png) and
   * the comfort chips live here, so the questions and a section's own "Styles & colours" pop-up offer exactly the same. */
  const PALETTE=[['Greens','#3E7454'],['Blues','#2F5A86'],['Reds','#9A2F35'],['Oranges','#B5562B'],['Yellows','#C4962F'],['Browns','#74502F'],['Purples','#674789'],['Pinks','#C0607E'],['Greys','#6B7176'],['Blacks & whites','#3A3A3A']];
  const hex2=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
  const mix=(h,t,a)=>{const x=hex2(h),y=t==='w'?[246,243,238]:[10,12,14];return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*a).toString(16).padStart(2,'0')).join('')};
  const seven=h=>[mix(h,'w',.7),mix(h,'w',.46),mix(h,'w',.23),h,mix(h,'b',.22),mix(h,'b',.44),mix(h,'b',.62)];
  /* v36: the last family is not a colour but the neutrals the questions never offered (a section can want black). Every shade has a
   * plain name, which is what the painter and the chooser are told alongside the code: "deep forest green" beats "#2F5A45". */
  const NEUTRALS = [['black', '#111111'], ['charcoal', '#3a3a3a'], ['white', '#f7f5f0'], ['cream', '#e9dfc8']]
  /* v39: every shade has a name of its own, written by hand: a colour someone would recognise in a shop, never "deep red" or "very dark blue".
   * Seven for each of the nine families, lightest to deepest in the order shadesOf gives them, and the four neutrals. Short, lowercase, letters,
   * spaces and hyphens only, at most 20 characters, each used once. The code (the hex) stays the source of truth: a save keeps codes, and a name is
   * only ever looked up from one, so older saves read exactly as before. The painter and the chooser are told the name beside the code. */
  const SHADE_WORDS = {
    Greens: ['celadon', 'sage', 'eucalyptus', 'fern', 'forest', 'bottle green', 'spruce'],
    Blues: ['powder blue', 'dusty blue', 'steel blue', 'denim', 'indigo', 'navy', 'midnight'],
    Reds: ['blush', 'dusty rose', 'cranberry', 'crimson', 'burgundy', 'oxblood', 'black cherry'],
    Oranges: ['peach', 'apricot', 'terracotta', 'rust', 'sienna', 'cinnamon', 'burnt umber'],
    Yellows: ['butter', 'straw', 'honey', 'mustard', 'ochre', 'bronze', 'olive'],
    Browns: ['oat', 'taupe', 'camel', 'walnut', 'cocoa', 'chocolate', 'espresso'],
    Purples: ['lilac', 'lavender', 'wisteria', 'grape', 'plum', 'aubergine', 'blackcurrant'],
    Pinks: ['ballet pink', 'dusty pink', 'rose', 'raspberry', 'mulberry', 'claret', 'beetroot'],
    Greys: ['dove grey', 'ash', 'pewter', 'slate', 'graphite', 'gunmetal', 'iron'],
  }
  const NEUTRAL_FAMILY = 'Blacks & whites'
  /** A family's shades, lowest to deepest, as lowercase hex codes. */
  const shadesOf = (fam) => (fam[0] === NEUTRAL_FAMILY ? NEUTRALS.map((n) => n[1]) : seven(fam[1])).map((h) => h.toLowerCase())
  const SHADE_NAME = {}
  for (const fam of PALETTE) shadesOf(fam).forEach((h, i) => { SHADE_NAME[h] = fam[0] === NEUTRAL_FAMILY ? NEUTRALS[i][0] : SHADE_WORDS[fam[0]][i] })
  /** The plain name of one of the palette's shades ('' for a code that is not in it). */
  const shadeName = (hex) => SHADE_NAME[String(hex).toLowerCase()] || ''
  const namesOf = (hexes) => (Array.isArray(hexes) ? hexes.map(shadeName).filter(Boolean) : [])
  /* (v46) New options for everyone, a One-pieces group beside Dresses (so she chooses, rather than the painter guessing) and a Prints & patterns
   * group. Keys are new and never an extra's (EXTRA_STYLE_KIND): 'singlettop' and 'corsettop', because the extras already have 'singlet' and
   * 'corset', and splitStyles would file them there. Their drawings are made by tools/draw-style-sketches.cjs. */
  const STYLE_GROUPS=[
   ['Necklines',[['crew','Crew'],['vneck','V-neck'],['scoop','Scoop'],['square','Square'],['boat','Boat'],['sweetheart','Sweetheart'],['mock','Mock neck'],['turtle','Turtleneck'],['cowl','Cowl'],['henley','Henley'],['wrapneck','Wrap'],['offshoulder','Off-shoulder'],['halter','Halter'],['oneshoulder','One-shoulder'],['collared','Collared'],['polocollar','Polo collar'],['bandcollar','Band collar'],['campcollar','Camp collar'],['funnel','Funnel neck'],['keyhole','Keyhole'],['plunge','Plunge'],['laceup','Lace-up']]],
   ['Sleeves',[['sleeveless','Sleeveless'],['cap','Cap'],['short','Short'],['elbow','Elbow'],['threequarter','Three-quarter'],['long','Long'],['puff','Puffed'],['bishop','Bishop'],['bell','Bell'],['flutter','Flutter'],['batwing','Batwing'],['raglan','Raglan'],['cold','Cold-shoulder'],['kimono','Kimono'],['dropshoulder','Drop-shoulder'],['rolled','Rolled-up'],['lantern','Lantern']]],
   ['Tops',[['tshirt','T-shirt'],['tank','Tank'],['cami','Camisole'],['blouse','Blouse'],['buttonup','Button-up shirt'],['overshirt','Flannel overshirt'],['henleytop','Henley'],['polo','Polo shirt'],['hoodie','Hoodie'],['sweatshirt','Sweatshirt'],['jumper','Knit jumper'],['cardigan','Cardigan'],['turtlejumper','Turtleneck jumper'],['crop','Crop top'],['tunic','Tunic'],['bodysuit','Bodysuit'],['oxford','Oxford shirt'],['campshirt','Camp-collar shirt'],['rugby','Rugby shirt'],['quarterzip','Quarter-zip'],['waffle','Waffle-knit henley'],['singlettop','Singlet'],['corsettop','Corset / bustier'],['linenshirt','Linen shirt'],['muscletee','Muscle tee'],['sweatervest','Sweater vest'],['waistcoat','Waistcoat'],['shacket','Shacket'],['peasant','Peasant blouse'],['wraptop','Wrap top'],['bralettetop','Bralette'],['tubetop','Tube top']]],
   ['Details',[['ruffles','Ruffles'],['peplum','Peplum'],['asym','Asymmetric hem'],['lacetrim','Lace trim'],['cutouts','Cut-outs'],['tiefront','Tie front'],['smocking','Smocking'],['belted','Belted waist'],['pleats','Pleats'],['ruching','Ruching'],['sheer','Sheer panel'],['buttonthrough','Button-through'],['zipfront','Zip front'],['patchpockets','Patch pockets'],['sideslit','Side slit'],['drawstring','Drawstring waist'],['embroidery','Embroidery'],['contrast','Contrast stitching'],['patches','Patches'],['distressed','Distressed'],['quilting','Quilting'],['bows','Bows'],['mesh','Mesh'],['rawhem','Raw hem'],['fringe','Fringe'],['studded','Studs'],['toggles','Toggles'],['sequins','Sequins'],['puffshoulders','Puffed shoulders'],['feathers','Feathers']]],
   ['Prints & patterns',[['plain','Plain'],['stripes','Stripes'],['check','Check / plaid'],['floral','Floral'],['graphic','Graphic print'],['animal','Animal print'],['polkadot','Polka dot'],['camo','Camo'],['paisley','Paisley'],['tiedye','Tie-dye'],['houndstooth','Houndstooth'],['gingham','Gingham']]],
   ['Trousers',[['straight','Straight leg'],['wide','Wide leg'],['flare','Flare'],['bootcut','Bootcut'],['skinny','Skinny'],['slimtaper','Slim tapered'],['relaxed','Relaxed'],['cargo','Cargo'],['jogger','Jogger'],['chino','Chino'],['pleated','Pleated'],['highwaist','High-waisted'],['lowrise','Low-rise'],['culottes','Culottes'],['shorts','Shorts'],['leggings','Leggings'],['tailoredtrousers','Tailored trousers'],['carpenter','Carpenter'],['linen','Drawstring linen'],['barrel','Barrel leg'],['kickflare','Kick flare'],['sweatpants','Sweatpants'],['bermuda','Bermuda shorts'],['cargoshorts','Cargo shorts'],['palazzo','Palazzo pants'],['harem','Harem / drop-crotch']]],
   ['Skirts',[['aline','A-line'],['pencil','Pencil'],['mini','Mini'],['midi','Midi'],['maxi','Maxi'],['wrapskirt','Wrap'],['pleatedskirt','Pleated'],['slipskirt','Slip (bias-cut)'],['tiered','Tiered'],['denimskirt','Denim'],['circle','Circle'],['tulip','Tulip'],['mermaid','Mermaid'],['bubble','Bubble'],['handkerchief','Handkerchief'],['skort','Skort'],['cargoskirt','Cargo skirt']]],
   ['Dresses',[['slipdress','Slip'],['shirtdress','Shirt dress'],['fitflare','Fit and flare'],['wrapdress','Wrap'],['sheath','Sheath'],['shift','Shift'],['bodycon','Bodycon'],['alinedress','A-line'],['maxidress','Maxi'],['empire','Empire waist'],['tiereddress','Tiered'],['pinafore','Pinafore'],['sundress','Sundress'],['mididress','Midi dress'],['kaftan','Kaftan'],['babydolldress','Babydoll'],['corsetdress','Corset dress'],['sweaterdress','Sweater dress'],['cocktail','Cocktail dress'],['gown','Gown']]],
   ['One-pieces',[['jumpsuit','Jumpsuit'],['playsuit','Playsuit'],['overalls','Overalls / dungarees'],['boilersuit','Boilersuit']]],
   ['Jackets',[['denimjacket','Denim jacket'],['leather','Leather jacket'],['bomber','Bomber'],['blazer','Blazer'],['trench','Trench'],['peacoat','Peacoat'],['parka','Parka'],['puffer','Puffer'],['fieldjacket','Field jacket'],['chore','Chore coat'],['overcoat','Overcoat'],['vest','Vest'],['harrington','Harrington'],['trucker','Trucker'],['coach','Coach jacket'],['waxed','Waxed jacket'],['fleece','Fleece'],['rainshell','Rain shell'],['puffervest','Puffer vest'],['varsity','Varsity jacket'],['suede','Suede jacket'],['duffle','Duffle coat'],['teddycoat','Teddy coat'],['raincoat','Raincoat'],['poncho','Poncho / cape'],['kimonojacket','Kimono jacket'],['gilet','Gilet']]],
   ['Fit',[['slim','Slim'],['regular','Regular'],['relaxedfit','Relaxed'],['oversized','Oversized'],['boxy','Boxy'],['cropped','Cropped'],['longline','Longline'],['tailored','Tailored'],['athletic','Athletic']]],
   ['Footwear',[['ankleboots','Ankle boots'],['workboots','Work boots'],['chelsea','Chelsea boots'],['kneehigh','Knee-high boots'],['trainers','Trainers'],['loafers','Loafers'],['sandals','Sandals'],['flats','Ballet flats'],['heels','Heels'],['mules','Mules'],['slippers','Slippers'],['ridingboots','Riding boots'],['desertboots','Desert boots'],['hikingboots','Hiking boots'],['boatshoes','Boat shoes'],['brogues','Brogues / derbies'],['slides','Slides'],['uggs','Uggs'],['combatboots','Combat boots'],['cowboyboots','Cowboy boots'],['hightops','High-tops'],['platformsneakers','Platform sneakers'],['oxfordshoes','Oxfords'],['clogs','Clogs'],['espadrilles','Espadrilles'],['platforms','Platforms'],['wedges','Wedges'],['kittenheels','Kitten heels'],['strappysandals','Strappy sandals'],['maryjanes','Mary Janes'],['thongs','Thongs (flip-flops)'],['gumboots','Gumboots']]]
  ];
  /* (v46) "Real men wear ruffles". The style drawings are neutral by default on a man's set: these, the feminine-coded ones, wait behind a
   * switch shown only there, and show for everyone else as always. Whole groups (Skirts, Dresses) are listed by name. Turning the switch
   * off only hides them: a pick already made on one is kept, saved and sent like any other. */
  const SWITCH_GROUPS = ['Skirts', 'Dresses']
  const SWITCH_STYLES = new Set(['sweetheart', 'offshoulder', 'halter', 'oneshoulder', 'wrapneck', 'puff', 'bishop', 'bell', 'flutter', 'cold', 'cami', 'blouse', 'crop', 'bodysuit', 'corsettop',
    'ruffles', 'peplum', 'lacetrim', 'cutouts', 'tiefront', 'smocking', 'ruching', 'sheer', 'bows', 'mesh', 'leggings', 'heels', 'flats', 'mules', 'kneehigh',
    /* (v47) the second batch's: keyhole, plunge and lace-up necklines, lantern sleeves, peasant blouse, wrap top, bralette, platforms, wedges,
     * kitten heels, strappy sandals, Mary Janes, sequins, puffed shoulders, feathers (and the new skirts and dresses, with their groups) */
    'keyhole', 'plunge', 'laceup', 'lantern', 'peasant', 'wraptop', 'bralettetop', 'platforms', 'wedges', 'kittenheels', 'strappysandals', 'maryjanes', 'sequins', 'puffshoulders', 'feathers',
    /* (v49) the tube top (the cargo skirt is covered by its group, Skirts) */
    'tubetop'])
  for (const [g, its] of STYLE_GROUPS) if (SWITCH_GROUPS.includes(g)) its.forEach(([k]) => SWITCH_STYLES.add(k))
  /** (v46) Whether this is a man's set: the men's body figures (the person's `figures` from the host, or "Show the other set" in the questions),
   *  for anyone but the person who owns Folded (kind 'person'), whose own drawings are always shown whole. */
  const mensSet = (set, kind) => set === 'm' && kind !== 'person'
  /** (v46) The style groups as they are shown: everything, or (a man's set with the switch off) without the ones behind it. A group left empty goes. */
  const styleGroups = (all) => (all ? STYLE_GROUPS : STYLE_GROUPS.map(([g, its]) => [g, its.filter(([k]) => !SWITCH_STYLES.has(k))]).filter(([, its]) => its.length))
  /** (v46) A style's plain words, for whoever reads her answers (the companion, the painter's prompt): what each key is, said plainly. The
   *  newer ones are written out by hand; the rest are their label and what kind of thing it is ("Wrap neckline", "Bell sleeves"). */
  const STYLE_WORDS = {
    bandcollar: 'band (grandad) collar: a short stand-up collar with no folded-over points', campcollar: 'camp collar: a flat, open, notched collar that lies on the chest',
    oxford: 'Oxford shirt: a button-down cotton shirt in oxford cloth', campshirt: 'camp-collar shirt: a short-sleeved shirt with a flat open collar and a straight hem',
    rugby: 'rugby shirt: a heavy long-sleeved knit with a white collar and a short button placket, often striped', quarterzip: 'quarter-zip: a pullover with a short zip from the collar',
    waffle: 'waffle-knit henley: a henley in a textured waffle knit', singlettop: 'singlet: a sleeveless vest top with wide armholes', corsettop: 'corset or bustier top: a fitted, boned bodice worn as a top, on its own (the corset dress has a skirt)',
    embroidery: 'embroidery: decorative stitched designs', contrast: 'contrast stitching: visible seams sewn in a different colour', patches: 'patches: sewn-on fabric patches',
    distressed: 'distressed: worn-in rips, fraying and fading', quilting: 'quilting: stitched padded panels', bows: 'bows: tied fabric bows as trim', mesh: 'mesh: open net fabric panels',
    plain: 'plain: one solid colour, no print', stripes: 'stripes', check: 'check or plaid', floral: 'floral print', graphic: 'graphic print: a printed picture or design', animal: 'animal print (leopard, zebra, snake)', polkadot: 'polka dots',
    tailoredtrousers: 'tailored trousers: smart pressed trousers with a crease', carpenter: 'carpenter or workwear trousers: sturdy, with a hammer loop and utility pockets', linen: 'drawstring linen trousers: loose linen with a tie waist',
    harrington: 'Harrington jacket: a short zip jacket with a stand collar and a checked lining', trucker: 'trucker jacket: a short buttoned jacket in denim, or lined with sherpa fleece',
    coach: 'coach jacket: a light snap-front nylon jacket with a collar', waxed: 'waxed jacket: a waxed-cotton country jacket with a cord collar and big pockets', fleece: 'fleece jacket',
    rainshell: 'rain shell: a light hooded waterproof jacket', puffervest: 'puffer vest: a sleeveless padded gilet',
    desertboots: 'desert boots: ankle-high suede chukka boots with crepe soles', hikingboots: 'hiking boots: sturdy laced walking boots', boatshoes: 'boat shoes: leather deck shoes with laces round the sides',
    brogues: 'brogues or derbies: laced leather dress shoes', uggs: 'Uggs: soft sheepskin boots, suede outside and fleece-lined, with a round toe and a flat sole, ankle or calf height', slides: 'slides: open slip-on sandals with one strap across',
    sundress: 'sundress: a light, loose summer dress with thin straps', mididress: 'midi dress: a dress that ends between the knee and the ankle', kaftan: 'kaftan: a long, loose, wide-sleeved robe dress',
    mermaid: 'mermaid skirt: fitted to the knee, then flaring out', jumpsuit: 'jumpsuit: one garment, a top joined to full-length trouser legs',
    playsuit: 'playsuit: one garment, a top joined to shorts', overalls: 'overalls or dungarees: trousers with a bib front and shoulder straps, one garment',
    boilersuit: 'boilersuit: a long-sleeved, front-fastening one-piece work suit with full-length legs',
    // (v47) the second batch, each written out; where one sits close to an older option, the words say which it is
    puff: 'puffed sleeves: short sleeves gathered into a round puff (not puffed shoulders on a long sleeve)',
    funnel: 'funnel neck: a high collar that stands straight up from the neckline, flaring a little, never folded over (unlike a turtleneck)',
    keyhole: 'keyhole neckline: a small teardrop opening just below the neck, fastened with a button at the top', plunge: 'plunge neckline: a deep V that goes well down the chest',
    laceup: 'lace-up neckline: a slit at the neck laced across with a cord and tied', lantern: 'lantern sleeves: fitted to the elbow, then ballooning out and gathered back in at the wrist',
    linenshirt: 'linen shirt: a loose, breathable shirt in slubby, crumpled linen', muscletee: 'muscle tee: a T-shirt with the sleeves cut off and deep armholes',
    sweatervest: 'sweater vest: a sleeveless knitted pullover, usually V-necked, worn over a shirt or tee', waistcoat: 'waistcoat: a fitted, tailored suit waistcoat with a row of small buttons, welt pockets and a pointed hem',
    shacket: 'shacket: a shirt-jacket, a heavy shirt cut loose to be worn open as a light jacket', peasant: 'peasant blouse: a loose, light blouse with a gathered drawstring neckline and full gathered sleeves',
    wraptop: 'wrap top: a top whose fronts cross over and tie at the side of the waist', bralettetop: 'bralette top: a soft, cropped bra-style top made to be worn as a top in its own right (outerwear, not the underwear)',
    barrel: 'barrel-leg trousers: curved legs, roomy through the knee and narrowing to the waist and the ankle', kickflare: 'kick flare trousers: slim through the leg, with a small flare at a cropped, ankle-length hem',
    sweatpants: 'sweatpants: soft jersey trousers with an elastic drawstring waist and cuffed ankles, roomier than joggers', bermuda: 'Bermuda shorts: tailored shorts that end just above the knee',
    cargoshorts: 'cargo shorts: knee-length shorts with big flapped pockets on the thighs',
    bubble: 'bubble skirt: a puffball skirt that balloons out and gathers back in at the hem', handkerchief: 'handkerchief skirt: a floaty skirt whose hem falls in uneven points', skort: 'skort: shorts with a panel across the front, so they look like a skirt',
    babydolldress: 'babydoll dress: a short dress with a small fitted yoke and a full, loose skirt from just under the bust (a dress, not the lingerie)',
    corsetdress: 'corset dress: a dress with a fitted, boned corset bodice and a skirt; a corset / bustier on its own is the top', sweaterdress: 'sweater dress: a knitted dress, like a long jumper',
    cocktail: 'cocktail dress: a short, dressy party dress, knee length or above', gown: 'gown: a floor-length formal evening dress',
    varsity: 'varsity jacket: a letterman jacket with contrast sleeves, a striped rib collar, cuffs and hem, and snap buttons', suede: 'suede jacket: a jacket in soft, napped suede leather',
    duffle: 'duffle coat: a hooded wool coat fastened with toggles through rope loops', teddycoat: 'teddy coat: a fluffy, deep-pile faux-fur coat', raincoat: 'raincoat: a long waterproof coat with a hood and a snap front, longer than a rain shell',
    athletic: 'athletic fit: cut for broad shoulders and chest and a narrower waist, with room in the thigh', combatboots: 'combat boots: mid-calf lace-up boots on a chunky lug sole',
    cowboyboots: 'cowboy boots: tall western boots with a pointed toe, an angled heel and stitched shafts', hightops: 'high-tops: trainers that come up over the ankle',
    platformsneakers: 'platform sneakers: casual trainers on a thick, flat sole (not dressy platforms)', oxfordshoes: 'Oxfords: smart lace-up leather shoes with closed lacing and no punched detail (the shoes, not the Oxford shirt)',
    clogs: 'clogs: slip-on shoes with a thick wooden sole and an open back', espadrilles: 'espadrilles: flat canvas shoes on a woven jute rope sole',
    platforms: 'platforms: dressy heeled shoes on a thick platform under the toes (not platform sneakers)', wedges: 'wedges: shoes whose sole rises in one solid wedge to the heel, with no separate heel',
    kittenheels: 'kitten heels: shoes with a short, slim heel, about 3 to 5 cm', strappysandals: 'strappy sandals: heeled sandals held on by thin straps', maryjanes: 'Mary Janes: round-toed shoes with a strap across the instep',
    rawhem: 'raw hem: a hem left cut and unfinished, a little frayed', fringe: 'fringe: rows of hanging strands as trim', studded: 'studs: small metal studs set into the fabric as trim (on clothes, not earrings)',
    toggles: 'toggles: wooden or horn toggle fastenings through rope loops', sequins: 'sequins: small shiny discs sewn all over',
    puffshoulders: 'puffed shoulders: gathered sleeve heads that stand up at the shoulder, on a sleeve fitted below (not short puffed sleeves)', feathers: 'feathers: feather trim',
    camo: 'camouflage print', paisley: 'paisley print: curved teardrop shapes', tiedye: 'tie-dye: swirled, bleeding dyed colour', houndstooth: 'houndstooth: a small broken check of jagged, pointed shapes', gingham: 'gingham: a small, even two-colour check',
    // (v49) the third batch; thongs are the Australian word for flip-flops, said so the painter and a companion never read underwear
    tubetop: 'tube top: a strapless, sleeveless band of stretch fabric straight across the chest',
    poncho: 'poncho or cape: a loose cape with no sleeves, falling from the shoulders',
    kimonojacket: 'kimono jacket: a loose open-front jacket with wide straight sleeves cut in one with the body, and a deep neckband (the jacket, not kimono sleeves)',
    gilet: 'gilet: a longline sleeveless open-front layer in knit or tailored cloth, not a puffer',
    palazzo: 'palazzo pants: very wide, flowing, full-length trousers from a high waist', harem: 'harem or drop-crotch trousers: loose and gathered, the crotch hanging low, narrowing to cuffed ankles',
    cargoskirt: 'cargo skirt: a utility skirt with big flap side pockets',
    thongs: 'thongs (flip-flops): a flat rubber sandal with a Y-shaped strap and a post between the toes (footwear, never underwear)',
    gumboots: 'gumboots: tall plain rubber rain boots, pull-on, with a thick tread',
    corsetbelt: 'corset belt: a wide waist belt with corset lacing, worn over clothes',
  }
  const GROUP_NOUN = { Necklines: 'neckline', Sleeves: 'sleeves', Details: 'detail', 'Prints & patterns': 'print', Trousers: 'trousers', Skirts: 'skirt', Dresses: 'dress', Fit: 'fit' }
  const NOUN_SAYS = { Necklines: /neck|collar/i, Sleeves: /sleeve/i, Trousers: /trouser|shorts|leggings|culottes/i, Dresses: /dress/i, 'Prints & patterns': /print|stripes|check|dot/i }
  const STYLE_LABEL = Object.fromEntries(STYLE_GROUPS.flatMap(([g, its]) => its.map(([k, l]) => [k, [g, l]])))
  function styleWords(k) {
    if (STYLE_WORDS[k]) return STYLE_WORDS[k]
    const f = STYLE_LABEL[k]
    if (!f) { const x = EXTRAS.flatMap((e) => e.styles).find((y) => y[0] === k); return x ? x[1] : '' }
    const [g, l] = f, n = GROUP_NOUN[g]
    // (v46, review) no noun where the label already says what it is: "V-neck", "Polo collar", "Sleeveless", "Shorts", "Sundress", "Stripes"
    if (!n || (NOUN_SAYS[g] || new RegExp(`\\b${n}`, 'i')).test(l)) return l
    return g === 'Details' || g === 'Prints & patterns' ? `${l} (${n})` : `${l} ${n}`
  }
  /** (v46) `{ key: plain words }` for the main styles in an answer, sent beside `profile.styles` as `styleNames` so no key has to be guessed. */
  const styleNamesOf = (styles) => Object.fromEntries(Object.keys(styles && typeof styles === 'object' ? styles : {}).map((k) => [k, styleWords(k)]).filter(([, w]) => w))
  const COMFORT=['Soft waistbands','Nothing scratchy','Arms covered','Room to move','Nothing tight at the neck','Pockets, always','Warm over pretty'];

  /* ---------- a section's own styles & colours (v36) ----------
   * A section can carry its own answers, kept on the section (sections[i].own) and never in the person's main profile:
   *   own: { shades?: '#rrggbb'[], avoid?: '#rrggbb'[], styles?: { [mainStyleKey]: 'love' | 'some' | 'never' }, comfort?: string[] }
   * Only the fields she changed are there. Every fetch for that section (the first fill, Bring me more, a fill, a repaint)
   * sends the same `profile` object as always, with exactly those fields replaced (profileFor below). A section with no
   * `own` (every older save) sends the main answers untouched. Extras sections never carry one.
   * Left out on purpose: shape and build (about the body, not the section), who/answeredBy/shapeLine/how/renderer (about the
   * person or the fetch, not what the section is for). */
  const HEXC = /^#[0-9a-f]{6}$/i
  function ownOf(v) {
    if (!v || typeof v !== 'object') return null
    const out = {}
    if (Array.isArray(v.shades)) out.shades = [...new Set(v.shades.filter((x) => typeof x === 'string' && HEXC.test(x)).map((x) => x.toLowerCase()))].slice(0, 80)
    if (Array.isArray(v.avoid)) out.avoid = [...new Set(v.avoid.filter((x) => typeof x === 'string' && HEXC.test(x)).map((x) => x.toLowerCase()))].filter((x) => !(out.shades || []).includes(x)).slice(0, 80)
    if (v.styles && typeof v.styles === 'object') out.styles = splitStyles(v.styles).main
    if (Array.isArray(v.comfort)) out.comfort = COMFORT.filter((c) => v.comfort.includes(c))
    return Object.keys(out).length ? out : null
  }
  /** The profile a fetch for `kind` in a section carries: the main answers, with the section's own fields in their place. For an
   *  extra (v37) the section's colours and comfort apply too, but its main styles never do: the extras' styles stay the extras' own. */
  function profileFor(profile, extrasStyles, kind, own) {
    const p = Object.assign({}, profile)
    delete p.shadeList   // kept so the section's pop-up can show which shades she picked; never sent
    delete p.set; delete p.allStyles   // (v46) which body set, and the "Real men wear ruffles" switch: what the questions show, never sent
    const o = ownOf(own), os = isExtra(kind) ? null : o
    p.styles = stylesFor(os && os.styles ? os.styles : p.styles, extrasStyles, kind)
    if (os && os.styles) p.nevers = Object.values(os.styles).filter((v) => v === 'never').length
    if (o && o.shades) p.shades = o.shades.slice()
    /* names alongside the codes (v36): shades she'd wear and colours to avoid, never one in both. `shades` itself stays as it was (the
       count, or her section's codes), so an older host reads the request as before. */
    const wear = o && o.shades ? o.shades : Array.isArray(profile && profile.shadeList) ? profile.shadeList : null
    const hexes = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string' && HEXC.test(x)).map((x) => x.toLowerCase()) : [])
    const wearL = hexes(wear)
    const avoid = o && o.avoid ? o.avoid : hexes(profile && profile.avoid)
    const avoidL = hexes(avoid).filter((x) => !wearL.includes(x))
    if (wear) p.shadeNames = namesOf(wearL)
    if (avoidL.length || (o && o.avoid) || (profile && Array.isArray(profile.avoid))) { p.avoid = avoidL; p.avoidNames = namesOf(avoidL) } else delete p.avoid
    if (o && o.comfort) p.comfort = o.comfort.slice()
    /* (v46) every style key in plain words beside it, so a host never has to guess what 'harrington' or 'campcollar' is */
    const sn = styleNamesOf(p.styles); if (Object.keys(sn).length) p.styleNames = sn; else delete p.styleNames
    return p
  }

  /* ---------- what a section carries for its extras (v37) ---------- */
  const LEVEL_KEYS = ['scruffy', 'everyday', 'smart', 'dressed']
  const NEED_KEYS = ['warm', 'dry', 'move', 'dirty', 'photos', 'pack']
  /** The optional, per-section things Folded keeps on a section, each checked: how dressed up it is (`level`), what it needs to do
   *  (`needs`), this section's own extras choices (`extras`), its own love / sometimes / never on the extras' styles
   *  (`extrasStyles`) and whether its underwear & lingerie card is shown (`extrasMore`). Anything absent or odd is left out. */
  function metaOf(sc) {
    const out = {}
    if (!sc || typeof sc !== 'object') return out
    if (LEVEL_KEYS.includes(sc.level)) out.level = sc.level
    if (Array.isArray(sc.needs)) { const n = NEED_KEYS.filter((k) => sc.needs.includes(k)); if (n.length) out.needs = n }
    const ex = extrasOf(sc.extras); if (Object.keys(ex).length) out.extras = ex
    const xs = splitStyles(sc.extrasStyles).extras; if (Object.keys(xs).length) out.extrasStyles = xs
    if (sc.extrasMore === true) out.extrasMore = true
    const br = briefOf(sc.brief); if (br) out.brief = br   // (v53)
    return out
  }
  /** (v53) A section's brief: a short text saying what the section means ("Formal: smart and tailored, never smart-casual"). A string, `<`, `>` and
   *  backticks taken out, trimmed, at most 900 characters; anything else is no brief (''). */
  function briefOf(v) {
    if (typeof v !== 'string') return ''
    return v.replace(/[<>`]/g, '').trim().slice(0, 900).trim()
  }

  /** The order an older outfit's parts go into a stack, under to over. */
  const STACK_ORDER = ['shoes', 'bottom', 'dress', 'top', 'layer', 'accessory']
  /** An outfit as Folded keeps it: a stack of piece ids, under to over, no repeats. An older one (parts by type, with or
   *  without the order they were laid out in) is read into a stack in STACK_ORDER, losing nothing. */
  function outfitOf(o) {
    const out = Object.assign({}, o)
    let ids = []
    if (Array.isArray(o.stack)) ids = o.stack
    else if (o.parts && typeof o.parts === 'object') ids = STACK_ORDER.map((t) => o.parts[t]).concat(Object.keys(o.parts).filter((t) => !STACK_ORDER.includes(t)).map((t) => o.parts[t]))
    const seen = new Set()
    out.stack = ids.filter((id) => id != null && !seen.has(id) && seen.add(id))
    delete out.parts
    return out
  }

  /** The section extras are brought into when nothing else says: the first main section that has pieces, else the first main one. */
  function homeOf(sections, pieces) {
    const mains = sections.filter((sc) => sc && !isExtra(sc.extra))
    return mains.find((sc) => pieces.some((p) => p && p.sec === sc.name)) || mains[0] || null
  }
  /** (v37) Before this, each extra was a section of its own ("Accessories", "Sleep & lounge", "Swim", "Underwear & lingerie",
   *  saved with `extra: 'accessory'` and so on). Extras now live inside the section they were brought for, so those pieces move,
   *  as they are (same id, type, picture, note), into the home section, the outfits kept in them go there too, and the emptied
   *  extras sections go. If there is no main section to move into, the extras sections simply stay as ordinary sections: nothing
   *  is ever deleted. Returns the wardrobe with `sections`, `pieces` and `outfits` as they should now be saved. */
  function migrateExtras(w) {
    const sections = (w.sections || []).map((sc) => Object.assign({}, sc))
    const marked = sections.filter((sc) => isExtra(sc.extra))
    if (!marked.length) return Object.assign({}, w, { sections })
    const home = homeOf(sections, w.pieces || [])
    if (!home) { marked.forEach((sc) => { delete sc.extra }); return Object.assign({}, w, { sections }) }
    const names = new Set(marked.map((sc) => sc.name)), moved = []
    const pieces = (w.pieces || []).map((p) => { if (p && names.has(p.sec)) { moved.push(p); return Object.assign({}, p, { sec: home.name }) } return p })
    const outfits = (w.outfits || []).map((o) => (o && names.has(o.sec) ? Object.assign({}, o, { sec: home.name }) : o))
    if (moved.some((p) => p.type === 'under')) home.extrasMore = true   // her underwear was in view as its own tab; keep it in view
    return Object.assign({}, w, { sections: sections.filter((sc) => !names.has(sc.name)), pieces, outfits })
  }

  /** (v39) What a wardrobe's own answers can hold: only the four things the questions ask, each checked loosely. */
  function answersCleanOf(v) {
    if (!v || typeof v !== 'object') return null
    const out = {}
    if (v.profile && typeof v.profile === 'object' && !Array.isArray(v.profile)) out.profile = v.profile
    if (v.caps && (typeof v.caps === 'object' || typeof v.caps === 'string')) out.caps = v.caps
    if (['make', 'find', 'both'].includes(v.way)) out.way = v.way
    if (Array.isArray(v.where) || typeof v.where === 'string') out.where = v.where
    return Object.keys(out).length ? out : null
  }
  /** (v40) A wardrobe's painter: the name of the image model it paints with (one of host.renderers()), or '' for none (an old save, or
   *  "the host's own choice"). Kept on the wardrobe, beside its answers. */
  const painterOf = (v) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : '')
  /** (v40) The renderer a request carries: the wardrobe's own painter, else the person's profile renderer (what an older save
   *  chose in the questions), else null, which the host reads as "whatever is selected in the app". */
  function painterFor(w, profile) {
    return painterOf(w && w.painter) || painterOf(profile && profile.renderer) || null
  }
  /** (v40) A piece that was chosen and described but whose picture never came (credit, an API error, a timeout): kept on the wardrobe
   *  until it is painted or let go, so a retry survives closing Folded. { id, sec, why, whimsy, nevers, piece: the description (type, name,
   *  fam, note, styles, made: { colour, fabric, details, fit }, by?), recolour?: { colour, piece } } (recolour: it was Other colours, so a
   *  retry repeats that repaint). Anything that isn't a described piece is dropped. */
  function unpaintedItem(x) {
    if (!x || typeof x !== 'object' || !x.piece || typeof x.piece !== 'object') return null
    const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
    const desc = (p) => {
      if (!p || typeof p !== 'object') return null
      const type = str(p.type, 24), name = str(p.name, 140)
      if (!type || !name) return null
      const made = {}
      for (const k of ['colour', 'fabric', 'details', 'fit']) { const v = str(p.made && p.made[k], 160); if (v) made[k] = v }
      const out = { type, name, fam: str(p.fam, 24), note: str(p.note, 400), styles: Array.isArray(p.styles) ? p.styles.filter((v) => typeof v === 'string').slice(0, 12).map((v) => v.slice(0, 40)) : [], made }
      if (str(p.by, 40)) out.by = str(p.by, 40)
      return out
    }
    const piece = desc(x.piece)
    if (!piece) return null
    const out = { id: str(x.id, 40) || newId(), sec: str(x.sec, 40), why: str(x.why, 200), whimsy: whimsyOf(x.whimsy), nevers: Array.isArray(x.nevers) ? x.nevers.filter((v) => typeof v === 'string').slice(0, 20).map((v) => v.slice(0, 80)) : [], piece }
    const r = x.recolour
    if (r && typeof r === 'object' && r.colour && typeof r.colour === 'object' && str(r.colour.name, 40)) {
      const from = desc(r.piece)
      if (from) out.recolour = { colour: { name: str(r.colour.name, 40), hex: str(r.colour.hex, 12), fam: str(r.colour.fam, 24) }, piece: from }
    }
    return out
  }
  const unpaintedOf = (v) => (Array.isArray(v) ? v.map(unpaintedItem).filter(Boolean).slice(0, 200) : [])
  /** The answers a wardrobe is read with (v39): the wardrobe's own where it has them, else the person's. */
  function answersOf(entry, w) {
    const out = {}
    for (const k of ['profile', 'caps', 'way', 'where']) if (entry && entry[k] != null) out[k] = entry[k]
    return Object.assign(out, (w && w.answers) || {})
  }
  /** (v39) Kinds of wardrobe a person can make. Only 'everyday' is built; "New fashion trend" (fantasy, sci-fi and so on) will add
   *  entries here with `ready: true`, and the wardrobe menu then offers each as a button that opens the same new-wardrobe flow with
   *  that `trend` (askNewWardrobe({ trend })). Nothing else needs to change: a wardrobe already carries its `trend`. */
  const TRENDS = [{ key: 'everyday', label: 'Everyday', ready: true }]
  /** (v59) who was with her when a wardrobe of hers was made: companion ids, kept for its "Asking:" and its fetches */
  const withOf = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x && x.length <= 80))].slice(0, 12) : [])
  const blankWardrobe = (name = 'Everyday', trend = 'everyday') => ({ id: newId(), name, trend, sections: [{ name: 'Casual', custom: false }], pieces: [], outfits: [] })

  /** Where found pieces may come from, in order, with what each means. */
  const WHERE = [['near', 'Near me', 'Shops in your own country'], ['ships', 'Ships here', 'Anywhere that delivers to you'], ['anywhere', 'Everywhere', 'No limit']]
  const WHERE_START = ['near', 'ships']
  /** Only the choices Folded offers, in its order, and never none (near me and ships here, to start). */
  function whereOf(value) {
    const got = Array.isArray(value) ? value : String(value || '').split(',')
    const out = WHERE.map((w) => w[0]).filter((k) => got.includes(k))
    return out.length ? out : WHERE_START.slice()
  }
  /** A place as Folded keeps and sends it: the country, and its three-letter currency when one is given. Nothing else. */
  function placeOf(value) {
    if (!value || typeof value !== 'object') return null
    const country = String(value.country || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!country) return null
    const currency = String(value.currency || '').trim().toUpperCase()
    return /^[A-Z]{3}$/.test(currency) ? { country, currency } : { country }
  }
  /** Whether a way of fetching goes looking in shops. */
  const finds = (how) => how === 'find' || how === 'both'

  function normalize(data) {
    const out = { version: 2, started: !!(data && data.started), last: (data && data.last) || null, people: {} }
    const place = placeOf(data && data.place)
    if (place) out.place = place
    if (!data || typeof data !== 'object' || !data.people) return out
    for (const [id, p] of Object.entries(data.people)) {
      if (!p) continue
      let wardrobes
      if (Array.isArray(p.wardrobes) && p.wardrobes.length) {
        wardrobes = p.wardrobes.map((w) => migrateExtras({ id: w.id || newId(), name: w.name || 'Everyday', trend: w.trend || 'everyday', look: w.look && typeof w.look === 'object' ? w.look : null, ...(unpaintedOf(w.unpainted).length ? { unpainted: unpaintedOf(w.unpainted) } : {}), ...(painterOf(w.painter) ? { painter: painterOf(w.painter) } : {}), ...(withOf(w.with).length ? { with: withOf(w.with) } : {}), ...(answersCleanOf(w.answers) ? { answers: answersCleanOf(w.answers) } : {}), sections: w.sections && w.sections.length ? w.sections : [{ name: 'Casual', custom: false }], pieces: w.pieces || [], outfits: (w.outfits || []).map(outfitOf), whimsy: whimsyOf(w.whimsy) }))
      } else {
        wardrobes = [migrateExtras({ id: 'w-everyday', name: 'Everyday', trend: 'everyday', sections: p.sections && p.sections.length ? p.sections : [{ name: 'Casual', custom: false }], pieces: p.pieces || [], outfits: (p.outfits || []).map(outfitOf), whimsy: 'plain' })]
      }
      /* v37: "Show more" (underwear & lingerie) was one switch for the person; it is now each section's own. A person who had it on keeps it on in
         the home section of each wardrobe, and the old switch goes. */
      if (p.extrasMore === true) for (const w of wardrobes) { const h = homeOf(w.sections, w.pieces); if (h && h.extrasMore === undefined) h.extrasMore = true }
      const current = wardrobes.some((w) => w.id === p.current) ? p.current : wardrobes[0].id
      out.people[id] = Object.assign({}, p, { decides: p.decides == null ? null : p.decides, current, wardrobes })
      // v34: extras styles live apart from the main ones; an older mixed save is separated here
      if (p.profile && p.profile.styles || p.extrasStyles) {
        const sp = splitStyles(p.profile && p.profile.styles, p.extrasStyles)
        if (p.profile) out.people[id].profile = Object.assign({}, p.profile, { styles: sp.main })
        if (Object.keys(sp.extras).length) out.people[id].extrasStyles = sp.extras; else delete out.people[id].extrasStyles
      }
      delete out.people[id].sections; delete out.people[id].pieces; delete out.people[id].outfits; delete out.people[id].extrasMore
    }
    return out
  }

  /** The saved entry for a person, made if they have none yet. */
  function personEntry(data, person) {
    if (!data.people[person.id]) {
      const w = blankWardrobe()
      data.people[person.id] = { decides: person.kind === 'companion' ? (person.decidesByDefault || 'them') : null, current: w.id, wardrobes: [w] }
    }
    return data.people[person.id]
  }
  const currentWardrobe = (entry) => entry.wardrobes.find((w) => w.id === entry.current) || entry.wardrobes[0]
  /** The next free piece id across everyone's wardrobes. */
  const nextPieceId = (data) => 1 + Math.max(-1, ...Object.values(data.people).flatMap((e) => e.wardrobes.flatMap((w) => w.pieces.map((p) => +p.id || 0))))

  /**
   * A fetch she can stop (v31). Each fetch is given an id (req.fetchId). follow() walks the host's events, and stop()
   * ends it at once: Folded stops waiting (nothing more lands), the host's iterator is told (its return()), and a host
   * with stop() is asked to stop the work behind it (host.md, "Stopping a fetch"). Ending the walk early any other way
   * (the room closed) tells the iterator too, as it always did.
   */
  let FETCHES = 0
  const fetchId = () => `f${Date.now().toString(36)}${(++FETCHES).toString(36)}`
  function follow(host, events, req) {
    const it = events[Symbol.asyncIterator]()
    let stopped = false, halt = null
    const halted = new Promise((ok) => { halt = ok })
    const close = () => { try { const r = it.return && it.return(); if (r && r.catch) r.catch(() => {}) } catch (e) { /* already done */ } }
    return {
      get stopped() { return stopped },
      stop() {
        if (stopped) return
        stopped = true; halt({ done: true, value: undefined }); close()
        if (typeof host.stop === 'function') Promise.resolve().then(() => host.stop(req && req.fetchId)).catch(() => {})
      },
      [Symbol.asyncIterator]() {
        return {
          next: () => stopped ? Promise.resolve({ done: true, value: undefined }) : Promise.race([it.next(), halted]),
          return: () => { close(); return Promise.resolve({ done: true, value: undefined }) },
        }
      },
    }
  }

  /* A host's own colour for a companion (v44, host.md "colour"): one #rrggbb, shown on dark grounds (the questions and the room) and on
     light ones (the wardrobe). The page mixes it in CSS from --tone: a light tint for dark grounds (color-mix with white, --tone-hi is how much
     of the colour is kept) and a deep shade for light grounds (color-mix with black, --tone-lo). The weights start at 55% and 70% and are
     pushed further (paler, darker) only as far as it takes for text to hold 4.5:1 on the worst ground each way, so a pale yellow or a very
     dark navy stays readable. --tone-ink is the letter colour on a face of that colour. Returns null for anything that is not #rrggbb. */
  const TONE_DARK = '#235563', TONE_LIGHT = '#E9ECEF', TONE_BAR = 4.55
  const toneRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const toneLum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  const toneContrast = (a, b) => { const x = toneLum(a), y = toneLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const toneMix = (c, to, w) => c.map((v, i) => v * w + to[i] * (1 - w))
  /* Several companions for one person (v52): the ids that can speak in a person's wardrobe, in the order the host gave them. `companions: [id, ...]`
     on the person; the old single `companion` still works (a list of one) and, when both are given, comes first. Ids that aren't companions
     in `people` (or are repeated) are left out. Always an array; a companion has none. */
  function companionsOf(person, people) {
    if (!person || person.kind === 'companion') return []
    const here = new Set((people || []).filter((x) => x && x.kind === 'companion').map((x) => x.id)), out = []
    const ids = [person.companion].concat(Array.isArray(person.companions) ? person.companions : [])
    for (const id of ids) if (typeof id === 'string' && here.has(id) && !out.includes(id)) out.push(id)
    return out
  }
  /* A person's own photo (v53, host.md "photo"): a data:image/... URL, a blob: URL or an https URL, for display only (a round crop where Folded
     shows their initials). Anything else (http, javascript:, a relative path, a non-string, something huge) is no photo, so the initials stay.
     Folded never sends it anywhere: it isn't in a request, a save or an export. Returns the URL, or ''. */
  function photoOf(person) {
    const u = person && typeof person.photo === 'string' ? person.photo.trim() : ''
    if (!u || u.length > 3000000) return ''
    return /^(data:image\/[a-z0-9.+-]+[;,]|blob:|https:\/\/)/i.test(u) ? u : ''
  }
  function toneFrom(colour) {
    if (typeof colour !== 'string' || !/^#[0-9a-f]{6}$/i.test(colour)) return null
    const c = toneRgb(colour), dark = toneRgb(TONE_DARK), light = toneRgb(TONE_LIGHT), white = [255, 255, 255], black = [0, 0, 0]
    let hi = 55; while (hi > 0 && toneContrast(toneMix(toneMix(c, white, hi / 100), dark, 0.85), dark) < TONE_BAR) hi--      // at .85 opacity (names are shown softened)
    let lo = 70; while (lo > 0 && toneContrast(toneMix(c, black, lo / 100), light) < TONE_BAR) lo--
    return { tone: colour.toLowerCase(), hi: hi + '%', lo: lo + '%', ink: toneContrast(c, [16, 20, 26]) >= toneContrast(c, white) ? '#10141a' : '#ffffff' }
  }

  /* A wrapper for the host that keeps a failed read from becoming a wipe. If load() rejects (or hands back something that isn't a saved
     object), save() is refused for the rest of the session, so what's in memory never overwrites what couldn't be read. A failed save is
     passed on to the listeners (onProblem) with a plain line, and cleared again by the next one that works. One wrapper per host. */
  const READ_FAILED = "Your saved wardrobes couldn't be read, so nothing will be saved over them. Close Folded and try again."
  const guards = new WeakMap()
  function guard(host) {
    if (guards.has(host)) return guards.get(host)
    const st = { blocked: false, problem: '', listeners: [] }
    const tell = (msg) => { st.problem = msg; st.listeners.slice().forEach((f) => { try { f(msg) } catch (e) { /* theirs */ } }) }
    const why = (e) => String((e && e.message) || e || 'unknown reason').replace(/\s+/g, ' ').trim().slice(0, 120)
    const load = async () => {
      let v
      try { v = await host.load() } catch (e) { st.blocked = true; tell(READ_FAILED); throw e }
      if (v == null) return v
      if (typeof v !== 'object' || Array.isArray(v) || !v.people || typeof v.people !== 'object' || Array.isArray(v.people)) { st.blocked = true; tell(READ_FAILED); throw new Error('The saved wardrobes are not in a shape Folded can read.') }
      return v
    }
    const save = async (w) => {
      if (st.blocked) throw new Error(READ_FAILED)
      try { await host.save(w) } catch (e) { tell(`Couldn't save: ${why(e)}. What's here is kept on screen; nothing's lost yet.`); throw e }
      if (st.problem && !st.blocked) tell('')
    }
    const proxy = new Proxy(host, { get: (t, k) => (k === 'load' ? load : k === 'save' ? save : t[k]) })
    const g = { host: proxy, state: st, READ_FAILED, onProblem: (f) => { st.listeners.push(f); if (st.problem) f(st.problem) } }
    guards.set(host, g)
    return g
  }

  window.FoldedStore = { guard, withOf, companionsOf, photoOf, briefOf, SWITCH_STYLES, mensSet, styleGroups, styleWords, styleNamesOf, toneFrom, shadesOf, shadeName, namesOf, NEUTRAL_FAMILY, ownOf, profileFor, PALETTE, STYLE_GROUPS, COMFORT, seven, MAIN, EXTRAS, MAIN_KEYS, EXTRA_KEYS, KIND_KEYS, isExtra, extraOf, kindLabel, kindOf, DEFAULTS, inOutfit, capsOf, extrasOf, EXTRA_STYLE_KIND, splitStyles, stylesFor, metaOf, homeOf, migrateExtras, LEVEL_KEYS, NEED_KEYS, WHIMSY, whimsyOf, tagOf, whimsyFor, STACK_ORDER, outfitOf, normalize, blankWardrobe, answersOf, answersCleanOf, painterOf, painterFor, unpaintedItem, unpaintedOf, TRENDS, personEntry, currentWardrobe, nextPieceId, WHERE, whereOf, placeOf, finds, follow, fetchId }
})()
