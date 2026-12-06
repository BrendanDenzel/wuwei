/* Assessment: loads the questionnaire, asks the questions, scores, shows the free result and the paid guidance */
(function () {
  'use strict';
  var root = document.getElementById('quiz');
  if (!root) return;

  var CFG = window.WUWEI || {};
  var API = (CFG.apiBase || '').replace(/\/$/, '');
  var base = root.getAttribute('data-base');
  var lang = root.getAttribute('data-lang');
  var qn = new URLSearchParams(location.search).get('qn') || 'default';
  var NS = 'http://www.w3.org/2000/svg';
  var CODE_KEY = 'wuwei.code', UNLOCK_KEY = 'wuwei.unlocked';

  var S, T, price = null;
  var answers = [], index = 0;
  var intro = document.getElementById('intro');
  var stage = document.getElementById('stage');
  var result = document.getElementById('result');
  var startBtn = document.getElementById('start');

  /* Helpers */
  function el(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    });
    function add(c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    for (var i = 2; i < arguments.length; i++) add(arguments[i]);
    return n;
  }
  function svg(tag, attrs) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    return n;
  }
  function fill(str, vars) { return String(str).replace(/\{(\w+)\}/g, function (_, k) { return vars[k]; }); }
  function merge(b, o) {   // empty translated values fall back to English
    if (o === undefined || o === null || o === '') return b;
    if (Array.isArray(b)) return b.map(function (x, i) { return merge(x, Array.isArray(o) ? o[i] : undefined); });
    if (b && typeof b === 'object') { var out = {}; Object.keys(b).forEach(function (k) { out[k] = merge(b[k], o[k]); }); return out; }
    return o;
  }
  function getJson(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); }); }
  function post(path, data) {
    return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(function (r) { return r.json(); });
  }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* blocked */ } return null; }
  function money() {
    if (!price || !price.cents) return '';
    var loc = lang === 'zh-hant' ? 'zh-TW' : lang === 'zh-hans' ? 'zh-CN' : 'en-US';
    try { return new Intl.NumberFormat(loc, { style: 'currency', currency: price.currency.toUpperCase() }).format(price.cents / 100); } catch (e) { return (price.cents / 100).toFixed(2); }
  }
  function say(node, msg) { if (node) node.textContent = msg; }

  /* Load */
  var loads = API ? [getJson(API + '/api/q/' + qn + '/' + lang)] : [getJson(base + 'scoring.json'), getJson(base + 'en.json')];
  if (!API && lang !== 'en') loads.push(getJson(base + lang + '.json').catch(function () { return null; }));

  Promise.all(loads).then(function (r) {
    if (API) { S = r[0].scoring; T = merge(r[0].text.en, r[0].text[lang]); price = r[0].price; }
    else { S = r[0]; T = merge(r[1], r[2] || undefined); }
    startBtn.disabled = false;
    startBtn.addEventListener('click', start);
    setupRestore();
    var sid = new URLSearchParams(location.search).get('paid');
    if (API && sid) claim(sid, 0);
  }).catch(function () { say(document.getElementById('quiz-error'), root.getAttribute('data-error') || ''); });

  /* Saved results: enter a code, or reuse the one saved on this device */
  function setupRestore() {
    if (!API) return;
    var box = el('div', { class: 'restore' });
    var saved = ls(CODE_KEY);
    var status = el('p', { class: 'status', role: 'status' });
    var input = el('input', { class: 'input', type: 'text', 'aria-label': T.ui.unlock_label, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: saved || '' });
    var go = el('button', { type: 'submit', class: 'btn btn-alt', text: T.ui.view_saved });
    var form = el('form', { class: 'unlock-row', hidden: '' }, el('div', { class: 'field' }, input), go);
    var open = el('button', { type: 'button', class: 'link-btn', text: T.ui.have_code });
    open.addEventListener('click', function () { form.hidden = false; open.hidden = true; input.focus(); });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); say(status, '');
      redeem(input.value, null).then(function (d) {
        if (d === 'empty') say(status, T.ui.code_empty);
        else if (d !== 'ok') say(status, d === 'bad' ? T.ui.unlock_bad : T.ui.unlock_error);
      });
    });
    box.appendChild(open); box.appendChild(form); box.appendChild(status);
    startBtn.parentNode.insertAdjacentElement('afterend', box);
    if (saved) { form.hidden = false; open.hidden = true; }
  }

  function redeem(raw, withAnswers) {
    var code = raw.trim().toUpperCase();
    if (!code) return Promise.resolve('bad');
    return post('/api/redeem', { code: code, qn: qn, lang: lang, answers: withAnswers }).then(function (d) {
      if (!d.ok) return 'bad';
      if (!d.answers) return 'empty';
      ls(CODE_KEY, d.code); answers = d.answers; showResult(merge(d.paid.en, d.paid[lang]), d.code);
      return 'ok';
    }).catch(function () { return 'error'; });
  }

  function claim(sid, tries) {
    intro.hidden = true; stage.hidden = true; result.hidden = false;
    result.replaceChildren(el('p', { class: 'status', role: 'status', text: T.ui.paid_check }));
    post('/api/claim', { session: sid }).then(function (d) {
      if (d && d.ok && d.answers) {
        history.replaceState(null, '', location.pathname);
        ls(CODE_KEY, d.code); answers = d.answers; showResult(merge(d.paid.en, d.paid[lang]), d.code);
      } else if (tries < 5) setTimeout(function () { claim(sid, tries + 1); }, 2000);
      else result.replaceChildren(el('p', { class: 'error', text: T.ui.paid_fail }));
    }).catch(function () { result.replaceChildren(el('p', { class: 'error', text: T.ui.paid_fail })); });
  }

  /* Questions */
  function start() {
    answers = S.questions.map(function (q) { return q.type === 'multi' ? [] : null; });
    index = 0; intro.hidden = true; result.hidden = true; stage.hidden = false;
    renderQuestion(true);
  }

  function labelsFor(i) {
    var q = S.questions[i], own = (T.questions[i] && T.questions[i].options) || [];
    if (q.type === 'yesno') return [T.ui.yes, T.ui.no];
    if (q.type === 'scale') return T.scale;
    return q.options.map(function (_, k) { return own[k] || ('#' + (k + 1)); });
  }

  function renderQuestion(focus) {
    var total = S.questions.length, q = S.questions[index], multi = q.type === 'multi';
    var pct = Math.round(((index + 1) / total) * 100);
    var bar = el('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': total, 'aria-valuenow': index + 1, 'aria-label': fill(T.ui.question_of, { n: index + 1, total: total }) }, el('span', { style: 'width:' + pct + '%' }));
    var count = el('p', { class: 'count', text: fill(T.ui.question_of, { n: index + 1, total: total }) });
    var legend = el('legend', { tabindex: '-1', text: (T.questions[index] && T.questions[index].text) || '' });
    var set = el('fieldset', null, legend);
    var hint = q.type === 'scale' ? T.ui.instruction : multi ? T.ui.pick_many : q.type === 'single' ? T.ui.pick_one : '';
    var last = index === total - 1;
    var back = el('button', { type: 'button', class: 'btn btn-alt', text: T.ui.back });
    var next = el('button', { type: 'button', class: 'btn', text: last ? T.ui.finish : T.ui.next });
    next.disabled = !multi && answers[index] === null;
    back.hidden = index === 0;

    labelsFor(index).forEach(function (label, v) {
      var input = el('input', { type: multi ? 'checkbox' : 'radio', name: 'q', value: v, 'aria-label': (q.type === 'scale' ? v + ' ' : '') + label });
      var row = el('label', { class: 'rate' }, input, el('span', { class: 'num', 'aria-hidden': 'true', text: q.type === 'scale' ? String(v) : multi ? '✓' : '•' }), el('span', { text: label }));
      var on = multi ? answers[index].indexOf(v) > -1 : answers[index] === v;
      if (on) { input.checked = true; row.classList.add('is-on'); }
      input.addEventListener('change', function () {
        if (multi) {
          var a = answers[index], at = a.indexOf(v);
          if (input.checked && at < 0) a.push(v); else if (!input.checked && at > -1) a.splice(at, 1);
          row.classList.toggle('is-on', input.checked);
        } else {
          answers[index] = v;
          set.querySelectorAll('.rate').forEach(function (r) { r.classList.remove('is-on'); });
          row.classList.add('is-on'); next.disabled = false;
        }
      });
      if (!multi) input.addEventListener('click', function (e) { if (e.detail > 0) setTimeout(go, 220); });
      set.appendChild(row);
    });

    back.addEventListener('click', function () { index--; renderQuestion(true); });
    next.addEventListener('click', go);
    function go() {
      if (!multi && answers[index] === null) return;
      if (last) { showResult(null, null); return; }
      index++; renderQuestion(true);
    }

    stage.replaceChildren(bar, count, hint ? el('p', { class: 'small muted', text: hint }) : null, set, el('div', { class: 'nav-row' }, back, next));
    if (window.gsap && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) gsap.from(set, { x: 24, opacity: 0, duration: 0.35, ease: 'power2.out', clearProps: 'all' });
    if (focus) legend.focus({ preventScroll: true });
    if (window.WuweiScrollTo) window.WuweiScrollTo(root);
  }

  /* Scoring (the same rule runs on the server for saved results) */
  function compute() {
    var rows = S.patterns.map(function (id, order) {
      var sum = 0, max = 0;
      S.questions.forEach(function (q, i) {
        var a = answers[i], sel = q.type === 'multi' ? (a || []) : (a == null ? [] : [a]);
        var pts = q.options.map(function (o) { return (o.points && o.points[id]) || 0; });
        max += q.type === 'multi' ? pts.filter(function (x) { return x > 0; }).reduce(function (s, x) { return s + x; }, 0) : Math.max.apply(null, pts.concat(0));
        sel.forEach(function (k) { sum += pts[k] || 0; });
      });
      return { id: id, sum: sum, pct: max ? sum / max * 100 : 0, order: order };
    });
    return { rows: rows, ranked: rows.slice().sort(function (a, b) { return b.sum - a.sum || a.order - b.order; }) };
  }

  function radar(rows) {
    var W = 460, H = 370, cx = 230, cy = 185, r = 100, n = rows.length;
    function ang(i) { return (i * 360 / n - 90) * Math.PI / 180; }
    function pt(i, f) { return [cx + Math.cos(ang(i)) * r * f, cy + Math.sin(ang(i)) * r * f]; }
    function poly(f) { return rows.map(function (_, i) { return pt(i, typeof f === 'function' ? f(i) : f).join(','); }).join(' '); }
    var label = T.ui.radar_label + ': ' + rows.map(function (row) { return T.patterns[row.id].short + ' ' + Math.round(row.pct) + '%'; }).join(', ');
    var s = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'radar', role: 'img', 'aria-label': label });
    [0.5, 1].forEach(function (f) { s.appendChild(svg('polygon', { class: 'ring', points: poly(f) })); });
    rows.forEach(function (_, i) { var p = pt(i, 1); s.appendChild(svg('line', { class: 'axis', x1: cx, y1: cy, x2: p[0], y2: p[1] })); });
    s.appendChild(svg('polygon', { class: 'shape', points: poly(function (i) { return Math.max(rows[i].pct / 100, 0.04); }) }));
    rows.forEach(function (row, i) {
      var p = pt(i, Math.max(row.pct / 100, 0.04)), lp = pt(i, 1.18), c = Math.cos(ang(i)), sn = Math.sin(ang(i));
      s.appendChild(svg('circle', { class: 'dot', cx: p[0], cy: p[1], r: 4.5 }));
      var t = svg('text', { x: lp[0], y: lp[1] + (sn < -0.3 ? -4 : sn > 0.3 ? 16 : 5), 'text-anchor': c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle', 'aria-hidden': 'true' });
      t.textContent = T.patterns[row.id].short; s.appendChild(t);
    });
    return s;
  }

  /* Results */
  function list(items) { return el('ul', null, items.map(function (t) { return el('li', { text: t }); })); }
  function labeled(title, content) { return [el('h4', { text: title }), typeof content === 'string' ? el('p', { text: content }) : content]; }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }
  function media(url) {
    if (!url) return null;
    var node = /\.(mp4|webm)$/i.test(url) ? el('video', { src: url, controls: '', preload: 'none', playsinline: '' }) : el('iframe', { src: url, loading: 'lazy', allowfullscreen: '', title: '' });
    return el('div', { class: 'media-slot' }, node);
  }

  function showResult(paid, code) {
    var data = compute(), top = data.ranked[0], second = data.ranked[1];
    intro.hidden = true; stage.hidden = true; result.hidden = false;

    if (top.sum === 0) {
      result.replaceChildren(el('h2', { id: 'result-title', tabindex: '-1', text: T.ui.none_title }), el('p', { text: T.ui.none_text }), el('button', { type: 'button', class: 'btn', text: T.ui.retake, id: 'retake' }));
      document.getElementById('retake').addEventListener('click', start);
      return finishRender();
    }

    var P = T.patterns[top.id];
    var stars = Math.max(1, Math.round(top.pct / 20));
    var head = [
      el('p', { class: 'muted', text: T.ui.primary }),
      el('h2', { id: 'result-title', tabindex: '-1', text: P.name }),
      el('p', { class: 'stars', 'aria-label': fill(T.ui.stars_label, { n: stars }), text: '★'.repeat(stars) + '☆'.repeat(5 - stars) }),
      el('p', { text: P.summary })
    ];
    if (second.pct >= S.secondary_threshold) head.push(el('p', null, el('strong', { text: T.ui.secondary + ': ' }), T.patterns[second.id].name));

    var scoreList = el('ul', { class: 'scores' }, data.ranked.map(function (row) {
      return el('li', { class: row.id === top.id ? 'is-top' : '' }, el('span', { text: T.patterns[row.id].name }), el('span', { text: Math.round(row.pct) + '%' }));
    }));

    if (!paid && !API) { var local = ls(UNLOCK_KEY) === '1' || sessionStorage.getItem(UNLOCK_KEY) === '1'; if (local) paid = T.patterns[top.id]; }

    var wrap = el('div', { class: 'result' },
      code ? codeBox(code) : null,
      el('div', null, head),
      el('div', { class: 'res-top' }, radar(data.rows), el('div', null, el('h3', { text: T.ui.scores_title }), scoreList)),
      el('div', { id: 'paid' }),
      el('p', { class: 'small muted', text: root.getAttribute('data-disclaimer') || '' }),
      el('p', null, el('button', { type: 'button', class: 'btn btn-alt', id: 'retake', text: T.ui.retake }))
    );
    result.replaceChildren(wrap);
    document.getElementById('retake').addEventListener('click', start);

    var slot = document.getElementById('paid');
    if (paid) slot.replaceChildren.apply(slot, sections(paid)); else slot.appendChild(unlockPanel());
    finishRender();
    if (window.WuweiTrack) window.WuweiTrack('quiz_complete', { pattern: top.id });
  }

  function sections(P) {
    var ratio = P.blend.lead_drops / gcd(P.blend.lead_drops, P.blend.support_drops) + ' : ' + P.blend.support_drops / gcd(P.blend.lead_drops, P.blend.support_drops);
    return [
      el('section', { class: 'res-sec' }, el('h3', { text: T.ui.aroma_title }),
        labeled(T.ui.aroma_direction, P.aroma.direction), labeled(T.ui.aroma_oils, list(P.aroma.oils)),
        labeled(T.ui.aroma_usage, P.aroma.usage), labeled(T.ui.aroma_cautions, P.aroma.cautions), el('p', { class: 'small muted', text: T.ui.general_caution })),
      el('section', { class: 'res-sec' }, el('h3', { text: T.ui.blend_title }),
        el('dl', { class: 'blend' },
          el('dt', { text: T.ui.blend_lead }), el('dd', { text: P.blend.lead + ', ' + P.blend.lead_drops + ' ' + T.ui.drops }),
          el('dt', { text: T.ui.blend_support }), el('dd', { text: P.blend.support + ', ' + P.blend.support_drops + ' ' + T.ui.drops }),
          el('dt', { text: T.ui.blend_ratio }), el('dd', { text: ratio }), el('dt', { text: T.ui.blend_carrier }), el('dd', { text: P.blend.carrier })),
        labeled(T.ui.blend_method, P.blend.method), media(P.blend.media)),
      el('section', { class: 'res-sec' }, el('h3', { text: T.ui.diet_title }), el('p', { text: P.diet.intro }),
        labeled(T.ui.diet_favor, list(P.diet.favor)), labeled(T.ui.diet_limit, list(P.diet.limit)), media(P.diet.media)),
      el('section', { class: 'res-sec' }, el('h3', { text: T.ui.yoga_title }),
        el('dl', { class: 'blend' }, el('dt', { text: T.ui.yoga_type }), el('dd', { text: P.yoga.type }), el('dt', { text: T.ui.yoga_time }), el('dd', { text: P.yoga.time }), el('dt', { text: T.ui.yoga_freq }), el('dd', { text: P.yoga.frequency })), media(P.yoga.media)),
      el('section', { class: 'res-sec' }, el('h3', { text: T.ui.tips_title }), list(P.tips))
    ];
  }

  function codeBox(code) {
    var copy = el('button', { type: 'button', class: 'btn btn-alt', text: T.ui.copy });
    copy.addEventListener('click', function () {
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { copy.textContent = T.ui.copied; });
    });
    return el('div', { class: 'code-box' }, el('div', null, el('p', { class: 'small muted', text: T.ui.code_title }), el('p', { class: 'code', text: code }), el('p', { class: 'small', text: T.ui.code_text })), copy);
  }

  function finishRender() {
    var title = document.getElementById('result-title');
    if (title) title.focus({ preventScroll: true });
    if (window.WuweiScrollTo) window.WuweiScrollTo(root);
  }

  /* Locked panel: pay, or enter a code */
  function unlockPanel() {
    var input = el('input', { class: 'input', id: 'code', name: 'code', type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', value: API ? (ls(CODE_KEY) || '') : '' });
    var status = el('p', { class: 'status', role: 'status' });
    var btn = el('button', { type: 'submit', class: 'btn' + (API && price && price.cents ? ' btn-alt' : ''), text: T.ui.unlock_button });
    var form = el('form', { novalidate: '' }, el('div', { class: 'unlock-row' }, el('div', { class: 'field' }, el('label', { for: 'code', text: T.ui.unlock_label }), input), btn), status);
    form.addEventListener('submit', function (e) {
      e.preventDefault(); btn.disabled = true; say(status, '');
      var raw = input.value.trim().toUpperCase();
      if (!raw) { say(status, T.ui.unlock_empty); btn.disabled = false; return; }
      var done = API ? redeem(raw, answers) : legacyVerify(raw).then(function (ok) { if (ok === 'ok') { ls(UNLOCK_KEY, '1'); try { sessionStorage.setItem(UNLOCK_KEY, '1'); } catch (x) { /* ignore */ } showResult(null, null); } return ok; });
      done.then(function (res) { if (res !== 'ok') { say(status, res === 'bad' ? T.ui.unlock_bad : T.ui.unlock_error); btn.disabled = false; input.focus(); } });
    });

    var pay = null;
    if (API && price && price.cents) {
      var pstatus = el('p', { class: 'status', role: 'status' });
      var pb = el('button', { type: 'button', class: 'btn', text: fill(T.ui.pay_button, { price: money() }) });
      pb.addEventListener('click', function () {
        pb.disabled = true; say(pstatus, T.ui.pay_wait);
        post('/api/checkout', { qn: qn, lang: lang, answers: answers }).then(function (d) {
          if (d && d.url) location.href = d.url; else { say(pstatus, T.ui.pay_error); pb.disabled = false; }
        }).catch(function () { say(pstatus, T.ui.pay_error); pb.disabled = false; });
      });
      pay = [el('p', { text: fill(T.ui.pay_text, { price: money() }) }), el('p', null, pb), pstatus, el('h4', { text: T.ui.have_code })];
    }
    return el('div', { class: 'unlock' },
      el('h3', { text: pay ? T.ui.pay_title : T.ui.unlock_title }),
      pay || el('p', { text: T.ui.unlock_text }), form,
      el('p', { class: 'small' }, el('a', { href: root.getAttribute('data-contact') || '#', text: T.ui.unlock_get })));
  }

  function legacyVerify(code) {
    if (!CFG.unlockHash || !(window.crypto && crypto.subtle)) return Promise.resolve('error');
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)).then(function (buf) {
      var hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      return hex === CFG.unlockHash ? 'ok' : 'bad';
    }).catch(function () { return 'error'; });
  }
})();
