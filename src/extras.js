/* The Extras pop-up (v34, per section since v37): optional, roomy and contained, never part of the main questions.
 *
 * It opens from the wardrobe, from the blank, optional card for one kind that every main section ends with after its Shoes
 * (accessories, sleep & lounge, swim, and underwear & lingerie behind that section's "Show more"). It is for that one kind in that
 * one section: how (draw / find / both), how many, the whimsy dial, and, if she likes, which styles she loves, sometimes wears
 * or never wears (the same love / sometimes / never as the main styles). It opens pre-filled with her extras answers so far, so a
 * second section starts where the first left off. Nothing is ever preselected beyond that, and skipping changes nothing.
 *
 * The same panel is also the look of the section's "Styles & colours" pop-up (src/section-styles.js reuses CSS and ST). It draws into
 * a root (the page, or the wardrobe's shadow root), carries its own small stylesheet, and hands back what she chose:
 *
 *   FoldedExtras.open({ root, state, canFind, label, intro, only, section, onDone, onClose })
 *   state: { kinds: { [kind]: { on, how, n, whimsy } }, styles: { [styleKey]: 'love' | 'some' | 'never' } }
 *   only (required): a kind key ('swim'). The panel is for that one kind; it is preselected (on).
 *   section: the section it is for ("Formal"), said in the title: "Accessories for Formal".
 *   renderers, painter (v40, optional): host.renderers() and the wardrobe's painter; with renderers, a "Painted with" select is shown and the
 *   pick comes back as state.painter ('' = the app's default).
 *   onDone(state) when she chooses the main button; onClose() when she skips. Either way the panel is gone.
 *
 * Roomy on purpose (v37): up to 880px wide and 88vh tall, near full screen on a phone; the styles are open, with big sketches and
 * easy love / sometimes / never buttons; and the main buttons sit in a footer that stays put while the rest scrolls.
 * Finding obeys the host: when canFind is false (a host that can't search right now) only "Draw them" is offered.
 */
(function () {
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const CSS = `
.xdlg-back{position:fixed;inset:0;z-index:60;background:rgba(10,12,14,.55);display:grid;place-items:center;padding:20px}
.xdlg{width:min(880px,100%);min-height:min(640px,80vh);max-height:min(88vh,calc(100dvh - 40px));display:flex;flex-direction:column;overflow:hidden;border-radius:22px;background:var(--bg1,#1d2126);color:var(--fg,#f2ede4);box-shadow:0 24px 70px rgba(0,0,0,.5);font:15px/1.5 var(--f-ui,Figtree,system-ui,sans-serif);text-align:left}
.xdlg .xhead{flex:none;display:grid;gap:6px;padding:28px 36px 12px}
.xdlg .xscroll{flex:1 1 auto;min-height:0;overflow-y:auto;display:grid;gap:22px;align-content:start;padding:10px 36px 26px}
.xdlg h2{margin:0;font:400 30px/1.1 var(--f-voice,Newsreader,Georgia,serif)}
.xdlg p,.xdlg small{margin:0;color:var(--xmut,#b9b2a6);font-size:14px}
.xdlg button{font:inherit;color:inherit;cursor:pointer;border:0;border-radius:999px;background:rgba(255,255,255,.1);padding:0 18px;min-height:40px}
/* (v44) a chosen button keeps its own dark-on-light colours under the pointer: its hover used to turn it see-through with dark writing (2.0:1) */
.xdlg button:hover:not(:disabled):not([aria-pressed="true"]):not([aria-checked="true"]){background:rgba(255,255,255,.17)}
.xdlg button[aria-pressed="true"]:hover:not(:disabled),.xdlg button[aria-checked="true"]:hover:not(:disabled){background:var(--on-acc-hi,var(--acc-hi,#fff));color:var(--on-acc-ink,var(--acc-ink,#1d2126))}
.xdlg button:focus-visible,.xdlg summary:focus-visible{outline:2px solid #f2ede4;outline-offset:2px}
.xdlg button[aria-pressed="true"],.xdlg button[aria-checked="true"]{background:var(--on-acc,var(--acc,#e8e0d5));color:var(--on-acc-ink,var(--acc-ink,#1d2126))}
.xdlg button:disabled{opacity:.4;cursor:default}
.xdlg .xpnt{font:inherit;color:inherit;max-width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-height:36px;padding:4px 28px 4px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.3);background-color:rgba(255,255,255,.1)}.xdlg .xpnt option{color:#1d2126;background:#fff}
.xdlg .xrow{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
.xdlg .xlbl{font-size:13.5px;font-weight:600;letter-spacing:.02em;color:var(--xmut,#b9b2a6);margin-bottom:8px}
.xdlg .xopts{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px 32px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.06)}
.xdlg .xstep{display:inline-flex;gap:14px;align-items:center}
/* the one stepper that stays big on purpose: it is the main control of this roomy pop-up, beside a 20px numeral (every other + / − is the page's --step, 32px, 40 on touch) */
.xdlg .xstep button{width:44px;height:44px;padding:0;font-size:20px}
.xdlg .xstep b{min-width:34px;text-align:center;font-size:20px;font-weight:600}
.xdlg .xstyles{display:grid;gap:12px}
.xdlg .xstyles h3,.xdlg h3{margin:0;font-size:17px;font-weight:600}
.xdlg details>summary{cursor:pointer;font-size:14px;color:var(--xmut,#b9b2a6)}
.xdlg .xsty{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;margin-top:8px}
.xdlg .xs{display:grid;justify-items:center;align-content:start;gap:8px;padding:14px 8px 12px;border-radius:16px;background:rgba(255,255,255,.07)}
.xdlg .xs img{width:112px;height:112px}
.xdlg .xs b{font-size:14.5px;font-weight:500;text-align:center;line-height:1.25}
.xdlg .xs[data-v="love"]{box-shadow:inset 0 0 0 2px #d98a8a}
.xdlg .xs[data-v="some"]{box-shadow:inset 0 0 0 2px #c9b27a}
.xdlg .xs[data-v="never"]{box-shadow:inset 0 0 0 2px #8d96a3}
.xdlg .xs[data-v="never"] img{opacity:.3;filter:grayscale(1)}
.xdlg .xs .xseg{display:flex;gap:6px}
.xdlg .xs .xseg button{width:38px;height:38px;min-height:38px;padding:0;font-size:17px}
.xdlg .xfoot{flex:none;display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:16px 36px;border-top:1px solid rgba(255,255,255,.12);background:var(--bg1,#1d2126)}
.xdlg .xgo{background:var(--on-acc,var(--acc,#e8e0d5));color:var(--on-acc-ink,var(--acc-ink,#1d2126));font-weight:600;padding:0 26px;font-size:15px}
.xdlg .xgo:hover:not(:disabled){background:var(--on-acc-hi,var(--acc-hi,#fff))}
.xdlg .xwhy{font-size:13.5px;color:var(--xmut,#b9b2a6)}
@media (max-width:640px){
  .xdlg-back{padding:8px}
  .xdlg{min-height:0;max-height:calc(100dvh - 16px);border-radius:16px}
  .xdlg .xhead{padding:20px 18px 8px}.xdlg .xscroll{padding:8px 18px 20px}.xdlg .xfoot{padding:12px 18px}
  .xdlg h2{font-size:24px}
  .xdlg .xsty{grid-template-columns:repeat(auto-fill,minmax(132px,1fr))}
  .xdlg .xs img{width:96px;height:96px}
}
@media (prefers-reduced-motion:no-preference){.xdlg{animation:xin .22s ease-out}@keyframes xin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}}`
  const pnames = (o) => (Array.isArray(o.renderers) ? o.renderers.filter((r) => r && r.name) : [])
  const HOWS = [['make', 'Draw them'], ['find', 'Find them'], ['both', 'Both']]
  const ST = [['love', '♥', 'Love'], ['some', '~', 'Sometimes'], ['never', '✕', 'Never']]

  function open(o) {
    const S = window.FoldedStore, root = o.root
    const old = root.querySelector ? root.querySelector('.xdlg-back') : null
    if (old) old.remove()
    const canFind = o.canFind !== false
    const k = o.only && S.extraOf(o.only)
    if (!k) return null   // the pop-up is always for one kind, from its own card
    const e0 = (o.state && o.state.kinds && o.state.kinds[k.key]) || {}
    const st = {
      kinds: { [k.key]: { on: true, how: canFind && ['make', 'find', 'both'].includes(e0.how) ? e0.how : 'make', n: e0.n || k.n, whimsy: S.whimsyOf(e0.whimsy) } },
      styles: Object.assign({}, (o.state && o.state.styles) || {}),
    }
    const e = st.kinds[k.key]
    const rl = pnames(o)
    if (rl.length) st.painter = o.painter || ''
    const title = o.section ? `${k.label} for ${o.section}` : k.label
    const back = document.createElement('div')
    back.className = 'xdlg-back'
    back.innerHTML = `<style>${CSS}</style><div class="xdlg" role="dialog" aria-modal="true" aria-labelledby="xdh"><div class="xhead"><h2 id="xdh">${esc(title)}</h2><p>${esc(o.intro || 'Optional. ' + k.hint + (o.section ? `, for ${o.section} only` : '') + '. Skip it and nothing changes.')}</p></div><div class="xscroll" id="xbody"></div><div class="xfoot" id="xfoot"></div></div>`
    ;(root.appendChild ? root : document.body).appendChild(back)
    const dlg = back.querySelector('.xdlg'), body = back.querySelector('#xbody'), foot = back.querySelector('#xfoot')
    const done = () => { back.remove(); o.onDone && o.onDone(Object.assign({ kinds: st.kinds, styles: st.styles }, st.painter !== undefined ? { painter: st.painter } : {})) }
    const skip = () => { back.remove(); o.onClose && o.onClose() }
    function draw() {
      const keep = (root.activeElement || document.activeElement), kid = keep && keep.dataset ? ['h', 'd', 'w', 'sv'].map((a) => (keep.dataset[a] !== undefined ? `button[data-${a}="${keep.dataset[a]}"]` : '')).find(Boolean) : ''
      const top = body.scrollTop
      body.innerHTML = `<div class="xopts">
          <div><div class="xlbl" id="xhl">How</div><div class="xrow" role="radiogroup" aria-labelledby="xhl">${HOWS.map(([h, l]) => `<button type="button" role="radio" data-h="${k.key}:${h}" aria-checked="${e.how === h}" ${h !== 'make' && !canFind ? 'disabled' : ''}>${l}</button>`).join('')}</div>${canFind ? '' : '<small>Finding isn\'t switched on here, so these are drawn.</small>'}</div>
          <div><div class="xlbl">How many</div><div class="xstep"><button type="button" data-d="${k.key}:-1" aria-label="Fewer ${esc(k.label.toLowerCase())}">−</button><b aria-live="polite">${e.n}</b><button type="button" data-d="${k.key}:1" aria-label="More ${esc(k.label.toLowerCase())}">+</button></div></div>
          <div style="grid-column:1/-1"><div class="xlbl" id="xwl">How far to go</div><div class="xrow" role="radiogroup" aria-labelledby="xwl">${S.WHIMSY.map(([w, l, hint]) => `<button type="button" role="radio" data-w="${k.key}:${w}" aria-checked="${e.whimsy === w}" title="${esc(hint)}">${esc(l)}</button>`).join('')}</div></div>
          ${rl.length ? `<div style="grid-column:1/-1;min-width:0"><div class="xlbl" id="xpl">Painted with</div><select class="xpnt" data-painter aria-labelledby="xpl"><option value=""${st.painter ? '' : ' selected'}>Default (the app's choice)</option>${st.painter && !rl.some((r) => r.name === st.painter) ? `<option value="${esc(st.painter)}" selected>${esc(st.painter)}</option>` : ''}${rl.map((r) => { const x = [r.cost, r.door].filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim().slice(0, 30)); return `<option value="${esc(r.name)}"${r.name === st.painter ? ' selected' : ''}>${esc(r.name)}${x.length ? ' · ' + esc(x.join(' · ')) : ''}${r.ready === false ? ' (not linked)' : ''}</option>` }).join('')}</select></div>` : ''}
        </div>
        <div class="xstyles"><h3>Styles <small>(optional)</small></h3><small>Love, sometimes or never. Leave any you have no feeling about.</small><div class="xsty">${k.styles.map(([sk, sl]) => `<div class="xs" data-s="${sk}"${st.styles[sk] ? ` data-v="${st.styles[sk]}"` : ''}><img src="cuts/${sk}.png" alt=""><b>${esc(sl)}</b><div class="xseg" role="group" aria-label="${esc(sl)}">${ST.map(([v, g, l]) => `<button type="button" data-sv="${sk}:${v}" aria-pressed="${st.styles[sk] === v}" aria-label="${l}, ${esc(sl)}" title="${l}">${g}</button>`).join('')}</div></div>`).join('')}</div></div>`
      foot.innerHTML = `<button type="button" class="xgo" id="xgo">${esc(o.label || 'Add these')}</button><button type="button" id="xskip">Not now</button>`
      body.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { e.how = b.dataset.h.split(':')[1]; draw() }))
      body.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { e.whimsy = b.dataset.w.split(':')[1]; draw() }))
      body.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => { e.n = Math.max(1, Math.min(50, e.n + +b.dataset.d.split(':')[1])); draw() }))
      body.querySelectorAll('[data-sv]').forEach((b) => (b.onclick = () => { const [sk, v] = b.dataset.sv.split(':'); if (st.styles[sk] === v) delete st.styles[sk]; else st.styles[sk] = v; draw() }))
      body.querySelectorAll('[data-painter]').forEach((sel) => (sel.onchange = () => { st.painter = sel.value }))
      foot.querySelector('#xgo').onclick = done
      foot.querySelector('#xskip').onclick = skip
      body.scrollTop = top
      const back2 = kid && body.querySelector(kid); if (back2) back2.focus({ preventScroll: true })
    }
    back.onclick = (ev) => { if (ev.target === back) skip() }
    back.onkeydown = (ev) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); skip(); return }
      if (ev.key.startsWith('Arrow')) ev.stopPropagation()   // the wardrobe's carousel behind the pop-up never moves while it's open
      if (ev.key !== 'Tab') return
      const f = [...dlg.querySelectorAll('button:not([disabled]),summary')].filter((x) => x.offsetParent !== null)
      if (!f.length) return
      const at = root.activeElement || document.activeElement
      if (ev.shiftKey && at === f[0]) { ev.preventDefault(); f[f.length - 1].focus() } else if (!ev.shiftKey && at === f[f.length - 1]) { ev.preventDefault(); f[0].focus() }
    }
    draw()
    const first = body.querySelector('[data-h][aria-checked="true"]'); if (first) first.focus()
    return { close: () => back.remove() }
  }
  window.FoldedExtras = { open, CSS, ST }
})()
