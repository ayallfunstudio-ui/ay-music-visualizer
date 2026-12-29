/* =========================================================
   ALL 26 DISTINCT, DETERMINISTIC, AUDIO-REACTIVE PRESETS
   Shared identically between Live Preview & Offline Export!
   Zero Math.random() calls inside draw for 100% determinism.
   ========================================================= */
const AY_PRESETS = [
  'NCS Circle', 'Particles', 'Particle Wave', 'Sacred Mandala',
  'Fire Ring', 'Golden Frequency', 'Galaxy Halo', 'Twin Spectrum',
  'Temple Bells', 'Cosmic Particle Wave', 'Solar Particle Ring', 'Sacred Music Mandala',
  'Classic Bars', 'Capsules', 'Mirror Bars', 'Pulse Rings',
  'Radial Wave', 'Sunburst', 'Oscilloscope', 'Soft Wave',
  'Dot Matrix', 'LED Equalizer', '3D Orb', '3D Tunnel',
  '3D Skyline', '3D Pillars'
];

// Deterministic hash [0, 1)
function ayHash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

// Convert hex (#rrggbb) to r,g,b tuple
function ayHexRgb(hex) {
  const h = (hex || '#ffb347').replace('#', '');
  const full = h.length === 3 ? h[0] + h[0] + h[1] + h[1] + h[2] + h[2] : h;
  const n = parseInt(full, 16) || 0xffb347;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function ayRgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

// Sample spectrum smoothly using logarithmic musical frequency curve (35Hz..11kHz)
// plus subtle high-frequency presence tilt so bars/rings dance richly end-to-end!
function aySpec(freq, frac, maxSpan = 0.6) {
  if (!freq || !freq.length) return 0;
  const f = Math.max(0, Math.min(1, frac));
  const minBin = 1;
  const maxBin = Math.max(minBin + 4, Math.floor((freq.length - 1) * maxSpan));
  const pos = minBin * Math.pow(maxBin / minBin, f);
  const i0 = Math.min(freq.length - 1, Math.floor(pos));
  const i1 = Math.min(freq.length - 1, i0 + 1);
  const lerp = pos - i0;
  const raw = (freq[i0] * (1 - lerp) + freq[i1] * lerp) / 255;
  // Gentle high-end lift so mid/treble bands stay expressive alongside kick/bass
  const tilt = 0.88 + f * 0.95;
  return Math.min(1, Math.pow(raw * tilt, 0.92));
}

// Draw rounded rect helper (safe across older WebViews)
function ayRoundRect(ctx, x, y, w, h, rad) {
  const rr = Math.min(rad, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawVisualizerPreset(ctx, p) {
  const {
    style, t, W, H, U, cx, cy, r,
    freq, time, peaks, avg, bass, mid, treble,
    reaction, glow, c1, c2
  } = p;

  const rgb1 = ayHexRgb(c1);
  const rgb2 = ayHexRgb(c2);
  const grad = ctx.createLinearGradient(cx - r * 1.4, cy - r * 1.4, cx + r * 1.4, cy + r * 1.4);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);

  const gradH = ctx.createLinearGradient(0, H * 0.85, W, H * 0.15);
  gradH.addColorStop(0, c1);
  gradH.addColorStop(1, c2);

  const amp = 0.12 + avg * reaction * 1.35;
  const bassKick = 1 + bass * reaction * 0.22;
  const glowPx = glow * U;

  ctx.save();
  ctx.shadowColor = c1;
  ctx.shadowBlur = glowPx * 0.85;
  ctx.strokeStyle = grad;
  ctx.fillStyle = grad;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (style) {
    /* 1. NCS Circle */
    case 'NCS Circle': {
      const N = 96;
      const baseR = r * 0.72 * bassKick;
      // Outer bass shock halo
      ctx.save();
      ctx.globalAlpha = 0.22 + bass * 0.35;
      ctx.lineWidth = 2.5 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.24 + bass * reaction * 28 * U, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // Mirrored radial bars
      for (let i = 0; i < N; i++) {
        const halfIdx = i < N / 2 ? i : N - 1 - i;
        const v = aySpec(freq, halfIdx / (N / 2), 0.52);
        const a = (i / N) * Math.PI * 2 - Math.PI / 2 + t * 0.08;
        const len = (6 + Math.pow(v, 1.25) * r * 1.15 * reaction);
        const x1 = cx + Math.cos(a) * baseR;
        const y1 = cy + Math.sin(a) * baseR;
        const x2 = cx + Math.cos(a) * (baseR + len);
        const y2 = cy + Math.sin(a) * (baseR + len);
        ctx.lineWidth = Math.max(2, 4.2 * U);
        ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // crisp tip dot
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * (baseR + len + 5 * U), cy + Math.sin(a) * (baseR + len + 5 * U), 1.8 * U, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp inner ring
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.5 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.96, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    /* 2. Particles */
    case 'Particles': {
      const baseR = r * 0.72 * bassKick;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();

      const count = 170;
      for (let i = 0; i < count; i++) {
        const seed = ayHash(i + 1);
        const seed2 = ayHash(i + 101);
        const a = i * 2.39996 + t * (0.14 + seed * 0.25) * (i % 2 === 0 ? 1 : -0.7);
        const v = aySpec(freq, seed, 0.6);
        const radial = baseR * (0.85 + seed2 * 1.45) + v * reaction * r * 0.55 + bass * reaction * 22 * U;
        const px = cx + Math.cos(a) * radial;
        const py = cy + Math.sin(a) * radial;
        const sz = (1.6 + seed * 2.8 + v * 3.8 * reaction) * U;
        ctx.globalAlpha = 0.25 + seed2 * 0.4 + v * 0.35;
        ctx.fillStyle = i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? c1 : c2);
        ctx.beginPath();
        ctx.arc(px, py, sz, 0, Math.PI * 2);
        ctx.fill();
        // subtle motion trail
        if (i % 3 === 0 && v > 0.25) {
          ctx.strokeStyle = i % 2 === 0 ? ayRgba(rgb1, 0.35) : ayRgba(rgb2, 0.35);
          ctx.lineWidth = 1.4 * U;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - Math.cos(a) * v * 28 * U, py - Math.sin(a) * v * 28 * U);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 3. Particle Wave */
    case 'Particle Wave': {
      const rows = 5;
      const cols = 54;
      const spanW = W * 0.92;
      const startX = (W - spanW) / 2;
      const baseY = cy + H * 0.04;
      for (let row = 0; row < rows; row++) {
        const rf = row / (rows - 1);
        const ampRow = (0.55 + rf * 0.65) * reaction * H * 0.16;
        const phase = t * (1.2 + row * 0.35) + row * 1.1;
        for (let i = 0; i < cols; i++) {
          const xf = i / (cols - 1);
          const v = aySpec(freq, xf, 0.55);
          const env = Math.sin(xf * Math.PI);
          const x = startX + xf * spanW;
          const y = baseY + (row - 2) * 28 * U + Math.sin(xf * 9 + phase) * (16 * U + v * ampRow) * (0.35 + env * 0.65);
          const sz = (1.8 + v * 4.4 * reaction + rf * 1.2) * U;
          ctx.globalAlpha = (0.35 + v * 0.65) * (0.55 + 0.45 * env);
          ctx.fillStyle = row % 2 === 0 ? c1 : c2;
          ctx.beginPath();
          ctx.arc(x, y, sz, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 4. Sacred Mandala */
    case 'Sacred Mandala': {
      ctx.save();
      ctx.translate(cx, cy);
      const petals = 12;
      const baseR = r * 0.88 * bassKick;
      ctx.rotate(t * 0.16);
      // Outer lotus petals
      for (let layer = 0; layer < 3; layer++) {
        const lr = baseR * (0.68 + layer * 0.28);
        const rotOff = layer * (Math.PI / petals);
        ctx.save();
        ctx.rotate(rotOff * (layer % 2 === 0 ? 1 : -1) - t * 0.08 * layer);
        for (let i = 0; i < petals; i++) {
          const a = (i / petals) * Math.PI * 2;
          const v = aySpec(freq, (i % 6) / 6, 0.48);
          const len = lr + v * r * 0.42 * reaction;
          ctx.save();
          ctx.rotate(a);
          ctx.strokeStyle = layer === 1 ? c2 : c1;
          ctx.fillStyle = ayRgba(layer === 1 ? rgb2 : rgb1, 0.12 + v * 0.18);
          ctx.lineWidth = (2.6 - layer * 0.5) * U;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(len * 0.28, -len * 0.24, len, 0);
          ctx.quadraticCurveTo(len * 0.28, len * 0.24, 0, 0);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
      // Geometric inner hex star
      ctx.lineWidth = 2.6 * U;
      ctx.strokeStyle = '#fff9';
      for (let s = 0; s < 2; s++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = s * Math.PI / 3 + (i * Math.PI * 2) / 3 - t * 0.22;
          const rr = r * 0.56 * bassKick;
          if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.stroke();
      }
      // Center bindu ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22 * bassKick, 0, Math.PI * 2);
      ctx.strokeStyle = c1;
      ctx.lineWidth = 4 * U;
      ctx.stroke();
      ctx.restore();
      break;
    }

    /* 5. Fire Ring */
    case 'Fire Ring': {
      const baseR = r * 0.72 * bassKick;
      ctx.shadowColor = '#ff4d1a';
      ctx.shadowBlur = glowPx * 1.3;
      const layers = [
        { count: 72, scale: 1.38, col: 'rgba(255,60,18,0.68)', w: 0.22 },
        { count: 80, scale: 1.05, col: 'rgba(255,145,30,0.84)', w: 0.16 },
        { count: 64, scale: 0.65, col: 'rgba(255,240,145,0.9)', w: 0.1 }
      ];
      for (let L = 0; L < layers.length; L++) {
        const lay = layers[L];
        ctx.beginPath();
        for (let i = 0; i <= lay.count; i++) {
          const idx = i % lay.count;
          const a = (idx / lay.count) * Math.PI * 2 - Math.PI / 2;
          const v = aySpec(freq, (idx % 36) / 36, 0.5);
          const flick = 0.65 + 0.35 * Math.sin(t * (9 + L * 3) + idx * 1.7 + L);
          const flame = (v * r * 0.95 * reaction * lay.scale + bass * r * 0.26 * lay.scale) * flick + 10 * U;
          const rr = baseR + flame;
          const x = cx + Math.cos(a) * rr;
          const y = cy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = lay.col;
        ctx.fill();
      }
      // Dark inner cutout halo
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(18,4,2,0.72)';
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.97, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 4 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();
      // Rising embers
      for (let e = 0; e < 38; e++) {
        const seed = ayHash(e + 55);
        const prog = (t * (0.28 + seed * 0.45) + seed) % 1;
        const a = seed * Math.PI * 2 + Math.sin(t * 2 + e) * 0.2;
        const dist = baseR * 1.05 + prog * r * (0.9 + bass * 0.7);
        ctx.globalAlpha = (1 - prog) * 0.85;
        ctx.fillStyle = e % 2 === 0 ? '#ffe16b' : '#ff6b2b';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist - prog * 28 * U, (1.5 + (1 - prog) * 3) * U, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 6. Golden Frequency */
    case 'Golden Frequency': {
      ctx.save();
      ctx.translate(cx, cy);
      const pts = 180;
      const goldenAngle = 2.399963229728653;
      for (let i = 0; i < pts; i++) {
        const frac = i / pts;
        const v = aySpec(freq, frac, 0.58);
        const ang = i * goldenAngle + t * 0.14;
        const rad = Math.sqrt(frac) * r * (1.28 + bass * 0.25 * reaction) + v * 20 * U * reaction;
        const x = Math.cos(ang) * rad;
        const y = Math.sin(ang) * rad;
        const sz = (1.6 + v * 5.2 * reaction + (1 - frac) * 1.4) * U;
        ctx.globalAlpha = 0.25 + v * 0.75;
        ctx.fillStyle = i % 3 === 0 ? '#ffe599' : (i % 2 === 0 ? c1 : c2);
        ctx.beginPath();
        ctx.arc(x, y, sz, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Three delicate golden spiral arms
      ctx.lineWidth = 2 * U;
      for (let arm = 0; arm < 3; arm++) {
        ctx.strokeStyle = arm === 1 ? c2 : '#ffd66b';
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        for (let k = 0; k <= 64; k++) {
          const kf = k / 64;
          const v = aySpec(freq, kf, 0.5);
          const a = arm * (Math.PI * 2 / 3) + kf * Math.PI * 3.1 + t * 0.22;
          const rad = r * 0.18 + kf * r * 1.15 + v * 28 * U * reaction;
          if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      break;
    }

    /* 7. Galaxy Halo */
    case 'Galaxy Halo': {
      ctx.save();
      ctx.translate(cx, cy);
      const arms = 4;
      const perArm = 55;
      for (let arm = 0; arm < arms; arm++) {
        const baseA = (arm / arms) * Math.PI * 2 + t * 0.2;
        for (let i = 0; i < perArm; i++) {
          const frac = i / perArm;
          const v = aySpec(freq, frac, 0.55);
          const swirl = baseA + frac * 2.75 + Math.sin(t + i * 0.1) * 0.08;
          const dist = r * 0.28 + frac * r * (1.28 + bass * 0.22 * reaction);
          const spread = (ayHash(arm * 100 + i) - 0.5) * 32 * U * (0.4 + frac);
          const x = Math.cos(swirl) * dist - Math.sin(swirl) * spread;
          const y = (Math.sin(swirl) * dist + Math.cos(swirl) * spread) * 0.78;
          const sz = (1.3 + (1 - frac) * 2.8 + v * 4.2 * reaction) * U;
          ctx.globalAlpha = (1 - frac * 0.45) * (0.4 + v * 0.6);
          ctx.fillStyle = i % 5 === 0 ? '#ffffff' : (arm % 2 === 0 ? c1 : c2);
          ctx.beginPath();
          ctx.arc(x, y, sz, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Tilted glowing halo rings
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 2.8 * U;
      ctx.strokeStyle = c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.15 * bassKick, r * 0.42 * bassKick, -0.22 + t * 0.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = c2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96 * bassKick, r * 0.32 * bassKick, 0.18 - t * 0.05, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.restore();
      break;
    }

    /* 8. Twin Spectrum */
    case 'Twin Spectrum': {
      const bars = 28;
      const gap = Math.max(3, 5 * U);
      const halfSpan = Math.min(H * 0.62, r * 2.9);
      const bh = Math.max(4 * U, (halfSpan / bars) - gap);
      // Left & right mirrored wings around (cx, cy)
      for (const side of [-1, 1]) {
        for (let i = 0; i < bars; i++) {
          const f = Math.abs((i / (bars - 1)) - 0.5) * 2;
          const v = aySpec(freq, 1 - f * 0.88, 0.56);
          const len = 14 * U + v * r * 1.45 * reaction;
          const y = cy + (i - (bars - 1) / 2) * (bh + gap);
          const x = side < 0 ? cx - r * 0.28 - len : cx + r * 0.28;
          ctx.fillStyle = side < 0 ? c1 : c2;
          ctx.globalAlpha = 0.55 + v * 0.45;
          ayRoundRect(ctx, x, y - bh / 2, len, bh, bh / 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      // Central glowing core ring
      ctx.strokeStyle = grad;
      ctx.lineWidth = 4 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.22 * bassKick, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    /* 9. Temple Bells */
    case 'Temple Bells': {
      const count = 7;
      const span = Math.min(W * 0.84, r * 4.2);
      const startX = cx - span / 2;
      const topY = Math.max(H * 0.14, cy - r * 1.05);
      // Hanging arch beam
      ctx.strokeStyle = c1;
      ctx.lineWidth = 4 * U;
      ctx.beginPath();
      ctx.moveTo(startX - 24 * U, topY);
      ctx.quadraticCurveTo(cx, topY - 26 * U, startX + span + 24 * U, topY);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const xf = count > 1 ? i / (count - 1) : 0.5;
        const bx = startX + xf * span;
        const v = aySpec(freq, Math.abs(xf - 0.5) * 1.8, 0.48);
        const chainLen = (48 + Math.abs(xf - 0.5) * 90) * U;
        const bellScale = (0.72 + (1 - Math.abs(xf - 0.5) * 1.3) * 0.52) * U * (r / 150);
        const swing = Math.sin(t * (2.6 + i * 0.35)) * (0.04 + v * 0.26 * reaction);
        const bw = 42 * bellScale;
        const bh = 54 * bellScale;

        ctx.save();
        ctx.translate(bx, topY);
        ctx.rotate(swing);
        // Chain
        ctx.strokeStyle = '#ffd66b';
        ctx.lineWidth = 2.4 * U;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, chainLen);
        ctx.stroke();
        // Bell silhouette
        ctx.translate(0, chainLen);
        const bg = ctx.createLinearGradient(-bw / 2, 0, bw / 2, bh);
        bg.addColorStop(0, c1);
        bg.addColorStop(0.55, '#ffe7a3');
        bg.addColorStop(1, c2);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-bw * 0.28, 0);
        ctx.bezierCurveTo(-bw * 0.32, bh * 0.55, -bw * 0.65, bh * 0.72, -bw * 0.7, bh);
        ctx.lineTo(bw * 0.7, bh);
        ctx.bezierCurveTo(bw * 0.65, bh * 0.72, bw * 0.32, bh * 0.55, bw * 0.28, 0);
        ctx.closePath();
        ctx.fill();
        // Clapper
        ctx.fillStyle = '#fff5d1';
        ctx.beginPath();
        ctx.arc(0, bh + 5 * bellScale, 7 * bellScale, 0, Math.PI * 2);
        ctx.fill();
        // Concentric sound ripple when loud
        if (v > 0.22) {
          ctx.globalAlpha = Math.min(0.8, v * 0.9);
          ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
          ctx.lineWidth = 2 * U;
          ctx.beginPath();
          ctx.arc(0, bh * 0.85, (18 + v * 58 * reaction) * bellScale, 0.25, Math.PI - 0.25);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.restore();
      }
      break;
    }

    /* 10. Cosmic Particle Wave */
    case 'Cosmic Particle Wave': {
      const rows = 14;
      const cols = 42;
      const horizonY = H * 0.32;
      ctx.save();
      ctx.shadowBlur = 0;
      for (let rz = 0; rz < rows; rz++) {
        const depth = (rz + 1) / rows;
        const persp = 0.26 + depth * 0.95;
        const yBase = horizonY + Math.pow(depth, 1.35) * (H * 0.56);
        ctx.globalAlpha = 0.18 + depth * 0.68;
        // Batch into 3 single fill calls per row instead of 42 separate blurred arcs!
        const buckets = [[], [], []];
        for (let c = 0; c < cols; c++) {
          const cf = c / (cols - 1);
          const xNorm = (cf - 0.5) * 2;
          const x = W * 0.5 + xNorm * W * 0.56 * persp;
          const v = aySpec(freq, Math.abs(xNorm), 0.55);
          const wave = Math.sin(xNorm * 5.2 + t * 2.1 - rz * 0.55) * (10 + v * 72 * reaction) * depth * U;
          const py = yBase - wave;
          const sz = (1.1 + depth * 2.6 + v * 3.2 * reaction) * U;
          const bi = (rz + c) % 3 === 0 ? 0 : (rz % 2 === 0 ? 1 : 2);
          buckets[bi].push(x, py, sz);
        }
        const colors = ['#ffffff', c1, c2];
        for (let bi = 0; bi < 3; bi++) {
          const arr = buckets[bi];
          if (!arr.length) continue;
          ctx.fillStyle = colors[bi];
          ctx.beginPath();
          for (let k = 0; k < arr.length; k += 3) {
            const x = arr[k], py = arr[k + 1], sz = arr[k + 2];
            ctx.moveTo(x + sz, py);
            ctx.arc(x, py, sz, 0, Math.PI * 2);
          }
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
    }

    /* 11. Solar Particle Ring */
    case 'Solar Particle Ring': {
      const baseR = r * 0.72 * bassKick;
      ctx.save();
      ctx.translate(cx, cy);
      // Magnetic corona loops
      const loops = 14;
      for (let i = 0; i < loops; i++) {
        const a = (i / loops) * Math.PI * 2 + t * 0.12;
        const v = aySpec(freq, (i % 7) / 7, 0.45);
        const h = baseR * (0.28 + v * 0.7 * reaction);
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = i % 2 === 0 ? c1 : c2;
        ctx.lineWidth = (2 + v * 3) * U;
        ctx.globalAlpha = 0.35 + v * 0.55;
        ctx.beginPath();
        ctx.moveTo(baseR * 0.96, -baseR * 0.16);
        ctx.quadraticCurveTo(baseR + h * 1.45, 0, baseR * 0.96, baseR * 0.16);
        ctx.stroke();
        ctx.restore();
      }
      // Orbiting bright solar particles
      const pts = 110;
      for (let i = 0; i < pts; i++) {
        const f = i / pts;
        const v = aySpec(freq, f, 0.6);
        const a = f * Math.PI * 2 - t * 0.18;
        const rr = baseR * (1.04 + ayHash(i + 7) * 0.38) + v * r * 0.45 * reaction;
        ctx.globalAlpha = 0.3 + v * 0.7;
        ctx.fillStyle = i % 4 === 0 ? '#fff5c2' : c1;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, (1.8 + v * 4 * reaction) * U, 0, Math.PI * 2);
        ctx.fill();
      }
      // Radiant ring edge
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff0b3';
      ctx.lineWidth = 4 * U;
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    /* 12. Sacred Music Mandala */
    case 'Sacred Music Mandala': {
      ctx.save();
      ctx.translate(cx, cy);
      const rings = 3;
      const baseR = r * 0.9 * bassKick;
      // Scalloped outer ring
      const segs = 24;
      ctx.beginPath();
      for (let i = 0; i <= segs * 4; i++) {
        const a = (i / (segs * 4)) * Math.PI * 2 + t * 0.09;
        const v = aySpec(freq, (i % segs) / segs, 0.5);
        const scallop = Math.abs(Math.sin(a * segs * 0.5));
        const rr = baseR * 0.92 + scallop * (14 * U + v * r * 0.38 * reaction);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3 * U;
      ctx.stroke();
      // Counter-rotating yantra stars (8-point & 12-point)
      for (let k = 0; k < rings; k++) {
        const pts = 6 + k * 2;
        const rr = baseR * (0.45 + k * 0.19);
        ctx.save();
        ctx.rotate(t * (k % 2 === 0 ? 0.16 : -0.14));
        ctx.strokeStyle = k === 1 ? c2 : c1;
        ctx.lineWidth = 2.2 * U;
        ctx.globalAlpha = 0.65 + avg * 0.3;
        ctx.beginPath();
        for (let i = 0; i <= pts * 2; i++) {
          const a = (i / (pts * 2)) * Math.PI * 2;
          const rad = i % 2 === 0 ? rr * 1.15 : rr * 0.72;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      // Outer frequency beads
      const beads = 36;
      for (let i = 0; i < beads; i++) {
        const a = (i / beads) * Math.PI * 2 - t * 0.06;
        const v = aySpec(freq, i / beads, 0.52);
        const rr = baseR * 1.24 + v * r * 0.28 * reaction;
        ctx.fillStyle = i % 2 === 0 ? '#ffe599' : c2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, (2.4 + v * 5 * reaction) * U, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      break;
    }

    /* 13. Classic Bars */
    case 'Classic Bars': {
      const bars = 64;
      const span = W * 0.9;
      const startX = (W - span) / 2;
      const slot = span / bars;
      const bw = Math.max(2, slot * 0.68);
      const baseY = H * 0.8;
      for (let i = 0; i < bars; i++) {
        const v = aySpec(freq, i / bars, 0.55);
        const pk = peaks ? peaks[i] : v;
        const h = Math.max(6 * U, v * H * 0.48 * reaction);
        const x = startX + i * slot;
        ctx.fillStyle = gradH;
        ctx.globalAlpha = 0.88;
        ctx.fillRect(x, baseY - h, bw, h);
        // Subtle floor reflection
        ctx.globalAlpha = 0.16;
        ctx.fillRect(x, baseY + 4 * U, bw, Math.min(H * 0.09, h * 0.28));
        // Floating peak cap
        const py = baseY - Math.max(6 * U, pk * H * 0.48 * reaction) - 6 * U;
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, py, bw, Math.max(2, 3 * U));
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 14. Capsules */
    case 'Capsules': {
      const bars = 40;
      const span = W * 0.86;
      const startX = (W - span) / 2;
      const slot = span / bars;
      const bw = Math.max(4, slot * 0.6);
      for (let i = 0; i < bars; i++) {
        const f = Math.abs(i / (bars - 1) - 0.5) * 2;
        const v = aySpec(freq, f, 0.52);
        const hh = Math.max(bw, 12 * U + v * H * 0.42 * reaction);
        const x = startX + i * slot + (slot - bw) / 2;
        const y = cy - hh / 2;
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.globalAlpha = 0.55 + v * 0.45;
        ayRoundRect(ctx, x, y, bw, hh, bw / 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 15. Mirror Bars */
    case 'Mirror Bars': {
      const bars = 56;
      const span = W * 0.9;
      const startX = (W - span) / 2;
      const slot = span / bars;
      const bw = Math.max(2, slot * 0.64);
      // Center spine
      ctx.strokeStyle = '#ffffff88';
      ctx.lineWidth = 2 * U;
      ctx.beginPath();
      ctx.moveTo(startX, cy);
      ctx.lineTo(startX + span, cy);
      ctx.stroke();

      for (let i = 0; i < bars; i++) {
        const v = aySpec(freq, i / bars, 0.54);
        const h = Math.max(4 * U, v * H * 0.28 * reaction);
        const x = startX + i * slot;
        ctx.fillStyle = c1;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x, cy - h - 2 * U, bw, h);
        ctx.fillStyle = c2;
        ctx.globalAlpha = 0.65;
        ctx.fillRect(x, cy + 2 * U, bw, h);
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 16. Pulse Rings */
    case 'Pulse Rings': {
      const rings = 6;
      for (let k = 0; k < rings; k++) {
        const phase = ((t * 0.42 + k / rings) % 1);
        const rr = r * (0.36 + phase * 1.65) + bass * reaction * 18 * U;
        ctx.globalAlpha = (1 - phase) * (0.45 + bass * 0.5);
        ctx.lineWidth = Math.max(1.5, (5 - k * 0.4) * U);
        ctx.strokeStyle = k % 2 === 0 ? c1 : c2;
        ctx.setLineDash(k % 3 === 0 ? [14 * U, 10 * U] : []);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      // Solid inner core ring
      ctx.strokeStyle = '#ffffffcc';
      ctx.lineWidth = 4 * U;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.62 * bassKick, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    /* 17. Radial Wave */
    case 'Radial Wave': {
      const pts = 96;
      for (let layer = 0; layer < 3; layer++) {
        const baseR = r * (0.68 + layer * 0.22) * bassKick;
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const idx = i % pts;
          const a = (idx / pts) * Math.PI * 2;
          const half = idx < pts / 2 ? idx / (pts / 2) : (pts - idx) / (pts / 2);
          const v = aySpec(freq, half, 0.5);
          const wave = Math.sin(a * (4 + layer * 2) + t * (1.8 - layer * 0.4)) * 10 * U;
          const rr = baseR + v * r * (0.55 - layer * 0.08) * reaction + wave;
          const x = cx + Math.cos(a) * rr;
          const y = cy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = ayRgba(layer === 1 ? rgb2 : rgb1, 0.14 + (2 - layer) * 0.06);
        ctx.strokeStyle = layer === 1 ? c2 : c1;
        ctx.lineWidth = (3.4 - layer * 0.6) * U;
        ctx.fill();
        ctx.stroke();
      }
      break;
    }

    /* 18. Sunburst */
    case 'Sunburst': {
      const rays = 48;
      const baseR = r * 0.55 * bassKick;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.12);
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2;
        const v = aySpec(freq, (i % 24) / 24, 0.54);
        const len = baseR + (i % 2 === 0 ? r * 1.15 : r * 0.68) + v * Math.max(W, H) * 0.24 * reaction;
        const spread = (Math.PI / rays) * (i % 2 === 0 ? 0.52 : 0.3);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - spread) * baseR * 0.85, Math.sin(a - spread) * baseR * 0.85);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + spread) * baseR * 0.85, Math.sin(a + spread) * baseR * 0.85);
        ctx.closePath();
        ctx.globalAlpha = 0.25 + v * 0.55;
        ctx.fillStyle = i % 2 === 0 ? c1 : c2;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    /* 19. Oscilloscope (true time-domain waveform!) */
    case 'Oscilloscope': {
      // Subtle phosphor grid
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      for (let gx = 1; gx < 8; gx++) {
        const x = (gx / 8) * W;
        ctx.beginPath(); ctx.moveTo(x, H * 0.14); ctx.lineTo(x, H * 0.86); ctx.stroke();
      }
      for (let gy = 1; gy < 6; gy++) {
        const y = (gy / 6) * H;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.restore();

      const samples = time ? Math.min(256, time.length) : 128;
      // Ghost trace
      ctx.strokeStyle = ayRgba(rgb2, 0.45);
      ctx.lineWidth = 8 * U;
      ctx.beginPath();
      for (let i = 0; i < samples; i++) {
        const idx = time ? Math.floor((i / samples) * time.length) : i;
        const wv = time ? (time[idx] - 128) / 128 : Math.sin(t * 6 + i * 0.2) * 0.2;
        const x = (i / (samples - 1)) * W;
        const y = cy + wv * H * 0.34 * reaction;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Primary sharp trace
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3.2 * U;
      ctx.stroke();
      // White core trace
      ctx.strokeStyle = '#ffffffcc';
      ctx.lineWidth = 1.4 * U;
      ctx.stroke();
      break;
    }

    /* 20. Soft Wave */
    case 'Soft Wave': {
      const ribbons = 4;
      const pts = 84;
      for (let k = 0; k < ribbons; k++) {
        const kf = k / (ribbons - 1);
        const rgb = k % 2 === 0 ? rgb1 : rgb2;
        const baseY = cy + (k - 1.5) * 26 * U;
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const xf = i / pts;
          const v = aySpec(freq, xf, 0.56);
          const env = Math.pow(Math.sin(xf * Math.PI), 1.15);
          const yOff = (
            Math.sin(xf * (4.2 + k * 1.15) + t * (1.7 + k * 0.4) + k * 1.6) * 0.65 +
            Math.cos(xf * (8.5 - k * 0.7) - t * 1.3 + k) * 0.35
          ) * (20 * U + (v * 0.75 + avg * 0.55) * H * 0.24 * reaction) * env;
          const x = xf * W;
          const y = baseY + yOff;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        // Soft fading vertical ribbon stroke + translucent center glow (no flat rectangle!)
        ctx.lineTo(W, baseY + H * 0.14);
        ctx.lineTo(0, baseY + H * 0.14);
        ctx.closePath();
        const wg = ctx.createLinearGradient(0, baseY - H * 0.16, 0, baseY + H * 0.14);
        wg.addColorStop(0, ayRgba(rgb, 0.26 - kf * 0.04));
        wg.addColorStop(0.55, ayRgba(rgb, 0.09));
        wg.addColorStop(1, ayRgba(rgb, 0));
        ctx.fillStyle = wg;
        ctx.fill();

        // Crisp luminous ribbon crest
        ctx.beginPath();
        for (let i = 0; i <= pts; i++) {
          const xf = i / pts;
          const v = aySpec(freq, xf, 0.56);
          const env = Math.pow(Math.sin(xf * Math.PI), 1.15);
          const yOff = (
            Math.sin(xf * (4.2 + k * 1.15) + t * (1.7 + k * 0.4) + k * 1.6) * 0.65 +
            Math.cos(xf * (8.5 - k * 0.7) - t * 1.3 + k) * 0.35
          ) * (20 * U + (v * 0.75 + avg * 0.55) * H * 0.24 * reaction) * env;
          if (i === 0) ctx.moveTo(xf * W, baseY + yOff);
          else ctx.lineTo(xf * W, baseY + yOff);
        }
        ctx.strokeStyle = k % 2 === 0 ? c1 : c2;
        ctx.lineWidth = (3.4 - kf * 0.8) * U;
        ctx.globalAlpha = 0.9 - kf * 0.18;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 21. Dot Matrix */
    case 'Dot Matrix': {
      const cols = 32;
      const rows = 14;
      const spanW = W * 0.86;
      const spanH = H * 0.52;
      const startX = (W - spanW) / 2;
      const startY = cy + spanH * 0.45;
      const dx = spanW / cols;
      const dy = spanH / rows;
      const dotR = Math.min(dx, dy) * 0.32;
      const unlit = [];
      const litLow = [];
      const litHigh = [];

      for (let c = 0; c < cols; c++) {
        const v = aySpec(freq, c / cols, 0.55);
        const lit = Math.min(rows, Math.round(v * rows * reaction * 1.25));
        const x = startX + c * dx + dx / 2;
        for (let rw = 0; rw < rows; rw++) {
          const y = startY - rw * dy;
          if (rw < lit) {
            if (rw > rows * 0.72) litHigh.push(x, y);
            else litLow.push(x, y);
          } else {
            unlit.push(x, y);
          }
        }
      }
      ctx.save();
      ctx.shadowBlur = 0;
      if (unlit.length) {
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        for (let i = 0; i < unlit.length; i += 2) {
          ctx.moveTo(unlit[i] + dotR, unlit[i + 1]);
          ctx.arc(unlit[i], unlit[i + 1], dotR, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.globalAlpha = 0.88;
      if (litLow.length) {
        ctx.fillStyle = c1;
        ctx.beginPath();
        for (let i = 0; i < litLow.length; i += 2) {
          ctx.moveTo(litLow[i] + dotR, litLow[i + 1]);
          ctx.arc(litLow[i], litLow[i + 1], dotR, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      if (litHigh.length) {
        ctx.fillStyle = c2;
        ctx.beginPath();
        for (let i = 0; i < litHigh.length; i += 2) {
          ctx.moveTo(litHigh[i] + dotR, litHigh[i + 1]);
          ctx.arc(litHigh[i], litHigh[i + 1], dotR, 0, Math.PI * 2);
        }
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
    }

    /* 22. LED Equalizer */
    case 'LED Equalizer': {
      const cols = 20;
      const segs = 16;
      const spanW = W * 0.84;
      const spanH = H * 0.52;
      const startX = (W - spanW) / 2;
      const baseY = H * 0.78;
      const slotW = spanW / cols;
      const segH = (spanH / segs) * 0.72;
      const stepY = spanH / segs;

      ctx.save();
      ctx.shadowBlur = 0;
      for (let c = 0; c < cols; c++) {
        const v = aySpec(freq, c / cols, 0.54);
        const lit = Math.min(segs, Math.ceil(v * segs * reaction * 1.3));
        const pk = peaks ? Math.min(segs - 1, Math.floor(peaks[Math.floor(c * 64 / cols)] * segs * reaction * 1.3)) : -1;
        const x = startX + c * slotW + slotW * 0.1;
        const bw = slotW * 0.8;
        for (let s = 0; s < segs; s++) {
          const y = baseY - (s + 1) * stepY;
          const isLit = s < lit || s === pk;
          if (s >= segs - 3) ctx.fillStyle = '#ff3848';
          else if (s >= segs - 6) ctx.fillStyle = '#ffab36';
          else ctx.fillStyle = c1;
          ctx.globalAlpha = isLit ? (s === pk && s >= lit ? 1 : 0.92) : 0.12;
          ayRoundRect(ctx, x, y, bw, segH, 3 * U);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      break;
    }

    /* 23. 3D Orb (true 3D projected geodesic sphere!) */
    case '3D Orb': {
      const rad = r * 1.24 * bassKick;
      const ry = t * 0.52;
      const rx = 0.42 + Math.sin(t * 0.35) * 0.22;
      const crx = Math.cos(rx), srx = Math.sin(rx);
      const cry = Math.cos(ry), sry = Math.sin(ry);
      const fov = rad * 3.2;

      const project = (lat, lon, disp) => {
        const rr = rad * (1 + disp);
        let x = rr * Math.cos(lat) * Math.cos(lon);
        let y = rr * Math.sin(lat);
        let z = rr * Math.cos(lat) * Math.sin(lon);
        const x1 = x * cry - z * sry;
        const z1 = x * sry + z * cry;
        const y2 = y * crx - z1 * srx;
        const z2 = y * srx + z1 * crx;
        const sc = fov / (fov + z2 + rad * 0.85);
        return { x: cx + x1 * sc, y: cy + y2 * sc, z: z2, sc };
      };

      const latLines = 10;
      const lonPts = 36;
      for (let li = 1; li < latLines; li++) {
        const lat = -Math.PI / 2 + (li / latLines) * Math.PI;
        ctx.beginPath();
        for (let j = 0; j <= lonPts; j++) {
          const lon = (j / lonPts) * Math.PI * 2;
          const v = aySpec(freq, ((li + j) % 24) / 24, 0.52);
          const pt = project(lat, lon, v * 0.42 * reaction);
          if (j === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
          if (j < lonPts && j % 3 === 0 && pt.z < 0) {
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 0.35 + v * 0.6;
            ctx.fillRect(pt.x - 2 * U, pt.y - 2 * U, 4 * U, 4 * U);
          }
        }
        ctx.strokeStyle = li % 2 === 0 ? c1 : c2;
        ctx.lineWidth = 2.4 * U;
        ctx.globalAlpha = 0.68 + avg * 0.3;
        ctx.stroke();
      }
      for (let j = 0; j < 12; j++) {
        const lon = (j / 12) * Math.PI * 2;
        ctx.beginPath();
        for (let li = 0; li <= 24; li++) {
          const lat = -Math.PI / 2 + (li / 24) * Math.PI;
          const v = aySpec(freq, li / 24, 0.5);
          const pt = project(lat, lon, v * 0.28 * reaction);
          if (li === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = ayRgba(j % 2 === 0 ? rgb2 : rgb1, 0.58);
        ctx.lineWidth = 1.9 * U;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }

    /* 24. 3D Tunnel */
    case '3D Tunnel': {
      const gates = 16;
      const sides = 8;
      const speed = 0.65 + bass * 0.9 * reaction;
      ctx.save();
      ctx.translate(cx, cy);
      for (let g = 0; g < gates; g++) {
        const z = ((g / gates) + (t * speed * 0.22)) % 1;
        const depth = Math.pow(z, 2.3);
        const rad = r * (0.14 + depth * 3.1) * (1 + bass * 0.12 * reaction);
        const rot = (1 - z) * 0.95 + t * 0.22;
        ctx.beginPath();
        for (let s = 0; s <= sides; s++) {
          const a = (s / sides) * Math.PI * 2 + rot;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = g % 2 === 0 ? c1 : c2;
        ctx.lineWidth = Math.max(1.2, (1.5 + depth * 6.5) * U);
        ctx.globalAlpha = Math.min(1, z * 1.15);
        ctx.stroke();
      }
      // Radial speedlines
      ctx.globalAlpha = 0.35 + treble * 0.4;
      ctx.lineWidth = 1.6 * U;
      ctx.strokeStyle = '#ffffff';
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + t * 0.22;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.14, Math.sin(a) * r * 0.14);
        ctx.lineTo(Math.cos(a) * r * 2.8, Math.sin(a) * r * 2.8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      break;
    }

    /* 25. 3D Skyline */
    case '3D Skyline': {
      const bars = 28;
      const span = W * 0.9;
      const startX = (W - span) / 2;
      const slot = span / bars;
      const bw = slot * 0.56;
      const depth = slot * 0.34;
      const baseY = H * 0.8;

      for (let i = 0; i < bars; i++) {
        const v = aySpec(freq, i / bars, 0.52);
        const h = Math.max(18 * U, v * H * 0.48 * reaction + 14 * U);
        const x = startX + i * slot;
        const y = baseY - h;
        // Front face
        const fg = ctx.createLinearGradient(x, y, x, baseY);
        fg.addColorStop(0, c1);
        fg.addColorStop(1, ayRgba(rgb2, 0.72));
        ctx.fillStyle = fg;
        ctx.fillRect(x, y, bw, h);
        // Right shaded side
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.moveTo(x + bw, y);
        ctx.lineTo(x + bw + depth, y - depth * 0.65);
        ctx.lineTo(x + bw + depth, baseY - depth * 0.65);
        ctx.lineTo(x + bw, baseY);
        ctx.closePath();
        ctx.fill();
        // Lit top roof
        ctx.fillStyle = '#ffffffcc';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + depth, y - depth * 0.65);
        ctx.lineTo(x + bw + depth, y - depth * 0.65);
        ctx.lineTo(x + bw, y);
        ctx.closePath();
        ctx.fill();
        // Tiny glowing city windows
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        for (let wy = y + 10 * U; wy < baseY - 12 * U; wy += 14 * U) {
          if (((i * 7 + Math.round(wy)) % 3) === 0) {
            ctx.fillRect(x + bw * 0.2, wy, bw * 0.24, 5 * U);
            ctx.fillRect(x + bw * 0.58, wy, bw * 0.24, 5 * U);
          }
        }
      }
      break;
    }

    /* 26. 3D Pillars (curved amphitheater columns) */
    case '3D Pillars': {
      const count = 19;
      const spreadX = W * 0.84;
      const baseY = H * 0.76;
      for (let i = 0; i < count; i++) {
        const norm = (i / (count - 1)) * 2 - 1; // -1..1
        const arch = 1 - norm * norm;
        const v = aySpec(freq, Math.abs(norm), 0.52);
        const pw = (spreadX / count) * (0.58 + arch * 0.22);
        const h = Math.max(24 * U, (v * H * 0.44 * reaction + 22 * U) * (0.65 + arch * 0.42));
        const x = cx + norm * (spreadX * 0.48);
        const yFloor = baseY + arch * H * 0.08;
        const topY = yFloor - h;
        const capH = pw * 0.34;

        // Cylindrical body gradient
        const cg = ctx.createLinearGradient(x - pw / 2, topY, x + pw / 2, topY);
        cg.addColorStop(0, ayRgba(rgb2, 0.72));
        cg.addColorStop(0.35, c1);
        cg.addColorStop(0.65, '#ffffffaa');
        cg.addColorStop(1, ayRgba(rgb2, 0.58));

        ctx.globalAlpha = 0.65 + arch * 0.35;
        ctx.fillStyle = cg;
        ctx.fillRect(x - pw / 2, topY, pw, h);
        // Bottom ellipse base
        ctx.beginPath();
        ctx.ellipse(x, yFloor, pw / 2, capH * 0.48, 0, 0, Math.PI * 2);
        ctx.fillStyle = ayRgba(rgb2, 0.8);
        ctx.fill();
        // Top glowing elliptical cap
        ctx.beginPath();
        ctx.ellipse(x, topY, pw / 2, capH * 0.52, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      break;
    }

    default: {
      // Safe fallback draws Classic Bars
      const bars = 48;
      for (let i = 0; i < bars; i++) {
        const v = aySpec(freq, i / bars, 0.55);
        const h = 16 * U + v * H * 0.42 * reaction;
        ctx.fillStyle = gradH;
        ctx.fillRect(i * (W / bars), H * 0.8 - h, (W / bars) * 0.65, h);
      }
      break;
    }
  }

  ctx.restore();
}
