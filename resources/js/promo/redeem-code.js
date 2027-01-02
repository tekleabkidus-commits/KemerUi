/*
 * Promo codes of Kemer UI on this website. This part does four things.
 * 1. Redeem with one tap: when a player presses Redeem in the promo, it fills
 *    in this website's own promo code form. It acts once for each press.
 * 2. It sees which code a player types in that form and what the website
 *    answers, so that a redeemed code goes away for that player.
 * 3. It tells the promo which player ID is signed in. It reads the ID and
 *    nothing else about the player, and never the login.
 * 4. It reads the website's public list of winners, when a page shows the
 *    widget of the winners, and gives that widget its room on the page.
 * It sends no other request of its own to this website, and redeems nothing
 * by itself: the website's own form does.
 */
(function (KEMER) {
  if (window.kemerPlayer) return;
  /* An older copy of this code may already answer to Redeem. */
  var older = window.kemerRedeemOn, home = new URL(KEMER).origin, busy = false, acting = false, frames = [], heard = [], back = 0;
  window.kemerRedeemOn = true;
  var api = window.kemerPlayer = { cover: null, player: null, state: state, own: own, open: open, change: function (then) { heard.push(then); } };

  function find(selector) { try { return document.querySelector(selector); } catch (e) { return null; } }
  function texts(selector) {
    try { return [].map.call(document.querySelectorAll(selector), function (el) { return (el.innerText || '').trim(); }).filter(Boolean); } catch (e) { return []; }
  }
  function keep(name, value) {
    try { if (value === undefined) return JSON.parse(localStorage.getItem(name)) || []; localStorage.setItem(name, JSON.stringify(value.slice(-20))); } catch (e) {}
    return [];
  }

  /* ---- the player ---- */
  function id(value) { value = String(value == null ? '' : value).trim(); return /^[A-Za-z0-9_-]{3,32}$/.test(value) ? value : null; }
  function look() {
    var stores = ['sessionStorage', 'localStorage'], found = null, el;
    for (var i = 0; i < 2 && !found; i++) try { found = id(JSON.parse(window[stores[i]].getItem('player')).id); } catch (e) {}
    if (!found && (el = find('.ptp-user-id_num span'))) found = id(el.textContent);
    return found;
  }

  /* ---- Kemer UI ---- */
  var last = null, asked = 0;
  /* When Kemer UI is slow or down, this browser leaves it alone for a while: 30 seconds, then longer each time, at most 10 minutes. */
  function rest(add) {
    try {
      var now = Date.now(), old = JSON.parse(sessionStorage.getItem('kemerPromoRest')) || [0, 0];
      if (add === undefined) return now < old[0] && old[0] - now < 9e5;
      if (add) { old[1] = Math.min(6e5, old[1] * 2 || 3e4); sessionStorage.setItem('kemerPromoRest', JSON.stringify([now + old[1], old[1]])); } else if (old[1]) sessionStorage.removeItem('kemerPromoRest');
    } catch (e) {}
    return false;
  }
  function get(path, body) {
    var limit = new AbortController(), late = setTimeout(function () { late = 0; limit.abort(); }, 8000);
    return fetch(KEMER + path, { method: body ? 'POST' : 'GET', body: body && new URLSearchParams(body), credentials: 'omit', cache: 'no-store', signal: limit.signal })
      .then(function (r) { clearTimeout(late); if (r.status < 500) rest(false); if (!r.ok) throw r.status; return r.status === 204 ? null : r.json(); })
      .catch(function (why) { if (!late || why >= 500) rest(true); throw why; });
  }
  /* What is live for everybody, and how the website's own form is filled in. */
  function state(fresh) {
    /* The parts of this script ask at the same moment, and share one answer. */
    if (!last || Date.now() - asked > (fresh ? 1500 : 60000)) {
      asked = Date.now();
      last = get('/state'); last.catch(function () { last = null; });
    }
    return last;
  }
  /* What is live for the player who is signed in: nothing is asked when nothing can be. */
  function own(fresh) {
    var who = api.player;
    return state(fresh).then(function (all) {
      return who && (all.own || all.codes.length) ? get('/player', { player: who }).catch(function () { return null; }) : null;
    });
  }
  /*
   * The same for the pop-up, at every page of a visit. It needs no codes, only
   * what is still open. So one answer serves five minutes, unless something has
   * changed in Kemer UI meanwhile, a code starts or ends, or this player redeems one.
   */
  function open() {
    if (rest()) return Promise.reject();
    return state(true).then(function (all) {
      var who = api.player, now = Date.now(), kept = null;
      try { kept = JSON.parse(sessionStorage.getItem('kemerPromoMine')); } catch (e) {}
      if (kept && kept.who === who && kept.mark === all.mark && now >= kept.from && now < kept.until) return [all, kept.mine];
      return own().then(function (mine) {
        if (!mine || !all.mark || mine.tests) return [all, mine];
        var brief = { mine: mine.mine.map(function (one) { return { id: one.id }; }), done: mine.done, refused: mine.refused },
          left = mine.changes_at ? Date.parse(mine.changes_at) - Date.parse(mine.now) : 3e5;
        try { sessionStorage.setItem('kemerPromoMine', JSON.stringify({ who: who, mark: all.mark, from: now, until: now + Math.min(3e5, left), mine: brief })); } catch (e) {}
        return [all, brief];
      });
    });
  }
  /* The website has answered. Kemer UI hears it, at the next visit if not now. */
  function report(code, result, but, amount) {
    var who = api.player, owing = result === 'deposit';
    try { sessionStorage.removeItem('kemerPromoMine'); } catch (e) {}
    /* A deposit that the website asks for stays in mind here, until another answer comes. */
    keep('kemerPromoDeposit', keep('kemerPromoDeposit').filter(function (x) { return x[0] !== who || x[1] !== code; }).concat(owing ? [[who, code, amount]] : []));
    if (owing) frames.forEach(function (w) { owes(w, code, amount); });
    if (who) { keep('kemerPromoTell', keep('kemerPromoTell').concat([[who, code, result]])); send(); }
    else if (final(result)) keep('kemerPromoDone', keep('kemerPromoDone').concat(code));
    if (final(result)) each({ kemer: 'promo-gone', code: code }, but);
  }
  function send() {
    var one = keep('kemerPromoTell')[0];
    if (!one) return;
    function sent() { keep('kemerPromoTell', keep('kemerPromoTell').filter(function (x) { return x.join() !== one.join(); })); send(); }
    get('/redeemed', { player: one[0], code: one[1], result: one[2] }).then(sent, function (why) { if (why >= 400 && why < 500 && why !== 429) sent(); });
  }

  /* ---- our frames on this page ---- */
  function ours(e) {
    if (e.origin !== home || !e.source || e.source === window) return null;
    var w = e.source;
    for (var i = 0; i < 4 && w.parent !== window; i++) w = w.parent;
    return [].filter.call(document.querySelectorAll('iframe'), function (f) {
      return f.contentWindow === w && f.src.indexOf(home + '/') === 0;
    })[0];
  }
  function each(message, but) {
    frames = frames.filter(function (w) { return !w.closed; });
    frames.forEach(function (w) { if (w !== but) w.postMessage(message, home); });
  }
  function introduce(w) {
    w.postMessage({ kemer: 'promo-player', player: api.player }, home);
    keep('kemerPromoDeposit').forEach(function (x) { if (x[0] === api.player) owes(w, x[1], x[2]); });
    if (!api.player) keep('kemerPromoDone').forEach(function (code) { w.postMessage({ kemer: 'promo-gone', code: code }, home); });
  }

  /* The website's own way to its deposit page: a link, or a button that is called so, in English or Amharic. */
  function cashier() {
    return buttons().filter(function (el) {
      return (el.tagName === 'A' && /\/(cashier|deposit)([/?#]|$)/i.test(el.getAttribute('href') || '')) || /^(deposit|\u12f2\u1356\u12da\u1275|\u1270\u1240\u121b\u132d)$/i.test((el.innerText || el.value || '').trim());
    })[0];
  }
  /* `go`: the promo can have a button that leads there. */
  function owes(w, code, amount) {
    function say(go) { w.postMessage({ kemer: 'promo-deposit', code: code, amount: amount, go: go }, home); }
    say(!!cashier());
    /* On a page that is still loading, it comes a little later. */
    if (!cashier()) until(cashier, 8000, function (found) { if (found) say(true); });
  }

  /* ---- the website's own form ---- */
  function until(test, time, then) {
    var end = Date.now() + time;
    (function again() {
      var found = test();
      if (found || Date.now() > end) then(found); else setTimeout(again, 100);
    })();
  }
  /* The button has to stand in the same small form as the code box. */
  function pair(form) {
    var box = find(form.box);
    if (!box || box.tagName !== 'INPUT' || !/^(text|search|)$/.test(box.getAttribute('type') || '') || !box.getClientRects().length) return null;
    for (var el = box.parentElement, i = 0; el && el !== document.body && i < 8; el = el.parentElement, i++) {
      var button = null;
      try { button = el.querySelector(form.button); } catch (e) {}
      if (button) return el.querySelectorAll('input:not([type=button]):not([type=submit]):not([type=hidden])').length === 1 ? { box: box, button: button } : null;
    }
    return null;
  }
  function signIn() { return /login|signin|sign-in|returnurl/i.test(location.pathname + location.search); }
  function buttons() {
    return [].filter.call(document.querySelectorAll('button,a,[role=button],input[type=button],input[type=submit]'), function (el) {
      return el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
    });
  }
  /* What stands at the middle of an element: 1 it is in front, -1 something covers it, 0 it is outside the screen. */
  function front(el) {
    var r = el.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !at ? 0 : el.contains(at) || at.contains(el) ? 1 : -1;
  }
  /*
   * A code that works opens a window of the website over its form: a picture, a
   * line and a button. Its words depend on the bonus and on the language, so
   * they are not read. A window that asks for something, or that leaves the
   * form free, is not this one.
   */
  function won(known) {
    var now = pair(form), list, i, el, w;
    if (!now || front(now.box) + front(now.button) >= 0) return false;
    list = buttons();
    for (i = 0; i < list.length; i++) {
      el = w = list[i];
      if (known.indexOf(el) >= 0 || !/\p{L}/u.test(el.value || el.innerText || '') || front(el) !== 1) continue;
      while (w.parentElement !== document.body && !w.parentElement.contains(now.box)) w = w.parentElement;
      if (w.contains(now.box) || w.querySelector('#kemerPromoOverlay,iframe,select,textarea,input:not([type=button]):not([type=submit]):not([type=hidden])')) continue;
      if (w.querySelector('img,svg,picture,canvas,i') && buttons().filter(function (b) { return w.contains(b); }).length < 4) return true;
    }
    return false;
  }
  /* Does the page say this? {amount} stands for any sum of money, and comes back as a number. */
  function says(one, page) {
    var parts = one.text.split('{amount}');
    if (parts.length < 2) return page.indexOf(one.text) >= 0 ? [one.result, one.text] : null;
    var found = new RegExp(parts.map(function (x) { return x.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replace(/\s+/g, '\\s+'); }).join('(\\d(?:[\\d,.\\s]*\\d)?)'), 'i').exec(page);
    return found ? [one.result, found[0], parseInt(found[1].replace(/\.\d{1,2}$/, '').replace(/\D/g, ''), 10) || 0] : null;
  }
  /* Call this before the press, and what it gives back after it. */
  function listen(form) {
    var before = texts(form.message), page = document.body.innerText || '', old = {}, known = buttons(), stays = 0;
    /* Words that stood on the page before this press say nothing about it. */
    form.answers.forEach(function (one) { old[one.text] = !!says(one, page); });
    return function (then) {
      until(function () {
        var said = texts(form.message), text = document.body.innerText || '', i, one, found;
        for (i = 0; i < form.answers.length; i++) {
          one = form.answers[i];
          found = says(one, text);
          if (!found) old[one.text] = false; else if (!old[one.text]) return found;
        }
        if (signIn()) return ['login'];
        if (said.length && said.join() !== before.join()) return ['site'];
        /* It has to stay for a moment, and only somebody who is signed in can win. */
        stays = form.dialog && api.player && won(known) ? stays + 1 : 0;
        if (stays > 3) return ['ok'];
      }, 15000, function (answer) { then(answer ? answer[0] : 'site', answer && answer[1], answer && answer[2]); });
    };
  }
  function final(result) { return result === 'ok' || result === 'used' || result === 'expired'; }

  /* A code that the player types, without our button. It only looks. */
  var form = null;
  function typed(target) {
    if (acting || !form || !target || target.nodeType !== 1) return;
    var now = pair(form);
    if (!now || !(target === now.box || now.button.contains(target))) return;
    var code = now.box.value.trim();
    if (!/^\S{1,24}$/.test(code)) return;
    var who = api.player;
    listen(form)(function (result, said, amount) {
      if (who !== api.player) return;
      if (final(result)) return report(code, result);
      /* Any other answer is of interest only when the code is one of ours. Any other word stays here. */
      if (result === 'fail' || result === 'deposit') state().then(function (all) {
        return own().then(function (mine) {
          function same(text) { return text.toLowerCase() === code.toLowerCase(); }
          var found = (mine ? mine.mine.map(function (one) { return one.code; }) : []).concat(all.codes, mine && mine.tests || []).filter(same)[0];
          if (found) report(found, result, null, amount);
        });
      }).catch(function () {});
    });
  }
  document.addEventListener('click', function (e) { var b = e.target; if (form && b && b.nodeType === 1 && !(b.tagName === 'INPUT' && b.type !== 'button' && b.type !== 'submit')) typed(b); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Enter') typed(e.target); }, true);

  function redeem(code, personal, done) {
    /* Our own pop-up makes room for the website's one, and comes back with the answer. */
    var cover = document.getElementById('kemerPromoOverlay'), hidden = cover && api.cover, pushed = false, from = location.pathname + location.search;
    if (hidden) api.cover('hide'); else if (cover) cover.click();
    function go(path) {
      history.pushState(history.state, '', path);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }
    function end(result, said, amount) {
      var owing = result === 'deposit';
      if (!(final(result) ? hidden || personal : owing || result === 'fail' && personal)) { if (hidden) api.cover('close'); return done(result, said); }
      if (owing && !hidden) back = Date.now() + 2e4;
      done(result, said, amount);
      setTimeout(function () {
        if (pushed && location.pathname === form.route) history.back();
        if (hidden) api.cover('show');
      }, 1100);
      /* The website closes its form by itself after this answer, and then stands on the page that the form belongs to. The player goes back to the page with the promo. */
      if (owing && pushed) until(function () { return location.pathname === form.route.replace(/\/popup\/.*$/, '') && location.pathname + location.search !== from; }, 3000, function (left) { if (left) go(from); });
    }
    if (!pair(form)) {
      pushed = true;
      go(form.route);
    }
    until(function () { return pair(form) || signIn(); }, 8000, function (found) {
      if (!found) return end('none');
      if (found === true) return end('login');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(found.box, code);
      found.box.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () {
        var now = pair(form);
        if (!now || now.box.value !== code) return end('none');
        var answer = listen(form);
        acting = true; now.button.click(); acting = false;
        answer(end);
      }, 250);
    });
  }

  addEventListener('message', function (e) {
    var data = e.data;
    if (!data || typeof data !== 'object' || !/^promo-(hello|redeem|cashier)$/.test(data.kemer)) return;
    var place = ours(e), cover = document.getElementById('kemerPromoOverlay');
    if (!place) return;
    function reply(message) { e.source.postMessage(message, home); }
    if (data.kemer === 'promo-hello') {
      if (frames.indexOf(e.source) < 0) frames.push(e.source);
      reply({ kemer: 'promo-here' });
      /* The player is back from the website's form: the widget that has the answer comes into view. */
      if (Date.now() < back && !(cover && cover.contains(place))) { back = 0; setTimeout(function () { place.scrollIntoView({ block: 'center' }); }, 400); }
      return introduce(e.source);
    }
    /* The player has pressed our button to the deposit page: it presses the one of the website. */
    if (data.kemer === 'promo-cashier') {
      var way = cashier();
      if (way && cover && api.cover) api.cover('close');
      return void (way && way.click());
    }
    if (older || busy || typeof data.id !== 'string' || typeof data.code !== 'string' || !/^\S{1,24}$/.test(data.code)) return;
    var personal = false;
    busy = true;
    reply({ kemer: 'promo-taken', id: data.id });
    function done(result, said, amount) {
      busy = false;
      if (result === 'deposit') report(data.code, result, null, amount);
      reply({ kemer: 'promo-result', id: data.id, result: result, said: said || '' });
      if (final(result) || result === 'fail') report(data.code, result, e.source);
    }
    /* Kemer UI says which codes are live for this player and what the form looks like. */
    state(true).then(function (all) {
      return own().then(function (mine) {
        personal = !!mine && mine.mine.some(function (one) { return one.code === data.code; });
        if (!personal && all.codes.concat(mine && mine.tests || []).indexOf(data.code) < 0) return done('old');
        form = all.form;
        if (!all.redeem || !/^(\/[\w-]+)*\/popup\/[\w-]+$/.test(form.route)) return done('none');
        redeem(data.code, personal, done);
      });
    }).catch(function () { done('none'); });
  });

  /* ---- the widget of the winners ---- */
  /*
   * It shows the list that this website shows to everybody under Fast Games,
   * where the player numbers are hidden. A frame can't read it, and this page
   * can, at the website's own address. Nothing is read before a widget asks.
   * The widget decides when to ask again and how high it is.
   */
  var lists = {}, strips = [], rooms = [];
  function winners(number) {
    var kept = lists[number];
    /* Two widgets on one page share an answer. */
    if (kept && Date.now() - kept.at < 15000) return kept.rows;
    var limit = new AbortController(), late = setTimeout(function () { limit.abort(); }, 8000);
    kept = lists[number] = { at: Date.now(), rows: fetch('/siteapi/Statistics/GetTopWinners?dateType=' + number + '&lobbyName=fastgames', { signal: limit.signal }).then(function (r) {
      if (!r.ok) throw r.status;
      return r.json();
    }).then(function (all) {
      clearTimeout(late);
      return all.bigWins.slice(0, 50).map(function (x) { return { game: x.gameImgAlt, player: x.playerId, sum: x.winAmount, money: x.currencyId, time: x.creationTime }; });
    }) };
    kept.rows.catch(function () { clearTimeout(late); if (lists[number] === kept) delete lists[number]; });
    return kept.rows;
  }
  /* Is the website dark behind this frame? */
  function dark(el) {
    for (; el; el = el.parentElement) {
      var c = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?/.exec(getComputedStyle(el).backgroundColor);
      if (c && (c[4] === undefined || c[4] > .5)) return c[1] * .3 + c[2] * .59 + c[3] * .11 < 110;
    }
    return false;
  }
  function here(w, place) {
    w.postMessage({ kemer: 'winners-here', dark: dark(place), lang: (/^\/([a-z]{2})(\/|$)/.exec(location.pathname) || [0, document.documentElement.lang])[1] }, home);
  }
  /*
   * A frame can't change its own height. Where the loader of Kemer UI stands
   * around it, the loader does that. A reader who is further down stays at the
   * same words when the widget opens or closes above.
   */
  function room(place, data) {
    var px = Math.max(0, Math.min(400, +data.px || 0)), one = rooms.filter(function (x) { return x.place === place; })[0], scroll = place.parentElement, sum = 0, id, was;
    if (!one) rooms.push(one = { place: place, height: place.style.height || (parseInt(place.getAttribute('height'), 10) || 0) + 'px', parts: {} });
    id = '#' + data.id;
    was = one.parts[id] || 0;
    one.parts[id] = px;
    for (id in one.parts) sum += one.parts[id];
    while (scroll && scroll !== document.body && !(scroll.scrollHeight > scroll.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroll).overflowY))) scroll = scroll.parentElement;
    if (!scroll || scroll === document.body) scroll = document.scrollingElement;
    var loader = place.closest('[data-modular-cms]'), above = place.getBoundingClientRect().top + (+data.top || 0) + was <= 0 && scroll.scrollTop > 0 && (data.still || !loader);
    /* Some browsers hold the reader's place by themselves. Only one of us may. */
    scroll.style.overflowAnchor = 'none';
    setTimeout(function () { scroll.style.overflowAnchor = ''; }, 300);
    /* A browser lets a frame that is out of view wait, and the loader with it. It sets the same height a little later. */
    if (loader) { if (above) place.style.height = place.offsetHeight + px - was + 'px'; } else {
      place.style.transition = data.still || above ? '' : 'height .35s ease';
      place.style.height = sum ? 'calc(' + one.height + ' + ' + sum + 'px)' : one.height;
    }
    if (above) scroll.scrollTop += px - was;
  }
  addEventListener('message', function (e) {
    var data = e.data, place, one;
    if (!data || typeof data !== 'object' || !/^winners-(ask|room)$/.test(data.kemer) || !(place = ours(e))) return;
    if (data.kemer === 'winners-room') return room(place, data);
    strips = strips.filter(function (x) { return !x.w.closed && x.place.isConnected; });
    one = strips.filter(function (x) { return x.w === e.source; })[0];
    if (!one) strips.push(one = { w: e.source, place: place, dark: dark(place) });
    if (data.list !== 1 && data.list !== 2) return here(e.source, place);
    function give(rows) { one.w.postMessage({ kemer: 'winners-list', list: data.list, rows: rows }, home); }
    winners(data.list).then(give, function () { give(null); });
  });

  api.player = look();
  if (!rest()) send();
  if (!rest()) state().then(function (all) { form = all.form; }).catch(function () {});
  /* The ID appears after login and goes away after logout. */
  setInterval(function () {
    strips.forEach(function (x) { var now = x.place.isConnected && dark(x.place); if (now !== x.dark) { x.dark = now; here(x.w, x.place); } });
    var now = look();
    if (now === api.player) return;
    api.player = now;
    frames.forEach(introduce);
    heard.forEach(function (then) { then(); });
  }, 1500);
})(__KEMER__);
