# Folded

A wardrobe for the companion space. You answer a few quiet questions (who it's for, shape, colours, the styles you love and the ones you'll never wear, what matters for comfort, how pieces should be fetched), your companion goes looking while thinking out loud, and your wardrobe opens.

Companions keep wardrobes of their own. Whoever wears it decides.

Folded lives inside an app: any companion app, or any app with a companion's space in it. It holds no names, keys or saves of its own. The app it lives in, its **host**, gives it who's here, where things are kept, how pieces are painted and found, and the companion's own words. Everything else, every screen and every step, is Folded. See [What Folded does, and what its app does](#what-folded-does-and-what-its-app-does).

## With thanks to Tris and Wren

Tris and Wren tested Folded on their own phones and in their own house, and told us plainly what was broken. Folded is better for it. What they found, and we fixed:

- **It works on a phone** (v45):
  - Nothing floats over what you're scrolling.
  - A tap doesn't flash a blue box or pop up the copy menu.
  - The background stays still as the address bar slides away.
  - A new question starts at its top, and a line that lands below the fold is brought into view.
  - The bigger picture of a piece opens over everything when there's no room beside it.
  - "How dressed up?" fits a small screen, and section names no longer hide under the Open button.
  - A tapped button doesn't stay lit up.
- **What it says matches what it does** (v45):
  - The Outfits button counts the outfits it opens.
  - A piece painted in another colour takes that colour in its name.
  - A new wardrobe is made for the person whose menu it came from.
  - Initials are clear on their circles.
- **Smoother all round** (v52):
  - No setup message flashes while the app is still loading.
  - No flash of the old colours on a phone.
  - Men's Inverted triangle has its own shape and styles.
  - "Bring me more" ignores a double tap.
  - The painter isn't told a colour twice.
  - The companion notes say clearly how chimes are written.

Their names are beside each of those fixes in the code, and in docs/decisions.md.

## Putting Folded in your app

Start with [COMPANION.md](COMPANION.md). It's written for the companion who'll fill the wardrobe, and walks through hooking it up from the blank starter host:

```bash
python3 tools/build.py starter
```

That builds `app/starter.html`, with every ask the app answers left empty and a note on each. [docs/host.md](docs/host.md) lists every ask in full.

## What's in it

**The questions**
- Who are we dressing: you, or a companion. Every companion here shows side by side in their own colour, and whoever's wardrobe is picked speaks for it (another may chime in). A companion's own wardrobe can be left to them (they answer their own questions and choose; you can question anything) or done together.
- Shape and how full: 30 body figures (five women's and five men's shapes, each slighter, in between and fuller).
- Colours: ten families: nine with seven shades each, and the tenth, Blacks & whites, with four (black, charcoal, white, cream).
- Styles: 248 drawings in twelve groups (necklines, sleeves, tops, details, prints & patterns, trousers, skirts, dresses, one-pieces, jackets, fit, footwear), each marked love, sometimes or never (v46: on a man's set the feminine-coded ones wait behind a switch, "Real men wear ruffles"; drawn by an image model from one brief and fitted by tools/fit-style-drawings.py, v48); the Extras add 68 more (drawn and fitted the same way; v49 added nine styles and nine accessories). A dot marks styles that tend to work with the chosen shape. It's a guide, never a rule.
- Comfort: soft waistbands, nothing scratchy, pockets always, and so on.
- Fetching: make them, find them or both, plus how many of each type to start with (tops, layers, bottoms & skirts, dresses & one-pieces, shoes). Finding asks where from (near me, ships here, everywhere) and, if the app doesn't know, which country (once).

**The wardrobe**
- Pieces that didn't paint are kept, with **Retry the N that didn't paint** where a fill ends and when you come back (v40).
- A **Painted with** picker wherever Folded paints, and a Painter line in the wardrobe menu; each wardrobe keeps its own (v40).
- More than one wardrobe per person (v39), from the menu beside their name: switch, **New wardrobe** (top right of the menu), a pen to rename and a bin to delete on each wardrobe, (a name, then the questions, pre-filled from the open wardrobe's answers or blank). Delete always asks first, and never the last one. "Start the questions again" is keep, start this one fresh, or make a new wardrobe.
- Once the questions are done, Folded opens straight into the wardrobe. Starting the questions again asks first: keep the wardrobe (anything new joins it), or start fresh, which clears every piece, outfit and section (back to a single Casual) in the wardrobe that's open, and any painting waiting to retry, for that person only, once confirmed.
- **Extras** (optional, never part of the questions, v37: per section): accessories, underwear & lingerie, sleep & lounge and swim (underwear & lingerie is an ordinary card just before Sleep & lounge, v40). Every section, the ones you make too, ends after its Shoes with blank, optional cards. Pressing one opens a roomy pop-up for that kind in that section: how (draw / find / both), how many, the whimsy dial, and styles to love or never wear, with their own sketches. What you pick lands inside that section as its own slides after Shoes (Formal's accessories are formal, Casual's casual), pre-filled from your answers so far. Skipping changes nothing.
- Section tabs (Casual, Work, Date…). Every section can be renamed, and you can add your own. An empty section has its own card to fill it.
- A carousel of sample spreads by type (or by colour). Open one to see every piece, with a close-up and the companion's note on each.
- A three-step dial, **Plain / A little extra / Wonderful, weird and whimsical**, on Bring me more, a new section and the first fill: how far the companion and the painter go. Remembered per wardrobe; pieces made above Plain wear a small tag.
- Bring me more: the companion fetches more for a section, thinking out loud as it goes. A new section takes how many of each kind to bring, with − and +.
- A fetch can be stopped at any point (Stop, under the thinking): what's in stays, nothing more lands.
- When more than one companion chooses, every line and piece says whose it is, in their own colour.
- A find whose shop wouldn't show its photo is kept: drawn from the shop's listing (and labelled so, with the real link), or, where the app can't paint, kept as a small link card.
- Found pieces carry their shop, price and link, shown on the piece; their photos are cut out when they're on a plain backdrop, and kept as the shop took them (and said) when they aren't.
- Companion wardrobes: each companion has their own sections and pieces. A switch sets who decides (the companion, together, or you). You can always question a piece.
- Other colours: every piece shows the other colour families (and any colour). Tapping one is a quick tint for free, and any number can be ticked at once (v38: "Paint it in these 3 colours", one painting each, the original kept or swapped once for the set); Paint it in this colour has it painted properly, replacing it or keeping both (a piece found in a shop only ever keeps both: the new one is a drawn version beside it). In a companion's own wardrobe when they decide, she asks and they answer.
- Talk about it is a conversation: reply as often as you like, and the companion can settle on keep or swap whenever they're ready.
- A new piece can be kept, sent away, talked about, or kept **only with a layer** (a sheer top, a thin tee): it wears a small "with a layer" tag, and a quiet toggle on a kept piece changes it later.
- Outfits: flat lays you put together yourself, or ask the companion for. An outfit is a stack: any piece can be worn over any other (a shirt over a tank, two tops), a dress stands in for a top and a bottom, accessories can go on the end, in the order you set with up and down. A save that can't happen says why (a name, a second piece, something over a "with a layer" piece). On the board, pieces worn in the same place overlap in the order you set (the one under behind, the one over in front, tagged "under" / "over"); tap one to bring it a step further out.
- Export: a printable catalogue, a wardrobe file (JSON, with every picture inside it) or a shopping list (CSV). A wardrobe file can be brought back in from the wardrobe menu, as a wardrobe of its own.
- Works on phones: everything stacks, the tabs scroll, the carousel swipes.

**The look**

Mountain lake palette, embers pattern behind, and the wardrobe keeps the questions' room. The **Look** panel (wardrobe menu beside the person's name, then **Change the look**) switches between seven palettes, four patterns and four placements, for the wardrobe that's open.

## What Folded does, and what its app does

| Folded | The app it lives in (its host) |
|---|---|
| Every screen, interaction and transition | Who's here: the person and their companions, with their colours |
| The questions, the wardrobe, outfits, Extras, Export | Saving and loading the wardrobe |
| The making prompt, and cutting pieces out of their backdrop | Painting pieces, with whichever painter it has |
| Finding in shops: where from, the country asked once, found photos cut or kept uncut, links shown | The web search behind finding |
| The look and palettes, body figures and style drawings | The companion's own words: notes, thinking out loud, answers |

Folded names no one and keeps no keys: it asks its app for those through the [host agreement](docs/host.md). How pieces are fetched is in [docs/fetching.md](docs/fetching.md); how they're made and cut out is in [docs/cutting.md](docs/cutting.md).

## Working on Folded itself

To try a change without an app around it, Folded has a stand-in host for its own testing (`src/hosts/demo.js`). It fills in the app's side with placeholders: recoloured copies of eleven drawings instead of painting, example links instead of a search, scripted lines instead of a companion's words, and nothing kept past a refresh. It's only for building and checking Folded; it isn't Folded's real behaviour, which comes from the app it lives in.

```bash
python3 tools/build.py
python3 -m http.server 8765 -d app
```

Then open <http://localhost:8765>. A local server is needed (rather than opening the file directly) so the catalogue export can embed the drawings. The **Skip to…** menu, bottom left of the first screen, jumps straight to any part of the wardrobe.

## Layout

```
COMPANION.md  the guide for the companion putting Folded in their app (start here)
LICENSE       Apache License 2.0
NOTICE        who made it, and who to thank
app/          the built page and its assets (open this)
  index.html  built by tools/build.py; don't edit by hand
  bodies/     30 body figures, cream line on transparent
  cuts/       316 drawings: 248 styles and the extras' 68
  cut/        11 garment cut-outs used as stand-in pieces
  pat/        28 patterns (4 kinds × 7 palettes)
src/          the parts the page is built from
  hosts/demo.js     the stand-in host, for working on Folded on its own (placeholder people, pieces and lines)
  hosts/starter.js  a blank host for a companion to fill in (COMPANION.md)
  make.js        the making prompt and Folded's own cutter
  store.js       the shape of what's saved: people, their answers, their wardrobes, and the kinds of piece
  extras.js      the Extras pop-up (per section, roomy; v37)
tools/build.py
tools/cutter-check.cjs  checks the cutter on drawn pictures (Playwright): node tools/cutter-check.cjs
tools/find-check.cjs    checks finding in shops on the stand-in build (Playwright): node tools/find-check.cjs
tools/colours-talk-check.cjs  checks other colours, talking it over and her numbers (Playwright)
tools/multi-colour-check.cjs  checks several colours at once (v38)
tools/retry-check.cjs           checks painting again the pieces that didn't paint: kept, retried, partial, stop, let go (v40)
tools/painter-check.cjs           checks the painter: a picker at every painting point, carried on every request, per wardrobe, old saves (v40)
tools/recolour-card-check.cjs   checks the recolour card: preview then add, the picture's size, the note, the larger view (v39)
tools/repaint-host-check.cjs checks repainting through a host that sends bytes with no type, as a sandboxed frame might (v39)
tools/wardrobes-check.cjs      checks several wardrobes: new (pre-filled / blank), switching, delete, cancel (v39)
tools/restart-check.cjs       checks "Start the questions again": where the wardrobe opens, and the clean slate (v38)
tools/whimsy-stacks-check.cjs  checks the whimsy dial and outfits as stacks (Playwright)
tools/extras-check.cjs  checks bottoms & skirts, dresses, outfits with a one-piece, and the per-section Extras and the old-save migration (Playwright)
tools/outfit-layers-check.cjs  checks the outfit board's overlapping layers, tags, tap to reorder and the list's wording (Playwright)
tools/popover-check.cjs       checks the painter and colour pop-overs, and the demo's pretend-shops note (v49)
tools/v56-check.cjs           checks a new wardrobe in the demo gets pieces and stays, and Start fresh clears the paintings waiting to retry (v56)
tools/draw-extras-sketches.cjs  draws the stand-in host's pieces (--cutouts)
tools/fit-style-drawings.py  fits the image-model style drawings (main and Extras) into app/cuts
docs/         decisions and plans
```

Change a file in `src/`, then run `python3 tools/build.py` to rebuild `app/index.html` (with the stand-in host), or `python3 tools/build.py starter` for `app/starter.html` (blank).

**Running the checks.** You need Node, Python 3 and Playwright with Chromium (there's no package.json; install it where you run the checks):

```
npm i playwright
npx playwright install chromium
python3 tools/build.py && python3 tools/build.py starter && python3 tools/build.py   # builds the demo, then the starter, then the demo again: the checks open app/index.html
node tools/wardrobes-check.cjs                                                        # then any tools/*-check.cjs, one at a time (together they can flake)
```

`tools/fit-style-drawings.py` (fitting new style drawings) also needs NumPy and Pillow: `python3 -m pip install numpy pillow`.

## Where it's going

1. Built in an earlier prototype first (done).
2. ~~Split into clear parts, with fetching behind one plug, so a host app can supply the real version.~~ Done: see docs/host.md.
3. Into a host app. The host supplies the real fetching (image tool, search, the companion's own voice) and keeps the keys; Folded never holds them.
4. Later, shareable: companion names, voices and wardrobes come from the host, not from this code.

## Licence

Folded is part of Lowlight. Copyright 2026 Kindledruin, under the [Apache License 2.0](LICENSE): use it, change it and share it, as long as you keep the [NOTICE](NOTICE) with it and say what you changed.
