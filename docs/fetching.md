# Making fetching real

Right now every piece is a recoloured copy of one of eleven drawings, and the companion's lines are scripted. This is the plan for swapping in the real thing without changing the rest of Folded.

## One plug

Folded asks for pieces through a single function the host app supplies. The prototype keeps its pretend version behind the same shape.

```js
// supplied by the host; Folded only calls it
fetchPieces(request) // → async iterable of events
```

**Request**

```js
{
  purpose: 'first' | 'more' | 'new-section' | 'fill',
                                   // first: the thinking screen straight after the questions (only a count shows;
                                   // the pieces wait for the wardrobe). more: Bring me more, and each extra. fill: an empty section, from its own card.
  who: personId | companionId,     // whose wardrobe
  decides: 'them' | 'together' | 'you',
  section: 'Casual',
  plan: [{ type, count, chosen }], // what to bring: one entry per type, `count` the number they set, `chosen: true`. type is
                                   // 'top' | 'layer' | 'bottom' | 'dress' | 'shoes' (v34: 'dress' is one-pieces; a skirt is a bottom).
                                   // Bring me more by colour sends type 'any' with `fam` (below): any kind of piece, in that family.
                                   // The optional extras ('accessory' | 'sleep' | 'swim' | 'under') are asked with purpose 'more' and
                                   // `extras: <that kind>` (plus the section's `level` and `needs`): one fetch per kind (host.md, "Extras")
  fam: 'Greens' | … | null,        // only on a Bring me more by colour: the colour family asked for (null otherwise)
  how: 'make' | 'find' | 'both',
  lean: ['kept', 'gaps', 'wild'],
  whimsy: 'plain' | 'extra' | 'whimsical',   // v32, how far to go (host.md, "How far to go"); absent means plain
  note: 'something warmer for the mornings',
  where: ['near', 'ships'],        // only when how finds: near me, ships here, everywhere (at least one)
  place: { country: 'Australia', currency: 'AUD' },   // only when how finds: the host's place(), or the country asked once
  have: [ …every piece in the wardrobe that's open, every section, as hosts see pieces (withLayer included) ],
  profile: {                       // from the questions
    shape: 'pear', build: 'medium',
    shades: 12,                    // how many shades they picked (a number); a section with its own colours sends their codes instead: ['#…']
    shadeNames: ['…'], avoid?: ['#…'], avoidNames?: ['…'],   // names beside the codes; avoid only when they ruled some out
    nevers: 3,                     // how many styles they ruled out (a count, not a list: read the list off `styles`, the 'never' ones)
    styles: { square: 'love', puff: 'never', … },
    comfort: ['Nothing scratchy', 'Pockets, always']
    // (no `kept`: what's already there is `have`, above)
  }
}
```

**Events**, streamed so the companion can think out loud while pieces arrive:

```js
{ kind: 'thought', text: "Square necks keep winning.", skipped: false }
{ kind: 'thought', text: "Puffed sleeves. Absolutely not.", skipped: true }
{ kind: 'starting', type: 'top', aside: "On the rail. Next." }   // optional, as each piece begins (host.md)
{ kind: 'piece', piece: {
    name, type, fam,             // fam = colour family for Sort by colour (e.g. 'Greens')
    img: { src, filter },        // a stored cut-out, never a hot link (or send `raw` beside the piece, see cutting.md)
    note,                        // the companion's reason, in their voice
    source: null | { kind: 'found', label, shop, url, price },  // drawn, or the shop's name, its https page, its price
    made,                        // the words it was drawn from; for a find with no photo, the listing's words
    by                           // optional (v31): which companion brought it, when more than one chooses
}}
{ kind: 'done', made: 3, found: 3 }
```

## What the host does behind it

1. **The companion's voice.** The thoughts and each piece's note come from the companion itself, written with the profile in hand. Hard nos are never brought. Shape only guides what hasn't been ruled on.
2. **Make.** One image tool, one fixed prompt (`FoldedMake.makePrompt`): a single garment, flat lay, plain contrasting background, shadowless light. Folded's own cutter turns each result into a cut-out (cutting.md).
3. **Find.** The companion finds, with their own web tools, on whatever model they're on; the host never goes hunting (it never opens a product page to scrape a photo). Search real shops for pieces that exist now, held to `where` and `place`: near me is shops in that country, ships here is anywhere that delivers there, everywhere is no limit. Prices in `place.currency` where the shop gives it. Each found piece carries its exact product page (https), and the shop's own product photo when the companion's tools actually gave them a direct link to it (fetched by the host: https, a public address, an image, size-capped, and sent raw); never an invented link. A find with no photo is sent without one, with the listing's words in `made`: Folded has it drawn from the listing (`repaint`, purpose `'listing'`) or, if the host can't paint, keeps it as a link card (host.md, "A find with no photo"). Folded cuts it out when it's on a plain backdrop, and keeps it uncut and says so otherwise (cutting.md). Searches carry garment words, the country and the currency only: never a name or a town.
4. **Stop.** Each request carries `fetchId`. She can stop any fetch; the host is told (`return()` on the iterator, and `stop(fetchId)` if it has one) and should start no more work for it (host.md, "Stopping a fetch").
5. **Dresses and extras (v34).** Bring skirts under bottoms and one-pieces under dresses; draw a one-piece whole. An extras fetch is one kind into a section of its own: an accessory is drawn on its own, flat lay, never worn; swim and sleep like any garment; underwear and lingerie only as plain flat-lay product shots, never on a body, and a shop's photo of one is never kept (it's drawn from the listing). See host.md, "Dresses, skirts and extras".
6. **Limits.** Respect the per-type limits; show the count as pieces land.
7. **Keys.** All keys live with the host (an app might keep them in the system credential store). Folded never sees one.

## Saving

Also a host job: pieces, sections, outfits, who-decides and the profile need to persist. Folded hands the host one saved object (built by `snapshot()` in src/wardrobe.html: `people`, each with their `wardrobes`, and in each its sections, pieces and outfits) and gets it back on open. The exported wardrobe file is not that object: it is a separate, readable shape built by `jsonOf()` in the same file (`app: 'Folded'`, one wardrobe, sections holding `pieces` with `key`, `colour` and `picture`, and `outfits`). Don't use one for the other.
