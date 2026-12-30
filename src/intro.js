/* =========================================================
   EXACT AY AUDIO STUDIO SPLASH INTRO
   Matches https://ay-audio-studio-192355054956.asia-east1.run.app
   Smooth 3s centered logo -> FLIP GPU glide into top-left header slot
   ========================================================= */
(() => {
  const splash = document.getElementById('ayIntro');
  const logo = document.getElementById('ayIntroLogo');
  const headerLogo = document.querySelector('.brand .ay');
  const replayBtn = document.getElementById('replayIntro');
  if (!splash || !logo) return;

  const reduceMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let _splashDone = false;
  let _splashTimer = null;
  let _hideTimer = null;

  function getHeaderSlotRect() {
    if (headerLogo) {
      const r = headerLogo.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return r;
    }
    return { left: 26, top: 20, width: 52, height: 52 };
  }

  function positionLogoAtCenter() {
    const target = getHeaderSlotRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Match AY Audio Studio center sizing
    const targetSize = Math.min(280, vw * 0.64, vh * 0.42);
    const scale = Math.max(1.8, targetSize / target.width);
    const dx = (vw / 2) - (target.left + target.width / 2);
    const dy = (vh / 2) - (target.top + target.height / 2);

    logo.style.left = `${target.left}px`;
    logo.style.top = `${target.top}px`;
    logo.style.width = `${target.width}px`;
    logo.style.height = `${target.height}px`;
    logo.classList.remove('is-animating');
    logo.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
    logo.style.opacity = '1';
  }

  function onSplashResize() {
    if (!_splashDone) positionLogoAtCenter();
  }

  function finishIntro(immediate = false) {
    if (_splashDone) return;
    _splashDone = true;
    clearTimeout(_splashTimer);
    clearTimeout(_hideTimer);
    window.removeEventListener('resize', onSplashResize);

    if (immediate) {
      logo.classList.remove('is-animating');
      logo.style.transform = 'translate3d(0, 0, 0) scale(1)';
      splash.classList.remove('is-splash', 'is-closing');
      splash.hidden = true;
      document.body.classList.remove('intro-lock');
      if (typeof window.AY_ON_INTRO_DONE === 'function') window.AY_ON_INTRO_DONE();
      return;
    }

    // Force layout before starting GPU FLIP transition from center -> top-left header logo
    void logo.offsetWidth;
    logo.classList.add('is-animating');
    splash.classList.remove('is-splash');
    splash.classList.add('is-closing');
    document.body.classList.remove('intro-lock');
    if (typeof window.AY_ON_INTRO_DONE === 'function') window.AY_ON_INTRO_DONE();
    requestAnimationFrame(() => {
      logo.style.transform = 'translate3d(0, 0, 0) scale(1)';
    });

    _hideTimer = setTimeout(() => {
      splash.hidden = true;
      splash.classList.remove('is-closing');
    }, 900);
  }

  function playIntro() {
    clearTimeout(_splashTimer);
    clearTimeout(_hideTimer);
    window.removeEventListener('resize', onSplashResize);

    if (reduceMotion()) {
      finishIntro(true);
      return;
    }

    _splashDone = false;
    splash.hidden = false;
    splash.classList.remove('is-closing');
    splash.classList.add('is-splash');
    document.body.classList.add('intro-lock');
    positionLogoAtCenter();

    window.addEventListener('resize', onSplashResize, { passive: true });
    _splashTimer = setTimeout(() => finishIntro(false), 3000);
  }

  // Allow user to tap anywhere on splash to skip smoothly into the app
  splash.addEventListener('click', () => {
    if (!_splashDone) finishIntro(false);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !_splashDone && !splash.hidden) {
      finishIntro(false);
    }
  });

  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'instant' });
      requestAnimationFrame(playIntro);
    });
  }

  window.__AY_INTRO__ = { play: playIntro, skip: (imm = true) => finishIntro(imm) };
  playIntro();
})();
