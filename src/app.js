/* =========================================================
   AY MUSIC VISUALIZER — MAIN APP CONTROLLER
   Unified renderer for Live Preview & Offline WebCodecs Export
   ========================================================= */
(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const audio = $('audio');

  // Strict state object keeping original 4 defaults unchanged:
  // react=75, size=48, sens=100, glow=45
  const state = {
    style: 'NCS Circle',
    duration: 0, // 0 = full song auto
    ratio: '16:9',
    bg: null,
    bgRev: 0,
    cover: null,
    logo: null,
    audioFile: null,
    audioUrl: null,
    audioBuffer: null,
    isDemoAudio: false,
    lines: [],
    times: [],
    lineTimes: [],   // sparse per-line start times (null = unsynced --:--)
    lineWords: [],   // optional per-line imported word timestamps
    syncHistory: [], // undo snapshots [{lineTimes, lineWords, lyricOffset}]
    lyricEntries: [], // derived sorted [{lineIdx, text, start, end, words:[{text,start,end}], isImportedWords}]
    lyricsHasWordSync: false,
    lyricOffset: 0, // +delay lyrics (fix early/ahead), -advance lyrics (fix late)
    lyricStyle: {
      mode: 'karaoke',     // 'karaoke' | 'one' | 'neighbours'
      align: 'center',     // 'left' | 'center' | 'right'
      vpos: 'bottom',      // 'top' | 'middle' | 'bottom'
      x: 50,
      y: 77,
      font: 'bold',        // 'sans' | 'serif' | 'mono' | 'bold'
      size: 100,
      upper: false,
      pill: true,
      sungColor: '#ffb347',
      nextColor: '#effcff',
      nextOp: 55,
      glow: true,
      outline: true
    },
    c1: '#ffb347',
    c2: '#ff4d2e',
    dark: 10,
    blur: 0,
    bgMode: 'image',
    bgc1: '#071b2c',
    bgc2: '#261047',
    brightness: 100,
    saturation: 100,
    exporting: false,
    abortCtrl: null,
    lastResultUrl: null,
    lastResultFile: null,
    lastResultName: '',
    // v3.0 Pro preset & creator customization state (defaults preserved!)
    customText: {
      show: false,
      text: '',
      font: 'sans',
      size: 100,
      color: '#ffffff',
      outlineColor: '#000000',
      outlineWidth: 3,
      spacing: 1,
      opacity: 100,
      align: 'center',
      pos: 'center',
      shadow: true,
      glow: true
    },
    hpColor: '#20d4bd',
    hpGlow: '#ff9b38',
    logoOpts: {
      size: 100,
      opacity: 100,
      x: 50,
      y: 50,
      ringColor: '#20d4bd',
      glow: 45,
      rings: true
    },
    logoPreviewUrl: null,
    _activeExportProAuthorized: false,
    _activeExportPrivAuthorized: false
  };

  // --- Populate 26 existing presets (unchanged!) ---
  const presetsEl = $('presets');
  AY_PRESETS.forEach((name, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'preset' + (!i ? ' active' : '');
    b.textContent = name;
    b.dataset.preset = name;
    b.onclick = () => selectPreset(name);
    presetsEl.append(b);
  });

  // --- Populate 19 NEW PRESETS (Pro-only > ₹49) with preview thumbnails ---
  const newPresetsEl = $('newPresetsGrid');
  const proThumbCanvases = [];
  function refreshProThumbnails() {
    if (typeof drawProPresetThumbnail !== 'function') return;
    proThumbCanvases.forEach(({ canvas: tc, name }) => {
      try { drawProPresetThumbnail(tc, name, state.c1, state.c2); } catch (_) {}
    });
  }
  if (newPresetsEl && typeof AY_NEW_PRESETS !== 'undefined') {
    AY_NEW_PRESETS.forEach(item => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pro-preset-card';
      card.dataset.proPreset = item.name;
      card.setAttribute('aria-label', `${item.name} (${item.group}) — Pro preset`);

      const wrap = document.createElement('div');
      wrap.className = 'pro-thumb-wrap';
      const tc = document.createElement('canvas');
      tc.className = 'pro-thumb-canvas';
      tc.width = 240;
      tc.height = 150;
      const badge = document.createElement('span');
      badge.className = 'pro-badge';
      badge.textContent = 'PRO';
      const lock = document.createElement('span');
      lock.className = 'pro-lock-chip';
      lock.setAttribute('aria-hidden', 'true');
      lock.textContent = '🔒';
      wrap.append(tc, badge, lock);

      const meta = document.createElement('div');
      meta.className = 'pro-card-meta';
      const nm = document.createElement('span');
      nm.className = 'pro-card-name';
      nm.textContent = item.name;
      const grp = document.createElement('span');
      grp.className = 'pro-card-group';
      grp.textContent = item.group;
      meta.append(nm, grp);

      card.append(wrap, meta);
      card.onclick = () => selectPreset(item.name);
      newPresetsEl.append(card);
      proThumbCanvases.push({ canvas: tc, name: item.name });
    });
    refreshProThumbnails();
  }

  function isProUnlocked() {
    return !!(window.AY_PRO_AUTH && typeof window.AY_PRO_AUTH.isEligible === 'function' && window.AY_PRO_AUTH.isEligible());
  }

  function syncProUiState(st) {
    const unlocked = !!(st && st.eligible);
    document.querySelectorAll('.pro-preset-card').forEach(card => {
      card.classList.toggle('is-unlocked', unlocked);
    });
    const pill = $('newPresetsStatusPill');
    if (pill) {
      pill.textContent = (st && st.isAdmin)
        ? '19 PRO · UNLOCKED'
        : unlocked ? '19 PRO · UNLOCKED' : '19 PRO · > ₹49';
      pill.classList.toggle('unlocked', unlocked);
    }
    const ctBadge = $('ctProBadge');
    if (ctBadge) {
      ctBadge.textContent = unlocked ? 'PRO UNLOCKED' : 'PRO';
      ctBadge.classList.toggle('unlocked', unlocked);
    }
    const ccBadge = $('ccProBadge');
    if (ccBadge) {
      ccBadge.textContent = unlocked ? 'PRO UNLOCKED' : 'PRO';
      ccBadge.classList.toggle('unlocked', unlocked);
    }
    const ctBanner = $('ctLockBanner');
    if (ctBanner) ctBanner.hidden = unlocked;
    const ccBanner = $('ccLockBanner');
    if (ccBanner) ccBanner.hidden = unlocked;
    const ctFs = $('customTextFieldset');
    if (ctFs) ctFs.disabled = !unlocked;
    const ccFs = $('creatorControlsFieldset');
    if (ccFs) ccFs.disabled = !unlocked;

    // Never interrupt an already-running export; only revert live preview selection if expired/locked
    if (!unlocked && !state.exporting && typeof isNewProPreset === 'function' && isNewProPreset(state.style)) {
      state.style = 'NCS Circle';
      document.querySelectorAll('.preset').forEach(x => x.classList.toggle('active', x.dataset.preset === 'NCS Circle'));
      document.querySelectorAll('.pro-preset-card').forEach(x => x.classList.remove('active'));
      const lbl = $('activePresetLabel');
      if (lbl) lbl.textContent = 'NCS Circle';
      const sum = $('settingsSummary');
      if (sum) sum.textContent = 'NCS Circle';
    }
  }
  window.AY_ON_PRO_CHANGE = syncProUiState;
  syncProUiState(window.AY_PRO_AUTH ? window.AY_PRO_AUTH.getStatus() : { eligible: false });

  // Generic server-authorized dynamic slot (empty & inert unless backend grants access)
  let _privThumbUrls = [];
  let _privLoading = false;
  let _privLoaded = false;

  function clearPrivateSlot() {
    _privLoading = false;
    _privLoaded = false;
    const wrap = document.getElementById('ayPrivSlotWrap');
    if (wrap) wrap.remove();
    _privThumbUrls.forEach(u => { try { URL.revokeObjectURL(u); } catch (_) {} });
    _privThumbUrls = [];
    const hadPriv = Boolean(window.__ayPrivateRuntime && window.__ayPrivateRuntime.isPrivatePreset(state.style));
    try { delete window.__ayPrivateRuntime; } catch (_) { window.__ayPrivateRuntime = undefined; }
    if (hadPriv) {
      state.style = 'NCS Circle';
      document.querySelectorAll('.preset').forEach(x => x.classList.toggle('active', x.dataset.preset === 'NCS Circle'));
      const lbl = $('activePresetLabel');
      if (lbl) lbl.textContent = 'NCS Circle';
      const sum = $('settingsSummary');
      if (sum) sum.textContent = 'NCS Circle';
      state._forcePreviewRedraw = true;
    }
  }

  function loadPrivateScriptOnce() {
    return new Promise((resolve, reject) => {
      if (window.__ayPrivateRuntime && window.__ayPrivateRuntime.version === '2026-12-31-sync-v3') {
        return resolve(window.__ayPrivateRuntime);
      }
      try { delete window.__ayPrivateRuntime; } catch (_) { window.__ayPrivateRuntime = undefined; }
      const s = document.createElement('script');
      s.src = '/api/private-admin/runtime.js?v=3.2&t=' + Date.now();
      s.async = true;
      s.onload = () => {
        if (window.__ayPrivateRuntime) resolve(window.__ayPrivateRuntime);
        else reject(new Error('Runtime unavailable'));
      };
      s.onerror = () => reject(new Error('Access denied'));
      document.head.appendChild(s);
    });
  }

  async function syncPrivateSlot(hasAccess) {
    if (!hasAccess) {
      clearPrivateSlot();
      return;
    }
    if (_privLoaded || _privLoading) return;
    _privLoading = true;
    try {
      const apiOrigin = (location.protocol === 'http:' || location.protocol === 'https:') ? '' : null;
      if (apiOrigin === null) { _privLoading = false; return; }
      const res = await fetch('/api/private-admin/presets', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) { clearPrivateSlot(); return; }
      const data = await res.json();
      if (!data || !data.ok || !Array.isArray(data.presets) || !data.presets.length) {
        clearPrivateSlot();
        return;
      }
      const rt = await loadPrivateScriptOnce();
      rt.setRegistry(data);

      // Build UI strictly from server-returned payload
      const anchor = document.querySelector('.new-presets-head');
      if (!anchor || !anchor.parentNode) { _privLoading = false; return; }
      const existing = document.getElementById('ayPrivSlotWrap');
      if (existing) existing.remove();

      const wrap = document.createElement('div');
      wrap.id = 'ayPrivSlotWrap';
      wrap.className = 'ay-priv-wrap';

      const head = document.createElement('div');
      head.className = 'ay-priv-head';
      const title = document.createElement('div');
      title.className = 'ay-priv-title';
      const tSpan = document.createElement('span');
      tSpan.textContent = String(data.category || '');
      const pill = document.createElement('span');
      pill.className = 'ay-priv-pill';
      pill.textContent = `${data.presets.length} OWNER ONLY`;
      title.appendChild(tSpan);
      title.appendChild(pill);
      head.appendChild(title);
      wrap.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'ay-priv-grid';

      data.presets.forEach(item => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'ay-priv-card';
        card.dataset.privPreset = item.id;
        card.title = item.name;

        const thumb = document.createElement('div');
        thumb.className = 'ay-priv-thumb';
        const img = document.createElement('img');
        img.alt = item.name;
        img.loading = 'lazy';
        thumb.appendChild(img);

        const badge = document.createElement('span');
        badge.className = 'ay-priv-badge';
        badge.textContent = item.badge || 'ADMIN';
        thumb.appendChild(badge);

        const nm = document.createElement('div');
        nm.className = 'ay-priv-name';
        nm.textContent = item.name;

        card.appendChild(thumb);
        card.appendChild(nm);
        card.onclick = () => selectPreset(item.id);
        grid.appendChild(card);

        // Fetch thumbnail via authenticated same-origin request (never cached publicly)
        const tUrl = rt.getThumbUrl(item);
        if (tUrl) {
          fetch(tUrl, { credentials: 'include', cache: 'no-store' })
            .then(r => (r.ok ? r.blob() : null))
            .then(b => {
              if (!b || !document.body.contains(img)) return;
              const u = URL.createObjectURL(b);
              _privThumbUrls.push(u);
              img.src = u;
            })
            .catch(() => {});
        }
      });

      wrap.appendChild(grid);
      anchor.parentNode.insertBefore(wrap, anchor);
      _privLoaded = true;
      _privLoading = false;
      rt.preloadAll().then(() => { state._forcePreviewRedraw = true; }).catch(() => {});
    } catch (_) {
      clearPrivateSlot();
    }
  }
  window.AY_SYNC_PRIVATE_SLOT = syncPrivateSlot;
  if (window.AY_PRO_AUTH && window.AY_PRO_AUTH.getStatus().privateAccess) {
    syncPrivateSlot(true);
  }

  function selectPreset(name) {
    const isOld = AY_PRESETS.includes(name);
    const isNew = typeof isNewProPreset === 'function' && isNewProPreset(name);
    const privRt = window.__ayPrivateRuntime;
    const isPriv = Boolean(privRt && privRt.isPrivatePreset(name));
    if (!isOld && !isNew && !isPriv) return;
    if (isNew && !isProUnlocked()) {
      if (window.AY_PRO_AUTH && typeof window.AY_PRO_AUTH.openUpgradeForPreset === 'function') {
        window.AY_PRO_AUTH.openUpgradeForPreset(name);
      }
      setMsg(`${name} requires an active Pro subscription priced above ₹49.`, true);
      return;
    }
    if (isPriv && !(window.AY_PRO_AUTH && window.AY_PRO_AUTH.getStatus().privateAccess)) {
      setMsg('Access denied.', true);
      return;
    }
    state.style = name;
    document.querySelectorAll('.preset').forEach(x => x.classList.toggle('active', x.dataset.preset === name));
    document.querySelectorAll('.pro-preset-card').forEach(x => x.classList.toggle('active', x.dataset.proPreset === name));
    document.querySelectorAll('.ay-priv-card').forEach(x => x.classList.toggle('active', x.dataset.privPreset === name));
    let displayName = name;
    if (isPriv) {
      const found = privRt.getPresets().find(p => p.id === name || p.name === name);
      if (found) displayName = found.name;
      privRt.ensureLoaded(name).then(() => { state._forcePreviewRedraw = true; }).catch(() => {});
    }
    const lbl = $('activePresetLabel');
    if (lbl) lbl.textContent = displayName;
    const sum = $('settingsSummary');
    if (sum) sum.textContent = displayName;
    if (name === 'KINETIC TYPOGRAPHY' && $('customTextDetails')) {
      $('customTextDetails').open = true;
    } else if ((name === 'HEADPHONE REACTOR' || name === 'LOGO REACTOR') && $('creatorControlsDetails')) {
      $('creatorControlsDetails').open = true;
    }
    state._forcePreviewRedraw = true;
    if (isNew || isPriv) setMsg(`Active preset: ${displayName}`);
  }

  // Wire Upgrade to Pro buttons inside locked panels
  document.querySelectorAll('[data-open-pro]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (window.AY_PRO_AUTH && typeof window.AY_PRO_AUTH.openUpgradeForPreset === 'function') {
        window.AY_PRO_AUTH.openUpgradeForPreset(btn.dataset.openPro || 'PRO PRESETS');
      }
    });
  });

  // Wire compact expandable CUSTOM TEXT editor controls
  if ($('ctShow')) $('ctShow').addEventListener('change', e => { state.customText.show = !!e.target.checked; });
  if ($('ctText')) $('ctText').addEventListener('input', e => {
    state.customText.text = e.target.value;
    if (e.target.value.trim() && $('ctShow') && !$('ctShow').checked && state.style === 'KINETIC TYPOGRAPHY') {
      $('ctShow').checked = true;
      state.customText.show = true;
    }
  });
  if ($('ctFont')) $('ctFont').addEventListener('change', e => { state.customText.font = e.target.value; });
  if ($('ctSize')) $('ctSize').addEventListener('input', e => {
    state.customText.size = +e.target.value;
    if ($('ctSizeVal')) $('ctSizeVal').textContent = e.target.value + '%';
  });
  if ($('ctColor')) $('ctColor').addEventListener('input', e => { state.customText.color = e.target.value; });
  if ($('ctOutlineColor')) $('ctOutlineColor').addEventListener('input', e => { state.customText.outlineColor = e.target.value; });
  if ($('ctOutlineW')) $('ctOutlineW').addEventListener('input', e => {
    state.customText.outlineWidth = +e.target.value;
    if ($('ctOutlineWVal')) $('ctOutlineWVal').textContent = e.target.value + 'px';
  });
  if ($('ctSpacing')) $('ctSpacing').addEventListener('input', e => {
    state.customText.spacing = +e.target.value;
    if ($('ctSpacingVal')) $('ctSpacingVal').textContent = e.target.value + 'px';
  });
  if ($('ctOpacity')) $('ctOpacity').addEventListener('input', e => {
    state.customText.opacity = +e.target.value;
    if ($('ctOpacityVal')) $('ctOpacityVal').textContent = e.target.value + '%';
  });
  document.querySelectorAll('[data-ctalign]').forEach(btn => {
    btn.onclick = () => {
      state.customText.align = btn.dataset.ctalign;
      document.querySelectorAll('[data-ctalign]').forEach(x => x.classList.toggle('active', x === btn));
    };
  });
  document.querySelectorAll('[data-ctpos]').forEach(btn => {
    btn.onclick = () => {
      state.customText.pos = btn.dataset.ctpos;
      document.querySelectorAll('[data-ctpos]').forEach(x => x.classList.toggle('active', x === btn));
    };
  });
  if ($('ctShadow')) $('ctShadow').addEventListener('change', e => { state.customText.shadow = !!e.target.checked; });
  if ($('ctGlow')) $('ctGlow').addEventListener('change', e => { state.customText.glow = !!e.target.checked; });

  // Wire Headphone Reactor & Logo Reactor controls
  if ($('hpColor')) $('hpColor').addEventListener('input', e => { state.hpColor = e.target.value; });
  if ($('hpGlow')) $('hpGlow').addEventListener('input', e => { state.hpGlow = e.target.value; });
  if ($('lrSize')) $('lrSize').addEventListener('input', e => {
    state.logoOpts.size = +e.target.value;
    if ($('lrSizeVal')) $('lrSizeVal').textContent = e.target.value + '%';
  });
  if ($('lrOpacity')) $('lrOpacity').addEventListener('input', e => {
    state.logoOpts.opacity = +e.target.value;
    if ($('lrOpacityVal')) $('lrOpacityVal').textContent = e.target.value + '%';
  });
  if ($('lrX')) $('lrX').addEventListener('input', e => {
    state.logoOpts.x = +e.target.value;
    if ($('lrXVal')) $('lrXVal').textContent = e.target.value + '%';
  });
  if ($('lrY')) $('lrY').addEventListener('input', e => {
    state.logoOpts.y = +e.target.value;
    if ($('lrYVal')) $('lrYVal').textContent = e.target.value + '%';
  });
  if ($('lrRingColor')) $('lrRingColor').addEventListener('input', e => { state.logoOpts.ringColor = e.target.value; });
  if ($('lrGlow')) $('lrGlow').addEventListener('input', e => {
    state.logoOpts.glow = +e.target.value;
    if ($('lrGlowVal')) $('lrGlowVal').textContent = e.target.value + '%';
  });
  if ($('lrRings')) $('lrRings').addEventListener('change', e => { state.logoOpts.rings = !!e.target.checked; });
  if ($('lrRemoveLogo')) $('lrRemoveLogo').addEventListener('click', () => {
    if ($('removeLogo')) $('removeLogo').click();
  });

  // --- Populate 10 colour palettes ---
  const palettes = [
    ['Gold', '#ffd166', '#ff7b32'],
    ['NCS Blue', '#27d8ff', '#765bff'],
    ['Neon Pink', '#ff4da6', '#27d8ff'],
    ['Sunset', '#ffb347', '#ff3d67'],
    ['Aurora', '#3be6aa', '#22c9e8'],
    ['Violet', '#ba7cff', '#5b5cf6'],
    ['Fire', '#ffe13b', '#ff3b18'],
    ['Mono', '#ffffff', '#aab4c4'],
    ['Devotional', '#ffcf70', '#e84c20'],
    ['Ocean', '#26e0cf', '#247bff']
  ];
  palettes.forEach(([n, a, b]) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'btn';
    el.dataset.palette = n;
    el.innerHTML = `<span class="palette" style="display:block;width:68px;background:linear-gradient(90deg,${a},${b})"></span>${n}`;
    el.onclick = () => {
      state.c1 = a;
      state.c2 = b;
      state.paletteName = n;
      $('c1').value = a;
      $('c2').value = b;
      document.querySelectorAll('#palettes [data-palette]').forEach(x => x.classList.toggle('active', x === el));
      state._forcePreviewRedraw = true;
      refreshProThumbnails();
    };
    $('palettes').append(el);
  });
  // Sync initial palette active highlight against centralized state.c1/state.c2
  (function syncPaletteActiveFromState() {
    const c1Low = String(state.c1 || '').toLowerCase();
    const c2Low = String(state.c2 || '').toLowerCase();
    document.querySelectorAll('#palettes [data-palette]').forEach(btn => {
      const pal = palettes.find(p => p[0] === btn.dataset.palette);
      btn.classList.toggle('active', Boolean(pal && pal[1].toLowerCase() === c1Low && pal[2].toLowerCase() === c2Low));
    });
  })();

  // --- Tabs ---
  document.querySelectorAll('[data-tab]').forEach(b => {
    b.onclick = () => {
      document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
      document.querySelectorAll('.tabcontent').forEach(x => { x.hidden = x.id !== b.dataset.tab; });
    };
  });

  // --- Aspect Ratio (updates live preview canvas immediately!) ---
  function applyPreviewCanvasRatio() {
    const d = getExportDimensions(state.ratio, 720);
    canvas.width = d.width;
    canvas.height = d.height;
    canvas.className = 'r-' + state.ratio.replace(':', '-');
    previewBgCache.key = '';
    state._forcePreviewRedraw = true;
    refreshCapabilityBadge();
  }

  function setAspectRatio(nextRatio) {
    if (!nextRatio || !['16:9', '9:16', '1:1'].includes(nextRatio)) return;
    const prev = state.ratio;
    state.ratio = nextRatio;

    document.querySelectorAll('[data-ratio]').forEach(x => {
      x.classList.toggle('active', x.dataset.ratio === nextRatio);
    });
    if ($('ratioSelect')) $('ratioSelect').value = nextRatio;

    const px = $('posX'), py = $('posY');
    if (px && py) {
      const curX = +px.value, curY = +py.value;
      if (nextRatio === '9:16' && prev === '16:9' && curX === 72 && curY === 50) {
        px.value = 50;
        py.value = 44;
      } else if (nextRatio === '1:1' && prev === '16:9' && curX === 72 && curY === 50) {
        px.value = 50;
        py.value = 48;
      } else if (nextRatio === '16:9' && ((prev === '9:16' && curX === 50 && curY === 44) || (prev === '1:1' && curX === 50 && curY === 48))) {
        px.value = 72;
        py.value = 50;
      }
    }

    applyPreviewCanvasRatio();
    updateDuration();
    const expSum = $('exportSummary');
    if (expSum) expSum.textContent = `${state.ratio} · ${$('quality').value}p · ${$('fps').value} FPS`;
  }

  document.querySelectorAll('[data-ratio]').forEach(b => {
    b.onclick = () => setAspectRatio(b.dataset.ratio);
  });
  if ($('ratioSelect')) {
    $('ratioSelect').addEventListener('change', e => setAspectRatio(e.target.value));
  }

  // --- Duration Pills ---
  document.querySelectorAll('[data-min]').forEach(b => {
    b.onclick = () => {
      state.duration = +b.dataset.min;
      document.querySelectorAll('[data-min]').forEach(x => x.classList.toggle('active', x === b));
      updateDuration();
    };
  });

  // --- Helpers ---
  function setMsg(text, isErr = false) {
    const el = $('message');
    el.textContent = text || '';
    el.classList.toggle('error', !!isErr);
  }

  function fmt(t) {
    if (!isFinite(t) || t < 0) return '00:00';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function fmtMs(t) {
    if (!isFinite(t) || t < 0) return '00:00.0';
    const m = Math.floor(t / 60);
    const s = t % 60;
    return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
  }

  function selectedDuration() {
    const dur = state.audioBuffer ? state.audioBuffer.duration : audio.duration;
    if (!dur || !isFinite(dur)) return 0;
    const maxSec = 15 * 60; // Up to 15 minutes
    return Math.min(dur, maxSec, state.duration ? state.duration * 60 : maxSec);
  }

  function updateDuration() {
    const dur = state.audioBuffer ? state.audioBuffer.duration : audio.duration;
    const sel = selectedDuration();
    if (!dur || !isFinite(dur)) {
      $('durationHint').textContent = 'Upload a song to set the video duration automatically (up to 15 minutes).';
      return;
    }
    const fps = Math.min(30, Math.max(24, +$('fps').value || 24));
    const dims = getExportDimensions(state.ratio, +$('quality').value || 720);
    const estBr = getRecommendedVideoBitrate(dims.width, dims.height, fps, $('bitrateTier').value || 'balanced');
    const estMb = ((estBr + 128000) * sel) / 8 / 1024 / 1024;
    const cappedNote = dur > 900 ? ' (capped at 15 min max)' : '';
    $('durationHint').textContent = `Video duration: ${fmtMs(sel)}${cappedNote} (${Math.ceil(sel * fps)} frames at ${dims.width}×${dims.height}, ${fps} FPS · ~${estMb.toFixed(1)} MB est.).`;
  }

  function setUploadStatus(id, text, kind = '') {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = 'upload-status' + (kind ? ' ' + kind : '');
  }

  // Read File -> ArrayBuffer with FileReader fallback for older Android WebViews / content:// URIs
  function readFileAsArrayBuffer(file) {
    if (file && typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer().catch(() => new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error || new Error('File could not be read'));
        fr.readAsArrayBuffer(file);
      }));
    }
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error || new Error('File could not be read'));
      fr.readAsArrayBuffer(file);
    });
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error || new Error('Image could not be read'));
      fr.readAsDataURL(file);
    });
  }

  function fileImage(file, statusId, cb) {
    if (!file) return;
    setUploadStatus(statusId, `Loading ${file.name}…`);
    const finishLoad = (im, revokeUrl) => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      setUploadStatus(statusId, `✓ ${file.name} (${im.naturalWidth || im.width}×${im.naturalHeight || im.height})`, 'ok');
      cb(im);
    };
    const fallbackDataUrl = () => {
      readFileAsDataURL(file).then(dataUrl => {
        const im2 = new Image();
        im2.onload = () => finishLoad(im2, null);
        im2.onerror = () => {
          setUploadStatus(statusId, '✗ Could not load image (try JPG, PNG or WebP)', 'err');
          setMsg('Image could not be loaded. Please choose a JPG, PNG or WebP image.', true);
        };
        im2.src = dataUrl;
      }).catch(err => {
        setUploadStatus(statusId, '✗ Could not read image: ' + (err.message || err), 'err');
        setMsg('Image could not be read. If opened in an app viewer, open this file in Chrome.', true);
      });
    };
    try {
      const u = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => finishLoad(im, u);
      im.onerror = () => {
        try { URL.revokeObjectURL(u); } catch (_) {}
        fallbackDataUrl();
      };
      im.src = u;
    } catch (_) {
      fallbackDataUrl();
    }
  }

  // --- Decode uploaded audio cleanly for offline export (supports promise & callback APIs, no RAM doubling!) ---
  async function decodeAudioFile(file) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('Web Audio API is unavailable in this browser.');
    const ab = await readFileAsArrayBuffer(file);
    if (!ab || !ab.byteLength) throw new Error('Selected audio file is empty or unreadable.');
    const tmpCtx = new AC();
    try {
      return await new Promise((resolve, reject) => {
        try {
          const maybePromise = tmpCtx.decodeAudioData(ab, resolve, reject);
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(resolve, reject);
          }
        } catch (err) {
          reject(err);
        }
      });
    } finally {
      try { await tmpCtx.close(); } catch (_) {}
    }
  }

  async function loadAudioFile(file, opts = {}) {
    if (!file) return;
    if (state.audioUrl) {
      try { URL.revokeObjectURL(state.audioUrl); } catch (_) {}
      state.audioUrl = null;
    }
    state.audioFile = file;
    state.audioBuffer = null;
    state.isDemoAudio = !!opts.isDemo;
    try {
      const url = URL.createObjectURL(file);
      state.audioUrl = url;
      audio.src = url;
      audio.load();
      syncAudioVolumeFromSlider();
    } catch (_) {}

    // Reset stale manual timings when a different song is loaded (keep LRC timestamps if pasted)
    const parsedLyrics = parseLyricsInput($('lyricText').value);
    if (!parsedLyrics.hasTimestamps && (state.times.length > 0 || state.lineTimes.some(t => t !== null))) {
      state.times = [];
      state.lineTimes = state.lines.map(() => null);
      state.lineWords = state.lines.map(() => null);
      state.syncHistory = [];
      state.lyricEntries = [];
      state.lyricsHasWordSync = false;
      if (typeof setLyricOffset === 'function') setLyricOffset(0);
      if (typeof updateTimingCounters === 'function') updateTimingCounters();
      $('syncStatus').textContent = `0 of ${state.lines.length} lines synced (new song loaded — tap --:-- to sync)`;
      if (typeof renderLyricsPreviewList === 'function') renderLyricsPreviewList(-1, -1, -1);
    }

    const sizeMb = file.size ? ` · ${(file.size / 1048576).toFixed(1)} MB` : '';
    const cleanName = opts.title || (file.name || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    $('title').value = cleanName || 'Your Song Title';
    if (opts.artist) $('artist').value = opts.artist;
    state.duration = 0;
    document.querySelectorAll('[data-min]').forEach(x => x.classList.toggle('active', x.dataset.min === '0'));
    setUploadStatus('audioStatus', `Decoding ${file.name}${sizeMb}…`);
    $('exportStatus').textContent = 'Decoding audio for offline export…';
    setMsg(`Song loaded · decoding PCM buffer for "${$('title').value}"…`);

    try {
      const buf = await decodeAudioFile(file);
      // Guard against race if user switched songs while decoding
      if (state.audioFile !== file) return;
      state.audioBuffer = buf;
      updateDuration();
      $('clock').textContent = '00:00 / ' + fmt(buf.duration);
      setUploadStatus('audioStatus', `✓ ${file.name} · ${fmtMs(buf.duration)} (${buf.sampleRate} Hz, ${buf.numberOfChannels}ch)`, 'ok');
      $('exportStatus').textContent = `Ready · ${fmtMs(buf.duration)} (${buf.sampleRate} Hz, ${buf.numberOfChannels}ch)`;
      setMsg(`Song ready for offline export · ${$('title').value} (${fmtMs(buf.duration)})`);
      refreshCapabilityBadge();
    } catch (err) {
      if (state.audioFile !== file) return;
      state.audioBuffer = null;
      const errTxt = (err && err.message) ? err.message : String(err);
      setUploadStatus('audioStatus', `✗ Decode failed: ${errTxt}. Try MP3, WAV, M4A or OGG in Chrome.`, 'err');
      $('exportStatus').textContent = 'Decode failed — try MP3, WAV, M4A or OGG';
      setMsg('Audio could not be decoded for offline export: ' + errTxt, true);
    }
  }

  // Trigger buttons so tapping anywhere on Android reliably opens file picker
  document.querySelectorAll('[data-pick]').forEach(btn => {
    btn.addEventListener('click', () => {
      const inp = $(btn.dataset.pick);
      if (inp) {
        inp.value = ''; // allow selecting same file again
        inp.click();
      }
    });
  });

  $('audioFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (f) loadAudioFile(f);
  });

  // --- Demo Song Loader (no demo lyrics auto-injected) ---
  async function loadDemoSong() {
    setMsg('Generating 28-second 120 BPM demo track…');
    const wavFile = createDemoSongWav(28, 44100);
    await loadAudioFile(wavFile, {
      isDemo: true,
      title: 'AY Neon Pulse (Demo)',
      artist: 'AY Allfun Studio'
    });
    setMsg('Demo song loaded! Press Play or Export to test visualizer sync.');
  }

  if ($('loadDemoSong')) $('loadDemoSong').onclick = () => loadDemoSong();

  // --- Background / Cover / Logo upload ---
  const handleBgFile = f => fileImage(f, 'bgStatus', im => {
    state.bg = im; state.bgRev++; state.bgMode = 'image';
    previewBgCache.key = ''; exportBgCache.key = '';
    document.querySelectorAll('[data-bgmode]').forEach(x => x.classList.toggle('active', x.dataset.bgmode === 'image'));
    setMsg('Background image loaded.');
  });
  const handleCoverFile = f => fileImage(f, 'coverStatus', im => {
    state.cover = im; setMsg('Cover image loaded.');
  });
  const handleLogoFile = f => fileImage(f, 'logoStatus', im => {
    state.logo = im;
    if (state.logoPreviewUrl) {
      try { URL.revokeObjectURL(state.logoPreviewUrl); } catch (_) {}
      state.logoPreviewUrl = null;
    }
    const thumbBox = $('logoUploadThumb');
    const thumbImg = $('logoThumbImg');
    const thumbName = $('logoThumbName');
    if (thumbBox && thumbImg) {
      try {
        state.logoPreviewUrl = URL.createObjectURL(f);
        thumbImg.src = state.logoPreviewUrl;
      } catch (_) {
        thumbImg.src = im.src || '';
      }
      if (thumbName) thumbName.textContent = f.name || 'Logo ready';
      thumbBox.hidden = false;
    }
    setMsg('Logo loaded (transparency preserved).');
  });

  $('bgFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) handleBgFile(f); });
  $('coverFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) handleCoverFile(f); });
  $('logoFile').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) handleLogoFile(f); });

  // Drag & Drop support on all 4 upload boxes
  document.querySelectorAll('[data-drop]').forEach(box => {
    const kind = box.dataset.drop;
    box.addEventListener('dragover', e => { e.preventDefault(); box.classList.add('dragover'); });
    box.addEventListener('dragleave', () => box.classList.remove('dragover'));
    box.addEventListener('drop', e => {
      e.preventDefault();
      box.classList.remove('dragover');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (kind === 'audio') loadAudioFile(f);
      else if (kind === 'bg') handleBgFile(f);
      else if (kind === 'cover') handleCoverFile(f);
      else if (kind === 'logo') handleLogoFile(f);
    });
  });

  $('removeBg').onclick = () => {
    state.bg = null; state.bgRev++; $('bgFile').value = ''; state.bgMode = 'gradient';
    previewBgCache.key = ''; exportBgCache.key = '';
    document.querySelectorAll('[data-bgmode]').forEach(x => x.classList.toggle('active', x.dataset.bgmode === 'gradient'));
    setUploadStatus('bgStatus', 'Using gradient background');
    setMsg('Background image removed.');
  };
  $('removeCover').onclick = () => {
    state.cover = null; $('coverFile').value = '';
    setUploadStatus('coverStatus', 'Optional');
    setMsg('Cover image removed.');
  };
  $('removeLogo').onclick = () => {
    state.logo = null; $('logoFile').value = '';
    if (state.logoPreviewUrl) {
      try { URL.revokeObjectURL(state.logoPreviewUrl); } catch (_) {}
      state.logoPreviewUrl = null;
    }
    if ($('logoThumbImg')) $('logoThumbImg').removeAttribute('src');
    if ($('logoUploadThumb')) $('logoUploadThumb').hidden = true;
    setUploadStatus('logoStatus', 'Optional');
    setMsg('Logo removed.');
  };

  audio.onloadedmetadata = () => {
    updateDuration();
    $('clock').textContent = '00:00 / ' + fmt(audio.duration);
  };
  audio.onerror = () => {
    setMsg('Audio could not be played. Try an MP3, WAV, M4A or OGG file.', true);
  };

  // --- Live Preview Audio Graph (ONLY for playback, NEVER required for export!) ---
  function syncAudioVolumeFromSlider() {
    const volEl = $('volume');
    const pct = volEl ? Math.max(0, Math.min(100, Number(volEl.value))) : 100;
    const safePct = Number.isFinite(pct) ? pct : 100;
    audio.muted = false;
    audio.volume = safePct / 100;
    if ($('volVal')) $('volVal').textContent = Math.round(safePct) + '%';
  }

  function ensureAudioGraph() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!window._ac) {
      try {
        window._ac = new AC({ latencyHint: 'playback' });
      } catch (_) {
        window._ac = new AC();
      }
      window._source = window._ac.createMediaElementSource(audio);
      window._analyser = window._ac.createAnalyser();
      window._analyser.fftSize = 2048;
      window._analyser.smoothingTimeConstant = 0.72;
      window._freq = new Uint8Array(window._analyser.frequencyBinCount);
      window._time = new Uint8Array(window._analyser.frequencyBinCount);
      window._peaks = new Float32Array(64);
      // Direct parallel routing: full lossless stereo passthrough to speakers + read-only tap to analyser
      window._source.connect(window._ac.destination);
      window._source.connect(window._analyser);
    }
    return window._ac;
  }

  $('play').onclick = async () => {
    if (!audio.src) {
      setMsg('Please upload a song first.');
      return;
    }
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      syncAudioVolumeFromSlider();
      await ensureAudioGraph().resume();
      await audio.play();
      $('play').textContent = 'Ⅱ Pause';
      if ($('dockPlay')) $('dockPlay').textContent = 'Ⅱ Pause';
    } catch (_) {
      setMsg('Tap Play again to allow audio playback.');
    }
  };
  audio.onplay = () => {
    $('play').textContent = 'Ⅱ Pause';
    if ($('dockPlay')) $('dockPlay').textContent = 'Ⅱ Pause';
  };
  audio.onpause = () => {
    $('play').textContent = '▶ Play';
    if ($('dockPlay')) $('dockPlay').textContent = '▶ Play';
  };
  if ($('dockPlay')) $('dockPlay').onclick = () => $('play').click();
  $('stop').onclick = () => { audio.pause(); audio.currentTime = 0; };
  $('volume').oninput = () => { syncAudioVolumeFromSlider(); };
  syncAudioVolumeFromSlider();
  $('seek').oninput = e => {
    const dur = audio.duration || selectedDuration();
    if (dur) audio.currentTime = dur * e.target.value / 1000;
  };

  // --- Sliders & controls ---
  $('react').oninput = e => { $('reactVal').textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  $('size').oninput = e => { $('sizeVal').textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  $('sens').oninput = e => { $('sensVal').textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  $('glow').oninput = e => { $('glowVal').textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  $('dark').oninput = e => { $('darkVal').textContent = e.target.value + '%'; state.dark = +e.target.value; state._forcePreviewRedraw = true; };
  $('blur').oninput = e => { $('blurVal').textContent = e.target.value + 'px'; state.blur = +e.target.value; state.bgRev++; state._forcePreviewRedraw = true; };
  $('bgc1').oninput = e => { state.bgc1 = e.target.value; state.bgRev++; state._forcePreviewRedraw = true; };
  $('bgc2').oninput = e => { state.bgc2 = e.target.value; state.bgRev++; state._forcePreviewRedraw = true; };
  $('bright').oninput = e => { state.brightness = +e.target.value; $('brightVal').textContent = e.target.value + '%'; state.bgRev++; state._forcePreviewRedraw = true; };
  $('sat').oninput = e => { state.saturation = +e.target.value; $('satVal').textContent = e.target.value + '%'; state.bgRev++; state._forcePreviewRedraw = true; };
  [['bgFlicker', 'bgFlickerVal'], ['bgShake', 'bgShakeVal'], ['bgZoom', 'bgZoomVal']].forEach(([id, val]) => {
    $(id).oninput = e => { $(val).textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  });
  if ($('bgReactOn')) $('bgReactOn').addEventListener('change', () => { state._forcePreviewRedraw = true; });
  document.querySelectorAll('[data-bgmode]').forEach(b => {
    b.onclick = () => {
      state.bgMode = b.dataset.bgmode;
      state.bgRev++;
      document.querySelectorAll('[data-bgmode]').forEach(x => x.classList.toggle('active', x === b));
      state._forcePreviewRedraw = true;
    };
  });
  function syncPaletteHighlight() {
    const c1Low = String(state.c1 || '').toLowerCase();
    const c2Low = String(state.c2 || '').toLowerCase();
    let matched = '';
    document.querySelectorAll('#palettes [data-palette]').forEach(btn => {
      const pal = palettes.find(p => p[0] === btn.dataset.palette);
      const isMatch = Boolean(pal && pal[1].toLowerCase() === c1Low && pal[2].toLowerCase() === c2Low);
      btn.classList.toggle('active', isMatch);
      if (isMatch) matched = pal[0];
    });
    state.paletteName = matched || 'Custom';
  }
  $('c1').oninput = e => { state.c1 = e.target.value; syncPaletteHighlight(); state._forcePreviewRedraw = true; };
  $('c2').oninput = e => { state.c2 = e.target.value; syncPaletteHighlight(); state._forcePreviewRedraw = true; };
  if ($('posX')) $('posX').oninput = () => { state._forcePreviewRedraw = true; };
  if ($('posY')) $('posY').oninput = () => { state._forcePreviewRedraw = true; };
  if ($('showText')) $('showText').addEventListener('change', () => { state._forcePreviewRedraw = true; });
  if ($('textColor')) $('textColor').oninput = () => { state._forcePreviewRedraw = true; };
  $('textSize').oninput = e => { $('textSizeVal').textContent = e.target.value + '%'; state._forcePreviewRedraw = true; };
  if ($('showLogo')) $('showLogo').addEventListener('change', () => { state._forcePreviewRedraw = true; });
  $('quality').onchange = () => { updateDuration(); refreshCapabilityBadge(); };
  $('fps').onchange = () => { updateDuration(); refreshCapabilityBadge(); };
  $('formatPref').onchange = () => { refreshCapabilityBadge(); };
  $('bitrateTier').onchange = () => { updateDuration(); refreshCapabilityBadge(); };

  // --- Lyrics Parsing, Live Latency Compensation, Manual Front-Tap Timing & Vocal-Band Estimator ---
  function getLiveAudioLatency() {
    if (!audio || audio.paused) return 0;
    const ac = window._ac;
    if (!ac) return 0;
    const raw = (typeof ac.outputLatency === 'number' && ac.outputLatency > 0)
      ? ac.outputLatency
      : ((typeof ac.baseLatency === 'number' && ac.baseLatency > 0) ? ac.baseLatency : 0);
    return Math.min(0.45, Math.max(0, raw));
  }

  function getLivePlaybackTime() {
    if (!audio || !audio.src) return 0;
    return Math.max(0, (audio.currentTime || 0) - getLiveAudioLatency());
  }

  function ensureLineArraysLength() {
    const n = state.lines.length;
    if (state.lineTimes.length > n) state.lineTimes = state.lineTimes.slice(0, n);
    if (state.lineWords.length > n) state.lineWords = state.lineWords.slice(0, n);
    while (state.lineTimes.length < n) state.lineTimes.push(null);
    while (state.lineWords.length < n) state.lineWords.push(null);
  }

  function pushSyncHistory() {
    state.syncHistory.push({
      lineTimes: state.lineTimes.slice(),
      lineWords: state.lineWords.map(ws => Array.isArray(ws) ? ws.map(w => ({ ...w })) : null),
      lyricOffset: +(state.lyricOffset || 0).toFixed(2)
    });
    if (state.syncHistory.length > 60) state.syncHistory.shift();
  }

  function getSyncedCount() {
    let c = 0;
    for (let i = 0; i < state.lineTimes.length; i++) {
      if (state.lineTimes[i] !== null && isFinite(state.lineTimes[i])) c++;
    }
    return c;
  }

  function getFirstUnsyncedIdx() {
    for (let i = 0; i < state.lines.length; i++) {
      if (state.lineTimes[i] === null || !isFinite(state.lineTimes[i])) return i;
    }
    return -1;
  }

  function updateTimingCounters() {
    const total = state.lines.length;
    const synced = getSyncedCount();
    const cntEl = $('timingCount');
    if (cntEl) cntEl.textContent = `${synced} of ${total} lines synced`;
    updateTapButtonLabel();
  }

  function updateTapButtonLabel() {
    const btn = $('tapSync');
    if (!btn) return;
    const total = state.lines.length;
    if (!total) {
      btn.textContent = '● Tap';
      return;
    }
    const nextIdx = getFirstUnsyncedIdx();
    if (nextIdx < 0) {
      btn.textContent = '✓ All synced';
    } else {
      const nextTxt = state.lines[nextIdx];
      const short = nextTxt.length > 18 ? nextTxt.slice(0, 18) + '…' : nextTxt;
      btn.textContent = `● Tap (${nextIdx + 1}/${total}): "${short}"`;
    }
  }

  function applyLyricsFromText() {
    const parsed = parseLyricsInput($('lyricText').value);
    state.lines = parsed.entries.map(e => e.text);
    if (parsed.hasTimestamps) {
      state.lineTimes = parsed.entries.map(e => (e.start !== null && isFinite(e.start)) ? +e.start.toFixed(2) : null);
      state.lineWords = parsed.entries.map(e => (e.words && e.words.length) ? e.words.map(w => ({ ...w })) : null);
      rebuildEntriesFromLineTimes();
      const synced = getSyncedCount();
      $('syncStatus').textContent = `${synced} of ${state.lines.length} lines synced` + (state.lyricsHasWordSync ? ' · word-by-word' : ' · line-by-line');
    } else {
      ensureLineArraysLength();
      rebuildEntriesFromLineTimes();
      const synced = getSyncedCount();
      $('syncStatus').textContent = state.lines.length
        ? `${synced} of ${state.lines.length} lines synced — tap --:-- in front of any line while song plays`
        : '0 lines synced';
    }
    updateTimingCounters();
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  }

  function rebuildEntriesFromLineTimes() {
    ensureLineArraysLength();
    const dur = selectedDuration() || 300;
    const raw = [];
    for (let i = 0; i < state.lines.length; i++) {
      const t = state.lineTimes[i];
      if (t === null || !isFinite(t)) continue;
      raw.push({
        lineIdx: i,
        text: state.lines[i],
        start: Math.max(0, +t.toFixed(2)),
        importedWords: (Array.isArray(state.lineWords[i]) && state.lineWords[i].length)
          ? state.lineWords[i].map(w => ({ ...w }))
          : null
      });
    }
    raw.sort((a, b) => a.start - b.start || a.lineIdx - b.lineIdx);

    const entries = raw.map((item, i) => {
      const nextStart = raw[i + 1]?.start;
      const isImportedWords = !!item.importedWords;
      if (isImportedWords) {
        const end = (nextStart !== undefined && nextStart > item.start + 0.1)
          ? nextStart
          : Math.max(item.start + 1.0, item.importedWords[item.importedWords.length - 1].end || (item.start + 4.5));
        const words = item.importedWords.map((w, wi) => ({
          text: w.text,
          start: w.start,
          end: wi < item.importedWords.length - 1
            ? Math.max(w.start + 0.04, item.importedWords[wi + 1].start)
            : Math.min(end, Math.max(w.start + 0.15, w.end || end))
        }));
        return {
          lineIdx: item.lineIdx,
          text: item.text,
          start: item.start,
          end,
          words,
          isImportedWords: true
        };
      }

      // Prevent karaoke text from crawling slowly across long instrumental solos!
      const estVocalDur = Math.max(1.8, Math.min(8.0, item.text.replace(/\s+/g, '').length * 0.14 + 1.2));
      const maxGap = 8.5;
      let sweepEnd;
      let lineEnd;
      if (nextStart !== undefined && nextStart > item.start + 0.1) {
        if (nextStart - item.start <= maxGap) {
          sweepEnd = nextStart;
          lineEnd = nextStart;
        } else {
          sweepEnd = item.start + estVocalDur;
          lineEnd = Math.min(nextStart, sweepEnd + 1.2);
        }
      } else {
        sweepEnd = Math.min(Math.max(dur, item.start + 1.0), item.start + estVocalDur);
        lineEnd = Math.min(Math.max(dur, item.start + 1.0), sweepEnd + 1.2);
      }

      return {
        lineIdx: item.lineIdx,
        text: item.text,
        start: item.start,
        end: Math.max(item.start + 0.35, lineEnd),
        words: buildWordsEvenly(item.text, item.start, Math.max(item.start + 0.35, sweepEnd)),
        isImportedWords: false
      };
    });

    state.lyricEntries = entries;
    state.times = state.lineTimes.filter(t => t !== null && isFinite(t));
    state.lyricsHasWordSync = entries.some(e => e.isImportedWords);
  }

  // Offline vocal-band (300 Hz – 3000 Hz) bandpass + sustained phrase + pause-aware distributor
  function estimateTimingFromAudio(buf, plainLines, totalDur) {
    const fallbackStart = totalDur > 12 ? Math.min(4.0, totalDur * 0.08) : Math.min(1.0, totalDur * 0.05);
    const fallbackEnd = Math.max(fallbackStart + 1.5, totalDur - Math.min(2.5, totalDur * 0.06));
    let segments = [[fallbackStart, fallbackEnd]];

    if (buf && buf.length > 0 && buf.sampleRate > 0) {
      const sr = buf.sampleRate;
      const ch0 = buf.getChannelData(0);
      const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : null;
      const winSec = 0.2;
      const winSamples = Math.max(1, Math.floor(sr * winSec));
      const numWins = Math.floor(buf.length / winSamples);

      if (numWins >= 8) {
        // Sample at ~8 kHz max for speed + clean 300–3000 Hz vocal bandpass coefficients
        const stride = Math.max(1, Math.floor(sr / 8000));
        const effSr = sr / stride;
        const hpA = Math.exp(-2 * Math.PI * 300 / effSr);
        const lpA = 1 - Math.exp(-2 * Math.PI * 3000 / effSr);

        let hpPrevIn = 0, hpPrevOut = 0, lpPrevOut = 0;
        const rms = new Float32Array(numWins);
        let maxRms = 0;

        for (let w = 0; w < numWins; w++) {
          const base = w * winSamples;
          let sum = 0;
          let cnt = 0;
          for (let j = 0; j < winSamples; j += stride) {
            const s = ch1 ? 0.5 * (ch0[base + j] + ch1[base + j]) : ch0[base + j];
            const hp = hpA * (hpPrevOut + s - hpPrevIn);
            hpPrevIn = s;
            hpPrevOut = hp;
            lpPrevOut = lpPrevOut + lpA * (hp - lpPrevOut);
            sum += lpPrevOut * lpPrevOut;
            cnt++;
          }
          const v = Math.sqrt(sum / Math.max(1, cnt));
          rms[w] = v;
          if (v > maxRms) maxRms = v;
        }

        // Percentile-aware adaptive threshold so a single drum hit/bell doesn't trigger early
        const sorted = Array.from(rms).sort((a, b) => a - b);
        const p90 = sorted[Math.floor(sorted.length * 0.90)] || maxRms;
        const thresh = Math.max(maxRms * 0.22, p90 * 0.34);

        const needConsec = totalDur > 12 ? 3 : 2; // 0.6s sustained phrase for normal songs
        const isActive = new Uint8Array(numWins);
        let run = 0;
        for (let w = 0; w < numWins; w++) {
          if (rms[w] >= thresh) {
            run++;
            if (run >= needConsec) {
              for (let k = w - needConsec + 1; k <= w; k++) isActive[k] = 1;
            }
          } else {
            run = 0;
          }
        }

        // Extract voiced segments, merging brief gaps < 1.4s
        const mergeGapWins = Math.round(1.4 / winSec);
        const rawSegs = [];
        let segStart = -1;
        let silenceRun = 0;
        for (let w = 0; w < numWins; w++) {
          if (isActive[w]) {
            if (segStart < 0) segStart = w;
            silenceRun = 0;
          } else if (segStart >= 0) {
            silenceRun++;
            if (silenceRun >= mergeGapWins) {
              const sEnd = w - silenceRun + 1;
              if (sEnd > segStart) rawSegs.push([segStart * winSec, Math.min(totalDur, sEnd * winSec)]);
              segStart = -1;
              silenceRun = 0;
            }
          }
        }
        if (segStart >= 0) {
          rawSegs.push([segStart * winSec, Math.min(totalDur, (numWins - silenceRun) * winSec)]);
        }

        const totalSegDur = rawSegs.reduce((acc, [a, b]) => acc + (b - a), 0);
        if (rawSegs.length && totalSegDur >= Math.min(1.5, totalDur * 0.25)) {
          segments = rawSegs;
        }
      }
    }

    // Map cumulative voiced time to actual song timestamp (skips long instrumental interludes!)
    const segLens = segments.map(([a, b]) => Math.max(0.2, b - a));
    const totalVoiced = segLens.reduce((a, b) => a + b, 0);
    const voicedToSongTime = (vt) => {
      let rem = Math.max(0, Math.min(totalVoiced, vt));
      for (let i = 0; i < segments.length; i++) {
        if (rem <= segLens[i] || i === segments.length - 1) {
          return +(segments[i][0] + Math.min(segLens[i], rem)).toFixed(2);
        }
        rem -= segLens[i];
      }
      return +segments[0][0].toFixed(2);
    };

    const weights = plainLines.map(l => Math.max(4, l.replace(/\s+/g, '').length));
    const totalW = weights.reduce((a, b) => a + b, 0);
    let curV = 0;
    return plainLines.map((_, i) => {
      const t = voicedToSongTime(curV);
      curV += (weights[i] / totalW) * totalVoiced;
      return t;
    });
  }

  // --- Last Manual Sync Persistence (localStorage) ---
  const LAST_SYNC_KEY = 'ay_mv_last_manual_sync_v1';

  let _saveSyncTimer = null;
  function saveManualSyncSnapshot(labelNote = '') {
    try {
      const synced = getSyncedCount();
      if (!synced && !state.lyricEntries.length) return false;
      const snap = {
        title: $('title').value.trim() || 'Untitled',
        text: $('lyricText').value,
        lines: state.lines.slice(),
        lineTimes: state.lineTimes.slice(),
        lineWords: state.lineWords.some(Boolean)
          ? state.lineWords.map(ws => Array.isArray(ws) ? ws.map(w => ({ text: w.text, start: +w.start.toFixed(2), end: +w.end.toFixed(2) })) : null)
          : null,
        offset: +(state.lyricOffset || 0).toFixed(2),
        savedAt: Date.now(),
        note: labelNote
      };
      localStorage.setItem(LAST_SYNC_KEY, JSON.stringify(snap));
      refreshRestoreButton();
      return true;
    } catch (_) {
      return false;
    }
  }

  function scheduleManualSyncSave(labelNote = 'offset') {
    clearTimeout(_saveSyncTimer);
    _saveSyncTimer = setTimeout(() => { saveManualSyncSnapshot(labelNote); }, 250);
  }

  function loadManualSyncSnapshot() {
    try {
      const raw = localStorage.getItem(LAST_SYNC_KEY);
      if (!raw) return null;
      const snap = JSON.parse(raw);
      if (!snap) return null;
      const hasNew = Array.isArray(snap.lineTimes) && snap.lineTimes.some(t => t !== null && isFinite(t));
      const hasOld = Array.isArray(snap.entries) && snap.entries.length > 0;
      if (!hasNew && !hasOld) return null;
      return snap;
    } catch (_) {
      return null;
    }
  }

  function refreshRestoreButton() {
    const btn = $('restoreManualSync');
    if (!btn) return;
    const snap = loadManualSyncSnapshot();
    if (!snap) {
      btn.disabled = true;
      btn.textContent = '↺ Last manual sync';
    } else {
      const count = Array.isArray(snap.lineTimes)
        ? snap.lineTimes.filter(t => t !== null && isFinite(t)).length
        : (snap.entries ? snap.entries.length : 0);
      btn.disabled = false;
      btn.textContent = `↺ Last manual sync (${count} ${count === 1 ? 'line' : 'lines'})`;
    }
  }

  function setLyricOffset(val) {
    const clamped = Math.max(-15, Math.min(15, +Number(val || 0).toFixed(2)));
    state.lyricOffset = clamped;
    const slider = $('lyricOffset');
    const lbl = $('lyricOffsetVal');
    if (slider) slider.value = String(clamped);
    if (lbl) lbl.textContent = (clamped > 0 ? '+' : '') + clamped.toFixed(2) + 's';
    // Fast in-place badge update (avoids destroying & rebuilding hundreds of lyric DOM nodes!)
    const box = $('lyricsPreview');
    if (box && !box.hidden && box.childElementCount === state.lines.length) {
      const rows = box.children;
      for (let i = 0; i < state.lines.length; i++) {
        const lt = state.lineTimes[i];
        if (lt !== null && isFinite(lt)) {
          const btn = rows[i].querySelector('.lyric-time-btn');
          if (btn) btn.textContent = fmtMs(Math.max(0, lt + clamped));
        }
      }
      // Keep structural hash in sync so loop() does not rebuild either
      lastPreviewActiveKey = `${state.lines.length}|${clamped.toFixed(2)}|` + state.lines.map((txt, i) => {
        const t = state.lineTimes[i];
        return `${t === null ? '-' : t.toFixed(2)}:${txt.length}`;
      }).join(',');
    } else if (state.lines.length && typeof renderLyricsPreviewList === 'function') {
      lastPreviewActiveKey = '';
      const active = findActiveLyric(getLivePlaybackTime());
      renderLyricsPreviewList(active.activeLineIdx, active.wordIdx);
    }
  }

  function scrollRowIntoBox(box, targetRow, { center = false, onlyIfOutside = true } = {}) {
    if (!box || !targetRow) return;
    const boxRect = box.getBoundingClientRect();
    const rowRect = targetRow.getBoundingClientRect();
    const relTop = rowRect.top - boxRect.top;
    const relBottom = rowRect.bottom - boxRect.top;
    if (onlyIfOutside && relTop >= 6 && relBottom <= box.clientHeight - 6) return;
    const absoluteTop = relTop + box.scrollTop;
    const desired = center
      ? (absoluteTop - box.clientHeight / 2 + rowRect.height / 2)
      : (relTop < 6 ? absoluteTop - 8 : absoluteTop - box.clientHeight + rowRect.height + 12);
    const maxScroll = Math.max(0, box.scrollHeight - box.clientHeight);
    box.scrollTop = Math.max(0, Math.min(maxScroll, desired));
  }

  function stampLineAtCurrentTime(lineIdx, { advanceScroll = false } = {}) {
    if (lineIdx < 0 || lineIdx >= state.lines.length) return false;
    if (!audio.src) {
      setMsg('Please upload a song first.');
      return false;
    }
    if (audio.paused && audio.currentTime === 0) {
      setMsg('Press Play (or drag the seek bar), then tap the --:-- button in front of the line.');
      return false;
    }
    pushSyncHistory();
    ensureLineArraysLength();
    const heardT = getLivePlaybackTime();
    const stamped = +Math.max(0, heardT - (state.lyricOffset || 0)).toFixed(2);
    state.lineTimes[lineIdx] = stamped;
    state.lineWords[lineIdx] = null; // fresh manual stamp uses clean word sweep
    rebuildEntriesFromLineTimes();
    saveManualSyncSnapshot('tap');
    updateTimingCounters();

    const effective = Math.max(0, stamped + (state.lyricOffset || 0));
    const synced = getSyncedCount();
    $('syncStatus').textContent = `✓ Line ${lineIdx + 1} set at ${fmtMs(effective)} (${synced} of ${state.lines.length} synced · auto-saved)`;

    lastPreviewActiveKey = '';
    lastRenderedActiveIdx = lineIdx; // prevent loop/render from immediately hijacking scroll right after manual tap
    renderLyricsPreviewList(lineIdx, -1, { allowScroll: false });

    if (advanceScroll) {
      const box = $('lyricsPreview');
      const nextIdx = getFirstUnsyncedIdx();
      if (box && nextIdx >= 0 && box.children[nextIdx]) {
        scrollRowIntoBox(box, box.children[nextIdx], { center: false, onlyIfOutside: true });
      }
    }
    return true;
  }

  function clearOneLineTime(lineIdx) {
    if (lineIdx < 0 || lineIdx >= state.lines.length) return;
    pushSyncHistory();
    ensureLineArraysLength();
    state.lineTimes[lineIdx] = null;
    state.lineWords[lineIdx] = null;
    rebuildEntriesFromLineTimes();
    saveManualSyncSnapshot('clear-one');
    updateTimingCounters();
    $('syncStatus').textContent = `Line ${lineIdx + 1} cleared to --:-- (${getSyncedCount()} of ${state.lines.length} synced)`;
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  }

  $('lyricText').addEventListener('input', () => {
    const parsed = parseLyricsInput($('lyricText').value);
    if (parsed.hasTimestamps) {
      applyLyricsFromText();
    } else {
      state.lines = parsed.entries.map(e => e.text);
      ensureLineArraysLength();
      rebuildEntriesFromLineTimes();
      updateTimingCounters();
      const synced = getSyncedCount();
      $('syncStatus').textContent = state.lines.length
        ? `${synced} of ${state.lines.length} lines synced — tap --:-- in front of any line while playing`
        : '0 lines synced';
      lastPreviewActiveKey = '';
      renderLyricsPreviewList(-1, -1);
    }
  });

  $('clearLyricsText').onclick = () => {
    $('lyricText').value = '';
    state.lines = [];
    state.lineTimes = [];
    state.lineWords = [];
    state.times = [];
    state.syncHistory = [];
    state.lyricEntries = [];
    state.lyricsHasWordSync = false;
    updateTimingCounters();
    $('syncStatus').textContent = 'Cleared (click ↺ Last manual sync to restore saved timing)';
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  };

  $('tapSync').onclick = () => {
    if (!state.lines.length) {
      applyLyricsFromText();
    }
    if (!audio.src || !state.lines.length) {
      setMsg('Upload song and paste lyrics first.');
      return;
    }
    const nextIdx = getFirstUnsyncedIdx();
    if (nextIdx < 0) {
      $('syncStatus').textContent = 'All lines synced — tap any line’s time pill to adjust, or press Play / Export!';
      updateTimingCounters();
      return;
    }
    stampLineAtCurrentTime(nextIdx, { advanceScroll: true });
  };

  $('autoDistributeLyrics').onclick = () => {
    const parsed = parseLyricsInput($('lyricText').value);
    const plainLines = parsed.entries.map(e => e.text).filter(Boolean);
    const dur = selectedDuration();
    if (!dur || !plainLines.length) {
      setMsg('Load a song and paste lyrics first to run Auto-estimate.');
      return;
    }
    pushSyncHistory();
    state.lines = plainLines;
    state.lineTimes = estimateTimingFromAudio(state.audioBuffer, plainLines, dur);
    state.lineWords = plainLines.map(() => null);
    rebuildEntriesFromLineTimes();
    saveManualSyncSnapshot('auto-estimate');
    updateTimingCounters();
    $('syncStatus').textContent = `${plainLines.length} lines estimated via vocal-band energy (approx. only — tap --:-- / time pill or adjust Lyrics Offset for 99–100% match)`;
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  };

  $('undoSync').onclick = () => {
    if (!state.syncHistory.length) {
      // Fallback: clear last synced line if no history entry
      let lastIdx = -1;
      for (let i = state.lineTimes.length - 1; i >= 0; i--) {
        if (state.lineTimes[i] !== null) { lastIdx = i; break; }
      }
      if (lastIdx >= 0) {
        state.lineTimes[lastIdx] = null;
        state.lineWords[lastIdx] = null;
      }
    } else {
      const prev = state.syncHistory.pop();
      state.lineTimes = prev.lineTimes.slice(0, state.lines.length);
      state.lineWords = prev.lineWords.slice(0, state.lines.length);
      ensureLineArraysLength();
      setLyricOffset(prev.lyricOffset);
    }
    rebuildEntriesFromLineTimes();
    saveManualSyncSnapshot('undo');
    updateTimingCounters();
    $('syncStatus').textContent = `Undid last edit (${getSyncedCount()} of ${state.lines.length} lines synced)`;
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  };

  $('clearSync').onclick = () => {
    if (getSyncedCount() > 0) pushSyncHistory();
    // Strip LRC tags back to plain text if resetting timestamped lyrics
    if (parseLyricsInput($('lyricText').value).hasTimestamps) {
      $('lyricText').value = state.lines.join('\n');
    }
    state.lineTimes = state.lines.map(() => null);
    state.lineWords = state.lines.map(() => null);
    state.times = [];
    state.lyricEntries = [];
    state.lyricsHasWordSync = false;
    updateTimingCounters();
    $('syncStatus').textContent = `0 of ${state.lines.length} lines synced — tap --:-- in front of any line (or ↺ Last manual sync to restore)`;
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
  };

  // --- Format LRC tag helper ---
  function fmtLrcTag(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const rem = s - m * 60;
    return String(m).padStart(2, '0') + ':' + rem.toFixed(2).padStart(5, '0');
  }

  function entriesToLrc(entries, offsetSec = 0) {
    return entries.map(e => {
      const es = Math.max(0, e.start + offsetSec);
      if (e.isImportedWords && e.words && e.words.length) {
        return `[${fmtLrcTag(es)}] ` + e.words.map(w => `<${fmtLrcTag(Math.max(0, w.start + offsetSec))}>${w.text}`).join(' ');
      }
      return `[${fmtLrcTag(es)}] ${e.text}`;
    }).join('\n');
  }

  // --- Import / Export .lrc or .txt ---
  $('importLrcBtn').onclick = () => {
    const inp = $('lrcImport');
    inp.value = '';
    inp.click();
  };
  $('lrcImport').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      pushSyncHistory();
      $('lyricText').value = text;
      state.lyricOffset = 0;
      const slider = $('lyricOffset');
      const lbl = $('lyricOffsetVal');
      if (slider) slider.value = '0';
      if (lbl) lbl.textContent = '0.00s';
      state.lineTimes = [];
      state.lineWords = [];
      applyLyricsFromText();
      if (getSyncedCount() > 0) saveManualSyncSnapshot('import');
      setMsg(`Imported lyrics from "${f.name}" (${getSyncedCount()} of ${state.lines.length} lines synced).`);
    } catch (err) {
      setMsg('Could not read lyrics file: ' + (err.message || err), true);
    }
  });
  $('exportLrcBtn').onclick = () => {
    if (!state.lyricEntries.length) {
      setMsg('Sync at least 1 line first before exporting .lrc.', true);
      return;
    }
    const lrc = entriesToLrc(state.lyricEntries, state.lyricOffset || 0);
    const blob = new Blob([lrc], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename($('title').value || 'lyrics') + '.lrc';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setMsg(`Exported ${state.lyricEntries.length} synced lines as .lrc` + (state.lyricOffset ? ` (with ${state.lyricOffset > 0 ? '+' : ''}${state.lyricOffset.toFixed(2)}s offset applied)` : '') + '.');
  };

  // --- Save / Restore Last Manual Sync ---
  $('saveManualSync').onclick = () => {
    if (saveManualSyncSnapshot('manual')) {
      const synced = getSyncedCount();
      $('syncStatus').textContent = `✓ Saved manual sync (${synced} of ${state.lines.length} lines, offset ${state.lyricOffset >= 0 ? '+' : ''}${state.lyricOffset.toFixed(2)}s)`;
      setMsg('Manual sync saved on this device!');
    } else {
      setMsg('Sync at least one line first before saving.');
    }
  };

  $('restoreManualSync').onclick = () => {
    const snap = loadManualSyncSnapshot();
    if (!snap) {
      setMsg('No saved manual sync found yet.');
      return;
    }
    if (snap.text) $('lyricText').value = snap.text;
    if (Array.isArray(snap.lines) && Array.isArray(snap.lineTimes)) {
      state.lines = snap.lines.slice();
      state.lineTimes = snap.lineTimes.map(t => (t !== null && isFinite(t)) ? +Number(t).toFixed(2) : null);
      state.lineWords = Array.isArray(snap.lineWords)
        ? snap.lineWords.map(ws => Array.isArray(ws) ? ws.map(w => ({ ...w })) : null)
        : state.lines.map(() => null);
      ensureLineArraysLength();
    } else if (Array.isArray(snap.entries)) {
      // Backwards compatibility with older snapshots
      state.lines = snap.entries.map(e => e.text);
      state.lineTimes = snap.entries.map(e => +Number(e.start || 0).toFixed(2));
      state.lineWords = snap.entries.map(e => (Array.isArray(e.words) && e.words.length) ? e.words.map(w => ({ ...w })) : null);
    }
    rebuildEntriesFromLineTimes();
    setLyricOffset(snap.offset || 0);
    lastPreviewActiveKey = '';
    lastRenderedActiveIdx = -1;
    updateTimingCounters();
    renderLyricsPreviewList(-1, -1);
    const synced = getSyncedCount();
    $('syncStatus').textContent = `↺ Restored last manual sync (${synced} of ${state.lines.length} lines · "${snap.title}")`;
    setMsg(`Restored last manual sync (${synced} lines, offset ${state.lyricOffset >= 0 ? '+' : ''}${state.lyricOffset.toFixed(2)}s).`);
  };

  // --- Global Lyrics Sync Offset Controls ---
  $('lyricOffset').oninput = e => {
    setLyricOffset(e.target.value);
    if (getSyncedCount() > 0) scheduleManualSyncSave('offset');
  };
  document.querySelectorAll('[data-loffset]').forEach(b => {
    b.onclick = () => {
      setLyricOffset((state.lyricOffset || 0) + parseFloat(b.dataset.loffset));
      if (getSyncedCount() > 0) saveManualSyncSnapshot('offset');
    };
  });
  $('resetLyricOffset').onclick = () => {
    setLyricOffset(0);
    if (getSyncedCount() > 0) saveManualSyncSnapshot('offset');
  };
  refreshRestoreButton();

  // --- Nudge all synced timestamps (-0.25s / +0.25s) ---
  function nudgeAllLyrics(delta) {
    if (getSyncedCount() === 0) {
      setMsg('No synced lyrics to nudge yet.');
      return;
    }
    pushSyncHistory();
    ensureLineArraysLength();
    for (let i = 0; i < state.lineTimes.length; i++) {
      if (state.lineTimes[i] !== null && isFinite(state.lineTimes[i])) {
        state.lineTimes[i] = Math.max(0, +(state.lineTimes[i] + delta).toFixed(2));
        if (Array.isArray(state.lineWords[i])) {
          state.lineWords[i].forEach(w => {
            w.start = Math.max(0, +(w.start + delta).toFixed(2));
            w.end = Math.max(w.start + 0.05, +(w.end + delta).toFixed(2));
          });
        }
      }
    }
    rebuildEntriesFromLineTimes();
    if (parseLyricsInput($('lyricText').value).hasTimestamps) {
      $('lyricText').value = entriesToLrc(state.lyricEntries);
    }
    saveManualSyncSnapshot('nudge');
    updateTimingCounters();
    lastPreviewActiveKey = '';
    renderLyricsPreviewList(-1, -1);
    $('syncStatus').textContent = `${getSyncedCount()} synced lines shifted by ${delta > 0 ? '+' : ''}${delta.toFixed(2)}s`;
  }
  $('nudgeMinus').onclick = () => nudgeAllLyrics(-0.25);
  $('nudgePlus').onclick = () => nudgeAllLyrics(0.25);

  // --- Lyric Style & Alignment controls ---
  document.querySelectorAll('[data-lmode]').forEach(b => {
    b.onclick = () => {
      state.lyricStyle.mode = b.dataset.lmode;
      document.querySelectorAll('[data-lmode]').forEach(x => x.classList.toggle('active', x === b));
    };
  });
  document.querySelectorAll('[data-lalign]').forEach(b => {
    b.onclick = () => {
      const al = b.dataset.lalign;
      state.lyricStyle.align = al;
      document.querySelectorAll('[data-lalign]').forEach(x => x.classList.toggle('active', x === b));
      const defX = al === 'left' ? 8 : al === 'right' ? 92 : 50;
      state.lyricStyle.x = defX;
      $('lyricX').value = defX;
      $('lyricXVal').textContent = defX + '%';
    };
  });
  document.querySelectorAll('[data-lvpos]').forEach(b => {
    b.onclick = () => {
      const vp = b.dataset.lvpos;
      state.lyricStyle.vpos = vp;
      document.querySelectorAll('[data-lvpos]').forEach(x => x.classList.toggle('active', x === b));
      const defY = vp === 'top' ? 18 : vp === 'middle' ? 50 : 77;
      state.lyricStyle.y = defY;
      $('lyricY').value = defY;
      $('lyricYVal').textContent = defY + '%';
    };
  });
  $('lyricX').oninput = e => { state.lyricStyle.x = +e.target.value; $('lyricXVal').textContent = e.target.value + '%'; };
  $('lyricY').oninput = e => { state.lyricStyle.y = +e.target.value; $('lyricYVal').textContent = e.target.value + '%'; };
  document.querySelectorAll('[data-lfont]').forEach(b => {
    b.onclick = () => {
      state.lyricStyle.font = b.dataset.lfont;
      document.querySelectorAll('[data-lfont]').forEach(x => x.classList.toggle('active', x === b));
    };
  });
  $('lyricSize').oninput = e => { state.lyricStyle.size = +e.target.value; $('lyricSizeVal').textContent = e.target.value + '%'; };
  $('lyricUpper').onchange = e => { state.lyricStyle.upper = e.target.checked; };
  $('lyricPill').onchange = e => { state.lyricStyle.pill = e.target.checked; };
  $('lyricSungColor').oninput = e => { state.lyricStyle.sungColor = e.target.value; };
  $('lyricNextColor').oninput = e => { state.lyricStyle.nextColor = e.target.value; };
  $('lyricNextOp').oninput = e => { state.lyricStyle.nextOp = +e.target.value; $('lyricNextOpVal').textContent = e.target.value + '%'; };
  $('lyricGlow').onchange = e => { state.lyricStyle.glow = e.target.checked; };
  $('lyricOutline').onchange = e => { state.lyricStyle.outline = e.target.checked; };

  let lastPreviewActiveKey = '';
  let lastRenderedActiveIdx = -1;
  function renderLyricsPreviewList(activeLineIdx, activeWordIdx, { allowScroll = true } = {}) {
    const box = $('lyricsPreview');
    if (!box) return;
    if (!state.lines.length) {
      box.hidden = true;
      box.innerHTML = '';
      lastPreviewActiveKey = '';
      lastRenderedActiveIdx = -1;
      return;
    }

    ensureLineArraysLength();
    const off = state.lyricOffset || 0;
    const nextUnsyncedIdx = getFirstUnsyncedIdx();

    // Structural hash includes offset & every line time so front badges update cleanly without flickering mid-tap
    const structKey = `${state.lines.length}|${off.toFixed(2)}|` + state.lines.map((txt, i) => {
      const t = state.lineTimes[i];
      return `${t === null ? '-' : t.toFixed(2)}:${txt.length}`;
    }).join(',');

    if (structKey !== lastPreviewActiveKey || box.childElementCount !== state.lines.length) {
      const savedScrollTop = box.scrollTop;
      lastPreviewActiveKey = structKey;
      box.hidden = false;
      box.innerHTML = '';

      // Lookup derived entry by lineIdx for word-level highlighting
      const entryByLine = new Map();
      for (const e of state.lyricEntries) entryByLine.set(e.lineIdx, e);

      state.lines.forEach((lineText, idx) => {
        const lt = state.lineTimes[idx];
        const isSynced = lt !== null && isFinite(lt);
        const effTime = isSynced ? Math.max(0, lt + off) : null;

        const row = document.createElement('div');
        row.className = 'lyric-row' + (isSynced ? '' : ' unsynced') + (idx === nextUnsyncedIdx ? ' next-tap' : '');
        row.dataset.lineIdx = idx;

        // LEFT: clickable front time pill (--:-- when unsynced, MM:SS.s when synced)
        const timeBtn = document.createElement('button');
        timeBtn.type = 'button';
        timeBtn.className = 'lyric-time-btn' + (isSynced ? ' synced' : '');
        timeBtn.title = isSynced
          ? 'Tap to re-set this line start to current song time'
          : 'Tap to set this line start to current song time';
        timeBtn.textContent = isSynced ? fmtMs(effTime) : '--:--';
        timeBtn.onclick = (ev) => {
          ev.stopPropagation();
          // Direct pill tap keeps list right where user tapped (never jumps!)
          stampLineAtCurrentTime(idx, { advanceScroll: false });
        };

        const txtSpan = document.createElement('span');
        txtSpan.className = 'lyric-row-text';
        const ent = entryByLine.get(idx);
        if (ent && ent.words && ent.words.length) {
          ent.words.forEach((w, wi) => {
            const ws = document.createElement('span');
            ws.className = 'lyric-word';
            ws.dataset.wi = wi;
            ws.textContent = w.text + (wi < ent.words.length - 1 ? ' ' : '');
            txtSpan.append(ws);
          });
        } else {
          txtSpan.textContent = lineText;
        }

        row.append(timeBtn, txtSpan);

        // RIGHT: tiny clear × button only for synced rows
        if (isSynced) {
          const clrBtn = document.createElement('button');
          clrBtn.type = 'button';
          clrBtn.className = 'lyric-clear-one';
          clrBtn.title = 'Clear timing for this line';
          clrBtn.setAttribute('aria-label', `Clear timing for line ${idx + 1}`);
          clrBtn.textContent = '×';
          clrBtn.onclick = (ev) => {
            ev.stopPropagation();
            clearOneLineTime(idx);
          };
          row.append(clrBtn);
        }

        // Clicking the row text: seeks if synced, stamps in-place if unsynced
        row.onclick = () => {
          if (isSynced) {
            if (audio.src) audio.currentTime = effTime;
          } else {
            stampLineAtCurrentTime(idx, { advanceScroll: false });
          }
        };
        box.append(row);
      });
      box.scrollTop = Math.min(savedScrollTop, Math.max(0, box.scrollHeight - box.clientHeight));
    }

    // Fast class-only highlight update
    const rows = box.children;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const isAct = i === activeLineIdx;
      r.classList.toggle('active', isAct);
      const wordEls = r.querySelectorAll('.lyric-word');
      for (let wi = 0; wi < wordEls.length; wi++) {
        const wEl = wordEls[wi];
        wEl.classList.toggle('past', isAct && wi < activeWordIdx);
        wEl.classList.toggle('now', isAct && wi === activeWordIdx);
      }
    }

    // Only auto-scroll inside the lyrics box during playback when active line is actually outside view!
    if (allowScroll && audio && !audio.paused && activeLineIdx >= 0 && activeLineIdx !== lastRenderedActiveIdx && rows[activeLineIdx]) {
      lastRenderedActiveIdx = activeLineIdx;
      scrollRowIntoBox(box, rows[activeLineIdx], { center: false, onlyIfOutside: true });
    }
  }

  function findActiveLyric(tSec) {
    const list = state.lyricEntries;
    if (!list.length) return { activeIdx: -1, activeLineIdx: -1, wordIdx: -1 };
    const lt = tSec - (state.lyricOffset || 0);
    if (lt < list[0].start) return { activeIdx: -1, activeLineIdx: -1, wordIdx: -1 };
    let activeIdx = -1;
    let activeLineIdx = -1;
    let wordIdx = -1;
    for (let i = 0; i < list.length; i++) {
      if (lt >= list[i].start && lt < (list[i].end ?? list[i].start + 4.5)) {
        activeIdx = i;
        activeLineIdx = list[i].lineIdx;
        break;
      }
    }
    if (activeIdx >= 0) {
      const ws = list[activeIdx].words || [];
      for (let w = 0; w < ws.length; w++) {
        if (lt >= ws[w].start && lt < ws[w].end) {
          wordIdx = w;
          break;
        } else if (lt >= ws[w].end) {
          wordIdx = w;
        }
      }
    }
    return { activeIdx, activeLineIdx, wordIdx };
  }

  // --- Cached Static Background Renderer (huge Android optimization!) ---
  const previewBgCache = { canvas: null, key: '' };
  const exportBgCache = { canvas: null, key: '' };

  function getCachedBackground(cacheObj, W, H) {
    const key = `${W}x${H}|${state.bgMode}|${state.bgRev}|${state.bgc1}|${state.bgc2}|${state.blur}|${state.brightness}|${state.saturation}|${state.bg ? 1 : 0}`;
    if (cacheObj.canvas && cacheObj.key === key) return cacheObj.canvas;

    if (!cacheObj.canvas) {
      cacheObj.canvas = document.createElement('canvas');
    }
    const bc = cacheObj.canvas;
    bc.width = W;
    bc.height = H;
    const bctx = bc.getContext('2d', { alpha: false });
    bctx.fillStyle = '#090e1c';
    bctx.fillRect(0, 0, W, H);

    if (state.bgMode === 'image' && state.bg) {
      const im = state.bg;
      const sc = Math.max(W / im.width, H / im.height);
      const iw = im.width * sc;
      const ih = im.height * sc;
      bctx.save();
      const filters = [];
      if (state.blur > 0) filters.push(`blur(${(state.blur * (Math.min(W, H) / 720)).toFixed(1)}px)`);
      if (state.brightness !== 100) filters.push(`brightness(${Math.max(0.1, state.brightness / 100).toFixed(2)})`);
      if (state.saturation !== 100) filters.push(`saturate(${state.saturation}%)`);
      if (filters.length && 'filter' in bctx) {
        bctx.filter = filters.join(' ');
      }
      bctx.drawImage(im, (W - iw) / 2, (H - ih) / 2, iw, ih);
      bctx.restore();
    } else {
      const g = bctx.createLinearGradient(0, 0, W, H);
      if (state.bgMode === 'solid') {
        g.addColorStop(0, state.bgc1);
        g.addColorStop(1, state.bgc1);
      } else {
        g.addColorStop(0, state.bgc1);
        g.addColorStop(1, state.bgc2);
      }
      bctx.fillStyle = g;
      bctx.fillRect(0, 0, W, H);
    }

    cacheObj.key = key;
    return bc;
  }

  // --- Draw word-synced karaoke lyrics on canvas (respects all alignment & style settings!) ---
  function getLyricFontFamily(kind) {
    if (kind === 'serif') return 'Georgia,"Times New Roman",serif';
    if (kind === 'mono') return 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
    return 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
  }

  function drawLyricsOverlay(targetCtx, W, H, U, tSec) {
    const showBox = $('showLyrics');
    if (showBox && !showBox.checked) return;

    const { activeIdx } = findActiveLyric(tSec);
    if (activeIdx < 0) return;

    const ls = state.lyricStyle;
    const entry = state.lyricEntries[activeIdx];
    const prevEntry = (ls.mode === 'neighbours' && activeIdx > 0) ? state.lyricEntries[activeIdx - 1] : null;
    const nextEntry = (ls.mode === 'karaoke' || ls.mode === 'neighbours') ? state.lyricEntries[activeIdx + 1] : null;

    const baseFs = Math.round((W < H ? 30 : 34) * (ls.size / 100) * U);
    const weight = ls.font === 'bold' ? 900 : 700;
    const fam = getLyricFontFamily(ls.font);
    const maxLineW = W * 0.86;
    const fmtCase = s => ls.upper ? String(s || '').toUpperCase() : String(s || '');

    targetCtx.save();
    targetCtx.font = `${weight} ${baseFs}px ${fam}`;
    targetCtx.textBaseline = 'middle';

    const rawWords = entry.words && entry.words.length
      ? entry.words
      : [{ text: entry.text, start: entry.start, end: entry.end }];
    const words = rawWords.map(w => ({ ...w, display: fmtCase(w.text) }));

    // Wrap onto 1 or more lines respecting maxLineW
    const spaceW = targetCtx.measureText(' ').width;
    const lines = [];
    let curLine = [];
    let curW = 0;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const ww = targetCtx.measureText(w.display).width;
      const addW = curLine.length ? spaceW + ww : ww;
      if (curLine.length && curW + addW > maxLineW) {
        lines.push({ items: curLine, width: curW });
        curLine = [{ word: w, width: ww }];
        curW = ww;
      } else {
        curLine.push({ word: w, width: ww });
        curW += addW;
      }
    }
    if (curLine.length) lines.push({ items: curLine, width: curW });

    const lineGap = baseFs * 1.28;
    const anchorX = W * (ls.x / 100);
    const centerY = H * (ls.y / 100);
    const blockH = (lines.length - 1) * lineGap;
    const startY = centerY - blockH / 2;

    const maxRenderedW = Math.max(...lines.map(l => l.width));
    const calcLineLeft = (lw) => {
      let lx = ls.align === 'left' ? anchorX : ls.align === 'right' ? (anchorX - lw) : (anchorX - lw / 2);
      // Keep text safely inside viewport margins
      const pad = 28 * U;
      if (lx < pad) lx = pad;
      if (lx + lw > W - pad) lx = Math.max(pad, W - pad - lw);
      return lx;
    };

    const pillAnchorLeft = calcLineLeft(maxRenderedW);

    // Optional subtle dark readability pill
    if (ls.pill) {
      const pillPadX = 24 * U;
      const pillPadY = 12 * U;
      const pillH = lines.length * lineGap + pillPadY * 1.1;
      targetCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
      ayRoundRect(
        targetCtx,
        pillAnchorLeft - pillPadX,
        startY - baseFs * 0.62 - pillPadY * 0.42,
        maxRenderedW + pillPadX * 2,
        pillH,
        16 * U
      );
      targetCtx.fill();
    }

    const nextRgb = ayHexRgb(ls.nextColor || '#effcff');
    const nextAlpha = Math.max(0.1, Math.min(1, ls.nextOp / 100));
    const upcomingFill = ayRgba(nextRgb, nextAlpha);
    const sungFill = ls.sungColor || '#ffb347';

    // Draw previous line (only in 'neighbours' mode)
    if (prevEntry && prevEntry.text) {
      const pTxt = fmtCase(prevEntry.text);
      const pFs = Math.round(baseFs * 0.56);
      targetCtx.font = `600 ${pFs}px ${fam}`;
      targetCtx.textAlign = ls.align;
      const px = ls.align === 'left' ? Math.max(28 * U, anchorX) : ls.align === 'right' ? Math.min(W - 28 * U, anchorX) : anchorX;
      const py = startY - baseFs * 1.18;
      if (ls.outline) {
        targetCtx.lineWidth = Math.max(2, 3.2 * U);
        targetCtx.strokeStyle = 'rgba(0,0,0,0.68)';
        targetCtx.strokeText(pTxt, px, py, maxLineW);
      }
      targetCtx.fillStyle = ayRgba(nextRgb, Math.min(0.85, nextAlpha * 0.9));
      targetCtx.fillText(pTxt, px, py, maxLineW);
      targetCtx.font = `${weight} ${baseFs}px ${fam}`;
    }

    // Draw active line(s)
    targetCtx.textAlign = 'left';
    lines.forEach((line, li) => {
      let x = calcLineLeft(line.width);
      const y = startY + li * lineGap;
      line.items.forEach(item => {
        const w = item.word;
        const ww = item.width;
        const lt = tSec - (state.lyricOffset || 0);
        const isPast = lt >= w.end;
        const isNow = lt >= w.start && lt < w.end;
        const prog = isNow ? Math.max(0, Math.min(1, (lt - w.start) / Math.max(0.05, w.end - w.start))) : (isPast ? 1 : 0);
        const popY = (ls.mode === 'karaoke' && isNow) ? -3 * U * Math.sin(prog * Math.PI) : 0;

        if (ls.outline) {
          targetCtx.lineWidth = Math.max(3, 5.5 * U);
          targetCtx.strokeStyle = 'rgba(0,0,0,0.85)';
          targetCtx.strokeText(w.display, x, y + popY);
        }

        if (ls.mode !== 'karaoke') {
          // One line / With neighbours: crisp full-line active colour
          if (ls.glow) {
            targetCtx.save();
            targetCtx.shadowColor = sungFill;
            targetCtx.shadowBlur = 10 * U;
            targetCtx.fillStyle = sungFill;
            targetCtx.fillText(w.display, x, y);
            targetCtx.restore();
          } else {
            targetCtx.fillStyle = sungFill;
            targetCtx.fillText(w.display, x, y);
          }
        } else {
          // Karaoke word-by-word sweep
          targetCtx.fillStyle = isPast ? '#ffffff' : upcomingFill;
          targetCtx.fillText(w.display, x, y + popY);

          if (isNow) {
            targetCtx.save();
            targetCtx.beginPath();
            targetCtx.rect(x - 2, y - baseFs, ww * prog + 4, baseFs * 2);
            targetCtx.clip();
            targetCtx.fillStyle = sungFill;
            if (ls.glow) {
              targetCtx.shadowColor = sungFill;
              targetCtx.shadowBlur = 12 * U;
            }
            targetCtx.fillText(w.display, x, y + popY);
            targetCtx.restore();
          }
        }
        x += ww + spaceW;
      });
    });

    // Subtle next-line preview underneath (in 'karaoke' and 'neighbours' modes)
    if (nextEntry && nextEntry.text) {
      const nTxt = fmtCase(nextEntry.text);
      const nFs = Math.round(baseFs * 0.56);
      targetCtx.font = `600 ${nFs}px ${fam}`;
      targetCtx.textAlign = ls.align;
      const nx = ls.align === 'left' ? Math.max(28 * U, anchorX) : ls.align === 'right' ? Math.min(W - 28 * U, anchorX) : anchorX;
      const ny = startY + (lines.length - 1) * lineGap + baseFs * 1.15;
      if (ls.outline) {
        targetCtx.lineWidth = Math.max(2, 3 * U);
        targetCtx.strokeStyle = 'rgba(0,0,0,0.65)';
        targetCtx.strokeText(nTxt, nx, ny, maxLineW);
      }
      targetCtx.fillStyle = ayRgba(nextRgb, Math.min(0.8, nextAlpha * 0.85));
      targetCtx.fillText(nTxt, nx, ny, maxLineW);
    }

    targetCtx.restore();
  }

  // --- Shared Scene Renderer (100% identical in Live Preview & Offline Export!) ---
  function renderScene(targetCtx, W, H, tSec, analysis, cacheObj) {
    const U = Math.min(W, H) / 720;
    const freq = analysis ? analysis.freq : null;
    const time = analysis ? analysis.time : null;
    const peaks = analysis ? analysis.peaks : null;
    const avg = analysis ? analysis.avg : 0.14;
    const bass = analysis ? analysis.bass : 0.16;
    const mid = analysis ? analysis.mid : 0.12;
    const treble = analysis ? analysis.treble : 0.1;

    const bgReactOn = $('bgReactOn').checked;
    const bgPulse = bgReactOn ? avg * (+$('bgFlicker').value / 100) : 0;
    const bgShake = bgReactOn ? bass * (+$('bgShake').value / 100) * 18 * U : 0;
    const bgZoom = bgReactOn ? bass * (+$('bgZoom').value / 100) : 0;

    // 1. Draw cached graded background with audio zoom/shake
    const bgCanvas = getCachedBackground(cacheObj, W, H);
    targetCtx.save();
    if (bgShake > 0 || bgZoom > 0) {
      const jx = bgShake * Math.sin(tSec * 13.3);
      const jy = bgShake * Math.cos(tSec * 11.1);
      const sc = 1 + bgZoom;
      targetCtx.translate(W / 2 + jx, H / 2 + jy);
      targetCtx.scale(sc, sc);
      targetCtx.translate(-W / 2, -H / 2);
    }
    targetCtx.drawImage(bgCanvas, 0, 0, W, H);
    targetCtx.restore();

    // Dynamic darken + lightweight flicker pulse (no slow per-frame CSS filter!)
    const darkAlpha = Math.max(0, Math.min(0.92, state.dark / 100));
    if (darkAlpha > 0) {
      targetCtx.fillStyle = `rgba(0,0,0,${darkAlpha.toFixed(3)})`;
      targetCtx.fillRect(0, 0, W, H);
    }
    if (bgPulse > 0.005) {
      targetCtx.fillStyle = `rgba(255,255,255,${Math.min(0.24, bgPulse * 0.22).toFixed(3)})`;
      targetCtx.fillRect(0, 0, W, H);
    }

    // 2. Visualizer math (preserves exact original 4-setting formula feel)
    const reaction = (+$('react').value / 75) * (+$('sens').value / 100);
    const sizeVal = +$('size').value;
    const glowVal = +$('glow').value;
    const cx = W * (+$('posX').value / 100);
    const cy = H * (+$('posY').value / 100);
    const r = Math.min(W, H) * (0.21 * (sizeVal / 70));

    const isPrivPreset = Boolean(window.__ayPrivateRuntime && window.__ayPrivateRuntime.isPrivatePreset(state.style));
    const privRenderAllowed = isPrivPreset && (
      state.exporting
        ? !!state._activeExportPrivAuthorized
        : Boolean(window.AY_PRO_AUTH && window.AY_PRO_AUTH.getStatus().privateAccess)
    );
    const isProPreset = !isPrivPreset && typeof isNewProPreset === 'function' && isNewProPreset(state.style);
    const proRenderAllowed = state.exporting ? !!state._activeExportProAuthorized : isProUnlocked();

    if (privRenderAllowed) {
      window.__ayPrivateRuntime.draw(targetCtx, {
        style: state.style,
        analysis: { freq, time, peaks },
        timeSec: tSec,
        t: tSec,
        W, H, U, cx, cy, r,
        width: W,
        height: H,
        sizePct: sizeVal,
        sensPct: +$('sens').value,
        reactionPct: +$('react').value,
        glowPct: glowVal,
        reaction,
        glow: glowVal,
        avg, bass, mid, treble,
        c1: state.c1,
        c2: state.c2,
        paletteName: state.paletteName || '',
        posX: +$('posX').value / 100,
        posY: +$('posY').value / 100,
        isExport: !!state.exporting
      });
    } else if (isProPreset && proRenderAllowed && typeof drawNewProPreset === 'function') {
      drawNewProPreset(targetCtx, {
        style: state.style,
        t: tSec,
        W, H, U, cx, cy, r,
        freq, time, peaks, avg, bass, mid, treble,
        reaction, glow: glowVal, c1: state.c1, c2: state.c2,
        hpColor: state.hpColor,
        hpGlow: state.hpGlow,
        customText: state.customText,
        logoImg: state.logo,
        logoOpts: state.logoOpts,
        isExport: !!state.exporting
      });
    } else {
      drawVisualizerPreset(targetCtx, {
        style: (isProPreset || isPrivPreset) ? 'NCS Circle' : state.style,
        t: tSec,
        W, H, U, cx, cy, r,
        freq, time, peaks, avg, bass, mid, treble,
        reaction, glow: glowVal, c1: state.c1, c2: state.c2
      });
    }

    // 3. Cover / Center Image (aspect-preserving center crop!)
    if (state.cover) {
      const s = Math.min(W, H) * 0.23 * (sizeVal / 48) * 0.9;
      const clampedS = Math.max(80 * U, Math.min(Math.min(W, H) * 0.42, s));
      const im = state.cover;
      const sc = Math.max(clampedS / im.width, clampedS / im.height);
      const iw = im.width * sc;
      const ih = im.height * sc;
      targetCtx.save();
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, clampedS / 2, 0, Math.PI * 2);
      targetCtx.clip();
      targetCtx.drawImage(im, cx - iw / 2, cy - ih / 2, iw, ih);
      targetCtx.restore();
      const ringGrad = targetCtx.createLinearGradient(cx - clampedS / 2, cy - clampedS / 2, cx + clampedS / 2, cy + clampedS / 2);
      ringGrad.addColorStop(0, state.c1);
      ringGrad.addColorStop(1, state.c2);
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, clampedS / 2, 0, Math.PI * 2);
      targetCtx.strokeStyle = ringGrad;
      targetCtx.lineWidth = Math.max(3, 5 * U);
      targetCtx.stroke();
    }

    // 4. Title & Artist Text (scaled cleanly for 720p, 1080p, 9:16, 1:1)
    if ($('showText').value === 'yes') {
      const title = $('title').value.trim();
      const artist = $('artist').value.trim();
      const fs = Math.round(34 * (+$('textSize').value / 100) * U);
      targetCtx.save();
      targetCtx.textAlign = 'left';
      targetCtx.fillStyle = $('textColor').value;
      targetCtx.shadowColor = 'rgba(0,0,0,0.85)';
      targetCtx.shadowBlur = 10 * U;
      const padX = Math.round(42 * U);
      if (title) {
        targetCtx.font = `800 ${fs}px system-ui,-apple-system,Segoe UI,Roboto,sans-serif`;
        targetCtx.fillText(title, padX, H - Math.round(78 * U), W - padX * 2);
      }
      if (artist) {
        targetCtx.font = `600 ${Math.round(fs * 0.5)}px system-ui,-apple-system,Segoe UI,Roboto,sans-serif`;
        targetCtx.fillStyle = $('textColor').value;
        targetCtx.globalAlpha = 0.88;
        targetCtx.fillText(artist, padX + 2 * U, H - Math.round(40 * U), W - padX * 2);
      }
      targetCtx.restore();
    }

    // 5. User Uploaded Logo (aspect-preserving contain fit — skipped when LOGO REACTOR owns center logo!)
    if ($('showLogo').value === 'yes' && state.logo && !(isProPreset && proRenderAllowed && state.style === 'LOGO REACTOR')) {
      const box = Math.round(92 * U);
      const im = state.logo;
      const sc = Math.min(box / im.width, box / im.height);
      const lw = im.width * sc;
      const lh = im.height * sc;
      const margin = Math.round(30 * U);
      targetCtx.drawImage(im, W - margin - lw, margin, lw, lh);
    }

    // 5b. Optional Custom Text Overlay (Pro-only, separate from Kinetic Typography preset)
    if ((proRenderAllowed || privRenderAllowed) && state.customText && state.customText.show && state.style !== 'KINETIC TYPOGRAPHY' && typeof drawCustomTextOverlay === 'function') {
      drawCustomTextOverlay(targetCtx, W, H, U, state.customText, {
        reactive: false, bass, mid, reaction, t: tSec, c1: state.c1, c2: state.c2
      });
    }

    // 6. Synced Lyrics Overlay (reads exact tSec — works in offline export!)
    if (state.lyricEntries.length > 0) {
      drawLyricsOverlay(targetCtx, W, H, U, tSec);
    }
  }

  // --- Live Preview Loop ---
  function getLiveAnalysis() {
    const analyser = window._analyser;
    if (!analyser || !window._freq) return null;
    analyser.getByteFrequencyData(window._freq);
    analyser.getByteTimeDomainData(window._time);
    const freq = window._freq;
    const len = freq.length;
    const sr = window._ac ? window._ac.sampleRate : 44100;
    const hzPerBin = sr / (analyser.fftSize || 2048);

    let sumAll = 0, sB = 0, cB = 0, sM = 0, cM = 0, sT = 0, cT = 0;
    for (let i = 0; i < len; i++) {
      const v = freq[i] / 255;
      sumAll += v;
      const hz = i * hzPerBin;
      if (hz >= 20 && hz < 180) { sB += v; cB++; }
      else if (hz >= 180 && hz < 2200) { sM += v; cM++; }
      else if (hz >= 2200 && hz < 12000) { sT += v; cT++; }
    }
    const peaks = window._peaks;
    for (let i = 0; i < 64; i++) {
      const v = typeof aySpec === 'function' ? aySpec(freq, i / 64, 0.55) : (freq[Math.floor((i / 64) * (len * 0.55))] / 255);
      if (v >= peaks[i]) peaks[i] = v;
      else peaks[i] = Math.max(0, peaks[i] - 0.015);
    }
    return {
      freq,
      time: window._time,
      peaks,
      avg: sumAll / len,
      bass: cB ? sB / cB : 0,
      mid: cM ? sM / cM : 0,
      treble: cT ? sT / cT : 0
    };
  }

  // Pre-allocated deterministic idle preview spectrum (used ONLY when paused/no song is playing —
  // real audio playback and offline export ALWAYS use genuine FFT/PCM audio analysis!)
  const _idleFreq = new Uint8Array(128);
  const _idleTime = new Uint8Array(128);
  const _idlePeaks = new Float32Array(64);
  function getIdlePreviewAnalysis(tSec) {
    const beat = 0.5 + 0.5 * Math.sin(tSec * 3.1);
    const pulse = 0.42 + 0.34 * Math.pow(beat, 1.8);
    let sum = 0;
    for (let i = 0; i < 128; i++) {
      const f = i / 127;
      const shape = Math.exp(-f * 1.45) * (0.58 + 0.42 * Math.sin(i * 0.42 + tSec * 2.8));
      const val = Math.max(18, Math.min(245, Math.round((0.32 + 0.68 * shape * (0.65 + 0.55 * beat)) * 235)));
      _idleFreq[i] = val;
      sum += val / 255;
      _idleTime[i] = Math.round(128 + 56 * Math.sin(i * 0.34 + tSec * 4.2) * (0.6 + 0.4 * beat));
    }
    for (let i = 0; i < 64; i++) {
      _idlePeaks[i] = Math.min(1, (_idleFreq[i * 2] / 255) * 1.05);
    }
    return {
      freq: _idleFreq,
      time: _idleTime,
      peaks: _idlePeaks,
      avg: sum / 128,
      bass: pulse,
      mid: 0.38 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 2.1 + 1.0)),
      treble: 0.30 + 0.24 * (0.5 + 0.5 * Math.cos(tSec * 3.7))
    };
  }

  let liveLastUi = 0;
  let liveLastFrame = 0;
  function isAnyModalOpen() {
    const a = $('authModal'), p = $('pricingModal'), f = $('feedbackModal');
    return (a && !a.hidden) || (p && !p.hidden) || (f && !f.hidden);
  }
  function loop(ts) {
    // Pause preview rendering during offline export, hidden tab, minimized preview, or open modal to prevent Android hang!
    const prevMin = $('previewPanel') && $('previewPanel').classList.contains('is-minimized');
    if (!state.exporting && !document.hidden && !prevMin && !isAnyModalOpen()) {
      const isPlaying = !!(audio.src && !audio.paused);
      const minGap = isPlaying ? 0 : 66; // ~15 FPS when paused/idle, full smooth FPS when playing
      if (state._forcePreviewRedraw || ts - liveLastFrame >= minGap) {
        state._forcePreviewRedraw = false;
        liveLastFrame = ts;
        const mediaTime = (isPlaying && audio.src) ? getLivePlaybackTime() : ((ts || 0) * 0.001);
        const liveAnalysis = (isPlaying && window._analyser) ? getLiveAnalysis() : getIdlePreviewAnalysis(mediaTime);
        renderScene(ctx, canvas.width, canvas.height, mediaTime, liveAnalysis, previewBgCache);

        if (ts - liveLastUi > 80) {
          liveLastUi = ts;
          const dur = audio.duration || (state.audioBuffer ? state.audioBuffer.duration : 0);
          if (dur) {
            const clk = fmt(audio.currentTime) + ' / ' + fmt(dur);
            const pctStr = Math.min(100, (audio.currentTime / dur) * 100) + '%';
            $('clock').textContent = clk;
            $('progress').style.width = pctStr;
            $('seek').value = Math.round(Math.min(1, audio.currentTime / dur) * 1000);
            if ($('dockClock')) $('dockClock').textContent = clk;
            if ($('dockProgress')) $('dockProgress').style.width = pctStr;
          }
          if (state.lines.length && !$('lyrics').hidden) {
            const { activeLineIdx, wordIdx } = findActiveLyric(mediaTime);
            renderLyricsPreviewList(activeLineIdx, wordIdx);
          }
        }
        if (state.duration && audio.currentTime >= selectedDuration() && isPlaying) {
          audio.pause();
        }
      }
    }
    requestAnimationFrame(loop);
  }

  // --- Pinned / Frozen Live Preview Dock (keeps canvas visible while scrolling settings!) ---
  const PIN_PREVIEW_KEY = 'ay_mv_pin_preview_v1';
  let previewPinned = true;
  try {
    if (localStorage.getItem(PIN_PREVIEW_KEY) === '0') previewPinned = false;
  } catch (_) {}

  const pinBtn = $('pinPreviewBtn');
  const dockUnpinBtn = $('dockUnpin');
  const previewSlot = $('previewSlot');
  const previewDock = $('previewDock');
  const previewDockBar = $('previewDockBar');
  const brandHeader = document.querySelector('.brand');
  let dockActive = false;

  function updatePinButtonUi() {
    if (!pinBtn) return;
    pinBtn.classList.toggle('active', previewPinned);
    pinBtn.setAttribute('aria-pressed', previewPinned ? 'true' : 'false');
    pinBtn.textContent = previewPinned ? '📌 Pinned' : '📌 Pin';
  }

  function setPreviewPinned(nextVal) {
    previewPinned = !!nextVal;
    try { localStorage.setItem(PIN_PREVIEW_KEY, previewPinned ? '1' : '0'); } catch (_) {}
    updatePinButtonUi();
    syncPreviewDock();
  }

  let _lastDockTop = -1;
  let _dockRafPending = false;
  function syncPreviewDock() {
    if (!previewSlot || !previewDock || !previewDockBar) return;
    const prevPanel = $('previewPanel');
    const isPrevMin = prevPanel && prevPanel.classList.contains('is-minimized');
    if (!previewPinned || isPrevMin || document.body.classList.contains('intro-lock')) {
      if (dockActive) {
        previewDock.classList.remove('is-docked');
        previewDockBar.hidden = true;
        previewSlot.style.minHeight = '';
        dockActive = false;
      }
      return;
    }
    const headerBottom = brandHeader ? Math.round(brandHeader.getBoundingClientRect().bottom) : 70;
    const desiredTop = headerBottom + 6;
    if (desiredTop !== _lastDockTop) {
      _lastDockTop = desiredTop;
      previewDock.style.top = desiredTop + 'px';
    }
    const slotTop = previewSlot.getBoundingClientRect().top;
    // Hysteresis stops rapid dock/undock oscillation near threshold
    if (!dockActive && slotTop < headerBottom - 8) {
      previewSlot.style.minHeight = Math.max(120, previewDock.offsetHeight) + 'px';
      previewDock.classList.add('is-docked');
      previewDockBar.hidden = false;
      dockActive = true;
    } else if (dockActive && slotTop > headerBottom + 12) {
      previewDock.classList.remove('is-docked');
      previewDockBar.hidden = true;
      previewSlot.style.minHeight = '';
      dockActive = false;
    }
  }
  function scheduleSyncPreviewDock() {
    if (_dockRafPending) return;
    _dockRafPending = true;
    requestAnimationFrame(() => {
      _dockRafPending = false;
      syncPreviewDock();
    });
  }

  // --- Minimize / Expand Panels 1, 2, 3, 4 & Presets Grid ---
  const PANEL_MIN_KEY = 'ay_mv_panel_min_v1';
  let panelMinState = {};
  try {
    const raw = localStorage.getItem(PANEL_MIN_KEY);
    if (raw) panelMinState = JSON.parse(raw) || {};
  } catch (_) {}

  function refreshPanelSummaries() {
    const upSum = $('uploadSummary');
    if (upSum) {
      const fName = state.audioFile ? state.audioFile.name : '';
      const t = ($('title') && $('title').value.trim()) || '';
      upSum.textContent = fName ? (t && t !== 'Your Song Title' ? t : fName) : 'No song';
    }
    const setSum = $('settingsSummary');
    if (setSum) setSum.textContent = state.style || 'NCS Circle';
    const exSum = $('exportSummary');
    if (exSum) {
      const q = ($('quality') && $('quality').value) || '720';
      const fps = ($('fps') && $('fps').value) || '24';
      exSum.textContent = `${q}p · ${fps} FPS`;
    }
  }

  function setPanelMinimized(panelId, minimized) {
    const panel = $(panelId);
    if (!panel) return;
    panel.classList.toggle('is-minimized', !!minimized);
    const btn = document.querySelector(`[data-min-panel="${panelId}"]`);
    if (btn) {
      btn.setAttribute('aria-expanded', minimized ? 'false' : 'true');
      btn.textContent = minimized ? '+ Expand' : '− Minimize';
    }
    const sumMap = {
      uploadPanel: 'uploadSummary',
      previewPanel: 'previewSummary',
      settingsPanel: 'settingsSummary',
      exportPanel: 'exportSummary'
    };
    const sumEl = $(sumMap[panelId]);
    if (sumEl) sumEl.hidden = !minimized;
    panelMinState[panelId] = !!minimized;
    try { localStorage.setItem(PANEL_MIN_KEY, JSON.stringify(panelMinState)); } catch (_) {}
    refreshPanelSummaries();
    syncPreviewDock();
  }

  document.querySelectorAll('[data-min-panel]').forEach(btn => {
    const pid = btn.dataset.minPanel;
    if (panelMinState[pid]) setPanelMinimized(pid, true);
    btn.onclick = () => {
      const p = $(pid);
      if (p) setPanelMinimized(pid, !p.classList.contains('is-minimized'));
    };
  });

  // Hide/Show the 26-preset grid inside Step 3 Styles tab so sliders sit right below the preview!
  const presetsToggleBtn = $('togglePresetsGrid');
  if (presetsToggleBtn && presetsEl) {
    const applyPresetsCollapsed = (collapsed) => {
      presetsEl.hidden = !!collapsed;
      presetsToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      presetsToggleBtn.textContent = collapsed ? '+ Show presets' : '− Hide presets';
      panelMinState._presetsCollapsed = !!collapsed;
      try { localStorage.setItem(PANEL_MIN_KEY, JSON.stringify(panelMinState)); } catch (_) {}
    };
    if (panelMinState._presetsCollapsed) applyPresetsCollapsed(true);
    presetsToggleBtn.onclick = () => applyPresetsCollapsed(!presetsEl.hidden);
  }
  const newPresetsToggleBtn = $('toggleNewPresetsGrid');
  if (newPresetsToggleBtn && newPresetsEl) {
    const applyNewPresetsCollapsed = (collapsed) => {
      newPresetsEl.hidden = !!collapsed;
      newPresetsToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      newPresetsToggleBtn.textContent = collapsed ? '+ Show new' : '− Hide new';
      panelMinState._newPresetsCollapsed = !!collapsed;
      try { localStorage.setItem(PANEL_MIN_KEY, JSON.stringify(panelMinState)); } catch (_) {}
    };
    if (panelMinState._newPresetsCollapsed) applyNewPresetsCollapsed(true);
    newPresetsToggleBtn.onclick = () => applyNewPresetsCollapsed(!newPresetsEl.hidden);
  }
  if ($('c1')) $('c1').addEventListener('change', refreshProThumbnails);
  if ($('c2')) $('c2').addEventListener('change', refreshProThumbnails);
  if ($('quality')) $('quality').addEventListener('change', refreshPanelSummaries);
  if ($('fps')) $('fps').addEventListener('change', refreshPanelSummaries);
  if ($('title')) $('title').addEventListener('input', refreshPanelSummaries);
  refreshPanelSummaries();

  if (pinBtn) pinBtn.onclick = () => setPreviewPinned(!previewPinned);
  if (dockUnpinBtn) dockUnpinBtn.onclick = () => setPreviewPinned(false);
  updatePinButtonUi();
  window.addEventListener('scroll', scheduleSyncPreviewDock, { passive: true });
  window.addEventListener('resize', () => {
    _lastDockTop = -1;
    if (dockActive && previewSlot) {
      previewDock.classList.remove('is-docked');
      previewDockBar.hidden = true;
      previewSlot.style.minHeight = '';
      previewDock.style.top = '';
      dockActive = false;
    }
    scheduleSyncPreviewDock();
  }, { passive: true });

  applyPreviewCanvasRatio();
  syncPreviewDock();
  requestAnimationFrame(loop);

  // --- Capability Badge & Disk Save Toggle ---
  async function refreshCapabilityBadge() {
    const badge = $('codecBadge');
    const txt = $('codecBadgeText');
    const dims = getExportDimensions(state.ratio, +$('quality').value || 720);
    const fps = Math.min(30, Math.max(24, +$('fps').value || 24));
    const pref = $('formatPref').value || 'auto';
    const tier = $('bitrateTier').value || 'balanced';
    const probe = await selectOfflineCodecPair(pref, dims.width, dims.height, fps, tier);

    if (probe.ok) {
      badge.classList.remove('warn');
      txt.textContent = `Offline WebCodecs Ready · ${probe.label} (${dims.width}×${dims.height} @ ${fps} FPS)`;
      $('export').disabled = state.exporting;
    } else {
      badge.classList.add('warn');
      txt.textContent = 'Offline WebCodecs unavailable — check message below';
      if (!state.exporting) setMsg(probe.reason, true);
    }

    // Show desktop direct-to-disk toggle if supported
    const diskRow = $('diskSaveWrap');
    if (diskRow) {
      diskRow.hidden = typeof window.showSaveFilePicker !== 'function';
    }
  }
  refreshCapabilityBadge();

  function sanitizeFilename(s) {
    return (s || 'AY-Music-Visualizer')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'AY-Music-Visualizer';
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 MB';
    return (bytes / 1024 / 1024).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2) + ' MB';
  }

  function clearPreviousResult() {
    if (state.lastResultUrl) {
      try { URL.revokeObjectURL(state.lastResultUrl); } catch (_) {}
      state.lastResultUrl = null;
    }
    state.lastResultFile = null;
    $('exportResult').hidden = true;
  }

  function showExportResult(res) {
    clearPreviousResult();
    const qLabel = res.height >= 1080 || res.width >= 1920 ? '1080p' : '720p';
    const name = `${sanitizeFilename($('title').value)}-${qLabel}-${res.fps}fps.${res.ext}`;
    state.lastResultName = name;

    const note = res.universal === false
      ? ' (Opus audio inside MP4; WebM or an AAC-capable browser gives wider gallery support)'
      : '';
    $('exportResultTitle').textContent = res.wroteToDisk
      ? `Saved directly to disk · ${res.codecLabel}`
      : `Offline export complete · ${res.codecLabel}`;
    $('exportResultInfo').textContent =
      `Duration: ${fmtMs(res.durationSec)} · ${res.width}×${res.height} @ ${res.fps} FPS · ` +
      `${res.exactFrames} frames · ${res.encodedAudioChunks} audio chunks · ` +
      (res.wroteToDisk ? 'Streamed to file' : formatBytes(res.sizeBytes)) +
      ` · Rendered in ${res.elapsedSec.toFixed(1)}s${note}`;

    const dlBtn = $('downloadResult');
    const shBtn = $('shareResult');

    if (res.blob) {
      const url = URL.createObjectURL(res.blob);
      state.lastResultUrl = url;
      dlBtn.hidden = false;
      dlBtn.onclick = () => {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
      // Trigger automatic download cleanly
      dlBtn.click();

      // Web Share API (great on Android Chrome for saving to Gallery/WhatsApp!)
      try {
        const f = new File([res.blob], name, { type: res.mime });
        state.lastResultFile = f;
        shBtn.hidden = !(navigator.canShare && navigator.canShare({ files: [f] }));
        shBtn.onclick = async () => {
          try {
            await navigator.share({ files: [f], title: $('title').value || 'AY Music Visualizer' });
          } catch (_) {}
        };
      } catch (_) {
        shBtn.hidden = true;
      }
    } else {
      dlBtn.hidden = true;
      shBtn.hidden = true;
    }

    $('exportResult').hidden = false;
  }

  // --- Cancel Export ---
  $('cancelExport').onclick = () => {
    if (state.abortCtrl) {
      state.abortCtrl.abort();
      $('cancelExport').disabled = true;
      $('exportStatus').textContent = 'Cancelling export & releasing memory…';
    }
  };

  // --- Main Offline Export Trigger (NO MediaRecorder fallback!) ---
  $('export').onclick = async () => {
    if (state.exporting) return;
    if (!state.audioFile && !state.audioBuffer) {
      setMsg('Please upload a song before exporting.', true);
      return;
    }

    // Strict WebCodecs check — NO silent fallback to real-time MediaRecorder!
    const avail = getWebCodecsAvailability();
    if (!avail.supported) {
      setMsg(
        'Offline WebCodecs export is NOT supported in this browser or context. ' +
        'Real-time MediaRecorder fallback is intentionally disabled. ' +
        'Please open this app over HTTPS or localhost in an updated Chrome, Edge, or Android Chrome browser.',
        true
      );
      $('exportStatus').textContent = 'Unsupported browser — offline encoding required';
      return;
    }

    // Strict backend verification for private owner & Pro (> ₹49) presets.
    // Lock result for the duration of this export so a mid-export refresh never interrupts it!
    const isPrivPresetExport = Boolean(window.__ayPrivateRuntime && window.__ayPrivateRuntime.isPrivatePreset(state.style));
    const isProPresetExport = !isPrivPresetExport && typeof isNewProPreset === 'function' && isNewProPreset(state.style);
    let exportProAuth = false;
    let exportPrivAuth = false;
    if (isPrivPresetExport) {
      if (!window.AY_PRO_AUTH || typeof window.AY_PRO_AUTH.authorizePrivateExport !== 'function') {
        setMsg('Access denied.', true);
        $('exportStatus').textContent = 'Access denied';
        return;
      }
      $('exportStatus').textContent = 'Verifying authorization…';
      const auth = await window.AY_PRO_AUTH.authorizePrivateExport(state.style);
      if (!auth || !auth.authorized) {
        setMsg('Access denied.', true);
        $('exportStatus').textContent = 'Access denied';
        return;
      }
      $('exportStatus').textContent = 'Preparing assets…';
      await window.__ayPrivateRuntime.ensureLoaded(state.style);
      exportPrivAuth = true;
    } else if (isProPresetExport) {
      if (!window.AY_PRO_AUTH || typeof window.AY_PRO_AUTH.authorizeExport !== 'function') {
        setMsg(`${state.style} requires backend Pro verification (active paid plan above ₹49).`, true);
        $('exportStatus').textContent = 'Pro subscription required';
        return;
      }
      $('exportStatus').textContent = 'Verifying Pro subscription…';
      const auth = await window.AY_PRO_AUTH.authorizeExport(true);
      if (!auth || !auth.authorized) {
        const reason = (auth && auth.reason) ? auth.reason : `${state.style} requires an active Pro subscription priced above ₹49.`;
        setMsg(reason, true);
        $('exportStatus').textContent = 'Pro subscription required (> ₹49)';
        if (typeof window.AY_PRO_AUTH.openUpgradeForPreset === 'function') {
          window.AY_PRO_AUTH.openUpgradeForPreset(state.style);
        }
        return;
      }
      exportProAuth = true;
    } else if (isProUnlocked()) {
      // Allow optional Custom Text overlay on existing presets for active Pro subscribers
      exportProAuth = true;
    }

    const btn = $('export');
    const cancelBtn = $('cancelExport');
    const progWrap = $('exportProgressWrap');
    const progEl = $('exportProgress');
    let wakeLock = null;
    let writableStream = null;
    const ctrl = new AbortController();
    state.abortCtrl = ctrl;
    state.exporting = true;
    state._activeExportProAuthorized = exportProAuth;
    state._activeExportPrivAuthorized = exportPrivAuth;
    btn.disabled = true;
    cancelBtn.hidden = false;
    cancelBtn.disabled = false;
    progWrap.hidden = false;
    progEl.removeAttribute('value'); // indeterminate during decode/setup
    clearPreviousResult();
    setMsg('');

    try {
      // Pause live audio if playing
      if (!audio.paused) audio.pause();

      // Ensure decoded PCM buffer exists
      if (!state.audioBuffer) {
        $('exportStatus').textContent = 'Decoding audio buffer…';
        state.audioBuffer = await decodeAudioFile(state.audioFile);
      }

      const dur = selectedDuration();
      if (!dur || !isFinite(dur)) throw new Error('Song duration could not be read.');

      const fps = Math.min(30, Math.max(24, +$('fps').value || 24));
      const shortEdge = +$('quality').value || 720;
      const dims = getExportDimensions(state.ratio, shortEdge);
      const formatPref = $('formatPref').value || 'auto';
      const bitrateTier = $('bitrateTier').value || 'balanced';

      // Verify WebCodecs config BEFORE opening file picker or encoding
      const probe = await selectOfflineCodecPair(formatPref, dims.width, dims.height, fps, bitrateTier);
      if (!probe.ok) {
        throw new Error(probe.reason);
      }

      // Optional desktop direct-to-disk streaming (File System Access API)
      const wantDisk = $('diskSave') && $('diskSave').checked && typeof window.showSaveFilePicker === 'function';
      if (wantDisk) {
        const qLabel = shortEdge >= 1080 ? '1080p' : '720p';
        const suggestedName = `${sanitizeFilename($('title').value)}-${qLabel}-${fps}fps.${probe.ext}`;
        const handle = await window.showSaveFilePicker({
          suggestedName,
          types: [{
            description: probe.container === 'mp4' ? 'MP4 Video' : 'WebM Video',
            accept: { [probe.mime]: ['.' + probe.ext] }
          }]
        });
        writableStream = await handle.createWritable();
      }

      if ('wakeLock' in navigator) {
        try { wakeLock = await navigator.wakeLock.request('screen'); } catch (_) {}
      }

      exportBgCache.key = '';
      $('exportStatus').textContent = `Starting offline render · ${probe.label}…`;

      const res = await exportOfflineVideo({
        audioBuffer: state.audioBuffer,
        durationSec: dur,
        width: dims.width,
        height: dims.height,
        fps,
        formatPref,
        bitrateTier,
        writableStream,
        signal: ctrl.signal,
        renderFrameFn: (eCtx, eW, eH, tSec, analysis) => {
          renderScene(eCtx, eW, eH, tSec, analysis, exportBgCache);
        },
        onProgress: (info) => {
          const pct = Math.max(0, Math.min(100, info.percent));
          progEl.value = pct;
          $('statFrames').textContent = `${info.frame} / ${info.totalFrames}`;
          $('statPct').textContent = `${pct.toFixed(0)}%`;
          $('statEta').textContent = info.etaSec !== null && isFinite(info.etaSec) ? fmt(info.etaSec) : '—';
          $('statSize').textContent = info.bytesWritten ? formatBytes(info.bytesWritten) : '0 MB';

          if (info.phase === 'audio') {
            $('exportStatus').textContent = `Encoding audio (${info.codecLabel}) · ${pct.toFixed(0)}%`;
          } else if (info.phase === 'video') {
            const spd = info.speed > 0 ? ` · ${info.speed.toFixed(2)}×` : '';
            $('exportStatus').textContent = `Rendering & encoding offline · ${info.frame}/${info.totalFrames} frames${spd}`;
          } else {
            $('exportStatus').textContent = 'Finalizing container metadata & muxing…';
          }
        }
      });

      progEl.value = 100;
      $('statPct').textContent = '100%';
      $('exportStatus').textContent = `Export complete · ${res.codecLabel} · ${res.wroteToDisk ? 'saved to disk' : formatBytes(res.sizeBytes)}`;
      showExportResult(res);
      if (typeof window.AY_CLOUD_LOG === 'function') {
        window.AY_CLOUD_LOG('export_complete', {
          detail: `${res.width}x${res.height}@${res.fps}fps ${fmtMs(res.durationSec)} ${res.ext}`
        });
      }
      setMsg(`Offline export finished in ${res.elapsedSec.toFixed(1)}s (${res.exactFrames} frames, exact duration ${fmtMs(res.durationSec)}).`);
    } catch (err) {
      if (writableStream) {
        try { await writableStream.abort(); } catch (_) {}
      }
      if (err && err.name === 'AbortError') {
        $('exportStatus').textContent = 'Export cancelled — memory cleared';
        setMsg('Export cancelled cleanly. All encoders and frame buffers were released.');
      } else {
        $('exportStatus').textContent = 'Export failed — see message below';
        setMsg('Offline export failed: ' + (err && err.message ? err.message : String(err)), true);
      }
      progWrap.hidden = true;
    } finally {
      if (wakeLock) {
        try { await wakeLock.release(); } catch (_) {}
      }
      exportBgCache.canvas = null;
      exportBgCache.key = '';
      state.abortCtrl = null;
      state.exporting = false;
      state._activeExportProAuthorized = false;
      state._activeExportPrivAuthorized = false;
      btn.disabled = false;
      cancelBtn.hidden = true;
      cancelBtn.disabled = false;
    }
  };

  // Expose controlled test API for automated verification (NO Pro auth bypass!)
  window.__AY_TEST__ = {
    getPresets: () => [...AY_PRESETS],
    getNewPresets: () => (typeof AY_NEW_PRESET_NAMES !== 'undefined' ? [...AY_NEW_PRESET_NAMES] : []),
    isProUnlocked,
    selectPreset,
    getState: () => ({
      style: state.style,
      ratio: state.ratio,
      duration: state.duration,
      hasAudioBuffer: !!state.audioBuffer,
      audioDuration: state.audioBuffer ? state.audioBuffer.duration : 0,
      lyricCount: state.lyricEntries.length,
      lyricsHasWordSync: state.lyricsHasWordSync,
      hasLogo: !!state.logo,
      proUnlocked: isProUnlocked(),
      customText: { ...state.customText },
      defaults: {
        react: +$('react').value,
        size: +$('size').value,
        sens: +$('sens').value,
        glow: +$('glow').value
      }
    }),
    loadDemoSong: () => loadDemoSong(true),
    loadSyntheticDurationAudio: async (sec = 60, sr = 44100) => {
      const f = createDemoSongWav(sec, sr);
      await loadAudioFile(f, { isDemo: true, title: `Synth ${sec}s Test`, artist: 'AY Test' });
      return state.audioBuffer ? state.audioBuffer.duration : 0;
    },
    renderTestFrame: (presetName, tSec = 4.2) => {
      selectPreset(presetName);
      let analysis = null;
      if (state.audioBuffer) {
        const an = new OfflineAnalyzer(state.audioBuffer, 2048);
        analysis = an.analyzeAt(tSec, 0.25);
      }
      renderScene(ctx, canvas.width, canvas.height, tSec, analysis, previewBgCache);
      return canvas.toDataURL('image/png');
    },
    renderTestFrameAtTime: (tSec = 4.2) => {
      let analysis = null;
      if (state.audioBuffer) {
        const an = new OfflineAnalyzer(state.audioBuffer, 2048);
        analysis = an.analyzeAt(tSec, 0.25);
      }
      const t0 = performance.now();
      renderScene(ctx, canvas.width, canvas.height, tSec, analysis, previewBgCache);
      const ms = performance.now() - t0;
      return { dataUrl: canvas.toDataURL('image/png'), ms, style: state.style };
    },
    probeCodecs: (fmtPref, shortEdge, fps) => {
      const d = getExportDimensions(state.ratio, shortEdge);
      return selectOfflineCodecPair(fmtPref, d.width, d.height, fps, $('bitrateTier').value || 'balanced');
    },
    runOfflineExportToBase64: async ({ durationSec, shortEdge = 720, fps = 24, formatPref = 'auto', bitrateTier = 'balanced' }) => {
      if (!state.audioBuffer) throw new Error('No audioBuffer loaded');
      const isPrivPresetExport = Boolean(window.__ayPrivateRuntime && window.__ayPrivateRuntime.isPrivatePreset(state.style));
      const isProPresetExport = !isPrivPresetExport && typeof isNewProPreset === 'function' && isNewProPreset(state.style);
      let exportProAuth = false;
      let exportPrivAuth = false;
      if (isPrivPresetExport) {
        const auth = (window.AY_PRO_AUTH && window.AY_PRO_AUTH.authorizePrivateExport)
          ? await window.AY_PRO_AUTH.authorizePrivateExport(state.style)
          : { authorized: false };
        if (!auth || !auth.authorized) throw new Error('Access denied');
        await window.__ayPrivateRuntime.ensureLoaded(state.style);
        exportPrivAuth = true;
      } else if (isProPresetExport) {
        const auth = window.AY_PRO_AUTH ? await window.AY_PRO_AUTH.authorizeExport(true) : { authorized: false };
        if (!auth || !auth.authorized) throw new Error('Pro subscription required (> ₹49) for this preset.');
        exportProAuth = true;
      } else if (isProUnlocked()) {
        exportProAuth = true;
      }
      const d = getExportDimensions(state.ratio, shortEdge);
      exportBgCache.key = '';
      state.exporting = true;
      state._activeExportProAuthorized = exportProAuth;
      state._activeExportPrivAuthorized = exportPrivAuth;
      let res;
      try {
        res = await exportOfflineVideo({
          audioBuffer: state.audioBuffer,
          durationSec,
          width: d.width,
          height: d.height,
          fps,
          formatPref,
          bitrateTier,
          renderFrameFn: (eCtx, eW, eH, tSec, analysis) => {
            renderScene(eCtx, eW, eH, tSec, analysis, exportBgCache);
          }
        });
      } finally {
        state.exporting = false;
        state._activeExportProAuthorized = false;
        state._activeExportPrivAuthorized = false;
      }
      const buf = await res.blob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let bin = '';
      const step = 0x8000;
      for (let i = 0; i < bytes.length; i += step) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
      }
      return {
        ext: res.ext,
        mime: res.mime,
        codecLabel: res.codecLabel,
        width: res.width,
        height: res.height,
        fps: res.fps,
        durationSec: res.durationSec,
        exactFrames: res.exactFrames,
        encodedVideoChunks: res.encodedVideoChunks,
        encodedAudioChunks: res.encodedAudioChunks,
        sizeBytes: res.sizeBytes,
        elapsedSec: res.elapsedSec,
        peakVideoQueue: res.peakVideoQueue,
        b64: btoa(bin)
      };
    }
  };

  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('[data-yt-play]');
    if (!btn) return;
    const id = btn.getAttribute('data-yt-play');
    const title = btn.getAttribute('data-yt-title') || 'YouTube Video';
    const url = btn.getAttribute('data-yt-url') || '';
    if (!id) return;
    if (window.top !== window.self && url) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&playsinline=1&autoplay=1`;
    iframe.title = title;
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    btn.replaceChildren(iframe);
  });
})();
