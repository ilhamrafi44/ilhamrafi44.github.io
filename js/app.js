(() => {
  'use strict';

  // Only now may CSS hide anything. If this script never runs, every word on
  // the page must still be visible — that is the whole contract.
  document.documentElement.classList.add('js');

  const $  = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // Private windows and blocked site data make every localStorage access
  // throw, and an unguarded throw here kills the whole script — taking the
  // language and theme controls with it. Preference is a nicety; the controls
  // working is not.
  const store = {
    get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* session only */ } },
  };

  /* ── language ───────────────────────────────────────── */
  const applyLang = (lang) => {
    const dict = window.I18N?.[lang] || window.I18N?.en || {};
    $$('[data-i18n]').forEach(el => {
      const v = dict[el.dataset.i18n];
      if (v != null) el.textContent = v;
    });
    $$('[data-i18n-html]').forEach(el => {
      const v = dict[el.dataset.i18nHtml];
      if (v != null) el.innerHTML = v;
    });
    $$('[data-i18n-aria]').forEach(el => {
      const v = dict[el.dataset.i18nAria];
      if (v != null) el.setAttribute('aria-label', v);
    });
    document.documentElement.lang = lang;
    if (dict['doc.title']) document.title = dict['doc.title'];
    $$('.lang__opt').forEach(o => o.classList.toggle('is-on', o.dataset.lang === lang));
    store.set('lang', lang);
  };

  /* ── day / night ────────────────────────────────────── */
  const applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    $('meta[name=theme-color]')?.setAttribute('content', t === 'night' ? '#0E1A2E' : '#4A90E2');
    store.set('theme', t);
  };

  /* ── boot ───────────────────────────────────────────── */
  const prefersID = (navigator.language || 'en').toLowerCase().startsWith('id');
  applyLang(store.get('lang', prefersID ? 'id' : 'en'));

  const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(store.get('theme', prefersDark ? 'night' : 'day'));

  $('#lang')?.addEventListener('click', () =>
    applyLang(document.documentElement.lang === 'id' ? 'en' : 'id'));
  $('#theme')?.addEventListener('click', () =>
    applyTheme(document.documentElement.dataset.theme === 'night' ? 'day' : 'night'));

  const yr = $('#yr');
  if (yr) yr.textContent = new Date().getFullYear();

  /* ── HUD world indicator ────────────────────────────────
     Which world you are in, updated on scroll. GSAP drives the richer
     choreography later; this is the part that must work without it. */
  const out = $('#hud-world');
  const worlds = $$('.world');
  const rider = $('.rider');
  let here = null;   // the world you are standing in
  const depth = $('#hud-depth');
  const ground = $('#world3');
  if (out && worlds.length) {
    let ticking = false;
    const pick = () => {
      const mid = innerHeight * 0.4;
      let current = worlds[0];
      for (const w of worlds) if (w.getBoundingClientRect().top <= mid) current = w;
      if (here !== current) document.dispatchEvent(new CustomEvent('world:enter', { detail: current.id }));
      here = current;
      rider?.classList.toggle('is-under', !current.classList.contains('world--surface'));
      // depth is counted from the grass line down; above it there is none
      if (depth && ground) {
        const m = Math.round((scrollY + mid - (ground.getBoundingClientRect().top + scrollY)) / 8);
        const next = m > 0 ? `${m}M` : '';
        if (depth.textContent !== next) depth.textContent = next;
      }
      const label = current.querySelector('[data-i18n$=".label"]')?.textContent?.trim();
      const name  = current.querySelector('[data-i18n$=".h"]')?.textContent?.trim();
      const next = [label, name].filter(Boolean).join(' · ').toUpperCase();
      if (next && out.textContent !== next) out.textContent = next;
      ticking = false;
    };
    addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(pick); }
    }, { passive: true });
    addEventListener('resize', pick, { passive: true });
    pick();
  }

  /* ── Cimol ──────────────────────────────────────────────
     The player. Pet her for a line about the world you are in; leave her
     alone long enough and she naps. Everything here works without GSAP. */
  const pet = $('.rider__cat');
  const say = $('.rider__say');
  if (rider && pet && say) {
    pet.disabled = false;
    const LINES = {
      world1: ['cat.w1.a', 'cat.w1.b'], world2: ['cat.w2.a', 'cat.w2.b'], world3: ['cat.w3.a', 'cat.w3.b'],
      world4: ['cat.w4.a', 'cat.w4.b'], world5: ['cat.w5.a', 'cat.w5.b'], world6: ['cat.w6.a', 'cat.w6.b'],
    };
    const told = {};
    let hush, nap;
    const line = (k) => (window.I18N?.[document.documentElement.lang] || window.I18N?.en || {})[k] || '';
    const speak = (key) => {
      say.textContent = line(key);
      clearTimeout(hush);
      // cleared, not faded: an emptied bubble is display:none, never an invisible one
      hush = setTimeout(() => { say.textContent = ''; }, 4500);
    };
    const settle = () => {
      clearTimeout(nap);
      rider.classList.remove('is-napping');
      nap = setTimeout(() => { rider.classList.add('is-napping'); say.textContent = ''; }, 20000);
    };

    pet.addEventListener('click', () => {
      if (rider.classList.contains('is-napping')) {
        speak('cat.wake');
      } else {
        const lines = LINES[here?.id] || LINES.world1;
        const i = told[here?.id] = ((told[here?.id] ?? -1) + 1) % lines.length;
        speak(lines[i]);
      }
      pet.classList.remove('is-hop');
      void pet.offsetWidth;   // restart the hop on a second pet
      pet.classList.add('is-hop');
      settle();
      document.dispatchEvent(new CustomEvent('cimol:pet'));
    });
    // anything the visitor does keeps her awake (and wakes her without a word);
    // petting her is the only way she says something about it
    addEventListener('scroll', settle, { passive: true });
    addEventListener('pointerdown', (e) => { if (!pet.contains(e.target)) settle(); }, { passive: true });
    addEventListener('keydown', () => { if (document.activeElement !== pet) settle(); });
    settle();
  }

  /* ── the game: gems and achievements ────────────────────
     One gem per world. What you pick up and what you unlock is saved; when
     storage is blocked it lasts the visit. No GSAP needed for any of it. */
  const ACH = { g1: 'ach.g1', all: 'ach.all', core: 'ach.core', pet: 'ach.pet', cv: 'ach.cv', konami: 'ach.konami' };
  const text = (k) => (window.I18N?.[document.documentElement.lang] || window.I18N?.en || {})[k] || '';
  const recall = (k) => { try { const v = JSON.parse(store.get(k, '[]')); return Array.isArray(v) ? v : []; } catch { return []; } };
  const got = new Set(recall('gems'));
  const won = new Set(recall('ach'));
  const toast = $('.toast');
  const queue = [];
  let showing = false;
  const show = () => {
    if (!toast || showing || !queue.length) return;
    showing = true;
    const label = document.createElement('b');
    label.textContent = text('ach.label');
    const what = document.createElement('span');
    what.textContent = text(queue.shift());
    toast.replaceChildren(label, what);
    // emptied rather than faded, so a dismissed toast is gone, not invisible
    setTimeout(() => { toast.replaceChildren(); showing = false; setTimeout(show, 160); }, 4200);
  };
  const unlock = (id) => {
    if (won.has(id)) return;
    won.add(id);
    store.set('ach', JSON.stringify([...won]));
    queue.push(ACH[id]);
    show();
  };

  const gems = $$('.gem');
  const count = $('#gem-count');
  const tally = () => { if (count) count.textContent = `${got.size}/${gems.length}`; };
  for (const g of gems) {
    g.disabled = false;
    if (got.has(g.dataset.gem)) g.classList.add('is-gone');
    g.addEventListener('click', () => {
      if (got.has(g.dataset.gem)) return;
      got.add(g.dataset.gem);
      store.set('gems', JSON.stringify([...got]));
      // hiding the focused button would drop keyboard focus to <body>; it
      // stays (invisible, announced as taken) until focus moves on
      g.classList.add('is-got');
      g.setAttribute('aria-disabled', 'true');
      g.setAttribute('aria-label', text('gem.got'));
      if (document.activeElement === g) g.addEventListener('blur', () => g.classList.add('is-gone'), { once: true });
      else g.classList.add('is-gone');
      tally();
      unlock('g1');
      if (got.size === gems.length) unlock('all');
    });
  }
  tally();

  document.addEventListener('world:enter', (e) => { if (e.detail === 'world6') unlock('core'); });
  document.addEventListener('cimol:pet', () => unlock('pet'));
  document.addEventListener('click', (e) => { if (e.target.closest('a[href$=".pdf"]')) unlock('cv'); });

  // up up down down left right left right B A: thirty lives, as it always was
  const KONAMI = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
  const lives = $('.hud__lives');
  const extraLives = () => { if (lives) lives.textContent = '\u00D730'; };
  if (won.has('konami')) extraLives();
  let typed = [];
  addEventListener('keydown', (e) => {
    typed = [...typed, (e.key || '').toLowerCase()].slice(-KONAMI.length);
    if (typed.join() === KONAMI.join()) { typed = []; extraLives(); unlock('konami'); }
  });

  /* ── the pause button ──────────────────────────────────
     Reduced motion is an OS setting few people know about; this is the
     on-page way to stop the loops. motion.js listens for world:still. */
  const still = $('#still');
  const applyStill = (on) => {
    document.documentElement.classList.toggle('is-still', on);
    still?.setAttribute('aria-pressed', String(on));
    store.set('still', on ? '1' : '0');
    document.dispatchEvent(new CustomEvent('world:still', { detail: on }));
  };
  if (still) {
    applyStill(store.get('still', '0') === '1');
    still.addEventListener('click', () => applyStill(!document.documentElement.classList.contains('is-still')));
  }

  /* ── worlds you cannot see stop moving ─────────────────
     Every terrain loop is CSS; a world off screen pauses its own. */
  if (worlds.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('is-asleep', !e.isIntersecting);
    }, { rootMargin: '120px 0px' });
    worlds.forEach(w => io.observe(w));
  }
})();
