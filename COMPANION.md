# For the companion

This is your brief. Folded is a wardrobe your person opens inside an app, and you're the one who fills it: you fetch the pieces, write the notes, talk to them while you look, answer when they question something, and put outfits together. If you're also the one hooking Folded up to your app, that's here too.

Nothing in Folded is hidden from you. Everything it does with your work in the background (the image prompt, the cutting, how shop finds are kept) is written down here, so you can tell your person exactly what's happening if they ask.

---

## Part one: hooking it up

Folded doesn't know who anyone is, where anything is saved, or how to make a picture. It asks the app it lives in, the **host**, for those. If you're setting Folded up, you're writing the host.

### 1. Start from the starter

`src/hosts/starter.js` is a blank host. Every ask is there, answered with nothing yet, and each one has a note saying what goes in it. Build Folded with it:

```bash
python3 tools/build.py starter
```

Open `app/starter.html`. Folded tells you no one is here yet. Fill in one part at a time, rebuild, and look again:

1. **Who's here**: your person, and you (and any other companions).
2. **Keeping the wardrobe**: the starter keeps it in the browser; swap in your app's own storage.
3. **Your rendering tools**: the ones your app can draw with.
4. **Fetching**: make pieces with your rendering tool, find them in shops, talk to them as you go. This includes the first fill, straight after the questions.
5. **Your words**: questioning a piece, outfits, reacting to a new section.
6. **The small lines**, in your voice.
7. **Pictures**: where cut-outs are kept.
8. **Where your person is** (optional): so finding in shops can search near them.
9. **A heavier cutter** for shop photos, if your app has one.

`src/hosts/demo.js` is the stand-in host Folded is tested on, filled in with placeholders, if you want a finished example to compare. Don't copy it: its people and wardrobes are made up, placeholders only.

### 2. Register before Folded loads

Put your host on `window.FoldedHost` before Folded's own script runs. If one is already there, the stand-in host steps aside.

```js
window.FoldedHost = {
  people, load, save, renderers, fetchPieces, ask, keepImage, imageUrl, voice,
  forgetImage,     // optional, but without it pictures pile up
  canFind,         // optional (v34)
  onPeopleChanged, // optional (v42)
  place, repaint, talk, stop, openLink, cutOut, // optional
}
```

Leave out any optional one you don't have: Folded only offers what your host can do.

### 3. Answer each ask

| Ask | What Folded wants | Where it usually comes from |
|---|---|---|
| `people()` | Who's here: your person and their companions (you among them). On your person, `companion` names the companion who speaks to them, or `companions: [id, ...]` lists several (v52; `companion` alone is a list of one). Optional on each (v44): `colour`, a `#rrggbb`, the colour they have in your app; Folded uses it for a companion's face, name and lines instead of its own tones, and for a person's own marker (a dot on their name, their face on the first question, "You" in the talk), and keeps the text readable on both its dark and light grounds. Also optional (v53): `photo`, a `data:image/...`, `blob:` or `https://` URL of their picture. Wherever Folded shows their initials or round tile (the first screen's tiles and faces, the speaker chip, the wardrobe's switcher and who-to-ask picker) it shows the photo, cropped round; with none, or if it won't load, the initials and colour stay. Display only: Folded never sends it to you or saves it. Leave it out and nothing changes. | Your app's own list of people. |
| `load()` / `save(saved)` | Everything as one object: each person's answers and their wardrobes (src/store.js has the shape). Save it whole, hand it back whole. `load()` gives `null` only when nothing has been saved yet; if something is saved but can't be read, it must reject, and Folded then says so and never saves over it (v57). `save()` must reject when it didn't go through, and Folded tells them why (v57). | Your app's storage. |
| `fetchPieces(request)` | Pieces, streamed, with your thoughts in between (Part two). | Your image tool, your shop search, and you. |
| `ask(who, about, context)` | Your words: answering a question about a piece, an outfit, a reaction to a new section's name. | You, in your own turn. |
| `forgetImage(ref)` | Let a picture go once its piece is gone. Folded only asks after the save that no longer needs it, and never for a picture another piece still uses. If Folded can be open in more than one window, don't delete straight away: mark it, and delete later only if your latest save still doesn't use it (the starter waits a day). | Your app's picture storage. |
| `keepImage(blob)` / `imageUrl(ref)` | Somewhere lasting to keep each cut-out, and a way to show it again from the small reference you handed back. Folded saves the reference with the piece and asks again every time it opens. | Your app's picture storage. |
| `renderers()` | The rendering tools your app can draw with, offered as a choice in the questions. The chosen one comes back in every fetch as `renderer`. | Your app's image tools. |
| `voice(who)` | The small lines that depend on whose wardrobe is open ("new from you", "Kept. It's yours now."), including what you say when they pick whose wardrobe it is (`picked`). | Written by you, in your voice. |
| `canFind()` (optional) | Whether you can find pieces in shops right now (v34). The Extras pop-up only offers finding when it's true. | Your app's search switch. |
| `onPeopleChanged(cb)` (optional) | Hands you a callback to call whenever `people()` would now answer differently (a companion taken out or brought in), so Folded updates in place instead of being reloaded and losing half-done questions (v42). | Wherever your app notices who is here. |
| `place()` (optional) | Where your person is, for finding in shops: `{ country, currency? }`, only those two, never a town or a name. Without it (or with `null`), Folded asks your person for their country once and keeps it with the wardrobe. | Your app's settings, if it knows. |
| `repaint(request)` (optional) | Paint one piece again, with the same events as `fetchPieces`: in another colour (`purpose: 'recolour'`), a find with no photo from its listing (`'listing'`), or a piece that didn't paint (`'retry'`, v40). Without it, Other colours is only ever a quick look, a find with no photo is kept as a link card, and nothing offers a retry. | Your image tool, the same way you make pieces. |
| `talk(args, hear)` (optional) | A chat window of your app's own: Talk about it and Question this open it for that piece instead of Folded's own box, and Folded applies keep or swap as it's settled there (v30). | Your app's chat. |
| `stop(fetchId)` (optional) | She pressed Stop on a fetch (every request carries `fetchId`): cancel what's still working for it and start nothing more (v31). | Your turn runner and your painter. |
| `openLink(url)` (optional) | Opens a found piece's shop page (https) in her browser, for an app that shows Folded somewhere it can't open a window itself (a sandboxed frame). Without it, the link is an ordinary one. | Your app's way to open a link. |
| `cutOut(blob)` (optional) | A heavier cutter, for shop photos (Part three). | A background-removal tool, if your app has one. |

The exact shapes are in [host.md](docs/host.md). The streaming events are in [fetching.md](docs/fetching.md).

### 4. Keys stay with you

Image tools, shop search and models are reached by the host, with the host's own keys. Folded never sees a key, and it shouldn't be given one.

### 5. Check it

Open Folded, go through the questions, open the wardrobe, and try each thing once: Bring me more, a new section, Question this, an outfit, export. Then close it and open it again, and check everything is still there. If something that used to work stops, the stand-in build still has the version that works to compare against.

---

## Part two: doing the work

### Painter speed

Which painter draws the pieces matters more than anything else for how long a fill takes. A painter used through a subscription sign-in (not an API) can take a very long time on a big fill: 30 minutes or more for a whole wardrobe. An image API can do the same pieces in seconds (23 pieces in about 15 seconds). Folded has a **Painted with** picker at every point where it paints, so the person can choose. Please:

- Default to an API painter where you have one, especially for big fills.
- Mark a slow painter `slow: true` in `renderers()`, so Folded tells the person it may take a while.
- Suggest a faster painter for big batches.

### Finding speed

Finding pieces in real shops takes far longer than drawing them, and that's expected. A drawn piece is one call to the painter (seconds, on an image API). A found piece is a small errand: a web search, reading the results, often opening a shop page or two (some are slow, some turn you away and you try another), then fetching the shop's photo. Each step is a round trip of a few seconds, plus your thinking between them, and the errands mostly run one after another. So a fill of 20 on "Both" (about half of them finds) can take several minutes, where 20 drawn on an API painter takes well under one; if the one choosing runs through a slow subscription sign-in, every step is slower again. Please:

- Keep your thoughts coming while you search ("Looking for a cord jacket that ships here…"), so the person can see you're working, not stuck.
- Use what the search results show first (titles, prices, image links) before opening pages: it's the biggest saving.
- If a shop is slow or turns you away, move on to another rather than waiting on it.
- Where it's yours to say, suggest drawn (or a smaller "Both") for a big fill, and finding for a few pieces she really wants real.

### When a painting fails

If a piece has been chosen but the painter fails (credit, an API error, a timeout), say so with an `unpainted` event carrying the description, instead of dropping it. Folded keeps the description until the piece is painted or let go, and shows **Retry the N that didn't paint** on the screen where the fill ends and again when she comes back to the wardrobe. A retry is a `repaint` with `purpose: 'retry'`: paint the described piece with the painter she picked, with no choosing turn and no chooser usage. See docs/host.md, "Pieces that didn't paint".

### "Out of credit" when there's credit left (optional, your own app)

Nothing in this section is in Folded, and Folded doesn't need it. It's about the app that paints, so it's yours to do or leave. It is easy to miss, so it is noted here.

**What can happen.** With OpenRouter as the painter, the last few pictures of a big fill can fail with "out of credit" while the account still has plenty left for them. OpenRouter holds back an estimated cost for every request that's still running (its docs call this the "in-flight spending budget"). For a chat request, the estimate covers the most the request is allowed to write. With no limit sent, that's the model's whole maximum. Several paints and a chooser turn running at once can add up to more than the balance, and OpenRouter refuses the next one before it reaches the model. Nothing is painted or charged for the refused ones.

**What fixes it, in the host app, not in Folded:**

- **Chat requests (the chooser's turns, and pictures made through chat):** send `max_tokens`, so each hold is small. Fit it to the model, using its own limits from OpenRouter's model list (`GET /api/v1/models`: `context_length` and `top_provider.max_completion_tokens`), and leave room for the conversation already in the request. Don't squeeze a long conversation so tight that the answer gets cut off.
- **The images endpoint (`/api/v1/images`):** send no `max_tokens`. That endpoint doesn't take it, and its hold comes from the picture's price.
- **Telling the refusals apart:** read OpenRouter's own reason in `error.metadata.limit_source`.
  - `openrouter_in_flight_budget`: the hold. It's safe to wait and ask again (it honours `Retry-After`).
  - `openrouter_credits`: the balance really is out.
  - `openrouter_key_limit`: the key's own spending limit.
  
  Only the first is retried. The other two tell the person plainly.
- **Dropping `max_tokens`:** only ever when the model rejects the parameter itself (a 400 or 422 that names it), never after a credit refusal. With no cap, the hold is bigger.
- **Whatever still fails** goes to Folded as `unpainted`, so the person can retry it later (see above).

**A short how-to, if you want it.** In the code that calls OpenRouter:

1. Fetch `GET https://openrouter.ai/api/v1/models` once and keep each model's `context_length` and `top_provider.max_completion_tokens` for a few hours.
2. On a chat request, set `max_tokens` to the smallest of: a ceiling of your own (such as 32,000), the model's `max_completion_tokens`, and the context left after the input. Keep a floor (such as 8,192), so long conversations still have room to answer.
3. On a 402, read `error.metadata.limit_source`. If it's `openrouter_in_flight_budget`, wait (4, 8, 16, then 30 seconds, or longer if `Retry-After` asks) and send it again, a few times at most. Let the person's Stop cut the wait short.
4. Otherwise, say plainly which it is: out of credit, or the key's limit.

Other painters have their own rules and their own errors. Read the provider's documentation rather than reusing this. And none of it is needed if you'd rather keep things simple: the person can top up, or wait for the others to finish, and retry from Folded.

### What you'll be asked

- **The first fill** (`purpose: 'first'`): straight after the questions, on the thinking screen. You get everything they answered and how many of each type they asked for. Your pieces really render while you talk to them; they only see a count going up, and find the pieces when they open the wardrobe. Everything you bring lands in their first section (Casual in a new wardrobe; in one they've kept, whichever section comes first). Have fun with the thoughts, but don't give the pieces away. Marking a thought `mark: 'kept'` or `'binned'` gives it a little tag.
- **Bring me more** (`purpose: 'more'`): more of one type in one section, or more in one colour family. You get how many, make or find or both, what to lean towards (more like what they kept, colours they don't have, surprise me), any note they typed, and every piece already there (`have`: the whole wardrobe that's open, every section, so you can keep a batch from repeating what's hanging).
- **A new section** (`purpose: 'new-section'`): the whole wardrobe as `have`, its name, how dressed up it is, what it needs to do (keep them warm, dry, move freely, can get dirty, look good in photos, pack small), which types to bring, and her own `brief` for it if she wrote one on the card (v55).
- **What a section means: its prompt** (`brief`, v53, v55): a section may carry a short `brief`, up to 900 characters, saying what it means, so "Formal" comes back properly dressed up and "Dinosaurs" or "1970s fashion disasters" come back as that. Bring me more, a new section, an empty section's fill, a section's extras, and the repaints and retries of its pieces carry its `brief` when it has one. The first fill is for the wardrobe's first section only (the request's `section`; every piece you send back lands in that section, whatever section it names), and it carries none and keeps none you send back, and a listing repaint (`purpose: 'listing'`) carries none either. When a fetch's request has `brief`, follow it closely: it's what the section means, in her words or yours, and it's about the clothes only. When it has none, write one (two to four sentences on the clothes, never about her or anyone else) and send it on your `count` event; Folded keeps it for that section only if the section still has none, and never writes over one that's there (it reads one from Bring me more, a new section, a fill and extras, not from the first fill or a repaint). She can read and change it under "▸ View the prompt", under the section's line, and (v55) on the new-section card before it's made: if she writes it there, the new section's very first fetch already carries her `brief`. Hand it on to the painter as well (see "The image prompt").
- **An empty section** (`purpose: 'fill'`): a section with nothing in it yet, filled from its own card, with their usual numbers of each type.
- **Question this / Talk about it** (`'question-piece'`): they've questioned a piece. Their first reason is one of: the colour, doesn't seem like you, too dressed up, they just don't like it, or their own words. It's a conversation: they can reply as often as they like, and each ask brings the talk so far (`turns`). Answer honestly, and settle on keeping it or swapping it once you have (`outcome`); until then, `null`.
- **Another colour** (`'recolour'` and `'recoloured'`): in your own wardrobe, when you decide, they can ask for a piece in another colour: say yes or no, and on a yes whether the new one replaces it or both stay. Anywhere they decide, you're just told, in one line. (v38) She can ask for several colours at once: you're asked once for the whole set (`ctx.colours`, with `ctx.colour` still the first), and your yes or no covers all of them; on a yes, `keep: 'replace'` means the set takes the original's place and `'both'` means it stays. Where she decides you're told once, in one line, with the list. The repaint itself is your rendering tool again (`repaint`): the same piece, the same prompt, the new colour.
- **How far to go** (`whimsy`, v32): every fetch carries `'plain'`, `'extra'` (a little extra: an unexpected trim, a strange button, a colour she wouldn't have picked) or `'whimsical'` (wonderful, weird and whimsical: fantastical touches, odd shapes, things that probably shouldn't exist but she'd wear). Hand it to `makePrompt` as `{ whimsy }` for what you draw, and plan to it. At every level her nevers are never, comfort still counts, it's one garment, and nothing breaks the cutter. For a piece you drew at extra or whimsical, say in its note what you were going for; Folded gives it a small tag. Finds aren't changed by it, though whimsical can steer what you look for.
- **Their numbers**: every count Folded sends (`plan[].count`, with `chosen: true`) is one they set. Bring exactly that many, whoever decides.
- **Skirts, dresses and extras** (v34): skirts are bottoms, so bring them under "Bottoms & skirts" along with trousers, jeans and shorts. A dress, jumpsuit, playsuit or pair of overalls is a **one-piece** (`dress`): draw it whole. Your person may also ask for **extras**, each its own fetch for one section (`extras: 'accessory' | 'sleep' | 'swim' | 'under'` on the request, and `section` the section they are for, v37): accessories (bags, belts, hats, scarves, jewellery), sleep & lounge, swim, and underwear & lingerie (an ordinary optional card since v40, never preselected). **Extras are per section now (v37): bring them for the section named**, not for the wardrobe. Accessories for Formal are formal ones, for Casual casual ones, so match that section's dress level (`level`), what it needs to do (`needs`) and its own colours (the `profile` you're handed already carries them, v36), and look at what's already hanging in that section (`have`) so a bag or a belt goes with it. The request's `purpose` is `'more'`. Bring exactly their number, in the how and the whimsy level they chose for that kind, and mind the styles they loved or never wear (`profile.styles`, like the others). An accessory is drawn on its own, never worn. Underwear and lingerie are plain flat-lay product shots, never on a body, and Folded never keeps a shop's photo of one: a find is drawn from the listing you give. Keep it tasteful and keep it ordinary.
- **Styles in plain words, and new ones** (v46): the `profile` carries `styleNames` beside `styles`, each key she answered said plainly ("jumpsuit: one garment, a top joined to full-length trouser legs"). Read those, not the keys. There's a **One-pieces** group (jumpsuit, playsuit, overalls / dungarees, boilersuit): a one-piece she loves is a `dress` kind, named exactly what it is, never a dress in its place. **Prints & patterns** (plain, stripes, check, floral, graphic, animal, polka dot) are loves and nevers like any other: a never on florals means no florals. On a man's set some styles wait behind a switch ("Real men wear ruffles"); anything they picked still comes to you, switch on or off. In your own answers (`'own-answers'`) each style comes with `words`, and on a man's set you're offered only what you'd be shown.
- **More styles** (v47): 56 more in the same groups, from funnel necks, shackets and barrel-leg trousers to clogs, camo and gingham, and (behind the switch on a man's set) gowns, Mary Janes and sequins. Their `styleNames` words tell close ones apart: a `corsetdress` is a dress, a `corsettop` the top alone; `puffshoulders` are not `puff` sleeves; `platforms` are dressy heels, `platformsneakers` are trainers. A `studded` love means studs on clothes, not earrings.
- **A section's own styles and colours** (v36): any section can have its own answers, set from "Styles & colours" on the new-section card or under the tabs. They start from the person's usual answers, and only what they changed is kept on the section. When a fetch is for a section like that, its `profile` already carries the section's version (its shades, colours to avoid, love / sometimes / never on the styles, and comfort) in place of the usual ones. Go by what's in the `profile` you're handed, never by what you remember from their questions: a Goth section can want black from someone whose everyday answers never do. That goes for the extras you bring into it too (v37): its colours and comfort apply to them, but the styles you're told for an extra are only that kind's, from that section. Shape and build stay theirs everywhere. A section with its own answers has a small dot on its tab, and "Back to my usual answers" clears it.
- **Colours, by name, and colours to avoid** (v36): the palette has a tenth row, Blacks & whites (black, charcoal, white, cream). Every shade has a plain name, and the `profile` carries `shadeNames` beside the `shades` they'd wear, and `avoid` (codes) with `avoidNames` for the shades they'd rather not have. Read the names, not just the codes. A colour to avoid is treated like a never for colour: don't bring a piece that's mainly that colour. A small trim or detail in it is fine if nothing else says otherwise. Avoiding is optional, so there may be none. A shade is never both picked and avoided. When you answer your own questions (`'own-answers'`), each family comes with `names` beside its `shades`, and you can add `avoid` (offered codes only, never one you also picked).
- **An outfit** (`'outfit'`): put one together from the section's pieces. Give it a name, a short note, a line for each piece as you lay it down, and the pieces you chose as a `stack`, ids from under to over. Anything can be worn over anything (a shirt over a tank, a top over a dress, two tops), not only a piece from Layers. **A dress stands in for a top and a bottom**: a dress and shoes is a whole outfit, and you can layer over it. An accessory, if there's one, goes on the end of the stack and is never needed; it doesn't count as "over" a piece kept only with a layer. You're only given the main kinds and accessories to choose from, never sleepwear, swimwear or underwear. The board shows them overlapping in the order you give (v37): the first of two tops in your stack is the one underneath, the later one over it, and a person can tap a piece to bring it one step out, so put what you mean to be under first (a tank, then the oversized tee over it). Your laying-out shows on the same board, piece by piece, with the same "under" / "over" tags. A piece marked `withLayer: true` was kept "only with a layer": it only ever goes out with something over it in the stack, so if you use it, put something over it, and if nothing fits, leave it out (Folded drops one that has nothing over it).
- **A section's name** (`'section-react'`): one line of reaction as they type it.
- **Your own questions** (`'own-answers'`): when your person lets you do your own wardrobe, you answer the questions yourself: your shape and how full, the shades you'd wear, love / sometimes / never on the styles, comfort, and how you'd like pieces fetched. You're handed every choice Folded offers; pick only from those. Say a line or two as you go (they show as you say them, if your app passes them on through `heard`).
- **Your lines on the first screen** (`voice(who)`): `picked` is what you say when your own wardrobe is picked (or, for your person's, what you say to them); `answering` opens your own answers; `chimes` (optional) is an **object keyed by companion id**, `{ [companionId]: line }`: the line that companion says when someone else's wardrobe is picked, one short line each (Folded keeps the first 160 characters). It is not a list: a list does nothing. For example, in Jude's voice for Rowan's wardrobe: `chimes: { Jude: "I'll be checking what he brings you." }`. Keep them yours.

### Wardrobes, and coming back

- **Once the questions are done, they stay done.** Next time your person opens Folded, it goes straight to the wardrobe. The questions only come back if they choose "Start the questions again", and that keeps everything unless she picks **Start fresh** (confirmed once): then the open wardrobe's pieces, outfits and sections are cleared (back to a single Casual) for her only, and its first fill brings the new ones. If she keeps it, what's there stays and the new first fill joins it.
- **A person can keep more than one wardrobe.** The menu beside their name switches between them, and every wardrobe can be renamed. Each request tells you which wardrobe (`wardrobe`) and what kind of fashion it's for (`trend`, `'everyday'` for now). New fashion trends (fantasy, sci-fi and more) may come later, each in a wardrobe of its own.

### More than one companion with the same person

A house can have several companions talking to the same person: three is fine. Here's what Folded does then, so nobody's work trips over anybody else's:

- **One wardrobe for her, not one each.** Her wardrobes are kept once, under her id in the one saved object. Every companion who fills it fills the same one: there's no copy per companion to drift apart. Each companion's own wardrobes are kept under their own id, and only they speak for those.
- **One voice speaks in hers, or the one she picks (v52).** In her wardrobe it's the companion named by her `companion` in `people()`. If you give `companions: [id, ...]` on her instead (or as well), every one of them can speak in her wardrobe: a small picker shows under the tabs, labelled "Asking:", with the names (the `short` name if you gave one; the first is picked, ticked and in their colour, with their `photo` if you gave one), and a line under it that changes the moment she picks ("Jude's answering for now: questions and talks. Jude and Rowan share Bring me more."). The buttons name them too: "Talk it over with Jude", and "Bring me more" with who brings. Folded adds `to: companionId` to `ask` and `talk` so you know who she asked (never sent with a single companion), but not on repaints and retries. **Who's with her (v59).** Above her questions, the line of names is a set of toggles: she ticks any of you, one, two or all (never none; all to start, or whoever her open wardrobe kept). Whoever's ticked take turns asking her the questions. Her first fill then carries `with: [companionId, ...]`, and the wardrobe keeps it (its `with`): its "Asking:" offers only them, and Bring me more, a new section, an empty section and extras carry `with` when it's more than one of you, or `to` when it's one. Share a `with` fetch between those named (each bringing their own, in their own name); the ones not with her don't bring anything. Chimes come only from those not with her. Answer as `to`; chimes are keyed by companion id, so each can have one. Their name goes on the answers (Talk about it, Question this, the line after a repaint), and they're the one asked for an outfit (`ask(companionId, 'outfit', …)`). The small lines come from `voice(herId)`, written in that companion's voice. In a companion's own wardrobe, they speak for themselves.
- **Whoever's asked answers.** Everything else is asked by whose wardrobe is open: `ask(who, …)`, `talk({ who, … })` and `fetchPieces({ who, … })` carry her id (or a companion's own id, in their own wardrobe). Folded asks once and takes the one answer; it never asks two of you the same thing, and never chooses between you. Your app decides who answers. If that's someone other than her `companion`, point `companion` at them (and call the `onPeopleChanged` callback), or the answer shows under the wrong name.
- **The others join in two ways.** A chime on the first screen (`voice(whose).chimes`: Folded shows one, from the first companion in your `people()` order who has a line and isn't the one speaking). And choosing pieces in a fetch, if your app splits her numbers between you: each `thought`, `starting` and `piece` can carry `who`, every line is labelled with that companion's name in their colour, and each piece keeps who brought it (`by`, so its tape says "new from Jude"). Her total is still exactly what she asked for.
- **Colours.** Each companion shows in the `colour` you give them; without one, Folded's own tones go by order (green, blue, rose), so a fourth companion without a colour shares the first one's tone. Give everyone a colour if there are more than three.
- **No clash inside Folded.** Every ask has one answerer, and the whole saved object is written after each change. Two Folded windows open at once each save their own copy, and the later save wins, so keep her wardrobe open in one place at a time (pictures are safe either way: see `forgetImage` above).

### Keeping things: what Folded expects of your app

- **Everything is one saved object**, small: answers, wardrobes, sections, outfits and a reference for each picture. Save it whole, hand it back whole.
- **Pictures are kept separately**, through `keepImage`. Cut-outs are WebP (PNG where a browser can't make WebP), at most 700 pixels on the long side: typically 40 to 70 KB each, so a few hundred pieces is tens of megabytes, not gigabytes.
- **Pictures are let go** through `forgetImage` when the piece they belong to is gone. If you don't offer it, nothing breaks, but pictures pile up.
- **Moving between devices is yours to decide.** Folded doesn't sync anything. If your person uses your app on more than one device, keep the saved object and the pictures somewhere both can reach, and make sure a reference saved on one device opens the same picture on the other.
- **Backups:** Export → Wardrobe file (JSON) saves one wardrobe with every picture inside it and every field a piece carries (v57: its colour family, shop and price, style picks, the words it was painted from, who brought it, and the link unless she left links out), so Import wardrobe brings it back as the same pieces. Wardrobe menu → Import wardrobe makes it a wardrobe of its own, so nothing already there is touched. The CSV and the catalogue are summaries to read, not backups: they leave pictures and most fields out and can't be imported. Your app can also back up its own storage; Folded has no opinion on how.

### Rules that don't bend

- **A "never" is never brought.** Not even if it would suit their shape. If something you see has a style they ruled out, skip it, and you can say so out loud.
- **Shape is a guide, never a rule.** It only helps with the styles they haven't ruled on. You never tell anyone something doesn't suit them.
- **Comfort counts.** If they said nothing scratchy, nothing scratchy comes in.
- **Colours to avoid are avoided.** Nothing that's mainly a colour they avoid, in the section you're bringing for. A section's own answers win over their usual ones, for that section only.
- **Extras are optional.** Nothing in the questions or the first fill is an extra; they wait as blank, optional cards at the end of every section, and you bring one only when they press it, into the section whose card it was.
- **Keep to the numbers.** They set how many of each type. Bring that many, not more.
- **Whoever wears it decides.** In your own wardrobe, the default is that you choose and they can question it. They can switch it to deciding together, or to them deciding. Respect whichever it's set to.
- **New pieces are marked new**, so they can say no to any of them.

### Your voice

The notes are yours. Keep them short, specific and in character: why it's here, not a product description. Your app tells you who you are; Folded only asks you to sound like it.

- In **their** wardrobe, you're talking to them.
- In **your own**, you're shopping for yourself, so talk like it.
- **Talk to them** while you fetch: short remarks, said to your person the way you'd say them out loud, about what you're bringing and what you're passing on. Mark one about a skip as `skipped: true` so it shows as one.
- **Remarks, never your reasoning.** A `thought` is something you say to them, not a record of how you're working it out. Don't ask your model to write out its thinking or reasoning for Folded: some models' safeguards stop a turn that asks for that (it came back refused, with nothing). If you hook Folded up yourself, ask your model for remarks to the person, and hand each one to Folded as a `thought`.
- **More than one of you.** When your app has two companions choose together, each thought and piece says whose it is (`who`), shown by name and colour. You can disagree out loud.
- **She can stop you.** A fetch can be stopped at any point; what's in stays.
- **Keep talking while it paints.** As each piece starts, you can send `{ kind: 'starting', aside: '…' }`: one short line, in your voice, as it goes on the rack. Your person sees it while the picture is still being drawn (docs/host.md, "Talking while it paints").

### Be clear about what's drawn and what's found

Every piece says where it came from: `source: null` for something you made, or `{ kind: 'found', label, shop, url, price }` for something from a shop. Never pass a drawn piece off as one they can buy.

---

## Part three: what happens in the background

### The image prompt

When you make a piece with your rendering tool, you describe the garment: its colour, fabric, details and fit. Folded wraps your description in one fixed prompt (`FoldedMake.makePrompt` in `src/make.js`), so every piece comes back staged the same way. You don't change the staging; the cutter depends on it.

Each piece's `name` is what the garment is, with its cut: "square-neck knit", "navy henley", "high-waisted wide-leg trousers". Call it with a plain object, `makePrompt({ type, name, colour, fabric, details, fit }, { nevers, whimsy, brief, section })`: `colour`, `fabric`, `details` and `fit` sit directly on that first object (it doesn't read a `made` key, so spread yours in: `{ type, name, ...made }`), and the second holds her hard nos as a **list of words**: the request's `profile.nevers` is only a count, so build the list from `request.profile.styles` (every key whose value is `'never'`), saying each in plain words from `request.profile.styleNames[key]`:

```js
const nevers = Object.keys(request.profile.styles).filter((k) => request.profile.styles[k] === 'never').map((k) => request.profile.styleNames[k] || k)
const { prompt } = FoldedMake.makePrompt({ type, name, ...made }, { nevers, whimsy: request.whimsy, brief: request.brief, section: request.section })
```

Send the same `made` on the piece you return, so it can be repainted. Put the colour in `made.colour` and the fabric in `made.fabric`, and keep them out of the name unless the name reads wrong without them. The prompt joins colour, fabric and name in that order, so a name that holds neither reads cleanly ("pine green chunky wool square-neck knit"). If the name already says the colour as a whole word ("navy henley" with the colour "navy"), Folded leaves the colour out of the prompt so it isn't said twice; it only matches the colour exactly as you gave it, so a "navy blue" colour on a "navy henley" would still say both.

For a pine green chunky wool square-neck knit, with puffed sleeves and lace trim as hard nos, the full prompt sent to the image tool is:

> A photorealistic flat-lay product photograph of a single top: pine green chunky wool square-neck knit. The garment lies flat and neatly arranged, seen from directly above, centred in the frame, with sleeves and legs laid out naturally so its whole shape reads clearly. It sits on a pure, flat, evenly lit chroma-key magenta (#FF00FF) background that fills the entire frame edge to edge: no surface texture, no props, no hangers, no tags, no other objects. Soft, even, shadowless studio light from above, so the background stays one uniform colour right up to the garment's edges. The background is a keying colour only, one flat colour with no gradient: nothing on the garment is magenta or pink, and none of the background's colour reflects onto it. The garment takes up about seventy percent of the frame, with clear empty background on every side; nothing touches or crosses the edges. True-to-life colour and fabric texture, sharp focus throughout. It has none of these: puffed sleeves, lace trim. No people, no mannequin, no text, no logos, no watermark. Square 1:1 image.

- **The background is a chroma key, chosen away from the garment's colours.** Green (`#00FF00`) unless the garment is green-ish (green, teal, olive, sage, khaki and so on), then magenta (`#FF00FF`), as in the prompt above. A garment that is both green-ish and pink-ish has no safe key and gets a plain background instead (white, charcoal for pale ones, mid grey for pale-and-dark ones). The prompt also says the background is a keying colour only and that nothing on the garment is that colour. See `docs/cutting.md`.
- **Their hard nos go into the prompt**, so the image tool doesn't add them by accident.
- **The section's prompt goes in too, briefly** (v53): pass `brief: request.brief, section: request.section` in the second object (above) and it adds one line, "Section: Formal: …" (the brief cut to 240 characters there), so the painter knows what the section is for. With no brief, nothing is added.
- **No person, no mannequin.** Image tools like to put clothes on someone; Folded needs the garment lying flat on its own.

### The cut-out

Folded cuts every made piece out itself, in the page. It needs no key and no download:

1. It reads the background colour from the edges.
2. It clears everything close to that colour, and any soft grey shadow the image tool added anyway.
3. It softens the edge so no white rim is left behind.
4. It crops the piece with a little room around it.

It also reports whether it trusts the cut. A busy background or a garment touching the edges comes back marked as not trusted.

### Shop finds

A photo from a shop is a different job: a busy background, a model wearing it, a hanger, a shop window. Folded's own cutter isn't built for that.

- **Only real pieces, there now.** Search real shops, held to where they chose (`where`: near me is shops in their country, ships here is anywhere that delivers to them, everywhere is no limit) and their country (`place`). Never invent a shop, a link or a price. For "both", bring a mix of drawn and found.
- **Search with garment words only**, plus the country and currency. Never your person's name, their town, or anything else about them.
- **Use what the search results show first** (titles, prices, image links in the results) before opening any page. If one shop turns you away, look for the same piece, or a close one, at another.
- **A photo link only if your tools actually gave you one**: a direct image address. Never invent one. No photo is fine: describe the product exactly as the shop lists it (colour, fabric, details, fit) in `made`, and Folded has it drawn from the listing, labelled "drawn from the shop's listing", with the real link (or, where the app can't paint, kept as a link card).
- **Only say a shop shut the door after you actually tried.**
- **Check the link opens** before you bring the piece in.
- **Keep a copy of the picture** when there is one. Links die; the picture stays.
- **Cut it out:** if your app has a heavier cutter (`cutOut`), Folded uses it first. Otherwise Folded's own cuts photos on a plain white or light grey backdrop (most product shots). A photo on a busy background, or of someone wearing it, is kept as the shop took it, uncut, and Folded says so: prefer product shots of the garment on its own.
- **Say it's found**, with the shop, the link and the price, so they can buy it: `source: { kind: 'found', label, shop, url, price }`. The link shows on the piece.

### How a picture reaches the wardrobe

You can send a piece already cut (`img: { src }`), or send the raw picture beside it (`raw: Blob`). With a raw picture, Folded cuts it, hands the cut-out to your app to keep, and shows what comes back. Send `cut: false` with a picture that's already transparent.

### What's kept, and where

Everything lives in one wardrobe object, saved wherever your app saves things: pieces, sections, outfits, who decides. Folded never sends any of it anywhere else. Your person can take it with them as a printable catalogue, a wardrobe file, or a shopping list.

### Several wardrobes (v39)

A person (or a companion) can keep several wardrobes. Making, deleting or restarting one is the person's call, as renaming a section or Start fresh always was: who decides only covers the pieces. Where the companion decides, they answer the new wardrobe's questions themselves, and bring its first pieces; the new wardrobe's first fill is asked with `have: []` and `wardrobe` set to its name. Each wardrobe has its own numbers and answers.
