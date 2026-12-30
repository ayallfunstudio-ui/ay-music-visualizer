# AY Music Visualizer (v3.0)

Browser-based offline music visualizer & video exporter by **AY Allfun Studio**.

## Features
- **Genuine offline WebCodecs export** (720p HD & 1080p Full HD, 24/30 FPS, MP4/WebM muxing, up to 15 minutes — no `MediaRecorder` / `captureStream` fallback).
- **26 existing audio-reactive visualizer presets** preserved unchanged (defaults: Audio Reaction `75%`, Visualizer Size `48%`, Sensitivity `100%`, Glow `45%`).
- **NEW PRESETS (19 Pro-only audio-reactive presets — plans priced above ₹49):**
  - *Futuristic & Neon*: `NEON REACTOR`, `HOLOGRAM TUNNEL`, `PLASMA WAVE`, `CYBER SKYLINE`
  - *Premium 3D Illusion*: `PARTICLE SPHERE`, `INFINITY PILLARS`, `SPIRAL DIMENSION`, `HOLO RINGS`
  - *Devotional & Cinematic*: `DIVINE MANDALA`, `AGNI AURA`, `COSMIC HALO`, `TEMPLE RESONANCE`
  - *Minimal & Modern*: `ELEGANT WAVE`, `FLOATING DOTS`, `MIRROR PULSE`, `CIRCULAR OSCILLATOR`
  - *Creator Special*: `HEADPHONE REACTOR`, `KINETIC TYPOGRAPHY`, `LOGO REACTOR`
- **Custom Text Editor**: expandable live editor (font family, size, text colour, outline colour/thickness, spacing, opacity, alignment, position, drop shadow, glow, show/hide toggle) linked to `KINETIC TYPOGRAPHY` and optional text overlay.
- **Logo Reactor & Headphone Reactor controls**: reuses Step 1 logo upload (PNG/JPG/WebP with transparent background preview thumbnail, replace & remove, size/opacity/X/Y/ring colour/glow/rings controls) and custom headphone/glow colours. Zero forced AY branding in exported videos.
- **Manual lyrics sync**: front `--:--` tap pills on every line, undo history, single-line clear, global offset slider, saved last manual sync, `.lrc` import/export, and karaoke/alignment styling.
- **Mobile-friendly UI**: pinned live preview dock, Minimize/Expand controls on all panels, responsive 4-col desktop / 2-col mobile `NEW PRESETS` grid.
- **Strict server-side Pro subscription gating (> ₹49 ONLY)**: Free (₹0) and Mini (₹49) plans stay locked; active paid Creator (₹99) and Pro 6-Month (₹399) plans unlock automatically via signed `HttpOnly` cookie verified by `server.js`.
- **Privacy**: We do not save or store any of your files. All audio/video processing happens locally in the browser.

## Enabling Live Pro Subscriptions on Backend (`server.js`)
The backend fails closed (`eligible: false`) until you configure environment variables on your Node host (e.g., Cloud Run):
- `AY_SUB_SECRET` — strong random HMAC-SHA256 signing secret (e.g. `openssl rand -hex 32`)
- `RAZORPAY_KEY_SECRET` — your Razorpay secret key (verifies `order_id|payment_id` HMAC signatures in `POST /api/subscription/verify-payment`)

API endpoints:
- `GET /api/subscription/status` — verifies active signed subscription cookie (`priceInr > 49`, `status === 'active'`, non-expired)
- `POST /api/export/authorize` — pre-flight export authorization for the 19 Pro presets
- `POST /api/subscription/verify-payment` — verifies Razorpay payment signature & issues signed `HttpOnly` cookie
- `POST /api/subscription/logout` — clears subscription cookie

> Note: Vercel static hosting serves `index.html` cleanly, while backend Pro verification (`/api/*`) runs on the Node server (`server.js` on Cloud Run or any Node host). Configure `MONETIZATION_CONFIG.SUBSCRIPTION_API_URL` if hosting the frontend on a different domain.

## Deploy on Vercel
This repository serves `index.html` as a zero-config static site with `vercel.json` headers.
1. Go to [vercel.com/new](https://vercel.com/new).
2. Import **`ayallfunstudio-ui/ay-music-visualizer`**.
3. Leave Framework Preset as **Other** and click **Deploy**.

## Local Development & Rebuild
```bash
# Rebuild single-file index.html from src/*
python3 build.py

# Serve locally (with /api/* subscription verification server)
npm start
```

## Google Sheets ("Excel") Integration
Paste `google_apps_script_users_sheet.gs` into your Google Sheet (**Extensions -> Apps Script**), deploy as a Web App (`Execute as: Me`, `Who has access: Anyone`), and paste the Web App URL into `MONETIZATION_CONFIG.GOOGLE_SHEET_WEBAPP_URL` inside `src/monetization.js`, then run `python3 build.py`.
