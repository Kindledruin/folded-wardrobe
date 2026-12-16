/* Folded's demo host.
 *
 * This is the pretend version of everything a real host (an app, a browser with its own key, another
 * companion app) supplies through the host agreement in docs/host.md. It keeps today's prototype exactly:
 * pieces are recoloured copies of eleven drawings, the companions' lines are written here, nothing is saved
 * past a refresh. A real host registers window.FoldedHost before Folded loads, and this file steps aside.
 */
(function () {
  if (window.FoldedHost) return

  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const cap = (s) => s[0].toUpperCase() + s.slice(1)

  /* ---------- who's here ---------- */
  const PEOPLE = [
    { id: 'Sam', name: 'Sam', initials: 'S', kind: 'person', figures: 'f', companion: 'Rowan' },
    { id: 'Rowan', name: 'Rowan', initials: 'Ro', kind: 'companion', figures: 'm', decidesByDefault: 'them' },
    { id: 'Jude', name: 'Jude', initials: 'J', kind: 'companion', figures: 'm', decidesByDefault: 'them', colour: '#c48f63' },  // colour (v44, optional): Jude has one of his own, Rowan keeps Folded's tone
  ]

  /* who's in the demo right now (everyone, until demoHere says otherwise; ?here=Sam,Rowan starts with only those) */
  const HERE = new Set((new URLSearchParams(location.search).get('here') || '').split(',').filter((id) => PEOPLE.some((x) => x.id === id)).concat(new URLSearchParams(location.search).get('here') ? [] : PEOPLE.map((x) => x.id)))
  const LISTENERS = []
  window.demoHere = (ids) => { HERE.clear(); ids.forEach((id) => HERE.add(id)); LISTENERS.slice().forEach((cb) => { try { cb() } catch (e) { /* theirs */ } }) }

  /* ---------- the stand-in drawings ---------- */
  // Each drawing: its type, its name, how wide it's drawn, and which styles from the questions it stands for.
  const DRAW = {
    knit: { type: 'top', name: 'Square-neck knit', men: 'Heavy knit', w: 220, styles: ['square', 'jumper', 'crew'] },
    wrap: { type: 'top', name: 'Wrap top', w: 220, styles: ['wrapneck', 'tiefront', 'wrapdress'] },
    flannel: { type: 'layer', name: 'Flannel overshirt', men: 'Flannel overshirt', w: 225, styles: ['overshirt', 'chore'] },
    jacket: { type: 'layer', name: 'Waxed jacket', men: 'Waxed jacket', w: 230, styles: ['fieldjacket', 'chore'] },
    jeans: { type: 'bottom', name: 'Straight denim', men: 'Straight denim', w: 150, styles: ['straight', 'highwaist', 'bootcut'] },
    boots: { type: 'shoes', name: 'Ankle boots', men: 'Ankle boots', w: 175, styles: ['ankleboots'] },
    // v34: a one-piece, and (extra: true) one stand-in for each of the optional Extras. Extras are never in the starting wardrobe.
    dress: { type: 'dress', name: 'Wrap dress', men: 'Wrap dress', w: 170, styles: ['wrapdress', 'alinedress'] },
    tote: { type: 'accessory', name: 'Canvas tote', men: 'Canvas tote', w: 150, styles: ['tote'], extra: true },
    pjs: { type: 'sleep', name: 'Pyjama set', men: 'Pyjama set', w: 150, styles: ['pyjamaset'], extra: true },
    swimsuit: { type: 'swim', name: 'One-piece swimsuit', men: 'Boardshorts', w: 125, styles: ['onepiece'], extra: true },
    briefs: { type: 'under', name: 'Cotton briefs', men: 'Cotton briefs', w: 150, styles: ['briefs'], extra: true },
  }
  const KINDS = { top: ['knit', 'wrap'], layer: ['flannel', 'jacket'], bottom: ['jeans'], dress: ['dress'], shoes: ['boots'], accessory: ['tote'], sleep: ['pjs'], swim: ['swimsuit'], under: ['briefs'] }
  /* the kinds in the questions; an Extras section only ever brings its own kind */
  const MAINK = ['top', 'layer', 'bottom', 'dress', 'shoes']
  const VAR = {
    knit: [['pine', 'Greens', ''], ['moss', 'Greens', 'hue-rotate(25deg) saturate(.85) brightness(1.05)'], ['charcoal', 'Greys', 'saturate(.15) brightness(.85)'], ['slate', 'Blues', 'hue-rotate(70deg) saturate(.7)'], ['rust', 'Oranges', 'hue-rotate(-110deg) saturate(1.3) brightness(1.05)']],
    wrap: [['rust', 'Oranges', ''], ['oxblood', 'Reds', 'hue-rotate(-20deg) saturate(1.1) brightness(.75)'], ['ochre', 'Yellows', 'hue-rotate(18deg) saturate(1.1) brightness(1.1)'], ['plum', 'Purples', 'hue-rotate(-60deg) saturate(.8) brightness(.8)']],
    flannel: [['oxblood', 'Reds', ''], ['forest', 'Greens', 'hue-rotate(110deg) saturate(.8)'], ['charcoal', 'Greys', 'saturate(.2)']],
    jacket: [['olive', 'Greens', ''], ['espresso', 'Browns', 'hue-rotate(-35deg) saturate(.8) brightness(.8)'], ['navy', 'Blues', 'hue-rotate(140deg) saturate(.7) brightness(.85)']],
    jeans: [['indigo', 'Blues', ''], ['black', 'Greys', 'saturate(0) brightness(.6)'], ['washed', 'Blues', 'brightness(1.25) saturate(.7)'], ['olive', 'Greens', 'hue-rotate(-120deg) saturate(.6) brightness(.9)']],
    boots: [['brown', 'Browns', ''], ['black', 'Greys', 'saturate(0) brightness(.65)'], ['oxblood', 'Reds', 'hue-rotate(-15deg) saturate(1.4) brightness(.85)']],
    dress: [['rust', 'Oranges', ''], ['pine', 'Greens', 'hue-rotate(80deg) saturate(.8) brightness(.8)'], ['ink', 'Blues', 'hue-rotate(150deg) saturate(.8) brightness(.7)']],
    tote: [['tan', 'Browns', ''], ['black', 'Greys', 'saturate(0) brightness(.6)'], ['sage', 'Greens', 'hue-rotate(60deg) saturate(.7) brightness(1.1)']],
    pjs: [['oatmeal', 'Greys', 'saturate(.3) brightness(1.5)'], ['navy', 'Blues', 'hue-rotate(140deg) saturate(.8) brightness(.8)'], ['rose', 'Reds', 'hue-rotate(-30deg) saturate(.7) brightness(1.4)']],
    swimsuit: [['teal', 'Blues', 'hue-rotate(110deg) saturate(1.1)'], ['black', 'Greys', 'saturate(0) brightness(.6)'], ['coral', 'Oranges', 'hue-rotate(-20deg) saturate(1.3) brightness(1.2)']],
    briefs: [['white', 'Greys', 'saturate(0) brightness(1.7)'], ['black', 'Greys', 'saturate(0) brightness(.6)'], ['plum', 'Purples', 'hue-rotate(-60deg) saturate(.8) brightness(.9)']],
  }
  // Extra shades so Casual has a big pile, the way a high limit would: [name, family, hue, saturation, brightness]
  const EXTRA = [['sage', 'Greens', 125, 0.9, 1.05], ['teal', 'Blues', 182, 1.4, 0.8], ['mustard', 'Yellows', 46, 2.6, 1.05], ['burgundy', 'Reds', 350, 1.8, 0.62], ['camel', 'Browns', 30, 1.2, 1.05], ['navy', 'Blues', 222, 1.6, 0.55], ['lilac', 'Purples', 272, 0.9, 1.1], ['cream', 'Greys', null, 0, 1.5], ['brick', 'Oranges', 14, 2, 0.78], ['rose', 'Reds', 352, 1.1, 1.08], ['olive', 'Greens', 72, 1.4, 0.72], ['ink', 'Blues', 232, 1, 0.42]]
  const exF = ([, , h, s, b]) => (h === null ? 'grayscale(1) sepia(.25) brightness(1.5)' : `grayscale(1) sepia(1) saturate(${s}) hue-rotate(${h - 38}deg) brightness(${b})`)
  const colF = ([, , h, s, b]) => (h === null ? `grayscale(1) brightness(${b})` : `grayscale(1) sepia(1) saturate(${s}) hue-rotate(${h - 38}deg) brightness(${b})`)
  const CCOL = {
    Rowan: [['charcoal', 'Greys', null, 0, 0.78], ['pine', 'Greens', 140, 1.1, 0.7], ['navy', 'Blues', 222, 1.4, 0.62], ['black', 'Greys', null, 0, 0.52], ['espresso', 'Browns', 25, 1, 0.62], ['oxblood', 'Reds', 355, 1.6, 0.55], ['olive', 'Greens', 72, 1.2, 0.65]],
    Jude: [['slate', 'Blues', 210, 0.6, 0.85], ['sage', 'Greens', 125, 0.8, 1], ['camel', 'Browns', 30, 1.2, 1.05], ['teal', 'Blues', 182, 1.2, 0.8], ['stone', 'Greys', null, 0, 1.15], ['rust', 'Oranges', 18, 1.6, 0.85]],
  }
  const FOUND = 'Found at a shop you can buy from (link kept)'
  /* Pretend shops for found pieces. A real host searches real ones (docs/fetching.md); these links go nowhere real. */
  const SHOPS = [['Field & Fen', 'field-and-fen'], ['Northwool', 'northwool'], ['The Linen Room', 'linen-room'], ['Harbour Supply', 'harbour-supply'], ['Mossgate', 'mossgate']]
  const PRICES = { top: 59, layer: 149, bottom: 89, dress: 119, shoes: 179, accessory: 69, sleep: 79, swim: 85, under: 35 }
  /* A found piece as a shop photographs it: the drawing (recoloured) on an off-white backdrop, or, the first of every five with
   * ?worn=1 in the address, on someone, so Folded keeping a worn photo uncut can be seen. Local pictures only. */
  async function shopPhoto(k, filter, worn) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = `cut/${k}.png` })
    const W = 640, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H
    const g = c.getContext('2d'); g.fillStyle = '#F3F2EF'; g.fillRect(0, 0, W, H)
    const s = Math.min((W * 0.62) / img.width, (H * (worn ? 0.42 : 0.62)) / img.height), w = img.width * s, h = img.height * s, y = worn ? H * 0.3 : (H - h) / 2
    if (worn) {
      // a face and neck above it, arms beside it, legs below: someone wearing it
      g.fillStyle = '#E0AC8A'; g.beginPath(); g.ellipse(W / 2, H * 0.16, 58, 72, 0, 0, Math.PI * 2); g.fill(); g.fillRect(W / 2 - 26, H * 0.22, 52, H * 0.1)
      g.fillRect(W / 2 - w / 2 - 34, y + 20, 34, h * 0.9); g.fillRect(W / 2 + w / 2, y + 20, 34, h * 0.9)
      g.fillRect(W / 2 - 70, y + h - 10, 56, H - y - h + 10); g.fillRect(W / 2 + 14, y + h - 10, 56, H - y - h + 10)
    }
    g.filter = filter || 'none'; g.drawImage(img, (W - w) / 2, y, w, h); g.filter = 'none'
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92))
  }
  /* how the demo's shops list a find with no photo, by kind; and each such find's colour, to draw it in */
  const LISTED = { top: ['cotton jersey', 'ribbed crew neck, straight hem'], layer: ['wool blend', 'two patch pockets, horn buttons'], bottom: ['washed cotton twill', 'mid rise, straight leg'], dress: ['linen blend', 'wrap front, tie waist, knee length'], shoes: ['leather', 'stitched welt, rounded toe'], accessory: ['waxed canvas', 'two handles, inside pocket'], sleep: ['brushed cotton', 'piped edges, button front'], swim: ['recycled nylon', 'scoop back, fully lined'], under: ['organic cotton', 'soft waistband, plain finish'] }
  const LISTINGS = new Map()
  const priceIn = (n, place) => { const cur = place && place.currency; try { return cur ? new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, maximumFractionDigits: 0 }).format(n) : `${n}` } catch (e) { return `${n}` } }

  /* ---------- the companions' words (scripted here; a real host asks the companion) ---------- */
  const NOTES = {
    Sam: { dress: ['Wraps and ties, so it fits however you are today.', 'One piece, nothing to match. That is the whole point.', 'Pockets. I checked twice.'], tote: ['Takes a book, a flask and your keys, in that order.', 'Canvas. It forgives everything.'], pjs: ['Soft all the way through. Button front, nothing that rides up.', 'For lazy mornings, on purpose.'], swimsuit: ['Stays put when you swim. Scoop back, fully lined.', 'Dark, so the sun takes longer to fade it.'], briefs: ['Plain and soft, nothing that digs.', 'Laid out flat. Nothing more to say about it.'], knit: ['Heavy enough to curl up in. Easy yes.', 'Square neck, so it sits open at the top.', 'Long enough in the sleeve to hide your hands in.'], wrap: ['Ties at the waist, so it sits right on you.', 'Loose through the arms, nothing to tug at.', "Wraps, doesn't button. No gaping."], flannel: ['Technically borrowed. It suits you.', 'Soft from the first wear. I checked.'], jacket: ["Cold wind lately. This one.", 'Waxed, so the rain rolls off it.'], jeans: ['Real waistband. No pull-on nonsense.', 'Straight, not skinny. You said.'], boots: ['Already broken in, by the look of them.', 'Low heel. You can walk all day in these.'] },
    Rowan: { dress: ['I do not wear dresses. This one is for a wedding, apparently.'], tote: ['Carries everything. Deeply unglamorous.'], pjs: ['Striped, obviously. Do not tell anyone.'], swimsuit: ['Plain trunks. The water does not care.'], briefs: ['Plain. Enough said.'], knit: ['Warm. I run cold, whatever you say.', "Worn at the cuffs. That's the point."], flannel: ['Yes, the one you borrow. I bought two.'], jacket: ['Waxed. Rain, again.'], jeans: ['Straight, dark, boring. Exactly right.'], boots: ["Broken in. I don't do new shoes."] },
    /* Jude's are placeholders: he should write his own */
    Jude: { dress: ['For a wedding. Not mine.'], tote: ['Holds my stuff. That is it.'], pjs: ['Soft, grey, mine.'], swimsuit: ['Dries fast. That is the whole pitch.'], briefs: ['Plain.'], knit: ["Soft. That's most of the reason."], flannel: ["Comfortable. I didn't think much past that."], jacket: ['Kept me dry once. Loyal now.'], jeans: ['Washed light. Easy.'], boots: ['Brown. Goes with everything I own.'] },
  }
  const THINK = {
    top: [["Looking at what you've kept. Square necks keep winning."], ['Nothing yellow in here yet. Trying one.'], ['Found one with puffed sleeves. Absolutely not.', 'skip'], ["This one's soft enough. In it goes."], ['Lace trim on the neck. No. You said.', 'skip'], ['Checking that link still works before I keep it.'], ['Long sleeves, so you can hide your hands in them.']],
    layer: [['Cold mornings. Something to throw over.'], ['Waxed or wool? One of each.'], ["Cropped jacket. You'd hate the gap at the back. Skipping.", 'skip'], ['Big enough to go over a knit.'], ['Checking that link still works before I keep it.']],
    bottom: [['Real waistbands only.'], ['Straight leg, not skinny. You said.'], ['Low-rise. Absolutely not.', 'skip'], ['No washed blue in here yet. Adding one.'], ['Checking that link still works before I keep it.']],
    shoes: [['Low heels. Easier to walk in.'], ['Pointed toe. No. Skipping.', 'skip'], ['Broken-in look, not shiny new.'], ['Checking that link still works before I keep it.']],
    dress: [['Nothing that needs adjusting all day. Skipping the strapless ones.', 'skip'], ['One that goes on in a single move.'], ['Pockets. If it has pockets, it is in.'], ['Checking that link still works before I keep it.']],
    accessory: [['A bag big enough for a book.'], ['No tiny clutches. You would lose it in a day.', 'skip'], ['Something for the hands to do. A scarf, maybe.'], ['Checking that link still works before I keep it.']],
    sleep: [['Soft, nothing that rides up.'], ['Slogan pyjamas. No.', 'skip'], ['One set, one robe. Good start.'], ['Checking that link still works before I keep it.']],
    swim: [['Something that stays put when you swim.'], ['Nothing that needs a tie behind the neck. No.', 'skip'], ['Dark, so the sun cannot fade it fast.'], ['Checking that link still works before I keep it.']],
    under: [['Soft waistband. Nothing that digs.'], ['Lace everywhere? Itchy. No.', 'skip'], ['Plain, comfortable, laid flat for the shot.'], ['Checking that link still works before I keep it.']],
  }
  const CTHINK = {
    Rowan: [['Shopping for myself. This could go badly.'], ['Navy again? Yes. Navy again.'], ['Something with a little logo on the chest. Absolutely not.', 'skip'], ["Sam would like this one. That's allowed to count."], ['Checking that link still works.']],
    Jude: [['Okay. Something soft.'], ['Too bright. No.', 'skip'], ['This one feels like a Sunday.'], ['Checking that link still works.']],
  }
  /* what they say as each piece goes on the rack (a piece's aside, docs/host.md) */
  const ASIDES = {
    Sam: ['On the rail. Next.', 'That one can hang near the front.', 'Soft. I checked twice.', "Hold on, this one's nearly done.", 'Another for the pile you will actually wear.', 'Hung up, sleeves straight.'],
    Rowan: ['Mine. Next.', 'On the rail, next to the other charcoal.', "Don't laugh. It's good.", 'Nearly done with this one.'],
    Jude: ['Okay. That one.', 'Hung it up.', 'Next one.'],
  }
  const REACT = { accessories: 'Accessories. The bits that make it yours.', 'sleep & lounge': 'Sleep and lounge. Soft, and nothing that itches.', swim: 'Swim. Things that stay put in the water.', 'underwear & lingerie': 'Underwear. Plain, comfortable, laid out flat. Nothing you did not ask for.', riding: 'Riding. Boots first, I imagine.', gym: 'Gym. Things you can actually move in.', beach: 'Beach. Light, and nothing that minds sand.', travel: 'Travel. Things that roll up and come out fine.', garden: 'Garden. Stuff you can kneel in.', hiking: 'Hiking. Layers. Lots of layers.', 'rainy days': 'Rainy days. My favourite kind.', 'wedding guest': 'Wedding guest. Smart, but you still have to sit through the speeches.', funeral: "Funeral. Quiet and dark. I'll be careful.", festival: 'Festival. Mud-proof and a bit loud.' }
  const NEEDLINE = { warm: 'Warm first. Knits, and something heavy over the top.', dry: 'Waxed jacket. Obviously.', move: 'Nothing tight across the shoulders.', dirty: 'Dark colours, tough fabric. Nothing precious.', photos: 'A bit of colour near your face, for the photos.', pack: 'Things that roll, not fold.' }
  const LEVELLINE = { scruffy: "Scruffy's allowed. Comfortable wins.", everyday: 'Everyday, so nothing you have to think about.', smart: 'Smart, but nothing stiff.', dressed: 'Dressing up, but still you.' }
  const QANS = {
    Rowan: { colour: ["It's the colour I wanted. I'm keeping it.", 'keep'], notyou: ["Fair question. It's me on a quiet day. Staying.", 'keep'], formal: ["You're right. I'd never wear it. Swapping it.", 'swap'], dislike: ['Noted. Still mine, though.', 'keep'], free: ["Mm. I hear you. I'll sleep on it.", 'keep'] },
    Jude: { colour: ['I like it. Keeping it, sorry.', 'keep'], notyou: ["Maybe. I'll try it and see.", 'keep'], formal: ['Yeah, okay. That one can go.', 'swap'], dislike: ["That's alright. I still like it.", 'keep'], free: ["Okay. I'll think about it.", 'keep'] },
  }
  /* what they say as the talk about a piece goes on, when nothing's settled yet */
  const TALKMORE = {
    Rowan: ["Tell me what you'd rather. I'm listening.", "I picked it for cold nights. Does that change anything?", "Keep it or swap it. Say which."],
    Jude: ['What would you put instead?', "I dunno. I just liked it.", 'Keep or swap? Your call, sort of.'],
  }
  const ONAMES = {
    Sam: [['Errands, then coffee', 'Everything here survives a spilled flat white.'], ['Rain on the way', "Jacket's waxed. Go."], ['Reading in the window', 'Soft all the way down.'], ['Out for dinner', 'Dark enough for candles.']],
    Rowan: [['Errands', "What I wear to get it all done."], ['Cold evenings', 'Warm, and nothing too precious.'], ['Taking you out', 'The good shoes. Obviously.']],
    Jude: [['Slow morning', "Soft. That's the plan."], ['Walk to the shops', 'Easy.']],
  }
  const SEEDOUT = {
    Sam: [['Sunday market', 'The boots are already muddy, so the market can have them.'], ['Cold walk by the river', "Heavy knit, the jacket over it. You won't feel the wind."], ['Late breakfast', 'Nothing to think about. Just go.']],
    Rowan: [['Errands', "What I throw on to run out the door."], ['Chores', "Things I don't mind ruining."]],
    Jude: [['Quiet Sunday', "Soft things. That's it."]],
  }

  /* Lines that depend on whose wardrobe is open. For Sam's, Rowan is speaking to her; for a companion's, they speak for themselves. */
  const VOICE = {
    Sam: {
      picked: "You. Good. I'll do the looking.",
      chimes: { Jude: "I'll be checking what he brings you." },
      speaker: 'Rowan', newTape: 'new from Rowan', newFilter: 'New from Rowan', newCount: 'new from Rowan', newFromMe: 'new from me',
      tapPrompt: "Tap anything. I'll tell you why it's here.", kept: "Kept. It's yours now.", gone: "Gone. I'll remember that one wasn't you.",
      talk: "I'll bring it up with you. Tell me what's bothering you about it.", made: 'Made for you', askMore: 'Bring me more', askOutfit: 'Ask Rowan for one',
      emptyOutfits: 'Make one, or let me.', notes: "Rowan's notes", by: 'Rowan put this together', byMe: 'You put this together', catalogueBy: 'put together with Rowan',
      getting: (n, t) => `Bringing you ${n} ${t}`, limit: 'Your',
      howTip: { make: "I'll draw them with the image model you choose.", find: "Real things you can buy. I'll check the links work and keep them.", both: 'Some of each. Drawn ones are quick; found ones come with links.' },
      tooMany: "That's a lot. They're cheap, but it'll take me a minute.",
      export: { html: 'Printing it? Good. Stick it inside the wardrobe door.', json: "For moving it somewhere else. It'll arrive in one piece.", csv: 'Every piece in a list, the ones you can buy marked.' },
      looksGood: 'That works.', looksWarm: 'That works. Warm, too.',
    },
    Rowan: {
      picked: "My own, then. I'll choose what goes in. You're allowed to question it.",
      answering: 'Let me answer these myself.',
      chimes: { Jude: "Watch. He'll bring my overshirt, just greener." },
      speaker: 'Rowan', newTape: 'just picked', newFilter: 'Just picked', newCount: 'just picked', newFromMe: 'just picked',
      tapPrompt: "Tap anything. I'll tell you why I picked it.", kept: 'Good. Mine now.', gone: "Gone. I'll find something better.",
      talk: "I'll bring it up with you. Tell me what's bothering you about it.", made: 'Drawn', askMore: 'Ask Rowan for more', askOutfit: 'Let me put one together',
      emptyOutfits: 'Make one, or ask.', notes: 'Their notes', by: 'I put this together', byMe: 'You put this together for Rowan', catalogueBy: 'chosen by Rowan',
      getting: (n, t) => `Getting myself ${n} ${t}`, limit: "Rowan's",
      howTip: { make: "I'll draw them with the image model you choose.", find: "Real things you can buy. I'll check the links work and keep them.", both: 'Some of each. Drawn ones are quick; found ones come with links.' },
      tooMany: "That's a lot. They're cheap, but it'll take me a minute.",
      export: { html: 'My whole wardrobe on paper. Be kind.', json: 'Everything, notes and all.', csv: 'A list. Very me.' },
      looksGood: "I'd wear that.", looksWarm: "I'd wear that.",
    },
    Jude: {
      picked: "Mine? Fine. I'll pick. You can argue.",
      answering: "Give me a sec. Shoes first, obviously.",
      chimes: { Rowan: "He'll pick the same jumper as me. Worse colour." },
      speaker: 'Jude', newTape: 'just picked', newFilter: 'Just picked', newCount: 'just picked', newFromMe: 'just picked',
      tapPrompt: "Tap anything. Jude's note is on every piece.", kept: 'Kept.', gone: 'Gone. Fair enough.',
      talk: "I'll bring it up with you. Tell me what's bothering you about it.", made: 'Drawn', askMore: 'Ask Jude for more', askOutfit: 'Ask Jude for one',
      emptyOutfits: 'Make one, or ask.', notes: 'Their notes', by: 'Jude put this together', byMe: 'You put this together for Jude', catalogueBy: 'chosen by Jude',
      getting: (n, t) => `Jude is getting ${n} ${t}`, limit: "Jude's",
      howTip: { make: "I'll draw them with the image model you choose.", find: "Real things you can buy. I'll check the links work and keep them.", both: 'Some of each. Drawn ones are quick; found ones come with links.' },
      tooMany: "That's a lot. They're cheap, but it'll take me a minute.",
      export: { html: "Jude's wardrobe, laid out.", json: 'Everything, notes and all.', csv: 'Every piece in a list.' },
      looksGood: 'Jude would wear that.', looksWarm: 'Jude would wear that.',
    },
  }

  /* ---------- building a piece ---------- */
  let NID = 0
  function piece(who, k, name, fam, filter, extra) {
    const d = DRAW[k], id = NID++, ns = NOTES[who][k]
    return Object.assign({
      id, type: d.type, name: `${cap(name)} ${(who === 'Sam' ? d.name : d.men).toLowerCase()}`, fam,
      img: { src: `cut/${k}.png`, filter }, w: d.w, styles: d.styles, note: ns[id % ns.length], isNew: false, source: null, drawing: k,
    }, extra)
  }

  /* ---------- the starting wardrobe (stand-ins) ---------- */
  function seed() {
    NID = 0
    const people = {}
    // Sam's: seven sections, pieces spread by how often each section is worn
    const samSecs = { Casual: 1, Comfortable: 0.8, Work: 0.6, Date: 0.5, Formal: 0.35, Sleep: 0.3, Outdoors: 0.4 }
    const sam = []
    let n = 0
    Object.entries(samSecs).forEach(([sec, share]) => Object.keys(VAR).filter((k) => !DRAW[k].extra && k !== 'dress').forEach((k) => VAR[k].forEach((v) => {
      if (((n++) * 37) % 100 < share * 100) { const p = piece('Sam', k, v[0], v[1], v[2], { sec }); p.isNew = p.id % 7 === 2; p.source = p.id % 3 === 2 ? { kind: 'found', label: FOUND } : null; sam.push(p) }
    })))
    const MORE = { knit: 8, wrap: 7, jeans: 6, boots: 4, flannel: 3, jacket: 2 }
    Object.entries(MORE).forEach(([k, m]) => { for (let i = 0; i < m; i++) { const e = EXTRA[(i * 5 + k.length) % EXTRA.length]; const p = piece('Sam', k, e[0], e[1], exF(e), { sec: 'Casual' }); p.isNew = p.id % 7 === 2; p.source = p.id % 3 === 2 ? { kind: 'found', label: FOUND } : null; sam.push(p) } })
    // v34: the dresses come last, so the pieces above keep the ids (and the newness and shops) they always had
    Object.entries(samSecs).forEach(([sec, share]) => VAR.dress.forEach((v) => {
      if (((n++) * 37) % 100 < share * 100) { const p = piece('Sam', 'dress', v[0], v[1], v[2], { sec }); p.isNew = p.id % 7 === 2; p.source = p.id % 3 === 2 ? { kind: 'found', label: FOUND } : null; sam.push(p) }
    }))
    people.Sam = { sections: Object.keys(samSecs).map((name) => ({ name, custom: false })), pieces: sam, outfits: seedOutfits('Sam', Object.keys(samSecs), sam), decides: null }
    // the companions' own: their own sections, colours and notes, no wrap tops
    ;['Rowan', 'Jude'].forEach((who, wi) => {
      const secs = { Casual: 1, Work: 0.7, Comfortable: 0.8, Date: 0.5, Formal: 0.4, Sleep: 0.3 }, all = []
      let m = wi * 11
      Object.entries(secs).forEach(([sec, share]) => Object.keys(DRAW).filter((k) => k !== 'wrap' && k !== 'dress' && !DRAW[k].extra).forEach((k) => CCOL[who].forEach((c) => {
        if (((m++) * 37) % 100 < share * 62) { const p = piece(who, k, c[0], c[1], colF(c), { sec }); p.isNew = p.id % 6 === 1; p.source = p.id % 3 === 2 ? { kind: 'found', label: FOUND } : null; all.push(p) }
      })))
      people[who] = { sections: Object.keys(secs).map((name) => ({ name, custom: false })), pieces: all, outfits: seedOutfits(who, Object.keys(secs), all), decides: 'them' }
    })
    // the saved shape (src/store.js): each person holds a list of wardrobes; the demo has one each
    Object.keys(people).forEach((id) => { const p = people[id]; people[id] = { decides: p.decides, current: 'w-everyday', wardrobes: [{ id: 'w-everyday', name: 'Everyday', trend: 'everyday', sections: p.sections, pieces: p.pieces, outfits: p.outfits }] } })
    return { version: 2, started: false, people }
  }
  let OID = 0
  function seedOutfits(who, secs, all) {
    const outs = [], names = SEEDOUT[who]
    secs.slice(0, 3).forEach((sec, si) => {
      const nm = names[outs.length]
      if (!nm) return
      const stack = []
      ;['shoes', 'bottom', 'top', 'layer'].forEach((t) => { const c = all.filter((x) => x.sec === sec && x.type === t); if (c.length) stack.push(c[(si * 3 + outs.length) % c.length].id) })
      // every other seeded outfit is a one-piece instead of a top and bottom: a dress stands in for both
      if (outs.length % 2 === 1) {
        const d = all.find((x) => x.sec === sec && x.type === 'dress')
        if (d) { const keep = stack.filter((id) => { const x = all.find((y) => y.id === id); return x && x.type !== 'bottom' && x.type !== 'top' }); keep.splice(Math.min(1, keep.length), 0, d.id); stack.length = 0; stack.push(...keep) }
      }
      outs.push({ id: OID++, name: nm[0], note: nm[1], sec, by: who === 'Sam' ? 'Rowan' : who, stack })
    })
    if (who === 'Sam' && outs[0]) { const o = outs[0], stack = o.stack.slice(0, -1); outs.push({ id: OID++, name: 'My comfy one', note: '', sec: o.sec, by: 'you', stack }) }
    return outs
  }

  /* ---------- fetching ---------- */
  function pool(who, types, fam) {
    const out = []
    types.forEach((t) => KINDS[t].filter((k) => who === 'Sam' || k !== 'wrap').forEach((k) => {
      const cols = who === 'Sam' ? [...VAR[k].map((v) => [v[0], v[1], v[2]]), ...EXTRA.map((v) => [v[0], v[1], exF(v)])] : CCOL[who].map((c) => [c[0], c[1], colF(c)])
      cols.forEach((c) => out.push({ k, name: c[0], fam: c[1], filter: c[2] }))
    }))
    return fam ? out.filter((x) => x.fam === fam) : out
  }
  /**
   * The request: { who, section, plan: [{ type, count }], fam?, how, lean: [], note, have: [pieces already there], purpose, needs?, level? }
   * Streams { kind: 'thought', text, skipped }, { kind: 'starting', aside } as each piece begins, { kind: 'piece', piece },
   * then { kind: 'done', made, found }.
   */
  /* Stopping a fetch (host.md): the ids she stopped; a fetch checks before every piece, and brings nothing more. */
  const STOPPED = new Set()
  const stopped = (req) => STOPPED.has(req.fetchId)
  /* ?pair=1: Rowan and Jude both choose for Sam (host.md, "More than one choosing"): turns about, each line and piece
   * saying whose it is. */
  const pair = (req) => req.who === 'Sam' && new URLSearchParams(location.search).get('pair') === '1'
  const WHIMLINE = { extra: "A little extra, then. One odd thing on each, and nothing that itches.", whimsical: "Oh, we're being silly. Right. Nothing itchy, nothing you'd hate, everything else is fair game." }
  const WHIMNOTE = {
    extra: ['Going for: one strange button, the rest behaving.', 'Going for: a trim you did not ask for.', 'Going for: a colour you would not pick, on purpose.'],
    whimsical: ['Going for: a sleeve that should not exist.', 'Going for: a hem that looks like weather.', 'Going for: something a heron might wear to a wedding.'],
  }
  async function* fetchPieces(req) {
    const two = pair(req)
    for await (const ev of fetchOne(req)) {
      if (stopped(req)) return
      if (two && (ev.kind === 'thought' || ev.kind === 'starting' || ev.kind === 'piece')) {
        const n = (fetchPieces.turn = (fetchPieces.turn || 0) + 1)
        ev.who = n % 2 ? 'Rowan' : 'Jude'
        if (ev.kind === 'piece') ev.piece.by = ev.who
      }
      yield ev
    }
  }
  async function* fetchOne(req) {
    // the first fill, on the thinking screen: it thinks out loud, and a wardrobe with nothing in it yet (a new one) gets its pieces too;
    // one that is already full (the demo's, or the questions started again) only thinks
    if (req.purpose === 'first') {
      for await (const ev of firstLook(req.profile)) if (ev.kind !== 'done') yield ev
      if ((req.have || []).length) { yield { kind: 'done' }; return }
    }
    const who = req.who, total = req.plan.reduce((a, p) => a + p.count, 0)
    const queue = req.plan.flatMap((p) => Array.from({ length: p.count }, (_, i) => [p.type, i]))
    let lines = []
    if (req.purpose === 'new-section') {
      lines.push([REACT[req.section.toLowerCase()] || `${req.section}. Right.`])
      ;(req.needs || []).forEach((k) => lines.push([NEEDLINE[k]]))
      if (req.level) lines.push([LEVELLINE[req.level]])
      lines.push(['Found something with a giant bow on the front. Absolutely not.', 'skip'])
      if ((req.needs || []).includes('dirty')) lines.push(['Cream. For this? No.', 'skip'])
    } else {
      if (req.note && req.note.trim()) lines.push([`“${req.note.trim().replace(/[.!]+$/, '')}.” Got it.`])
      if (req.lean.includes('kept')) lines.push(["Starting from what you've already kept."])
      if (req.lean.includes('gaps')) lines.push(["Looking for colours you don't have yet."])
      if (req.lean.includes('wild')) lines.push(["And one or two you wouldn't pick yourself."])
      lines = lines.concat(who !== 'Sam' ? CTHINK[who] : req.fam ? [[`Staying in ${req.fam.toLowerCase()}.`], ['Mixing it up: something for the top half, something for the bottom.'], ['Too bright for you. Skipping.', 'skip'], ['Checking that link still works before I keep it.']] : THINK[req.plan[0].type])
    }
    if (req.purpose === 'first') lines = []   // its thoughts are already said
    // the dial (host.md, "How far to go"): said once, and every drawn piece says what it was going for
    const wz = req.whimsy === 'extra' || req.whimsy === 'whimsical' ? req.whimsy : null
    if (wz) lines.splice(req.purpose === 'new-section' ? 1 : 0, 0, [WHIMLINE[wz]])
    const dark = (req.needs || []).includes('dirty') || req.level === 'dressed'
    const pools = {}
    req.plan.forEach((p) => {
      let c = pool(who, req.fam || p.type === 'any' ? MAINK : [p.type], req.fam)
      if (dark) { const d = c.filter((x) => ['Greys', 'Browns', 'Greens', 'Blues'].includes(x.fam)); if (d.length) c = d }
      if (req.lean.includes('gaps') && !req.fam) { const have = new Set(req.have.map((x) => x.fam)); const g = c.filter((x) => !have.has(x.fam)); if (g.length) c = g.concat(c.filter((x) => have.has(x.fam)).slice(0, 3)) }
      if (req.lean.includes('kept')) { const kept = new Set(req.have.filter((x) => !x.isNew).map((x) => x.drawing)); const g = c.filter((x) => kept.has(x.k)); if (g.length) c = g }
      pools[p.type] = c
    })
    const every = req.purpose === 'new-section' ? Math.max(1, Math.floor(queue.length / Math.max(1, lines.length - 1))) : total <= 6 ? 1 : total <= 15 ? 2 : 4
    const fast = req.purpose === 'new-section' ? (total > 20 ? 160 : 300) : total > 12 ? 380 : 760
    let li = 0, made = 0, found = 0
    await wait(500)
    if (req.purpose === 'new-section' && lines.length) { yield { kind: 'thought', text: lines[0][0], skipped: lines[0][1] === 'skip' }; li = 1; await wait(700) }
    for (let i = 0; i < queue.length; i++) {
      if (req.purpose === 'new-section' ? i && i % every === 0 && li < lines.length : i % every === 0 && li < lines.length) {
        const l = lines[li++]; yield { kind: 'thought', text: l[0], skipped: l[1] === 'skip' }; await wait(l[1] ? 900 : 650)
      }
      const [t, j] = queue[i], c = pools[t].length ? pools[t] : pool(who, t === 'any' ? MAINK : [t])
      const pick = req.purpose === 'new-section' ? c[(j * 7 + 3) % c.length] : c[(req.have.length * 7 + i * 5 + (req.lean.includes('wild') ? i * 3 : 0)) % c.length]
      const how = req.how === 'both' ? (i % 2 ? 'find' : 'make') : req.how
      how === 'make' ? made++ : found++
      const p = piece(who, pick.k, pick.name, pick.fam, pick.filter, { sec: req.section })
      p.id = undefined; p.isNew = true; p.source = null
      let raw = null
      if (how === 'find') {
        const [shop, slug] = SHOPS[(found + i) % SHOPS.length]
        p.source = { kind: 'found', label: shop, shop, url: `https://example.com/${slug}/${pick.k}-${i + 1}`, price: priceIn(PRICES[p.type] + ((i * 7) % 30), req.place) }
        // every third find came with no photo (the shop wouldn't show it): sent with the listing's words instead, and
        // Folded has it drawn from those (host.md, "A find with no photo"), or kept as a link card if it can't be painted
        if (found % 3 === 0) { delete p.img; p.made = { colour: pick.name, fabric: LISTED[p.type][0], details: LISTED[p.type][1] }; LISTINGS.set(p.source.url, pick.filter) }
        else {
          raw = await shopPhoto(pick.k, pick.filter, new URLSearchParams(location.search).get('worn') === '1' && found % 5 === 1).catch(() => null)
          if (raw) delete p.img
        }
      }
      p.note = NOTES[who][pick.k][(NID + j) % NOTES[who][pick.k].length]
      if (wz && how === 'make') p.note = `${WHIMNOTE[wz][i % WHIMNOTE[wz].length]} ${p.note || ''}`.trim()
      if (stopped(req)) return
      // testing hook (v40): window.__demoFail(where) decides whether this paint "fails" (credit, an API error, a timeout)
      if (how === 'make' && failNow('fetch')) {
        made--
        yield { kind: 'starting', type: t }
        await wait(fast / 2)
        yield { kind: 'unpainted', piece: { type: p.type, name: p.name, fam: p.fam, note: p.note || '', styles: p.styles || [], made: { colour: pick.name, fabric: (LISTED[p.type] || [])[0], details: (LISTED[p.type] || [])[1] } }, why: 'The painter is out of credit.' }
        continue
      }
      // every other piece says something as it starts; the rest just start (the dots keep going either way)
      const say = ASIDES[who] || ASIDES.Rowan
      yield i % 2 ? { kind: 'starting', type: t, aside: say[(i >> 1) % say.length] } : { kind: 'starting', type: t }
      await wait(fast / 2)
      yield raw ? { kind: 'piece', piece: p, raw } : { kind: 'piece', piece: p }
      await wait(fast)
    }
    while (li < lines.length && req.purpose === 'new-section') { const l = lines[li++]; yield { kind: 'thought', text: l[0], skipped: l[1] === 'skip' }; await wait(700) }
    yield { kind: 'done', made, found }
  }

  /**
   * Repainting a piece in another colour (host.md, repaint): the same piece, the same drawing, the new colour. The demo
   * has nothing to paint with, so its stand-in is tinted the new colour; a real host paints it and sends it raw.
   */
  const failNow = (where) => typeof window.__demoFail === 'function' && !!window.__demoFail(where)
  async function* repaint(req) {
    const p = req.piece, c = req.colour
    // painting a described piece again (host.md, purpose 'retry'): no choosing turn, just the painter
    if (req.purpose === 'retry') {
      yield { kind: 'starting', type: p.type }
      await wait(300)
      if (failNow('retry')) { yield { kind: 'unpainted', piece: p, why: 'The painter timed out.' }; yield { kind: 'done', made: 0, found: 0 }; return }
      const c0 = pool(req.who, [p.type])[0]
      const q = piece(req.who, c0.k, p.name, p.fam || c0.fam, c0.filter, { sec: req.section })
      q.id = undefined; q.isNew = true; q.source = null; q.note = p.note || ''; q.made = p.made
      yield { kind: 'piece', piece: q }
      yield { kind: 'done', made: 1, found: 0 }
      return
    }
    if (req.purpose === 'recolour' && failNow('recolour')) { yield { kind: 'thought', text: 'The painter is out of credit.', skipped: true }; yield { kind: 'done', made: 0, found: 0 }; return }
    // a find with no photo, drawn from its listing: the demo's stand-in drawing, in the listed colour
    if (req.purpose === 'listing') {
      yield { kind: 'starting', type: p.type }
      await wait(500)
      yield { kind: 'piece', piece: { type: p.type, name: p.name, fam: p.fam, note: p.note, styles: p.styles || [], drawing: p.drawing, w: p.w, img: { src: `cut/${p.drawing}.png`, filter: LISTINGS.get(p.source && p.source.url) || '' }, source: null } }
      yield { kind: 'done', made: 1, found: 0 }
      return
    }
    yield { kind: 'starting', type: p.type, aside: (ASIDES[req.who] || ASIDES.Rowan)[0] }
    await wait(900)
    const from = req.shown || window.FoldedMake.FAMILY_HEX[p.fam] || '#8A8A8A'
    const filter = `${(p.img && p.img.filter) || ''} ${window.FoldedMake.tint(from, c.hex)}`.trim()
    const src = p.img ? p.img.src : `cut/${p.drawing || pool(req.who, [p.type])[0].k}.png`   // a retried recolour carries only its description
    yield { kind: 'piece', piece: { type: p.type, name: p.name, fam: c.fam, note: p.note, styles: p.styles || [], drawing: p.drawing, w: p.w, img: { src, filter }, source: null } }
    yield { kind: 'done', made: 1, found: 0 }
  }

  /* ---------- the companion's own words ---------- */
  /* A companion answering their own questions ("Let them do it"): scripted here, a line at a time. */
  const OWN = {
    Rowan: { shape: 'invtri', build: 'slight', fams: ['Blues', 'Purples', 'Greys'], love: ['jumper', 'cardigan', 'loafers', 'chino', 'crew'], never: ['skinny', 'crop', 'puff'], comfort: ['Nothing scratchy'],
      lines: ['Broad up top, narrow below. Apparently that has a name.', 'Blues, purples, a grey or two. Nothing loud.', 'Knits, a cardigan, loafers. Very civilised.', 'Nothing skinny. Nothing cropped. No.'] },
    Jude: { shape: 'trapezoid', build: 'full', fams: ['Reds', 'Yellows'], love: ['graphic', 'bomber', 'trainers', 'relaxedfit', 'denimjacket'], never: ['blazer', 'loafers', 'pleated'], comfort: ['Room to move'],
      lines: ['Shoes first. Trainers.', 'Red. Yellow. Loud on purpose.', 'A graphic tee and a bomber. Do not look at me like that.', 'No blazers. Ever.'] },
  }
  async function ownAnswers(who, ctx, heard) {
    const o = OWN[who]
    if (!o) return null
    for (const l of o.lines) { await wait(650); if (typeof heard === 'function') heard(l) }
    const shades = []
    for (const f of ctx.families || []) if (o.fams.includes(f.name)) shades.push(f.shades[2], f.shades[3], f.shades[4])
    const styles = {}
    o.love.forEach((k) => { styles[k] = 'love' }); o.never.forEach((k) => { styles[k] = 'never' })
    return { shape: o.shape, build: o.build, shades, styles, comfort: o.comfort, way: 'both', lines: o.lines }
  }

  async function ask(who, about, ctx, heard) {
    if (about === 'own-answers') return ownAnswers(who, ctx, heard)
    if (about === 'question-piece') {
      // a conversation: the talk so far comes with each ask (ctx.turns), and they settle when there's something to settle
      const turns = Array.isArray(ctx.turns) ? ctx.turns : []
      const said = String(ctx.text || '').toLowerCase()
      if (turns.length) {
        if (/\b(swap|go|bin|lose)\b/.test(said)) return { text: who === 'Jude' ? 'Fine. It can go.' : "Alright. You've talked me round. Swapping it.", outcome: 'swap' }
        if (/\b(keep|fine|stay|ok|okay)\b/.test(said)) return { text: who === 'Jude' ? 'Cool. Staying.' : 'Good. It stays.', outcome: 'keep' }
        const more = TALKMORE[who] || TALKMORE.Rowan
        return { text: more[(turns.length / 2 | 0) % more.length], outcome: null }
      }
      const [text, outcome] = (QANS[who] || QANS.Rowan)[ctx.reason] || QANS.Rowan.free
      return { text, outcome: ctx.reason === 'free' ? null : outcome }
    }
    // in their own wardrobe when they decide, she asks for a piece in another colour and they answer (and can say no)
    if (about === 'recolour') {
      // v38: asked once for the whole set (ctx.colours); a host that predates it sees only ctx.colour, the first
      const cols = ctx.colours && ctx.colours.length ? ctx.colours : [ctx.colour], nope = who === 'Jude' ? ['Reds'] : ['Yellows', 'Purples']
      const bad = cols.find((c) => nope.includes(c.fam)), word = cols.map((c) => c.name).join(', ')
      const cap = (x) => x[0].toUpperCase() + x.slice(1)
      return bad ? { text: who === 'Jude' ? 'Nah. Not in that.' : `In ${bad.name}? No. It stays as it is.`, outcome: 'no' }
        : { text: who === 'Jude' ? 'Yeah, go on.' : `${cap(word)}. Alright, I'd wear ${cols.length > 1 ? 'those' : 'that'}. Keep the first one too.`, outcome: 'yes', keep: who === 'Jude' ? 'replace' : 'both' }
    }
    // told: a piece of theirs is being painted in another colour (or several: one line for the set)
    if (about === 'recoloured') { const cols = ctx.colours && ctx.colours.length ? ctx.colours : [ctx.colour]; return who === 'Jude' ? 'Huh. Okay.' : `In ${cols.map((c) => c.name).join(', ')}? I'll allow it.` }
    if (about === 'outfit') {
      const names = ONAMES[ctx.wardrobe]
      const [name, note] = names[(ctx.count + ctx.attempt) % names.length]
      const lines = ctx.wardrobe === 'Jude' ? ['Shoes first.', 'Something soft on top.', "Okay. That'll do."] : ['Starting with the shoes. Always the shoes.', "Top next. Something you won't fiddle with.", 'Bottoms. Real waistband, obviously.', 'A layer, in case.']
      // a stack, under to over: any piece can go over any other, so a second top goes over the first when there is one
      const stack = []
      // a one-piece stands in for a top and a bottom: every other try, and always when there is no top or bottom to use
      const dresses = ctx.pieces.filter((x) => x.type === 'dress')
      const onePiece = dresses.length && (ctx.attempt % 2 === 0 || !ctx.pieces.some((x) => x.type === 'top') || !ctx.pieces.some((x) => x.type === 'bottom'))
      const order = onePiece ? ['shoes', 'dress', 'layer', 'accessory'] : ['shoes', 'bottom', 'top', 'top', 'layer', 'accessory']
      // accessories only ever go at the end of the stack, and are never needed
      order.forEach((t, i) => { const c = ctx.pieces.filter((x) => x.type === t && !stack.includes(x.id)); if (c.length) stack.push(c[(ctx.attempt * 3 + i * 5) % c.length].id) })
      if (onePiece) lines.splice(1, 2, 'A dress, so no top and bottom to match.')
      // a piece kept "only with a layer" is covered by anything over it but shoes and accessories
      // a piece kept "only with a layer" never goes out without something over it: with nothing to put over it, it stays home
      for (let again = true; again;) { const i = stack.findIndex((id, k) => { const it = ctx.pieces.find((x) => x.id === id); return it && it.withLayer && !stack.slice(k + 1).some((j) => !['shoes', 'accessory'].includes((ctx.pieces.find((x) => x.id === j) || {}).type)) }); again = i >= 0; if (again) stack.splice(i, 1) }
      return { name, note, lines, stack }
    }
    if (about === 'section-react') return REACT[ctx.name.toLowerCase()] || (ctx.name ? `${ctx.name}. I can work with that.` : '')
    return ''
  }

  /* ---------- the questions' first look (the thinking-out-loud screen) ---------- */
  async function* firstLook(profile) {
    const shades = profile.shades, nevers = profile.nevers, how = { make: 'drawing them', find: 'looking in shops', both: 'drawing some, finding some' }[profile.how] || 'drawing some, finding some'
    const L = profile.who === 'Sam' ? [
      ['', `Right. ${shades || 'No'} shades, ${nevers || 'no'} hard nos, and the shape's sorted. ${cap(how)}.`],
      ['kept', 'Pine knit, square neck, heavy. Yes. Obviously.'],
      ...(profile.shapeLine ? [['kept', profile.shapeLine]] : []),
      ['binned', 'A “statement blouse” with sleeves the size of my head. Absolutely not.'],
      ['kept', 'Straight indigo, a real waistband. Kept.'],
      ['binned', 'Wide-leg “palazzo” trousers. I know better. Gone.'],
      ...(profile.comfort.includes('Nothing scratchy') ? [['binned', 'Mohair. Gorgeous, and it would itch all day. No.']] : []),
      ...(profile.comfort.includes('Pockets, always') ? [['kept', 'Wide-leg cord with real pockets. Both sides. Kept.']] : []),
      ...(profile.comfort.includes('Soft waistbands') ? [['binned', 'Stiff button fly that digs in. You said soft. Gone.']] : []),
      ['kept', 'Rust wrap, ties at the side. That one is for the weekend.'],
      ['binned', 'Sequins. On a cardigan. Why would anyone. Next.'],
      ['kept', 'Olive waxed jacket. That is going on the chair by the door.'],
      ['', 'Enough to open with. The rest are in the bin where they belong.'],
    ] : [
      ['', `${profile.who === 'Rowan' ? 'My' : "Jude's"} turn. ${shades || 'No'} shades, ${nevers || 'no'} hard nos. ${cap(how)}.`],
      ['kept', 'Charcoal knit, heavy, a bit worn at the cuffs. Mine.'],
      ['binned', 'A shirt covered in tiny anchors. Absolutely not.'],
      ['kept', 'Waxed jacket, olive. It already looks like it has a story.'],
      ['binned', 'Skinny chinos in “stone”. No.'],
      ['kept', 'Boots that have clearly walked somewhere. Yes.'],
      ['', 'Enough to open with. Question any of it you like.'],
    ]
    await wait(600)
    for (let i = 0; i < L.length; i++) { yield { kind: 'thought', text: L[i][1], mark: L[i][0] || null }; await wait(i === 0 ? 1200 : 950) }
    yield { kind: 'done' }
  }

  /* ---------- saving (memory only, like the prototype) and pictures ---------- */
  let kept = null
  const host = {
    name: 'demo',
    people: async () => PEOPLE.filter((x) => HERE.has(x.id)).map((x) => ({ ...x })),
    /* optional (v42): called when who's here changes; the demo pretends with window.demoHere(['Sam', 'Jude']), the way a room would
       when someone is taken out or brought in. Folded then asks people() again; the callback takes no arguments. */
    // ?hook=0: a host from before v42, with no onPeopleChanged at all
    onPeopleChanged: new URLSearchParams(location.search).get('hook') === '0' ? undefined : (cb) => { if (typeof cb === 'function') LISTENERS.push(cb) },
    voice: (who) => VOICE[who] || VOICE.Rowan,
    /* where she is, for finding in shops: none unless the address says (?place=Australia,AUD), so asking once shows */
    place: async () => { const v = new URLSearchParams(location.search).get('place'); if (!v) return null; const [country, currency] = v.split(','); return { country, currency } },
    /* optional (v49): a short note Folded shows wherever finding happens. The demo's shops are pretend, so it says so; a real host sets none */
    findNote: 'Pretend shops: in a real app, this searches real ones.',
    renderers: async () => [{ name: 'ElevenLabs', ready: true, cost: 'free tier' }, { name: 'GPT image', ready: true, cost: 'API key' }, { name: 'Midjourney', ready: false }],
    load: async () => kept || seed(),
    save: async (wardrobe) => { kept = JSON.parse(JSON.stringify(wardrobe)) },
    fetchPieces,
    // ?paint=0: a host that can't paint (no repaint), so a find with no photo is kept as a link card
    stop: async (id) => { if (id) STOPPED.add(id) },
    repaint: new URLSearchParams(location.search).get('paint') === '0' ? undefined : repaint,
    ask,
    keepImage: async (blob) => ({ url: URL.createObjectURL(blob) }),
    imageUrl: async (ref) => ref.url,
    forgetImage: async (ref) => { try { URL.revokeObjectURL(ref.url) } catch (e) { /* not ours */ } },
  }
  window.FoldedHost = host
})()
