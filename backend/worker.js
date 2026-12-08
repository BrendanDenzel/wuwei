/* Wuwei backend: one Cloudflare Worker. Data lives in a D1 database (see schema.sql, seed.sql). */
const PAID = ['aroma', 'blend', 'diet', 'yoga', 'tips'];
const LANGS = ['en', 'zh-hans', 'zh-hant'];
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', ...h } });
const norm = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const show = c => c.slice(0, 5) + '-' + c.slice(5);
const wait = ms => new Promise(r => setTimeout(r, ms));

function cors(req, env) {
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const o = req.headers.get('Origin');
  const h = { 'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Vary': 'Origin' };
  if (o && allowed.includes(o)) h['Access-Control-Allow-Origin'] = o;
  return h;
}

async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
  return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

async function isAdmin(req, env) {
  const t = (req.headers.get('Authorization') || '').replace('Bearer ', '');
  const [exp, sig] = t.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, await hmac(env.SESSION_SECRET, exp));
}

const getDoc = async (env, key) => {
  const r = await env.DB.prepare('SELECT json FROM docs WHERE key=?').bind(key).first();
  return r ? JSON.parse(r.json) : null;
};
const putDoc = (env, key, val) => env.DB.prepare('INSERT OR REPLACE INTO docs(key,json) VALUES(?,?)').bind(key, JSON.stringify(val)).run();

function strip(text) {
  const t = JSON.parse(JSON.stringify(text || {}));
  Object.values(t.patterns || {}).forEach(p => PAID.forEach(k => delete p[k]));
  return t;
}

function topPattern(sc, ans) {
  const sum = {}; sc.patterns.forEach(p => { sum[p] = 0; });
  sc.questions.forEach((q, i) => {
    const a = ans[i], sel = q.type === 'multi' ? (Array.isArray(a) ? a : []) : (a == null ? [] : [a]);
    sc.patterns.forEach(p => { sum[p] += sel.reduce((s, k) => s + ((q.options[k] && q.options[k].points && q.options[k].points[p]) || 0), 0); });
  });
  let best = null;
  sc.patterns.forEach(p => { if (sum[p] > 0 && (best === null || sum[p] > sum[best])) best = p; });
  return best;
}

async function fullResult(env, row, lang, answers) {
  const sc = await getDoc(env, `qn:${row.qn || 'default'}:scoring`);
  const top = answers && sc ? topPattern(sc, answers) : null;
  const paid = {};
  for (const l of new Set(['en', lang])) {
    const t = await getDoc(env, `qn:${row.qn || 'default'}:text:${l}`);
    const p = t && t.patterns && t.patterns[top];
    if (p) { paid[l] = {}; PAID.forEach(k => { if (p[k] !== undefined) paid[l][k] = p[k]; }); }
  }
  return paid;
}

async function makeCode(env, fields) {
  for (let n = 0; n < 5; n++) {
    const b = crypto.getRandomValues(new Uint8Array(10));
    const code = [...b].map(x => ABC[x % ABC.length]).join('');
    try {
      await env.DB.prepare('INSERT INTO codes(code,kind,note,qn,lang,answers,email,session,created) VALUES(?,?,?,?,?,?,?,?,?)')
        .bind(code, fields.kind, fields.note || null, fields.qn || null, fields.lang || null, fields.answers ? JSON.stringify(fields.answers) : null, fields.email || null, fields.session || null, Date.now()).run();
      return code;
    } catch (e) { if (fields.session) throw e; }
  }
  throw new Error('code');
}

async function sendMail(env, to, code, settings) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !to) return;
  const subject = settings.email_subject || 'Your Wuwei access code';
  const body = (settings.email_body || 'Thank you for your purchase.\n\nYour access code: {code}\n\nEnter it on the assessment page any time to see your results again.').replace('{code}', show(code));
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text: body })
  }).catch(() => {});
}

async function handle(req, env, url) {
  const p = url.pathname, m = req.method;
  const body = m === 'GET' ? {} : await req.json().catch(() => ({}));

  /* Public: questionnaire without the paid advice */
  let r = p.match(/^\/api\/q\/([\w-]+)\/([\w-]+)$/);
  if (r && m === 'GET') {
    const [, id, lang] = r;
    const sc = await getDoc(env, `qn:${id}:scoring`);
    if (!sc) return json({ error: 'not found' }, 404);
    const set = (await getDoc(env, 'settings')) || {};
    const text = { en: strip(await getDoc(env, `qn:${id}:text:en`)) };
    if (lang !== 'en' && LANGS.includes(lang)) text[lang] = strip(await getDoc(env, `qn:${id}:text:${lang}`));
    return json({ scoring: sc, text, price: { cents: set.price_cents || 0, currency: set.currency || 'usd' } });
  }

  /* Public: start payment */
  if (p === '/api/checkout' && m === 'POST') {
    const lang = LANGS.includes(body.lang) ? body.lang : 'en', qn = String(body.qn || 'default').replace(/[^\w-]/g, '');
    if (!Array.isArray(body.answers) || !env.STRIPE_SECRET_KEY) return json({ error: 'unavailable' }, 400);
    const set = (await getDoc(env, 'settings')) || {};
    const f = new URLSearchParams({
      mode: 'payment', 'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': set.currency || 'usd',
      'line_items[0][price_data][unit_amount]': String(set.price_cents || 0),
      'line_items[0][price_data][product_data][name]': set.product_name || 'Wuwei full guidance',
      success_url: `${env.SITE_URL}/${lang}/quiz/?paid={CHECKOUT_SESSION_ID}&qn=${qn}`,
      cancel_url: `${env.SITE_URL}/${lang}/quiz/`
    });
    const s = await (await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST', headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY, 'Content-Type': 'application/x-www-form-urlencoded' }, body: f
    })).json();
    if (!s.id) return json({ error: 'stripe' }, 502);
    await putDoc(env, 'pend:' + s.id, { qn, lang, answers: body.answers });
    return json({ url: s.url });
  }

  /* Public: after payment, confirm with Stripe and hand out the code (safe to repeat) */
  if (p === '/api/claim' && m === 'POST') {
    const id = String(body.session || '');
    if (!/^cs_/.test(id)) return json({ ok: false }, 400);
    let row = await env.DB.prepare('SELECT * FROM codes WHERE session=?').bind(id).first();
    if (!row) {
      const s = await (await fetch('https://api.stripe.com/v1/checkout/sessions/' + id, { headers: { Authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } })).json();
      if (s.payment_status !== 'paid') return json({ ok: false });
      const pend = (await getDoc(env, 'pend:' + id)) || {};
      const email = s.customer_details && s.customer_details.email;
      try { await makeCode(env, { kind: 'paid', qn: pend.qn, lang: pend.lang, answers: pend.answers, email, session: id }); } catch (e) { /* double click: already created */ }
      row = await env.DB.prepare('SELECT * FROM codes WHERE session=?').bind(id).first();
      if (row && !row.last_used) await sendMail(env, email, row.code, (await getDoc(env, 'settings')) || {});
      await env.DB.prepare('DELETE FROM docs WHERE key=?').bind('pend:' + id).run();
    }
    const answers = row.answers ? JSON.parse(row.answers) : null;
    return json({ ok: true, code: show(row.code), answers, paid: await fullResult(env, row, row.lang || 'en', answers) });
  }

  /* Public: enter a code (also saves the answers on first use) */
  if (p === '/api/redeem' && m === 'POST') {
    const code = norm(body.code);
    const row = code && await env.DB.prepare('SELECT * FROM codes WHERE code=? AND active=1').bind(code).first();
    if (!row) { await wait(600); return json({ ok: false }); }
    let answers = Array.isArray(body.answers) ? body.answers : (row.answers ? JSON.parse(row.answers) : null);
    const lang = LANGS.includes(body.lang) ? body.lang : 'en';
    if (Array.isArray(body.answers)) {
      await env.DB.prepare('UPDATE codes SET answers=?, qn=COALESCE(qn,?), lang=?, uses=uses+1, last_used=? WHERE code=?').bind(JSON.stringify(answers), String(body.qn || 'default'), lang, Date.now(), code).run();
      row.qn = row.qn || String(body.qn || 'default');
    } else await env.DB.prepare('UPDATE codes SET uses=uses+1, last_used=? WHERE code=?').bind(Date.now(), code).run();
    return json({ ok: true, code: show(code), answers, paid: await fullResult(env, row, lang, answers) });
  }

  /* Admin */
  if (p === '/api/admin/login' && m === 'POST') {
    const ok = same(await hmac(env.SESSION_SECRET, String(body.user)), await hmac(env.SESSION_SECRET, env.ADMIN_USER)) &&
               same(await hmac(env.SESSION_SECRET, String(body.pass)), await hmac(env.SESSION_SECRET, env.ADMIN_PASS));
    if (!ok) { await wait(1000); return json({ ok: false }, 401); }
    const exp = String(Date.now() + 8 * 3600 * 1000);
    return json({ ok: true, token: exp + '.' + await hmac(env.SESSION_SECRET, exp) });
  }
  if (p.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env))) return json({ error: 'login' }, 401);
    if (p === '/api/admin/doc' && m === 'GET') {
      const k = url.searchParams.get('key') || '';
      return json({ json: await getDoc(env, k) });
    }
    if (p === '/api/admin/doc' && m === 'PUT') {
      if (!/^(settings|qn:[\w-]+:(scoring|text:[\w-]+)|qn:list)$/.test(body.key || '')) return json({ error: 'key' }, 400);
      await putDoc(env, body.key, body.json);
      return json({ ok: true });
    }
    if (p === '/api/admin/qn-delete' && m === 'POST') {
      await env.DB.prepare('DELETE FROM docs WHERE key LIKE ?').bind(`qn:${String(body.id).replace(/[^\w-]/g, '')}:%`).run();
      return json({ ok: true });
    }
    if (p === '/api/admin/codes' && m === 'GET') {
      const { results } = await env.DB.prepare('SELECT code,kind,note,active,qn,lang,answers IS NOT NULL AS has,email,created,uses,last_used FROM codes ORDER BY created DESC LIMIT 500').all();
      return json({ codes: results.map(c => ({ ...c, code: show(c.code) })) });
    }
    if (p === '/api/admin/codes' && m === 'POST') {
      if (body.action === 'create') {
        const out = [];
        for (let i = 0; i < Math.min(Number(body.count) || 1, 50); i++) out.push(show(await makeCode(env, { kind: 'manual', note: body.note })));
        return json({ ok: true, codes: out });
      }
      const c = norm(body.code);
      if (body.action === 'toggle') await env.DB.prepare('UPDATE codes SET active=? WHERE code=?').bind(body.active ? 1 : 0, c).run();
      if (body.action === 'delete') await env.DB.prepare('DELETE FROM codes WHERE code=?').bind(c).run();
      return json({ ok: true });
    }
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    try {
      const res = await handle(req, env, new URL(req.url));
      Object.entries(h).forEach(([k, v]) => res.headers.set(k, v));
      return res;
    } catch (e) {
      return json({ error: 'server' }, 500, h);
    }
  }
};
