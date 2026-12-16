/* Folded's starter host: blank, for you to fill in.
 *
 * Folded asks the app it lives in (the host) for everything: who's here, where the wardrobe is kept, how pieces are
 * made and found, and what the companion says. This file answers every ask with nothing yet, so Folded opens and
 * tells you what's missing. Fill it in one part at a time with your own people, your own rendering tool and your
 * own companion's words. COMPANION.md walks through each part; docs/host.md has the exact shapes.
 *
 * Register it before Folded's own script runs. Keys stay in your app: Folded never sees one.
 */
(function () {
  if (window.FoldedHost) return

  /* ---------- 1. Who's here ----------
   * Your person and their companions. Folded opens empty until this has someone in it.
   *   { id, name, short?, initials?, kind: 'person' | 'companion', figures: 'f' | 'm',
   *     companion?: '<id of the companion who speaks to this person>',     (on the person)
   *     companions?: ['<id>', ...],                                          (v52, on the person: several companions who can all speak in
   *                    her wardrobe. Without it, `companion` alone is a list of one; with both, `companion` comes first.)
   *     decidesByDefault?: 'them' | 'together' | 'you',                      (on a companion)
   *     colour?: '#rrggbb',                                                  (v44, optional)
   *     photo?: 'data:image/...' | 'blob:...' | 'https://...' }              (v53, optional)
   * colour is the colour they have in your app. On a companion, Folded uses it for their face, their name and their lines in
   * place of its own three tones, and keeps the words readable on both its dark and light grounds. On a person (v52) it marks them: a dot on
   * their name in the wardrobe, their face on the first question and "You" in the talk. Leave it out and nothing changes.
   * photo is a picture of them, for display only: wherever Folded would show their initials or round tile it shows the photo, cropped round.
   * Without one, or if it won't load, the initials and colour stay. Folded never sends it anywhere or saves it. Square, small (about 128px) is best.
   * When a person has several companions, Folded adds `to: companionId` (who she picked to ask) to ask(), talk() and fetchPieces().
   * More than one companion with the same person is fine: COMPANION.md, "More than one companion with the same person".
   *
   * Optional (v42): onPeopleChanged(changed). Folded calls it once, handing you a callback. Call that callback whenever people()
   * would now answer differently (a companion taken out or brought in, a new colour), and Folded asks again and updates in
   * place, with nothing reloaded and no half-done question lost. Without it, Folded learns who's here only when it opens.
   *   const heard = []
   *   function onPeopleChanged(changed) { heard.push(changed) }   // later, when your list changes: heard.forEach((f) => f())
   */
  async function people() {
    return []
  }

  /* ---------- 2. Keeping the wardrobe ----------
   * One object holds everything (src/store.js has the full shape):
   *   { version: 2, started, last, people: { [id]: { decides, current, profile, caps, way,
   *       wardrobes: [{ id, name, trend, sections, pieces, outfits }] } } }
   * Save it whole and hand it back whole. Once `started` is true, Folded opens straight into the wardrobe and the
   * questions only come back when your person chooses to start them again.
   * This keeps it in the browser so nothing is lost on a refresh. Swap in your app's own storage.
   * load() resolves null (or undefined) when nothing is saved yet, the object when there is one, and REJECTS when it can't be read.
   * save() must reject when it can't write. Folded never saves after a load that rejected.
   */
  const KEY = 'folded.wardrobe.v1'
  /* load: nothing saved yet -> resolve null. Saved -> resolve it. Couldn't read it -> REJECT, so Folded never saves over it. */
  async function load() {
    const text = localStorage.getItem(KEY)   // throws if storage is blocked: a rejection
    if (text == null) { sweep(''); return null }
    const saved = JSON.parse(text)   // throws if it's unreadable: a rejection
    sweep(text)
    return saved
  }
  /* save rejects when it can't (storage full or blocked); Folded says so, and keeps what's on screen */
  async function save(wardrobe) {
    localStorage.setItem(KEY, JSON.stringify(wardrobe))
  }

  /* ---------- 3. Your rendering tools ----------
   * The tools your app can draw pieces with, shown as a choice in the questions. ready: false shows "(not linked)".
   *   [{ name: 'Your tool', ready: true }]
   */
  async function renderers() {
    return []
  }

  /* ---------- 4. Fetching ----------
   * The first fill happens on the thinking screen straight after the questions (purpose: 'first'): your person
   * watches you think out loud while the pieces render, with only a count showing, and opens the wardrobe to find
   * them. Keep the thoughts fun; don't give the pieces away before they open it. After that, purpose is 'more'
   * (Bring me more), 'new-section' or 'fill' (an empty section).
   * Stream your thinking and the pieces as they come. A thought can carry mark: 'kept' | 'binned' for the
   * thinking screen. The request carries who, which section, how many of each
   * type, make / find / both, what to lean towards, their note, what's already there, the chosen renderer and the
   * profile from the questions (docs/fetching.md).
   *
   * Making a piece, in outline:
   *   const nevers = Object.keys(req.profile.styles).filter((k) => req.profile.styles[k] === 'never').map((k) => req.profile.styleNames[k] || k)   // profile.nevers is only a count
   *   const { prompt } = window.FoldedMake.makePrompt({ type, name, colour, fabric, details, fit }, { nevers, whimsy: req.whimsy, brief: req.brief, section: req.section })
   *   const raw = await yourRenderingTool(prompt)                   // a Blob, through your app, with your key
   *   yield { kind: 'starting', type, aside: 'On the rail. Next.' }   // optional, as it begins: one short line
   *   yield { kind: 'piece', raw, piece: { type, name, fam, note, source: null } }
   * Folded cuts it out, hands the cut-out to keepImage, and shows it. The aside is what you'd say as the piece goes on
   * the rack, in your own voice, under 140 characters; Folded shows it as the piece starts, and keeps a quiet sign of
   * work going until the last piece is in. Leave it out and nothing changes. (It can ride on the piece event instead.)
   *
   * A found piece (req.how 'find' or 'both'): search real shops with your app's own search, held to req.where
   * ('near': shops in req.place.country; 'ships': anywhere that delivers there; 'anywhere': no limit) and pricing in
   * req.place.currency where the shop gives it. Search with garment words, the country and the currency only: never a
   * name or a town. Fetch the product photo yourself (https, a public address, an image, size-capped), and send it raw:
   *   yield { kind: 'piece', raw, piece: { type, name, fam, note, source: { kind: 'found', label: shop, shop, url, price } } }
   * Folded cuts it out when the photo's on a plain background, and keeps it uncut (and says so) when it isn't, or when
   * someone's wearing it. Never invent a shop, a link or a price.
   *
   * A piece that was chosen but didn't paint (out of credit, an API error, a timeout): don't drop it. Send its description instead,
   *   yield { kind: 'unpainted', piece: { type, name, fam, note, styles, made: { colour, fabric, details, fit } }, why: 'The painter timed out.' }
   * Folded keeps it on the wardrobe and offers "Retry the N that didn't paint". A retry comes to repaint (below) with
   * purpose: 'retry': paint req.piece exactly as described, with req.renderer, with no choosing turn (docs/host.md, "Pieces that
   * didn't paint"). Without repaint, the descriptions are kept and no retry is offered.
   */
  async function* fetchPieces(req) {
    yield { kind: 'thought', text: "Nothing's set up to fetch with yet.", skipped: false, mark: null }
    yield { kind: 'done', made: 0, found: 0 }
  }

  /* ---------- 5. The companion's words ----------
   * 'question-piece'  ctx { reason, text, piece, turns }           -> { text, outcome: 'keep' | 'swap' | null }
   *                   a conversation: turns is the talk so far about this piece ([{ who: 'you' | 'them', text }], oldest
   *                   first); answer the latest, and settle on keep or swap only when you have (null: still talking).
   * 'recolour'        ctx { piece, colour: { name, hex, fam }, colours? } -> { text, outcome: 'yes' | 'no', keep?: 'replace' | 'both' }
   *                   v38: colours is every colour she ticked (colour is the first); one answer for the whole set.
   *                   your own wardrobe, when you decide: she asks for a piece in another colour; you can say no.
   * 'recoloured'      ctx { piece, colour, colours?, keep }          -> a line: she's having a piece of yours repainted.
   * 'outfit'          ctx { wardrobe, section, count, attempt, pieces } -> { name, note, lines, stack } or null
   *                   stack: piece ids, under to over: any piece can be worn over any other (a shirt over a tank, two
   *                   tops). parts and order (v31 and before) are still read.
   * 'section-react'   ctx { name }                                -> a line
   * 'own-answers'     ctx { figures, shapes, builds, families (each with names), styles, comfort, caps, ways }, heard?(line)
   *                   -> { shape, build, shades, avoid?, styles, comfort, way?, lines } : a companion answering their own
   *                      questions ("Let them do it"); call heard(line) with each line as they say it, if you can.
   * Answer as your companion, in their own turn. A piece with withLayer: true is only ever worn with a layer over
   * it: an outfit that uses one always has something over it in the stack (if nothing fits, leave that piece out).
   * request.whimsy ('plain' | 'extra' | 'whimsical', v32) is how far to go: tell the companion, and hand it to makePrompt.
   * request.brief (v53, optional, at most 900 characters) is what this section means, in a few words: follow it, and hand it to makePrompt with
   * request.section. When it's missing you may write one and send it as `brief` on your `count` event; Folded keeps it only if the section has none.
   */
  async function ask(who, about, ctx, heard) {
    if (about === 'question-piece') return { text: "No companion is connected to answer yet.", outcome: 'keep' }
    if (about === 'outfit') return null
    if (about === 'own-answers') throw new Error('No companion is connected to answer these yet.')
    return ''
  }

  /* ---------- Optional: repainting a piece in another colour ----------
   * repaint(req) -> the same events as fetchPieces, for one piece. req: { purpose: 'recolour', who, piece, colour:
   * { name, hex, fam }, keep: 'replace' | 'both', renderer, plan: [{ type, count: 1 }], how: 'make', ... }. Paint the
   * same piece (piece.made has the words it was made from, if you kept them) in colour.name, with the same makePrompt
   * and the same renderer, and send it raw so Folded cuts it out. Without repaint, Folded only offers the quick look.
   * v31: repaint is also asked with purpose: 'listing', for a find that came with no photo: draw req.listing (the
   * shop's words for it) the same way. Without repaint, such a find is kept as a link card.
   * v40: and with purpose: 'retry', for a piece that didn't paint (an 'unpainted' event, section 4): paint req.piece as described,
   * no colour change, no choosing turn. If it fails again, yield 'unpainted' again and it stays waiting. A repaint that can't tell
   * a retry from a recolour shouldn't be offered: a retry has no colour.
   *
   * Optional (v31): stop(fetchId). She pressed Stop on the fetch with that id (every request carries fetchId): cancel
   * whatever is still working for it, and start nothing more.
   *
   * Optional: talk({ who, piece, wardrobe, section, decides }) -> Promise<{ outcome: 'keep' | 'swap' | null }>. If
   * your app has a chat window of its own, Folded opens it for Talk about it / Question this instead of its own box,
   * and applies whatever outcome comes back (null: nothing settled). It's handed a second argument, hear(outcome):
   * call it each time they settle (the latest wins), and it says back { applied, text }, what Folded actually did.
   */

  /* ---------- 6. The small lines, per wardrobe ----------
   * These are plain placeholders. Write them in your companion's voice. `who` is whose wardrobe is open: for the
   * person's own, the companion is talking to them; for a companion's, the companion talks for themselves.
   * Optional, and left out here: `answering` (a companion's opening line on their own answers) and `chimes`, an object keyed
   * by companion id, { [companionId]: line }, what another companion here says when this wardrobe is picked. Not a list.
   */
  function voice(who) {
    return {
      picked: '', speaker: '',
      newTape: 'new', newFilter: 'New', newCount: 'new', newFromMe: 'new',
      tapPrompt: 'Tap anything to see why it is here.', kept: 'Kept.', gone: 'Gone.', talk: '',
      made: 'Made', askMore: 'Bring more', askOutfit: 'Ask for one', emptyOutfits: 'Make one, or ask.',
      notes: 'Notes', by: 'Put together for you', byMe: 'You put this together', catalogueBy: '',
      getting: (n, t) => `Getting ${n} ${t}`, limit: 'The',
      howTip: { make: 'Drawn.', find: 'Found in shops, links kept.', both: 'Some drawn, some found.' },
      tooMany: 'That is a lot. It will take a while.',
      export: { html: '', json: '', csv: '' },
      looksGood: '', looksWarm: '',
    }
  }

  /* ---------- 7. Pictures ----------
   * Folded hands over each cut-out. Keep it somewhere lasting and hand back a small reference (saved with the
   * piece); Folded asks for something to show from that reference whenever the wardrobe opens.
   * These keep pictures in the browser's own picture store (IndexedDB), so they last past a refresh. Swap in your
   * app's picture storage.
   */
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('folded-pictures', 2); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('pictures')) d.createObjectStore('pictures'); if (!d.objectStoreNames.contains('letgo')) d.createObjectStore('letgo') }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
  const shown = new Map()
  async function keepImage(blob) {
    const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), d = await db()
    await new Promise((ok, no) => { const t = d.transaction('pictures', 'readwrite'); t.objectStore('pictures').put(blob, id); t.oncomplete = ok; t.onerror = () => no(t.error) })
    return { id }
  }
  /** A piece is gone and nothing else uses its picture: let it go. It's only marked here; the picture is deleted on a
   *  later open, a day on, and only if the latest save still doesn't use it. That keeps it safe with Folded open in two
   *  windows, where the other one might save the piece back. */
  async function forgetImage(ref) {
    const d = await db()
    await new Promise((ok, no) => { const t = d.transaction('letgo', 'readwrite'); t.objectStore('letgo').put(Date.now(), ref.id); t.oncomplete = ok; t.onerror = () => no(t.error) })
  }
  const DAY = 24 * 60 * 60 * 1000
  async function sweep(savedText) {
    try {
      const d = await db()
      const marks = await new Promise((ok, no) => { const out = []; const r = d.transaction('letgo').objectStore('letgo').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue() } else ok(out) }; r.onerror = () => no(r.error) })
      for (const [id, when] of marks) {
        if (savedText.includes(`"${id}"`)) { await del(d, 'letgo', id); continue }   // it came back: keep it
        if (Date.now() - when > DAY) { await del(d, 'pictures', id); await del(d, 'letgo', id) }
      }
    } catch (e) { /* storage blocked: nothing to sweep */ }
  }
  const del = (d, store, id) => new Promise((ok, no) => { const t = d.transaction(store, 'readwrite'); t.objectStore(store).delete(id); t.oncomplete = ok; t.onerror = () => no(t.error) })
  async function imageUrl(ref) {
    if (shown.has(ref.id)) return shown.get(ref.id)
    const d = await db(), blob = await new Promise((ok, no) => { const r = d.transaction('pictures').objectStore('pictures').get(ref.id); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
    const url = blob ? URL.createObjectURL(blob) : ''
    shown.set(ref.id, url)
    return url
  }

  /* ---------- 8. Optional: where your person is, for finding in shops ----------
   * place() -> { country, currency? } or null. Only the country and its currency: never a town, an address or a name.
   * Leave it out (or answer null) and Folded asks your person for their country once, and keeps it with the wardrobe.
   *
   * Optional (v34): canFind() -> boolean. Whether you can find pieces in shops right now (your search switched on, a
   * connection). The Extras pop-up (accessories, sleep & lounge, swim, underwear & lingerie) offers finding only when it's
   * true. Leave it out and Folded takes you as able, like the main questions do.
   *
   * Optional: openLink(url). If your app shows Folded where it can't open a window of its own (a sandboxed frame), open
   * a found piece's shop page (https only) in the person's browser here. Without it, Folded uses an ordinary link.
   *
   * Optional (v49): findNote, a short string Folded shows wherever finding happens (the questions' fetching step, the
   * looking screen, a found piece). Only for a host whose finding isn't real: the demo sets "Pretend shops: in a real
   * app, this searches real ones." A host that really searches leaves it out, and nothing is shown.
   */

  /* ---------- 9. Optional: a heavier cutter for shop photos ----------
   * Folded's own cutter handles made pieces on a plain background. If your app has a background-removal tool,
   * add cutOut(blob) -> { blob, ok } and Folded will use it first.
   */

  window.FoldedHost = { name: 'starter', people, load, save, renderers, fetchPieces, ask, voice, keepImage, imageUrl, forgetImage }
})()
