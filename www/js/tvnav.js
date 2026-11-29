/* Klankstroom — bediening met afstandsbediening/toetsenbord (Android TV): pijltjes springen naar de
   dichtstbijzijnde knop in die richting, OK/Enter klikt. Werkt overal, ook in lijsten en het zoekscherm. */
'use strict';
(() => {
  const SEL = 'button, a[href], input, select, textarea, [tabindex], .b-row, .bs-row, .pz:not(.ghost), .tile, .tab, .row, .chip, .card, .st, li[data-id]';
  const visible = el => {
    if (el.disabled || el.closest('.hidden, [hidden], dialog:not([open])')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.pointerEvents !== 'none';
  };
  // bovenste laag: een open dialoog/zoekscherm/menu vangt de navigatie
  const scope = () => document.querySelector('.pz-menu') || document.querySelector('#bigSearch') || document.querySelector('#mtcPanel')
    || document.querySelector('dialog[open]') || (document.querySelector('#saver:not(.hidden)')) || document.body;
  const clickable = el => el.matches('button, a[href], input, select, textarea') || el.onclick || el.hasAttribute('tabindex') || el.matches('.b-row, .bs-row, .pz, .tile, .tab, .row, .chip, .card, .st, li[data-id]');
  function candidates() {
    const sc = scope();
    return [...sc.querySelectorAll(SEL)].filter(el => clickable(el) && visible(el) && !el.querySelector('button, input, select')
      || (el.matches('.b-row, .bs-row, .pz') && visible(el)));
  }
  function move(dir) {
    const list = candidates();
    if (!list.length) return false;
    let cur = document.activeElement;
    if ((!cur || cur === document.body) && last && list.includes(last)) cur = last;
    if (!cur || cur === document.body || !list.includes(cur)) {
      // nog niets gekozen: begin bij het eerste element in beeld
      const first = list.find(e => e.matches('.bs-in, .pz.on')) || list[0];
      focus(first); return true;
    }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bestScore = Infinity;
    for (const el of list) {
      const horiz = dir === 'left' || dir === 'right';
      if (el === cur || (cur.contains(el) && !(horiz && cur.matches('.bs-row, .b-row'))) || (el.contains(cur) && !(horiz && el.matches('.bs-row, .b-row')))) continue;
      const b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      let main, cross;
      if (dir === 'down') { if (b.top < a.bottom - 4 && by <= ay + 2) continue; main = Math.max(0, b.top - a.bottom); cross = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)) ? Math.abs(bx - ax) : 0; }
      else if (dir === 'up') { if (b.bottom > a.top + 4 && by >= ay - 2) continue; main = Math.max(0, a.top - b.bottom); cross = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)) ? Math.abs(bx - ax) : 0; }
      else if (dir === 'right') { if (b.left < a.right - 4 && bx <= ax + 2) continue; main = Math.max(0, b.left - a.right); cross = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) ? Math.abs(by - ay) : 0; }
      else { if (b.right > a.left + 4 && bx >= ax - 2) continue; main = Math.max(0, a.left - b.right); cross = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) ? Math.abs(by - ay) : 0; }
      const score = main + cross * 2.5;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { focus(best); return true; }
    return false;
  }
  function focus(el) {
    if (!el.matches('button, a[href], input, select, textarea') && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    document.body.classList.add('kbnav');
  }
  let last = null;
  document.addEventListener('focusin', e => { if (e.target !== document.body) last = e.target; });
  const DIRS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  window.addEventListener('keydown', e => {
    const dir = DIRS[e.key];
    const t = e.target;
    const typing = t && t.matches && t.matches('input[type=text], input[type=search], input:not([type]), textarea, input[type=tel], input[type=number]');
    if (dir) {
      // in een tekstveld: links/rechts verplaatst de cursor, tot je aan het begin/eind bent
      if (typing && (dir === 'left' || dir === 'right')) {
        const atEnd = t.selectionStart === t.value.length, atStart = t.selectionEnd === 0;
        if ((dir === 'right' && !atEnd) || (dir === 'left' && !atStart)) return;
      }
      if (t && t.matches && t.matches('input[type=range]') && (dir === 'left' || dir === 'right')) return;
      if (t && t.tagName === 'SELECT') return;
      if (move(dir)) { e.preventDefault(); if (typing) t.blur && 0; }
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && t && t !== document.body && !t.matches('button, a[href], input, select, textarea')) {
      e.preventDefault(); t.click();
    }
  }, true);
  // muis/aanraking: geen focusrand
  window.addEventListener('pointerdown', () => document.body.classList.remove('kbnav'), { passive: true });
  // na het zoeken: eerste resultaat kiezen met ↓ werkt automatisch; zoekscherm-resultaat krijgt focus na Enter
  K.tvnav = { move, focus };
})();
