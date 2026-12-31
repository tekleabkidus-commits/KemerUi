/*
 * Promo pop-up for a website that opens its own pop-up on every visit.
 * Paste it once inside that pop-up.
 * 1. The website's own pop-up is hidden and closed at once, always.
 * 2. If a bonus is live, the promo opens over the page after the visitor's
 *    first tap or scroll. This is the same for everybody. Search engines do
 *    not tap or scroll, so they read the normal page.
 * The page itself is never hidden or moved, and its address stays the same.
 */
(function (KEMER) {
  var mark = document.getElementById('kemerPromo');
  if (!mark) return;
  var home = new URL(KEMER).origin, WAIT = 8000;
  mark.id = '';

  /* ---- the website's own pop-up ---- */
  var css = document.createElement('style');
  css.textContent = '[data-kemer-hide],[data-kemer-hide] *{visibility:hidden!important;pointer-events:none!important}';
  document.head.appendChild(css);
  function inPage(el) { return el && el !== document.body && el !== document.documentElement; }
  /* A layer that holds more than our code and a close button is the page. Never touch it. */
  function isPage(el) {
    var copy = el.cloneNode(true), i, list = copy.querySelectorAll('script,style');
    for (i = 0; i < list.length; i++) list[i].remove();
    return (copy.textContent || '').trim().length > 80 || copy.querySelectorAll('a[href],img,input').length > 3;
  }
  var host = null, hidden = [];
  for (var p = mark.parentElement; inPage(p) && !isPage(p); p = p.parentElement) {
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
  var overlay = null, frame = null, before = null, from = 0, shown = null, queue = [], visit = [];
  function remove() {
    if (overlay) overlay.remove();
    overlay = frame = shown = null;
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('message', onMessage);
    if (before && before.isConnected && before.focus) before.focus({ preventScroll: true });
    /* A promo that waits behind a notice opens after the next tap or scroll. */
    if (queue.length) afterFirstMove();
  }
  function onKey(e) { if (e.key === 'Escape') remove(); }
  function onMessage(e) { if (frame && e.source === frame.contentWindow && e.origin === home) { if (e.data === 'kemer-promo-close') remove(); if (e.data === 'kemer-promo-ready' && shown) shown(); } }
  function ask(then, none) {
    var limit = new AbortController(), late = setTimeout(function () { limit.abort(); }, WAIT);
    fetch(KEMER + '/state', { credentials: 'omit', cache: 'no-store', signal: limit.signal })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (state) {
        clearTimeout(late); from = Date.now();
        var seen = [];
        try { seen = (localStorage.getItem('kemerPromoSeen') || '').split(' '); } catch (e) {}
        /* What this player still has to see. A notice comes before a promo. */
        queue = state.popups.filter(function (p) { return visit.indexOf(p.id) < 0 && (!p.once || seen.indexOf(p.id) < 0); });
        if (queue.length) then(); else if (none) none();
      }).catch(function () { if (none) none(); });
  }
  function show() {
    var state = queue.shift();
    visit.push(state.id);
    before = document.activeElement;
    overlay = document.createElement('div');
    overlay.id = 'kemerPromoOverlay';
    overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'Promo code');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;background:rgba(0,0,0,.65);opacity:0;pointer-events:none';
    /* Clear, not hidden: a browser draws a hidden frame only later, and players would see it empty. */
    overlay.inert = true;
    var box = document.createElement('div'), x = document.createElement('button');
    box.style.cssText = 'position:relative;width:480px;max-width:100%;height:700px;max-height:100%;border-radius:12px;overflow:hidden;box-shadow:0 8px 30px rgba(0,0,0,.5)';
    frame = document.createElement('iframe');
    frame.title = 'Promo code'; frame.allow = 'clipboard-write';
    frame.style.cssText = 'display:block;width:100%;height:100%;border:0';
    x.type = 'button'; x.textContent = '\u00d7'; x.setAttribute('aria-label', 'Close');
    x.style.cssText = 'position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font:24px/1 Arial,sans-serif;cursor:pointer;z-index:2';
    x.onclick = remove;
    overlay.onclick = function (e) { if (e.target === overlay) remove(); };
    var late = setTimeout(remove, WAIT);
    /* The promo says when it has something to show. An empty or broken one is never seen. */
    shown = function () {
      clearTimeout(late); shown = null;
      if (!overlay) return;
      overlay.inert = false; overlay.style.pointerEvents = 'auto'; overlay.style.opacity = '1'; x.focus({ preventScroll: true });
      try {
        var seen = (localStorage.getItem('kemerPromoSeen') || '').split(' ').filter(function (id) { return id !== state.id; });
        localStorage.setItem('kemerPromoSeen', seen.concat(state.id).slice(-20).join(' ').trim());
      } catch (e) {}
    };
    frame.src = KEMER + state.page;
    box.append(frame, x); overlay.append(box); document.body.append(overlay);
    document.addEventListener('keydown', onKey, true);
    addEventListener('message', onMessage);
  }

  /* Wait for the first tap or scroll. Nothing is blocked: the tap does its own work first. */
  function layer() {
    for (var el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); inPage(el); el = el.parentElement) if (getComputedStyle(el).position === 'fixed') return el;
    return null;
  }
  function afterFirstMove() {
    var timer = 0, moved = false, normal = layer(), opt = { capture: true, passive: true };
    function soon() { clearTimeout(timer); timer = setTimeout(open, 350); }
    function onClick(e) { if (e.isTrusted) soon(); }
    function onMove(e) { if (e.isTrusted) moved = true; }
    function onScroll() { if (moved) soon(); }
    function open() {
      /* The visitor was faster than the answer of Kemer UI. It opens as soon as that is here. */
      if (!ready) { wanted = soon; return; }
      var a = document.activeElement;
      /* Typing, or a window that the tap has opened: wait for the next tap or scroll. */
      if (a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return;
      if (layer() !== normal && layer()) return;
      stop();
      if (Date.now() - from > 60000) ask(show); else show();
    }
    stop = function () {
      clearTimeout(timer);
      document.removeEventListener('click', onClick, opt);
      ['wheel', 'touchmove', 'keydown'].forEach(function (t) { document.removeEventListener(t, onMove, opt); });
      document.removeEventListener('scroll', onScroll, opt);
    };
    document.addEventListener('click', onClick, opt);
    ['wheel', 'touchmove', 'keydown'].forEach(function (t) { document.addEventListener(t, onMove, opt); });
    document.addEventListener('scroll', onScroll, opt);
  }

  var first = !window.kemerPromoOn;
  window.kemerPromoOn = true;
  var ready = false, wanted = null, stop = function () {};
  closeHost(function () { if (first) afterFirstMove(); });
  if (first) ask(function () { ready = true; if (wanted) wanted(); }, function () { stop(); });
})(__KEMER__);
