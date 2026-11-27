'use strict';
// Licence server: checks a key with your payment provider, then signs a small token that the app can verify offline.
// The private signing key only ever lives here (an environment variable), never in the app.
const crypto = require('crypto');

const DEV_KEY_FILE = require('path').join(__dirname, '..', 'dev-private-key.txt');
const b64u = (buf) => Buffer.from(buf).toString('base64url');

function privateKey(env) {
  let b64 = env.LICENSE_PRIVATE_KEY;
  if (!b64) {
    if (env.VERCEL_ENV === 'production' || env.NODE_ENV === 'production') throw new Error('LICENSE_PRIVATE_KEY is not set');
    b64 = require('fs').readFileSync(DEV_KEY_FILE, 'utf8').trim();                 // development only
  }
  return crypto.createPrivateKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'pkcs8' });
}
function sign(payload, env) {
  const body = b64u(JSON.stringify(payload));
  return body + '.' + b64u(crypto.sign(null, Buffer.from(body), privateKey(env)));
}
function readToken(token, env) {                                                   // the server trusts only tokens it signed
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const pub = crypto.createPublicKey(privateKey(env));
  try { if (!crypto.verify(null, Buffer.from(body), pub, Buffer.from(sig, 'base64url'))) return null; return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch (e) { return null; }
}

// ---------- payment providers ----------
// Each returns { ok, instance, email } or { ok: false, code, error } with a message a buyer can act on.
const MSG = {
  notfound: 'That licence key was not found. Check it against your receipt email.',
  limit: 'This key is already active on the maximum number of computers. Deactivate it on one of them first (Settings → Pro → Move to another PC).',
  inactive: 'This key is not active. If you were refunded, it no longer works; otherwise contact support.',
  upstream: 'The licence service could not be reached. Try again in a minute.',
  unsupported: 'Moving a licence is not supported by this store. Contact support and we will reset it.',
};
const fail = (code) => ({ ok: false, code, error: MSG[code] });

function dodo(env, fetch) {
  const base = env.DODO_ENV === 'test' ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com';
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
  return {
    async activate(key, name) {
      const r = await post('/licenses/activate', { license_key: key, name });
      if (r.status === 404) return fail('notfound');
      if (r.status === 422) return fail('limit');
      if (r.status === 403) return fail('inactive');
      if (!r.ok) return fail('upstream');
      const j = await r.json();
      if (env.PRODUCT_ID && j.product && j.product.product_id !== env.PRODUCT_ID) return fail('notfound');   // a key for another product
      return { ok: true, instance: j.id, email: (j.customer && j.customer.email) || '' };
    },
    async validate(key, instance) {
      const r = await post('/licenses/validate', { license_key: key, license_key_instance_id: instance });
      if (!r.ok) return r.status >= 500 ? fail('upstream') : fail('inactive');
      const j = await r.json();
      return j.valid ? { ok: true } : fail('inactive');
    },
    async deactivate(key, instance) {
      const r = await post('/licenses/deactivate', { license_key: key, license_key_instance_id: instance });
      return r.ok ? { ok: true } : r.status >= 500 ? fail('upstream') : fail('notfound');
    },
  };
}
// Gumroad counts verifications instead of tracking computers, so the device limit is enforced on that count.
function gumroad(env, fetch) {
  const limit = Number(env.DEVICE_LIMIT || 3);
  const verify = (key, increment) => fetch('https://api.gumroad.com/v2/licenses/verify', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ product_id: env.PRODUCT_ID || '', license_key: key, increment_uses_count: String(increment) }).toString(),
  });
  const bad = (p) => !p || p.refunded || p.chargebacked || p.disputed || p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at;
  return {
    async activate(key) {
      const r = await verify(key, true);
      if (r.status === 404) return fail('notfound');
      if (!r.ok) return fail('upstream');
      const j = await r.json();
      if (!j.success) return fail('notfound');
      if (bad(j.purchase)) return fail('inactive');
      if (j.uses > limit) return fail('limit');
      return { ok: true, instance: 'gumroad-' + j.uses, email: j.purchase.email || '' };
    },
    async validate(key) {
      const r = await verify(key, false);
      if (!r.ok) return r.status >= 500 ? fail('upstream') : fail('inactive');
      const j = await r.json();
      return j.success && !bad(j.purchase) ? { ok: true } : fail('inactive');
    },
    async deactivate() { return fail('unsupported'); },
  };
}
// Keys you hand out yourself (reviewers, giveaways): MANUAL_KEYS="KEY-ONE,KEY-TWO". No device limit.
function manual(env) {
  const keys = new Set(String(env.MANUAL_KEYS || '').split(',').map((k) => k.trim()).filter(Boolean));
  return {
    async activate(key) { return keys.has(key) ? { ok: true, instance: 'manual', email: '' } : fail('notfound'); },
    async validate(key) { return keys.has(key) ? { ok: true } : fail('inactive'); },
    async deactivate() { return { ok: true }; },
  };
}
function providerFor(key, env, fetch) {
  if (String(env.MANUAL_KEYS || '').split(',').map((k) => k.trim()).includes(key)) return ['manual', manual(env)];
  const name = env.PROVIDER || 'dodo';
  if (name === 'gumroad') return ['gumroad', gumroad(env, fetch)];
  return ['dodo', dodo(env, fetch)];
}

// ---------- the three calls the app makes ----------
const KEY_RE = /^[A-Za-z0-9-_]{6,128}$/, DEV_RE = /^[a-f0-9]{24}$/;
async function handle(action, body, env = process.env, fetch = globalThis.fetch) {
  body = body || {};
  try {
    if (action === 'activate') {
      const key = String(body.key || '').trim(), device = String(body.device || '');
      if (!KEY_RE.test(key)) return { status: 400, json: { ok: false, error: MSG.notfound } };
      if (!DEV_RE.test(device)) return { status: 400, json: { ok: false, error: 'Bad request.' } };
      const name = String(body.name || 'Windows PC').replace(/[^\w .-]/g, '').slice(0, 40) || 'Windows PC';
      const [prov, p] = providerFor(key, env, fetch);
      const r = await p.activate(key, `${name} (${device.slice(0, 6)})`);
      if (!r.ok) return { status: r.code === 'upstream' ? 502 : 403, json: { ok: false, error: r.error, code: r.code } };
      const token = sign({ v: 1, p: env.PRODUCT_CODE || 'sonara', k: key, i: r.instance, e: r.email, d: device, prov, iat: Math.floor(Date.now() / 1000) }, env);
      return { status: 200, json: { ok: true, token, email: r.email } };
    }
    if (action === 'refresh' || action === 'deactivate') {
      const t = readToken(body.token, env);
      if (!t) return { status: 400, json: { ok: false, error: 'That licence could not be read.' } };
      const p = t.prov === 'manual' ? manual(env) : t.prov === 'gumroad' ? gumroad(env, fetch) : dodo(env, fetch);
      if (action === 'deactivate') { const r = await p.deactivate(t.k, t.i); return { status: r.ok ? 200 : 403, json: r.ok ? { ok: true } : { ok: false, error: r.error, code: r.code } }; }
      const r = await p.validate(t.k, t.i);
      if (!r.ok) return { status: r.code === 'upstream' ? 502 : 403, json: { ok: false, error: r.error, code: r.code, revoked: r.code === 'inactive' } };
      return { status: 200, json: { ok: true, token: sign({ ...t, iat: Math.floor(Date.now() / 1000) }, env) } };
    }
    if (action === 'health') return { status: 200, json: { ok: true, provider: env.PROVIDER || 'dodo' } };
    return { status: 404, json: { ok: false, error: 'Not found.' } };
  } catch (e) {
    return { status: 500, json: { ok: false, error: 'Something went wrong on the licence server.' } };
  }
}

// Adapter for Vercel (and any Node http server).
function vercel(action) {
  return async (req, res) => {
    if (req.method !== 'POST' && action !== 'health') { res.statusCode = 405; res.end(); return; }
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    if (!body && req.on) body = await new Promise((resolve) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 1e4) req.destroy(); }); req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch (e) { resolve({}); } }); });
    const r = await handle(action, body);
    res.statusCode = r.status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(r.json));
  };
}
module.exports = { handle, vercel, sign, readToken, MSG };
