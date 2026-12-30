/* AY Music Visualizer — PWA Install Prompt & Android APK Download Bar (v3.0) */
(() => {
  const bar = document.getElementById('installAppBar');
  const installBtn = document.getElementById('pwaInstallBtn');
  const apkBtn = document.getElementById('downloadApkBtn');
  const dismissBtn = document.getElementById('dismissInstallBar');
  const hintEl = document.getElementById('installAppHint');

  const isStandalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true ||
    (document.referrer && document.referrer.startsWith('android-app://'));

  // Register Service Worker on HTTPS / localhost for real Android Chrome installability
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }

  // Hide install bar when already inside the installed Android app / TWA
  if (!bar || isStandalone) {
    if (bar) bar.hidden = true;
    return;
  }

  const DISMISS_KEY = 'ay_mv_install_bar_dismissed_v1';
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(DISMISS_KEY) === '1'; } catch (_) {}
  if (!dismissed) bar.hidden = false;

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (!dismissed) bar.hidden = false;
    if (installBtn) {
      installBtn.hidden = false;
      installBtn.textContent = '📲 Install App';
    }
    if (hintEl) hintEl.textContent = 'Install as a full-screen app or download the Android APK directly.';
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (bar) bar.hidden = true;
    const msg = document.getElementById('message');
    if (msg) {
      msg.classList.remove('error');
      msg.textContent = 'AY Music Visualizer installed! Open it anytime from your home screen.';
    }
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        try { await deferredPrompt.userChoice; } catch (_) {}
        deferredPrompt = null;
        return;
      }
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      if (hintEl) {
        hintEl.textContent = isIOS
          ? 'On iPhone/iPad Safari: tap Share → Add to Home Screen.'
          : 'In Chrome menu (⋮), tap "Install app" or use "Download APK" for Android.';
      }
    });
  }

  if (apkBtn) {
    apkBtn.addEventListener('click', () => {
      if (hintEl) hintEl.textContent = 'Downloading AY Music Visualizer APK… Open it after download to install.';
    });
  }

  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      bar.hidden = true;
      try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch (_) {}
    });
  }
})();
