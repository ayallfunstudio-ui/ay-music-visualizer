/* AY Music Visualizer — PWA Install Prompt (v3.0) */
(() => {
  const bar = document.getElementById('installAppBar');
  const installBtn = document.getElementById('pwaInstallBtn');
  const dismissBtn = document.getElementById('dismissInstallBar');
  const hintEl = document.getElementById('installAppHint');

  const isStandalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true ||
    (document.referrer && document.referrer.startsWith('android-app://'));

  // Register Service Worker on HTTPS / localhost for real Android Chrome installability
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).then((reg) => {
        try { reg.update(); } catch (_) {}
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) { try { reg.update(); } catch (_) {} }
        });
      }).catch(() => {});
    });
  }

  // Hide install bar when already running inside the installed app / standalone PWA
  if (!bar || isStandalone) {
    if (bar) bar.hidden = true;
    return;
  }

  const DISMISS_KEY = 'ay_mv_install_bar_dismissed_v2';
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
    if (hintEl) hintEl.textContent = 'Install as a full-screen app right from Chrome — instant updates, zero warnings.';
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
          : 'In Chrome menu (⋮), tap "Install app" or "Add to Home screen".';
      }
    });
  }

  if (dismissBtn) {
    dismissBtn.addEventListener('click', () => {
      bar.hidden = true;
      try { sessionStorage.setItem(DISMISS_KEY, '1'); } catch (_) {}
    });
  }
})();
