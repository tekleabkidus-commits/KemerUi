/*
 * Redeem with one tap. It fills in this website's own promo code form when a
 * player presses Redeem in the promo widget or pop-up of Kemer UI, and does
 * nothing else. It acts once for each press, sees no login and sends no request
 * of its own to this website: the website's own form does that.
 */
(function (KEMER) {
  if (window.kemerRedeemOn) return;
  window.kemerRedeemOn = true;
  var home = new URL(KEMER).origin, busy = false;

  /* Only a frame of Kemer UI that stands on this page may ask. */
  function ours(e) {
    if (e.origin !== home || !e.source || e.source === window) return false;
    var w = e.source;
    for (var i = 0; i < 4 && w.parent !== window; i++) w = w.parent;
    return [].some.call(document.querySelectorAll('iframe'), function (f) {
      return f.contentWindow === w && f.src.indexOf(home + '/') === 0;
    });
  }
  function find(selector) { try { return document.querySelector(selector); } catch (e) { return null; } }
  function texts(selector) {
    try { return [].map.call(document.querySelectorAll(selector), function (el) { return (el.innerText || '').trim(); }).filter(Boolean); } catch (e) { return []; }
  }
  function until(test, time, then) {
    var end = Date.now() + time;
    (function look() {
      var found = test();
      if (found || Date.now() > end) then(found); else setTimeout(look, 100);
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

  function redeem(code, form, done) {
    /* Our own pop-up makes room for the website's one. */
    var cover = document.getElementById('kemerPromoOverlay');
    if (cover) cover.click();
    if (!pair(form)) {
      history.pushState(history.state, '', form.route);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }
    until(function () { return pair(form) || signIn(); }, 8000, function (found) {
      if (!found) return done('none');
      if (found === true) return done('login');
      var before = texts(form.message);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(found.box, code);
      found.box.dispatchEvent(new Event('input', { bubbles: true }));
      setTimeout(function () {
        var now = pair(form);
        if (!now || now.box.value !== code) return done('none');
        var page = document.body.innerText || '';
        now.button.click();
        until(function () {
          var said = texts(form.message), text = document.body.innerText || '', i, answer;
          for (i = 0; i < form.answers.length; i++) {
            answer = form.answers[i];
            /* Words that stood on the page before this press say nothing about it. */
            if (page.indexOf(answer.text) < 0 && text.indexOf(answer.text) >= 0) return [answer.result, answer.text];
          }
          if (signIn()) return ['login'];
          if (said.length && said.join() !== before.join()) return ['site'];
        }, 15000, function (answer) { done(answer ? answer[0] : 'site', answer && answer[1]); });
      }, 250);
    });
  }

  addEventListener('message', function (e) {
    var data = e.data;
    if (!data || typeof data !== 'object' || !/^promo-(hello|redeem)$/.test(data.kemer) || !ours(e)) return;
    function reply(message) { e.source.postMessage(message, home); }
    if (data.kemer === 'promo-hello') return reply({ kemer: 'promo-here' });
    if (busy || typeof data.id !== 'string' || typeof data.code !== 'string' || !/^\S{1,24}$/.test(data.code)) return;
    busy = true;
    reply({ kemer: 'promo-taken', id: data.id });
    function done(result, said) {
      busy = false;
      reply({ kemer: 'promo-result', id: data.id, result: result, said: said || '' });
    }
    /* Kemer UI says which code is live and what the form looks like. */
    fetch(KEMER + '/state', { credentials: 'omit', cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (state) {
        if (state.code !== data.code) return done('old');
        var form = state.redeem;
        if (!form || !/^(\/[\w-]+)*\/popup\/[\w-]+$/.test(form.route)) return done('none');
        redeem(data.code, form, done);
      }).catch(function () { done('none'); });
  });
})(__KEMER__);
