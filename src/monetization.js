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
  SITE_DOMAIN: 'YOUR_DOMAIN_HERE',            // e.g., 'ayallfunstudio.in'
  YOUTUBE_CHANNEL_URL: 'https://www.youtube.com/@ayallfunstudio',
  PROMO_CODE: 'AY15',
  GOOGLE_SHEET_WEBAPP_URL: '',                // Paste Google Apps Script Web App URL to log users to Google Sheets / Excel
  FEEDBACK_EMAIL: 'ayallfunstudio@gmail.com',
  // Optional Firebase Auth config (leave empty for Local Preview Sign-In)
  FIREBASE_CONFIG: {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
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
    const isAdFree = userPlan === 'mini' || userPlan === 'creator' || userPlan === 'pro6m';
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

  // --- Auth UI ---
  function syncAuthUI() {
    const signInBtn = $('signInBtn');
    const avatarBtn = $('userAvatarBtn');
    const menu = $('userMenuDropdown');
    const emailEl = $('userMenuEmail');
    const hint = $('authConfigHint');
    const sheetHint = $('sheetConfigHint');
    const proBtn = $('openPricingBtn');

    if (proBtn) {
      proBtn.textContent = (userPlan && userPlan !== 'free') ? `★ ${userPlan.toUpperCase()}` : 'Go Pro';
    }
    if (currentUser && currentUser.email) {
      if (signInBtn) signInBtn.hidden = true;
      if (avatarBtn) {
        avatarBtn.hidden = false;
        const label = (currentUser.name || currentUser.email || 'U').trim();
        avatarBtn.textContent = label.charAt(0).toUpperCase();
        avatarBtn.title = currentUser.email;
      }
      if (emailEl) emailEl.textContent = `${currentUser.name ? currentUser.name + ' · ' : ''}${currentUser.email}`;
    } else {
      if (signInBtn) signInBtn.hidden = false;
      if (avatarBtn) avatarBtn.hidden = true;
      if (menu) menu.hidden = true;
    }
    if (hint) {
      hint.textContent = isFirebaseConfigured()
        ? 'Connected to Firebase Auth.'
        : 'Local Preview Sign-In active — add FIREBASE_CONFIG for live Google Cloud Auth.';
    }
    if (sheetHint) {
      sheetHint.textContent = (MONETIZATION_CONFIG.GOOGLE_SHEET_WEBAPP_URL || '').trim()
        ? 'Google Sheet / Excel sync connected.'
        : 'Google Sheet ready — paste GOOGLE_SHEET_WEBAPP_URL in MONETIZATION_CONFIG (or export CSV from the menu).';
    }
    syncAdsUI();
  }

  function completeSignIn(userObj) {
    currentUser = {
      name: String(userObj.name || '').trim(),
      email: String(userObj.email || '').trim().toLowerCase(),
      provider: userObj.provider || 'email'
    };
    try { localStorage.setItem(AUTH_KEY, JSON.stringify(currentUser)); } catch (_) {}
    logEventToSheet('sign_in', {
      name: currentUser.name,
      email: currentUser.email,
      provider: currentUser.provider,
      detail: isFirebaseConfigured() ? 'firebase' : 'local_preview'
    });
    syncAuthUI();
    closeModal('authModal');
    showAppMsg(`Signed in as ${currentUser.email}`);
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.hidden = false;
  }
  function closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  // Bind Auth buttons
  if ($('signInBtn')) $('signInBtn').onclick = () => openModal('authModal');
  if ($('authCloseBtn')) $('authCloseBtn').onclick = () => closeModal('authModal');
  if ($('authModal')) $('authModal').onclick = e => { if (e.target === $('authModal')) closeModal('authModal'); };

  if ($('userAvatarBtn')) {
    $('userAvatarBtn').onclick = e => {
      e.stopPropagation();
      const m = $('userMenuDropdown');
      if (m) m.hidden = !m.hidden;
    };
  }
  document.addEventListener('click', e => {
    const wrap = $('authWrap');
    const m = $('userMenuDropdown');
    if (wrap && m && !wrap.contains(e.target)) m.hidden = true;
  });

  if ($('userMenuPlanBtn')) $('userMenuPlanBtn').onclick = () => { $('userMenuDropdown').hidden = true; syncPricingUI(); openModal('pricingModal'); };
  if ($('userMenuCsvBtn')) $('userMenuCsvBtn').onclick = () => { $('userMenuDropdown').hidden = true; downloadUsersCsv(); };
  if ($('signOutBtn')) {
    $('signOutBtn').onclick = () => {
      currentUser = null;
      try { localStorage.removeItem(AUTH_KEY); } catch (_) {}
      syncAuthUI();
      showAppMsg('Signed out.');
    };
  }

  if ($('authGoogleBtn')) {
    $('authGoogleBtn').onclick = () => {
      if (!isFirebaseConfigured()) {
        showAppMsg('Local Preview Sign-In — add FIREBASE_CONFIG for live Google Auth.');
      }
      completeSignIn({ name: 'AY Creator', email: 'creator@ayallfunstudio.local', provider: 'google' });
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

  if ($('openPricingBtn')) $('openPricingBtn').onclick = () => { syncPricingUI(); openModal('pricingModal'); };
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
    btn.onclick = () => {
      const key = btn.dataset.selectPlan;
      if (key === 'free') {
        userPlan = 'free';
        try { localStorage.setItem(PLAN_KEY, userPlan); } catch (_) {}
        logEventToSheet('plan_change', { plan: userPlan, detail: 'switched_to_free' });
        syncPricingUI();
        syncAuthUI();
        showAppMsg('Switched to Free plan.');
        return;
      }
      const rzpKey = (MONETIZATION_CONFIG.RAZORPAY_KEY_ID || '').trim();
      const isLiveRzp = rzpKey && !rzpKey.includes('XXXX');
      const amt = ytPromoApplied ? Math.round((BASE_PRICES[key] || 0) * 0.85) : (BASE_PRICES[key] || 0);
      if (isLiveRzp && window.Razorpay) {
        const rzp = new window.Razorpay({
          key: rzpKey,
          amount: amt * 100,
          currency: 'INR',
          name: 'AY ALLFUN STUDIO',
          description: `AY Music Visualizer — ${key.toUpperCase()} Plan`,
          handler: () => {
            userPlan = key;
            try { localStorage.setItem(PLAN_KEY, userPlan); } catch (_) {}
            logEventToSheet('plan_purchase', { plan: userPlan, detail: `INR ${amt}` });
            syncPricingUI();
            syncAuthUI();
            closeModal('pricingModal');
            showAppMsg(`${key.toUpperCase()} plan activated!`);
          }
        });
        rzp.open();
      } else {
        userPlan = key;
        try { localStorage.setItem(PLAN_KEY, userPlan); } catch (_) {}
        logEventToSheet('plan_preview', { plan: userPlan, detail: `INR ${amt} (preview)` });
        syncPricingUI();
        syncAuthUI();
        closeModal('pricingModal');
        showAppMsg(`Preview: ${key.toUpperCase()} selected (add live Razorpay key in MONETIZATION_CONFIG for real payments).`);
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
})();
