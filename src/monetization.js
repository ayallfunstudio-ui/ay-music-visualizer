/* =========================================================
   AY MUSIC VISUALIZER — MONETIZATION, OPTIONAL SIGN-IN,
   GOOGLE SHEET ("EXCEL") LOGGER, PRICING, FEEDBACK & ADS
   Mirrors AY Audio Studio's MONETIZATION_CONFIG pattern.
   Zero passwords and zero user media files are ever stored.
   ========================================================= */
const MONETIZATION_CONFIG = {
  ADSENSE_ENABLED: false,                     // Set true after AdSense approval
  ADSENSE_CLIENT_ID: 'ca-pub-XXXXXXXXXXXXXXXX',
  ADSENSE_SLOT_FOOTER: '2222222222',
  RAZORPAY_KEY_ID: 'rzp_test_XXXXXXXXXXXX',   // Replace with live Razorpay key
  SITE_DOMAIN: 'www.ayallfunstudio.in',        // Live custom domain
  YOUTUBE_CHANNEL_URL: 'https://www.youtube.com/@ayallfunstudio',
  PROMO_CODE: 'AY15',
  GOOGLE_SHEET_WEBAPP_URL: '',                // Paste Google Apps Script Web App URL to log users to Google Sheets / Excel
  SUBSCRIPTION_API_URL: '',                   // Optional override; defaults to same-origin /api/subscription/status
  FEEDBACK_EMAIL: 'ayallfunstudio@gmail.com',
  // Live Firebase Auth config (online-atom-53zd3 — public client SDK config)
  FIREBASE_CONFIG: {
    apiKey: 'AIzaSyBXNGoep_LDm_WrqBV_67-6MQipM2cs_dE',
    authDomain: 'online-atom-53zd3.firebaseapp.com',
    projectId: 'online-atom-53zd3',
    storageBucket: 'online-atom-53zd3.firebasestorage.app',
    messagingSenderId: '192355054956',
    appId: '1:192355054956:web:e82750060b0e12e32d6f49'
  }
};
window.MONETIZATION_CONFIG = MONETIZATION_CONFIG;

(() => {
  const $ = id => document.getElementById(id);
  const AUTH_KEY = 'ay_auth_user';
  const PLAN_KEY = 'ay_user_plan';
  const PROMO_KEY = 'ay_yt_promo';
  const LOG_KEY = 'ay_mv_users_log_v1';

  let currentUser = null;
  let userPlan = 'free';
  let ytPromoApplied = false;
  let fbRating = 5;

  // STRICT SERVER-VERIFIED PRO STATE (NEVER unlocked by localStorage!)
  // Only active paid subscriptions priced strictly ABOVE ₹49 qualify.
  let proState = Object.freeze({
    eligible: false,
    isAdmin: false,
    plan: 'free',
    priceInr: 0,
    status: 'checking',
    expiresAt: null,
    reason: 'checking_backend'
  });

  const apiBase = () => (MONETIZATION_CONFIG.SUBSCRIPTION_API_URL || '').replace(/\/+$/, '');

  async function refreshProStatus() {
    const url = `${apiBase()}/api/subscription/status`;
    try {
      const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const price = Number(data.priceInr || 0);
      const isAdmin = Boolean(data.isAdmin === true && data.status === 'active');
      const hasPrivate = Boolean(isAdmin && data.privateAccess === true);
      const isOk = Boolean(isAdmin || (data.eligible === true && data.status === 'active' && price > 49));
      proState = Object.freeze({
        eligible: isOk,
        isAdmin,
        privateAccess: hasPrivate,
        plan: String(data.plan || 'free'),
        priceInr: price,
        status: String(data.status || 'none'),
        expiresAt: data.expiresAt || null,
        reason: String(data.reason || (isOk ? 'ok' : 'ineligible'))
      });
      if (isOk) {
        userPlan = isAdmin ? 'admin' : proState.plan;
      } else if (proState.status === 'expired' || proState.status === 'cancelled' || proState.status === 'failed' || proState.status === 'invalid') {
        userPlan = 'free';
      }
    } catch (_) {
      // Fail-closed: if backend cannot be reached or static host has no API, keep NEW PRESETS locked!
      proState = Object.freeze({
        eligible: false,
        isAdmin: false,
        privateAccess: false,
        plan: 'free',
        priceInr: 0,
        status: 'unverified',
        expiresAt: null,
        reason: 'backend_unavailable'
      });
    }
    try {
      if (typeof window.AY_ON_PRO_CHANGE === 'function') window.AY_ON_PRO_CHANGE(proState);
      if (typeof window.AY_SYNC_PRIVATE_SLOT === 'function') window.AY_SYNC_PRIVATE_SLOT(Boolean(proState.privateAccess));
    } catch (_) {}
    syncAuthUI();
    syncPricingUI();
    return proState;
  }

  async function authorizeExportOnBackend(isProPreset) {
    if (!isProPreset) return { authorized: true, freePreset: true };
    try {
      const res = await fetch(`${apiBase()}/api/export/authorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ isProPreset: true })
      });
      const data = await res.json().catch(() => ({}));
      const ok = Boolean(res.ok && data.authorized === true && data.eligible === true && Number(data.priceInr || 0) > 49);
      if (!ok) {
        proState = Object.freeze({
          eligible: false,
          isAdmin: false,
          privateAccess: false,
          plan: String(data.plan || 'free'),
          priceInr: Number(data.priceInr || 0),
          status: String(data.status || 'denied'),
          expiresAt: data.expiresAt || null,
          reason: String(data.reason || 'unauthorized')
        });
        if (typeof window.AY_ON_PRO_CHANGE === 'function') window.AY_ON_PRO_CHANGE(proState);
        if (typeof window.AY_SYNC_PRIVATE_SLOT === 'function') window.AY_SYNC_PRIVATE_SLOT(false);
      }
      return { authorized: ok, status: proState };
    } catch (_) {
      return { authorized: false, status: proState };
    }
  }

  async function authorizePrivateExportOnBackend(presetId) {
    try {
      const res = await fetch(`${apiBase()}/api/export/authorize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        cache: 'no-store',
        body: JSON.stringify({ isPrivatePreset: true, presetId: String(presetId || '') })
      });
      const data = await res.json().catch(() => ({}));
      const ok = Boolean(res.ok && data.authorized === true && data.privateAccess === true);
      if (!ok && typeof window.AY_SYNC_PRIVATE_SLOT === 'function') {
        window.AY_SYNC_PRIVATE_SLOT(false);
      }
      return { authorized: ok, error: data.error || (ok ? '' : 'Access denied') };
    } catch (_) {
      return { authorized: false, error: 'Access denied' };
    }
  }

  function openUpgradeForPreset(presetName) {
    const note = $('upgradePresetNotice');
    if (note) {
      note.hidden = !presetName;
      note.textContent = presetName
        ? `🔒 "${presetName}" and all 19 NEW PRESETS require an active Pro subscription priced above ₹49 (Creator ₹99/mo or Pro 6-Month ₹399).`
        : '';
    }
    syncPricingUI();
    openModal('pricingModal');
  }

  // Expose frozen read-only subscription gate API
  window.AY_PRO_AUTH = Object.freeze({
    isEligible: () => proState.eligible === true && proState.status === 'active' && proState.priceInr > 49,
    getStatus: () => ({ ...proState }),
    refreshStatus: refreshProStatus,
    authorizeExport: authorizeExportOnBackend,
    authorizePrivateExport: authorizePrivateExportOnBackend,
    openUpgradeForPreset
  });

  try {
    userPlan = localStorage.getItem(PLAN_KEY) || 'free';
    ytPromoApplied = localStorage.getItem(PROMO_KEY) === '1';
    const rawUser = localStorage.getItem(AUTH_KEY);
    if (rawUser) currentUser = JSON.parse(rawUser);
  } catch (_) {}

  function isFirebaseConfigured() {
    const c = MONETIZATION_CONFIG.FIREBASE_CONFIG || {};
    return Boolean(c.apiKey && c.authDomain && c.projectId);
  }

  function showAppMsg(text, isErr = false) {
    const el = $('message');
    if (el) {
      el.textContent = text;
      el.classList.toggle('error', !!isErr);
    }
    const toast = $('ayToast');
    if (toast) {
      toast.textContent = text;
      toast.classList.toggle('is-err', !!isErr);
      toast.hidden = false;
      clearTimeout(toast._t);
      toast._t = setTimeout(() => { toast.hidden = true; }, 3200);
    }
  }

  // --- Google Sheet ("Excel") Logger + Local CSV Export ---
  function readLocalLog() {
    try {
      const arr = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveLocalLog(arr) {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(arr.slice(-500)));
    } catch (_) {}
  }

  async function logEventToSheet(eventName, extra = {}) {
    const payload = {
      app: 'AY Music Visualizer',
      event: eventName,
      timestamp: new Date().toISOString(),
      name: (extra.name !== undefined ? extra.name : (currentUser?.name || '')),
      email: (extra.email !== undefined ? extra.email : (currentUser?.email || '')),
      provider: (extra.provider !== undefined ? extra.provider : (currentUser?.provider || '')),
      plan: extra.plan || userPlan || 'free',
      detail: extra.detail || '',
      rating: extra.rating || '',
      category: extra.category || '',
      userAgent: (navigator.userAgent || '').slice(0, 180)
    };

    const q = readLocalLog();
    q.push(payload);
    saveLocalLog(q);

    const endpoint = (MONETIZATION_CONFIG.GOOGLE_SHEET_WEBAPP_URL || '').trim();
    if (endpoint) {
      try {
        await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          mode: 'no-cors',
          body: JSON.stringify(payload)
        });
      } catch (_) {}
    }
    return payload;
  }
  window.AY_CLOUD_LOG = logEventToSheet;

  function csvCell(val) {
    const s = String(val ?? '');
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadUsersCsv() {
    const rows = readLocalLog();
    if (!rows.length) {
      showAppMsg('No user or event records saved yet on this device.');
      return;
    }
    const headers = ['Timestamp', 'Event', 'Name', 'Email', 'Provider', 'Plan', 'Category', 'Rating', 'Detail', 'App'];
    const lines = [headers.join(',')];
    rows.forEach(r => {
      lines.push([
        r.timestamp, r.event, r.name, r.email, r.provider, r.plan, r.category, r.rating, r.detail, r.app
      ].map(csvCell).join(','));
    });
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'AY-Music-Visualizer-Users.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    showAppMsg(`Downloaded ${rows.length} record(s) as Excel-compatible CSV.`);
  }

  // --- AdSense Slot Management ---
  function syncAdsUI() {
    const slot = $('adSlotFooter');
    const txt = $('adSlotFooterText');
    if (!slot) return;
    const isAdFree = Boolean((proState && proState.isAdmin) || userPlan === 'admin' || userPlan === 'mini' || userPlan === 'creator' || userPlan === 'pro6m');
    if (isAdFree) {
      slot.hidden = true;
      return;
    }
    slot.hidden = false;
    const cfg = MONETIZATION_CONFIG;
    if (cfg.ADSENSE_ENABLED && cfg.ADSENSE_CLIENT_ID && !cfg.ADSENSE_CLIENT_ID.includes('XXXX')) {
      if (!slot.dataset.adsLoaded) {
        slot.dataset.adsLoaded = '1';
        if (txt) txt.hidden = true;
        const ins = document.createElement('ins');
        ins.className = 'adsbygoogle';
        ins.style.display = 'block';
        ins.dataset.adClient = cfg.ADSENSE_CLIENT_ID;
        ins.dataset.adSlot = cfg.ADSENSE_SLOT_FOOTER || '';
        ins.dataset.adFormat = 'auto';
        ins.dataset.fullWidthResponsive = 'true';
        slot.appendChild(ins);
        const sc = document.createElement('script');
        sc.async = true;
        sc.crossOrigin = 'anonymous';
        sc.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(cfg.ADSENSE_CLIENT_ID)}`;
        document.head.appendChild(sc);
        try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
      }
    } else if (txt) {
      txt.hidden = false;
      txt.textContent = 'Ad Space · Activate AdSense in MONETIZATION_CONFIG';
    }
  }

  function maskEmail(email) {
    const s = String(email || '').trim();
    const at = s.indexOf('@');
    if (at <= 0) return s ? '***' : '';
    const local = s.slice(0, at);
    const domain = s.slice(at);
    const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    return `${visible}***${domain}`;
  }

  function closeProfileMenu() {
    const dd = $('profileMenuDropdown');
    const btn = $('profileMenuBtn');
    if (dd) dd.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  // --- Privacy-focused Header Profile Dropdown ---
  function syncAuthUI() {
    const proBtn = $('openPricingBtn');
    const wrap = $('profileWrap');
    const avInit = $('profileAvatarInitial');
    const pmAv = $('pmAvatarCircle');
    const pmName = $('pmUserName');
    const accEmail = $('accEmailText');
    const accAdmin = $('accAdminPill');
    const accCsv = $('accCsvBtn');

    const isAdmin = Boolean(proState && proState.isAdmin);
    if (proBtn) {
      proBtn.classList.remove('is-admin');
      proBtn.textContent = (userPlan && userPlan !== 'free' && userPlan !== 'admin')
        ? `★ ${userPlan.toUpperCase()}`
        : 'Go Pro';
    }
    if (currentUser && currentUser.email && currentUser.provider === 'google') {
      const displayName = isAdmin ? 'Admin User' : (currentUser.name || 'Member');
      const initial = String(displayName || currentUser.email).trim().charAt(0).toUpperCase() || 'U';
      if (wrap) wrap.hidden = false;
      if (avInit) avInit.textContent = initial;
      if (pmAv) pmAv.textContent = initial;
      if (pmName) pmName.textContent = displayName;
      if (accEmail) accEmail.textContent = maskEmail(currentUser.email);
      if (accAdmin) accAdmin.hidden = !isAdmin;
      if (accCsv) accCsv.hidden = !isAdmin;
    } else {
      closeProfileMenu();
      if (wrap) wrap.hidden = true;
      if (accAdmin) accAdmin.hidden = true;
      if (accCsv) accCsv.hidden = true;
    }
    syncAdsUI();
  }

  if ($('profileMenuBtn')) {
    $('profileMenuBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      const dd = $('profileMenuDropdown');
      if (!dd) return;
      const open = dd.hidden;
      dd.hidden = !open;
      $('profileMenuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  document.addEventListener('click', (e) => {
    const wrap = $('profileWrap');
    if (wrap && !wrap.contains(e.target)) closeProfileMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProfileMenu();
  });

  let _introDone = (() => {
    const sp = document.getElementById('ayIntro');
    return !sp || sp.hidden;
  })();

  function applyAuthGateState() {
    const signedIn = Boolean(currentUser && currentUser.email && currentUser.provider === 'google');
    const modal = $('authModal');
    if (signedIn) {
      const wasLocked = document.body.classList.contains('auth-locked');
      document.body.classList.remove('auth-locked');
      if (modal) modal.hidden = true;
      if (wasLocked) {
        try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); }
      }
    } else {
      document.body.classList.add('auth-locked');
      if (modal) modal.hidden = !_introDone;
    }
  }

  window.AY_ON_INTRO_DONE = () => {
    _introDone = true;
    applyAuthGateState();
  };

  function completeSignIn(userObj) {
    currentUser = {
      name: String(userObj.name || '').trim(),
      email: String(userObj.email || '').trim().toLowerCase(),
      provider: 'google'
    };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(currentUser)); } catch (_) {}
    logEventToSheet('sign_in', {
      name: currentUser.name,
      email: currentUser.email,
      provider: 'google',
      detail: 'firebase'
    });
    syncAuthUI();
    applyAuthGateState();
    showAppMsg(`Signed in as ${currentUser.email}`);
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.hidden = false;
  }
  function closeModal(id) {
    if (id === 'authModal' && (!currentUser || !currentUser.email || currentUser.provider !== 'google')) return;
    const el = $(id);
    if (el) el.hidden = true;
  }

  if ($('accCsvBtn')) $('accCsvBtn').onclick = () => downloadUsersCsv();
  if ($('signOutBtn')) {
    $('signOutBtn').onclick = async () => {
      try { if (typeof window.AY_SYNC_PRIVATE_SLOT === 'function') window.AY_SYNC_PRIVATE_SLOT(false); } catch (_) {}
      currentUser = null;
      userPlan = 'free';
      try { localStorage.removeItem(AUTH_KEY); } catch (_) {}
      try { localStorage.removeItem(PLAN_KEY); } catch (_) {}
      try {
        if (window.firebase && window.firebase.auth && window.firebase.apps && window.firebase.apps.length && window.firebase.auth().currentUser) {
          await window.firebase.auth().signOut();
        }
      } catch (_) {}
      try { await fetch(`${apiBase()}/api/subscription/logout`, { method: 'POST', credentials: 'same-origin' }); } catch (_) {}
      await refreshProStatus();
      syncAuthUI();
      _introDone = true;
      applyAuthGateState();
      showAppMsg('Signed out — sign in with Google to continue.');
    };
  }

  let _fbLoadPromise = null;
  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded === '1') { resolve(); return; }
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load ' + src)), { once: true });
        return;
      }
      const sc = document.createElement('script');
      sc.src = src;
      sc.async = true;
      sc.onload = () => { sc.dataset.loaded = '1'; resolve(); };
      sc.onerror = () => reject(new Error('Failed to load ' + src));
      document.head.appendChild(sc);
    });
  }
  async function ensureFirebaseAuth() {
    if (!isFirebaseConfigured()) throw new Error('Firebase Auth is not configured.');
    if (!_fbLoadPromise) {
      _fbLoadPromise = (async () => {
        await loadScriptOnce('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
        await loadScriptOnce('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js');
        if (!window.firebase.apps || !window.firebase.apps.length) {
          window.firebase.initializeApp(MONETIZATION_CONFIG.FIREBASE_CONFIG);
        }
        return window.firebase.auth();
      })().catch(err => {
        _fbLoadPromise = null;
        throw err;
      });
    }
    return _fbLoadPromise;
  }

  async function syncFirebaseAdminSession(fbUser) {
    if (!fbUser || typeof fbUser.getIdToken !== 'function') return;
    try {
      const idToken = await fbUser.getIdToken(true);
      await fetch(`${apiBase()}/api/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ idToken })
      });
    } catch (_) {}
    await refreshProStatus();
  }

  // Complete Google Sign-In if returning from mobile redirect flow,
  // or auto-verify existing Google session on reload so Admin badge & Pro presets unlock immediately!
  try {
    if (isFirebaseConfigured()) {
      const hadRedirect = sessionStorage.getItem('ay_fb_redirect') === '1';
      if (hadRedirect) {
        sessionStorage.removeItem('ay_fb_redirect');
        ensureFirebaseAuth()
          .then(auth => auth.getRedirectResult())
          .then(async res => {
            const u = res && res.user;
            if (u && u.email) {
              completeSignIn({ name: u.displayName || u.email.split('@')[0], email: u.email, provider: 'google' });
              await syncFirebaseAdminSession(u);
            }
          })
          .catch(() => {});
      } else if (currentUser && currentUser.provider === 'google') {
        ensureFirebaseAuth()
          .then(auth => {
            const unsub = auth.onAuthStateChanged(async u => {
              try { unsub(); } catch (_) {}
              if (u && u.email && !proState.isAdmin) {
                await syncFirebaseAdminSession(u);
              }
            });
          })
          .catch(() => {});
      }
    }
  } catch (_) {}

  if ($('authGoogleBtn')) {
    $('authGoogleBtn').onclick = async () => {
      if (!isFirebaseConfigured()) {
        const em = $('authEmailInput');
        if (em) em.focus();
        showAppMsg('Please enter your name & email below (Google Auth is not configured).', true);
        return;
      }
      const gBtn = $('authGoogleBtn');
      const gSpan = gBtn.querySelector('span') || gBtn;
      const oldTxt = gSpan.textContent;
      gBtn.disabled = true;
      gSpan.textContent = 'Opening Google…';
      try {
        const auth = await ensureFirebaseAuth();
        const provider = new window.firebase.auth.GoogleAuthProvider();
        // ALWAYS show Google's "Choose an account" picker so users can switch IDs after logout!
        provider.setCustomParameters({ prompt: 'select_account' });
        const cred = await auth.signInWithPopup(provider);
        const u = cred && cred.user;
        if (u && u.email) {
          completeSignIn({ name: u.displayName || u.email.split('@')[0], email: u.email, provider: 'google' });
          await syncFirebaseAdminSession(u);
          if (proState.isAdmin) {
            showAppMsg(`Welcome Admin (${u.email}) — Full Access unlocked!`);
          }
        }
      } catch (err) {
        const code = (err && err.code) || '';
        if (code === 'auth/popup-blocked') {
          try {
            sessionStorage.setItem('ay_fb_redirect', '1');
            const auth = await ensureFirebaseAuth();
            const provider = new window.firebase.auth.GoogleAuthProvider();
            provider.setCustomParameters({ prompt: 'select_account' });
            await auth.signInWithRedirect(provider);
            return;
          } catch (rErr) {
            try { sessionStorage.removeItem('ay_fb_redirect'); } catch (_) {}
            showAppMsg('Google Sign-In failed: ' + (rErr.message || rErr), true);
          }
        } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          showAppMsg('Google Sign-In cancelled.');
        } else if (code === 'auth/unauthorized-domain') {
          showAppMsg('Domain not yet authorized for Google Sign-In — wait 60 seconds and reload.', true);
        } else {
          showAppMsg('Google Sign-In failed: ' + ((err && err.message) || err), true);
        }
      } finally {
        gBtn.disabled = false;
        gSpan.textContent = oldTxt;
      }
    };
  }

  if ($('authEmailForm')) {
    $('authEmailForm').onsubmit = e => {
      e.preventDefault();
      const name = ($('authNameInput')?.value || '').trim();
      const email = ($('authEmailInput')?.value || '').trim();
      if (!email || !email.includes('@')) {
        showAppMsg('Please enter a valid email address.', true);
        return;
      }
      completeSignIn({ name: name || email.split('@')[0], email, provider: 'email' });
      $('authEmailForm').reset();
    };
  }

  // --- Pricing / Earning Modal ---
  const BASE_PRICES = { free: 0, mini: 49, creator: 99, pro6m: 399 };
  function syncPricingUI() {
    document.querySelectorAll('[data-plan-price]').forEach(el => {
      const k = el.dataset.planPrice;
      const base = BASE_PRICES[k] || 0;
      const amt = (ytPromoApplied && base > 0) ? Math.round(base * 0.85) : base;
      el.innerHTML = `&#8377;${amt}`;
    });
    const promoNote = $('ytPromoStatus');
    if (promoNote) {
      promoNote.textContent = ytPromoApplied
        ? `Coupon ${MONETIZATION_CONFIG.PROMO_CODE} applied (15% OFF active).`
        : `Subscribe to @ayallfunstudio on YouTube & get 15% OFF with code ${MONETIZATION_CONFIG.PROMO_CODE}.`;
    }
    document.querySelectorAll('[data-select-plan]').forEach(btn => {
      const k = btn.dataset.selectPlan;
      const active = k === userPlan;
      if (k === 'free') btn.textContent = active ? 'Current Free Plan' : 'Switch to Free';
      else if (k === 'mini') btn.textContent = active ? 'Active Plan' : 'Choose Mini';
      else if (k === 'creator') btn.textContent = active ? 'Active Plan' : 'Choose Creator';
      else if (k === 'pro6m') btn.textContent = active ? 'Active Plan' : 'Choose Pro Value';
      btn.disabled = active;
    });
  }

  if ($('openPricingBtn')) $('openPricingBtn').onclick = () => {
    const note = $('upgradePresetNotice');
    if (note) note.hidden = true;
    syncPricingUI();
    openModal('pricingModal');
  };
  if ($('pricingCloseBtn')) $('pricingCloseBtn').onclick = () => closeModal('pricingModal');
  if ($('pricingModal')) $('pricingModal').onclick = e => { if (e.target === $('pricingModal')) closeModal('pricingModal'); };

  if ($('ytPromoBtn')) {
    $('ytPromoBtn').onclick = () => {
      ytPromoApplied = true;
      try { localStorage.setItem(PROMO_KEY, '1'); } catch (_) {}
      try { window.open(MONETIZATION_CONFIG.YOUTUBE_CHANNEL_URL, '_blank', 'noopener'); } catch (_) {}
      syncPricingUI();
      showAppMsg(`Promo code ${MONETIZATION_CONFIG.PROMO_CODE} applied (15% OFF).`);
    };
  }

  document.querySelectorAll('[data-select-plan]').forEach(btn => {
    btn.onclick = async () => {
      const key = btn.dataset.selectPlan;
      if (key === 'free') {
        userPlan = 'free';
        try { localStorage.setItem(PLAN_KEY, userPlan); } catch (_) {}
        try { await fetch(`${apiBase()}/api/subscription/logout`, { method: 'POST', credentials: 'same-origin' }); } catch (_) {}
        await refreshProStatus();
        logEventToSheet('plan_change', { plan: userPlan, detail: 'switched_to_free' });
        syncPricingUI();
        syncAuthUI();
        showAppMsg('Switched to Free plan.');
        return;
      }
      const amt = ytPromoApplied ? Math.round((BASE_PRICES[key] || 0) * 0.85) : (BASE_PRICES[key] || 0);
      const loadRazorpaySdk = () => new Promise((resolve, reject) => {
        if (window.Razorpay) { resolve(window.Razorpay); return; }
        const sc = document.createElement('script');
        sc.src = 'https://checkout.razorpay.com/v1/checkout.js';
        sc.async = true;
        sc.onload = () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay SDK unavailable'));
        sc.onerror = () => reject(new Error('Could not load Razorpay Checkout'));
        document.head.appendChild(sc);
      });

      const oldLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Opening…';
      try {
        const cfgRes = await fetch(`${apiBase()}/api/subscription/config`, { credentials: 'same-origin', cache: 'no-store' });
        const cfg = cfgRes.ok ? await cfgRes.json() : { configured: false };
        if (!cfg.configured || !cfg.razorpayKeyId) {
          logEventToSheet('plan_preview_click', { plan: key, detail: `INR ${amt} (Razorpay keys not configured)` });
          showAppMsg(
            key === 'mini'
              ? 'Mini (₹49/mo) is ad-free only — plans priced ABOVE ₹49 (Creator ₹99/mo or Pro 6-Month ₹399) unlock the 19 NEW PRESETS. Configure Razorpay keys on the server for live checkout.'
              : 'Live Razorpay checkout is not active yet — add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET & AY_SUB_SECRET on Cloud Run to enable payments.',
            true
          );
          return;
        }

        const ordRes = await fetch(`${apiBase()}/api/subscription/create-order`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            plan: key,
            promoCode: ytPromoApplied ? (MONETIZATION_CONFIG.PROMO_CODE || 'AY15') : '',
            email: currentUser?.email || ''
          })
        });
        const ord = await ordRes.json().catch(() => ({}));
        if (!ordRes.ok || !ord.ok || !ord.order_id) {
          throw new Error(ord.error || 'Could not start payment order');
        }

        await loadRazorpaySdk();
        const rzp = new window.Razorpay({
          key: ord.key || cfg.razorpayKeyId,
          order_id: ord.order_id,
          amount: ord.amount,
          currency: ord.currency || 'INR',
          name: 'AY ALLFUN STUDIO',
          description: `AY Music Visualizer — ${key.toUpperCase()} Plan`,
          prefill: {
            name: currentUser?.name || '',
            email: currentUser?.email || ''
          },
          theme: { color: '#20d4bd' },
          handler: async (resp) => {
            try {
              const vr = await fetch(`${apiBase()}/api/subscription/verify-payment`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({
                  plan: key,
                  razorpay_order_id: resp.razorpay_order_id,
                  razorpay_payment_id: resp.razorpay_payment_id,
                  razorpay_signature: resp.razorpay_signature,
                  email: currentUser?.email || ''
                })
              });
              const data = await vr.json();
              if (!vr.ok || !data.ok) {
                throw new Error(data.error || 'Payment verification failed');
              }
              await refreshProStatus();
              logEventToSheet('plan_purchase', { plan: key, detail: `INR ${ord.chargeInr || data.priceInr || amt} verified` });
              syncPricingUI();
              syncAuthUI();
              closeModal('pricingModal');
              showAppMsg(data.eligible
                ? `${key.toUpperCase()} activated! All 19 NEW PRESETS are unlocked.`
                : `${key.toUpperCase()} activated (ad-free). Plans above ₹49 unlock the 19 NEW PRESETS.`);
            } catch (err) {
              showAppMsg('Payment verification failed: ' + (err.message || err), true);
            }
          }
        });
        rzp.on('payment.failed', (resp) => {
          const msg = (resp && resp.error && resp.error.description) || 'Payment was cancelled or failed.';
          showAppMsg(msg, true);
        });
        rzp.open();
      } catch (err) {
        showAppMsg('Checkout error: ' + (err.message || err), true);
      } finally {
        btn.disabled = false;
        btn.textContent = oldLabel;
        syncPricingUI();
      }
    };
  });

  // --- Feedback Modal ---
  function syncStars(val) {
    fbRating = Math.max(1, Math.min(5, Number(val) || 5));
    document.querySelectorAll('#fbStars .star-btn').forEach(b => {
      const active = Number(b.dataset.star) <= fbRating;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  document.querySelectorAll('#fbStars .star-btn').forEach(b => {
    b.onclick = () => syncStars(b.dataset.star);
  });
  if ($('footerFeedbackBtn')) {
    $('footerFeedbackBtn').onclick = () => {
      if ($('fbFormWrap')) $('fbFormWrap').hidden = false;
      if ($('fbDoneWrap')) $('fbDoneWrap').hidden = true;
      syncStars(fbRating);
      openModal('feedbackModal');
    };
  }
  if ($('feedbackCloseBtn')) $('feedbackCloseBtn').onclick = () => closeModal('feedbackModal');
  if ($('fbDoneCloseBtn')) $('fbDoneCloseBtn').onclick = () => closeModal('feedbackModal');
  if ($('feedbackModal')) $('feedbackModal').onclick = e => { if (e.target === $('feedbackModal')) closeModal('feedbackModal'); };

  if ($('fbSubmitBtn')) {
    $('fbSubmitBtn').onclick = async () => {
      const msg = ($('fbMessage')?.value || '').trim();
      if (!msg) {
        showAppMsg('Please write a short feedback message.', true);
        return;
      }
      const btn = $('fbSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Sending…';
      try {
        await logEventToSheet('feedback', {
          email: ($('fbContact')?.value || currentUser?.email || '').trim(),
          category: $('fbCategory')?.value || 'General',
          rating: fbRating,
          detail: msg
        });
        if ($('fbMessage')) $('fbMessage').value = '';
        if ($('fbFormWrap')) $('fbFormWrap').hidden = true;
        if ($('fbDoneWrap')) $('fbDoneWrap').hidden = false;
      } catch (_) {
        showAppMsg('Could not send feedback right now.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send Feedback';
      }
    };
  }

  // Close modals on Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      ['authModal', 'pricingModal', 'feedbackModal'].forEach(closeModal);
    }
  });

  syncAuthUI();
  applyAuthGateState();
  refreshProStatus();
})();
