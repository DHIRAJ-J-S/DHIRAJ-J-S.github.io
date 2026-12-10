/* Site shell: view switching (game <-> classic), scroll reveals, counters, nav state.
   The 3D game lives in game.js and talks to this file through window.Site. */
(function () {
  'use strict';

  var root = document.documentElement, body = document.body;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var curtain = $('#curtain');
  var modeListeners = [];
  var busy = false, gameAvailable = true;

  root.classList.add('js');

  // ---------- view switching ----------
  function apply(mode, keepHash) {
    body.setAttribute('data-mode', mode);
    if (mode === 'game') {
      if (!keepHash && location.hash) history.replaceState(null, '', location.pathname + location.search);
      window.scrollTo(0, 0);
    } else if (!keepHash) {
      history.replaceState(null, '', '#classic');
      window.scrollTo(0, 0);
    }
    modeListeners.forEach(function (fn) { fn(mode); });
  }

  function setMode(mode) {
    if (busy || mode === body.getAttribute('data-mode')) return;
    if (mode === 'game' && !gameAvailable) return;
    if (reduced) { apply(mode); return; }
    busy = true;
    curtain.className = 'curtain in';
    setTimeout(function () {
      apply(mode);
      curtain.className = 'curtain out';
      setTimeout(function () { curtain.className = 'curtain'; busy = false; }, 460);
    }, 440);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-action]');
    if (t) setMode(t.getAttribute('data-action'));
  });

  // Called by game.js when WebGL or the 3D library is not available.
  function noGame(reason) {
    gameAvailable = false;
    apply('classic', true);
    $$('[data-action="game"]').forEach(function (b) { b.hidden = true; });
    var note = document.createElement('p');
    note.className = 'nogame-note';
    note.textContent = 'The 3D version could not start on this device (' + reason + '). Everything is on this page.';
    var bar = $('.topbar');
    bar.parentNode.insertBefore(note, bar.nextSibling);
  }

  // ---------- scroll reveals ----------
  $$('#classic .sec > h2').forEach(function (el) { el.setAttribute('data-rv', ''); });
  $$('#classic .sec-body').forEach(function (bodyEl) {
    Array.prototype.forEach.call(bodyEl.children, function (el) { el.setAttribute('data-rv', ''); });
  });
  $$('#classic .hero > [data-rv]').forEach(function (el, i) { el.style.setProperty('--d', i); });

  function countUp(el) {
    var end = parseFloat(el.getAttribute('data-count')), dec = +el.getAttribute('data-dec') || 0;
    if (reduced) { el.textContent = end.toFixed(dec); return; }
    var t0 = performance.now(), dur = 1400;
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = (end * e).toFixed(dec);
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target;
        el.classList.add('in');
        if (el.hasAttribute('data-count')) countUp(el);
        Array.prototype.forEach.call(el.querySelectorAll('[data-count]'), countUp);
        io.unobserve(el);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    $$('#classic [data-rv]').forEach(function (el) { io.observe(el); });

    // highlight the current section in the top nav
    var links = {};
    $$('.topbar nav a').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        Object.keys(links).forEach(function (id) { links[id].classList.toggle('active', id === en.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('#classic .sec').forEach(function (s) { spy.observe(s); });
  } else {
    $$('#classic [data-rv]').forEach(function (el) { el.classList.add('in'); });
  }

  // ---------- boot ----------
  window.Site = {
    setMode: setMode,
    noGame: noGame,
    reduced: reduced,
    mode: function () { return body.getAttribute('data-mode'); },
    onMode: function (fn) { modeListeners.push(fn); }
  };

  var h = location.hash.slice(1);
  apply(h === 'classic' || (h && document.getElementById(h)) ? 'classic' : 'game', true);
})();
