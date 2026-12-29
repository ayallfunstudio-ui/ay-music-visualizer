/* =========================================================
   OFFLINE DETERMINISTIC FFT ANALYZER + DEMO SONG & LYRICS
   ========================================================= */
class OfflineAnalyzer {
  constructor(audioBuffer, fftSize = 2048) {
    this.buffer = audioBuffer;
    this.sampleRate = audioBuffer.sampleRate;
    this.numChannels = audioBuffer.numberOfChannels;
    this.totalSamples = audioBuffer.length;
    this.fftSize = fftSize;
    this.half = fftSize >> 1;
    this.channels = [];
    for (let c = 0; c < this.numChannels; c++) {
      this.channels.push(audioBuffer.getChannelData(c));
    }

    // Precompute Hann window
    this.hann = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
    }

    // Precompute Radix-2 bit-reversal & twiddle factors
    this.bits = Math.log2(fftSize) | 0;
    this.rev = new Uint16Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      let x = i, y = 0;
      for (let b = 0; b < this.bits; b++) {
        y = (y << 1) | (x & 1);
        x >>= 1;
      }
      this.rev[i] = y;
    }

    this.cosTable = new Float32Array(this.half);
    this.sinTable = new Float32Array(this.half);
    for (let i = 0; i < this.half; i++) {
      const angle = (-2 * Math.PI * i) / fftSize;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }

    // Reusable scratch buffers (zero per-frame allocations!)
    this.re = new Float32Array(fftSize);
    this.im = new Float32Array(fftSize);
    this.smoothMag = new Float32Array(this.half);
    this.freqData = new Uint8Array(this.half);
    this.timeData = new Uint8Array(this.half);
    this.peakHold = new Float32Array(64);
    this.minDb = -92;
    this.maxDb = -16;
    this.smoothing = 0.72;
  }

  reset() {
    this.smoothMag.fill(0);
    this.peakHold.fill(0);
  }

  analyzeAt(tSec, smoothOverride) {
    const N = this.fftSize;
    const half = this.half;
    const center = Math.floor(tSec * this.sampleRate);
    const start = center - half;
    const chCount = this.numChannels;
    const ch0 = this.channels[0];
    const ch1 = chCount > 1 ? this.channels[1] : null;
    const re = this.re;
    const im = this.im;
    const rev = this.rev;
    const hann = this.hann;
    const len = this.totalSamples;
    const timeData = this.timeData;

    for (let i = 0; i < N; i++) {
      const idx = start + i;
      let s = 0;
      if (idx >= 0 && idx < len) {
        s = ch1 ? 0.5 * (ch0[idx] + ch1[idx]) : ch0[idx];
      }
      const rIdx = rev[i];
      re[rIdx] = s * hann[i];
      im[rIdx] = 0;
      if (i < half) {
        const tIdx = start + (i << 1);
        let ws = 0;
        if (tIdx >= 0 && tIdx < len) {
          ws = ch1 ? 0.5 * (ch0[tIdx] + ch1[tIdx]) : ch0[tIdx];
        }
        const b = Math.round(128 + ws * 127);
        timeData[i] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
    }

    // Iterative Cooley-Tukey Radix-2 FFT
    const cosT = this.cosTable;
    const sinT = this.sinTable;
    for (let size = 2; size <= N; size <<= 1) {
      const halfSize = size >> 1;
      const step = N / size;
      for (let i = 0; i < N; i += size) {
        for (let j = 0, k = 0; j < halfSize; j++, k += step) {
          const idx1 = i + j;
          const idx2 = idx1 + halfSize;
          const c = cosT[k];
          const sn = sinT[k];
          const tr = re[idx2] * c - im[idx2] * sn;
          const ti = re[idx2] * sn + im[idx2] * c;
          re[idx2] = re[idx1] - tr;
          im[idx2] = im[idx1] - ti;
          re[idx1] += tr;
          im[idx1] += ti;
        }
      }
    }

    const alpha = smoothOverride !== undefined ? smoothOverride : this.smoothing;
    const invN = 1 / N;
    const rangeDb = this.maxDb - this.minDb;
    const minDb = this.minDb;
    const freqData = this.freqData;
    const smoothMag = this.smoothMag;

    let sumAll = 0;
    let sumBass = 0, cntBass = 0;
    let sumMid = 0, cntMid = 0;
    let sumTreble = 0, cntTreble = 0;
    const hzPerBin = this.sampleRate / N;

    for (let i = 0; i < half; i++) {
      const mag = Math.sqrt(re[i] * re[i] + im[i] * im[i]) * invN * 2;
      const sm = smoothMag[i] * alpha + mag * (1 - alpha);
      smoothMag[i] = sm;
      const db = 20 * Math.log10(Math.max(sm, 1e-7));
      let byte = Math.round(((db - minDb) / rangeDb) * 255);
      if (byte < 0) byte = 0;
      else if (byte > 255) byte = 255;
      freqData[i] = byte;

      const norm = byte / 255;
      sumAll += norm;
      const hz = i * hzPerBin;
      if (hz >= 20 && hz < 180) { sumBass += norm; cntBass++; }
      else if (hz >= 180 && hz < 2200) { sumMid += norm; cntMid++; }
      else if (hz >= 2200 && hz < 12000) { sumTreble += norm; cntTreble++; }
    }

    // Update 64-band peak hold smoothly using the exact same logarithmic curve as presets!
    const peaks = this.peakHold;
    for (let i = 0; i < 64; i++) {
      const v = typeof aySpec === 'function' ? aySpec(freqData, i / 64, 0.55) : (freqData[Math.floor((i / 64) * (half * 0.55))] / 255);
      if (v >= peaks[i]) peaks[i] = v;
      else peaks[i] = Math.max(0, peaks[i] - 0.014);
    }

    return {
      freq: freqData,
      time: timeData,
      peaks,
      avg: sumAll / half,
      bass: cntBass ? sumBass / cntBass : 0,
      mid: cntMid ? sumMid / cntMid : 0,
      treble: cntTreble ? sumTreble / cntTreble : 0
    };
  }
}

/* =========================================================
   ENHANCED LRC & LYRICS PARSER (word-level auto-sync!)
   Supports:
     [00:02.00] <00:02.00>Feel <00:02.50>the <00:03.00>rhythm
     [00:02.00] Line text
     Plain text lines (for manual tap sync or even distribute)
   ========================================================= */
function parseTimeTag(str) {
  const m = /^(\d{1,2}):(\d{2}(?:\.\d+)?)$/.exec(str.trim());
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseFloat(m[2]);
}

function parseLyricsInput(raw) {
  const rows = String(raw || '').split(/\r?\n/);
  const entries = [];
  const lineTagRe = /^\[(\d{1,2}:\d{2}(?:\.\d+)?)\]\s*(.*)$/;
  const wordTagRe = /<(\d{1,2}:\d{2}(?:\.\d+)?)>([^<]*)/g;
  let hasTimestamps = false;

  for (const row of rows) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    const lm = lineTagRe.exec(trimmed);
    if (lm) {
      hasTimestamps = true;
      const lineTime = parseTimeTag(lm[1]);
      const rest = lm[2].trim();
      const words = [];
      let wm;
      wordTagRe.lastIndex = 0;
      while ((wm = wordTagRe.exec(rest)) !== null) {
        const wt = parseTimeTag(wm[1]);
        const txt = wm[2].replace(/\s+/g, ' ').trim();
        if (txt && wt !== null) {
          words.push({ text: txt, start: wt });
        }
      }
      if (words.length) {
        entries.push({
          text: words.map(w => w.text).join(' '),
          start: lineTime !== null ? lineTime : words[0].start,
          words
        });
      } else if (rest) {
        entries.push({
          text: rest,
          start: lineTime !== null ? lineTime : 0,
          words: []
        });
      }
    } else {
      entries.push({ text: trimmed, start: null, words: [] });
    }
  }

  // Assign end times for lines & words cleanly
  if (hasTimestamps) {
    entries.sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
    for (let i = 0; i < entries.length; i++) {
      const nextLineStart = entries[i + 1]?.start;
      entries[i].end = nextLineStart !== undefined ? nextLineStart : (entries[i].start + 4.0);
      const ws = entries[i].words;
      for (let j = 0; j < ws.length; j++) {
        ws[j].end = ws[j + 1] ? ws[j + 1].start : entries[i].end;
      }
    }
  }

  return { entries, hasTimestamps };
}

function buildWordsEvenly(text, start, end) {
  const parts = text.split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const totalChars = parts.reduce((acc, w) => acc + Math.max(1, w.length), 0);
  let cur = start;
  const dur = Math.max(0.4, end - start);
  return parts.map((w, i) => {
    const share = (Math.max(1, w.length) / totalChars) * dur;
    const ws = cur;
    const we = i === parts.length - 1 ? end : cur + share;
    cur = we;
    return { text: w, start: ws, end: we };
  });
}

/* =========================================================
   DEMO SONG (28s @ 120 BPM, rich bass/mid/treble stereo WAV)
   + WORD-SYNCED DEMO LYRICS matching exact 120 BPM beat grid!
   ========================================================= */
const DEMO_LYRICS_LRC = [
  '[00:02.00] <00:02.00>Feel <00:02.50>the <00:03.00>bass <00:03.50>ignite <00:04.00>the <00:04.50>night <00:05.00>tonight',
  '[00:06.00] <00:06.00>Teal <00:06.50>and <00:07.00>gold <00:07.50>are <00:08.00>glowing <00:08.75>in <00:09.15>the <00:09.45>light',
  '[00:10.00] <00:10.00>Every <00:10.60>heartbeat <00:11.35>locked <00:11.85>into <00:12.40>the <00:12.80>sound',
  '[00:14.00] <00:14.00>Watch <00:14.45>the <00:14.90>waves <00:15.40>keep <00:15.90>rising <00:16.65>off <00:17.10>the <00:17.40>ground',
  '[00:18.00] <00:18.00>Hold <00:18.50>this <00:19.00>moment <00:19.75>shining <00:20.45>bright <00:21.00>and <00:21.35>clear',
  '[00:22.00] <00:22.00>A <00:22.35>Y <00:22.75>Studio <00:23.50>music <00:24.15>brings <00:24.75>you <00:25.15>near'
].join('\n');

function createDemoSongWav(durationSec = 28, sampleRate = 44100) {
  const numSamples = Math.floor(durationSec * sampleRate);
  const numChannels = 2;
  const byteRate = sampleRate * numChannels * 2;
  const dataBytes = numSamples * numChannels * 2;
  const ab = new ArrayBuffer(44 + dataBytes);
  const dv = new DataView(ab);

  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  dv.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); // PCM
  dv.setUint16(22, numChannels, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, byteRate, true);
  dv.setUint16(32, numChannels * 2, true);
  dv.setUint16(34, 16, true);
  writeStr(36, 'data');
  dv.setUint32(40, dataBytes, true);

  // 120 BPM musical progression: Am -> F -> C -> G (each chord = 4 beats = 2.0s)
  const chords = [
    [220.00, 261.63, 329.63, 440.00], // Am
    [174.61, 220.00, 261.63, 349.23], // F
    [130.81, 196.00, 261.63, 329.63], // C
    [196.00, 246.94, 293.66, 392.00]  // G
  ];
  const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];

  // Deterministic pseudo-noise for crisp hi-hats/snare
  let seed = 0x13572468;
  const noise = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const beatDur = 0.5; // 120 BPM
    const beatIdx = Math.floor(t / beatDur);
    const beatPhase = t - beatIdx * beatDur;
    const eighthIdx = Math.floor(t / 0.25);
    const eighthPhase = t - eighthIdx * 0.25;
    const barIdx = Math.floor(t / 2.0);
    const chord = chords[barIdx % chords.length];

    // Smooth master fade-in (0.4s) & fade-out (1.6s)
    const fadeIn = Math.min(1, t / 0.4);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 1.6));
    const envMaster = fadeIn * fadeOut;

    // 1. Punchy 4-on-the-floor kick drum
    const kickFreq = 52 + 115 * Math.exp(-beatPhase * 28);
    const kickEnv = Math.exp(-beatPhase * 9.5);
    const kick = Math.sin(2 * Math.PI * kickFreq * beatPhase) * kickEnv * 0.55;

    // 2. Crisp off-beat hi-hat & snare on beats 1,3
    const hatEnv = Math.exp(-eighthPhase * 55);
    const hat = noise() * hatEnv * (eighthIdx % 2 === 1 ? 0.14 : 0.05);
    const isSnare = (beatIdx % 2 === 1) && t >= 2.0;
    const snareEnv = isSnare ? Math.exp(-beatPhase * 18) : 0;
    const snare = (noise() * 0.24 + Math.sin(2 * Math.PI * 190 * beatPhase) * 0.12) * snareEnv;

    // 3. Pumping sidechained sub-bass
    const bassFreq = chord[0] * 0.5;
    const sidechain = Math.min(1, beatPhase / 0.14);
    const bass = (Math.sin(2 * Math.PI * bassFreq * t) * 0.34 + Math.sin(4 * Math.PI * bassFreq * t) * 0.1) * (0.35 + 0.65 * sidechain);

    // 4. Warm stereo pad chord
    let padL = 0, padR = 0;
    for (let k = 0; k < 3; k++) {
      const f = chord[k];
      padL += Math.sin(2 * Math.PI * f * t + k * 0.4);
      padR += Math.sin(2 * Math.PI * (f * 1.003) * t + k * 1.1);
    }
    const padEnv = 0.085 * (0.45 + 0.55 * sidechain);
    padL *= padEnv;
    padR *= padEnv;

    // 5. Sparkling synth arpeggio (kicks in cleanly at 2.0s with the lyrics!)
    let arpL = 0, arpR = 0;
    if (t >= 1.5 && t < durationSec - 1.2) {
      const af = chord[arpPattern[eighthIdx % arpPattern.length]] * 2;
      const aEnv = Math.exp(-eighthPhase * 9.5) * 0.14;
      const pan = 0.5 + 0.35 * Math.sin(eighthIdx * 0.9);
      const tone = Math.sin(2 * Math.PI * af * t) + 0.3 * Math.sin(4 * Math.PI * af * t);
      arpL = tone * aEnv * (1 - pan);
      arpR = tone * aEnv * pan;
    }

    // 6. Subtle lead melody pulse synchronized to demo lyric lines
    let lead = 0;
    if (t >= 2.0 && t < 26.0) {
      const lf = chord[beatIdx % 4] * (beatIdx % 4 === 2 ? 2 : 1.5);
      const lEnv = Math.exp(-beatPhase * 4.5) * 0.08;
      lead = (Math.sin(2 * Math.PI * lf * t) + 0.2 * Math.sin(6 * Math.PI * lf * t)) * lEnv;
    }

    // Soft tanh limiter to prevent clipping
    let L = (kick + bass + snare + hat * 0.8 + padL + arpL + lead * 0.95) * envMaster;
    let R = (kick + bass + snare + hat * 1.0 + padR + arpR + lead * 1.05) * envMaster;
    L = Math.tanh(L * 1.15);
    R = Math.tanh(R * 1.15);

    dv.setInt16(offset, Math.round(Math.max(-1, Math.min(1, L)) * 32767), true);
    dv.setInt16(offset + 2, Math.round(Math.max(-1, Math.min(1, R)) * 32767), true);
    offset += 4;
  }

  return new File([ab], 'AY-Demo-Track-120BPM.wav', { type: 'audio/wav' });
}
