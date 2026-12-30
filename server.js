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
  pro6m:   { priceInr: 399, durationDays: 180, eligible: true  }  // ₹399 > ₹49 -> UNLOCKED
});

const SUB_COOKIE = 'ay_sub_token';
const ORDER_COOKIE = 'ay_order_token';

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
    return { eligible: false, plan: 'free', priceInr: 0, status: 'unconfigured', expiresAt: null, reason: 'server_secret_not_configured' };
  }
  const token = extractToken(req);
  if (!token) {
    return { eligible: false, plan: 'free', priceInr: 0, status: 'none', expiresAt: null, reason: 'no_subscription' };
  }
  const check = verifyToken(token, secret);
  if (!check.ok) {
    return { eligible: false, plan: 'free', priceInr: 0, status: 'invalid', expiresAt: null, reason: check.reason };
  }
  const p = check.payload || {};
  const planMeta = SERVER_PLANS[p.plan] || SERVER_PLANS.free;
  const nowSec = Math.floor(Date.now() / 1000);
  if (p.status !== 'active') {
    return { eligible: false, plan: p.plan || 'free', priceInr: planMeta.priceInr, status: p.status || 'inactive', expiresAt: p.exp || null, reason: 'subscription_' + (p.status || 'inactive') };
  }
  if (!p.exp || Number(p.exp) <= nowSec) {
    return { eligible: false, plan: p.plan || 'free', priceInr: planMeta.priceInr, status: 'expired', expiresAt: p.exp || null, reason: 'subscription_expired' };
  }
  const eligible = Boolean(planMeta.eligible && planMeta.priceInr > 49);
  return {
    eligible,
    plan: p.plan || 'free',
    priceInr: planMeta.priceInr,
    status: 'active',
    expiresAt: Number(p.exp),
    reason: eligible ? 'ok' : 'plan_below_threshold'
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
      if (!planMeta || plan === 'free') {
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
      if (!planMeta || plan === 'free') {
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

  // Direct Android APK download for web visitors
  if (urlPath === '/download/ay-music-visualizer.apk') {
    const apkPath = path.join(__dirname, 'download', 'ay-music-visualizer.apk');
    if (fs.existsSync(apkPath)) {
      const stat = fs.statSync(apkPath);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': String(stat.size),
        'Content-Disposition': 'attachment; filename="AY-Music-Visualizer-v3.0.apk"',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff'
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(apkPath).pipe(res);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('APK not available yet');
    return;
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
