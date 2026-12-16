# Cutting pieces out

Every piece in Folded is a loose cut-out, never a photo in a box. Getting there takes two halves that work together: **every image is made the same way**, and **Folded cuts it out itself**.

## 1. The making prompt

`FoldedMake.makePrompt(piece, profile)` in `src/make.js` writes the one prompt every image tool gets, so pieces always come back staged the same way: one garment, flat lay, from straight above, on a flat chroma-key background, no shadow, room on every side. That staging is what lets the cutter below work without a key or a model download.

For a pine green chunky wool square-neck knit, with puffed sleeves and lace trim as hard nos:

> A photorealistic flat-lay product photograph of a single top: pine green chunky wool square-neck knit. The garment lies flat and neatly arranged, seen from directly above, centred in the frame, with sleeves and legs laid out naturally so its whole shape reads clearly. It sits on a pure, flat, evenly lit chroma-key magenta (#FF00FF) background that fills the entire frame edge to edge: no surface texture, no props, no hangers, no tags, no other objects. Soft, even, shadowless studio light from above, so the background stays one uniform colour right up to the garment's edges. The background is a keying colour only, one flat colour with no gradient: nothing on the garment is magenta or pink, and none of the background's colour reflects onto it. The garment takes up about seventy percent of the frame, with clear empty background on every side; nothing touches or crosses the edges. True-to-life colour and fabric texture, sharp focus throughout. It has none of these: puffed sleeves, lace trim. No people, no mannequin, no text, no logos, no watermark. Square 1:1 image.

**The background is a chroma key, chosen away from the garment's colours.** Chroma green `#00FF00`, unless the garment is green-ish (green, teal, olive, sage, khaki and so on), then hot magenta `#FF00FF`. A garment that's both green-ish and pink-ish has no safe key, and gets the plain background from before: white, charcoal `#2B2B2B` for pale ones (light greys included), mid grey `#8C8C8C` for pale-and-dark ones. A key colour is something no garment shares, so the cutter can go by hue: a grey marl, a white tee and a black one all come off a green key whole.

## 2. Folded's own cutter

`FoldedMake.cutOut(blob)` runs in the page, in every host:

**On a chroma key** (green or magenta all round the edges), it keys on that hue: a pixel is background when it's the key colour or the key in shadow (darker, the same hue), flooded in from the edges; anything not key-coloured stays, however grey, white or black it is. Along the edge it mattes each pixel by how much key colour it holds, and for a few pixels in it takes the key's cast back out (despill), so no edge glows green or pink. A garment's own green (an olive on magenta) is left alone.

**On anything else** (pieces made before the key, or a plain background), it works as follows:


1. Softens a copy of the picture a little (three pixels across), so grain and noise don't steer anything, and compares colours as lightness plus two colour axes rather than raw RGB, so navy reads as clearly blue beside charcoal.
2. Reads the background from a thin band around the image's edges: its colour, how even it is, and how much it changes from one pixel to the next.
3. Floods inward from the edges. A pixel only becomes background when the flood reaches it from background beside it, and it's either close to the background's own colour, or a soft cast shadow: the background darker (never lighter, never by more than about half, never a new colour), reached by a gentle step, still darkening as the flood goes in, and never more than a few pixels across anything flat. It never steps across a sharp edge, and a garment's outline is one. So a part of the garment close in colour to the background (navy sleeves on charcoal, a cream body on light grey) stays, and so does a grey garment, even where a shadow runs right up to it in its own tone: the garment is flat, and a shadow is a slope. Colour alone never decides.
4. Mattes the boundary over a few pixels: each edge pixel is read as part nearest background (shadow included) and part nearest garment colour, fades by how much of each it holds, and has the background's tint taken back out, so no halo is left on a dark room.
5. Crops to the garment with a little room, and hands back a transparent picture at most 700 pixels on its long side: WebP where the browser can make it, PNG otherwise. Made pieces come out around 40 to 70 KB.

It also says whether it trusts the cut (`ok`): the background has to be plain, and the garment has to fill a sensible share of the frame. If the cut kept next to nothing (under 3% of the frame, or under 10% and not trusted), the picture is kept as it came instead of an empty one, and whoever's thinking out loud says so. A small piece cut well is kept, and a cut that cleared nothing (over 97% of the frame left) is said the same way; a host's own cutter that says it couldn't is followed by Folded's.

`node tools/cutter-check.cjs` checks it (with Playwright): on a chroma key, a grey marl, white, black and navy tee, a cream and navy raglan, and an olive tee and pine raglan on magenta, each with a 2–3px fringe of the key colour spilt onto the garment; on plain backgrounds, drawn raglan tees (cream body, navy sleeves) on charcoal, mid grey, light grey and white, neutral tees (light, pale and dark grey, black, grey marl) on white, charcoal and mid grey, soft (blurred) outlines, and the demo's six real cut-outs laid back on white and on charcoal; each with a soft cast shadow and noise. It compares the cutter's mask with the true garment: how much of the garment and of its dark parts stays, how much of the background and of the shadow goes, and on a key, how much key colour is left along the edge beyond the garment's own. On a key every piece keeps over 99%, with 2 to 3 levels of spill left (7.8 to 14.5 without despill). On plain backgrounds, before this cutter, the navy sleeves on charcoal kept 0%, a cream body on light grey 21%, a grey tee on mid grey 0%, and 13 to 23% of every shadow on white stayed behind; now every case keeps at least 98% and clears at least 95% of the shadow. Two are shown but not held to that, because they're never made: a white tee on white (37% kept) and a dark grey tee on charcoal (95%). `node tools/cutter-check.cjs path/to/old/make.js` compares another copy.

![The cutter on four made pieces: knit, jeans and boots on white, the wrap top on charcoal](cutter-test.png)

Tested on four made pieces (top row in, bottom row out, laid on a dark room): within 2–3% of the true garment area on white, and 3% on charcoal.

## 3. Found shop photos

Most product shots are the garment on its own on white or light grey, which is the plain-background path above. A found piece (`source.kind === 'found'`) is held to more than a made one, because a shop photo can be anything:

- The cut has to be trusted (`ok`: a plain backdrop, a sensible share of the frame) and has to have cleared the background. A busy background, a hanger in a shop window, a garment filling the whole frame: the shop's photo is kept as it came (smaller, at most 900 pixels on its long side) and whoever's thinking out loud says "Couldn't lift that one cleanly off the shop's photo, so it's in as the shop took it."
- It mustn't look worn (`FoldedMake.worn`): skin at the top of what was kept (a face, a neck) or at the bottom (legs), well beyond the skin-coloured share in its middle. A garment that's skin-coloured all over (a beige knit) reads the same top to bottom and isn't taken for a person. A worn photo is never hung as a garment: it's kept uncut, and said ("That one's only photographed on someone, so it's in as the shop's photo, uncut.").

A host can offer a heavier cutter as **`host.cutOut(blob)`** (a background-removal model, an image service with the host's own key), and Folded uses it first whenever it exists; a found piece's cut from it is still checked for someone wearing it. `node tools/find-check.cjs` checks the found path on the demo build: product shots on an off-white backdrop are cut, a worn one is kept uncut and said, and `worn` tells someone wearing a navy top from a navy top and a beige one.

## How a picture arrives

A host's `fetchPieces` can send a piece already cut (`piece.img = { src, filter }`), or the raw picture next to it:

```js
{ kind: 'piece', piece: { type, name, fam, note, source, w, styles }, raw: Blob }
```

A found piece can also come with neither (v31): a real shop page and the listing's words, but no photo. Folded doesn't cut anything then: it has the host draw it from the listing (`repaint`, purpose `'listing'`), cuts that like any made piece, and keeps the find's source with `drawnFromListing: true`; a host that can't paint gets a link card instead (host.md, "A find with no photo").

Folded then cuts it (`host.cutOut` first, its own cutter otherwise; `cut: false` skips cutting for a picture that's already transparent), hands the cut-out to `host.keepImage`, and shows what `host.imageUrl` gives back.
