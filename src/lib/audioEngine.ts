import type { AudioTrack } from '../types/project';

let sharedAudioCtx: AudioContext | null = null;
let cachedBuffer: AudioBuffer | null = null;
let cachedMediaId: string | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeGain: GainNode | null = null;
let cachedPeaks: number[] = [];

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

function extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 64): number[] {
  const channel = buffer.getChannelData(0);
  if (channel.length === 0) return [];
  const blockSize = Math.max(1, Math.floor(channel.length / bucketCount));
  const peaks: number[] = [];
  let maxPeak = 0.001;

  for (let i = 0; i < bucketCount; i++) {
    const start = i * blockSize;
    const end = Math.min(channel.length, start + blockSize);
    let peak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 200));
    for (let j = start; j < end; j += stride) {
      const val = Math.abs(channel[j]);
      if (val > peak) peak = val;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.max(0.08, p / maxPeak));
}

export interface DecodedAudioInfo {
  durationSec: number;
  peaks: number[];
}

export async function decodeAudioFile(
  mediaId: string,
  file: Blob
): Promise<DecodedAudioInfo> {
  const ctx = getAudioContext();
  if (!ctx) {
    throw new Error('Your browser does not support Web Audio decoding.');
  }

  const arrayBuffer = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));

  stopAudioPlayback();
  cachedBuffer = decoded;
  cachedMediaId = mediaId;
  cachedPeaks = extractWaveformPeaks(decoded, 64);

  return {
    durationSec: Math.round(decoded.duration * 10) / 10,
    peaks: cachedPeaks,
  };
}

export function getCachedWaveformPeaks(mediaId: string | undefined): number[] {
  if (!mediaId || cachedMediaId !== mediaId) return [];
  return cachedPeaks;
}

export function hasDecodedAudioBuffer(mediaId: string): boolean {
  return cachedBuffer !== null && cachedMediaId === mediaId;
}

export function stopAudioPlayback(): void {
  if (activeSource) {
    try {
      activeSource.stop();
    } catch {
      // Ignore if already stopped
    }
    try {
      activeSource.disconnect();
    } catch {
      // Ignore
    }
    activeSource = null;
  }
  if (activeGain) {
    try {
      activeGain.disconnect();
    } catch {
      // Ignore
    }
    activeGain = null;
  }
}

export function clearAudioCache(): void {
  stopAudioPlayback();
  cachedBuffer = null;
  cachedMediaId = null;
  cachedPeaks = [];
}

/**
 * Compute linear gain at any video timestamp respecting volume, mute, fade-in, and fade-out.
 * Shared by live playback and offline export WAV rendering.
 */
export function computeAudioGainAtTime(
  track: AudioTrack,
  videoTimeSec: number,
  effectiveDurationSec: number,
  isMuted: boolean
): number {
  if (isMuted || track.volume <= 0 || effectiveDurationSec <= 0) return 0;
  if (videoTimeSec < 0 || videoTimeSec >= effectiveDurationSec) return 0;

  let envelope = 1;
  const maxFade = effectiveDurationSec / 2;
  const fadeIn = Math.min(Math.max(0, track.fadeInSec), maxFade);
  const fadeOut = Math.min(Math.max(0, track.fadeOutSec), maxFade);

  if (fadeIn > 0.01 && videoTimeSec < fadeIn) {
    envelope *= videoTimeSec / fadeIn;
  }
  const timeRemaining = effectiveDurationSec - videoTimeSec;
  if (fadeOut > 0.01 && timeRemaining < fadeOut) {
    envelope *= Math.max(0, timeRemaining / fadeOut);
  }

  return Math.max(0, Math.min(1, track.volume * envelope));
}

export function startAudioPlayback(
  track: AudioTrack,
  videoTimeSec: number,
  videoDurationSec: number,
  isMuted: boolean
): void {
  stopAudioPlayback();
  if (!cachedBuffer || cachedMediaId !== track.mediaId) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore autoplay restriction errors
    });
  }

  const trimmedLength = Math.max(0, track.trimEndSec - track.trimStartSec);
  const effectiveDuration =
    videoDurationSec > 0 ? Math.min(trimmedLength, videoDurationSec) : trimmedLength;

  if (effectiveDuration <= 0.02 || videoTimeSec >= effectiveDuration) {
    return;
  }

  const source = ctx.createBufferSource();
  source.buffer = cachedBuffer;

  const gainNode = ctx.createGain();
  const now = ctx.currentTime;
  const playDuration = effectiveDuration - videoTimeSec;
  const startOffset = Math.max(0, track.trimStartSec + videoTimeSec);

  // Schedule smooth fade-in / fade-out envelope relative to current playhead
  const initialGain = computeAudioGainAtTime(
    track,
    videoTimeSec,
    effectiveDuration,
    isMuted
  );
  gainNode.gain.setValueAtTime(initialGain, now);

  const maxFade = effectiveDuration / 2;
  const fadeIn = Math.min(Math.max(0, track.fadeInSec), maxFade);
  const fadeOut = Math.min(Math.max(0, track.fadeOutSec), maxFade);
  const targetVol = isMuted ? 0 : Math.max(0, Math.min(1, track.volume));

  if (fadeIn > 0.01 && videoTimeSec < fadeIn) {
    gainNode.gain.linearRampToValueAtTime(targetVol, now + (fadeIn - videoTimeSec));
  }

  if (fadeOut > 0.01) {
    const fadeOutStartVideo = effectiveDuration - fadeOut;
    if (videoTimeSec < fadeOutStartVideo) {
      gainNode.gain.setValueAtTime(targetVol, now + (fadeOutStartVideo - videoTimeSec));
    }
    gainNode.gain.linearRampToValueAtTime(0, now + playDuration);
  }

  source.connect(gainNode);
  gainNode.connect(ctx.destination);

  activeSource = source;
  activeGain = gainNode;

  source.onended = () => {
    if (activeSource === source) {
      activeSource = null;
      activeGain = null;
    }
  };

  try {
    source.start(now, startOffset, playDuration);
  } catch {
    stopAudioPlayback();
  }
}

export function updateLiveAudioGain(
  track: AudioTrack,
  videoTimeSec: number,
  videoDurationSec: number,
  isMuted: boolean
): void {
  if (!activeGain) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const trimmedLength = Math.max(0, track.trimEndSec - track.trimStartSec);
  const effectiveDuration =
    videoDurationSec > 0 ? Math.min(trimmedLength, videoDurationSec) : trimmedLength;

  const nextGain = computeAudioGainAtTime(
    track,
    videoTimeSec,
    effectiveDuration,
    isMuted
  );
  activeGain.gain.setTargetAtTime(nextGain, ctx.currentTime, 0.02);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): ArrayBuffer {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return arrayBuffer;
}

/**
 * Renders the exact trimmed, volume-adjusted, faded audio segment into PCM WAV bytes
 * for Stage 5 FFmpeg.wasm MP4 export.
 */
export async function renderAudioTrackToWav(
  track: AudioTrack,
  videoDurationSec: number
): Promise<Uint8Array | null> {
  if (!cachedBuffer || cachedMediaId !== track.mediaId) return null;
  if (videoDurationSec <= 0) return null;

  const trimmedLength = Math.max(0, track.trimEndSec - track.trimStartSec);
  const effectiveDuration = Math.min(trimmedLength, videoDurationSec);
  if (effectiveDuration <= 0.05) return null;

  const sampleRate = 44100;
  const totalSamples = Math.max(1, Math.ceil(videoDurationSec * sampleRate));
  const numChannels = Math.min(2, cachedBuffer.numberOfChannels);

  const offlineCtx = new OfflineAudioContext(numChannels, totalSamples, sampleRate);
  const source = offlineCtx.createBufferSource();
  source.buffer = cachedBuffer;

  const gainNode = offlineCtx.createGain();
  const targetVol = Math.max(0, Math.min(1, track.volume));
  const maxFade = effectiveDuration / 2;
  const fadeIn = Math.min(Math.max(0, track.fadeInSec), maxFade);
  const fadeOut = Math.min(Math.max(0, track.fadeOutSec), maxFade);

  if (fadeIn > 0.01) {
    gainNode.gain.setValueAtTime(0, 0);
    gainNode.gain.linearRampToValueAtTime(targetVol, fadeIn);
  } else {
    gainNode.gain.setValueAtTime(targetVol, 0);
  }

  if (fadeOut > 0.01) {
    gainNode.gain.setValueAtTime(targetVol, Math.max(fadeIn, effectiveDuration - fadeOut));
    gainNode.gain.linearRampToValueAtTime(0, effectiveDuration);
  } else {
    gainNode.gain.setValueAtTime(targetVol, effectiveDuration);
  }

  source.connect(gainNode);
  gainNode.connect(offlineCtx.destination);
  source.start(0, Math.max(0, track.trimStartSec), effectiveDuration);

  const rendered = await offlineCtx.startRendering();
  return new Uint8Array(encodeAudioBufferToWav(rendered));
}
