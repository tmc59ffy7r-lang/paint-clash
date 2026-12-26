import { Music, type Mood } from './music';

export type SoundName = 'icy' | 'breath' | 'wisp' | 'quake' | 'whirl' | 'rally' | 'zap' | 'heal' | 'drum' | 'bubble' | 'deploy' | 'hit' | 'swish' | 'sweep' | 'slam' | 'throw' | 'cannon' | 'shoot' | 'snipe' | 'charge' | 'splat' | 'dig' | 'capture' | 'boom' | 'whistle' | 'frost' | 'varnish' | 'die' | 'paint'
  | 'tap' | 'pick' | 'deny' | 'tick' | 'fast' | 'win' | 'lose' | 'draw' | 'coin' | 'ready' | 'crystal' | 'reveal' | 'revealRare' | 'revealEpic' | 'revealLegendary' | 'clash' | 'riser' | 'wave' | 'crown' | 'deal' | 'thud' | 'latch' | 'rise' | 'beat' | 'openCommon' | 'openRare' | 'openEpic' | 'openLegendary' | 'drip' | 'upgrade' | 'start' | 'flood';
interface Opts { pan?: number; size?: number }

/** Minimum gap between two sounds of the same kind, so crowded fights do not turn into noise. */
const GAP: Partial<Record<SoundName, number>> = { hit: 0.05, paint: 0.085, swish: 0.06, shoot: 0.06, die: 0.05, heal: 0.3, drum: 0.2, wisp: 0.08, icy: 0.06, breath: 0.1, splat: 0.06, dig: 0.07, capture: 0.12 };

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** Moments the music steps back for, in seconds. */
const BIG: Partial<Record<SoundName, number>> = { clash: 0.5, boom: 0.25, quake: 0.3, win: 2.2, lose: 2.4, openCommon: 0.3, openRare: 0.6, openEpic: 0.9, openLegendary: 1.6, revealEpic: 0.6, revealLegendary: 1.4, wave: 1.2, riser: 1 };
/** All sounds are synthesized here from oscillators and noise. No audio files. Also drives vibration. */
export class Feedback {
  vibration = true;
  /** 0 to 1 each. */ private sfx = 0.9; private songs = 0.6; private mood: Mood = 'off'; private music: Music | null = null; private musicOut!: GainNode; private duck!: GainNode;
  private ctx: AudioContext | null = null;
  private out!: GainNode; private noise!: AudioBuffer;
  private last: Partial<Record<SoundName, number>> = {};
  private note = 0;

  /** Browsers only allow sound after a touch, so this runs on the first tap. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return;
        const c: AudioContext = (this.ctx = new C());
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
        // Music has its own gentle press, so it sits under the effects instead of fighting them; big moments push it down for an instant.
        const soft = c.createDynamicsCompressor(); soft.threshold.value = -20; soft.ratio.value = 3; soft.attack.value = 0.02; soft.connect(comp); this.duck = c.createGain(); this.duck.connect(soft);
        this.out = c.createGain(); this.out.connect(comp); this.musicOut = c.createGain(); this.musicOut.connect(this.duck);
        this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.music = new Music(c, this.musicOut, this.noise); this.volumes(this.songs, this.sfx);
      }
      if (this.ctx.state !== 'running') void this.ctx.resume();
      this.music?.set(this.songs > 0 ? this.mood : 'off');
    } catch { /* sound is optional */ }
  }
  /** Music and effects have a volume each. */
  volumes(music: number, sfx: number): void { this.songs = music; this.sfx = sfx; if (!this.ctx) return; const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(0.62 * sfx * sfx, t, 0.03); this.musicOut.gain.setTargetAtTime(1.2 * music * music, t, 0.08); this.music?.set(music > 0 ? this.mood : 'off'); }
  scene(mood: Mood): void { this.mood = mood; if (this.songs > 0) this.music?.set(mood); }
  /** How close the battle is, 0..1. The music follows. */
  heat(v: number): void { this.music?.heat(v); }
  suspend(): void { void this.ctx?.suspend().catch(() => {}); }
  buzz(p: number | number[]): void { if (this.vibration) try { navigator.vibrate?.(p); } catch { /* not supported */ } }

  play(name: SoundName, o: Opts = {}): void {
    const c = this.ctx; if (!c || this.sfx <= 0 || c.state !== 'running') return;
    const t = c.currentTime; if (t - (this.last[name] ?? -1) < (GAP[name] ?? 0.02)) return; this.last[name] = t;
    const bus = c.createGain(); let dest: AudioNode = this.out;
    if (o.pan !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = (o.pan - 0.5) * 0.9; p.connect(this.out); dest = p; }
    bus.connect(dest);
    if (BIG[name]) { const g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.38, t, 0.025); g.setTargetAtTime(1, t + BIG[name]!, 0.35); }
    const v = 0.9 + Math.random() * 0.22, s = o.size ?? 1;
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, gain: number, at = 0, attack = 0.004) => {
      const q = c.createOscillator(), g = c.createGain(); q.type = type; q.frequency.setValueAtTime(f0 * v, t + at); q.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * v), t + at + dur);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.linearRampToValueAtTime(gain, t + at + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); q.connect(g); g.connect(bus); q.start(t + at); q.stop(t + at + dur + 0.02);
    };
    const hiss = (type: BiquadFilterType, f0: number, f1: number, dur: number, gain: number, at = 0, res = 1) => {
      const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.noise; b.type = type; b.Q.value = res; b.frequency.setValueAtTime(f0 * v, t + at); b.frequency.exponentialRampToValueAtTime(Math.max(40, f1 * v), t + at + dur);
      g.gain.setValueAtTime(gain, t + at); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur); n.connect(b); b.connect(g); g.connect(bus); n.start(t + at, Math.random() * 0.5, dur + 0.02);
    };
    const chord = (notes: number[], step: number, dur: number, gain: number, type: OscillatorType = 'triangle') => notes.forEach((m, i) => { const f = 440 * Math.pow(2, (m - 69) / 12) / v; tone(type, f, f, dur, gain, i * step, 0.008); tone('sine', f * 2, f * 2, dur * 0.6, gain * 0.25, i * step, 0.008); });
    switch (name) {
      case 'deploy': tone('sine', 420 / Math.sqrt(s / 3), 110 / Math.sqrt(s / 3), 0.16, 0.5); hiss('lowpass', 1800, 260, 0.2, 0.4, 0.02, 2); tone('sine', 95, 45, 0.2, 0.42, 0.015); tone('triangle', 880, 1320, 0.09, 0.07, 0.05); break;
      case 'deal': hiss('bandpass', 1500 * s, 4200 * s, 0.07, 0.24, 0, 1.6); tone('triangle', 560 * s, 760 * s, 0.05, 0.09, 0.03); break;
      case 'hit': tone('triangle', 210 / s, 80 / s, 0.09, 0.32 * Math.min(1.2, s + 0.3)); hiss('bandpass', 1500, 500, 0.06, 0.28, 0, 1.4); break;
      case 'swish': hiss('bandpass', 900, 2600, 0.1, 0.12, 0, 2); break;
      case 'sweep': hiss('bandpass', 500, 3000, 0.24, 0.35, 0, 1.6); tone('sine', 260, 620, 0.2, 0.14); break;
      case 'slam': tone('sine', 130, 42, 0.24, 0.6 * s); hiss('lowpass', 800, 120, 0.14, 0.32 * s); break;
      case 'cannon': tone('sine', 190, 52, 0.2, 0.3); hiss('lowpass', 1500, 260, 0.13, 0.22); tone('triangle', 520, 240, 0.06, 0.08); break;
      case 'throw': tone('sine', 300, 700, 0.14, 0.16); hiss('bandpass', 700, 1700, 0.12, 0.1); break;
      case 'shoot': tone('sine', 720, 300, 0.08, 0.13); break;
      case 'charge': tone('sine', 380, 1150, 0.75, 0.05, 0, 0.3); break;
      case 'snipe': tone('square', 1500, 160, 0.1, 0.14); hiss('highpass', 3200, 900, 0.16, 0.3); break;
      case 'icy': tone('sine', 1500, 2300, 0.1, 0.09); hiss('highpass', 5200, 3000, 0.12, 0.12); break;
      case 'breath': hiss('bandpass', 300, 1100, 0.3, 0.34, 0, 2); tone('sawtooth', 130, 70, 0.26, 0.1); break;
      case 'wisp': tone('sine', 880, 1320, 0.16, 0.08); tone('sine', 1320, 1760, 0.2, 0.05, 0.05); break;
      case 'quake': tone('sine', 95, 30, 0.45, 0.8); hiss('lowpass', 900, 90, 0.45, 0.6, 0, 1.5); hiss('bandpass', 500, 200, 0.25, 0.2, 0.08, 4); break;
      case 'whirl': hiss('bandpass', 300, 1500, 1.1, 0.4, 0, 4); tone('sine', 140, 420, 1.0, 0.14, 0, 0.3); break;
      case 'rally': chord([55, 62, 67], 0.05, 0.4, 0.16, 'sawtooth'); hiss('bandpass', 600, 2600, 0.35, 0.22, 0, 2); break;
      case 'zap': hiss('highpass', 2500, 7000, 0.18, 0.4); tone('sawtooth', 1800, 90, 0.2, 0.2); tone('square', 900, 60, 0.28, 0.1, 0.05); tone('sine', 120, 40, 0.3, 0.5, 0.03); break;
      case 'heal': tone('sine', 660, 880, 0.2, 0.07); tone('sine', 990, 1320, 0.24, 0.05, 0.08); break;
      case 'drum': tone('sine', 150, 62, 0.16, 0.34); tone('sine', 190, 80, 0.12, 0.24, 0.13); break;
      case 'bubble': tone('sine', 260, 720, 0.12, 0.2); tone('sine', 340, 980, 0.1, 0.15, 0.09); break;
      case 'splat': hiss('lowpass', 2200, 220, 0.22, 0.5, 0, 3); tone('sine', 300, 90, 0.13, 0.32); break;
      case 'dig': tone('sine', 190 / s, 70 / s, 0.1, 0.24 * s); hiss('lowpass', 1300, 260, 0.13, 0.3 * s, 0, 4); break;
      case 'capture': { const k = s >= 1 ? [67, 74] : [62, 57]; chord(k, 0.07, 0.24, 0.13); hiss('lowpass', 2400, 300, 0.25, 0.26, 0, 3); break; }
      case 'boom': tone('sine', 160 / s, 34, 0.5, 0.85 * s); hiss('lowpass', 2600, 110, 0.5, 0.65 * s, 0, 1.5); hiss('bandpass', 900, 300, 0.3, 0.25, 0.1, 5); break;
      case 'whistle': tone('sine', 1500, 420, 0.95, 0.09, 0, 0.05); break;
      case 'frost': hiss('highpass', 6500, 2500, 0.5, 0.25); [84, 91, 88, 96].forEach((m, i) => tone('sine', 440 * Math.pow(2, (m - 69) / 12), 440 * Math.pow(2, (m - 69) / 12), 0.3, 0.07, i * 0.05)); break;
      case 'varnish': [79, 83, 86, 91].forEach((m, i) => tone('triangle', 440 * Math.pow(2, (m - 69) / 12), 440 * Math.pow(2, (m - 69) / 12), 0.35, 0.1, i * 0.06)); hiss('bandpass', 1200, 3800, 0.35, 0.1, 0, 4); break;
      case 'die': tone('triangle', 430 / s, 80 / s, 0.24, 0.3); hiss('lowpass', 1500, 180, 0.24, 0.36 * Math.min(1.3, s), 0.05, 3); break;
      case 'paint': { const m = [0, 3, 5, 7, 10][(this.note = (this.note + 1 + ((Math.random() * 2) | 0)) % 5)]; tone('sine', 300 * Math.pow(2, m / 12), 210 * Math.pow(2, m / 12), 0.07, 0.055); break; }
      case 'tap': tone('triangle', 520, 380, 0.06, 0.2); hiss('highpass', 3000, 1500, 0.025, 0.1); break;
      case 'pick': hiss('bandpass', 1200, 3600, 0.07, 0.2, 0, 1.4); tone('sine', 380, 660, 0.08, 0.18); tone('triangle', 1180, 1320, 0.05, 0.05, 0.04); break;
      case 'deny': tone('square', 190, 150, 0.09, 0.09); tone('square', 160, 120, 0.12, 0.09, 0.1); break;
      case 'tick': tone('triangle', 980, 820, 0.06, 0.24); break;
      case 'fast': chord([67, 72, 76, 79], 0.07, 0.22, 0.18, 'square'); break;
      case 'start': chord([60, 67, 72], 0.1, 0.3, 0.24); hiss('bandpass', 500, 3000, 0.4, 0.2, 0, 2); break;
      case 'win': tone('sine', 130, 40, 0.5, 0.7); hiss('highpass', 4200, 7600, 1.3, 0.16); chord([50, 57, 62, 66], 0, 0.36, 0.17, 'sawtooth'); chord([62, 66, 69], 0, 0.3, 0.16, 'square'); [[0.3, 66], [0.45, 69], [0.6, 74]].forEach(([at, m]) => { for (const q of [0, 4, 7]) tone('sawtooth', hz(m + (q === 4 && m === 66 ? 3 : q)) / v, hz(m + (q === 4 && m === 66 ? 3 : q)) / v, at === 0.6 ? 1.7 : 0.2, 0.09, at, 0.01); tone('sine', hz(m + 12) / v, hz(m + 12) / v, at === 0.6 ? 1.6 : 0.2, 0.12, at); }); tone('sine', 110, 36, 0.6, 0.8, 0.6); chord([86, 90, 93, 98], 0.09, 0.9, 0.05); break;
      case 'lose': [[0, 62], [0.34, 60], [0.68, 58], [1.02, 57]].forEach(([at, m], i) => { for (const q of [0, 3, 7]) tone('sawtooth', hz(m + q - 12) / v, hz(m + q - 12 - (i === 3 ? 0.4 : 0)) / v, i === 3 ? 1.7 : 0.4, 0.08, at, 0.03); tone('triangle', hz(m) / v, hz(m) / v, i === 3 ? 1.5 : 0.36, 0.12, at, 0.02); }); tone('sine', 82, 34, 1.1, 0.6, 1.02); break;
      case 'draw': chord([64, 64, 67], 0.14, 0.4, 0.2); break;
      case 'coin': chord([88, 93], 0.06, 0.18, 0.14); tone('triangle', 2960, 2920, 0.22, 0.05, 0.06); hiss('highpass', 7000, 5000, 0.05, 0.07); break;
      // Chests: every tier has its own voice.
      case 'crystal': tone('triangle', 1900 * s, 1700 * s, 0.35, 0.14); tone('sine', 2850 * s, 2800 * s, 0.6, 0.08, 0.02); hiss('highpass', 5200, 2600, 0.12, 0.26); chord([81, 88, 93], 0.03, 0.5, 0.06); break;
      case 'ready': chord([76, 83], 0.06, 0.22, 0.16); break;
      case 'thud': tone('sine', 120 / s, 40, 0.22, 0.55); hiss('lowpass', 700, 130, 0.16, 0.35); break;
      case 'latch': tone('square', 1300 * s, 700 * s, 0.05, 0.1); hiss('highpass', 4200, 2000, 0.05, 0.22); tone('sine', 520 * s, 500 * s, 0.25, 0.1, 0.02); break;
      case 'rise': tone('sawtooth', 55, 420, 1.5 * s, 0.05, 0, 0.6); tone('sine', 110, 880, 1.5 * s, 0.1, 0, 0.7); hiss('bandpass', 250, 3800, 1.5 * s, 0.13, 0, 3); break;
      case 'beat': tone('sine', 70, 38, 0.2, 0.7); tone('sine', 62, 34, 0.24, 0.5, 0.16); chord([48 + s * 5, 55 + s * 5], 0, 0.7, 0.07); break;
      case 'drip': tone('sine', 1100, 480, 0.12, 0.18); tone('sine', 700, 1500, 0.16, 0.12, 0.09); break;
      case 'openCommon': hiss('bandpass', 500, 1500, 0.18, 0.3, 0, 5); tone('triangle', 240, 130, 0.12, 0.25); chord([64, 67, 72], 0.07, 0.3, 0.15); break;
      case 'openRare': hiss('highpass', 1500, 6000, 0.4, 0.2); chord([62, 69, 74, 78, 81], 0.055, 0.55, 0.16); break;
      case 'openEpic': tone('sine', 150, 28, 0.8, 0.85); hiss('lowpass', 3800, 120, 0.8, 0.55, 0, 1.4); chord([57, 64, 69, 73, 76, 81], 0.045, 0.9, 0.13, 'sawtooth'); break;
      case 'openLegendary': tone('sine', 180, 30, 1, 0.9); hiss('lowpass', 5200, 160, 1.1, 0.5, 0, 1); chord([60, 64, 67, 72], 0, 1.8, 0.13); chord([72, 76, 79, 84, 88, 91], 0.09, 0.9, 0.15, 'square'); chord([96, 100, 103], 0.12, 0.7, 0.07, 'sine'); break;
      case 'revealRare': tone('sine', 300, 1000, 0.2, 0.16); chord([74, 81, 86], 0.055, 0.45, 0.14); break;
      case 'revealEpic': tone('sine', 110, 50, 0.4, 0.5); hiss('bandpass', 700, 5000, 0.4, 0.16, 0, 2); chord([69, 73, 76, 81, 85, 88], 0.06, 0.8, 0.15); break;
      case 'revealLegendary': tone('sine', 140, 30, 0.9, 0.9); hiss('lowpass', 5200, 200, 0.9, 0.5); hiss('highpass', 5000, 9000, 1.4, 0.14, 0.1); chord([62, 66, 69, 74], 0, 1.9, 0.13, 'sawtooth'); chord([74, 78, 81, 86, 90, 93, 98], 0.08, 0.9, 0.14); chord([86, 93, 98], 0.5, 1.4, 0.06, 'sine'); break;
      // The road into a battle and out of it.
      case 'riser': tone('sawtooth', 70, 520, 1.4 * s, 0.07, 0, 1.0); tone('sawtooth', 70.8, 527, 1.4 * s, 0.07, 0, 1.0); hiss('bandpass', 260, 5200, 1.4 * s, 0.2, 0, 2.4); for (let i = 0; i < 6 * s; i++) tone('sine', 120, 55, 0.13, 0.22 + i * 0.03, i * 0.2); break;
      case 'clash': tone('sine', 150, 28, 1.0, 1.0); hiss('lowpass', 4600, 130, 0.8, 0.6, 0, 1.3); for (const f of [1870, 2490, 3310]) tone('triangle', f, f * 0.985, 0.9, 0.06, 0.01); hiss('highpass', 6200, 3500, 0.5, 0.25, 0.01); chord([38, 50, 57], 0, 1.1, 0.2, 'sawtooth'); break;
      case 'wave': hiss('lowpass', 240, 3400, 1.9, 0.75, 0, 1.6); hiss('bandpass', 900, 5200, 1.6, 0.2, 0.3, 1.2); tone('sine', 44, 130, 1.7, 0.55, 0, 0.5); tone('sawtooth', 65, 196, 1.7, 0.06, 0, 1.0); break;
      case 'crown': tone('sine', 95, 40, 0.3, 0.6); chord([84, 88, 91], 0.045, 0.7, 0.12); hiss('highpass', 5200, 8200, 0.35, 0.12, 0.02); break;
      case 'reveal': tone('sine', 300, 900, 0.16, 0.16); chord([79, 84], 0.05, 0.3, 0.13); break;
      case 'upgrade': chord([60, 64, 67, 72, 76], 0.06, 0.4, 0.2); break;
      case 'flood': hiss('lowpass', 300, 2600, 1.1, 0.6, 0, 2); tone('sine', 60, 220, 1.0, 0.4, 0, 0.3); break;
    }
  }
}
