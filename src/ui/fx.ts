import { Haptics, ImpactStyle } from '@capacitor/haptics';

/** Tiny synthesized sound effects (no audio files needed) + haptics. */
let ctx: AudioContext | null = null;
let lastPop = 0;
export const fxSettings = { sound: true, haptics: true };

function ac(): AudioContext | null {
  if (!fxSettings.sound) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, slide = 0) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + dur);
  g.gain.setValueAtTime(vol, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start();
  o.stop(a.currentTime + dur);
}

export const sfx = {
  /** bead snaps into the picture; pitch rises with combo */
  pop(combo = 0) {
    const now = performance.now();
    if (now - lastPop < 35) return;
    lastPop = now;
    tone(700 + Math.min(combo, 10) * 60 + Math.random() * 80, 0.06, 'triangle', 0.08, 1.4);
  },
  tap() {
    tone(420, 0.08, 'square', 0.05, 1.6);
    haptic();
  },
  combo(n: number) {
    tone(600 + n * 50, 0.12, 'triangle', 0.12, 1.5);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.14), i * 110));
    haptic(ImpactStyle.Heavy);
  },
  fail() {
    tone(300, 0.35, 'sawtooth', 0.08, 0.5);
    haptic(ImpactStyle.Heavy);
  },
  coin() {
    tone(988, 0.07, 'square', 0.06);
    setTimeout(() => tone(1318, 0.12, 'square', 0.06), 70);
  },
};

export function haptic(style: ImpactStyle = ImpactStyle.Light) {
  if (!fxSettings.haptics) return;
  Haptics.impact({ style }).catch(() => {});
}
