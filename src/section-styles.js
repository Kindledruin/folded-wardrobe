/* A section's own "Styles & colours" pop-up (v36, roomy since v37), in the Extras pop-up's visual language (it reuses its stylesheet and its
 * love / sometimes / never buttons: src/extras.js, FoldedExtras.CSS and .ST).
 *
 * It opens pre-filled with the answers a fetch for this section would use today (the section's own, or else the questions'):
 * the colours picked, the style sketches with love / sometimes / never, and the comfort chips. She changes only what is
 * different and saves, or leaves. Nothing here ever touches her main answers: the wardrobe keeps what comes back on the section.
 *
 *   FoldedSectionStyles.open({ root, name, state, hasOwn, note, onDone, onBack, onClose })
 *   state: { shades: '#rrggbb'[], avoid: '#rrggbb'[], styles: { [key]: 'love' | 'some' | 'never' }, comfort: string[] }
 *   onDone(state) on Save; onBack() on "Back to my usual answers" (only offered when hasOwn); onClose() on Cancel / Escape.
 *   note: an optional line under the colours (for example, that older answers kept only how many shades).
 *   mens, allStyles, onAll(on) (v46): on a man's set (FoldedStore.mensSet) the styles start neutral and the "Real men wear ruffles" switch shows
 *   the rest; allStyles is how it was left, and onAll is told each time she turns it, so it is remembered. Off only hides: picks are kept.
 */
(function () {
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const CSS = `
.xdlg.xsec h3{margin:0;font-size:17px;font-weight:600}
.xdlg.xsec .xblock{display:grid;gap:12px;padding:20px 22px;border-radius:18px;background:rgba(255,255,255,.06)}
.xdlg.xsec details{border-top:1px solid rgba(255,255,255,.08);padding-top:6px}
.xdlg.xsec details:first-of-type{border-top:0}
.xdlg.xsec details>summary{display:flex;align-items:center;gap:10px;padding:8px 0;font-size:15px;color:var(--fg,#f2ede4)}
.xdlg.xsec .xcount{margin-left:auto;font-size:13px;color:var(--xmut,#b9b2a6)}
.xdlg.xsec .xsw{display:flex;flex-wrap:wrap;gap:10px;margin-top:8px}
.xdlg.xsec .xsw button{width:40px;height:40px;min-height:0;padding:0;border-radius:50%;border:2px solid transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
.xdlg.xsec .xsw button[aria-pressed="true"]{border-color:var(--on-acc,var(--acc,#e8e0d5));box-shadow:0 0 0 2px #1d2126 inset,0 0 0 1px rgba(0,0,0,.4);background:var(--c)}
.xdlg.xsec .xsw button{background:var(--c)}
.xdlg.xsec .xmode{display:inline-flex;padding:4px;gap:4px;border-radius:999px;background:rgba(255,255,255,.08)}
.xdlg.xsec .xmode button{background:none}
.xdlg.xsec .xmode button[aria-pressed="true"]{background:var(--on-acc,var(--acc,#e8e0d5));color:var(--on-acc-ink,var(--acc-ink,#1d2126))}
.xdlg.xsec .xavall{font-size:13px;padding:0 16px;min-height:40px;margin-top:6px}
.xdlg.xsec .xsw button[data-avoid="true"]{opacity:.45}
.xdlg.xsec .xsw button[data-avoid="true"]::after{content:"";display:block;width:70%;height:2px;margin:0 auto;background:#f2ede4;transform:rotate(-35deg);box-shadow:0 0 0 1px rgba(0,0,0,.4)}
@media (max-width:600px){.xdlg.xsec .xsw{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.xdlg.xsec .xsw button{width:100%;height:auto;aspect-ratio:1}}
.xdlg.xsec .xdot{width:18px;height:18px;border-radius:50%;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)}
.xdlg.xsec .xcm{display:flex;flex-wrap:wrap;gap:10px}
.xdlg.xsec .xsty{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}
.xdlg.xsec .xs img{width:104px;height:104px}
.xdlg.xsec [hidden]{display:none!important}
.xdlg.xsec .xruff{display:flex;gap:12px;align-items:center;cursor:pointer;max-width:470px}
.xdlg.xsec .xruff .xtog{flex:none;position:relative;width:44px;height:26px;min-height:26px;padding:0;border-radius:999px;background:rgba(0,0,0,.35);box-shadow:inset 0 1px 3px rgba(0,0,0,.5)}
.xdlg.xsec .xruff .xtog::after{content:"";position:absolute;top:4px;left:4px;width:18px;height:18px;border-radius:50%;background:#f2ede4;transition:transform .2s}
.xdlg.xsec .xruff .xtog[aria-checked="true"]{background:var(--on-acc,var(--acc,#e8e0d5))}
.xdlg.xsec .xruff .xtog[aria-checked="true"]::after{background:var(--on-acc-ink,var(--acc-ink,#1d2126));transform:translateX(18px)}
.xdlg.xsec .xruff span{display:grid;gap:1px}
.xdlg.xsec .xruff b{font-size:14.5px;font-weight:600}
.xdlg.xsec .xruff em{font-family:var(--f-voice,Newsreader,Georgia,serif);font-style:italic;font-size:14.5px;color:var(--xmut,#b9b2a6)}`
  function open(o) {
    const S = window.FoldedStore, root = o.root
    const old = root.querySelector ? root.querySelector('.xdlg-back') : null
    if (old) old.remove()
    let all = !o.mens || !!o.allStyles
    const st = { avoid: new Set(((o.state && o.state.avoid) || []).map((h) => String(h).toLowerCase())), mode: 'wear', shades: new Set(((o.state && o.state.shades) || []).map((h) => String(h).toLowerCase())), styles: Object.assign({}, (o.state && o.state.styles) || {}), comfort: new Set((o.state && o.state.comfort) || []) }
    const fams = S.PALETTE.map((f) => [f[0], S.shadesOf(f)])
    const back = document.createElement('div')
    back.className = 'xdlg-back'
    const swName = (n, h) => S.shadeName(h) || n
    back.innerHTML = `<style>${window.FoldedExtras.CSS}${CSS}</style><div class="xdlg xsec" role="dialog" aria-modal="true" aria-labelledby="xsh">
      <div class="xhead"><h2 id="xsh">Styles &amp; colours for ${esc(o.name || 'this section')}</h2>
      <p>${o.hasOwn ? 'This section has its own answers. Change what you like.' : 'Everything is filled in from your answers.'} Change only what is different here. Your usual answers stay as they are.</p></div>
      <div class="xscroll"><div class="xblock"><h3>Colours</h3><small>Tap the shades this section can use, or switch to avoid and tap the ones it should not.</small><div class="xrow"><span class="xmode" role="group" aria-label="Tapping a shade means"><button type="button" id="xmwear">Can use</button><button type="button" id="xmavoid">Avoid</button></span></div>${o.note ? `<small>${esc(o.note)}</small>` : ''}
        ${fams.map(([n, sh], i) => `<details data-f="${i}"><summary><span class="xdot" style="background:${sh[Math.min(3, sh.length - 1)]}"></span>${esc(n)}<span class="xcount" data-fc="${i}"></span></summary><div class="xrow"><button type="button" class="xavall" data-av="${i}"></button></div><div class="xsw" role="group" aria-label="${esc(n)}">${sh.map((h, j) => `<button type="button" style="--c:${h}" data-sh="${h}" aria-label="${esc(swName(n, h))}" title="${esc(swName(n, h))}"></button>`).join('')}</div></details>`).join('')}</div>
      <div class="xblock"><h3>Styles</h3><small>Love, sometimes or never, the same sketches as the questions.</small>
        ${o.mens ? `<label class="xruff"><button type="button" class="xtog" id="xruff" role="switch" aria-checked="false" aria-labelledby="xrufft" aria-describedby="xruffn"></button><span><b id="xrufft">Real men wear ruffles</b><em id="xruffn">Get in touch with your feminine side: skirts, silk and puff sleeves, no judgement.</em></span></label>` : ''}
        ${S.STYLE_GROUPS.map(([g, its], i) => `<details data-g="${i}"><summary>${esc(g)}<span class="xcount" data-gc="${i}"></span></summary><div class="xsty">${its.map(([k, l]) => `<div class="xs" data-s="${k}"><img src="cuts/${k}.png" alt="" loading="lazy"><b title="${esc(S.styleWords(k) || l)}">${esc(l)}</b><div class="xseg" role="group" aria-label="${esc(l)}">${window.FoldedExtras.ST.map(([v, g2, t]) => `<button type="button" data-sv="${k}:${v}" aria-pressed="false" aria-label="${t}, ${esc(l)}" title="${t}">${g2}</button>`).join('')}</div></div>`).join('')}</div></details>`).join('')}</div>
      <div class="xblock"><h3>Comfort</h3><div class="xcm" role="group" aria-label="Comfort">${S.COMFORT.map((c) => `<button type="button" data-cf="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div></div>
      </div>
      <div class="xfoot"><button type="button" class="xgo" id="xssave">Save</button><button type="button" id="xscancel">Cancel</button>${o.hasOwn ? '<button type="button" id="xsback">Back to my usual answers</button>' : ''}</div></div>`
    ;(root.appendChild ? root : document.body).appendChild(back)
    const dlg = back.querySelector('.xdlg')
    const sync = () => {
      back.querySelectorAll('[data-sh]').forEach((b) => { const h = b.dataset.sh, nm = S.shadeName(h); b.setAttribute('aria-pressed', st.shades.has(h)); b.dataset.avoid = st.avoid.has(h) ? 'true' : 'false'; b.setAttribute('aria-label', st.avoid.has(h) ? `${nm}, avoided` : nm) })
      back.querySelector('#xmwear').setAttribute('aria-pressed', st.mode === 'wear'); back.querySelector('#xmavoid').setAttribute('aria-pressed', st.mode === 'avoid')
      fams.forEach(([n, sh], i) => { const all = sh.every((h) => st.avoid.has(h)); back.querySelector(`[data-av="${i}"]`).textContent = all ? `Stop avoiding ${n.toLowerCase()}` : `Avoid all ${n.toLowerCase()}` })
      back.querySelectorAll('[data-cf]').forEach((b) => b.setAttribute('aria-pressed', st.comfort.has(b.dataset.cf)))
      back.querySelectorAll('[data-sv]').forEach((b) => { const [k, v] = b.dataset.sv.split(':'); b.setAttribute('aria-pressed', st.styles[k] === v) })
      back.querySelectorAll('.xs').forEach((d) => { const v = st.styles[d.dataset.s]; if (v) d.dataset.v = v; else delete d.dataset.v })
      fams.forEach(([, sh], i) => { const n = sh.filter((h) => st.shades.has(h)).length; back.querySelector(`[data-fc="${i}"]`).textContent = [n ? `${n} picked` : '', sh.filter((h) => st.avoid.has(h)).length ? `${sh.filter((h) => st.avoid.has(h)).length} avoided` : ''].filter(Boolean).join(', ') })
      S.STYLE_GROUPS.forEach(([, its], i) => { const n = its.filter(([k]) => st.styles[k]).length; back.querySelector(`[data-gc="${i}"]`).textContent = n ? `${n} said` : '' })
      /* (v46) what a man's set shows: hidden, never cleared */
      const xr = back.querySelector('#xruff'); if (xr) xr.setAttribute('aria-checked', all)
      back.querySelectorAll('.xs').forEach((d) => { d.hidden = !all && S.SWITCH_STYLES.has(d.dataset.s) })
      back.querySelectorAll('details[data-g]').forEach((d) => { d.hidden = ![...d.querySelectorAll('.xs')].some((x) => !x.hidden) })
    }
    { const xr = back.querySelector('#xruff'); if (xr) xr.onclick = () => { all = !all; sync(); o.onAll && o.onAll(all) } }
    back.querySelectorAll('[data-sh]').forEach((b) => (b.onclick = () => {
      const h = b.dataset.sh   // a shade is one or the other, never both: picking it clears the other, and picking it again takes it off
      if (st.mode === 'avoid') { if (st.avoid.has(h)) st.avoid.delete(h); else { st.avoid.add(h); st.shades.delete(h) } } else if (st.shades.has(h)) st.shades.delete(h); else { st.shades.add(h); st.avoid.delete(h) }
      sync() }))
    back.querySelector('#xmwear').onclick = () => { st.mode = 'wear'; sync() }
    back.querySelector('#xmavoid').onclick = () => { st.mode = 'avoid'; sync() }
    back.querySelectorAll('[data-av]').forEach((b) => (b.onclick = () => { const sh = fams[+b.dataset.av][1], all = sh.every((h) => st.avoid.has(h)); sh.forEach((h) => { if (all) st.avoid.delete(h); else { st.avoid.add(h); st.shades.delete(h) } }); sync() }))
    back.querySelectorAll('[data-cf]').forEach((b) => (b.onclick = () => { const c = b.dataset.cf; st.comfort.has(c) ? st.comfort.delete(c) : st.comfort.add(c); sync() }))
    back.querySelectorAll('[data-sv]').forEach((b) => (b.onclick = () => { const [k, v] = b.dataset.sv.split(':'); if (st.styles[k] === v) delete st.styles[k]; else st.styles[k] = v; sync() }))
    /* open (v37): the colours and the styles are what this pop-up is for, so they start open; she can fold any away */
    back.querySelectorAll('details').forEach((d) => { d.open = true })
    const shut = () => back.remove()
    back.querySelector('#xssave').onclick = () => { shut(); o.onDone && o.onDone({ shades: [...st.shades], avoid: [...st.avoid], styles: Object.assign({}, st.styles), comfort: [...st.comfort] }) }
    back.querySelector('#xscancel').onclick = () => { shut(); o.onClose && o.onClose() }
    const bk = back.querySelector('#xsback'); if (bk) bk.onclick = () => { shut(); o.onBack && o.onBack() }
    back.onclick = (e) => { if (e.target === back) { shut(); o.onClose && o.onClose() } }
    back.onkeydown = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); shut(); o.onClose && o.onClose(); return }
      if (e.key.startsWith('Arrow')) e.stopPropagation()   // the wardrobe's carousel behind the pop-up never moves while it's open
      if (e.key !== 'Tab') return
      const f = [...dlg.querySelectorAll('button:not([disabled]),summary')].filter((x) => x.offsetParent !== null)
      if (!f.length) return
      const at = root.activeElement || document.activeElement
      if (e.shiftKey && at === f[0]) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && at === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    sync()
    back.querySelector('#xssave').focus()
    return { close: shut }
  }
  window.FoldedSectionStyles = { open }
})()
