/*
 * Promo pop-up. Paste it once where the website runs a script on every page.
 * Nothing opens and nothing is loaded for it when no bonus is live.
 * 1. An older copy of this code can still be inside a pop-up of the website
 *    that opens on every visit. That pop-up is hidden and closed at once, always.
 * 2. If a bonus is live, the promo opens over the page after the visitor's
 *    first tap or scroll. This is the same for everybody. Search engines do
 *    not tap or scroll, so they read the normal page.
 * 3. A player who has a personal code sees it after login, as often as Kemer UI allows
 *    until it is redeemed or its time ends.
 * 4. Announcements and codes that show at the same time are slides of one
 *    pop-up. The player moves them, and each part has its own rule for how
 *    often it shows.
 * The page itself is never hidden or moved, and its address stays the same.
 */
(function (KEMER) {
  var mark = document.getElementById('kemerPromo');
  var home = new URL(KEMER).origin, WAIT = 15000, kemer = window.kemerPlayer;
  if (mark) mark.id = '';

  /* ---- the website's own pop-up ---- */
  var css = document.createElement('style');
  css.textContent = '[data-kemer-hide],[data-kemer-hide] *{visibility:hidden!important;pointer-events:none!important}' +
    '.kemer-box{position:relative;width:480px;max-width:100%;height:700px;max-height:100%;border-radius:12px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.5)}' +
    '.kemer-box.own{width:400px;border-radius:20px;box-shadow:0 18px 50px rgba(0,0,0,.55)}@media(min-width:960px){.kemer-box.own{width:920px;height:520px}}';
  document.head.appendChild(css);
  function inPage(el) { return el && el !== document.body && el !== document.documentElement; }
  /* A layer that holds more than our code and a close button is the page. Never touch it. */
  function isPage(el) {
    var copy = el.cloneNode(true), i, list = copy.querySelectorAll('script,style');
    for (i = 0; i < list.length; i++) list[i].remove();
    return (copy.textContent || '').trim().length > 80 || copy.querySelectorAll('a[href],img,input').length > 3;
  }
  var host = null, hidden = [];
  for (var p = mark && mark.parentElement; inPage(p) && !isPage(p); p = p.parentElement) {
    var c = getComputedStyle(p);
    if (c.position === 'fixed' || (c.position === 'absolute' && +c.zIndex > 0) || p.tagName === 'DIALOG' || p.getAttribute('role') === 'dialog' ||
      /modal|pop-?up|dialog|overlay/i.test(p.getAttribute('class') || '')) host = p;
  }
  function hide(el) { if (hidden.indexOf(el) < 0) { hidden.push(el); el.setAttribute('data-kemer-hide', ''); } }
  /* The dark background can be a layer of its own, beside the pop-up. */
  function hideAll() {
    if (!host) return;
    hide(host);
    for (var at = host; inPage(at); at = at.parentElement) {
      [].forEach.call(at.parentElement ? at.parentElement.children : [], function (el) {
        if (el === at || el === overlay || el.contains(host) || /^(SCRIPT|STYLE)$/.test(el.tagName)) return;
        var r = el.getBoundingClientRect();
        if (getComputedStyle(el).position === 'fixed' && r.width >= innerWidth * .95 && r.height >= innerHeight * .95 && !el.querySelector('a,img,input,button,iframe') && !(el.textContent || '').trim()) hide(el);
      });
    }
  }
  function isHostCloseButton(el) {
    var text = (el.textContent || '').trim(), aria = (el.getAttribute('aria-label') || '').trim(),
      title = (el.getAttribute('title') || '').trim(), cls = el.getAttribute('class') || '';
    return !mark.contains(el) && (/^[\u00d7\u2715\u2716\u2a2fX]$/.test(text) || /close|dismiss/i.test(aria) || /close|dismiss/i.test(title) ||
      /\b(close|dismiss|popup-close|modal-close|btn-close|close-btn|close-button)\b/i.test(cls));
  }
  /* Every match in the pop-up, innermost first: a press on it also reaches what is around it. */
  function closeButtons() {
    var list = [].filter.call(host.querySelectorAll('button,[role="button"],a,[onclick],i,span,div'), function (el) { return isHostCloseButton(el) && el.getClientRects().length; });
    return list.filter(function (el) { return !list.some(function (other) { return other !== el && el.contains(other); }); });
  }
  function gone() { return !mark.isConnected || !host.isConnected || getComputedStyle(host).display === 'none'; }
  function unlock() {
    [document.body, document.documentElement].forEach(function (el) {
      if (getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'auto', 'important');
    });
  }
  /* The website may use the same layer again, for its sign-in for example. */
  function giveBack() { hidden.forEach(function (el) { el.removeAttribute('data-kemer-hide'); }); hidden = []; }
  function closeHost(then) {
    if (!host) return then();
    var until = Date.now() + 3000, turn = 0;
    hideAll();
    (function press() {
      hideAll();
      if (!gone()) { var list = closeButtons(); if (list.length) list[turn++ % list.length].click(); }
      if (gone()) { then(); return void setTimeout(function () { unlock(); giveBack(); }, 500); }
      if (Date.now() < until) return void setTimeout(press, 60);
      /* No X was found. It stays hidden until the website takes it away itself. */
      unlock(); then();
      var wait = setInterval(function () { if (gone()) { clearInterval(wait); giveBack(); } }, 200);
    })();
  }

  /* ---- the promo ---- */
  var overlay = null, frame = null, before = null, from = 0, shown = null, parts = [], visit = [], fits = null;
  function remove() {
    if (overlay) overlay.remove();
    overlay = frame = shown = fits = null;
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('message', onMessage);
    if (before && before.isConnected && before.focus) before.focus({ preventScroll: true });
  }
  function onKey(e) { if (e.key === 'Escape') remove(); }
  function onMessage(e) {
    if (!frame || e.source !== frame.contentWindow || e.origin !== home) return;
    var data = e.data || {};
    if (data === 'kemer-promo-close') remove();
    if (data === 'kemer-promo-ready' && shown) shown();
    /* An announcement by itself is only as tall as what is in it. */
    if (data.kemer === 'promo-size' && fits) fits(+data.height || 0);
    if (data.kemer === 'promo-seen') keep(String(data.name));
  }
  /* The slides that this visitor has looked at. One that nobody reached comes back at the next visit. */
  var looked = [];
  function keep(name) {
    if (shown) return void looked.push(name);
    parts.forEach(function (p) {
      if (p.own || p.test || (p.info || '') !== name) return;
      try {
        var seen = (localStorage.getItem('kemerPromoSeen') || '').split(' ').filter(function (id) { return id !== p.id; });
        localStorage.setItem('kemerPromoSeen', seen.concat(p.id).slice(-20).join(' ').trim());
      } catch (e) {}
    });
  }
  /* Once in a visit. Another account on this page is another visitor, and the first one is who was here before the login. */
  var account = null;
  function turn(p) {
    var who = kemer.player;
    if (who && !account) account = who;
    return (p.codes && who && who !== account ? who + ' ' : '') + p.id;
  }
  function ask(then, none) {
    (kemer.open ? kemer.open() : Promise.all([kemer.state(true), kemer.own()])).then(function (got) {
      var state = got[0], mine = got[1];
      from = Date.now();
      var seen = [], done = mine ? mine.done.concat(mine.refused || []) : [], own = !!mine && mine.mine.some(function (one) { return done.indexOf(one.id) < 0; }), who = kemer.player;
      try { seen = (localStorage.getItem('kemerPromoSeen') || '').split(' '); } catch (e) {}
      /* What this player still has to see: announcements first, and then the codes. */
      parts = state.popups.filter(function (p) {
        /* The personal code and the codes for everybody are slides beside each other.
           A code that this player has redeemed, or that the website refused, opens nothing. */
        if (p.codes && (own || p.codes.every(function (id) { return done.indexOf(id) >= 0; }))) return false;
        return visit.indexOf(turn(p)) < 0 && (!p.once || seen.indexOf(p.id) < 0);
      });
      /* A test shows at every visit, to the test players alone. */
      if (mine && mine.tests) {
          parts = mine.test_notices.map(function (name) { return { id: 'test ' + name, info: name, test: true }; }).concat(parts);
          if (mine.tests.length) parts.push({ id: 'test ' + who, codes: [], test: true });
          parts = parts.filter(function (p) { return !p.test || visit.indexOf(turn(p)) < 0; });
      }
      if (own && visit.indexOf('own ' + who) < 0) parts.push({ id: 'own ' + who, own: true });
      if (parts.length) then(); else if (none) none();
    }).catch(function () { if (none) none(); });
  }
  function show() {
    var own = parts.some(function (p) { return p.own; }), codes = parts.some(function (p) { return p.codes; }),
      info = parts.filter(function (p) { return p.info; }).map(function (p) { return p.info; });
    visit = visit.concat(parts.map(turn));
    looked = [];
    before = document.activeElement;
    overlay = document.createElement('div');
    overlay.id = 'kemerPromoOverlay';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Promo code');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;background:rgba(0,0,0,.65);opacity:0;pointer-events:none';
    /* Clear, not hidden: a browser draws a hidden frame only later, and players would see it empty. */
    overlay.inert = true;
    var box = document.createElement('div'), x = document.createElement('button');
    box.className = 'kemer-box' + (own ? ' own' : '');
    fits = function (height) { box.style.height = height ? Math.max(120, Math.min(700, height)) + 'px' : ''; };
    frame = document.createElement('iframe');
    frame.title = 'Promo code'; frame.allow = 'clipboard-write';
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0';
    x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Close');
    x.style.cssText = 'position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,' + (own ? .5 : .6) + ');color:#fff;font:24px/1 Arial,sans-serif;cursor:pointer;z-index:2';
    x.onclick = remove;
    overlay.onclick = function (e) { if (e.target === overlay) remove(); };
    var late = setTimeout(remove, WAIT);
    /* The promo says when it has something to show. An empty or broken one is never seen. */
    shown = function () {
      clearTimeout(late); shown = null;
      if (!overlay) return;
      overlay.inert = false; overlay.style.pointerEvents = 'auto'; overlay.style.opacity = '1'; x.focus({ preventScroll: true });
      looked.forEach(keep);
    };
    frame.src = KEMER + (own || (codes && kemer.player) ? '/own' : codes ? '/popup' : '/notice') + (info.length ? '?info=' + info.join(',') : '');
    box.append(frame, x); overlay.append(box); document.body.append(overlay);
    document.addEventListener('keydown', onKey, true);
    addEventListener('message', onMessage);
  }

  /* Wait for the first tap or scroll. Nothing is blocked: the tap does its own work first. */
  function layer() {
    for (var el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); inPage(el); el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return el;
    return null;
  }
  var calms = ['pointerdown', 'touchstart', 'keydown', 'wheel', 'click'];
  function afterFirstMove() {
    var timer = 0, moved = false, scrolled = 0, normal, opt = { capture: true, passive: true };
    function soon() { clearTimeout(timer); timer = setTimeout(open, 350); }
    /* How the page is before the visitor does anything. This code can run before there is a page. */
    function calm(e) { if (e.isTrusted && normal === undefined) normal = layer(); }
    function onClick(e) { if (e.isTrusted) soon(); }
    /* A busy page can hear of the scroll before it hears of the finger or the wheel. */
    function onMove(e) { if (e.isTrusted) { moved = true; if (Date.now() - scrolled < 500) soon(); } }
    function onScroll() { scrolled = Date.now(); if (moved) soon(); }
    function open() {
      /* The visitor was faster than the answer of Kemer UI. It opens as soon as that is here. */
      if (!ready) { wanted = soon; return; }
      var a = document.activeElement;
      /* Typing, or a window that the tap has opened: wait for the next tap or scroll. */
      if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
      if (layer() !== normal && layer()) return;
      if ([].some.call(document.querySelectorAll('input[type=password]'), function (el) { return el.getClientRects().length; })) return;
      stop();
      if (Date.now() - from > 60000) ask(show); else show();
    }
    stop = function () {
      clearTimeout(timer);
      calms.forEach(function (t) { document.removeEventListener(t, calm, opt); });
      document.removeEventListener('click', onClick, opt);
      ['wheel', 'touchmove', 'keydown'].forEach(function (t) { document.removeEventListener(t, onMove, opt); });
      document.removeEventListener('scroll', onScroll, opt);
    };
    calms.forEach(function (t) { document.addEventListener(t, calm, opt); });
    document.addEventListener('click', onClick, opt);
    ['wheel', 'touchmove', 'keydown'].forEach(function (t) { document.addEventListener(t, onMove, opt); });
    document.addEventListener('scroll', onScroll, opt);
  }

  var first = !window.kemerPromoOn;
  window.kemerPromoOn = true;
  var ready = false, wanted = null, stop = function () {};
  function look() { ask(function () { ready = true; if (wanted) wanted(); }, function () { stop(); }); }
  closeHost(function () { if (first) afterFirstMove(); });
  if (first) {
    look();
    /* Login or logout without a new page: look again at what this player still has to see. */
    kemer.change(function () { if (overlay) return; stop(); ready = false; wanted = null; afterFirstMove(); look(); });
    /* Redeem works in the website's own window. The promo makes room, and comes back with the answer. */
    kemer.cover = function (step) {
      if (!overlay) return;
      if (step === 'close') return remove();
      overlay.style.display = step === 'hide' ? 'none' : 'flex';
      if (step === 'show') overlay.querySelector('button').focus({ preventScroll: true });
    };
  }
})(__KEMER__);
