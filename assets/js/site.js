/* Shared behavior: cookie consent, mobile menu, language menu and subtle motion */
(function () {
  'use strict';

  var CFG = window.WUWEI || {};
  var KEY = 'wuwei.consent';
  var banner = document.getElementById('consent');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Consent */
  function getConsent() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function setConsent(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* storage blocked */ } }

  function applyConsent() {
    if (getConsent() === 'all' && CFG.analyticsSrc && !document.getElementById('wuwei-analytics')) {
      var s = document.createElement('script');
      s.id = 'wuwei-analytics';
      s.src = CFG.analyticsSrc;
      s.defer = true;
      if (CFG.analyticsDomain) s.setAttribute('data-domain', CFG.analyticsDomain);
      document.head.appendChild(s);
    }
  }

  function showBanner(focus) {
    if (!banner) return;
    banner.hidden = false;
    document.body.style.paddingBottom = banner.offsetHeight + 'px';
    if (focus) { var b = banner.querySelector('button'); if (b) b.focus(); }
  }
  function hideBanner() {
    if (!banner) return;
    banner.hidden = true;
    document.body.style.paddingBottom = '';
  }

  if (banner) {
    if (!getConsent()) showBanner(false);
    banner.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-consent]');
      if (!btn) return;
      setConsent(btn.getAttribute('data-consent'));
      hideBanner();
      applyConsent();
    });
    document.querySelectorAll('[data-cookie-settings]').forEach(function (b) {
      b.addEventListener('click', function () { showBanner(true); });
    });
  }
  applyConsent();

  /* Anonymous event for statistics. Sends nothing unless consent is given and an endpoint is set */
  window.WuweiTrack = function (name, props) {
    if (getConsent() !== 'all' || !CFG.statsEndpoint || !navigator.sendBeacon) return;
    try {
      navigator.sendBeacon(CFG.statsEndpoint, JSON.stringify({
        event: name, props: props || {}, path: location.pathname, lang: document.documentElement.lang
      }));
    } catch (e) { /* ignore */ }
  };

  /* Mobile menu */
  var toggle = document.querySelector('.menu-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!open));
      nav.classList.toggle('open', !open);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  /* Language menu: remember the choice, close on outside click or Escape */
  var langMenu = document.querySelector('.lang-menu');
  if (langMenu) {
    langMenu.addEventListener('click', function (e) {
      var a = e.target.closest('a[data-lang]');
      if (a) { try { localStorage.setItem('wuwei.lang', a.getAttribute('data-lang')); } catch (err) { /* storage blocked */ } }
    });
    document.addEventListener('click', function (e) { if (!langMenu.contains(e.target)) langMenu.open = false; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && langMenu.open) { langMenu.open = false; langMenu.querySelector('summary').focus(); }
    });
  }

  /* Scroll helper used by the quiz (normal browser scrolling) */
  window.WuweiScrollTo = function (target) {
    if (!target) return;
    target.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  };

  /* Motion. Everything below is skipped for visitors who prefer reduced motion */
  if (reduce || !window.gsap) return;

  var hero = document.querySelectorAll('[data-hero]');
  if (hero.length) {
    gsap.from(hero, { y: 18, opacity: 0, duration: 0.7, ease: 'power2.out', stagger: 0.08, clearProps: 'all' });
  }
  var art = document.querySelector('.hero-art .shape');
  if (art) {
    gsap.from(art, { scale: 0.7, transformOrigin: '50% 50%', duration: 1, delay: 0.25, ease: 'power3.out' });
  }

  var reveals = gsap.utils.toArray('[data-reveal]');
  if (reveals.length && window.ScrollTrigger) {
    gsap.set(reveals, { y: 16, opacity: 0 });
    ScrollTrigger.batch(reveals, {
      start: 'top 92%',
      once: true,
      onEnter: function (els) {
        gsap.to(els, { y: 0, opacity: 1, duration: 0.6, ease: 'power2.out', stagger: 0.08, overwrite: true, clearProps: 'all' });
      }
    });
  }
})();
