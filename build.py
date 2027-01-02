#!/usr/bin/env python3
"""Bundle src/* + vendored mp4-muxer & webm-muxer + original AY logo into one standalone HTML file."""
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
LOGO_DATA_URL = 'data:image/png;base64,' + base64.b64encode((ROOT / 'ay-logo.png').read_bytes()).decode('ascii')

css = (SRC / 'styles.css').read_text(encoding='utf-8')
mp4_muxer = (ROOT / 'vendor/mp4-muxer.js').read_text(encoding='utf-8')
webm_muxer = (ROOT / 'vendor/webm-muxer.js').read_text(encoding='utf-8')
audio_fft = (SRC / 'audio_fft.js').read_text(encoding='utf-8')
presets = (SRC / 'presets.js').read_text(encoding='utf-8')
pro_presets = (SRC / 'pro_presets.js').read_text(encoding='utf-8')
export_engine = (SRC / 'export_engine.js').read_text(encoding='utf-8')
app_js = (SRC / 'app.js').read_text(encoding='utf-8')
intro_js = (SRC / 'intro.js').read_text(encoding='utf-8')
monetization_js = (SRC / 'monetization.js').read_text(encoding='utf-8')
pwa_js = (SRC / 'pwa.js').read_text(encoding='utf-8')

# Escape any accidental </script> sequences inside inlined JS
def safe_js(s: str) -> str:
    return s.replace('</script', '<\\/script')

_splash_logo_bytes = (ROOT / 'ay_audio_logo.png').read_bytes()
SPLASH_LOGO_DATA_URL = 'data:image/png;base64,' + base64.b64encode(_splash_logo_bytes).decode('ascii')

html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#061f24">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="AY Visualizer">
<link rel="manifest" href="/manifest.webmanifest?v=3.4">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png?v=3.4">
<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png?v=3.4">
<title>AY MUSIC VISUALIZER</title>
<style>
{css}
</style>
</head>
<body class="intro-lock">

<!-- EXACT AY AUDIO STUDIO SPLASH INTRO (3s centered logo -> FLIP glide into header) -->
<div id="ayIntro" class="ay-intro is-splash" role="dialog" aria-modal="true" aria-label="AY ALLFUN STUDIO Intro">
  <img id="ayIntroLogo" class="ay-intro-logo" src="{SPLASH_LOGO_DATA_URL}" alt="AY ALLFUN STUDIO" width="74" height="74">
  <span class="ay-intro-hint" aria-hidden="true">Tap anywhere to continue</span>
</div>

<div class="wrap">
<header class="brand">
  <img class="ay" src="{LOGO_DATA_URL}" alt="AY Allfun Studio logo">
  <div>
    <div class="brandname">AY MUSIC VISUALIZER</div>
    <div class="sub">BY AY ALLFUN STUDIO</div>
  </div>
  <div class="header-actions">
    <button type="button" id="openPricingBtn" class="pro-pill-btn">Go Pro</button>
    <div class="ay-profile-wrap" id="profileWrap" hidden>
      <button type="button" id="profileMenuBtn" class="ay-avatar-btn" aria-haspopup="menu" aria-expanded="false" aria-label="Account menu" title="Account">
        <span id="profileAvatarInitial">A</span>
      </button>
      <div id="profileMenuDropdown" class="ay-profile-menu" role="menu" hidden>
        <div class="ay-pm-head">
          <div class="ay-pm-avatar" id="pmAvatarCircle" aria-hidden="true">A</div>
          <div class="ay-pm-meta">
            <div class="ay-pm-name-row">
              <span id="pmUserName" class="ay-pm-name">User</span>
              <span id="accAdminPill" class="ay-pm-role" hidden>Admin</span>
            </div>
            <div id="accEmailText" class="ay-pm-email"></div>
          </div>
        </div>
        <div class="ay-pm-divider"></div>
        <button type="button" id="accCsvBtn" class="ay-pm-item csv" role="menuitem" hidden>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          <span>Export Users CSV</span>
        </button>
        <button type="button" id="signOutBtn" class="ay-pm-item logout" role="menuitem">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Logout / Sign Out</span>
        </button>
      </div>
    </div>
  </div>
</header>

<div id="installAppBar" class="install-app-bar" hidden>
  <div class="install-app-copy">
    <span class="install-app-title">Install AY Music Visualizer</span>
    <span class="install-app-hint" id="installAppHint">Add to your phone as a fast, full-screen app — no APK warning, instant updates.</span>
  </div>
  <div class="install-app-actions">
    <button type="button" id="pwaInstallBtn" class="install-app-btn">📲 Install App</button>
    <button type="button" id="dismissInstallBar" class="install-bar-close" aria-label="Dismiss">&times;</button>
  </div>
</div>

<section class="panel" id="uploadPanel">
  <div class="panel-head-row">
    <div class="panel-title-group">
      <h2>1. Upload your media</h2>
      <span class="panel-summary" id="uploadSummary" hidden></span>
    </div>
    <button type="button" class="panel-min-btn" data-min-panel="uploadPanel" aria-expanded="true">− Minimize</button>
  </div>
  <div class="panel-body">
  <div class="uploads">
    <div class="upload" data-drop="audio">
      <label for="audioFile">♫ Song / Audio</label>
      <input id="audioFile" type="file" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.webm,.3gp,.amr" hidden>
      <div class="filetools">
        <button type="button" class="upload-trigger" data-pick="audioFile">📁 Choose song</button>
      </div>
      <div id="audioStatus" class="upload-status">No song selected</div>
    </div>
    <div class="upload" data-drop="bg">
      <label for="bgFile">▧ Background image</label>
      <input id="bgFile" type="file" accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp" hidden>
      <div class="filetools">
        <button type="button" class="upload-trigger" data-pick="bgFile">📁 Choose image</button>
        <button type="button" id="removeBg">Remove background</button>
      </div>
      <div id="bgStatus" class="upload-status">Using gradient background</div>
    </div>
    <div class="upload" data-drop="cover">
      <label for="coverFile">Cover / Center image (optional)</label>
      <input id="coverFile" type="file" accept="image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp" hidden>
      <div class="filetools">
        <button type="button" class="upload-trigger" data-pick="coverFile">📁 Choose cover</button>
        <button type="button" id="removeCover">Remove cover</button>
      </div>
      <div id="coverStatus" class="upload-status">Optional</div>
    </div>
    <div class="upload" data-drop="logo">
      <label for="logoFile">Your logo (optional)</label>
      <input id="logoFile" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp,.gif,.svg" hidden>
      <div class="filetools">
        <button type="button" class="upload-trigger" data-pick="logoFile">📁 Choose logo</button>
        <button type="button" id="removeLogo">Remove logo</button>
      </div>
      <div id="logoUploadThumb" class="logo-thumb-box" hidden>
        <div class="logo-thumb-checker"><img id="logoThumbImg" alt="Uploaded logo preview"></div>
        <div style="min-width:0;flex:1">
          <div id="logoThumbName" class="upload-status ok" style="margin:0">Logo ready</div>
          <div class="upload-status" style="margin:2px 0 0">Transparency preserved</div>
        </div>
      </div>
      <div id="logoStatus" class="upload-status">Optional</div>
    </div>
  </div>
  <div class="fields">
    <label class="field"><span>SONG TITLE</span><input id="title" type="text" value="Your Song Title"></label>
    <label class="field"><span>ARTIST / CHANNEL</span><input id="artist" type="text" value="Artist Name"></label>
  </div>
  <p class="hint">Your own branding is optional in the exported video. AY branding stays in this app interface only.</p>
  </div>
</section>

<section class="panel" id="previewPanel">
  <div class="panel-head-row">
    <div class="panel-title-group">
      <h2>2. Live preview</h2>
      <span class="panel-summary" id="previewSummary" hidden>Hidden</span>
    </div>
    <div class="panel-head-actions">
      <button type="button" class="pin-preview-btn active" id="pinPreviewBtn" aria-pressed="true" title="Keep live preview pinned at top while scrolling settings">📌 Pinned</button>
      <button type="button" class="panel-min-btn" data-min-panel="previewPanel" aria-expanded="true">− Minimize</button>
    </div>
  </div>
  <div class="panel-body">
  <div id="previewSlot" class="preview-slot">
    <div id="previewDock" class="preview-dock">
      <div class="preview"><canvas id="stage" class="r-16-9" width="1280" height="720"></canvas></div>
      <div class="preview-dock-bar" id="previewDockBar" hidden>
        <button type="button" class="dock-btn primary" id="dockPlay" aria-label="Play or pause">▶ Play</button>
        <span class="dock-clock" id="dockClock">00:00 / 00:00</span>
        <div class="dock-progress"><i id="dockProgress"></i></div>
        <button type="button" class="dock-btn" id="dockUnpin" title="Unpin live preview">Unpin</button>
      </div>
    </div>
  </div>
  <div class="ratio-switch-bar" role="group" aria-label="Video aspect ratio">
    <span class="ratio-switch-label">VIDEO SIZE</span>
    <div class="ratio-switch-pills">
      <button type="button" class="ratio-pill active" data-ratio="16:9" title="Landscape 16:9 (1280×720 / 1920×1080)">
        <span class="ratio-ico r169" aria-hidden="true"></span>
        <span>16:9 YouTube</span>
      </button>
      <button type="button" class="ratio-pill" data-ratio="9:16" title="Vertical 9:16 (720×1280 / 1080×1920)">
        <span class="ratio-ico r916" aria-hidden="true"></span>
        <span>9:16 Shorts</span>
      </button>
    </div>
  </div>
  <div class="controls">
    <button type="button" class="btn primary" id="play">▶ Play</button>
    <button type="button" class="btn" id="stop">■ Stop</button>
    <span class="status" id="clock">00:00 / 00:00</span>
  </div>
  <div class="timeline"><i id="progress"></i></div>
  <div class="row">
    <div class="rangebox"><span class="smalllabel">VOLUME <strong id="volVal">100%</strong></span><input id="volume" class="range" type="range" min="0" max="100" value="100"></div>
    <div class="rangebox"><span class="smalllabel">PREVIEW SEEK</span><input id="seek" class="range" type="range" min="0" max="1000" value="0"></div>
  </div>
  </div>
</section>

<section class="panel" id="settingsPanel">
  <div class="panel-head-row">
    <div class="panel-title-group">
      <h2>3. Visualizer styles &amp; presets</h2>
      <span class="panel-summary" id="settingsSummary" hidden>NCS Circle</span>
    </div>
    <div class="panel-head-actions">
      <button type="button" class="panel-min-btn" data-min-panel="settingsPanel" aria-expanded="true">− Minimize</button>
    </div>
  </div>
  <div class="panel-body">
  <div class="tabs">
    <button type="button" class="btn active" data-tab="styles">Styles</button>
    <button type="button" class="btn" data-tab="colours">Colours</button>
    <button type="button" class="btn" data-tab="layout">Layout</button>
    <button type="button" class="btn" data-tab="text">Text &amp; Logo</button>
    <button type="button" class="btn" data-tab="lyrics">Lyrics</button>
  </div>

  <div id="styles" class="tabcontent">
    <div class="presets-toggle-row">
      <span class="smalllabel" style="margin:0">PRESET: <strong id="activePresetLabel" style="color:#ffd39b">NCS Circle</strong></span>
      <button type="button" class="panel-min-btn" id="togglePresetsGrid" aria-expanded="true">− Hide presets</button>
    </div>
    <div class="grid" id="presets"></div>
    <div class="row">
      <div class="rangebox"><span class="smalllabel">AUDIO REACTION <strong id="reactVal">75%</strong></span><input id="react" class="range" type="range" min="0" max="200" value="75"></div>
      <div class="rangebox"><span class="smalllabel">VISUALIZER SIZE <strong id="sizeVal">48%</strong></span><input id="size" class="range" type="range" min="30" max="120" value="48"></div>
      <div class="rangebox"><span class="smalllabel">SENSITIVITY <strong id="sensVal">100%</strong></span><input id="sens" class="range" type="range" min="10" max="200" value="100"></div>
      <div class="rangebox"><span class="smalllabel">GLOW <strong id="glowVal">45%</strong></span><input id="glow" class="range" type="range" min="0" max="100" value="45"></div>
    </div>

    <!-- Separate NEW PRESETS Category (19 Premium PRO-Only Presets) -->
    <div class="new-presets-head">
      <div class="new-presets-title">
        <span>NEW PRESETS</span>
        <span id="newPresetsStatusPill" class="pro-tier-pill">19 PRO · &gt; ₹49</span>
      </div>
      <button type="button" class="panel-min-btn" id="toggleNewPresetsGrid" aria-expanded="true">− Hide new</button>
    </div>
    <p class="hint" style="margin:0 0 8px">19 additional audio-reactive presets across Futuristic &amp; Neon, 3D Illusion, Devotional &amp; Cinematic, Minimal &amp; Modern, and Creator Special. Unlocked automatically for active paid Pro subscriptions priced <strong>above ₹49</strong>.</p>
    <div class="new-presets-grid" id="newPresetsGrid"></div>

    <!-- Compact Expandable CUSTOM TEXT Editor (linked directly to KINETIC TYPOGRAPHY + optional text overlay) -->
    <details class="pro-details" id="customTextDetails">
      <summary>
        <span>CUSTOM TEXT <span class="pro-tier-pill" id="ctProBadge" style="margin-left:6px">PRO</span></span>
        <span class="hint" style="margin:0;font-weight:600">Kinetic Typography &amp; Text Overlay ▾</span>
      </summary>
      <div id="ctLockBanner" class="pro-lock-banner">
        <span>🔒 Custom Text Editor requires an active Pro plan priced above ₹49.</span>
        <button type="button" class="btn primary" data-open-pro="CUSTOM TEXT" style="padding:5px 11px;font-size:11.5px">Upgrade to Pro</button>
      </div>
      <fieldset id="customTextFieldset" class="pro-fieldset" disabled>
        <label class="checkline" style="margin:0 0 10px"><input id="ctShow" type="checkbox"> Show custom text on live preview &amp; export</label>
        <label class="field"><span>YOUR TEXT (updates live preview immediately)</span>
          <textarea id="ctText" placeholder="Type your custom text here…" style="min-height:66px;font-family:system-ui,sans-serif"></textarea>
        </label>
        <div class="row">
          <label class="field"><span>FONT FAMILY</span>
            <select id="ctFont">
              <option value="sans" selected>Modern Sans</option>
              <option value="display">Bold Display</option>
              <option value="serif">Elegant Serif</option>
              <option value="italic">Italic Serif</option>
              <option value="mono">Tech Mono</option>
            </select>
          </label>
          <div class="rangebox"><span class="smalllabel">FONT SIZE <strong id="ctSizeVal">100%</strong></span><input id="ctSize" class="range" type="range" min="40" max="220" value="100"></div>
          <label class="field"><span>TEXT COLOUR</span><input id="ctColor" type="color" value="#ffffff"></label>
          <label class="field"><span>OUTLINE COLOUR</span><input id="ctOutlineColor" type="color" value="#000000"></label>
          <div class="rangebox"><span class="smalllabel">OUTLINE THICKNESS <strong id="ctOutlineWVal">3px</strong></span><input id="ctOutlineW" class="range" type="range" min="0" max="12" value="3"></div>
          <div class="rangebox"><span class="smalllabel">LETTER SPACING <strong id="ctSpacingVal">1px</strong></span><input id="ctSpacing" class="range" type="range" min="0" max="16" value="1"></div>
          <div class="rangebox"><span class="smalllabel">TEXT OPACITY <strong id="ctOpacityVal">100%</strong></span><input id="ctOpacity" class="range" type="range" min="10" max="100" value="100"></div>
          <div>
            <span class="smalllabel">ALIGNMENT</span>
            <div class="pills" id="ctAligns">
              <button type="button" class="btn" data-ctalign="left" style="padding:7px 11px;font-size:12px">Left</button>
              <button type="button" class="btn active" data-ctalign="center" style="padding:7px 11px;font-size:12px">Centre</button>
              <button type="button" class="btn" data-ctalign="right" style="padding:7px 11px;font-size:12px">Right</button>
            </div>
          </div>
          <div>
            <span class="smalllabel">POSITION</span>
            <div class="pills" id="ctPositions">
              <button type="button" class="btn" data-ctpos="top" style="padding:7px 11px;font-size:12px">Top</button>
              <button type="button" class="btn active" data-ctpos="center" style="padding:7px 11px;font-size:12px">Centre</button>
              <button type="button" class="btn" data-ctpos="bottom" style="padding:7px 11px;font-size:12px">Bottom</button>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;justify-content:center;gap:6px">
            <label class="checkline" style="margin:0"><input id="ctShadow" type="checkbox" checked> Drop shadow</label>
            <label class="checkline" style="margin:0"><input id="ctGlow" type="checkbox" checked> Glow effect</label>
          </div>
        </div>
      </fieldset>
    </details>

    <!-- Compact Expandable Creator Special Controls (Headphone Reactor & Logo Reactor) -->
    <details class="pro-details" id="creatorControlsDetails">
      <summary>
        <span>HEADPHONE &amp; LOGO REACTOR <span class="pro-tier-pill" id="ccProBadge" style="margin-left:6px">PRO</span></span>
        <span class="hint" style="margin:0;font-weight:600">Colours, Logo Size &amp; Position ▾</span>
      </summary>
      <div id="ccLockBanner" class="pro-lock-banner">
        <span>🔒 Headphone Reactor &amp; Logo Reactor controls require an active Pro plan above ₹49.</span>
        <button type="button" class="btn primary" data-open-pro="HEADPHONE & LOGO REACTOR" style="padding:5px 11px;font-size:11.5px">Upgrade to Pro</button>
      </div>
      <fieldset id="creatorControlsFieldset" class="pro-fieldset" disabled>
        <div class="subpanel" style="margin-top:0">
          <h3>Headphone Reactor</h3>
          <div class="row">
            <label class="field"><span>HEADPHONE COLOUR</span><input id="hpColor" type="color" value="#20d4bd"></label>
            <label class="field"><span>HEADPHONE GLOW</span><input id="hpGlow" type="color" value="#ff9b38"></label>
          </div>
        </div>
        <div class="subpanel">
          <h3>Logo Reactor (reuses uploaded logo from Step 1)</h3>
          <div class="controls" style="margin-top:0;margin-bottom:8px">
            <button type="button" class="btn" data-pick="logoFile">📁 Upload / Replace Logo</button>
            <button type="button" class="btn" id="lrRemoveLogo">Remove Logo</button>
          </div>
          <div class="row">
            <div class="rangebox"><span class="smalllabel">LOGO SIZE <strong id="lrSizeVal">100%</strong></span><input id="lrSize" class="range" type="range" min="40" max="180" value="100"></div>
            <div class="rangebox"><span class="smalllabel">LOGO OPACITY <strong id="lrOpacityVal">100%</strong></span><input id="lrOpacity" class="range" type="range" min="15" max="100" value="100"></div>
            <div class="rangebox"><span class="smalllabel">LOGO X POS <strong id="lrXVal">50%</strong></span><input id="lrX" class="range" type="range" min="15" max="85" value="50"></div>
            <div class="rangebox"><span class="smalllabel">LOGO Y POS <strong id="lrYVal">50%</strong></span><input id="lrY" class="range" type="range" min="15" max="85" value="50"></div>
            <label class="field"><span>RING COLOUR</span><input id="lrRingColor" type="color" value="#20d4bd"></label>
            <div class="rangebox"><span class="smalllabel">RING GLOW <strong id="lrGlowVal">45%</strong></span><input id="lrGlow" class="range" type="range" min="0" max="100" value="45"></div>
          </div>
          <label class="checkline"><input id="lrRings" type="checkbox" checked> Show surrounding spectrum rings &amp; particles</label>
        </div>
      </fieldset>
    </details>
  </div>

  <div id="colours" class="tabcontent" hidden>
    <div class="pills" id="palettes"></div>
    <div class="row">
      <label class="field"><span>VISUALIZER PRIMARY COLOUR</span><input id="c1" type="color" value="#ffb347"></label>
      <label class="field"><span>VISUALIZER SECONDARY COLOUR</span><input id="c2" type="color" value="#ff4d2e"></label>
    </div>
    <div class="subpanel">
      <h3>Background design</h3>
      <div class="pills">
        <button type="button" class="btn active" data-bgmode="image">Uploaded image</button>
        <button type="button" class="btn" data-bgmode="gradient">Gradient</button>
        <button type="button" class="btn" data-bgmode="solid">Solid colour</button>
      </div>
      <div class="row">
        <label class="field"><span>BACKGROUND COLOUR 1</span><input id="bgc1" type="color" value="#071b2c"></label>
        <label class="field"><span>BACKGROUND COLOUR 2</span><input id="bgc2" type="color" value="#261047"></label>
      </div>
      <div class="row">
        <div class="rangebox"><span class="smalllabel">BRIGHTNESS <strong id="brightVal">100%</strong></span><input id="bright" class="range" type="range" min="40" max="160" value="100"></div>
        <div class="rangebox"><span class="smalllabel">SATURATION <strong id="satVal">100%</strong></span><input id="sat" class="range" type="range" min="0" max="200" value="100"></div>
      </div>
      <div class="row">
        <div class="rangebox"><span class="smalllabel">BACKGROUND DARKEN <strong id="darkVal">10%</strong></span><input id="dark" class="range" type="range" min="0" max="80" value="10"></div>
        <div class="rangebox"><span class="smalllabel">IMAGE BLUR <strong id="blurVal">0px</strong></span><input id="blur" class="range" type="range" min="0" max="20" value="0"></div>
      </div>
    </div>
    <div class="subpanel">
      <h3>Background audio reaction</h3>
      <label class="checkline"><input id="bgReactOn" type="checkbox" checked> React background to music</label>
      <div class="row">
        <div class="rangebox"><span class="smalllabel">FLICKER / LIGHT PULSE <strong id="bgFlickerVal">18%</strong></span><input id="bgFlicker" class="range" type="range" min="0" max="100" value="18"></div>
        <div class="rangebox"><span class="smalllabel">CAMERA SHAKE <strong id="bgShakeVal">0%</strong></span><input id="bgShake" class="range" type="range" min="0" max="100" value="0"></div>
      </div>
      <div class="rangebox"><span class="smalllabel">AUDIO ZOOM <strong id="bgZoomVal">0%</strong></span><input id="bgZoom" class="range" type="range" min="0" max="30" value="0"></div>
      <p class="hint">These effects respond to the uploaded song's energy. Keep shake low for devotional videos; increase flicker or zoom for stronger beats.</p>
    </div>
    <p class="hint">Background blur is off by default and cached for fast offline exports. Changing the background never hides the visualizer.</p>
  </div>

  <div id="layout" class="tabcontent" hidden>
    <div class="pills">
      <button type="button" class="btn active" data-ratio="16:9">16:9 YouTube</button>
      <button type="button" class="btn" data-ratio="9:16">9:16 Shorts</button>
      <button type="button" class="btn" data-ratio="1:1">1:1 Square</button>
    </div>
    <div class="row">
      <div class="rangebox"><span class="smalllabel">HORIZONTAL POSITION</span><input id="posX" class="range" type="range" min="10" max="90" value="72"></div>
      <div class="rangebox"><span class="smalllabel">VERTICAL POSITION</span><input id="posY" class="range" type="range" min="10" max="90" value="50"></div>
    </div>
  </div>

  <div id="text" class="tabcontent" hidden>
    <label class="field"><span>SHOW TITLE &amp; ARTIST</span><select id="showText"><option value="yes">Show</option><option value="no">Hide</option></select></label>
    <div class="row">
      <label class="field"><span>TEXT COLOUR</span><input id="textColor" type="color" value="#ffffff"></label>
      <div class="rangebox"><span class="smalllabel">TEXT SIZE <strong id="textSizeVal">100%</strong></span><input id="textSize" class="range" type="range" min="50" max="160" value="100"></div>
    </div>
    <label class="field"><span>SHOW YOUR UPLOADED LOGO</span><select id="showLogo"><option value="yes">Show</option><option value="no">Hide</option></select></label>
  </div>

  <div id="lyrics" class="tabcontent" hidden>
    <label class="field"><span>PASTE LYRICS (plain lines, LRC [mm:ss.xx], or word-synced &lt;mm:ss.xx&gt;word)</span>
      <textarea id="lyricText" placeholder="Paste your song lyrics here, one line per row, or import a synced .lrc file…"></textarea>
    </label>
    <div class="controls" style="margin-top:8px">
      <input id="lrcImport" type="file" accept=".lrc,.txt,text/plain" hidden>
      <button type="button" class="btn" id="importLrcBtn">⤒ Import .lrc / .txt</button>
      <button type="button" class="btn" id="exportLrcBtn">⤓ Export .lrc</button>
      <button type="button" class="btn" id="clearLyricsText">🗑 Clear text</button>
    </div>

    <div class="subpanel" id="timingPanel" style="margin-top:12px">
      <div class="timing-head">
        <h3>Timing (<span id="timingCount">0 of 0 lines synced</span>)</h3>
        <span class="timing-badge">Manual</span>
      </div>
      <p class="hint" style="margin:0 0 10px">Play the song and tap the <strong><code>--:--</code></strong> button in front of each line when it starts (or press <strong>● Tap</strong> above). Imported <code>.lrc</code> files are already timed.</p>
      <div class="controls" style="margin-top:0">
        <button type="button" class="btn primary" id="tapSync">● Tap</button>
        <button type="button" class="btn" id="undoSync">Undo last</button>
        <button type="button" class="btn" id="clearSync">Reset times</button>
        <button type="button" class="btn" id="nudgeMinus">All −0.25s</button>
        <button type="button" class="btn" id="nudgePlus">All +0.25s</button>
      </div>
      <div class="controls" style="margin-top:8px">
        <button type="button" class="btn" id="autoDistributeLyrics">Auto-estimate (vocal band)</button>
        <button type="button" class="btn" id="saveManualSync">💾 Save manual sync</button>
        <button type="button" class="btn" id="restoreManualSync" disabled>↺ Last manual sync</button>
      </div>
      <div id="syncStatus" class="status" role="status" aria-live="polite" style="margin-top:8px">0 lines synced</div>
      <div id="lyricsPreview" class="lyrics-preview" hidden></div>
    </div>

    <div class="subpanel" style="margin-top:10px">
      <h3>Lyrics sync offset (fix early / late lyrics)</h3>
      <div class="rangebox">
        <span class="smalllabel">LYRICS OFFSET <strong id="lyricOffsetVal">0.00s</strong></span>
        <input id="lyricOffset" class="range" type="range" min="-15" max="15" step="0.05" value="0">
      </div>
      <div class="controls" style="margin-top:8px">
        <button type="button" class="btn" data-loffset="-0.5">−0.5s</button>
        <button type="button" class="btn" data-loffset="-0.1">−0.1s</button>
        <button type="button" class="btn" id="resetLyricOffset">Reset 0s</button>
        <button type="button" class="btn" data-loffset="0.1">+0.1s</button>
        <button type="button" class="btn" data-loffset="0.5">+0.5s</button>
      </div>
      <p class="hint" style="margin:6px 0 0">Lyrics appearing too early (before the vocals)? Increase <strong>+ (Later)</strong>. Too late? Decrease <strong>− (Earlier)</strong>. This offset applies to <strong>list timestamps</strong>, <strong>Live preview</strong>, <strong>Karaoke fill</strong>, and <strong>Exported video</strong>.</p>
    </div>

    <p class="hint"><strong>Auto-sync note:</strong> This app runs 100% offline in your browser (no server Whisper AI). Auto-estimate aligns roughly using vocal-band energy and pauses. For exact timing, play the song and tap the <strong><code>--:--</code></strong> button in front of each line. Your manual sync is saved automatically (<strong>↺ Last manual sync</strong>).</p>

    <div class="subpanel">
      <h3>Lyric style &amp; alignment</h3>
      <label class="checkline" style="margin-top:0;margin-bottom:10px"><input id="showLyrics" type="checkbox" checked> Show lyrics on the video</label>
      <span class="smalllabel">DISPLAY MODE</span>
      <div class="pills" id="lyricModes">
        <button type="button" class="btn active" data-lmode="karaoke">Karaoke fill</button>
        <button type="button" class="btn" data-lmode="one">One line</button>
        <button type="button" class="btn" data-lmode="neighbours">With neighbours</button>
      </div>
      <div class="row">
        <div>
          <span class="smalllabel">HORIZONTAL ALIGN</span>
          <div class="pills" id="lyricAligns">
            <button type="button" class="btn" data-lalign="left">Left</button>
            <button type="button" class="btn active" data-lalign="center">Center</button>
            <button type="button" class="btn" data-lalign="right">Right</button>
          </div>
        </div>
        <div>
          <span class="smalllabel">VERTICAL POSITION</span>
          <div class="pills" id="lyricVpos">
            <button type="button" class="btn" data-lvpos="top">Top</button>
            <button type="button" class="btn" data-lvpos="middle">Middle</button>
            <button type="button" class="btn active" data-lvpos="bottom">Bottom</button>
          </div>
        </div>
      </div>
      <div class="row">
        <div class="rangebox"><span class="smalllabel">X POSITION <strong id="lyricXVal">50%</strong></span><input id="lyricX" class="range" type="range" min="5" max="95" value="50"></div>
        <div class="rangebox"><span class="smalllabel">Y POSITION <strong id="lyricYVal">77%</strong></span><input id="lyricY" class="range" type="range" min="10" max="92" value="77"></div>
      </div>
      <span class="smalllabel" style="margin-top:12px">FONT STYLE</span>
      <div class="pills" id="lyricFonts">
        <button type="button" class="btn" data-lfont="sans">Sans</button>
        <button type="button" class="btn" data-lfont="serif">Serif</button>
        <button type="button" class="btn" data-lfont="mono">Mono</button>
        <button type="button" class="btn active" data-lfont="bold">Bold</button>
      </div>
      <div class="row">
        <div class="rangebox"><span class="smalllabel">TEXT SIZE <strong id="lyricSizeVal">100%</strong></span><input id="lyricSize" class="range" type="range" min="50" max="160" value="100"></div>
        <div style="display:flex;flex-direction:column;justify-content:center;gap:6px">
          <label class="checkline" style="margin:0"><input id="lyricUpper" type="checkbox"> UPPERCASE</label>
          <label class="checkline" style="margin:0"><input id="lyricPill" type="checkbox" checked> Dark background pill</label>
        </div>
      </div>
    </div>

    <div class="subpanel">
      <h3>Karaoke colours</h3>
      <div class="row">
        <label class="field"><span>SUNG / ACTIVE COLOUR</span><input id="lyricSungColor" type="color" value="#ffb347"></label>
        <label class="field"><span>UPCOMING COLOUR</span><input id="lyricNextColor" type="color" value="#effcff"></label>
      </div>
      <div class="rangebox" style="margin-top:12px"><span class="smalllabel">UPCOMING OPACITY <strong id="lyricNextOpVal">55%</strong></span><input id="lyricNextOp" class="range" type="range" min="10" max="100" value="55"></div>
      <div class="row" style="margin-top:8px">
        <label class="checkline" style="margin:0"><input id="lyricGlow" type="checkbox" checked> Glow on the sung part</label>
        <label class="checkline" style="margin:0"><input id="lyricOutline" type="checkbox" checked> Text outline</label>
      </div>
    </div>
  </div>
  </div>
</section>

<section class="panel" id="exportPanel">
  <div class="panel-head-row">
    <div class="panel-title-group">
      <h2>4. Video duration &amp; offline export</h2>
      <span class="panel-summary" id="exportSummary" hidden>720p · 24 FPS</span>
    </div>
    <button type="button" class="panel-min-btn" data-min-panel="exportPanel" aria-expanded="true">− Minimize</button>
  </div>
  <div class="panel-body">
  <div id="codecBadge" class="codec-badge" role="status" aria-live="polite">
    <span class="dot" aria-hidden="true"></span>
    <span id="codecBadgeText">Checking offline WebCodecs support…</span>
  </div>
  <p class="duration-note">You can export videos up to 15 minutes long (full song duration is preserved automatically).</p>
  <p class="hint" id="durationHint">Upload a song to set the video duration automatically (up to 15 minutes).</p>
  <div class="row">
    <label class="field"><span>VIDEO RATIO / FORMAT</span>
      <select id="ratioSelect">
        <option value="16:9" selected>16:9 · YouTube / Landscape</option>
        <option value="9:16">9:16 · Shorts / Reels (Vertical)</option>
        <option value="1:1">1:1 · Square (Instagram)</option>
      </select>
    </label>
    <label class="field"><span>EXPORT QUALITY</span>
      <select id="quality">
        <option value="720" selected>720p · HD (lighter export)</option>
        <option value="1080">1080p · Full HD</option>
      </select>
    </label>
    <label class="field"><span>FRAME RATE</span>
      <select id="fps">
        <option value="24" selected>24</option>
        <option value="30">30</option>
      </select>
    </label>
    <label class="field"><span>OUTPUT FORMAT (WEBCODECS)</span>
      <select id="formatPref">
        <option value="auto" selected>Auto (MP4 if supported, else WebM)</option>
        <option value="mp4-aac">MP4 · H.264 + AAC (universal)</option>
        <option value="webm-vp9">WebM · VP9 + Opus</option>
        <option value="webm-vp8">WebM · VP8 + Opus (lighter CPU)</option>
        <option value="mp4-opus">MP4 · H.264 + Opus (advanced)</option>
      </select>
    </label>
    <label class="field"><span>BITRATE / QUALITY</span>
      <select id="bitrateTier">
        <option value="balanced" selected>Balanced (Android-safe)</option>
        <option value="high">High</option>
        <option value="ultra">Ultra</option>
      </select>
    </label>
  </div>
  <label class="checkline" id="diskSaveWrap" hidden>
    <input id="diskSave" type="checkbox"> Save directly to disk during export (ultra-low RAM on desktop Chrome/Edge)
  </label>

  <div class="controls">
    <button type="button" class="btn primary" id="export">⬇ Export Offline (WebCodecs)</button>
    <button type="button" class="btn danger" id="cancelExport" hidden>✕ Cancel Export</button>
    <span class="status" id="exportStatus" role="status" aria-live="polite">Ready when song is uploaded</span>
  </div>

  <div id="exportProgressWrap" hidden>
    <progress id="exportProgress" class="export-progress" max="100" aria-label="Offline video export progress"></progress>
    <div class="export-meta">
      <div class="export-stat"><span>Progress</span><strong id="statPct">0%</strong></div>
      <div class="export-stat"><span>Frames</span><strong id="statFrames">0 / 0</strong></div>
      <div class="export-stat"><span>ETA</span><strong id="statEta">—</strong></div>
      <div class="export-stat"><span>Buffered</span><strong id="statSize">0 MB</strong></div>
    </div>
  </div>

  <div id="exportResult" class="export-result" hidden>
    <h3 id="exportResultTitle">Export complete</h3>
    <p class="hint" id="exportResultInfo" style="margin:0 0 10px"></p>
    <div class="controls" style="margin-top:0">
      <button type="button" class="btn primary" id="downloadResult">⬇ Download Video</button>
      <button type="button" class="btn" id="shareResult" hidden>↗ Share / Save</button>
    </div>
  </div>

  <p class="hint">Genuine offline frame-by-frame rendering via WebCodecs + MP4/WebM muxing. Does NOT rely on real-time audio playback, MediaRecorder, or screen recording. Preserves exact song duration and frame-accurate A/V sync. For unsupported browsers, a clear compatibility message is shown instead of falling back to real-time recording.</p>
  <div id="message" role="status" aria-live="polite"></div>
  </div>
</section>

<!-- Official AY ALLFUN STUDIO YouTube Videos Showcase -->
<section class="panel yt-panel" aria-label="Official YouTube Videos">
  <div class="panel-head-row" style="margin-bottom:4px">
    <div class="panel-title-group">
      <h2>Official YouTube Videos</h2>
      <span class="hint" style="margin:0">Watch bhajans, Shorts &amp; releases from @AYALLFUNSTUDIO</span>
    </div>
  </div>
  <div class="yt-grid">
    <article class="yt-card">
      <button type="button" class="yt-media" data-yt-play="sKf_4yIJnK0" data-yt-title="प्रेम से राधे राधे बोलो | राधा-कृष्ण भजन" data-yt-url="https://youtu.be/sKf_4yIJnK0" aria-label="Play प्रेम से राधे राधे बोलो">
        <img src="https://i.ytimg.com/vi/sKf_4yIJnK0/hqdefault.jpg" alt="प्रेम से राधे राधे बोलो | राधा-कृष्ण भजन" loading="lazy" decoding="async">
        <span class="yt-badge">Full Video</span>
        <span class="yt-play" aria-hidden="true">&#9654;</span>
      </button>
      <div class="yt-body">
        <h3 class="yt-title" lang="hi">❤️ प्रेम से राधे राधे बोलो 🙏 | दिल छू लेने वाला राधा-कृष्ण भजन 🌸 | श्याम मिलेंगे तुमको</h3>
        <a class="yt-watch-btn" href="https://youtu.be/sKf_4yIJnK0" target="_blank" rel="noopener noreferrer">&#9654; Watch on YouTube</a>
      </div>
    </article>
    <article class="yt-card">
      <button type="button" class="yt-media" data-yt-play="HROmPvpUxD4" data-yt-title="प्रेम से राधे राधे बोलो Short" data-yt-url="https://youtube.com/shorts/HROmPvpUxD4" aria-label="Play प्रेम से राधे राधे बोलो Short">
        <img src="https://i.ytimg.com/vi/HROmPvpUxD4/hqdefault.jpg" alt="प्रेम से राधे राधे बोलो Short" loading="lazy" decoding="async">
        <span class="yt-badge">Short</span>
        <span class="yt-play" aria-hidden="true">&#9654;</span>
      </button>
      <div class="yt-body">
        <h3 class="yt-title" lang="hi">❤️ प्रेम से राधे राधे बोलो 🙏 | राधा-कृष्ण भजन Short 🌸</h3>
        <a class="yt-watch-btn" href="https://youtube.com/shorts/HROmPvpUxD4" target="_blank" rel="noopener noreferrer">&#9654; Watch on YouTube</a>
      </div>
    </article>
    <article class="yt-card">
      <button type="button" class="yt-media" data-yt-play="nM_E26o8aQg" data-yt-title="राम मिले अयोध्या में | Ram Bhajan" data-yt-url="https://youtube.com/shorts/nM_E26o8aQg" aria-label="Play राम मिले अयोध्या में">
        <img src="https://i.ytimg.com/vi/nM_E26o8aQg/hqdefault.jpg" alt="राम मिले अयोध्या में | Ram Bhajan" loading="lazy" decoding="async">
        <span class="yt-badge">Short</span>
        <span class="yt-play" aria-hidden="true">&#9654;</span>
      </button>
      <div class="yt-body">
        <h3 class="yt-title" lang="hi">राम मिले अयोध्या में 🙏 | Ram Bhajan | AY ALLFUN STUDIO</h3>
        <a class="yt-watch-btn" href="https://youtube.com/shorts/nM_E26o8aQg" target="_blank" rel="noopener noreferrer">&#9654; Watch on YouTube</a>
      </div>
    </article>
  </div>
</section>

<!-- Non-intrusive AdSense Placeholder Slot (matches AY Audio Studio; hidden for Pro/No-Ads users) -->
<div id="adSlotFooter" class="ad-slot-footer" aria-label="Advertisement">
  <span id="adSlotFooterText">Ad Space · Activate AdSense in MONETIZATION_CONFIG</span>
</div>

<div class="footer">
  <span class="privacy-tag">🔒 We do not save or store any of your files.</span>
  <span>AY MUSIC VISUALIZER · BY AY ALLFUN STUDIO · v3.0</span>
  <a href="/privacy" class="replay-intro-btn" style="text-decoration:none">Privacy Policy</a>
  <button type="button" id="footerFeedbackBtn" class="replay-intro-btn">Feedback</button>
  <button type="button" id="replayIntro" class="replay-intro-btn">↻ Replay Intro</button>
</div>
<audio id="audio" preload="metadata"></audio>
</div>

<!-- Mandatory Google Sign-In Gate (matches AY Audio Studio: Google Sign-In ONLY, app opens after login) -->
<div id="authModal" class="ay-modal-backdrop is-gate" role="dialog" aria-modal="true" aria-labelledby="authModalTitle" hidden>
  <div class="ay-modal-card ay-gate-center">
    <div class="ay-gate-brand">
      <img src="{LOGO_DATA_URL}" alt="AY Allfun Studio logo" width="42" height="42" style="border-radius:11px">
      <div style="text-align:left">
        <div style="font-size:15px;font-weight:900;letter-spacing:.02em;color:#fff">AY MUSIC VISUALIZER</div>
        <div style="font-size:10.5px;color:#9bb9bf;letter-spacing:.08em">BY AY ALLFUN STUDIO</div>
      </div>
    </div>
    <div class="ay-gate-lock" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
    </div>
    <h3 id="authModalTitle">Sign in to continue</h3>
    <p class="ay-gate-sub">Sign in with Google to open AY Music Visualizer. Your audio &amp; video stay 100% private on your device.</p>
    <button type="button" id="authGoogleBtn" class="btn-google ay-google-pill">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>
      <span>Continue with Google</span>
    </button>
    <div class="ay-gate-foot">
      🔒 We do not save or store any of your files · Zero uploads
    </div>
    <div class="ay-gate-links">
      <a href="/privacy">Privacy Policy</a>
    </div>
    <button type="button" id="authCloseBtn" hidden aria-label="Close">&times;</button>
  </div>
</div>

<!-- Upgrade / Monetization Modal (matches AY Audio Studio pricing & YouTube promo) -->
<div id="pricingModal" class="ay-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pricingModalTitle" hidden>
  <div class="ay-modal-card wide">
    <div class="ay-modal-head">
      <h3 id="pricingModalTitle">Upgrade AY ALLFUN STUDIO</h3>
      <button type="button" id="pricingCloseBtn" class="ay-modal-close" aria-label="Close">&times;</button>
    </div>
    <div id="upgradePresetNotice" class="upgrade-preset-notice" hidden></div>
    <p class="hint" style="margin:0">100% private local processing. Upgrade to remove ads and unlock all <strong>19 NEW PRESETS</strong> (eligible plans above ₹49).</p>
    <div class="promo-banner">
      <p id="ytPromoStatus">Subscribe to @ayallfunstudio on YouTube &amp; get 15% OFF with code AY15.</p>
      <button type="button" id="ytPromoBtn" class="btn primary" style="padding:7px 14px;font-size:12px">▶ Subscribe &amp; Apply AY15</button>
    </div>
    <div class="plan-grid">
      <div class="plan-card">
        <div class="plan-name">Free</div>
        <div class="plan-price"><span data-plan-price="free">&#8377;0</span> <small>forever</small></div>
        <ul class="plan-list">
          <li>All 26 existing presets</li>
          <li>720p / 1080p offline export (up to 15 min)</li>
          <li>Manual lyrics sync &amp; alignment</li>
          <li>19 NEW PRESETS locked</li>
          <li>Ads visible</li>
        </ul>
        <button type="button" class="btn" data-select-plan="free">Current Free Plan</button>
      </div>
      <div class="plan-card">
        <div class="plan-name">Mini / No-Ads</div>
        <div class="plan-price"><span data-plan-price="mini">&#8377;49</span> <small>/ month</small></div>
        <ul class="plan-list">
          <li>Zero ads everywhere</li>
          <li>All 26 existing presets</li>
          <li>Full 1080p Full HD exports</li>
          <li>19 NEW PRESETS require plan &gt; ₹49</li>
        </ul>
        <button type="button" class="btn primary" data-select-plan="mini">Choose Mini</button>
      </div>
      <div class="plan-card featured">
        <div class="plan-name">Creator Pack</div>
        <div class="plan-price"><span data-plan-price="creator">&#8377;99</span> <small>/ month</small></div>
        <ul class="plan-list">
          <li>Zero ads everywhere</li>
          <li><strong>Unlocks all 19 NEW PRESETS</strong></li>
          <li>Custom Text, Headphone &amp; Logo Reactor</li>
          <li>AY Audio Studio + Music Visualizer</li>
        </ul>
        <button type="button" class="btn primary" data-select-plan="creator">Choose Creator</button>
      </div>
      <div class="plan-card">
        <div class="plan-name">Pro 6-Month Value</div>
        <div class="plan-price"><span data-plan-price="pro6m">&#8377;399</span> <small>/ 6 months</small></div>
        <ul class="plan-list">
          <li>Best value — save over 30%</li>
          <li>Zero ads everywhere</li>
          <li><strong>Unlocks all 19 NEW PRESETS</strong></li>
          <li>Custom Text, Headphone &amp; Logo Reactor</li>
        </ul>
        <button type="button" class="btn primary" data-select-plan="pro6m">Choose Pro Value</button>
      </div>
    </div>
    <p class="hint" style="margin:10px 0 0">Razorpay checkout ready — replace <code>MONETIZATION_CONFIG.RAZORPAY_KEY_ID</code> with your live key for real payments.</p>
  </div>
</div>

<!-- Feedback Modal -->
<div id="feedbackModal" class="ay-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="fbModalTitle" hidden>
  <div class="ay-modal-card">
    <div class="ay-modal-head">
      <h3 id="fbModalTitle">Send Feedback</h3>
      <button type="button" id="feedbackCloseBtn" class="ay-modal-close" aria-label="Close">&times;</button>
    </div>
    <div id="fbFormWrap" class="modal-form">
      <div>
        <span class="smalllabel">RATING</span>
        <div id="fbStars" class="star-row">
          <button type="button" class="star-btn is-active" data-star="1">★</button>
          <button type="button" class="star-btn is-active" data-star="2">★</button>
          <button type="button" class="star-btn is-active" data-star="3">★</button>
          <button type="button" class="star-btn is-active" data-star="4">★</button>
          <button type="button" class="star-btn is-active" data-star="5">★</button>
        </div>
      </div>
      <label class="field"><span>CATEGORY</span>
        <select id="fbCategory">
          <option value="General">General</option>
          <option value="Lyrics Sync">Lyrics Sync</option>
          <option value="Export">Offline Export</option>
          <option value="Visualizer">Visualizer Style</option>
          <option value="Bug">Report a Bug</option>
        </select>
      </label>
      <label class="field"><span>EMAIL (OPTIONAL)</span><input id="fbContact" type="email" placeholder="you@example.com"></label>
      <label class="field"><span>MESSAGE</span><textarea id="fbMessage" placeholder="Tell us what you like or what we should improve…"></textarea></label>
      <button type="button" id="fbSubmitBtn" class="btn primary" style="width:100%">Send Feedback</button>
    </div>
    <div id="fbDoneWrap" hidden>
      <p class="hint" style="color:#9ff7e9;font-size:14px;margin:8px 0 14px">Thank you! Your feedback has been recorded.</p>
      <button type="button" id="fbDoneCloseBtn" class="btn primary" style="width:100%">Close</button>
    </div>
  </div>
</div>

<div id="ayToast" class="ay-toast" role="status" aria-live="polite" hidden></div>

<!-- Vendored Muxers (inlined for 100% offline single-file operation) -->
<script>
{safe_js(mp4_muxer)}
</script>
<script>
{safe_js(webm_muxer)}
</script>

<!-- AY Modules -->
<script>
{safe_js(monetization_js)}
</script>
<script>
{safe_js(intro_js)}
</script>
<script>
{safe_js(audio_fft)}
</script>
<script>
{safe_js(presets)}
</script>
<script>
{safe_js(pro_presets)}
</script>
<script>
{safe_js(export_engine)}
</script>
<script>
{safe_js(app_js)}
</script>
<script>
{safe_js(pwa_js)}
</script>
</body>
</html>
"""

out_path = ROOT / 'index.html'
out_path.write_text(html, encoding='utf-8')
print(f'Built {out_path} ({out_path.stat().st_size:,} bytes, {html.count(chr(10))+1:,} lines)')
