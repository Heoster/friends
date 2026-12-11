export type SfxName = 'tap' | 'flip' | 'shutter' | 'heart' | 'toggle';

let context: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
const STORAGE_KEY = 'saare-yaar-sfx';

export function isSoundEnabled() {
  try { return localStorage.getItem(STORAGE_KEY) === 'on'; } catch { return false; }
}

export function setSoundEnabled(enabled: boolean) {
  try { localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off'); } catch { /* Sound preference is optional. */ }
  if (enabled) getContext()?.resume();
}

function getContext() {
  if (context) return context;
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  context = new AudioContextClass();
  const length = Math.floor(context.sampleRate * .16);
  noiseBuffer = context.createBuffer(1, length, context.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
  return context;
}

function tone(ctx: AudioContext, frequency: number, endFrequency: number, duration: number, wave: OscillatorType, gainValue: number, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(frequency, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), now + duration);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now); osc.stop(now + duration + .015);
}

function pageFoley(ctx: AudioContext, brightness: number, duration: number, volume: number) {
  if (!noiseBuffer) return;
  const now = ctx.currentTime;
  const source = ctx.createBufferSource(); source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = brightness; filter.Q.value = .55;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(.0001, now); gain.gain.linearRampToValueAtTime(volume, now + .018); gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  source.connect(filter).connect(gain).connect(ctx.destination); source.start(now); source.stop(now + duration + .02);
}

export function playSfx(name: SfxName) {
  if (!isSoundEnabled()) return;
  const ctx = getContext(); if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  switch (name) {
    case 'tap': tone(ctx, 520, 340, .055, 'sine', .025); break;
    case 'flip': pageFoley(ctx, 1250, .11, .025); tone(ctx, 210, 130, .09, 'triangle', .012, .015); break;
    case 'shutter': pageFoley(ctx, 2100, .045, .04); tone(ctx, 900, 250, .055, 'square', .012, .018); break;
    case 'heart': tone(ctx, 440, 560, .09, 'sine', .025); tone(ctx, 660, 820, .13, 'sine', .018, .075); break;
    case 'toggle': tone(ctx, 360, 520, .1, 'sine', .023); break;
  }
}
