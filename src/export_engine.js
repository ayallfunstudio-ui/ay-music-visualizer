/* =========================================================
   GENUINE OFFLINE WEBCODECS EXPORT ENGINE
   - ZERO MediaRecorder / canvas.captureStream() / real-time audio!
   - Exact PCM decoding via AudioContext.decodeAudioData()
   - Streaming chunk-by-chunk linear resampler (~16 KB RAM overhead)
   - Deterministic frame-by-frame OfflineAnalyzer FFT
   - Single reused OffscreenCanvas / detached canvas
   - Paged chunk-array StreamTarget (1 MiB pages) to prevent OOM on Android
   - Queue backpressure + immediate VideoFrame/AudioData disposal
   - Exact cumulative microsecond timestamps (zero A/V drift!)
   ========================================================= */

class PagedByteStore {
  constructor(pageSize = 1024 * 1024) {
    this.pageSize = pageSize;
    this.pages = [];
    this.totalSize = 0;
  }

  write(data, position) {
    let srcOff = 0;
    let remaining = data.byteLength;
    let pos = position;
    while (remaining > 0) {
      const pageIdx = Math.floor(pos / this.pageSize);
      const pageOff = pos - pageIdx * this.pageSize;
      while (this.pages.length <= pageIdx) {
        this.pages.push(new Uint8Array(this.pageSize));
      }
      const chunkLen = Math.min(remaining, this.pageSize - pageOff);
      this.pages[pageIdx].set(data.subarray(srcOff, srcOff + chunkLen), pageOff);
      srcOff += chunkLen;
      pos += chunkLen;
      remaining -= chunkLen;
    }
    if (position + data.byteLength > this.totalSize) {
      this.totalSize = position + data.byteLength;
    }
  }

  toBlob(mimeType) {
    const parts = [];
    let left = this.totalSize;
    for (let i = 0; i < this.pages.length && left > 0; i++) {
      const take = Math.min(left, this.pageSize);
      parts.push(take === this.pageSize ? this.pages[i] : this.pages[i].subarray(0, take));
      left -= take;
    }
    const blob = new Blob(parts, { type: mimeType });
    // Release backing page references immediately after Blob snapshot
    this.pages = [];
    return blob;
  }

  clear() {
    this.pages = [];
    this.totalSize = 0;
  }
}

function getExportDimensions(ratioStr, shortEdge) {
  const parts = ratioStr.split(':').map(Number);
  const rw = parts[0] || 16;
  const rh = parts[1] || 9;
  const minR = Math.min(rw, rh);
  let w = Math.round((shortEdge * rw) / minR);
  let h = Math.round((shortEdge * rh) / minR);
  // H.264 / YUV420 strictly require even dimensions
  if (w % 2 !== 0) w++;
  if (h % 2 !== 0) h++;
  return { width: w, height: h };
}

function getRecommendedVideoBitrate(width, height, fps, tier = 'balanced') {
  const pixels = width * height;
  // Android-safe sensible defaults scaled by pixel count & fps
  let bpp = tier === 'ultra' ? 0.16 : tier === 'high' ? 0.11 : 0.075;
  const raw = pixels * fps * bpp;
  return Math.round(Math.max(1_200_000, Math.min(18_000_000, raw)));
}

function getWebCodecsAvailability() {
  const secure = !!window.isSecureContext;
  const hasVE = typeof VideoEncoder !== 'undefined';
  const hasAE = typeof AudioEncoder !== 'undefined';
  const hasVF = typeof VideoFrame !== 'undefined';
  const hasAD = typeof AudioData !== 'undefined';
  return {
    secure,
    hasVE,
    hasAE,
    hasVF,
    hasAD,
    supported: secure && hasVE && hasAE && hasVF && hasAD
  };
}

async function probeBestVideoConfig(candidates, width, height, bitrate, fps) {
  const hwModes = ['no-preference', 'prefer-hardware', 'prefer-software'];
  for (const cand of candidates) {
    for (const hw of hwModes) {
      const cfg = {
        codec: cand.codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration: hw,
        latencyMode: 'quality'
      };
      if (cand.avc) cfg.avc = { format: 'avc' };
      try {
        const res = await VideoEncoder.isConfigSupported(cfg);
        if (res && res.supported) {
          return { ...cand, config: res.config || cfg };
        }
      } catch (_) {}
    }
  }
  return null;
}

async function probeBestAudioConfig(candidates, sampleRate = 48000, channels = 2, bitrate = 128000) {
  for (const cand of candidates) {
    for (const sr of cand.rates || [sampleRate]) {
      const cfg = {
        codec: cand.codec,
        sampleRate: sr,
        numberOfChannels: channels,
        bitrate
      };
      try {
        const res = await AudioEncoder.isConfigSupported(cfg);
        if (res && res.supported) {
          return { ...cand, config: res.config || cfg, sampleRate: sr, channels };
        }
      } catch (_) {}
    }
  }
  return null;
}

async function selectOfflineCodecPair(formatPref, width, height, fps, bitrateTier) {
  const avail = getWebCodecsAvailability();
  if (!avail.supported) {
    const reasons = [];
    if (!avail.secure) reasons.push('page is not in a secure context (use HTTPS or localhost)');
    if (!avail.hasVE) reasons.push('VideoEncoder API missing');
    if (!avail.hasAE) reasons.push('AudioEncoder API missing');
    if (!avail.hasVF) reasons.push('VideoFrame API missing');
    if (!avail.hasAD) reasons.push('AudioData API missing');
    return {
      ok: false,
      reason: `Offline WebCodecs export is unavailable in this browser (${reasons.join(', ')}). Use an updated Chrome / Edge / Android Chrome browser on HTTPS or localhost.`
    };
  }

  const videoBitrate = getRecommendedVideoBitrate(width, height, fps, bitrateTier);
  const audioBitrate = bitrateTier === 'ultra' ? 192000 : bitrateTier === 'high' ? 160000 : 128000;

  const avcCandidates = (width * height > 1280 * 720)
    ? [
        { codec: 'avc1.640028', mux: 'avc', label: 'H.264 High L4.0', avc: true },
        { codec: 'avc1.4d0028', mux: 'avc', label: 'H.264 Main L4.0', avc: true },
        { codec: 'avc1.640033', mux: 'avc', label: 'H.264 High L5.1', avc: true },
        { codec: 'avc1.420028', mux: 'avc', label: 'H.264 Baseline L4.0', avc: true }
      ]
    : [
        { codec: 'avc1.64001f', mux: 'avc', label: 'H.264 High L3.1', avc: true },
        { codec: 'avc1.4d001f', mux: 'avc', label: 'H.264 Main L3.1', avc: true },
        { codec: 'avc1.42001f', mux: 'avc', label: 'H.264 Baseline L3.1', avc: true },
        { codec: 'avc1.4d0028', mux: 'avc', label: 'H.264 Main L4.0', avc: true }
      ];

  const vp9Candidates = [
    { codec: 'vp09.00.40.08', mux: 'V_VP9', label: 'VP9 L4.0' },
    { codec: 'vp09.00.31.08', mux: 'V_VP9', label: 'VP9 L3.1' },
    { codec: 'vp09.00.10.08', mux: 'V_VP9', label: 'VP9 L1.0' }
  ];
  const vp8Candidates = [
    { codec: 'vp8', mux: 'V_VP8', label: 'VP8' }
  ];

  const aacCandidates = [{ codec: 'mp4a.40.2', mux: 'aac', label: 'AAC-LC', rates: [48000, 44100], frameSamples: 1024 }];
  const opusCandidates = [{ codec: 'opus', mux: 'opus', webmMux: 'A_OPUS', label: 'Opus', rates: [48000], frameSamples: 960 }];

  const tryMp4Aac = async () => {
    const v = await probeBestVideoConfig(avcCandidates, width, height, videoBitrate, fps);
    if (!v) return null;
    const a = await probeBestAudioConfig(aacCandidates, 48000, 2, audioBitrate);
    if (!a) return null;
    return { container: 'mp4', ext: 'mp4', mime: 'video/mp4', video: v, audio: a, label: 'MP4 · H.264 + AAC', universal: true };
  };

  const tryMp4Opus = async () => {
    const v = await probeBestVideoConfig(avcCandidates, width, height, videoBitrate, fps);
    if (!v) return null;
    const a = await probeBestAudioConfig(opusCandidates, 48000, 2, audioBitrate);
    if (!a) return null;
    return { container: 'mp4', ext: 'mp4', mime: 'video/mp4', video: v, audio: a, label: 'MP4 · H.264 + Opus', universal: false };
  };

  const tryWebmVp9 = async () => {
    const v = await probeBestVideoConfig(vp9Candidates, width, height, videoBitrate, fps);
    if (!v) return null;
    const a = await probeBestAudioConfig(opusCandidates, 48000, 2, audioBitrate);
    if (!a) return null;
    return { container: 'webm', ext: 'webm', mime: 'video/webm', video: v, audio: a, label: 'WebM · VP9 + Opus', universal: true };
  };

  const tryWebmVp8 = async () => {
    const v = await probeBestVideoConfig(vp8Candidates, width, height, videoBitrate, fps);
    if (!v) return null;
    const a = await probeBestAudioConfig(opusCandidates, 48000, 2, audioBitrate);
    if (!a) return null;
    return { container: 'webm', ext: 'webm', mime: 'video/webm', video: v, audio: a, label: 'WebM · VP8 + Opus', universal: true };
  };

  let chosen = null;
  if (formatPref === 'mp4-aac') {
    chosen = await tryMp4Aac();
  } else if (formatPref === 'mp4-opus') {
    chosen = await tryMp4Opus();
  } else if (formatPref === 'webm-vp9') {
    chosen = await tryWebmVp9();
  } else if (formatPref === 'webm-vp8') {
    chosen = await tryWebmVp8();
  } else {
    // Auto: prefer universally playable MP4 (H.264+AAC), then WebM (VP9+Opus), then WebM (VP8+Opus), then MP4 (H.264+Opus)
    chosen = (await tryMp4Aac()) || (await tryWebmVp9()) || (await tryWebmVp8()) || (await tryMp4Opus());
  }

  if (!chosen) {
    return {
      ok: false,
      reason: `Selected format (${formatPref}) is not supported by WebCodecs on this device. Try "Auto" or "WebM (VP9 + Opus)" / "WebM (VP8 + Opus)".`
    };
  }
  return { ok: true, ...chosen, videoBitrate, audioBitrate };
}

function waitForEncoderDrain(encoder, maxQueue, signal) {
  if (encoder.encodeQueueSize <= maxQueue) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      encoder.removeEventListener('dequeue', onDequeue);
      clearTimeout(t);
    };
    const onDequeue = () => {
      if (signal && signal.aborted) {
        cleanup();
        reject(new DOMException('Export cancelled', 'AbortError'));
        return;
      }
      if (encoder.encodeQueueSize <= maxQueue) {
        cleanup();
        resolve();
      }
    };
    const t = setTimeout(() => {
      cleanup();
      resolve();
    }, 1500);
    encoder.addEventListener('dequeue', onDequeue);
  });
}

function yieldUI() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * Main offline export routine.
 * Options:
 *   audioBuffer: decoded AudioBuffer
 *   durationSec: exact output duration in seconds
 *   width, height, fps
 *   formatPref: 'auto' | 'mp4-aac' | 'mp4-opus' | 'webm-vp9' | 'webm-vp8'
 *   bitrateTier: 'balanced' | 'high' | 'ultra'
 *   renderFrameFn(ctx, width, height, tSec, analysis)
 *   onProgress(info)
 *   signal: AbortSignal
 *   writableStream: optional FileSystemWritableFileStream (desktop low-RAM direct disk write)
 */
async function exportOfflineVideo(opts) {
  const {
    audioBuffer,
    durationSec,
    width,
    height,
    fps,
    formatPref = 'auto',
    bitrateTier = 'balanced',
    renderFrameFn,
    onProgress,
    signal,
    writableStream = null
  } = opts;

  if (!audioBuffer) throw new Error('Audio buffer is not loaded.');
  const targetDuration = Math.max(0.1, Math.min(audioBuffer.duration, durationSec));
  const totalFrames = Math.max(1, Math.ceil(targetDuration * fps));
  const isAndroid = /Android/i.test(navigator.userAgent || '');

  const spec = await selectOfflineCodecPair(formatPref, width, height, fps, bitrateTier);
  if (!spec.ok) {
    throw new Error(spec.reason);
  }

  const targetSR = spec.audio.sampleRate;
  const targetCh = Math.min(2, spec.audio.channels || 2);
  const audioChunkSamples = spec.audio.frameSamples || (spec.audio.mux === 'opus' ? 960 : 1024);
  const totalAudioSamples = Math.round(targetDuration * targetSR);
  const totalAudioChunks = Math.ceil(totalAudioSamples / audioChunkSamples);

  const startMs = performance.now();
  let byteStore = null;
  let muxer = null;
  let videoEncoder = null;
  let audioEncoder = null;
  let exportCanvas = null;
  let exportCtx = null;
  let encodeError = null;
  let encodedVideoChunks = 0;
  let encodedAudioChunks = 0;
  let peakVideoQueue = 0;

  try {
    // 1. Setup Muxer Target (direct disk stream OR paged 1 MiB byte array)
    let target;
    if (writableStream) {
      if (spec.container === 'mp4') {
        target = new Mp4Muxer.FileSystemWritableFileStreamTarget(writableStream, { chunkSize: 1024 * 1024 });
      } else {
        target = new WebMMuxer.FileSystemWritableFileStreamTarget(writableStream, { chunkSize: 1024 * 1024 });
      }
    } else {
      byteStore = new PagedByteStore(1024 * 1024);
      const streamOpts = {
        onData: (data, pos) => byteStore.write(data, pos),
        chunked: true,
        chunkSize: 1024 * 1024
      };
      target = spec.container === 'mp4'
        ? new Mp4Muxer.StreamTarget(streamOpts)
        : new WebMMuxer.StreamTarget(streamOpts);
    }

    if (spec.container === 'mp4') {
      muxer = new Mp4Muxer.Muxer({
        target,
        video: {
          codec: spec.video.mux,
          width,
          height,
          frameRate: fps
        },
        audio: {
          codec: spec.audio.mux,
          numberOfChannels: targetCh,
          sampleRate: targetSR
        },
        firstTimestampBehavior: 'strict',
        fastStart: {
          expectedVideoChunks: totalFrames + 32,
          expectedAudioChunks: totalAudioChunks + 32
        }
      });
    } else {
      muxer = new WebMMuxer.Muxer({
        target,
        video: {
          codec: spec.video.mux,
          width,
          height,
          frameRate: fps
        },
        audio: {
          codec: spec.audio.webmMux || 'A_OPUS',
          numberOfChannels: targetCh,
          sampleRate: targetSR
        },
        firstTimestampBehavior: 'strict'
      });
    }

    // 2. Initialize VideoEncoder & AudioEncoder
    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
          encodedVideoChunks++;
        } catch (err) {
          encodeError = err;
        }
      },
      error: (err) => {
        encodeError = err;
      }
    });
    videoEncoder.configure(spec.video.config);

    audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        try {
          muxer.addAudioChunk(chunk, meta);
          encodedAudioChunks++;
        } catch (err) {
          encodeError = err;
        }
      },
      error: (err) => {
        encodeError = err;
      }
    });
    audioEncoder.configure(spec.audio.config);

    // 3. Dedicated single reused export canvas (never mutates preview canvas!)
    if (typeof OffscreenCanvas !== 'undefined') {
      exportCanvas = new OffscreenCanvas(width, height);
      exportCtx = exportCanvas.getContext('2d', { alpha: false, desynchronized: true });
    } else {
      exportCanvas = document.createElement('canvas');
      exportCanvas.width = width;
      exportCanvas.height = height;
      exportCtx = exportCanvas.getContext('2d', { alpha: false });
    }
    if (!exportCtx) throw new Error('Could not initialize 2D rendering surface for export.');

    // 4. Deterministic Offline FFT Analyzer
    const analyzer = new OfflineAnalyzer(audioBuffer, 2048);
    analyzer.reset();

    // 5. Phase 1: Encode exact Audio PCM stream (streaming linear resample, ~16 KB RAM)
    const srcSR = audioBuffer.sampleRate;
    const srcCh = audioBuffer.numberOfChannels;
    const srcLen = audioBuffer.length;
    const srcData0 = audioBuffer.getChannelData(0);
    const srcData1 = srcCh > 1 ? audioBuffer.getChannelData(1) : srcData0;
    const planarBuf = new Float32Array(audioChunkSamples * targetCh);
    const maxAudioQueue = isAndroid ? 8 : 16;

    if (onProgress) {
      onProgress({
        phase: 'audio',
        percent: 0,
        frame: 0,
        totalFrames,
        elapsedSec: 0,
        etaSec: null,
        speed: 0,
        codecLabel: spec.label,
        bytesWritten: 0
      });
    }

    for (let sampleOffset = 0; sampleOffset < totalAudioSamples; sampleOffset += audioChunkSamples) {
      if (signal && signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (encodeError) throw encodeError;

      const chunkLen = Math.min(audioChunkSamples, totalAudioSamples - sampleOffset);
      const dataBuf = chunkLen === audioChunkSamples ? planarBuf : new Float32Array(chunkLen * targetCh);

      // Linear resample into f32-planar layout [ch0..., ch1...]
      const srRatio = srcSR / targetSR;
      for (let i = 0; i < chunkLen; i++) {
        const srcPos = (sampleOffset + i) * srRatio;
        const idx0 = Math.floor(srcPos);
        const frac = srcPos - idx0;
        const idx1 = idx0 + 1 < srcLen ? idx0 + 1 : idx0;
        if (idx0 < srcLen) {
          const sL = srcData0[idx0] * (1 - frac) + srcData0[idx1] * frac;
          dataBuf[i] = sL;
          if (targetCh > 1) {
            const sR = srcData1[idx0] * (1 - frac) + srcData1[idx1] * frac;
            dataBuf[chunkLen + i] = sR;
          }
        } else {
          dataBuf[i] = 0;
          if (targetCh > 1) dataBuf[chunkLen + i] = 0;
        }
      }

      const timestampUs = Math.round((sampleOffset * 1_000_000) / targetSR);
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: targetSR,
        numberOfFrames: chunkLen,
        numberOfChannels: targetCh,
        timestamp: timestampUs,
        data: dataBuf
      });
      try {
        audioEncoder.encode(audioData);
      } finally {
        audioData.close();
      }

      if (audioEncoder.encodeQueueSize > maxAudioQueue) {
        await waitForEncoderDrain(audioEncoder, Math.max(2, maxAudioQueue >> 1), signal);
      }
      if ((sampleOffset / audioChunkSamples) % 120 === 0) {
        await yieldUI();
        if (onProgress) {
          const pct = (sampleOffset / totalAudioSamples) * 10; // audio pass = 0..10%
          onProgress({
            phase: 'audio',
            percent: pct,
            frame: 0,
            totalFrames,
            elapsedSec: (performance.now() - startMs) / 1000,
            etaSec: null,
            speed: 0,
            codecLabel: spec.label,
            bytesWritten: byteStore ? byteStore.totalSize : 0
          });
        }
      }
    }

    await audioEncoder.flush();
    if (encodeError) throw encodeError;

    // 6. Phase 2: Offline Frame-by-Frame Video Rendering & Encoding (10..96%)
    const maxVideoQueue = isAndroid ? 3 : 6;
    const keyFrameInterval = fps * 2;
    const videoStartMs = performance.now();

    for (let f = 0; f < totalFrames; f++) {
      if (signal && signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
      if (encodeError) throw encodeError;

      const tSec = f / fps;
      const timestampUs = Math.round((f * 1_000_000) / fps);
      const nextTsUs = Math.round(((f + 1) * 1_000_000) / fps);
      const frameDurUs = Math.max(1, nextTsUs - timestampUs);

      const analysis = analyzer.analyzeAt(tSec);
      renderFrameFn(exportCtx, width, height, tSec, analysis);

      const vFrame = new VideoFrame(exportCanvas, {
        timestamp: timestampUs,
        duration: frameDurUs
      });

      try {
        videoEncoder.encode(vFrame, { keyFrame: f % keyFrameInterval === 0 });
      } finally {
        vFrame.close();
      }

      if (videoEncoder.encodeQueueSize > peakVideoQueue) {
        peakVideoQueue = videoEncoder.encodeQueueSize;
      }

      if (videoEncoder.encodeQueueSize > maxVideoQueue) {
        await waitForEncoderDrain(videoEncoder, Math.max(1, maxVideoQueue >> 1), signal);
      }

      // Yield periodically so UI progress & Cancel button stay snappy
      if (f % (isAndroid ? 2 : 4) === 0 || f === totalFrames - 1) {
        await yieldUI();
        if (onProgress) {
          const nowMs = performance.now();
          const vElapsed = (nowMs - videoStartMs) / 1000;
          const totalElapsed = (nowMs - startMs) / 1000;
          const doneFrames = f + 1;
          const fpsRate = vElapsed > 0.05 ? doneFrames / vElapsed : 0;
          const remainingFrames = totalFrames - doneFrames;
          const etaSec = fpsRate > 0 ? remainingFrames / fpsRate : null;
          const percent = 10 + (doneFrames / totalFrames) * 86;
          onProgress({
            phase: 'video',
            percent,
            frame: doneFrames,
            totalFrames,
            elapsedSec: totalElapsed,
            etaSec,
            speed: fpsRate / fps,
            codecLabel: spec.label,
            bytesWritten: byteStore ? byteStore.totalSize : 0,
            peakQueue: peakVideoQueue
          });
        }
      }
    }

    // 7. Flush VideoEncoder & finalize muxer
    if (onProgress) {
      onProgress({
        phase: 'finalize',
        percent: 97,
        frame: totalFrames,
        totalFrames,
        elapsedSec: (performance.now() - startMs) / 1000,
        etaSec: 0,
        speed: 0,
        codecLabel: spec.label,
        bytesWritten: byteStore ? byteStore.totalSize : 0
      });
    }

    await videoEncoder.flush();
    if (encodeError) throw encodeError;
    muxer.finalize();

    let blob = null;
    if (writableStream) {
      await writableStream.close();
    } else {
      blob = byteStore.toBlob(spec.mime);
    }

    const totalElapsedSec = (performance.now() - startMs) / 1000;
    return {
      blob,
      wroteToDisk: !!writableStream,
      ext: spec.ext,
      mime: spec.mime,
      codecLabel: spec.label,
      universal: spec.universal,
      width,
      height,
      fps,
      durationSec: targetDuration,
      exactFrames: totalFrames,
      encodedVideoChunks,
      encodedAudioChunks,
      sizeBytes: blob ? blob.size : 0,
      elapsedSec: totalElapsedSec,
      peakVideoQueue
    };
  } finally {
    // Strict memory cleanup even on abort/error
    if (videoEncoder) {
      try { if (videoEncoder.state !== 'closed') videoEncoder.close(); } catch (_) {}
    }
    if (audioEncoder) {
      try { if (audioEncoder.state !== 'closed') audioEncoder.close(); } catch (_) {}
    }
    if (byteStore) {
      byteStore.clear();
    }
    if (exportCanvas && !(typeof OffscreenCanvas !== 'undefined' && exportCanvas instanceof OffscreenCanvas)) {
      exportCanvas.width = 0;
      exportCanvas.height = 0;
    }
    exportCanvas = null;
    exportCtx = null;
    muxer = null;
  }
}
