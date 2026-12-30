/* =========================================================
   AY MUSIC VISUALIZER — 19 NEW PREMIUM PRO PRESETS (v3.0)
   Strictly Pro-only (> ₹49 active subscription required).
   100% deterministic (zero Math.random()), Canvas 2D only,
   mobile-optimized (batched particles, capped counts, zero
   per-particle shadowBlur loops), shared identically by
   Live Preview & Offline WebCodecs Export!
   ========================================================= */
const AY_NEW_PRESETS = [
  // A. FUTURISTIC & NEON
  { name: 'NEON REACTOR',        group: 'Futuristic & Neon' },
  { name: 'HOLOGRAM TUNNEL',     group: 'Futuristic & Neon' },
  { name: 'PLASMA WAVE',         group: 'Futuristic & Neon' },
  { name: 'CYBER SKYLINE',       group: 'Futuristic & Neon' },
  // B. PREMIUM 3D ILLUSION
  { name: 'PARTICLE SPHERE',     group: 'Premium 3D Illusion' },
  { name: 'INFINITY PILLARS',    group: 'Premium 3D Illusion' },
  { name: 'SPIRAL DIMENSION',    group: 'Premium 3D Illusion' },
  { name: 'HOLO RINGS',          group: 'Premium 3D Illusion' },
  // C. DEVOTIONAL & CINEMATIC
  { name: 'DIVINE MANDALA',      group: 'Devotional & Cinematic' },
  { name: 'AGNI AURA',           group: 'Devotional & Cinematic' },
  { name: 'COSMIC HALO',         group: 'Devotional & Cinematic' },
  { name: 'TEMPLE RESONANCE',    group: 'Devotional & Cinematic' },
  // D. MINIMAL & MODERN
  { name: 'ELEGANT WAVE',        group: 'Minimal & Modern' },
  { name: 'FLOATING DOTS',       group: 'Minimal & Modern' },
  { name: 'MIRROR PULSE',        group: 'Minimal & Modern' },
  { name: 'CIRCULAR OSCILLATOR', group: 'Minimal & Modern' },
  // E. CREATOR SPECIAL PRESETS
  { name: 'HEADPHONE REACTOR',   group: 'Creator Special' },
  { name: 'KINETIC TYPOGRAPHY',  group: 'Creator Special' },
  { name: 'LOGO REACTOR',        group: 'Creator Special' }
];

const AY_NEW_PRESET_NAMES = AY_NEW_PRESETS.map(p => p.name);
const isNewProPreset = name => AY_NEW_PRESET_NAMES.includes(name);

function ayProFontFamily(kind) {
  switch (kind) {
    case 'serif':   return 'Georgia, "Times New Roman", serif';
    case 'mono':    return 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    case 'display': return 'Impact, "Arial Black", system-ui, sans-serif';
    case 'italic':  return 'Georgia, "Times New Roman", serif';
    default:        return 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  }
}

function drawCustomTextOverlay(ctx, W, H, U, ct, opts = {}) {
  if (!ct || !ct.show) return;
  const raw = String(ct.text || '').trim();
  if (!raw) return;

  const bass = opts.bass || 0;
  const mid = opts.mid || 0;
  const reaction = opts.reaction !== undefined ? opts.reaction : 1;
  const reactive = !!opts.reactive;
  const t = opts.t || 0;
  const c1 = opts.c1 || ct.color || '#ffffff';
  const c2 = opts.c2 || '#ff4d2e';

  const pulseScale = reactive ? (1 + Math.min(0.28, bass * reaction * 0.22 + mid * reaction * 0.06)) : 1;
  const basePx = Math.round((W < H ? 44 : 58) * ((ct.size || 100) / 100) * U);
  const weight = ct.font === 'display' ? 900 : 800;
  const stylePrefix = ct.font === 'italic' ? 'italic ' : '';
  const fam = ayProFontFamily(ct.font);

  const posY = opts.centerOverride
    ? H * 0.5
    : (ct.pos === 'top' ? H * 0.17 : ct.pos === 'bottom' ? H * 0.80 : H * 0.50);
  const padX = Math.round(48 * U);
  const align = opts.alignOverride || ct.align || 'center';
  const anchorX = align === 'left' ? padX : align === 'right' ? (W - padX) : W * 0.5;
  const maxW = Math.max(120 * U, W - padX * 2);

  // Split multiline & wrap long lines cleanly so text never overlaps or clips
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, (ct.opacity !== undefined ? ct.opacity : 100) / 100));
  ctx.font = `${stylePrefix}${weight} ${basePx}px ${fam}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';

  const paragraphs = raw.split(/\r?\n/).slice(0, 4);
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let cur = '';
    for (const w of words) {
      const test = cur ? (cur + ' ' + w) : w;
      if (cur && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
  }
  if (!lines.length) {
    ctx.restore();
    return;
  }

  const lineH = basePx * 1.18;
  const startY = -((lines.length - 1) * lineH) / 2;

  ctx.translate(anchorX, posY);
  if (reactive) {
    const tilt = Math.sin(t * 2.4) * Math.min(0.035, mid * reaction * 0.03);
    ctx.rotate(tilt);
    ctx.scale(pulseScale, pulseScale);
  }

  if ('letterSpacing' in ctx && ct.spacing) {
    ctx.letterSpacing = `${(ct.spacing * U).toFixed(1)}px`;
  }

  // Optional shadow / glow
  if (ct.glow) {
    ctx.shadowColor = reactive ? c1 : (ct.color || '#ffb347');
    ctx.shadowBlur = Math.max(6 * U, (14 + bass * 22 * reaction) * U);
  } else if (ct.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.78)';
    ctx.shadowBlur = 12 * U;
    ctx.shadowOffsetY = 4 * U;
  } else {
    ctx.shadowBlur = 0;
  }

  const strokeW = Math.max(0, (ct.outlineWidth || 0) * U);
  for (let i = 0; i < lines.length; i++) {
    const ly = startY + i * lineH;
    if (strokeW > 0.2) {
      ctx.lineWidth = strokeW * 2;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = ct.outlineColor || '#000000';
      ctx.strokeText(lines[i], 0, ly, maxW);
    }
    if (reactive) {
      const tg = ctx.createLinearGradient(-maxW * 0.35, ly - basePx * 0.5, maxW * 0.35, ly + basePx * 0.5);
      tg.addColorStop(0, ct.color || '#ffffff');
      tg.addColorStop(0.55, ct.color || '#ffffff');
      tg.addColorStop(1, c2);
      ctx.fillStyle = tg;
    } else {
      ctx.fillStyle = ct.color || '#ffffff';
    }
    ctx.fillText(lines[i], 0, ly, maxW);
  }

  ctx.restore();
}

function drawVectorHeadphones(ctx, cx, cy, rad, hpColor, glowCol, glowPx, bassKick, U) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(bassKick, bassKick);

  const s = rad;
  const bandR = s * 0.86;
  const cupW = s * 0.30;
  const cupH = s * 0.56;
  const cupY = s * 0.14;
  const cupX = bandR - cupW * 0.22;

  // Ambient center glow
  if (glowPx > 0) {
    const gg = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 1.15);
    gg.addColorStop(0, ayRgba(ayHexRgb(glowCol), 0.28));
    gg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(0, 0, s * 1.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer headband metallic arch
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#1b242a';
  ctx.lineWidth = s * 0.18;
  ctx.beginPath();
  ctx.arc(0, cupY * 0.25, bandR, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();

  // Inner padded headband trim
  ctx.strokeStyle = hpColor;
  ctx.lineWidth = Math.max(2, s * 0.055);
  ctx.shadowColor = glowCol;
  ctx.shadowBlur = glowPx * 0.65;
  ctx.beginPath();
  ctx.arc(0, cupY * 0.25, bandR + s * 0.045, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  // Top cushion underside
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#0d1418';
  ctx.lineWidth = s * 0.09;
  ctx.beginPath();
  ctx.arc(0, cupY * 0.25, bandR - s * 0.085, Math.PI * 1.24, Math.PI * 1.76);
  ctx.stroke();

  // Left & Right earcups
  [-1, 1].forEach(side => {
    const ex = side * cupX;
    // Yoke fork
    ctx.strokeStyle = '#33414a';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    ctx.moveTo(side * (bandR * 0.99), cupY * 0.1);
    ctx.lineTo(ex + side * s * 0.07, cupY - cupH * 0.36);
    ctx.stroke();

    // Inner ear cushion
    ctx.fillStyle = '#0c1216';
    ayRoundRect(ctx, ex - cupW * 0.56 - side * s * 0.05, cupY - cupH * 0.48, cupW * 0.72, cupH * 0.96, s * 0.16);
    ctx.fill();

    // Outer shell
    const shGrad = ctx.createLinearGradient(ex - cupW * 0.5, cupY - cupH * 0.5, ex + cupW * 0.5, cupY + cupH * 0.5);
    shGrad.addColorStop(0, '#2a363e');
    shGrad.addColorStop(0.5, '#12191e');
    shGrad.addColorStop(1, '#26313a');
    ctx.fillStyle = shGrad;
    ayRoundRect(ctx, ex - cupW * 0.42 + side * s * 0.05, cupY - cupH * 0.44, cupW * 0.84, cupH * 0.88, s * 0.18);
    ctx.fill();

    // Accent neon rim strip
    ctx.strokeStyle = hpColor;
    ctx.lineWidth = Math.max(2, s * 0.042);
    ctx.shadowColor = glowCol;
    ctx.shadowBlur = glowPx * 0.75;
    ayRoundRect(ctx, ex - cupW * 0.34 + side * s * 0.08, cupY - cupH * 0.34, cupW * 0.62, cupH * 0.68, s * 0.14);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Bright center accent bar
    ctx.fillStyle = glowCol;
    ayRoundRect(ctx, ex - s * 0.02 + side * s * 0.10, cupY - cupH * 0.14, s * 0.06, cupH * 0.28, s * 0.03);
    ctx.fill();
  });

  ctx.restore();
}

function drawNewProPreset(ctx, p) {
  const {
    style, t, W, H, U, cx, cy, r,
    freq, time, peaks, avg, bass, mid, treble,
    reaction, glow, c1, c2,
    hpColor, hpGlow, customText, logoImg, logoOpts
  } = p;

  const rgb1 = ayHexRgb(c1);
  const rgb2 = ayHexRgb(c2);
  const bassKick = 1 + bass * reaction * 0.24;
  const glowPx = glow * U;

  const grad = ctx.createLinearGradient(cx - r * 1.6, cy - r * 1.6, cx + r * 1.6, cy + r * 1.6);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);

  const gradH = ctx.createLinearGradient(0, H * 0.85, W, H * 0.15);
  gradH.addColorStop(0, c1);
  gradH.addColorStop(1, c2);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (style) {
    /* 1. NEON REACTOR */
    case 'NEON REACTOR': {
      const baseR = r * 0.72 * bassKick;
      // Soft radial core glow (single gradient, zero blur overhead!)
      const cg = ctx.createRadialGradient(cx, cy, baseR * 0.1, cx, cy, baseR * 1.9);
      cg.addColorStop(0, ayRgba(rgb1, 0.35 + bass * 0.35));
      cg.addColorStop(0.45, ayRgba(rgb2, 0.16 + avg * 0.18));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating segmented neon rings
      ctx.lineWidth = Math.max(2, 4 * U);
      for (let s = 0; s < 6; s++) {
        const a0 = t * 0.7 + (s / 6) * Math.PI * 2;
        ctx.strokeStyle = s % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 0.86, a0, a0 + 0.65);
        ctx.stroke();

        const b0 = -t * 0.55 + (s / 6) * Math.PI * 2 + 0.2;
        ctx.globalAlpha = 0.65;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.06, b0, b0 + 0.42);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Glowing circular frequency bars
      ctx.shadowColor = c1;
      ctx.shadowBlur = glowPx * 0.7;
      const N = 72;
      for (let i = 0; i < N; i++) {
        const hf = i < N / 2 ? i : N - 1 - i;
        const v = aySpec(freq, hf / (N / 2), 0.55);
        const a = (i / N) * Math.PI * 2 - Math.PI / 2 + t * 0.12;
        const len = (8 * U + Math.pow(v, 1.15) * r * 1.18 * reaction);
        ctx.strokeStyle = i % 2 === 0 ? c1 : '#ffffff';
        ctx.lineWidth = Math.max(2, 3.6 * U);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (baseR * 1.14), cy + Math.sin(a) * (baseR * 1.14));
        ctx.lineTo(cx + Math.cos(a) * (baseR * 1.14 + len), cy + Math.sin(a) * (baseR * 1.14 + len));
        ctx.stroke();
      }
      // Inner reactor ring
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, 3 * U);
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.64, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    /* 2. HOLOGRAM TUNNEL */
    case 'HOLOGRAM TUNNEL': {
      const rings = 14;
      const sides = 6;
      const maxDim = Math.max(W, H) * 0.72;
      ctx.shadowBlur = 0;
      for (let i = rings - 1; i >= 0; i--) {
        const phase = ((i / rings) + t * (0.28 + bass * 0.35 * reaction)) % 1;
        const depth = Math.pow(phase, 1.9);
        const rr = depth * maxDim;
        const v = aySpec(freq, (i / rings) * 0.85, 0.52);
        const rot = t * 0.25 + (1 - phase) * 1.1 + v * 0.35 * reaction;
        ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = Math.sin(phase * Math.PI) * (0.45 + v * 0.55);
        ctx.lineWidth = Math.max(1.2, (1.5 + depth * 5.2 + v * 3 * reaction) * U);
        ctx.beginPath();
        for (let s = 0; s <= sides; s++) {
          const a = rot + (s / sides) * Math.PI * 2;
          const wobble = 1 + v * 0.22 * reaction * Math.sin(s * 2 + t * 3);
          const x = cx + Math.cos(a) * rr * wobble;
          const y = cy + Math.sin(a) * rr * wobble * 0.82;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // Corner glow rays
      ctx.globalAlpha = 0.25 + treble * 0.35;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 * U;
      for (let s = 0; s < sides; s++) {
        const a = t * 0.25 + (s / sides) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 16 * U, cy + Math.sin(a) * 13 * U);
        ctx.lineTo(cx + Math.cos(a) * maxDim, cy + Math.sin(a) * maxDim * 0.82);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 3. PLASMA WAVE */
    case 'PLASMA WAVE': {
      const ribbons = 5;
      const span = W * 0.96;
      const x0 = (W - span) / 2;
      const pts = 96;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowBlur = 0;
      for (let rb = 0; rb < ribbons; rb++) {
        const fShift = rb * 0.65;
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const f = i / pts;
          const env = Math.sin(f * Math.PI);
          const v = aySpec(freq, Math.abs(f - 0.5) * 2, 0.56);
          const y = cy +
            Math.sin(f * 6.5 + t * (1.8 + rb * 0.25) + fShift) * (18 + bass * 85 * reaction + v * 65 * reaction) * env * U +
            Math.sin(f * 14 - t * 3.1 + fShift) * (6 + treble * 38 * reaction) * env * U;
          const x = x0 + f * span;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rb === 2 ? '#ffffff' : (rb % 2 === 0 ? c1 : c2);
        ctx.globalAlpha = rb === 2 ? 0.85 : 0.42 + rb * 0.08;
        ctx.lineWidth = (rb === 2 ? 3.2 : 8.5 - rb) * U;
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    /* 4. CYBER SKYLINE */
    case 'CYBER SKYLINE': {
      const horizonY = H * 0.68;
      const count = 26;
      const spanW = W * 0.92;
      const startX = (W - spanW) / 2;
      const slot = spanW / count;
      const bw = slot * 0.78;

      // Horizon neon glow grid line
      ctx.strokeStyle = c2;
      ctx.lineWidth = 2.5 * U;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(W, horizonY);
      ctx.stroke();

      ctx.shadowBlur = 0;
      for (let i = 0; i < count; i++) {
        const f = i / count;
        const v = aySpec(freq, Math.abs(f - 0.5) * 2, 0.58);
        const seedH = 0.22 + ayHash(i * 19 + 5) * 0.32;
        const h = Math.max(20 * U, (seedH * 0.4 + v * 0.92 * reaction) * H * 0.48);
        const x = startX + i * slot + (slot - bw) / 2;
        const y = horizonY - h;

        const bg = ctx.createLinearGradient(x, y, x, horizonY);
        bg.addColorStop(0, i % 2 === 0 ? c1 : c2);
        bg.addColorStop(1, 'rgba(8,20,30,0.88)');
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, bw, h);

        // Glowing roof edge
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, y, bw, Math.max(2, 3 * U));

        // Antenna spire on tall buildings
        if (i % 4 === 1) {
          ctx.strokeStyle = c1;
          ctx.lineWidth = 1.6 * U;
          ctx.beginPath();
          ctx.moveTo(x + bw / 2, y);
          ctx.lineTo(x + bw / 2, y - 16 * U);
          ctx.stroke();
        }

        // Reflection beneath horizon
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.fillRect(x, horizonY + 3 * U, bw, h * 0.32);
        ctx.globalAlpha = 1;
      }
      break;
    }

    /* 5. PARTICLE SPHERE */
    case 'PARTICLE SPHERE': {
      const N = 180;
      const rad = r * 1.25 * bassKick;
      const rotY = t * 0.45;
      const rotX = 0.38 + Math.sin(t * 0.3) * 0.22;
      const cyR = Math.cos(rotY), syR = Math.sin(rotY);
      const cxR = Math.cos(rotX), sxR = Math.sin(rotX);
      const golden = Math.PI * (3 - Math.sqrt(5));
      const backDots = [], frontDots1 = [], frontDots2 = [];

      for (let i = 0; i < N; i++) {
        const y0 = 1 - (i / (N - 1)) * 2;
        const ringR = Math.sqrt(Math.max(0, 1 - y0 * y0));
        const theta = golden * i;
        const v = aySpec(freq, Math.abs(y0), 0.55);
        const disp = 1 + v * 0.36 * reaction + treble * 0.12 * Math.sin(i * 1.7 + t * 5);
        let x = Math.cos(theta) * ringR * rad * disp;
        let y = y0 * rad * disp;
        let z = Math.sin(theta) * ringR * rad * disp;

        const x1 = x * cyR - z * syR;
        const z1 = x * syR + z * cyR;
        const y2 = y * cxR - z1 * sxR;
        const z2 = y * sxR + z1 * cxR;
        const persp = 1 / (1 + z2 / (rad * 3.8));
        const px = cx + x1 * persp;
        const py = cy + y2 * persp;
        const sz = Math.max(1.2, (1.8 + persp * 3.2 + v * 2.2 * reaction) * U);

        if (z2 < 0) backDots.push(px, py, sz);
        else if (i % 2 === 0) frontDots1.push(px, py, sz);
        else frontDots2.push(px, py, sz);
      }

      ctx.shadowBlur = 0;
      const drawBatch = (arr, col, alpha) => {
        if (!arr.length) return;
        ctx.fillStyle = col;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let k = 0; k < arr.length; k += 3) {
          ctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
          ctx.arc(arr[k], arr[k + 1], arr[k + 2], 0, Math.PI * 2);
        }
        ctx.fill();
      };
      drawBatch(backDots, c2, 0.32);
      drawBatch(frontDots1, c1, 0.92);
      drawBatch(frontDots2, '#ffffff', 0.85);
      ctx.globalAlpha = 1;
      break;
    }

    /* 6. INFINITY PILLARS */
    case 'INFINITY PILLARS': {
      const pairs = 11;
      const vpY = H * 0.32;
      ctx.shadowBlur = 0;
      for (let i = pairs - 1; i >= 0; i--) {
        const phase = ((i / pairs) + t * (0.24 + bass * 0.25 * reaction)) % 1;
        const d = Math.pow(phase, 1.8);
        const spread = (0.06 + d * 0.44) * W;
        const floorY = vpY + d * H * 0.56;
        const v = aySpec(freq, i / pairs, 0.55);
        const pw = Math.max(4 * U, d * 42 * U);
        const ph = (24 + v * 195 * reaction) * (0.25 + d * 0.95) * U;

        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.92;
        [-1, 1].forEach(side => {
          const x = cx + side * spread - pw / 2;
          const pg = ctx.createLinearGradient(x, floorY - ph, x, floorY);
          pg.addColorStop(0, '#ffffff');
          pg.addColorStop(0.2, side < 0 ? c1 : c2);
          pg.addColorStop(1, ayRgba(side < 0 ? rgb1 : rgb2, 0.25));
          ctx.fillStyle = pg;
          ayRoundRect(ctx, x, floorY - ph, pw, ph, pw * 0.22);
          ctx.fill();
        });
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 7. SPIRAL DIMENSION */
    case 'SPIRAL DIMENSION': {
      const arms = 3;
      const steps = 68;
      ctx.shadowBlur = 0;
      for (let aIdx = 0; aIdx < arms; aIdx++) {
        ctx.beginPath();
        for (let i = 0; i < steps; i++) {
          const f = i / (steps - 1);
          const v = aySpec(freq, f, 0.56);
          const ang = aIdx * ((Math.PI * 2) / arms) + f * Math.PI * 5.2 + t * 0.75;
          const rad = (10 * U + f * r * 1.95 * bassKick) * (1 + v * 0.28 * reaction);
          const x = cx + Math.cos(ang) * rad;
          const y = cy + Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = aIdx === 2 ? '#ffffff' : (aIdx === 0 ? c1 : c2);
        ctx.lineWidth = (aIdx === 2 ? 1.8 : 4.2 - aIdx) * U;
        ctx.globalAlpha = aIdx === 2 ? 0.75 : 0.88;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 8. HOLO RINGS */
    case 'HOLO RINGS': {
      const rings = 6;
      ctx.shadowColor = c1;
      ctx.shadowBlur = glowPx * 0.55;
      for (let i = 0; i < rings; i++) {
        const f = i / (rings - 1);
        const v = aySpec(freq, f, 0.54);
        const rx = r * (0.55 + f * 1.15) * bassKick;
        const ry = rx * (0.28 + 0.42 * Math.abs(Math.sin(t * 0.45 + i * 0.6)));
        const tilt = t * (0.22 + i * 0.08) * (i % 2 === 0 ? 1 : -1) + i * 0.45;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = 0.55 + v * 0.45;
        ctx.lineWidth = Math.max(2, (2.2 + v * 4.5 * reaction) * U);
        ctx.setLineDash(i % 2 === 0 ? [] : [18 * U, 10 * U]);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      break;
    }

    /* 9. DIVINE MANDALA */
    case 'DIVINE MANDALA': {
      const baseR = r * 1.18 * bassKick;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.shadowBlur = 0;
      const gold1 = '#ffd166';
      const gold2 = c1 || '#ff9f1c';

      // Soft warm golden halo
      const hg = ctx.createRadialGradient(0, 0, baseR * 0.1, 0, 0, baseR * 1.65);
      hg.addColorStop(0, 'rgba(255,209,102,0.34)');
      hg.addColorStop(0.55, ayRgba(rgb2, 0.14));
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // 3 counter-rotating sacred lotus tiers
      [
        { n: 16, inner: 0.52, outer: 1.05, sp: 0.14, col: gold1 },
        { n: 12, inner: 0.34, outer: 0.78, sp: -0.22, col: gold2 },
        { n: 8,  inner: 0.18, outer: 0.52, sp: 0.30, col: '#fff3c4' }
      ].forEach((tier, ti) => {
        ctx.save();
        ctx.rotate(t * tier.sp);
        ctx.strokeStyle = tier.col;
        ctx.lineWidth = Math.max(1.6, (2.6 - ti * 0.4) * U);
        for (let i = 0; i < tier.n; i++) {
          const v = aySpec(freq, i / tier.n, 0.48);
          const ang = (i / tier.n) * Math.PI * 2;
          const pOut = baseR * (tier.outer + v * 0.28 * reaction);
          const pIn = baseR * tier.inner;
          ctx.save();
          ctx.rotate(ang);
          ctx.globalAlpha = 0.52 + v * 0.45;
          ctx.beginPath();
          ctx.moveTo(pIn, 0);
          ctx.quadraticCurveTo((pIn + pOut) * 0.55, baseR * 0.14, pOut, 0);
          ctx.quadraticCurveTo((pIn + pOut) * 0.55, -baseR * 0.14, pIn, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      });
      // Outer sacred bead ring
      ctx.fillStyle = gold1;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2 + t * 0.08;
        const br = baseR * 1.24;
        const bx = Math.cos(a) * br, by = Math.sin(a) * br;
        const bs = (2.2 + treble * 2.4 * reaction) * U;
        ctx.moveTo(bx + bs, by);
        ctx.arc(bx, by, bs, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
    }

    /* 10. AGNI AURA */
    case 'AGNI AURA': {
      const baseR = r * 0.85 * bassKick;
      ctx.shadowBlur = 0;
      const fg = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * 2.0);
      fg.addColorStop(0, 'rgba(255,220,100,0.45)');
      fg.addColorStop(0.45, 'rgba(255,90,24,0.28)');
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 2.0, 0, Math.PI * 2);
      ctx.fill();

      // Stylized flame tongues around circle
      const flames = 44;
      for (let i = 0; i < flames; i++) {
        const v = aySpec(freq, (i % 22) / 22, 0.52);
        const a = (i / flames) * Math.PI * 2 - Math.PI / 2;
        const flicker = 0.72 + 0.28 * Math.sin(t * 7 + i * 2.1);
        const h = (18 + v * r * 1.15 * reaction) * flicker;
        const tipA = a + Math.sin(t * 5 + i) * 0.08;
        ctx.fillStyle = i % 3 === 0 ? '#ffe169' : (i % 2 === 0 ? '#ff7b00' : '#d62828');
        ctx.globalAlpha = 0.55 + v * 0.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a - 0.07) * baseR, cy + Math.sin(a - 0.07) * baseR);
        ctx.quadraticCurveTo(
          cx + Math.cos(tipA) * (baseR + h * 0.6),
          cy + Math.sin(tipA) * (baseR + h * 0.6),
          cx + Math.cos(tipA) * (baseR + h),
          cy + Math.sin(tipA) * (baseR + h)
        );
        ctx.quadraticCurveTo(
          cx + Math.cos(a + 0.09) * (baseR + h * 0.45),
          cy + Math.sin(a + 0.09) * (baseR + h * 0.45),
          cx + Math.cos(a + 0.07) * baseR,
          cy + Math.sin(a + 0.07) * baseR
        );
        ctx.fill();
      }
      // Rising deterministic embers (batched)
      ctx.fillStyle = '#ffd166';
      ctx.globalAlpha = 0.7 + treble * 0.3;
      ctx.beginPath();
      for (let i = 0; i < 40; i++) {
        const phase = (ayHash(i * 11) + t * (0.25 + ayHash(i * 3) * 0.35)) % 1;
        const ex = cx + (ayHash(i * 7) - 0.5) * r * 2.6 + Math.sin(t * 2 + i) * 14 * U;
        const ey = cy + baseR * 0.9 - phase * r * 2.6;
        const es = (1.5 + (1 - phase) * 2.5 + treble * 1.5) * U;
        ctx.moveTo(ex + es, ey);
        ctx.arc(ex, ey, es, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    /* 11. COSMIC HALO */
    case 'COSMIC HALO': {
      const baseR = r * 1.05 * bassKick;
      ctx.shadowBlur = 0;
      // Double bass-responsive outer ring
      ctx.strokeStyle = c1;
      ctx.lineWidth = (3 + bass * 4 * reaction) * U;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = c2;
      ctx.lineWidth = 1.8 * U;
      ctx.globalAlpha = 0.45 + bass * 0.4;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.24 + bass * 22 * U, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating cosmic dust particles (180 batched into 2 paths)
      const p1 = [], p2 = [];
      for (let i = 0; i < 180; i++) {
        const ringBand = 0.65 + ayHash(i * 13) * 1.25;
        const speed = (0.12 + ayHash(i * 5) * 0.32) * (i % 2 === 0 ? 1 : -1);
        const a = ayHash(i * 23) * Math.PI * 2 + t * speed;
        const v = aySpec(freq, (i % 45) / 45, 0.56);
        const dist = baseR * ringBand * (1 + v * 0.16 * reaction);
        const px = cx + Math.cos(a) * dist;
        const py = cy + Math.sin(a) * dist;
        const sz = (1.1 + ayHash(i * 17) * 2.2 + treble * 1.8 * reaction) * U;
        if (i % 3 === 0) p2.push(px, py, sz);
        else p1.push(px, py, sz);
      }
      ctx.fillStyle = c1;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      for (let k = 0; k < p1.length; k += 3) { ctx.moveTo(p1[k] + p1[k + 2], p1[k + 1]); ctx.arc(p1[k], p1[k + 1], p1[k + 2], 0, Math.PI * 2); }
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.88;
      ctx.beginPath();
      for (let k = 0; k < p2.length; k += 3) { ctx.moveTo(p2[k] + p2[k + 2], p2[k + 1]); ctx.arc(p2[k], p2[k + 1], p2[k + 2], 0, Math.PI * 2); }
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    /* 12. TEMPLE RESONANCE */
    case 'TEMPLE RESONANCE': {
      const rings = 9;
      ctx.shadowBlur = 0;
      const gold = '#ffd166';
      for (let i = 0; i < rings; i++) {
        const phase = ((i / rings) + t * (0.20 + bass * 0.22 * reaction)) % 1;
        const rr = phase * r * 2.35;
        const v = aySpec(freq, i / rings, 0.48);
        ctx.strokeStyle = i % 2 === 0 ? gold : c2;
        ctx.globalAlpha = (1 - phase) * (0.55 + v * 0.45);
        ctx.lineWidth = Math.max(1.5, (2.2 + (1 - phase) * 5.2 + v * 3 * reaction) * U);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      // 8-point sacred star bell crest
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.16);
      ctx.strokeStyle = '#fff1b8';
      ctx.lineWidth = Math.max(1.8, 2.5 * U);
      ctx.globalAlpha = 0.82;
      const sr = r * 0.56 * bassKick;
      for (let sq = 0; sq < 2; sq++) {
        ctx.save();
        ctx.rotate(sq * Math.PI / 4);
        ctx.strokeRect(-sr, -sr, sr * 2, sr * 2);
        ctx.restore();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
    }

    /* 13. ELEGANT WAVE */
    case 'ELEGANT WAVE': {
      const span = W * 0.9;
      const x0 = (W - span) / 2;
      const pts = 96;
      ctx.shadowBlur = 0;
      [0, 1, 2].forEach(idx => {
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const f = i / pts;
          const env = Math.sin(f * Math.PI);
          const v = aySpec(freq, Math.abs(f - 0.5) * 2, 0.55);
          const amp = (14 + v * 125 * reaction) * env * U;
          const y = cy + Math.sin(f * 5.5 + t * (1.2 + idx * 0.25) + idx * 0.9) * amp;
          const x = x0 + f * span;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = idx === 1 ? '#ffffff' : (idx === 0 ? c1 : c2);
        ctx.globalAlpha = idx === 1 ? 0.9 : 0.45;
        ctx.lineWidth = (idx === 1 ? 2.4 : 1.5) * U;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      break;
    }

    /* 14. FLOATING DOTS */
    case 'FLOATING DOTS': {
      const cols = 28;
      const rows = 10;
      const spanW = W * 0.84;
      const spanH = H * 0.48;
      const startX = (W - spanW) / 2;
      const baseY = cy + spanH * 0.46;
      const dx = spanW / cols;
      const dy = spanH / rows;
      const rDot = Math.min(dx, dy) * 0.24;
      const d1 = [], d2 = [];

      for (let c = 0; c < cols; c++) {
        const v = aySpec(freq, c / cols, 0.54);
        const lit = Math.min(rows, Math.max(1, Math.round(v * rows * reaction * 1.25)));
        const x = startX + c * dx + dx / 2;
        const drift = Math.sin(t * 2.2 + c * 0.45) * 4 * U;
        for (let rw = 0; rw < lit; rw++) {
          const y = baseY - rw * dy + drift;
          if (rw === lit - 1) d2.push(x, y);
          else d1.push(x, y);
        }
      }
      ctx.shadowBlur = 0;
      ctx.fillStyle = c1;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      for (let k = 0; k < d1.length; k += 2) { ctx.moveTo(d1[k] + rDot, d1[k + 1]); ctx.arc(d1[k], d1[k + 1], rDot, 0, Math.PI * 2); }
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      for (let k = 0; k < d2.length; k += 2) { ctx.moveTo(d2[k] + rDot * 1.2, d2[k + 1]); ctx.arc(d2[k], d2[k + 1], rDot * 1.2, 0, Math.PI * 2); }
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }

    /* 15. MIRROR PULSE */
    case 'MIRROR PULSE': {
      const bars = 40;
      const spanW = W * 0.88;
      const startX = (W - spanW) / 2;
      const slot = spanW / bars;
      const bw = Math.max(3, slot * 0.58);
      ctx.shadowColor = c1;
      ctx.shadowBlur = glowPx * 0.45;
      // Thin center line
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(startX, cy - 1 * U, spanW, 2 * U);
      for (let i = 0; i < bars; i++) {
        const dist = Math.abs(i / (bars - 1) - 0.5) * 2;
        const v = aySpec(freq, dist, 0.54);
        const halfH = Math.max(5 * U, (v * H * 0.25 * reaction + 6 * U));
        const x = startX + i * slot + (slot - bw) / 2;
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ayRoundRect(ctx, x, cy - halfH, bw, halfH * 2, bw / 2);
        ctx.fill();
      }
      break;
    }

    /* 16. CIRCULAR OSCILLATOR */
    case 'CIRCULAR OSCILLATOR': {
      const baseR = r * 1.08 * bassKick;
      const N = 128;
      ctx.shadowColor = c1;
      ctx.shadowBlur = glowPx * 0.65;
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, 3.6 * U);
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const idx = i % N;
        const a = (idx / N) * Math.PI * 2 - Math.PI / 2;
        let disp = 0;
        if (time && time.length) {
          const ti = Math.floor((idx / N) * time.length);
          disp = ((time[ti] - 128) / 128) * r * 0.65 * reaction;
        } else {
          const v = aySpec(freq, (idx % 64) / 64, 0.55);
          disp = Math.sin(idx * 0.35 + t * 4.5) * (8 + v * r * 0.42 * reaction);
        }
        const rr = baseR + disp;
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1.4 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    /* 17. HEADPHONE REACTOR */
    case 'HEADPHONE REACTOR': {
      const hpCol = hpColor || c1 || '#20d4bd';
      const glCol = hpGlow || c2 || '#ff9b38';
      const baseR = r * 1.05 * bassKick;

      // Surrounding circular spectrum
      const bars = 68;
      ctx.shadowColor = glCol;
      ctx.shadowBlur = glowPx * 0.55;
      for (let i = 0; i < bars; i++) {
        const half = i < bars / 2 ? i : bars - 1 - i;
        const v = aySpec(freq, half / (bars / 2), 0.56);
        const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const len = 8 * U + Math.pow(v, 1.15) * r * 0.88 * reaction;
        ctx.strokeStyle = i % 2 === 0 ? hpCol : glCol;
        ctx.lineWidth = Math.max(2, 3.6 * U);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (baseR * 1.10), cy + Math.sin(a) * (baseR * 1.10));
        ctx.lineTo(cx + Math.cos(a) * (baseR * 1.10 + len), cy + Math.sin(a) * (baseR * 1.10 + len));
        ctx.stroke();
      }
      // High-frequency spark particles (batched, zero blur)
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.55 + treble * 0.45;
      ctx.beginPath();
      for (let i = 0; i < 64; i++) {
        const a = ayHash(i * 17) * Math.PI * 2 + t * (0.25 + ayHash(i * 3) * 0.45);
        const dist = baseR * (1.28 + ayHash(i * 9) * 0.72 + treble * 0.25 * reaction);
        const sx = cx + Math.cos(a) * dist;
        const sy = cy + Math.sin(a) * dist;
        const sz = (1.1 + ayHash(i * 23) * 2.1 + treble * 1.5) * U;
        ctx.moveTo(sx + sz, sy);
        ctx.arc(sx, sy, sz, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.globalAlpha = 1;

      // Crisp centered futuristic vector headphones
      drawVectorHeadphones(ctx, cx, cy, baseR * 0.90, hpCol, glCol, glowPx, 1 + bass * reaction * 0.08, U);
      break;
    }

    /* 18. KINETIC TYPOGRAPHY */
    case 'KINETIC TYPOGRAPHY': {
      // Optional reactive circular/horizontal waveform centered behind text
      ctx.shadowBlur = 0;
      const ktX = W * 0.5;
      const ktY = (customText && customText.pos === 'top') ? H * 0.17 : (customText && customText.pos === 'bottom') ? H * 0.80 : H * 0.5;
      const baseR = r * 1.32 * bassKick;
      ctx.strokeStyle = c1;
      ctx.globalAlpha = 0.28 + bass * 0.35;
      ctx.lineWidth = Math.max(2, 2.8 * U);
      ctx.beginPath();
      ctx.arc(ktX, ktY, baseR, 0, Math.PI * 2);
      ctx.stroke();

      const bars = 48;
      for (let i = 0; i < bars; i++) {
        const v = aySpec(freq, Math.abs(i / (bars - 1) - 0.5) * 2, 0.54);
        const x = W * 0.1 + (i / (bars - 1)) * W * 0.8;
        const h = (6 + v * H * 0.24 * reaction);
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = 0.22 + v * 0.38;
        ctx.fillRect(x - 2 * U, ktY - h / 2, 4 * U, h);
      }
      ctx.globalAlpha = 1;

      const hasUserText = customText && String(customText.text || '').trim().length > 0;
      const textObj = hasUserText
        ? { ...customText, show: true }
        : (p.isExport ? null : {
            show: true, text: 'YOUR TEXT', font: 'display', size: 110,
            color: '#ffffff', outlineColor: c1, outlineWidth: 3,
            align: 'center', pos: 'center', opacity: 65, shadow: true, glow: true, spacing: 2
          });
      if (textObj) {
        drawCustomTextOverlay(ctx, W, H, U, textObj, {
          reactive: true, bass, mid, reaction, t, c1, c2
        });
      }
      break;
    }

    /* 19. LOGO REACTOR */
    case 'LOGO REACTOR': {
      const lo = logoOpts || {};
      const lx = W * ((lo.x !== undefined ? lo.x : 50) / 100);
      const ly = H * ((lo.y !== undefined ? lo.y : 50) / 100);
      const ringCol = lo.ringColor || c1 || '#20d4bd';
      const lSize = Math.min(W, H) * 0.24 * ((lo.size !== undefined ? lo.size : 100) / 100);
      const lRadius = Math.max(46 * U, lSize * 0.62) * bassKick;
      const showRings = lo.rings !== false;

      if (showRings) {
        // Optional subtle particles
        ctx.shadowBlur = 0;
        ctx.fillStyle = ringCol;
        ctx.globalAlpha = 0.55 + treble * 0.4;
        ctx.beginPath();
        for (let i = 0; i < 64; i++) {
          const a = ayHash(i * 19) * Math.PI * 2 + t * 0.25 * (i % 2 === 0 ? 1 : -1);
          const dist = lRadius * (1.35 + ayHash(i * 11) * 0.62 + treble * 0.18 * reaction);
          const px = lx + Math.cos(a) * dist, py = ly + Math.sin(a) * dist;
          const sz = (1.2 + ayHash(i * 7) * 2.0) * U;
          ctx.moveTo(px + sz, py);
          ctx.arc(px, py, sz, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.globalAlpha = 1;

        // Circular audio spectrum surrounding logo
        const bars = 64;
        ctx.shadowColor = ringCol;
        ctx.shadowBlur = ((lo.glow !== undefined ? lo.glow : glow) * U) * 0.6;
        for (let i = 0; i < bars; i++) {
          const hf = i < bars / 2 ? i : bars - 1 - i;
          const v = aySpec(freq, hf / (bars / 2), 0.56);
          const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
          const len = 6 * U + Math.pow(v, 1.15) * lRadius * 0.78 * reaction;
          ctx.strokeStyle = i % 2 === 0 ? ringCol : c2;
          ctx.lineWidth = Math.max(2, 3.4 * U);
          ctx.beginPath();
          ctx.moveTo(lx + Math.cos(a) * (lRadius * 1.06), ly + Math.sin(a) * (lRadius * 1.06));
          ctx.lineTo(lx + Math.cos(a) * (lRadius * 1.06 + len), ly + Math.sin(a) * (lRadius * 1.06 + len));
          ctx.stroke();
        }
        ctx.strokeStyle = ringCol;
        ctx.lineWidth = Math.max(2, 3.5 * U);
        ctx.beginPath();
        ctx.arc(lx, ly, lRadius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Draw uploaded logo preserving PNG transparency!
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = Math.max(0.1, Math.min(1, (lo.opacity !== undefined ? lo.opacity : 100) / 100));
      if (logoImg) {
        const box = lRadius * 1.62;
        const sc = Math.min(box / logoImg.width, box / logoImg.height);
        const lw = logoImg.width * sc;
        const lh = logoImg.height * sc;
        ctx.drawImage(logoImg, lx - lw / 2, ly - lh / 2, lw, lh);
      } else {
        // Subtle placeholder badge until user uploads logo (NO forced AY branding!)
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.setLineDash([6 * U, 5 * U]);
        ctx.lineWidth = 2 * U;
        ctx.beginPath();
        ctx.arc(lx, ly, lRadius * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,255,255,0.72)';
        ctx.font = `700 ${Math.round(14 * U)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('UPLOAD LOGO', lx, ly);
      }
      ctx.restore();
      break;
    }

    default:
      break;
  }

  ctx.restore();
}

// Render crisp miniature static preview thumbnail for each NEW PRESET card
function drawProPresetThumbnail(thumbCanvas, presetName, c1 = '#20d4bd', c2 = '#ff9b38') {
  if (!thumbCanvas) return;
  const W = thumbCanvas.width;
  const H = thumbCanvas.height;
  const ctx = thumbCanvas.getContext('2d');
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#051a20');
  bg.addColorStop(1, '#18102d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Deterministic vibrant showcase spectrum so thumbnails look alive
  const fakeFreq = new Uint8Array(128);
  for (let i = 0; i < 128; i++) {
    fakeFreq[i] = Math.round(90 + 135 * Math.abs(Math.sin(i * 0.22 + presetName.length * 0.5)));
  }
  const fakeTime = new Uint8Array(128);
  for (let i = 0; i < 128; i++) {
    fakeTime[i] = Math.round(128 + 68 * Math.sin(i * 0.35));
  }
  drawNewProPreset(ctx, {
    style: presetName,
    t: 2.1,
    W, H, U: Math.min(W, H) / 220,
    cx: W * 0.5, cy: H * 0.5, r: Math.min(W, H) * 0.26,
    freq: fakeFreq, time: fakeTime, peaks: null,
    avg: 0.45, bass: 0.58, mid: 0.42, treble: 0.48,
    reaction: 0.9, glow: 28, c1, c2,
    hpColor: '#20d4bd', hpGlow: '#ff9b38',
    customText: presetName === 'KINETIC TYPOGRAPHY' ? {
      show: true, text: 'BEAT', font: 'display', size: 120,
      color: '#ffffff', outlineColor: c1, outlineWidth: 2,
      align: 'center', pos: 'center', opacity: 100, shadow: true, glow: true, spacing: 2
    } : null,
    logoImg: null,
    logoOpts: { x: 50, y: 50, size: 105, opacity: 100, ringColor: c1, glow: 25, rings: true }
  });
}
