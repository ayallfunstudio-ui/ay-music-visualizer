# AY Music Visualizer (v2.9)

Browser-based offline music visualizer & video exporter by **AY Allfun Studio**.

## Features
- **Genuine offline WebCodecs export** (720p HD & 1080p Full HD, 24/30 FPS, MP4/WebM muxing, up to 15 minutes — no `MediaRecorder` / `captureStream` fallback).
- **26 unique audio-reactive visualizer presets** with full background, colour grading, cover image, logo, title/artist, and aspect ratio (`16:9`, `9:16`, `1:1`) support.
- **Manual lyrics sync**: front `--:--` tap pills on every line, undo history, single-line clear, global offset slider, saved last manual sync (`localStorage`), `.lrc` import/export, and karaoke/alignment styling.
- **Mobile-friendly UI**: pinned live preview dock + Minimize/Expand controls on all panels.
- **Optional Sign In, Google Sheet ("Excel") logging, Pricing/Go Pro modal, AdSense slot & Feedback modal** configured via `MONETIZATION_CONFIG` in `src/monetization.js`.
- **Privacy**: We do not save or store any of your files. All audio/video processing happens locally in the browser.

## Deploy on Vercel
This repository serves `index.html` as a zero-config static site with `vercel.json` headers.
1. Go to [vercel.com/new](https://vercel.com/new).
2. Import **`ayallfunstudio-ui/ay-music-visualizer`**.
3. Leave Framework Preset as **Other** and click **Deploy**.

Every push to `main` automatically deploys to Vercel.

## Local Development & Rebuild
```bash
# Rebuild single-file index.html from src/*
python3 build.py

# Serve locally
npm start
```

## Google Sheets ("Excel") Integration
Paste `google_apps_script_users_sheet.gs` into your Google Sheet (**Extensions -> Apps Script**), deploy as a Web App (`Execute as: Me`, `Who has access: Anyone`), and paste the Web App URL into `MONETIZATION_CONFIG.GOOGLE_SHEET_WEBAPP_URL` inside `src/monetization.js`, then run `python3 build.py`.
