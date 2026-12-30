'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT) || 8080;
const INDEX_PATH = path.join(__dirname, 'index.html');
const indexHtml = fs.readFileSync(INDEX_PATH);

// Authoritative server-side plan pricing table (NEVER trust client price!)
const SERVER_PLANS = Object.freeze({
  free:    { priceInr: 0,   durationDays: 0,   eligible: false },
  mini:    { priceInr: 49,  durationDays: 30,  eligible: false }, // ₹49 <= ₹49 -> LOCKED
  creator: { priceInr: 99,  durationDays: 30,  eligible: true  }, // ₹99 > ₹49  -> UNLOCKED
  pro6m:   { priceInr: 399, durationDays: 180, eligible: true  }, // ₹399 > ₹49 -> UNLOCKED
  admin:   { priceInr: 999, durationDays: 30,  eligible: true, isAdmin: true } // Server-only verified owner
});

const SUB_COOKIE = 'ay_sub_token';
const ORDER_COOKIE = 'ay_order_token';
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || 'online-atom-53zd3').trim();
const ADMIN_EMAILS = new Set(
  String(process.env.ADMIN_EMAIL || 'ay36451@gmail.com')
    .split(',')
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
);

let _jwkCache = { keys: {}, expiresAt: 0 };

async function fetchFirebaseJwks() {
  const now = Date.now();
  if (_jwkCache.expiresAt > now && Object.keys(_jwkCache.keys).length) return _jwkCache.keys;
  const jwkUrl = (process.env.FIREBASE_JWK_URL || 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com').trim();
  const res = await fetch(jwkUrl, { cache: 'no-store' });
  if (!res.ok) throw new Error('Could not fetch Firebase signing keys');
  const data = await res.json();
  const map = {};
  for (const k of (data.keys || [])) {
    if (k.kid) map[k.kid] = k;
  }
  const cc = res.headers.get('cache-control') || '';
  const m = cc.match(/max-age=(\d+)/i);
  const ttlMs = m ? Math.min(3600, Math.max(60, Number(m[1]))) * 1000 : 1800 * 1000;
  _jwkCache = { keys: map, expiresAt: now + ttlMs };
  return map;
}

async function verifyFirebaseIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') return { ok: false, reason: 'missing_id_token' };
  const parts = idToken.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed_jwt' };
  let header, payload;
  try {
    header = JSON.parse(b64urlDecode(parts[0]).toString('utf8'));
    payload = JSON.parse(b64urlDecode(parts[1]).toString('utf8'));
  } catch (_) {
    return { ok: false, reason: 'bad_jwt_encoding' };
  }
  if (header.alg !== 'RS256' || !header.kid) return { ok: false, reason: 'unsupported_alg' };
  const keys = await fetchFirebaseJwks();
  const jwk = keys[header.kid];
  if (!jwk) return { ok: false, reason: 'unknown_kid' };
  const pubKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${parts[0]}.${parts[1]}`);
  verifier.end();
  let sigOk = false;
  try { sigOk = verifier.verify(pubKey, b64urlDecode(parts[2])); } catch (_) { sigOk = false; }
  if (!sigOk) return { ok: false, reason: 'invalid_signature' };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  if (payload.aud !== FIREBASE_PROJECT_ID) return { ok: false, reason: 'bad_aud' };
  if (payload.iss !== expectedIss) return { ok: false, reason: 'bad_iss' };
  if (!payload.sub || typeof payload.sub !== 'string') return { ok: false, reason: 'missing_sub' };
  if (!payload.exp || Number(payload.exp) <= nowSec) return { ok: false, reason: 'token_expired' };
  if (!payload.iat || Number(payload.iat) > nowSec + 60) return { ok: false, reason: 'bad_iat' };
  return { ok: true, payload };
}

function getSubSecret() {
  return (process.env.AY_SUB_SECRET || '').trim();
}

function getRazorpayKeyId() {
  return (process.env.RAZORPAY_KEY_ID || '').trim();
}

function getRazorpaySecret() {
  return (process.env.RAZORPAY_KEY_SECRET || '').trim();
}

function b64urlEncode(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(s + '='.repeat((4 - (s.length % 4)) % 4), 'base64');
}

function signToken(payload, secret) {
  const body = b64urlEncode(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest();
  return `${body}.${b64urlEncode(sig)}`;
}

function verifyToken(token, secret) {
  if (!token || !secret) return { ok: false, reason: 'missing_token_or_secret' };
  const parts = String(token).split('.');
  if (parts.length !== 2) return { ok: false, reason: 'malformed_token' };
  const [body, sigB64] = parts;
  const expected = crypto.createHmac('sha256', secret).update(body).digest();
  let actual;
  try { actual = b64urlDecode(sigB64); } catch (_) { return { ok: false, reason: 'bad_sig_encoding' }; }
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, reason: 'invalid_signature' };
  }
  let payload;
  try { payload = JSON.parse(b64urlDecode(body).toString('utf8')); } catch (_) { return { ok: false, reason: 'bad_payload' }; }
  return { ok: true, payload };
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function extractToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SUB_COOKIE] || '';
}

function evaluateSubscription(req) {
  const secret = getSubSecret();
  if (!secret) {
    return { eligible: false, isAdmin: false, plan: 'free', priceInr: 0, status: 'unconfigured', expiresAt: null, reason: 'server_secret_not_configured' };
  }
  const token = extractToken(req);
  if (!token) {
    return { eligible: false, isAdmin: false, plan: 'free', priceInr: 0, status: 'none', expiresAt: null, reason: 'no_subscription' };
  }
  const check = verifyToken(token, secret);
  if (!check.ok) {
    return { eligible: false, isAdmin: false, plan: 'free', priceInr: 0, status: 'invalid', expiresAt: null, reason: check.reason };
  }
  const p = check.payload || {};
  const planMeta = SERVER_PLANS[p.plan] || SERVER_PLANS.free;
  const nowSec = Math.floor(Date.now() / 1000);
  if (p.status !== 'active') {
    return { eligible: false, isAdmin: false, plan: p.plan || 'free', priceInr: planMeta.priceInr, status: p.status || 'inactive', expiresAt: p.exp || null, reason: 'subscription_' + (p.status || 'inactive') };
  }
  if (!p.exp || Number(p.exp) <= nowSec) {
    return { eligible: false, isAdmin: false, plan: p.plan || 'free', priceInr: planMeta.priceInr, status: 'expired', expiresAt: p.exp || null, reason: 'subscription_expired' };
  }
  const isAdmin = Boolean(p.plan === 'admin' && p.isAdmin === true && planMeta.isAdmin === true);
  const eligible = Boolean(isAdmin || (planMeta.eligible && planMeta.priceInr > 49));
  return {
    eligible,
    isAdmin,
    plan: p.plan || 'free',
    priceInr: planMeta.priceInr,
    status: 'active',
    expiresAt: Number(p.exp),
    reason: eligible ? (isAdmin ? 'admin_verified' : 'ok') : 'plan_below_threshold'
  };
}

function readJsonBody(req, maxBytes = 16384) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (_) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok');
    return;
  }

  // Server-authoritative Pro subscription status check (NEVER trusts localStorage!)
  if (urlPath === '/api/subscription/status' && req.method === 'GET') {
    sendJson(res, 200, evaluateSubscription(req));
    return;
  }

  // Server-side export pre-flight authorization for Pro presets
  if (urlPath === '/api/export/authorize' && req.method === 'POST') {
    try {
      const body = await readJsonBody(req);
      if (body && body.isProPreset) {
        const sub = evaluateSubscription(req);
        if (!sub.eligible) {
          sendJson(res, 403, { authorized: false, ...sub });
          return;
        }
        sendJson(res, 200, { authorized: true, ...sub });
        return;
      }
      sendJson(res, 200, { authorized: true, freePreset: true });
    } catch (err) {
      sendJson(res, 400, { authorized: false, error: err.message });
    }
    return;
  }

  // Public payment config (returns ONLY public RAZORPAY_KEY_ID, never secrets!)
  if (urlPath === '/api/subscription/config' && req.method === 'GET') {
    const keyId = getRazorpayKeyId();
    const configured = Boolean(keyId && getRazorpaySecret() && getSubSecret());
    sendJson(res, 200, {
      configured,
      razorpayKeyId: configured ? keyId : '',
      mode: keyId.startsWith('rzp_live_') ? 'live' : keyId.startsWith('rzp_test_') ? 'test' : 'none'
    });
    return;
  }

  // Verify real Firebase ID Token server-side & mint Admin session cookie ONLY for verified owner email
  if (urlPath === '/api/auth/session' && req.method === 'POST') {
    const subSecret = getSubSecret();
    if (!subSecret) {
      sendJson(res, 503, { ok: false, isAdmin: false, error: 'Server session secret not configured.' });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const v = await verifyFirebaseIdToken(body && body.idToken);
      if (!v.ok) {
        sendJson(res, 401, { ok: false, isAdmin: false, error: 'Invalid Firebase ID token: ' + v.reason });
        return;
      }
      const p = v.payload || {};
      const email = String(p.email || '').trim().toLowerCase();
      const verified = p.email_verified === true;
      const isAdmin = Boolean(verified && email && ADMIN_EMAILS.has(email));
      if (!isAdmin) {
        sendJson(res, 200, { ok: true, isAdmin: false, email });
        return;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const exp = nowSec + SERVER_PLANS.admin.durationDays * 86400;
      const token = signToken({
        plan: 'admin',
        isAdmin: true,
        priceInr: SERVER_PLANS.admin.priceInr,
        status: 'active',
        email,
        uid: String(p.sub || '').slice(0, 128),
        iat: nowSec,
        exp
      }, subSecret);
      const isHttps = (req.headers['x-forwarded-proto'] || '').includes('https') || Boolean(process.env.K_SERVICE);
      const cookie = `${SUB_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SERVER_PLANS.admin.durationDays * 86400}${isHttps ? '; Secure' : ''}`;
      sendJson(res, 200, {
        ok: true,
        isAdmin: true,
        eligible: true,
        plan: 'admin',
        email,
        status: 'active',
        expiresAt: exp
      }, { 'Set-Cookie': cookie });
    } catch (err) {
      sendJson(res, 400, { ok: false, isAdmin: false, error: err.message || 'Auth session failed' });
    }
    return;
  }

  // Create authoritative Razorpay Order server-side & bind {orderId, plan, priceInr} in signed HttpOnly cookie
  if (urlPath === '/api/subscription/create-order' && req.method === 'POST') {
    const keyId = getRazorpayKeyId();
    const rzpSecret = getRazorpaySecret();
    const subSecret = getSubSecret();
    if (!keyId || !rzpSecret || !subSecret) {
      sendJson(res, 503, { ok: false, error: 'Live payment is not configured on this server (missing RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / AY_SUB_SECRET).' });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const { plan, promoCode, email } = body || {};
      const planMeta = SERVER_PLANS[plan];
      if (!planMeta || plan === 'free' || plan === 'admin') {
        sendJson(res, 400, { ok: false, error: 'Invalid plan selected.' });
        return;
      }
      const promoApplied = String(promoCode || '').trim().toUpperCase() === 'AY15';
      const chargeInr = promoApplied ? Math.round(planMeta.priceInr * 0.85) : planMeta.priceInr;
      const amountPaise = chargeInr * 100;
      const rzpBase = (process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com').replace(/\/+$/, '');
      const authHeader = 'Basic ' + Buffer.from(`${keyId}:${rzpSecret}`).toString('base64');
      const receipt = `ay_${plan}_${Date.now()}`.slice(0, 40);

      const rzpRes = await fetch(`${rzpBase}/v1/orders`, {
        method: 'POST',
        headers: {
          'Authorization': authHeader,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            app: 'ay-music-visualizer',
            plan,
            basePriceInr: String(planMeta.priceInr),
            promoApplied: promoApplied ? 'AY15' : 'none',
            email: String(email || '').slice(0, 100)
          }
        })
      });
      const rzpData = await rzpRes.json().catch(() => ({}));
      if (!rzpRes.ok || !rzpData.id) {
        sendJson(res, 502, { ok: false, error: (rzpData.error && rzpData.error.description) || 'Could not create Razorpay order.' });
        return;
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const orderToken = signToken({
        orderId: rzpData.id,
        plan,
        priceInr: planMeta.priceInr,
        amountPaise,
        iat: nowSec,
        exp: nowSec + 1800 // 30 min checkout window
      }, subSecret);
      const isHttps = (req.headers['x-forwarded-proto'] || '').includes('https') || Boolean(process.env.K_SERVICE);
      const cookie = `${ORDER_COOKIE}=${encodeURIComponent(orderToken)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800${isHttps ? '; Secure' : ''}`;
      sendJson(res, 200, {
        ok: true,
        key: keyId,
        order_id: rzpData.id,
        amount: amountPaise,
        currency: 'INR',
        plan,
        chargeInr,
        basePriceInr: planMeta.priceInr
      }, { 'Set-Cookie': cookie });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err.message || 'Order creation failed.' });
    }
    return;
  }

  // Verify real Razorpay payment signature server-side AND verify signed order->plan binding
  if (urlPath === '/api/subscription/verify-payment' && req.method === 'POST') {
    const rzpSecret = getRazorpaySecret();
    const subSecret = getSubSecret();
    if (!rzpSecret || !subSecret) {
      sendJson(res, 503, { ok: false, eligible: false, error: 'Live payment verification is not configured on this server (missing RAZORPAY_KEY_SECRET / AY_SUB_SECRET).' });
      return;
    }
    try {
      const body = await readJsonBody(req);
      const { plan, razorpay_order_id, razorpay_payment_id, razorpay_signature, email } = body || {};
      const planMeta = SERVER_PLANS[plan];
      if (!planMeta || plan === 'free' || plan === 'admin') {
        sendJson(res, 400, { ok: false, error: 'Invalid plan selected.' });
        return;
      }
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        sendJson(res, 400, { ok: false, error: 'Missing payment verification fields.' });
        return;
      }
      // Verify signed order cookie so a ₹49 order can NEVER be claimed as a ₹99/₹399 plan!
      const cookies = parseCookies(req.headers.cookie);
      const orderCheck = verifyToken(cookies[ORDER_COOKIE] || '', subSecret);
      if (!orderCheck.ok) {
        sendJson(res, 403, { ok: false, eligible: false, status: 'failed', error: 'Order session expired or missing. Please try checkout again.' });
        return;
      }
      const ord = orderCheck.payload || {};
      const nowSec = Math.floor(Date.now() / 1000);
      if (!ord.exp || Number(ord.exp) <= nowSec || ord.orderId !== razorpay_order_id || ord.plan !== plan) {
        sendJson(res, 403, { ok: false, eligible: false, status: 'failed', error: 'Order mismatch — payment does not match the selected plan.' });
        return;
      }
      const expected = crypto
        .createHmac('sha256', rzpSecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(String(razorpay_signature), 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        sendJson(res, 403, { ok: false, eligible: false, status: 'failed', error: 'Payment signature verification failed.' });
        return;
      }
      const exp = nowSec + planMeta.durationDays * 86400;
      const token = signToken({
        plan,
        priceInr: planMeta.priceInr,
        status: 'active',
        email: String(email || '').slice(0, 120),
        paymentId: String(razorpay_payment_id).slice(0, 80),
        orderId: String(razorpay_order_id).slice(0, 80),
        iat: nowSec,
        exp
      }, subSecret);
      const isHttps = (req.headers['x-forwarded-proto'] || '').includes('https') || Boolean(process.env.K_SERVICE);
      const subCookie = `${SUB_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${planMeta.durationDays * 86400}${isHttps ? '; Secure' : ''}`;
      const clearOrderCookie = `${ORDER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? '; Secure' : ''}`;
      sendJson(res, 200, {
        ok: true,
        eligible: planMeta.eligible && planMeta.priceInr > 49,
        plan,
        priceInr: planMeta.priceInr,
        status: 'active',
        expiresAt: exp
      }, { 'Set-Cookie': [subCookie, clearOrderCookie] });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  if (urlPath === '/api/subscription/logout' && req.method === 'POST') {
    sendJson(res, 200, { ok: true }, {
      'Set-Cookie': [
        `${SUB_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
        `${ORDER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
      ]
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  // Digital Asset Links for Google Play Store / Trusted Web Activity verification
  if (urlPath === '/.well-known/assetlinks.json') {
    const assetLinksPath = path.join(__dirname, '.well-known', 'assetlinks.json');
    let list = [];
    try { list = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8')); } catch (_) {}
    const extraFp = (process.env.PLAY_APP_SIGNING_SHA256 || '').trim();
    if (extraFp && list[0] && list[0].target && Array.isArray(list[0].target.sha256_cert_fingerprints)) {
      extraFp.split(',').map(s => s.trim()).filter(Boolean).forEach(fp => {
        if (!list[0].target.sha256_cert_fingerprints.includes(fp)) {
          list[0].target.sha256_cert_fingerprints.push(fp);
        }
      });
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : JSON.stringify(list, null, 2));
    return;
  }

  // PWA Web App Manifest
  if (urlPath === '/manifest.webmanifest') {
    const mf = path.join(__dirname, 'manifest.webmanifest');
    if (fs.existsSync(mf)) {
      res.writeHead(200, {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(mf));
      return;
    }
  }

  // Service Worker (always revalidate so updates propagate promptly)
  if (urlPath === '/sw.js') {
    const sw = path.join(__dirname, 'sw.js');
    if (fs.existsSync(sw)) {
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Service-Worker-Allowed': '/',
        'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(sw));
      return;
    }
  }

  // PWA Icons (strictly allowlisted filenames only)
  if (urlPath.startsWith('/icons/')) {
    const allowedIcons = new Set(['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']);
    const fname = path.basename(urlPath);
    if (allowedIcons.has(fname)) {
      const iconPath = path.join(__dirname, 'icons', fname);
      if (fs.existsSync(iconPath)) {
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Cache-Control': 'public, max-age=86400',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(iconPath));
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  // Privacy Policy (required for Google Play Console listing)
  if (urlPath === '/privacy' || urlPath === '/privacy/') {
    const pp = path.join(__dirname, 'privacy.html');
    if (fs.existsSync(pp)) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(req.method === 'HEAD' ? undefined : fs.readFileSync(pp));
      return;
    }
  }

  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(indexHtml);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`AY Music Visualizer listening on http://0.0.0.0:${PORT}`);
});
