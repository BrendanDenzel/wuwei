(function () {
  'use strict';
  var API = ((window.WUWEI || {}).apiBase || '').replace(/\/$/, '');
  var LANGS = [['en', 'English'], ['zh-hant', '繁體中文'], ['zh-hans', '简体中文']];
  var TYPES = { single: 'Pick one answer', multi: 'Pick several answers', scale: 'Rating scale (0 to 5)', yesno: 'Yes or No' };
  var SECS = [['qs', 'Questions', '?', '#A3452A', '#F3DDD3'], ['res', 'Results and advice', '✎', '#5E7F5A', '#DCE8D9'], ['words', 'Words on the site', 'Aa', '#3F7487', '#D7E8EE'],
              ['orders', 'Orders', '$', '#B8872E', '#F4E6C6'], ['codes', 'Access codes', '#', '#7A5C99', '#E6DCF0'], ['set', 'Settings', '⚙', '#5A5A5A', '#E4E4E4']];
  var UIGROUPS = [
    ['Quiz buttons and messages', ['instruction', 'question_of', 'back', 'next', 'finish', 'load_error', 'yes', 'no', 'pick_one', 'pick_many', 'retake']],
    ['Free result page', ['result_title', 'primary', 'secondary', 'stars_label', 'scores_title', 'radar_label', 'none_title', 'none_text', 'free_label']],
    ['Advice headings', ['aroma_title', 'aroma_direction', 'aroma_oils', 'aroma_usage', 'aroma_cautions', 'general_caution', 'blend_title', 'blend_lead', 'blend_support', 'blend_ratio', 'blend_carrier', 'blend_method', 'drops', 'diet_title', 'diet_favor', 'diet_limit', 'yoga_title', 'yoga_type', 'yoga_time', 'yoga_freq', 'tips_title', 'locked_label']],
    ['Payment and codes', ['pay_title', 'pay_text', 'pay_button', 'pay_wait', 'pay_error', 'unlock_title', 'unlock_text', 'unlock_label', 'unlock_button', 'unlock_get', 'unlock_bad', 'unlock_error', 'unlock_empty', 'unlock_done', 'have_code', 'paid_check', 'paid_fail', 'code_title', 'code_text', 'code_empty', 'copy', 'copied', 'view_saved', 'saved_results']]
  ];
  var PFIELDS = [
    ['Overview', [['name', 'Pattern name', 'text'], ['short', 'Short name (on the chart)', 'text'], ['summary', 'Short description (free)', 'long'], ['focus', 'Focus', 'long']]],
    ['Aromatherapy', [['aroma.direction', 'Direction', 'long'], ['aroma.oils', 'Recommended oils', 'list'], ['aroma.usage', 'How to use', 'long'], ['aroma.cautions', 'Cautions', 'long']]],
    ['Oil blend', [['blend.lead', 'Lead oil', 'text'], ['blend.lead_drops', 'Lead oil drops', 'num'], ['blend.support', 'Supporting oil', 'text'], ['blend.support_drops', 'Supporting oil drops', 'num'], ['blend.carrier', 'Dilution', 'long'], ['blend.method', 'Method', 'long'], ['blend.media', 'Video link (optional)', 'text']]],
    ['Diet', [['diet.intro', 'Introduction', 'long'], ['diet.favor', 'Foods to favor', 'list'], ['diet.limit', 'Foods to limit', 'list'], ['diet.media', 'Video link (optional)', 'text']]],
    ['Yoga', [['yoga.type', 'Type of yoga', 'text'], ['yoga.time', 'How long', 'text'], ['yoga.frequency', 'How often', 'text'], ['yoga.media', 'Video link (optional)', 'text']]],
    ['Daily tips', [['tips', 'Daily lifestyle tips', 'list']]]
  ];

  var $ = function (id) { return document.getElementById(id); };
  var token = null, sec = 'qs', qlist = [], cur = null, sc = null, tx = {}, lang = 'en', qi = 0, pid = null, sub = 0, settings = {}, dirty = false, pages = {};

  function h(tag, a) {
    var n = document.createElement(tag);
    if (a) Object.keys(a).forEach(function (k) {
      var v = a[k]; if (v == null || v === false) return;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v);
    });
    for (var i = 2; i < arguments.length; i++) (function add(c) { if (c == null || c === false) return; if (Array.isArray(c)) return c.forEach(add); n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); })(arguments[i]);
    return n;
  }
  function api(path, method, body) {
    return fetch(API + path, { method: method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (r.status === 401) { logout(); throw new Error('login'); } return r.json(); });
  }
  var getDoc = function (k) { return api('/api/admin/doc?key=' + encodeURIComponent(k)).then(function (d) { return d.json; }); };
  var putDoc = function (k, v) { return api('/api/admin/doc', 'PUT', { key: k, json: v }); };
  function flash(msg, bad) { var s = $('saveState'); s.textContent = msg; s.style.color = bad ? '#9b2c2c' : '#2f6b3a'; setTimeout(function () { if (s.textContent === msg) s.textContent = ''; }, 3500); }
  function get(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function set(o, path, v) { var ks = path.split('.'); for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = v; }
  function nice(k) { var s = k.replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); }
  function pname(id) { return (get(tx.en, 'patterns.' + id + '.name')) || id; }

  /* Language menu: same behavior as the main site. Remember the choice, close on outside click or Escape */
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

  /* Login */
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!API) { $('loginMsg').textContent = 'The backend is not connected yet. Follow the setup guide first.'; return; }
    fetch(API + '/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user: $('u').value, pass: $('p').value }) })
      .then(function (r) { return r.json(); }).then(function (d) {
        if (!d.ok) { $('loginMsg').textContent = 'That username or password is not right.'; return; }
        token = d.token; try { sessionStorage.setItem('wuwei.admin', token); } catch (x) { /* ignore */ } start();
      }).catch(function () { $('loginMsg').textContent = 'Could not reach the backend. Check the setup guide.'; });
  });
  function logout() { token = null; try { sessionStorage.removeItem('wuwei.admin'); } catch (x) { /* ignore */ } $('app').hidden = true; $('adminTools').hidden = true; $('login').hidden = false; }
  $('logout').addEventListener('click', logout);
  try { token = sessionStorage.getItem('wuwei.admin'); } catch (x) { /* ignore */ }
  if (token && API) start();

  function start() {
    $('login').hidden = true; $('app').hidden = false; $('adminTools').hidden = false;
    Promise.all([getDoc('qn:list'), getDoc('settings')]).then(function (r) { qlist = r[0] || []; settings = r[1] || {}; cur = qlist[0] && qlist[0].id; return loadQ(); }).then(render).catch(function () { if (token) flash('Could not load your content. Try signing in again.', true); });
  }
  function loadQ() {
    if (!cur) { sc = null; tx = {}; return Promise.resolve(); }
    return Promise.all([getDoc('qn:' + cur + ':scoring')].concat(LANGS.map(function (l) { return getDoc('qn:' + cur + ':text:' + l[0]); }))).then(function (r) {
      sc = r[0]; tx = {}; LANGS.forEach(function (l, i) { tx[l[0]] = r[i + 1] || { ui: {}, scale: [], questions: [], patterns: {} }; });
      qi = 0; pid = sc.patterns[0]; sub = 0; pages = {};
    });
  }
  function saveQ() {
    flash('Saving…');
    return Promise.all([putDoc('qn:' + cur + ':scoring', sc)].concat(LANGS.map(function (l) { return putDoc('qn:' + cur + ':text:' + l[0], tx[l[0]]); })))
      .then(function () { flash('Saved. Visitors see this now.'); }).catch(function () { flash('Could not save. Try again.', true); });
  }

  /* Frame */
  function render() {
    var nav = $('nav'); nav.replaceChildren.apply(nav, SECS.map(function (s) {
      return h('button', { type: 'button', style: '--c:' + s[3] + ';--c-soft:' + s[4], 'aria-current': s[0] === sec ? 'page' : null, onclick: function () { sec = s[0]; render(); } }, h('i', { text: s[2] }), s[1]);
    }));
    var s = SECS.filter(function (x) { return x[0] === sec; })[0], m = $('main');
    m.style.setProperty('--c', s[3]);
    var body = { qs: viewQs, res: viewRes, words: viewWords, orders: viewOrders, codes: viewCodes, set: viewSet }[sec]();
    m.replaceChildren(h('h2', { text: s[1] }), body); window.scrollTo(0, 0);
  }
  function qnPicker() {
    return h('div', { class: 'chips' }, qlist.map(function (q) { return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(q.id === cur), text: q.name, onclick: function () { cur = q.id; loadQ().then(render); } }); }));
  }
  function langPicker() {
    return h('div', { class: 'chips', role: 'group', 'aria-label': 'Language you are editing' }, LANGS.map(function (l) { return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(l[0] === lang), text: l[1], onclick: function () { lang = l[0]; render(); } }); }));
  }
  function saveBar() { return h('div', { class: 'adm-row' }, h('button', { type: 'button', class: 'btn', text: 'Save changes', onclick: saveQ })); }
  function field(label, hint, input) { return h('div', { class: 'field' }, h('label', { text: label }), hint ? h('p', { class: 'hint', text: hint }) : null, input); }
  function pager(key, total, size, draw) {
    var p = pages[key] || 0, max = Math.max(0, Math.ceil(total / size) - 1); if (p > max) p = max;
    return h('div', null, draw(p * size, Math.min(total, p * size + size)),
      total > size ? h('div', { class: 'adm-row' }, h('button', { type: 'button', class: 'btn btn-alt small', text: 'Previous', disabled: p === 0, onclick: function () { pages[key] = p - 1; render(); } }), h('span', { class: 'small', text: 'Page ' + (p + 1) + ' of ' + (max + 1) }), h('button', { type: 'button', class: 'btn btn-alt small', text: 'Next', disabled: p === max, onclick: function () { pages[key] = p + 1; render(); } })) : null);
  }
  function twoStep(label, fn, cls) {
    var b = h('button', { type: 'button', class: 'btn small ' + (cls || 'btn-alt'), text: label });
    b.addEventListener('click', function () { if (b.dataset.sure) { fn(); return; } b.dataset.sure = '1'; b.textContent = 'Click again to confirm'; setTimeout(function () { delete b.dataset.sure; b.textContent = label; }, 3500); });
    return b;
  }

  /* 1. Questions */
  function viewQs() {
    var wrap = h('div', null, h('p', { class: 'lead', text: 'Add or change the questions people answer, and decide how many points each answer gives to each pattern.' }), qnPicker(),
      h('div', { class: 'adm-row' },
        h('button', { type: 'button', class: 'btn btn-alt small', text: 'New questionnaire', onclick: newQn }),
        cur ? twoStep('Delete this questionnaire', function () { api('/api/admin/qn-delete', 'POST', { id: cur }).then(function () { qlist = qlist.filter(function (q) { return q.id !== cur; }); return putDoc('qn:list', qlist); }).then(function () { cur = qlist[0] && qlist[0].id; return loadQ(); }).then(render); }, 'danger') : null));
    if (!sc) return wrap;
    var name = h('input', { class: 'input', value: (qlist.filter(function (q) { return q.id === cur; })[0] || {}).name || '' });
    name.addEventListener('change', function () { qlist.forEach(function (q) { if (q.id === cur) q.name = name.value; }); putDoc('qn:list', qlist); });
    wrap.appendChild(h('div', { class: 'adm-panel' }, field('Questionnaire name', 'Only you see this name.', name)));
    wrap.appendChild(langPicker());
    var nums = h('div', { class: 'chips', role: 'group', 'aria-label': 'Questions' }, sc.questions.map(function (_, i) { return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i === qi), text: String(i + 1), onclick: function () { qi = i; render(); } }); }),
      h('button', { type: 'button', class: 'chip', text: '+ Add question', onclick: addQ }));
    wrap.appendChild(nums);
    if (sc.questions.length) wrap.appendChild(qEditor());
    wrap.appendChild(saveBar());
    return wrap;
  }
  function newQn() {
    var f = h('input', { class: 'input', placeholder: 'For example: Sleep and stress check' });
    var box = h('div', { class: 'adm-panel' }, field('Name of the new questionnaire', 'It starts as a copy of the current one, so you can change it.', f),
      h('button', { type: 'button', class: 'btn', text: 'Create', onclick: function () {
        var id = 'q' + Date.now().toString(36); if (!f.value.trim()) return;
        var s0 = sc ? JSON.parse(JSON.stringify(sc)) : { secondary_threshold: 30, patterns: [], questions: [] };
        Promise.all([putDoc('qn:' + id + ':scoring', s0)].concat(LANGS.map(function (l) { return putDoc('qn:' + id + ':text:' + l[0], tx[l[0]] || {}); })))
          .then(function () { qlist.push({ id: id, name: f.value.trim() }); cur = id; return putDoc('qn:list', qlist); }).then(loadQ).then(render);
      } }));
    $('main').insertBefore(box, $('main').children[1]); f.focus();
  }
  function ensureQ(l, i, n) { var q = tx[l].questions; while (q.length <= i) q.push({ text: '', options: [] }); q[i].options = q[i].options || []; while (q[i].options.length < n) q[i].options.push(''); }
  function addQ() { sc.questions.push({ type: 'single', options: [{ points: {} }, { points: {} }, { points: {} }] }); LANGS.forEach(function (l) { ensureQ(l[0], sc.questions.length - 1, 3); }); qi = sc.questions.length - 1; render(); }
  function qEditor() {
    var q = sc.questions[qi]; LANGS.forEach(function (l) { ensureQ(l[0], qi, q.options.length); });
    var allowed = settings.types || Object.keys(TYPES);
    var sel = h('select', { class: 'input' }, Object.keys(TYPES).filter(function (t) { return allowed.indexOf(t) > -1 || t === q.type; }).map(function (t) { return h('option', { value: t, text: TYPES[t], selected: t === q.type }); }));
    sel.addEventListener('change', function () {
      q.type = sel.value; var n = q.type === 'scale' ? 6 : q.type === 'yesno' ? 2 : Math.max(3, q.options.length);
      while (q.options.length < n) q.options.push({ points: {} }); q.options.length = n; LANGS.forEach(function (l) { ensureQ(l[0], qi, n); tx[l[0]].questions[qi].options.length = n; }); render();
    });
    var T = tx[lang].questions[qi], en = tx.en.questions[qi];
    var text = h('textarea', { class: 'input', value: T.text }); text.addEventListener('input', function () { T.text = text.value; });
    var p = h('div', { class: 'adm-panel' }, h('h3', { text: 'Question ' + (qi + 1) }), field('Type of question', null, sel),
      field('Question', lang !== 'en' ? 'English: ' + (en.text || '(empty)') : null, text),
      h('h3', { text: 'Answers and points' }), h('p', { class: 'hint', text: 'Points say how strongly each answer points to each pattern. Use 0 for no effect.' }));
    var scaleLabels = (tx[lang].scale && tx[lang].scale.length ? tx[lang].scale : tx.en.scale) || [];
    q.options.forEach(function (o, k) {
      o.points = o.points || {};
      var row = h('div', { class: 'opt' });
      if (q.type === 'scale') row.appendChild(h('strong', { text: k + ' – ' + (scaleLabels[k] || '') }));
      else if (q.type === 'yesno') row.appendChild(h('strong', { text: k ? 'No' : 'Yes' }));
      else {
        var lab = h('input', { class: 'input', value: T.options[k] || '', placeholder: lang !== 'en' ? (en.options[k] || '') : 'Answer text', 'aria-label': 'Answer ' + (k + 1) });
        lab.addEventListener('input', function () { T.options[k] = lab.value; });
        row.appendChild(h('div', { class: 'adm-row' }, lab, q.options.length > 2 ? h('button', { type: 'button', class: 'btn btn-alt small', text: 'Remove', onclick: function () { q.options.splice(k, 1); LANGS.forEach(function (l) { tx[l[0]].questions[qi].options.splice(k, 1); }); render(); } }) : null));
      }
      row.appendChild(h('div', { class: 'pts' }, sc.patterns.map(function (id) {
        var n = h('input', { class: 'input', type: 'number', step: '1', value: o.points[id] || 0, 'aria-label': 'Points for ' + pname(id) });
        n.addEventListener('input', function () { o.points[id] = Number(n.value) || 0; });
        return h('label', { class: 'small' }, pname(id), n);
      })));
      p.appendChild(row);
    });
    if (q.type === 'single' || q.type === 'multi') p.appendChild(h('button', { type: 'button', class: 'btn btn-alt small', text: '+ Add an answer', onclick: function () { q.options.push({ points: {} }); LANGS.forEach(function (l) { tx[l[0]].questions[qi].options.push(''); }); render(); } }));
    p.appendChild(h('div', { class: 'adm-row' }, qi > 0 ? h('button', { type: 'button', class: 'btn btn-alt small', text: '← Move earlier', onclick: function () { swap(qi, qi - 1); qi--; render(); } }) : null,
      qi < sc.questions.length - 1 ? h('button', { type: 'button', class: 'btn btn-alt small', text: 'Move later →', onclick: function () { swap(qi, qi + 1); qi++; render(); } }) : null,
      twoStep('Delete this question', function () { sc.questions.splice(qi, 1); LANGS.forEach(function (l) { tx[l[0]].questions.splice(qi, 1); }); qi = Math.max(0, qi - 1); render(); }, 'danger')));
    return p;
  }
  function swap(a, b) { [sc.questions[a], sc.questions[b]] = [sc.questions[b], sc.questions[a]]; LANGS.forEach(function (l) { var q = tx[l[0]].questions; [q[a], q[b]] = [q[b], q[a]]; }); }

  /* 2. Results and advice */
  var PCOL = ['#5E7F5A', '#B8872E', '#3F7487', '#B0502F', '#7A5C99', '#8A6D3B'];
  function viewRes() {
    var wrap = h('div', null, h('p', { class: 'lead', text: 'Edit what each result says. “Free” parts are shown to everyone. The rest appears after payment or with an access code.' }), qnPicker());
    if (!sc) return wrap;
    wrap.appendChild(langPicker());
    wrap.appendChild(h('div', { class: 'chips' }, sc.patterns.map(function (id, i) { return h('button', { type: 'button', class: 'chip', style: 'border-color:' + PCOL[i % 6], 'aria-pressed': String(id === pid), text: pname(id), onclick: function () { pid = id; render(); } }); }),
      h('button', { type: 'button', class: 'chip', text: '+ Add result type', onclick: addPattern })));
    if (!pid) return wrap;
    wrap.appendChild(h('div', { class: 'chips', role: 'group' }, PFIELDS.map(function (g, i) { return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i === sub), text: g[0], onclick: function () { sub = i; render(); } }); })));
    var P = (tx[lang].patterns[pid] = tx[lang].patterns[pid] || {}), E = tx.en.patterns[pid] || {};
    var panel = h('div', { class: 'adm-panel', style: '--c:' + PCOL[sc.patterns.indexOf(pid) % 6] }, h('h3', { text: PFIELDS[sub][0] + (sub === 0 ? ' (free)' : ' (paid)') }));
    PFIELDS[sub][1].forEach(function (f) {
      var v = get(P, f[0]), ph = get(E, f[0]), kind = f[2];
      var inp = kind === 'long' || kind === 'list' ? h('textarea', { class: 'input' }) : h('input', { class: 'input', type: kind === 'num' ? 'number' : 'text' });
      inp.value = kind === 'list' ? (v || []).join('\n') : (v == null ? '' : v);
      if (lang !== 'en' && ph != null) inp.placeholder = kind === 'list' ? [].concat(ph).join(' / ') : String(ph);
      inp.addEventListener('input', function () { set(P, f[0], kind === 'list' ? inp.value.split('\n').filter(function (x) { return x.trim(); }) : kind === 'num' ? Number(inp.value) : inp.value); });
      panel.appendChild(field(f[1], kind === 'list' ? 'One item per line.' : lang !== 'en' ? 'Leave empty to show the English text.' : null, inp));
    });
    wrap.appendChild(panel);
    wrap.appendChild(h('div', { class: 'adm-row' }, h('button', { type: 'button', class: 'btn', text: 'Save changes', onclick: saveQ }),
      sc.patterns.length > 1 ? twoStep('Delete this result type', function () { sc.patterns = sc.patterns.filter(function (x) { return x !== pid; }); sc.questions.forEach(function (q) { q.options.forEach(function (o) { delete o.points[pid]; }); }); LANGS.forEach(function (l) { delete tx[l[0]].patterns[pid]; }); pid = sc.patterns[0]; render(); }, 'danger') : null));
    return wrap;
  }
  function addPattern() {
    var f = h('input', { class: 'input', placeholder: 'Name, for example: Kidney Yang Deficiency' });
    var box = h('div', { class: 'adm-panel' }, field('Name of the new result type', 'You can fill in the advice afterwards.', f), h('button', { type: 'button', class: 'btn', text: 'Add', onclick: function () {
      var name = f.value.trim(); if (!name) return; var id = 'p' + Date.now().toString(36);
      var skel = JSON.parse(JSON.stringify(tx.en.patterns[sc.patterns[0]] || {}));
      (function wipe(o) { Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') o[k] = ''; else if (typeof o[k] === 'number') o[k] = 0; else if (Array.isArray(o[k])) o[k] = []; else if (o[k] && typeof o[k] === 'object') wipe(o[k]); }); })(skel);
      sc.patterns.push(id); LANGS.forEach(function (l) { tx[l[0]].patterns[id] = JSON.parse(JSON.stringify(skel)); }); tx.en.patterns[id].name = name; tx.en.patterns[id].short = name; pid = id; sub = 0; render();
    } }));
    $('main').insertBefore(box, $('main').children[1]); f.focus();
  }

  /* 3. Words */
  function viewWords() {
    var wrap = h('div', null, h('p', { class: 'lead', text: 'Change the words on buttons, headings and messages. Empty boxes in other languages show the English words.' }), qnPicker());
    if (!sc) return wrap; wrap.appendChild(langPicker());
    var used = {}; UIGROUPS.forEach(function (g) { g[1].forEach(function (k) { used[k] = 1; }); });
    var groups = UIGROUPS.map(function (g) { return [g[0], g[1]]; });
    var rest = Object.keys(tx.en.ui || {}).filter(function (k) { return !used[k]; }); if (rest.length) groups.push(['Other', rest]);
    groups.push(['Rating labels (0 to 5)', null]);
    var s = Math.min(pages.wsub || 0, groups.length - 1);
    wrap.appendChild(h('div', { class: 'chips' }, groups.map(function (g, i) { return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(i === s), text: g[0], onclick: function () { pages.wsub = i; render(); } }); })));
    var panel = h('div', { class: 'adm-panel' }, h('h3', { text: groups[s][0] }));
    tx[lang].ui = tx[lang].ui || {};
    if (groups[s][1]) groups[s][1].filter(function (k) { return k in tx.en.ui; }).forEach(function (k) {
      var long = String(tx.en.ui[k]).length > 60, inp = h(long ? 'textarea' : 'input', { class: 'input', placeholder: lang !== 'en' ? tx.en.ui[k] : '' });
      inp.value = tx[lang].ui[k] || ''; inp.addEventListener('input', function () { tx[lang].ui[k] = inp.value; });
      panel.appendChild(field(nice(k), k === 'pay_text' || k === 'pay_button' ? 'Keep {price} where the price should appear.' : null, inp));
    });
    else {
      tx[lang].scale = tx[lang].scale || []; tx.en.scale.forEach(function (l, i) {
        var inp = h('input', { class: 'input', placeholder: lang !== 'en' ? l : '' }); inp.value = tx[lang].scale[i] || ''; inp.addEventListener('input', function () { tx[lang].scale[i] = inp.value; }); panel.appendChild(field('Level ' + i, null, inp));
      });
    }
    wrap.appendChild(panel); wrap.appendChild(saveBar()); return wrap;
  }

  /* 4. Orders, 5. Codes */
  var codes = null;
  function loadCodes(draw) { if (codes) return draw(); api('/api/admin/codes').then(function (d) { codes = d.codes; render(); }); return h('p', { text: 'Loading…' }); }
  var dt = function (t) { return t ? new Date(t).toLocaleString() : '–'; };
  function viewOrders() {
    return loadCodes(function () {
      var rows = codes.filter(function (c) { return c.kind === 'paid'; });
      return h('div', null, h('p', { class: 'lead', text: rows.length + ' paid orders. Each order has its own access code and saved results.' }),
        rows.length ? pager('orders', rows.length, 10, function (a, b) { return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('tr', null, ['Date', 'Email', 'Language', 'Code', 'Results saved', 'Times used'].map(function (x) { return h('th', { text: x }); })),
          rows.slice(a, b).map(function (c) { return h('tr', null, h('td', { text: dt(c.created) }), h('td', { text: c.email || '–' }), h('td', { text: c.lang || '–' }), h('td', { text: c.code }), h('td', { text: c.has ? 'Yes' : 'No' }), h('td', { text: String(c.uses) })); }))); }) : null);
    });
  }
  function viewCodes() {
    var note = h('input', { class: 'input', placeholder: 'Who is it for? For example: Family' }), count = h('input', { class: 'input', type: 'number', min: '1', max: '50', value: '1' }), made = h('div');
    var create = h('div', { class: 'adm-panel' }, h('h3', { text: 'Make free access codes' }), h('p', { class: 'hint', text: 'For family, friends, or customers you want to give a code to. They work forever until you turn them off.' }),
      field('Note', null, note), field('How many', null, count), h('button', { type: 'button', class: 'btn', text: 'Make codes', onclick: function () {
        api('/api/admin/codes', 'POST', { action: 'create', count: Number(count.value), note: note.value }).then(function (d) { made.replaceChildren(h('p', { class: 'ok', text: 'New codes:' }), h('pre', { text: d.codes.join('\n') })); codes = null; });
      } }), made);
    return h('div', null, create, loadCodes(function () {
      return pager('codes', codes.length, 10, function (a, b) { return h('div', { class: 'tbl-wrap' }, h('table', { class: 'tbl' }, h('tr', null, ['Code', 'Type', 'Note', 'Used', 'Status', ''].map(function (x) { return h('th', { text: x }); })),
        codes.slice(a, b).map(function (c) { return h('tr', null, h('td', { text: c.code }), h('td', { text: c.kind === 'paid' ? 'Paid' : 'Free' }), h('td', { text: c.note || c.email || '' }), h('td', { text: String(c.uses) }),
          h('td', null, h('span', { class: 'tag' + (c.active ? '' : ' off'), text: c.active ? 'On' : 'Off' })),
          h('td', null, h('button', { type: 'button', class: 'btn btn-alt small', text: c.active ? 'Turn off' : 'Turn on', onclick: function () { api('/api/admin/codes', 'POST', { action: 'toggle', code: c.code, active: !c.active }).then(function () { codes = null; render(); }); } }), ' ',
            twoStep('Delete', function () { api('/api/admin/codes', 'POST', { action: 'delete', code: c.code }).then(function () { codes = null; render(); }); }, 'danger'))); }))); });
    }));
  }

  /* 6. Settings */
  function viewSet() {
    var price = h('input', { class: 'input', type: 'number', step: '0.01', min: '0', value: ((settings.price_cents || 0) / 100).toFixed(2) });
    var cur2 = h('select', { class: 'input' }, [['usd', 'US dollars (USD)'], ['twd', 'New Taiwan dollars (TWD)']].map(function (c) { return h('option', { value: c[0], text: c[1], selected: (settings.currency || 'usd') === c[0] }); }));
    var pn = h('input', { class: 'input', value: settings.product_name || '' });
    var es = h('input', { class: 'input', value: settings.email_subject || '' }), eb = h('textarea', { class: 'input', value: settings.email_body || '' });
    var types = h('div', null, Object.keys(TYPES).map(function (t) { var c = h('input', { type: 'checkbox', value: t, checked: (settings.types || Object.keys(TYPES)).indexOf(t) > -1 }); return h('label', { class: 'rate' }, c, h('span', { class: 'num', 'aria-hidden': 'true', text: '✓' }), h('span', { text: TYPES[t] })); }));
    return h('div', null,
      h('div', { class: 'adm-panel' }, h('h3', { text: 'Price' }), h('p', { class: 'hint', text: 'What a customer pays to unlock one result.' }), field('Price', null, price), field('Currency', null, cur2), field('Name shown at checkout', null, pn)),
      h('div', { class: 'adm-panel' }, h('h3', { text: 'Kinds of questions you can use' }), h('p', { class: 'hint', text: 'Turn off kinds you do not want to appear when you edit a question.' }), types),
      h('div', { class: 'adm-panel' }, h('h3', { text: 'Email with the access code' }), h('p', { class: 'hint', text: 'Sent after payment once email is set up. Write {code} where the code should go.' }), field('Subject', null, es), field('Message', null, eb)),
      h('button', { type: 'button', class: 'btn', text: 'Save settings', onclick: function () {
        settings = { price_cents: Math.round(Number(price.value) * 100), currency: cur2.value, product_name: pn.value, email_subject: es.value, email_body: eb.value, types: [].slice.call(types.querySelectorAll('input:checked')).map(function (i) { return i.value; }) };
        putDoc('settings', settings).then(function () { flash('Settings saved.'); }).catch(function () { flash('Could not save.', true); });
      } }));
  }
})();
