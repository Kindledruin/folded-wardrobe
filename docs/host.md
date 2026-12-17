# The host agreement (draft)

Folded is the wardrobe. The app it lives in (any app with a companion in it) is the **host**. Folded asks the host for five things (and a few optional ones) and nothing else, so any app that answers them can carry Folded without changing it. A host registers itself as `window.FoldedHost` before Folded loads. `src/hosts/starter.js` is a blank one to fill in (build with `python3 tools/build.py starter`); `src/hosts/demo.js` is the stand-in host, with placeholders, that Folded is tested on by itself. Companions setting Folded up: start with [COMPANION.md](../COMPANION.md).

## The five things

```ts
type Host = {
  /** Who's here: the person and their companions. Folded hard-codes no one. */
  people(): Promise<Person[]>

  /** Everything saved, as one object (`snapshot()` in src/wardrobe.html: every person, their wardrobes, pieces, outfits). The exported wardrobe file is a different shape, built for reading (`jsonOf()`): see fetching.md, "Saving". */
  /** (v57) null only when nothing is saved yet. Saved but unreadable: reject, and Folded says so and refuses every save after it,
   *  so what couldn't be read is never written over. */
  load(): Promise<Saved | null>
  /** (v57) reject when it didn't go through (storage full, say): Folded tells them why and keeps what's on screen. */
  save(saved: Saved): Promise<void>

  /** Fetching, streamed so the companion can think out loud as pieces land (see fetching.md).
   *  purpose: 'first' (the thinking screen after the questions), 'more', 'new-section' or 'fill' (an empty section).
   *  whimsy (v32): 'plain' | 'extra' | 'whimsical', how far to go ("How far to go", below).
   *  Events: thought, piece, done, and (optional) starting and count, see "Talking while it paints" below. */
  fetchPieces(request: FetchRequest): AsyncIterable<FetchEvent>

  /** The companion's own words. */
  /** A conversation about one piece: each ask carries the talk so far (turns, oldest first) and the latest thing she
   *  said (text). Answer the latest; settle on 'keep' or 'swap' only once you have, else null (still talking). After every
   *  answer Folded gives her the box again, as often as she likes. A host from before v30 ignores turns, and its outcome
   *  is applied as it always was. */
  ask(who: string, about: 'question-piece', ctx: { reason, text, piece, turns?: { who: 'you' | 'them'; text: string }[] }): Promise<{ text: string; outcome: 'keep' | 'swap' | null }>
  /** Other colours, in a companion's own wardrobe when they decide: she asks for a piece in another colour, and they can
   *  say no. yes paints it (repaint, below), their way: replace it, or keep both. */
  ask(who: string, about: 'recolour', ctx: { piece, colour: Colour; colours?: Colour[] /* v38 */ }): Promise<{ text: string; outcome: 'yes' | 'no'; keep?: 'replace' | 'both' }>
  /** Other colours, anywhere she decides: whoever picked it is told, in one short line (shown under the piece). */
  ask(who: string, about: 'recoloured', ctx: { piece, colour: Colour, colours?: Colour[] /* v38 */, keep: 'replace' | 'both' }): Promise<string>
  ask(who: string, about: 'outfit', ctx: { wardrobe, section, count, attempt, pieces }): Promise<{ name, note, lines: string[], stack: pieceId[] }>
  //   stack (v32): piece ids from under to over; any piece can be worn over any other (a shirt over a tank, a top over a dress, two tops)
  //   a piece in ctx.pieces with withLayer: true only goes in with something over it (any piece later in the stack, shoes aside)
  //   a host from before v32 may still answer { parts: { top?, layer?, bottom?, shoes? }, order }: it's read into a stack, same rules
  ask(who: string, about: 'section-react', ctx: { name }): Promise<string>
  /** "Let them do it": a companion answers their own questions for their own wardrobe. ctx carries every choice the
   *  questions offer (figures, shapes, builds, families with their seven shades, styles by group, comfort, caps, ways);
   *  (v46) each style is { key, label, words }, words saying plainly what it is; on a man's set only the styles he'd be shown;
   *  heard(line), if given, is called with each line they say as they go. Folded keeps only answers it offers.
   *  A host with no companion to ask throws, and Folded offers going through the questions together instead. */
  ask(who: string, about: 'own-answers', ctx: OwnCtx, heard?: (line: string) => void): Promise<{ shape, build: 'slight' | 'medium' | 'full', shades: string[], styles: { [key]: 'love' | 'some' | 'never' }, comfort: string[], way?: 'make' | 'find' | 'both', lines: string[] }>

  /** Pictures: Folded hands over a cut-out, the host keeps it and gives back something to show. */
  keepImage(image: Blob): Promise<ImageRef>
  imageUrl(ref: ImageRef): Promise<string>

  /** The rendering tools the app can draw with (the painters). The chosen one is sent as `renderer` with every fetch AND every repaint (v40).
   *  cost?, door? (v40): short labels shown beside the name in the "Painted with" picker ("free tier", "API key"). slow? (v40): true for a
   *  painter that takes a long while on a big batch; Folded then says so once it is picked. All three are optional. */
  renderers?(): Promise<{ name: string; ready: boolean; cost?: string; door?: string; slow?: boolean }[]>
  /** The small lines that depend on whose wardrobe is open ("new from Rowan", "Kept. It's yours now.").
   *  picked: what's said when this wardrobe is picked, by whoever speaks for it (the companion themselves for their
   *  own; the person's companion for hers). answering (optional): their opening line while answering their own
   *  questions. chimes (optional): { [companionId]: line }, what another companion here says when this wardrobe is
   *  picked, in their own voice and colour (the companions can bicker). */
  voice(who: string): Voice
  /** A piece is gone and nothing else uses its picture: let it go. Called only after the save that no longer needs it.
   *  That includes starting fresh (Start the questions again → Start fresh): every piece in the wardrobe that's open,
   *  for that person only, goes at once, and each of their pictures nothing else uses is let go here. */
  forgetImage?(ref: ImageRef): Promise<void>
  /** Optional: a heavier cutter for found shop photos (see cutting.md). Folded's own is used otherwise. */
  cutOut?(image: Blob): Promise<{ blob: Blob; ok: boolean }>
  /** Optional: where the person is, for finding pieces in shops: their country, and its currency if the host knows it.
   *  Only those two, ever: never a town, an address or a name. A host that gives none (or answers null) leaves Folded to
   *  ask the person once, country only, and keep it with the wardrobe (Saved.place). */
  place?(): Promise<{ country: string; currency?: string } | null>
  /** Optional (v30): repaint a piece in another colour, through the same making path as fetchPieces, and with the same
   *  events (starting, thought, piece, done), for one piece: the same description, the same renderer, the new colour,
   *  staged with makePrompt and sent raw so Folded cuts it out. Without it, Other colours is only ever a quick look. */
  repaint?(request: RepaintRequest): AsyncIterable<FetchEvent>
  /** Optional (v30): a chat window of the host's own. If it's there, Talk about it and Question this open it, for that
   *  person and piece, instead of Folded's own box, and Folded applies the outcome it resolves with (null: nothing
   *  settled, or she closed it). Whoever answers there may settle on keep or swap at any point. */
  talk?(args: { who: string; piece: Piece; wardrobe: string; section: string; decides: 'them' | 'together' | 'you' | null },
    hear?: (outcome: 'keep' | 'swap') => { applied: boolean; text: string }): Promise<{ outcome: 'keep' | 'swap' | null } | null>
  /*  hear (v30): Folded hands the host a callback. Call it each time whoever answers settles on keep or swap, as often
   *  as they change their mind (the latest wins: a keep after a swap that hasn't gone yet stops it going). It says what
   *  Folded actually did, so the window can say so: applied false (the piece was replaced or sent away, or its wardrobe
   *  is gone) means nothing changed. Once hear has been called, the outcome the promise resolves with is ignored; a host
   *  that never calls it gets the old way, the resolved outcome applied once. */
  /** Optional (v31): stop the work behind a fetch she stopped. Every fetch request carries fetchId; when she presses
   *  Stop, Folded stops waiting at once (nothing more lands), calls the iterator's return(), and then stop(fetchId), so a
   *  host can cancel a turn that's still thinking and start no more paints. A picture that still arrives is let go. */
  stop?(fetchId: string): Promise<void>
  /** Optional (v34): whether this host can find pieces in shops right now (a search that's switched off, no connection).
   *  The Extras pop-up asks, and offers only "Draw them" when it's false; a host without it is taken as able, as the main
   *  questions do. A fetch that asks to find on a host that can't should simply draw (as it already does). */
  canFind?(): boolean | Promise<boolean>
  /** Optional: opens a found piece's shop page (https) in the person's browser, for a host that shows Folded somewhere
   *  it can't open a window itself (a sandboxed frame). Without it, the link is an ordinary one (new window, no opener). */
  openLink?(url: string): Promise<void>
  /** Optional (v42): tell Folded that who's here changed, without reloading it. Folded calls this once, to give you a callback (any number of
   *  callers can register, and the callback takes no arguments). Call it whenever the people() answer would now be different (a companion
   *  taken out of the app, or brought in), and Folded asks people() again and updates in place: the person tiles on the first question
   *  (only while she is on that step), the companions beside the questions, and the wardrobe's person switcher. Nothing she has answered
   *  is lost, and nothing reloads. If the person she is answering for left, her answers are kept and she is told so plainly (bringing
   *  pieces waits until they are back); if the open wardrobe's person left, the first person's opens, as on load, and everything saved for
   *  the one who left stays in every save. A person (kind: 'person') is never removed. A host without it works as before: Folded learns who
   *  is here when it opens, and a host that must show a new list can reload Folded. The return value is ignored. */
  onPeopleChanged?(changed: () => void): void
}

type Person = { id: string; name: string; short?: string; initials?: string; kind: 'person' | 'companion'; figures: 'f' | 'm'; companion?: string; companions?: string[] /* v52 */; decidesByDefault?: 'them' | 'together' | 'you'; colour?: string; photo?: string /* v53 */ }
// companion: on the person, which companion speaks to them in their wardrobe (Rowan, for Sam)
// companions (v52, optional): on the person, every companion who can speak in their wardrobe, in order: ['Rowan', 'Jude']. Without it the
// old `companion` alone is a list of one, exactly as before; with both, `companion` comes first and the rest follow. Ids that aren't companions
// in `people()` are ignored. With more than one, her wardrobe shows a small "who to ask" picker under the tabs (Rowan | Jude; the first is
// picked), the picked companion's name goes on the answers, and Folded adds `to: companionId` (the one she picked) to the context of
// ask() and talk() for her wardrobe, beside `who` (still her id). Answer as `to` when it's there. With one companion `to` is never sent,
// nor on repaints.
// (v59) Who's with her: above her questions the names are toggles; she ticks any of them (one, two or all; never none; all to start, or
// what her open wardrobe kept), and the ticked ones take turns asking. Her first fill carries `with: [companionId, ...]` and the wardrobe
// keeps it as its `with`. After that, her Bring me more / new-section / fill / extras fetches carry `with` when two or more are with her
// (share it between them, each their own), or `to` when one is. "Asking:" offers only those with her. The first screen's chime
// (voice(whose).chimes, keyed by companion id) comes only from a companion here who isn't with her.
// colour (v44, optional): `#rrggbb`, the colour this person has in your app. On a companion, Folded uses it wherever it colours them (their
// face on the first question, their name beside the questions, their lines, and the name on each line they say while a wardrobe fills),
// in place of its own three tones (green, blue and rose, by order). Without one (or with anything that is not `#rrggbb`) Folded keeps
// its tones exactly as before. Folded shows the one colour on dark (the questions, the room) and on light (the wardrobe), so it works
// out a light tint and a deep shade itself and keeps text at 4.5:1 or better on each; pale yellows and deep navies are fine. A person's
// own colour (kind: 'person', v52) marks only that person: a dot on their name in the wardrobe's switcher, their face on the first question,
// and "You" in the talk, in place of Folded's default for them. It never recolours the page. Same readability rule: text only where it holds 4.5:1,
// otherwise the dot. To change one live, call the
// `onPeopleChanged` callback; Folded asks `people()` again and the names and faces on screen update with no reload.
// photo (v53, optional): a picture of this person, for display only. A `data:image/...` URL (png, jpeg, webp, svg and so on), a `blob:` URL, or an
// `https://` URL; anything else (plain http, javascript:, a relative path, over about 3 MB) is ignored as if you'd given none. Wherever Folded shows
// someone's initials or round tile it shows the photo instead, cropped round to fill: their tile on the first screen, the faces and the speaker
// chip above the question (and on the looking screen), the wardrobe's person switcher, and the who-to-ask picker. Without one, or if it fails to
// load (a bad URL, a revoked blob, an image that isn't one), nothing changes: the initials and colour, or in the switcher and picker just the name and
// the colour dot. Folded never sends it anywhere: it's not in any request to you, in what's saved, or in an export. Square works best (it's cropped to
// a circle from the middle); keep it small (a 128px thumbnail is plenty) and, for a blob URL, keep it alive while Folded is open.
// decidesByDefault: on a companion, how their own wardrobe goes when the questions start: 'them' (they answer their
// own questions and choose; she can question anything) or 'together' (she goes through the questions). She picks
// either on the first screen; it's saved as that wardrobe's decides, the same switch the wardrobe shows.
type Piece = { id, type: Kind, name, fam, img: { src, filter? }, w?, styles?: string[], note, isNew, withLayer?: true, source: null | { kind: 'found', label, shop?, url?, price?, drawnFromListing?: true, linkOnly?: true }, made?: { colour?, fabric?, details?, fit? }, by?: companionId, sec }
// Kind (v34): 'top' | 'layer' | 'bottom' | 'dress' | 'shoes', and the optional extras 'accessory' | 'sleep' | 'swim' | 'under'
// (see "Dresses, skirts and extras", below). A save from before v34 only has the first four and loads unchanged.
// by (v31): which companion brought it, when more than one chooses ("More than one choosing", below)
// drawnFromListing / linkOnly (v31): a find that came with no photo ("A find with no photo", below)
// made (optional): the words a drawn piece was painted from, kept by the host if it likes, so a repaint uses the same
// description in a new colour. Folded keeps it with the piece and hands it back; it never reads it.
type Colour = { name: string; hex: string; fam: string }   // 'deep blue', '#2B4566', 'Blues' (one of Folded's families)
type RepaintRequest = { purpose: 'recolour' | 'listing' | 'retry' /* v40: paint a described piece again */ /* v31: draw a find with no photo from its listing */; who; decides; section; wardrobe; trend; renderer; profile; how: 'make';
  plan: [{ type, count: 1, chosen: true }]; piece: Piece; shown: string /* its colour as it shows, a hex */; colour: Colour;
  keep: 'replace' | 'both'; told: boolean /* true: they were asked (recolour), so don't tell them again */; whimsy?: 'plain' | 'extra' | 'whimsical' /* v32: the piece's own level; plain for a find */ }
// Several colours at once (v38): she can tick any number of swatches on a piece, and each ticked colour is its own `repaint`
// (this same request, one colour each, three running at a time, each landing as its own piece). `colours` on the two asks is the whole
// set in the order ticked, and `colour` is still the first, so a host that predates `colours` still reads a valid ask (it answers
// about the first colour; Folded paints every one it says yes to). 'recolour' is asked once for the whole set, not once per colour,
// and its `keep` answers for the set: 'replace' swaps the original out (the first colour that comes in takes its place, its id and
// "with a layer", and the rest are added beside it; "with a layer" goes only to the piece that takes its place), 'both' keeps it. Each colour lands, and is saved, as soon as its own repaint finishes. A repaint that finishes after the wardrobe was cleared or reloaded is dropped, and its picture let go through `forgetImage`. 'recoloured' is likewise one ask for the set. One colour
// failing (the iterator throws, or sends no piece) loses none of the others; if none comes in, nothing changes. Every request's
// `keep` is the same for the set, and only one of them replaces the original.
// keep: replace puts the new picture on the same piece (same id, so outfits keep it, and its "with a layer"); both adds a
// new piece beside it, marked new. A found piece is never replaced: Folded only offers keep both for it, and the repaint
// is a drawn version beside it (source: null, no link or price), said so on the piece. A piece sent away while it was
// painting isn't brought back: a replace is dropped, a keep both still arrives as a new piece.
// source, for a found piece: label and shop are the shop's name, url its https page for the piece (shown as a link on the
// piece), price as the shop gives it (in the person's currency where it can be). A drawn piece is source: null.
// withLayer: kept "Only with a layer" (a sheer top, a thin tee): only ever worn with something over it. It's on the piece
// wherever Folded hands pieces over (have in a fetch, pieces in an outfit ask, the saved wardrobe, a wardrobe file).
// An outfit that uses one must have something over it in its stack (any piece later in the stack, shoes aside; v32, before
// that it had to be a piece from Layers): Folded won't save one without, and an 'outfit' answer should put something
// over it, or leave that piece out. Folded drops a piece from an answer that has nothing over it.
// whimsy (v32), on a piece: 'extra' or 'whimsical', set when a drawn piece was made at that level ("How far to go", below).
// Folded stamps it itself from the request when the host doesn't: never on a find, never plain, never more than was asked.
type Outfit = { id, name, note, sec, by, stack: pieceId[] }   // v32: a stack, under to over; no duplicates
type Saved = { version: 2, started: boolean, last?: personId, place?: { country, currency? }, people: { [id]: {
  decides, current: wardrobeId, profile?, caps?, way?, where?,  // their answers from the questions
  extras?, extrasStyles?,  // v34: what she chose in the Extras pop-up (her answers so far, which pre-fill the next section's). v37: extrasMore moved onto the section
  wardrobes: { id, name, trend, sections: SectionSaved[], pieces: Piece[], outfits: Outfit[], whimsy?: 'plain' | 'extra' | 'whimsical',
    answers?: { profile?, caps?, way?, where? } /* v39 */ }[] } } }
type SectionSaved = { name, custom, own?: SectionOwn,
  // v37, all optional, all about this section's extras ("Extras belong to each section", below):
  level?: 'scruffy' | 'everyday' | 'smart' | 'dressed', needs?: ('warm'|'dry'|'move'|'dirty'|'photos'|'pack')[],   // how dressed up it is and what it needs to do, as when it was made
  extras?: { [kind]: { on: true, how, n, whimsy } },    // this section's own how / how many / how far to go for each extra it has brought
  extrasStyles?: { [styleKey]: 'love' | 'some' | 'never' },  // its own love / sometimes / never on the extras' styles
  extrasMore?: true }                                   // legacy (before v40): its old "Show more". Kept if a save has it, never read or written now
// own (v36), on a section: its own styles & colours, `{ shades?: '#rrggbb'[], avoid?: '#rrggbb'[], styles?: { [mainStyleKey]: 'love' | 'some' | 'never' }, comfort?: string[] }`,
// only the fields that differ from her answers in the questions ("A section's own styles & colours", below). Absent on every older
// save. A host that stores the object whole needs to change nothing. (Before v37, a section made for an extra carried `extra: 'accessory'` and so on;
// Folded reads those on load and moves their pieces into the home section, so a host never sees the marker written again.)
// profile.shadeList and profile.avoid (v36): the shades picked and avoided in the questions (codes), kept so a section's pop-up can show them. Folded keeps it and
// never sends it: the request's `profile.shades` is the count, as it always was.
// answers (v39), on a wardrobe: the questions' answers a wardrobe made with "Make a new wardrobe" was made with, so its numbers, shades and styles stay its own. Absent (every older save, a person's first wardrobe), the wardrobe reads the person's profile, caps, way and where as before. A host that stores the object whole changes nothing; one that drops the field just gives that wardrobe the person's answers. Several wardrobes, deleting one (its pictures go through forgetImage after the save) and switching need nothing new from a host.
// whimsy: on a wardrobe (v32), the last dial she chose there, so it's remembered. Absent reads as 'plain'.
// outfits (v32): an outfit used to keep parts by type ({ top?, layer?, bottom?, shoes? }). Folded still reads those, and
// puts them in a stack in the order shoes, bottom, top, layer (nothing lost), and saves them back as stacks. A host that
// stores the object whole needs to change nothing. The exported wardrobe file's outfits carry `stack` (keys, under to
// over) beside the older `keys` and `pieces`; an older file is read by those.
// place: the country the person typed, only when the host gave none (place()). where: where they like found pieces from
// ('near', 'ships', 'anywhere', at least one; near and ships to start).
// started: the questions have been done, so Folded opens straight into the wardrobe until someone chooses to start again.
// trend: the kind of fashion a wardrobe is for ('everyday' for now). A version 1 save is read as one wardrobe called Everyday.
// img.ref on a piece is what keepImage handed back; Folded asks imageUrl(ref) for something to show each time it opens.
```

### Dresses, skirts and extras (v34)

**Bottoms & skirts.** The `bottom` kind keeps its key and is labelled "Bottoms & skirts" everywhere in the UI. A skirt is a
bottom: tell the companion so (plan and outfit asks), have them bring skirts for it, and `makePrompt` words it as "a pair of
trousers, jeans or shorts, or a skirt". The questions' styles already have Trousers and Skirts groups; both feed it.

**Dresses & one-pieces.** `dress` is a main kind (dresses, jumpsuits, playsuits, overalls), in the questions and the first fill
beside the others with its own number (5 to start, 0 to leave it out), and in every section, Bring me more, a new section and an
empty section's card. The Dresses styles in the questions are its styles. Drawn whole, flat lay, the same rules as any garment.
Every `plan` entry can now be `top | layer | bottom | dress | shoes`, and a request can carry (below) `accessory | sleep | swim | under`.

- **In an outfit a one-piece stands in for a top and a bottom.** A stack with a dress and no top or bottom is a whole outfit
  (a dress and shoes is enough). You can still layer over it (a layer, or a top), and "only with a layer" works as it always did.
  A host answering `'outfit'` can use a dress anywhere in the stack; Folded's default place for one is over the shoes and bottoms,
  under the tops and layers. A host from before v34 never sees one and works as before.

**Extras.** Optional, and never part of the main questions or the first fill (which stays clothes only). Four of them:
**Accessories** (bags, belts, hats, scarves, ties, wallets, jewellery; v49: sunglasses, hair accessories, gloves, tights, socks), **Sleep & lounge**, **Swim**, and **Underwear & lingerie**, which is
an ordinary card (v40: it used to be behind "Show more") and is never preselected. Since v37 they belong to each section; see
"Extras belong to each section (v37)", just below. Each kind is offered in one roomy pop-up, `src/extras.js`
(it carries its own stylesheet), reached from the wardrobe only (v35: nothing about them is in the questions any more).

- **Accessories can go on the end of an outfit stack**, never required: Folded's default place for one is last, and the picker offers an
  Accessories tab only once there are some. An accessory never counts as "something over" a piece kept only with a layer (a bag over
  a sheer top doesn't cover it); neither do shoes.
- **Sleep & lounge, swim and underwear never go in an outfit** and are never in the `pieces` an `'outfit'` ask is given.

**Painter and cutter** (`FoldedMake.makePrompt`): the kind's own words (a "one-piece", an "accessory (a bag, belt, hat or cap, scarf, tie,
wallet, piece of jewellery or watch, sunglasses, gloves, hair accessory, tights or socks)" (v49), "swimwear", "underwear or lingerie"), flat lay, the keying background, framing and light lines unchanged.
An accessory is shown on its own, "never worn, held or modelled by anyone". Underwear & lingerie is a plain flat-lay product shot,
"never shown on a body, a mannequin or a bust, and nothing about it suggestive". **A shop's photo of underwear is never kept**: a find
of that kind is always drawn from its listing (or kept as a link card), however the photo looks, because it could be on a body.
Nothing else about finding changes (the same cutter, real links, where and place, nothing private in a search).

### Styles: new options, plain words, and a man's set (v46)

**New style keys.** The questions' styles gained two groups, **One-pieces** (`jumpsuit`, `playsuit`, `overalls`, `boilersuit`), beside Dresses,
and **Prints & patterns** (`plain`, `stripes`, `check`, `floral`, `graphic`, `animal`, `polkadot`), and new options in the others:
`bandcollar`, `campcollar`; `oxford`, `campshirt`, `rugby`, `quarterzip`, `waffle`, `singlettop`, `corsettop`; `embroidery`, `contrast`,
`patches`, `distressed`, `quilting`, `bows`, `mesh`; `tailoredtrousers`, `carpenter`, `linen`; `mermaid`; `sundress`, `mididress`, `kaftan`;
`harrington`, `trucker`, `coach`, `waxed`, `fleece`, `rainshell`, `puffervest`; `desertboots`, `hikingboots`, `boatshoes`, `brogues`, `slides`, `uggs`.
The full list, with labels, is `STYLE_GROUPS` in src/store.js. A one-piece style is a `dress` kind: bring it as `type: 'dress'`, named for
what it is ("Navy linen jumpsuit"). A piece whose name says jumpsuit, playsuit, overalls / dungarees or boilersuit is kept as a `dress` even
if it was sent as a top or bottom, and `makePrompt` tells the painter plainly which one-piece it is.

**`profile.styleNames`** (new, beside `profile.styles`): `{ [styleKey]: string }`, each style she answered in plain words ("Harrington jacket:
a short zip jacket with a stand collar and a checked lining", "Wrap neckline"). Use these words in what you tell the companion and the
painter, rather than a key. Treat them like any text from Folded (cap, strip). A host that ignores it reads the request exactly as before.

**A man's set.** On the men's figures (the person's `figures: 'm'`, or "Show the other set"), for anyone but your person (`kind: 'person'`),
the feminine-coded styles wait behind a switch, "Real men wear ruffles". Nothing changes in a request: `profile.styles` carries everything
she picked, hidden or not (off only hides). The saved profile keeps `set` ('f' or 'm') and, when the switch is on, `allStyles: true`; a host
that stores the object whole needs no change, and neither is sent in a request.

### Styles: the second batch (v47)

**56 more style keys**, 239 in all, in the same twelve groups (no new group). For everyone: `funnel`; `linenshirt`, `muscletee`,
`sweatervest`, `waistcoat`, `shacket`; `barrel`, `kickflare`, `sweatpants`, `bermuda`, `cargoshorts`; `varsity`, `suede`, `duffle`,
`teddycoat`, `raincoat`; `combatboots`, `cowboyboots`, `hightops`, `platformsneakers`, `oxfordshoes`, `clogs`, `espadrilles`; `athletic`;
`rawhem`, `fringe`, `studded`, `toggles`; `camo`, `paisley`, `tiedye`, `houndstooth`, `gingham`. Behind the switch on a man's set (shown to
everyone else): `keyhole`, `plunge`, `laceup`; `lantern`; `peasant`, `wraptop`, `bralettetop`; skirts `bubble`, `handkerchief`, `skort`;
dresses `babydolldress`, `corsetdress`, `sweaterdress`, `cocktail`, `gown`; `platforms`, `wedges`, `kittenheels`, `strappysandals`,
`maryjanes`; `sequins`, `puffshoulders`, `feathers`.

**Keys that look renamed are on purpose.** The extras already use `teddy`, `studs`, `bralette`, `babydoll` and `strappy`, and the main
styles already have `oxford` (the shirt), so these are `teddycoat`, `studded`, `bralettetop`, `babydolldress`, `strappysandals` and
`oxfordshoes`. `profile.styleNames` says each in plain words, and the close neighbours say which they are (a corset top is the top alone,
a corset dress has a skirt; puffed sleeves are short, puffed shoulders stand up on a fitted sleeve; platforms are dressy, platform sneakers
are trainers). Nothing else in a request changes.

### Styles: the third batch (v49)

**Nine more style keys**, 248 in all, in the same twelve groups. For everyone: jackets `poncho`, `kimonojacket`, `gilet`; trousers
`palazzo`, `harem`; footwear `thongs`, `gumboots`. Behind the switch on a man's set: `tubetop`, and the skirt `cargoskirt` (with Skirts).
**Nine more accessory keys** (`extras: 'accessory'`): `sunglasses`, `buckethat`, `beret`, `headband`, `hairclips`, `gloves`, `tights`,
`socks`, `corsetbelt`. No key clashes with another, so none is renamed. `profile.styleNames` says each plainly; `thongs` are the
Australian flip-flops ("a flat rubber sandal with a Y-shaped strap and a post between the toes (footwear, never underwear)"): use those
words, not the key, with the companion and the painter. Nothing else in a request changes.

### Folded's own pop-overs, and a note for pretend finding (v49)

**Nothing changes in what you receive.** The painter pickers (`select[data-painter]`) and the recolour card's any-colour wheel are now
Folded's own in-page pop-overs (Android opened the system's). The native controls stay, hidden, and choosing sets them and fires the same
`change` / `input` event, so the painter name and the colour code reach `fetchPieces` and `repaint` exactly as before.

**`findNote`** (optional, a string on the host): a short note Folded shows wherever finding happens (the questions' fetching step when
finding is on, the looking screen, and a found piece's close-up). Only for finding that isn't real: the demo host sets "Pretend shops: in a
real app, this searches real ones." A real host leaves it out and nothing is shown. Folded never guesses which host it is.

### Layering on the outfit board (v37)

Nothing in the host changes: an outfit is still `stack: pieceId[]`, under to over, and an `'outfit'` answer is read as before. What changed is how
Folded shows it. Pieces worn on the same part of the body (tops, layers and dresses together; bottoms together) overlap on the board in the
order of the stack: the one worn under sits behind, a little smaller and up and to the left, the one worn over sits in front of it, down and to the
right, each tagged "under", "over", "over 2"…. Tapping a piece (or pressing Enter on it) brings it one step further out; the list under the name
says it in words ("On top", "Underneath", "Underneath that"; "On the legs", "On the feet" and "To finish" for bottoms, shoes and accessories; the further out / further in buttons move a piece only within its own area) with "Further out" / "Further in"
buttons. Saved outfits and the companion laying one out use the same look. "Only with a layer" works as before, and is marked on the board.

### Extras belong to each section (v37)

Before v37 each extra was one shared section for the whole wardrobe ("Accessories"), and its blank card showed only on the first
section. Now **every main section** (Casual, Formal, Goth, Work… any section she made too) ends with its own optional cards after its
Shoes: **Accessories, Sleep & lounge, Swim**, and **Underwear & lingerie** just before Sleep & lounge (in the order Accessories, Underwear & lingerie, Sleep & lounge, Swim).

- **A blank card** is dashed, says what the kind is for and "Optional", and shows only while nothing is being filled and the section has
  pieces. Pressing it opens the pop-up for that kind **in that section** ("Accessories for Formal"). The pop-up is roomy: up to 880px
  wide and 88% of the window tall (near full screen on a phone), the styles open with big sketches and easy love / sometimes / never
  buttons, and a footer that stays put while the rest scrolls. Escape, the focus trap and the arrow keys not reaching the carousel are as before.
- **What she picks is brought into that section.** Formal's accessories are formal, Casual's casual. They are pieces of that section
  (`type: 'accessory'`, `sec: 'Formal'`), shown as their own slides after its Shoes (the same look as the blank card they replace); there is no
  separate "Accessories" section. A filled kind's blank card is gone. Sleep, swim and underwear are never in an outfit; a section's
  accessories can be, at the end of the stack, as before.
- **Her choices are the section's own**, kept on the section (`extras`, `extrasStyles`, above) and nothing else: a card opens pre-filled with this section's own choices, or blank (v40). The person-level
  `people[id].extras` / `extrasStyles` are only read from older saves for queued extras and never written; a new wardrobe, a fresh start or another section never inherits them.
- **The request** is an ordinary fetch for that section, and its shape does not change: `purpose: 'more'`, `section` the **parent
  section** (`'Formal'`), `plan: [{ type: 'accessory', count, chosen: true }]`, `how`, `whimsy` as chosen for that kind, `extras: 'accessory'`
  (so the host knows these are accessories for that section), plus, as in any request for a section, `level` and `needs` (the section's, as
  when it was made; **left out** where none is stored, as for every older section, so a host must not assume them). The `profile` is the section's: its own shades,
  colours to avoid and comfort apply (v36 "own"), its main styles never do, and `profile.styles` carries only that kind's styles, from this
  section's `extrasStyles` (else her answers so far). Bring me more inside an extras slide is the same, `purpose: 'more'`, with `extras`,
  `level` and `needs` (when stored) added. **No new field is needed.** (Before v37 the first fetch used `purpose: 'new-section'` and the extra's own name as `section`.)
- **Migrating old saves.** A save with the old global extras sections ("Accessories", "Sleep & lounge", "Swim", "Underwear & lingerie",
  marked `extra: '...'`) is read as follows, on load, with nothing deleted: their pieces (same ids, kinds, pictures, notes and tags) move into
  the **home section**, the first main section that has pieces (else the first main one; if there is no main section at all they stay as
  ordinary sections), outfits kept in them move too, the emptied extras sections go, the legacy `extrasMore` still moves to the home section (kept, harmless,
  or if there was any underwear), and her answers so far are untouched. It is the same for a wardrobe file from before v37 and for a v1 save.
  A v34 save's queued extras (`extras[kind].queued`) are brought once, into the home section, and cleared only once they came in.
- **A wardrobe file carries them** (v37): each exported section includes its `own`, `level`, `needs`, `extras`, `extrasStyles` and `extrasMore`, read back through the same checks on import. Underwear & lingerie pieces need nothing set on the way in, and count in a section's tab and subtitle like any piece (v40).
- **The wardrobe-name menu no longer has an "Extras" entry** (v37): they come from the cards, in the section they are for.

### A section's own styles & colours (v36)

A section can have answers of its own, set from the new-section card ("Styles & colours for this section", under "How far to go")
or later from the section's own line under the tabs ("Styles & colours", beside Rename). The pop-up opens filled in with the answers
a fetch for that section would use today, and she changes only what is different. They are kept on the section (`sections[i].own`,
above), **never in the person's main profile**, and a small dot on the section's tab says it has them ("Back to my usual answers" clears them).

**The request does not change shape.** Every fetch for that section (the first fill of a new section, Bring me more, an empty section's
fill, and a repaint of one of its pieces) sends the same `profile` object as always, with exactly the fields she changed put in place of
the main ones:

| `profile` field | normally | in a section with its own |
|---|---|---|
| `shades` | the count she picked in the questions (a number) | an array of `#rrggbb` strings, the shades this section can use |
| `styles` | her main styles (love / some / never) | her styles for this section, whole (the same main style keys) |
| `avoid` / `shadeNames` / `avoidNames` | as above | the section's own, in place of the main ones |
| `nevers` | how many nevers | recounted from the section's styles |
| `comfort` | the comfort chips she chose | the comfort chips for this section |

**Names, and colours to avoid (v36).** The palette has a tenth row, "Blacks & whites" (black, charcoal, white, cream), in the questions
and in a section's pop-up, and every shade has a hand-written name (v39: "celadon", "steel blue", "oxblood", "espresso", "charcoal"; the full list is in src/store.js, SHADE_WORDS; a host that filters names should allow those, not tint + family). The questions
let her mark shades or a whole colour family to avoid (optional, never a step); a shade is never both picked and avoided. Every request's
`profile` now also carries, whenever Folded has them:

| `profile` field | what it is |
|---|---|
| `shadeNames` | `string[]`: plain names of the shades she would wear (same order as her section's `shades` codes, or her picks in the questions) |
| `avoid` | `'#rrggbb'[]`: shades to avoid; absent when nothing is avoided and nothing ever was |
| `avoidNames` | `string[]`: plain names of `avoid` |

`shades` is unchanged (the count in the questions' own requests and a main fetch; the section's codes when it has its own), so an older
host that ignores the new fields reads the request exactly as before. A save from before v36 has no shade list, so its requests have none
of these three. A host must treat all three as untrusted text: cap the count and length and strip anything odd before showing them to a
model. In `own-answers`, `ctx.families[].names` gives the names beside `shades`, and an answer may add `avoid: string[]` (palette codes only,
never one also in `shades`); Folded keeps only palette shades.

Left alone, always: `shape`, `build`, `shapeLine` (about the body, not what a section is for), and `who`, `how`, `renderer`, `answeredBy`
(about the person or the fetch). A host that already reads `shades` as either a number or an array of hex codes (a common shape for it
`profileLines` does) and `styles` / `comfort` as it does today needs **no change**. (v37: an extras fetch for a section takes that section's colours and comfort too,
and still sees only its own kind's styles, from that section's extras answers, never the section's main styles.) One person's section answers are never in another person's request
(they live in that person's own wardrobe data); a wardrobe's are never in another wardrobe's.

### Talking while it paints

A piece can take a while to draw, and Folded shouldn't go quiet while it does. Two optional things help, and a host that sends neither keeps working exactly as before:

```ts
type FetchEvent =
  | { kind: 'thought'; text: string; skipped?: boolean; mark?: 'kept' | 'binned' | null; who?: companionId }
  | { kind: 'starting'; type?: string; aside?: string; who?: companionId }   // optional: a piece has started
  | { kind: 'count'; of: number; brief?: string }            // optional: how many are actually coming (and, v53, the section's brief if it had none)
  | { kind: 'piece'; piece: Piece; raw?: Blob; cut?: boolean; aside?: string; who?: companionId; told?: boolean }
  // raw and piece.img are both optional for a found piece (v31): see "A find with no photo"
  // who (v31): which companion said it or brought it, when more than one is choosing
  | { kind: 'done'; made?: number; found?: number; wanted?: number }
```

- **`aside`**: one short line in the companion's own voice, what they'd say as this piece goes on the rack ("On the rail. Next."). Under about 100 characters; Folded clips at 140. Send it on `starting` so it shows as the piece begins; it can ride on `piece` instead, and shows as that piece lands. The same line twice running shows once. On the first fill (`purpose: 'first'`), hint, don't name it: the pieces are a surprise.
- **`starting`** with no aside is fine: it just says work is going on.
- **A section's brief (v53).** Every section can carry a `brief`: a short text (at most 900 characters; `<`, `>` and backticks are taken out) saying what the section means, so "Formal" doesn't come back smart-casual. **FetchRequest `brief?: string`**: Bring me more, a new section, an empty section's fill, a section's extras, and the recolour and retry repaints of its pieces carry the section's brief when it has one. The first fill is for the wardrobe's first section only (the request's `section`; every piece returned lands there, whatever section it names), so it carries no brief, and neither does a `purpose: 'listing'` repaint. The field is left out when the section has none. Follow it when it's there: it is what the section means, in her words or yours. **Plan result `brief?: string`**: when the request carried none, you may write one and send it on the `count` event (Folded reads it from any event of the fetch, the first that has one is enough, for Bring me more, a new section, a fill and extras; a first fill or a repaint keeps none); Folded keeps it for that section only if the section still has none, and never over one that's there (she can edit it herself under the section's "View the prompt", and, v55, write it on the new-section card before the section is made, so its first fetch already carries it). To keep the paint prompt short, hand it on: `makePrompt(piece, { nevers, whimsy, brief: request.brief, section: request.section })` adds one line, "Section: Formal: <brief>" (the brief cut to 240 characters there), and nothing when there is none.
- **`count`**: how many pieces are actually coming, once the host knows (say the companion decided tops already have enough and is only bringing bottoms). Send it before the first piece. Folded's counter then waits for that many, not for what was asked. Only ever fewer than asked, and more than none; anything else is ignored.
- **While pieces are still coming**, Folded keeps a quiet sign of it under the last line (three soft dots in Bring me more and a new section; the pulse beside the companion's name on the first fill), and takes it away when `done` comes, so the thinking never goes still before the last piece is in.

### A find with no photo (v31)

Finding is the companion's job, with their own web tools, on whatever model they're on. A host never goes hunting: it
never opens a shop's page to scrape a photo. It may fetch a photo link the companion actually handed over (that's
showing what they found), but plenty of shops won't show their photos to a companion's tools. So a found piece can come
**with or without a picture**:

- **With one**: `raw` (or `piece.img`), cut or kept uncut as before (cutting.md).
- **Without one**: no `raw` and no `img`, but a real https product page (`source.url`), the shop, and the price if it
  has one, plus `piece.made`: the companion's words for the actual product, exactly as the shop lists it (colour,
  fabric, details, fit). Folded keeps it, never drops it:
  - **If the host can paint** (`repaint`), Folded asks it to draw the piece from the listing: `repaint({ purpose:
    'listing', piece, listing: { type, name, colour?, fabric?, details?, fit? }, plan: [{ type, count: 1 }], how:
    'make', who, renderer, … })`. Paint it like any made piece (`makePrompt`, sent raw). Folded cuts it out and keeps
    the source as it was (`kind: 'found'`, shop, url, price) with `drawnFromListing: true`. The piece says "drawn from
    the shop's listing", the link still opens the real product, and Other colours treats it as a find (keep both only).
  - **If it can't** (no `repaint`, or nothing came back), Folded makes a small link card in its place (a paper tag in
    the piece's colour family, with its name, shop and price, and "Link only"), kept like any picture, with
    `linkOnly: true`. The companion's note stays with it.
- Whoever's thinking out loud says so, plainly, once per fetch (and for every link card), and the closing count says
  how many finds were drawn from the listing. A host that has already said it in its own words sends the piece with
  `told: true`, and Folded doesn't say it again (a link card is still said). The listing repaint carries the fetch's
  `fetchId`, so a stopped fetch paints nothing more. A find with no real product page is never kept: there'd be nothing to
  show that it's real.

### Stopping a fetch (v31)

Every fetch (Bring me more, a new section, an empty section's card, the first fill) has a plain **Stop** while it
runs. Stopping ends it at once: the pieces already in stay, nothing more lands, the dots go, and a line says it was
stopped. Folded tells the host two ways: it calls the iterator's `return()` (an async generator is only told once it
next yields), and `stop(fetchId)` if the host has it, which should cancel whatever is still working (a turn still
thinking, paints not yet started). A paint that can't be cancelled can still finish: Folded lets that picture go
(`forgetImage`) rather than hang it.

### More than one choosing (v31)

When more than one companion is with her, a host may have each of them choose: split her numbers between them (her
total is still exactly what she chose), let each plan their share in their own turn, and stream both. Every `thought`,
`starting` and `piece` can carry `who` (a companion's id). Folded shows each line with that companion's name, in their
own colour (the same colours as the first screen), and each piece keeps who brought it (`by`): its tape and panel say
"new from Jude" rather than whoever usually speaks. A host that sends no `who` works as before. Each companion's turn
is their own: a host shouldn't hand one companion anything private of another's.

### How far to go (v32)

A three-step dial on Bring me more and on a new section (and on the first fill, with the questions' way of fetching; an
empty section's card uses the wardrobe's last choice): **Plain** (as before), **A little extra** (an unexpected trim, a
strange button, a colour she wouldn't have picked) and **Wonderful, weird and whimsical** (the renderer let loose:
fantastical touches, odd shapes, things that probably shouldn't exist but she'd wear). It starts on Plain, and the last
choice is remembered per wardrobe (`wardrobe.whimsy`). Every fetch carries it: `whimsy: 'plain' | 'extra' | 'whimsical'`
(absent means plain, for a Folded from before v32). It's for the host in two places:

- **What the companion plans**: tell them how far to go. Plain is as before.
- **What the painter is told**: `FoldedMake.makePrompt(piece, { nevers, whimsy })` (nevers: a list of words, see COMPANION.md, "The image prompt") adds creative-licence wording for the two
  upper steps, and nothing for plain, so the prompt is exactly what it was. The licence is for the garment alone. At every
  level, with no exceptions: her nevers are never, comfort still counts, it's one garment, and the keying background,
  framing and light lines are unchanged, so the cutter still works.

A piece drawn at extra or whimsical wears a small tag ("a little extra" / "whimsical") and the companion's note says what
they were going for (the host writes the note; Folded sets the tag, `piece.whimsy`, from the request unless the host sets
a lower one). Finds (real shop pieces) are not changed by the dial, except that whimsical can steer what a companion
looks for; they carry no tag. A repaint (`repaint`) carries the piece's own level as `whimsy`, so a whimsical piece
painted in a new colour stays whimsical; a find's drawn version, and a listing, are plain.

### Her numbers (v30)

Every `plan` entry Folded sends carries `chosen: true`: she set that number herself (Bring me more, a new section, an
empty section's card, the first fill, and the first fill when a companion answers their own questions, which now shows
the numbers too). Whoever decides, it's hers: bring exactly that many. A companion can still decide a kind "has enough"
for an entry without `chosen` (a host's own fetches, or a Folded from before v30), never for one with it.

### Other colours and talking it over (v30)

- **Other colours**: a row of swatches on every piece (Folded's eight families, minus its own, and any colour). Tapping
  one is a free look: a CSS filter on the close-up (`FoldedMake.tint`), the picture untouched. "Paint it in this colour"
  asks her replace or keep both and calls `repaint`, and whoever picked it is told (`'recoloured'`, one short ask). (v38) Swatches tick: with several ticked it reads "Paint it in these 3 colours" ("One painting per colour"), asks once keep the original or swap it out, and calls `repaint` once per colour, three at a time; the ask and the told carry `colours`. In a
  companion's own wardrobe when they decide, it's "Ask them for it in this colour" (`'recolour'`): they answer, can say
  no, and a yes is painted their way, with no second ask.
- **Talk about it / Question this** is a conversation: the box comes back after every reply, and each ask carries the
  talk so far (`turns`). A settled swap in a companion's own wardrobe when they decide is theirs, so the piece goes;
  anywhere else it's said, and Keep / Not for me stay hers. With `talk()`, the host's own chat window has the
  conversation instead, and hands the outcome back.

### Finding in shops

When a fetch's `how` is `'find'` or `'both'`, the request also carries:

```ts
where: ('near' | 'ships' | 'anywhere')[]   // at least one, as the person chose: near me (shops in their own country),
                                           // ships here (anywhere that delivers to them), everywhere (no limit)
place: { country: string; currency?: string } | null   // the host's place(), or the country the person typed once
```

The person picks where in the questions and in Bring me more (three switches, multi-select, near me and ships here on to start). If the host has no `place()`, Folded asks for the country (and only that) the first time a fetch would find, keeps it with the wardrobe, and never asks again; "Just draw them" draws that one time instead. A fetch that only makes carries neither.

A found piece comes back as `{ kind: 'piece', raw, piece: { …, source: { kind: 'found', label, shop, url, price } } }`: the shop's real product photo, fetched by the host. Folded cuts it out when it's on a plain backdrop and keeps the photo uncut, saying so, when it isn't, or when someone is wearing it (cutting.md). The piece's panel shows the shop, the price and the link.

**Nothing private goes into a search.** A host searches with garment words, the country and the currency, and nothing else: never a name, a town, or anything from the wardrobe beyond what the garment is.

**Keys never cross.** Image tools, search and models are reached by the host, with the host's keys. Folded never sees one.

## Three hosts

| | A companion app | Standalone (browser) | Stand-in host |
|---|---|---|---|
| people | the person and their companions, from the app | the person types names | Sam, Rowan, Jude |
| load / save | the app's own store, under one key | the browser's storage | memory only (today's prototype) |
| fetchPieces | painter + search + the companion's voice | the person's own image key | recoloured stand-ins |
| ask | the companion's own turn | a model key, or scripted | scripted lines |
| keepImage | the app's photo store | the browser's storage | in memory |
| place | the person's country and currency | asked once | asked once (or `?place=Country,CUR`) |

## How a companion app plugs in

A sketch of the usual shape, for an app that already has people, companions, a painter and somewhere to keep files:

- **Where Folded sits:** one feature folder, opened by its own route. Folded is framework-free, so it can be mounted into a single element of any app (it already lives in a shadow root, so its styles can't clash).
- **people:** the app already knows who is here. Give each person and companion an `id`, a `name`, a `kind` and, for a companion, the colour they speak in. A companion the app adds later gets a wardrobe for free.
- **load / save:** the app's own storage: named keys saved as whole JSON files, written safely (a spare file, then a swap), with the page's storage as the fallback in a browser.
- **fetchPieces, make:** the app's own picture-making call, the one it uses elsewhere to make, crop and keep a picture without spending a chat turn.
- **fetchPieces, find:** the companion's own turn with web search and web fetch switched on for that turn only, and only while the person allows searching. The product photo is fetched by the app (https, a public address only, an image, size-capped) and handed to Folded raw.
- **Cut-outs:** an app needs nothing here for made pieces: the painter gets Folded's making prompt (plain contrasting background, no shadow), and Folded cuts it out itself (cutting.md). For found shop photos an app could add a background-removal call as `cutOut`.
- **ask:** each companion's own turn, so the notes are really theirs.
- **keepImage:** the app's photo store, the same place it keeps other pictures.
- **Keys:** kept by the app, with calls made from its own side, so the page never holds one.

## One thing worth deciding later

If the app keeps a standing description of how each person looks or dresses (for the painter, say), Folded could feed it: what a companion keeps in their wardrobe becomes what they are drawn wearing. Because such a description says who someone is, any change from Folded should be a proposal the person approves, never a silent write.


## The painter (v40)

The painter is the image model Folded paints with (one of `renderers()`). Every painting point has a small **Painted with** picker: Bring me more, the empty-section fill card, the new-section card, the Extras pop-up, the recolour card (both steps), the "Let them do it" screen, and a **Painter** line in the wardrobe menu beside Change the look. A find drawn from its listing is not a point of its own: it is drawn inside a fetch and carries that fetch's painter.

- **Where it is kept.** On the wardrobe: `painter?: string` (a renderer's `name`), beside its `answers`. It is set from the questions' choice, and every pick at a painting point becomes the wardrobe's painter, so the next action starts on it. A save without it (every save before v40) uses `profile.renderer`, then nothing.
- **What you receive.** `renderer: string | null` on every `fetchPieces` request (`first`, `more`, `fill`, `new-section`, extras) and on every `repaint` request (`recolour` and `listing`). It is the wardrobe's painter, else the profile's renderer, else `null`. `null` means "whatever is selected in your app", as before. Nothing about the contract changed except that `repaint` now always gets the wardrobe's painter, not just the profile's. Read `req.renderer` in `repaint` exactly as you do in `fetchPieces`; an older host that ignores it keeps working.
- **A name that has gone.** A saved painter that is no longer in `renderers()` is still sent (and shown in the picker). Treat an unknown `renderer` as `null`.
- **Speed.** Painters differ a lot in speed. Painting through a subscription sign-in (a GPT image tool used through a chat app, not an API) can take a very long time for a big fill: 30 minutes or more for a whole wardrobe has been seen. The same pieces through an image API have come back in seconds (23 pieces in about 15 seconds). So: for big fills, offer an API painter where you have one and make it the default; mark a slow painter `slow: true` so Folded tells the person it may take a while; and suggest a faster painter for big batches.

## Pieces that didn't paint, and painting them again (v40)

A piece that was chosen and described but whose picture never came (out of credit, an API error, a timeout) must not just vanish. Both parts are optional and backward compatible: a host that does neither behaves exactly as before, and Folded offers nothing it cannot do (no `repaint`, no button).

**1. Say so: the `unpainted` event.** In `fetchPieces` (and any `repaint`), where you would have yielded a `piece` but the painting failed, yield instead:

```
{ kind: 'unpainted', piece: { type, name, fam, note, styles, made: { colour, fabric, details, fit }, by? }, nevers?: string[], who?, why?: string }
```

`piece` is the description you chose, enough to paint it again with no choosing turn (what `made` holds is what you would send to the painter). `why` is one short plain line. It counts like any piece for `count` and `done` (`done.made` is the number that painted). Folded keeps each one on the wardrobe (`unpainted`, saved with it: closing Folded does not lose it) until it is painted or she lets it go, and offers **Retry the N that didn't paint** wherever a fill ends (the first fill, Bring me more, a new section, an empty-section fill, an Extras fill), and in a strip when she comes back to the wardrobe. Other colours (a recolour that could not be painted) is kept by Folded itself, with no event from you.

**2. Paint it again: `repaint` with `purpose: 'retry'`.** The same request as any repaint, with:

```
{ purpose: 'retry', retry: true, who, section, wardrobe, trend, renderer /* the painter in the "Painted with" picker, defaulting to the one used */, profile, how: 'make', whimsy, nevers, plan: [{ type, count: 1, chosen: true }], piece /* the description above */, fetchId }
```

Paint `req.piece` exactly as described (the same making prompt you use for a chosen piece, `piece.made` words in, no colour change), send it raw, and answer with the usual events: `starting`, then `piece` (then `done`), or, if it fails again, an `unpainted` event (or a skipped `thought`): the piece simply stays waiting. **No choosing turn, no chooser usage**: nothing but the painter. Stop works as for any fill (`stop(fetchId)`); up to three retries run at once. A host without a retry branch can leave `repaint` as it is: a `purpose: 'retry'` request with no `colour` would be mistaken for a recolour, so such a host should handle `retry` or not offer `repaint` for it.

Other colours that failed are retried as the very same `recolour` repaint they were (same `piece`, `colour`, `keep: 'both'`, `told: true`), so nothing is needed for those.

## Optional cards, per section, and underwear & lingerie (v40)

- **Each section's optional cards are its own.** A card opens pre-filled only with what that section chose, and blank otherwise. Nothing is written to the person-level `extras` / `extrasStyles` any more (they are shared by every wardrobe a person has, so a new wardrobe used to open with the last one's choices). Old saves load unchanged.
- **Underwear & lingerie is an ordinary card**, just before Sleep & lounge (order: Accessories, Underwear & lingerie, Sleep & lounge, Swim). There is no "Show more"; a save's old `extrasMore` is kept if present and ignored.
