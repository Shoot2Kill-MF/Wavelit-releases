'use strict';
// The Pro price in the visitor's own currency, for the website and the app's Pro page.
// The country comes from the request (Vercel sets x-vercel-ip-country); the exchange rate comes from a free daily feed
// that only this server contacts, so visitors' browsers never talk to a third party. Checkout converts at its own live
// rate, so this is a close guide rather than the exact charge.

const BASE_USD = 7.99;                                    // set by `npm run configure` from launch.config.json
// Exact prices for chosen currencies (the same ones go into Dodo → product → Localized Pricing). Others are converted live.
const FIXED = {"INR":649,"EUR":7.99,"GBP":6.99,"CAD":10.99,"AUD":11.99,"JPY":1200};   // set by `npm run configure` from localPrices
const RATES_URL = 'https://open.er-api.com/v6/latest/USD';
const RATES_TTL = 6 * 3600 * 1000;

// ISO country → currency. Anything not listed is shown in US dollars.
const EURO = 'AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES AD MC SM VA ME XK'.split(' ');
const CURRENCY = Object.assign(Object.fromEntries(EURO.map((c) => [c, 'EUR'])), {
  US: 'USD', PR: 'USD', EC: 'USD', SV: 'USD', PA: 'USD', GB: 'GBP', IN: 'INR', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', KR: 'KRW', CN: 'CNY',
  HK: 'HKD', TW: 'TWD', SG: 'SGD', MY: 'MYR', ID: 'IDR', TH: 'THB', PH: 'PHP', VN: 'VND', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR',
  AE: 'AED', SA: 'SAR', QA: 'QAR', KW: 'KWD', BH: 'BHD', OM: 'OMR', IL: 'ILS', TR: 'TRY', EG: 'EGP', MA: 'MAD', NG: 'NGN', KE: 'KES',
  ZA: 'ZAR', GH: 'GHS', BR: 'BRL', MX: 'MXN', AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', UY: 'UYU', CH: 'CHF', NO: 'NOK', SE: 'SEK',
  DK: 'DKK', IS: 'ISK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', BG: 'BGN', RS: 'RSD', UA: 'UAH', KZ: 'KZT', GE: 'GEL',
});

let cache = { at: 0, rates: null };
async function rates(fetch) {
  if (cache.rates && Date.now() - cache.at < RATES_TTL) return cache.rates;
  try {
    const r = await fetch(RATES_URL, { signal: AbortSignal.timeout(5000) });
    const j = r.ok ? await r.json() : null;
    if (j && j.result === 'success' && j.rates && j.rates.USD === 1) cache = { at: Date.now(), rates: j.rates };
  } catch (e) { /* keep the last good rates, or fall back to dollars */ }
  return cache.rates;
}

const usd = (n) => 'US$' + n.toFixed(2);
// A tidy local figure: whole units once the number is large (₹415, ¥780), cents otherwise (€4.75, £3.95).
function format(amount, currency) {
  const nf0 = new Intl.NumberFormat('en', { style: 'currency', currency });
  const digits = nf0.resolvedOptions().maximumFractionDigits;
  const whole = digits === 0 || amount >= 100;
  const value = whole ? Math.round(amount) : Math.round(amount * 100) / 100;
  return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: whole ? 0 : digits, maximumFractionDigits: whole ? 0 : digits }).format(value);
}

async function priceFor(country, fetch = globalThis.fetch, base = BASE_USD, fixed = FIXED) {
  const cc = String(country || '').toUpperCase().slice(0, 2);
  const currency = CURRENCY[cc] || 'USD';
  const out = { ok: true, country: cc || null, currency: 'USD', amount: base, label: usd(base), base: usd(base), local: false, exact: true, note: '' };
  if (currency === 'USD') return out;
  if (fixed[currency] > 0) return { ...out, currency, amount: fixed[currency], label: format(fixed[currency], currency), local: true, exact: true };
  const r = await rates(fetch);
  const rate = r && r[currency];
  if (!rate || !(rate > 0)) return out;
  const amount = base * rate;
  return { ...out, currency, amount: Math.round(amount * 100) / 100, label: format(amount, currency), local: true, exact: false,
    note: `Shown in your currency at today's rate (${out.base}). Checkout shows the exact amount.` };
}

// Adapter for Vercel (and any Node http server). ?country=XX overrides the detected country, for testing.
function vercel() {
  return async (req, res) => {
    let country = req.headers && req.headers['x-vercel-ip-country'];
    try { const q = new URL(req.url || '/', 'http://x').searchParams.get('country'); if (q && /^[A-Za-z]{2}$/.test(q)) country = q; } catch (e) { /* ignore */ }
    const r = await priceFor(country);
    res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(r));
  };
}

module.exports = { priceFor, format, vercel, CURRENCY, BASE_USD, FIXED, _reset: () => { cache = { at: 0, rates: null }; } };
