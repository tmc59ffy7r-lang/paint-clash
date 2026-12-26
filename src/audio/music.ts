/** Which music plays: the dancing tune of the menus, the drums before a battle, the battle, its last seconds, the warm or quiet time after it, or silence. */
export type Mood = 'off' | 'menu' | 'versus' | 'battle' | 'fast' | 'glory' | 'dusk';
type Layer = 'pad' | 'harp' | 'bass' | 'drums' | 'lead' | 'strings' | 'brass' | 'choir';

/**
 * The music of the game, played live by the browser instead of from a file, so it never has a seam.
 * One march in D minor runs through everything. At home it is an army gathering: a heartbeat of drums, low strings that never
 * rest, horns that bring the theme, a choir behind them, each round bigger than the last. A battle takes the same march at a
 * run, on the same chords, so changing mood never starts the song over: the other drums simply take it from there.
 * A battle has a heat of its own (0..1): the closer the fight, the more strings, voices and war drums play.
 */
const DM = [38, 57, 62, 65], BB = [34, 58, 62, 65], F = [41, 57, 60, 65], C = [36, 55, 60, 64], GM = [43, 58, 62, 67], A7 = [33, 57, 61, 64];
/** Melody notes: [step in the bar, note, length in steps]. */
type Line = [number, number, number][];
const GLORY = [[38, 57, 62, 66], [45, 57, 61, 64], [35, 59, 62, 66], [43, 55, 59, 62], [38, 57, 62, 66], [40, 55, 59, 64], [43, 59, 62, 67], [45, 57, 61, 64]], DUSK = [[38, 57, 62, 65], [34, 58, 62, 65], [31, 55, 58, 62], [33, 57, 61, 64], [38, 57, 62, 65], [36, 55, 60, 64], [34, 58, 62, 65], [33, 57, 61, 64]];
const ANTHEM = [[[0, 78], [6, 76], [8, 74]], [[0, 76], [8, 73], [12, 69]], [[0, 74], [6, 76], [8, 78]], [[0, 79], [8, 78], [12, 76]], [[0, 81], [6, 79], [8, 78]], [[0, 79], [6, 78], [8, 76]], [[0, 74], [4, 76], [8, 78], [12, 79]], [[0, 76]]], SIGH = [[], [[0, 74], [8, 70]], [], [[0, 73], [8, 69]], [], [[0, 72], [8, 67]], [], [[0, 69]]];
const MARCH = [DM, BB, F, C, DM, BB, GM, A7], CLIMB = [GM, BB, C, DM, GM, BB, A7, A7];
const CALL: Line[] = [[[0, 62, 6], [6, 65, 2], [8, 69, 8]], [[0, 70, 6], [6, 69, 2], [8, 65, 8]], [[0, 67, 3], [3, 69, 3], [6, 72, 10]], [[0, 67, 8], [8, 64, 4], [12, 60, 4]], [[0, 62, 6], [6, 65, 2], [8, 69, 4], [12, 74, 4]], [[0, 74, 6], [6, 72, 2], [8, 70, 8]], [[0, 70, 3], [3, 69, 3], [6, 67, 6], [12, 70, 4]], [[0, 69, 12], [12, 61, 4]]];
const ANSWER: Line[] = [[[0, 70, 8], [8, 74, 8]], [[0, 74, 6], [6, 72, 2], [8, 70, 8]], [[0, 72, 8], [8, 76, 8]], [[0, 77, 12], [12, 76, 4]], [[0, 74, 6], [6, 77, 2], [8, 79, 8]], [[0, 77, 8], [8, 74, 8]], [[0, 76, 8], [8, 73, 8]], [[0, 69, 6], [6, 73, 4], [10, 76, 6]]];
/** [chords, theme, how much is playing: 0 heartbeat, 1 marching, 2 horns, 3 everything]. Six parts of eight bars, building twice. */
const SONG: [number[][], Line[], number][] = [[MARCH, [], 1], [MARCH, CALL, 2], [CLIMB, ANSWER, 2], [MARCH, CALL, 0], [MARCH, CALL, 3], [CLIMB, ANSWER, 3]];
/** All moods count the same steps, so this many fit every one of them. */
const ROUND = 48 * 16;
/** The low strings: [note of the chord, strength], sixteen to a bar. The gallop never stops. */
const SAW: [number, number][] = [[0, 1], [0, 0.45], [0, 0.6], [1, 0.8], [0, 0.45], [0, 0.6], [2, 0.9], [0, 0.45], [0, 1], [0, 0.45], [1, 0.7], [0, 0.5], [3, 0.95], [2, 0.7], [1, 0.8], [2, 0.7]];
const TAIKO = [1, 0, 0, 0.5, 0, 0, 0.75, 0, 0.35, 0, 0.7, 0, 1, 0, 0.45, 0.6], HEART = [1, 0, 0, 0.62, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], TOMS = [0, 0, 0.5, 0, 0.7, 0, 0, 0.45, 0, 0.5, 0, 0.6, 0, 0.5, 0.75, 0.75];
const TEMPO: Record<Mood, number> = { off: 84, menu: 96, versus: 126, battle: 126, fast: 146, glory: 92, dusk: 66 };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Hit = 'taiko' | 'tom' | 'boom' | 'snare' | 'rim' | 'iron' | 'swell';
/** Drums are worked out once, sample by sample, and then only played back: a big skin with several tones, the slap of the stick, the room. */
function drums(c: AudioContext, sec: number, at: (t: number, n: () => number) => number): AudioBuffer {
  const r = c.sampleRate, b = c.createBuffer(2, Math.ceil(r * sec), r); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let seed = 7 + k * 91; const n = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }; for (let i = 0; i < d.length; i++) d[i] = at(i / r, n) * Math.min(1, (d.length - i) / (r * 0.02)); } return b;
}
/** A skin that starts tight and falls to its own tone. */
const skin = (t: number, f: number, fall: number, long: number) => { const p = 2 * Math.PI * (f * t + (f * fall * (1 - Math.exp(-t * 26))) / 26), e = Math.exp(-t / long); return Math.sin(p) * e + Math.sin(p * 1.59 + 0.4) * 0.42 * Math.exp(-t / (long * 0.45)) + Math.sin(p * 2.14 + 1) * 0.24 * Math.exp(-t / (long * 0.3)); };

export class Music {
  private readonly kit: Record<Hit, AudioBuffer>; private readonly bows = new Map<number, AudioBuffer>();
  private readonly out: GainNode; private readonly wet: GainNode; private readonly layers: Record<Layer, GainNode>;
  private mood: Mood = 'off'; private timer = 0; private next = 0; private step = 0; private hot = 0.3;
  constructor(private readonly c: AudioContext, dest: AudioNode, private readonly noise: AudioBuffer) {
    this.out = c.createGain(); this.out.gain.value = 0;
    // Phone speakers have no deep bass, so some of it makes room for the strings, horns and sticks.
    const low = c.createBiquadFilter(), high = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120; low.gain.value = -5; high.type = 'highshelf'; high.frequency.value = 1800; high.gain.value = 5; this.out.connect(low); low.connect(high); high.connect(dest);
    let last = 0, mid = 0; const dull = (n: number, k: number) => (last += (n - last) * k), dull2 = (n: number, k: number) => (mid += (n - mid) * k);
    this.kit = {
      taiko: drums(c, 1.1, (t, n) => Math.tanh((skin(t, 62, 1.5, 0.34) * 1.1 + dull(n(), 0.16) * 1.6 * Math.exp(-t * 34)) * 1.5) * 0.75), tom: drums(c, 0.6, (t, n) => Math.tanh((skin(t, 104, 1.1, 0.17) + dull(n(), 0.3) * 1.1 * Math.exp(-t * 48)) * 1.4) * 0.6),
      boom: drums(c, 2.4, (t, n) => Math.tanh((skin(t, 38, 1.9, 0.8) * 1.2 + dull(n(), 0.05) * 4 * Math.exp(-t * 7)) * 1.5) * 0.8), snare: drums(c, 0.32, (t, n) => 1.7 * (Math.sin(t * 1180) * 0.5 * Math.exp(-t * 34) + (n() - dull2(n(), 0.4)) * 0.62 * Math.exp(-t * 19)) * 0.7),
      rim: drums(c, 0.12, (t, n) => (Math.sin(t * 5200) * 0.5 + Math.sin(t * 9100) * 0.3 + n() * 0.3) * Math.exp(-t * 62)), iron: drums(c, 1.5, (t, n) => ([1, 1.48, 2.31, 3.12, 4.42].reduce((a, f, i) => a + Math.sin(t * 2 * Math.PI * 610 * f + i) * Math.exp(-t * (3.2 + i * 1.7)), 0) * 0.17 + n() * 0.3 * Math.exp(-t * 70))),
      swell: drums(c, 2.6, (t, n) => (n() - dull2(n(), 0.55)) * 0.55 * (t < 1.9 ? Math.pow(t / 1.9, 3.2) : Math.exp(-(t - 1.9) * 5))),
    };
    // The echo of a very large valley.
    const len = Math.round(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let low = 0; for (let i = 0; i < len; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * Math.pow(1 - i / len, 2.6); } }
    const room = c.createConvolver(); room.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.5; this.wet.connect(room); room.connect(this.out);
    const layer = (send: number) => { const g = c.createGain(), s = c.createGain(); g.gain.value = 0; s.gain.value = send; g.connect(this.out); g.connect(s); s.connect(this.wet); return g; };
    this.layers = { pad: layer(0.7), harp: layer(0.8), bass: layer(0.1), drums: layer(0.25), lead: layer(0.7), strings: layer(0.35), brass: layer(0.6), choir: layer(0.9) };
  }
  get playing(): Mood { return this.mood; }
  set(mood: Mood): void {
    if (mood === this.mood) return; const t = this.c.currentTime, was = this.mood; this.mood = mood;
    this.balance(mood === 'versus' ? 0.12 : 0.5); this.out.gain.setTargetAtTime(mood === 'off' ? 0 : mood === 'menu' ? 0.62 : mood === 'glory' || mood === 'dusk' ? 1 : 0.66, t, mood === 'off' ? 0.35 : 0.8);
    if (mood === 'off') { window.clearInterval(this.timer); this.timer = 0; return; }
    if (was === 'off') { this.step = 0; this.next = t + 0.12; this.timer = window.setInterval(() => this.ahead(), 60); }
  }
  /** How close the fight is, 0..1. */
  heat(v: number): void { v = Math.max(0, Math.min(1, v)); if (Math.abs(v - this.hot) < 0.04) return; this.hot = v; this.balance(1.2); }
  private balance(ease: number): void {
    const v = this.hot, t = this.c.currentTime, mix: Record<Mood, number[]> = { // pad, harp, bass, drums, lead, strings, brass, choir
      off: [0, 0, 0, 0, 0, 0, 0, 0], menu: [0.85, 0.5, 0.85, 0.95, 0.75, 0.85, 0.95, 0.85], versus: [0.3, 0, 0.7, 1, 0, 0.7, 0.9, 0.7],
      battle: [0.5, 0.25 - v * 0.15, 0.85, 0.7 + v * 0.3, 0.45 + v * 0.35, 0.45 + v * 0.45, 0.45 + v * 0.5, v * 0.75], fast: [0.4, 0.1, 1, 1, 0.9, 1, 1, 0.55 + v * 0.45],
      glory: [0.8, 0.95, 0.4, 0.5, 0.9, 0, 0.55, 0.45], dusk: [0.9, 0.6, 0, 0, 0.4, 0, 0, 0.18] };
    (Object.keys(this.layers) as Layer[]).forEach((k, i) => this.layers[k].gain.setTargetAtTime(mix[this.mood][i], t, ease));
  }
  /** Plans the notes a moment early, so a busy frame can never make the music stumble. */
  private ahead(): void {
    const now = this.c.currentTime; if (this.c.state !== 'running') return; if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.32) { this.note(this.next, this.step); this.next += 60 / TEMPO[this.mood] / 4; this.step = (this.step + 1) % ROUND; }
  }
  private tone(to: GainNode, type: OscillatorType, f: number, t: number, dur: number, gain: number, attack: number, cut = 0, bend = 1): void {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + dur * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); let end: AudioNode = o;
    if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); end = q; } end.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.05);
  }
  private hit(t: number, type: BiquadFilterType, f: number, dur: number, gain: number): void {
    const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); s.connect(q); q.connect(g); g.connect(this.layers.drums); s.start(t, Math.random() * 0.6, dur + 0.05);
  }
  private beat(k: Hit, t: number, gain: number, rate = 1): void { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.kit[k]; s.playbackRate.value = rate * (0.985 + Math.random() * 0.03); g.gain.value = gain * (0.9 + Math.random() * 0.16); s.connect(g); g.connect(this.layers.drums); s.start(t); }
  /** One short stroke of a whole string section, eight players wide. Each pitch is worked out once. */
  private bow(m: number, t: number, gain: number): void {
    const c = this.c; let b = this.bows.get(m); if (!b) { const f = hz(m), r = c.sampleRate; b = c.createBuffer(2, Math.round(r * 0.34), r); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k), ph = [0, 0, 0, 0].map((_, i) => (i * 0.27 + k * 0.13) % 1), det = [-9, -3, 4, 10].map((x) => (f * Math.pow(2, (x + k * 2) / 1200)) / r); let y = 0, z = 0; for (let i = 0; i < d.length; i++) { const u = i / r; let v = 0; for (let q = 0; q < 4; q++) { ph[q] = (ph[q] + det[q]) % 1; v += ph[q] * 2 - 1; } const cut = 0.12 + 0.42 * Math.exp(-u * 13); y += (v / 4 + (Math.random() - 0.5) * 0.35 * Math.exp(-u * 60) - y) * cut; z += (y - z) * Math.min(1, cut * 1.6); d[i] = z * Math.min(1, u / 0.007) * Math.exp(-u * 8.5) * Math.min(1, (d.length - i) / 400); } } this.bows.set(m, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = gain * 1.9 * (0.9 + Math.random() * 0.15); s.connect(g); g.connect(this.layers.strings); s.start(t);
  }
  /** Horns: each note swells and opens up, three players slightly apart. */
  private horn(to: GainNode, m: number, t: number, dur: number, gain: number, open: number): void {
    gain *= 1.45; open *= 1.5; const c = this.c, q = c.createBiquadFilter(), g = c.createGain(), f = hz(m); q.type = 'lowpass'; q.Q.value = 0.7; q.frequency.setValueAtTime(f * 1.4, t); q.frequency.linearRampToValueAtTime(f * open, t + Math.min(0.16, dur * 0.4)); q.frequency.linearRampToValueAtTime(f * open * 0.6, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.045); g.gain.setValueAtTime(gain * 0.86, t + Math.max(0.05, dur * 0.75)); g.gain.linearRampToValueAtTime(0, t + dur + 0.12); q.connect(g); g.connect(to);
    for (const d of [-7, 1, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * Math.pow(2, (d - 35) / 1200), t); o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, d / 1200), t + 0.05); o.connect(q); o.start(t); o.stop(t + dur + 0.16); }
  }
  /** A choir without words. */
  private sing(notes: number[], t: number, len: number, gain: number): void {
    gain *= 1.7; const c = this.c, a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), d = c.createGain(); w.frequency.value = 5.1; d.gain.value = 9; w.connect(d); a.type = b.type = 'bandpass'; a.frequency.value = 640; a.Q.value = 4; b.frequency.value = 1120; b.Q.value = 6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + len * 0.24); g.gain.linearRampToValueAtTime(gain * 0.8, t + len * 0.75); g.gain.linearRampToValueAtTime(0, t + len); a.connect(g); b.connect(g); g.connect(this.layers.choir); w.start(t); w.stop(t + len);
    for (const m of notes) for (const x of [-8, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = x; d.connect(o.detune); o.connect(a); o.connect(b); o.start(t); o.stop(t + len + 0.02); }
  }
  /** After a battle: a warm, proud walk in D major for a win, a quiet one in D minor otherwise. */
  private after(t: number, n: number, proud: boolean): void {
    const bar = Math.floor(n / 16), s = n % 16, ch = (proud ? GLORY : DUSK)[bar % 8], sec = 60 / TEMPO[this.mood], { pad, harp, bass, drums, lead, brass } = this.layers;
    if (s === 0) { for (const [i, m] of ch.slice(1).entries()) for (const c of [-6, 6]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, c / 1200), t, sec * 4.7, 0.03, sec * (0.5 + i * 0.2), proud ? 1100 : 600); this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.6, 0.15, 0.3); }
    if (s % (proud ? 2 : 4) === 0) { const m = ch[1 + [0, 1, 2, 1, 2, 0, 1, 2][(s / 2) % 8]] + 12 + (proud && s >= 8 ? 12 : 0); this.tone(harp, 'triangle', hz(m), t, 1.2, s % 8 ? 0.05 : 0.075, 0.004); this.tone(harp, 'sine', hz(m) * 2, t, 0.7, 0.018, 0.003); }
    if (proud) { if (s === 0 || s === 6 || s === 8) this.tone(bass, 'triangle', hz(ch[0] + (s === 6 ? 7 : 0)), t, sec * 1.4, 0.2, 0.01, 500); if (s === 0 || s === 10) this.tone(drums, 'sine', 84, t, 0.45, 0.32, 0.004, 0, 0.6); if (s % 4 === 2) this.hit(t, 'highpass', 7200, 0.05, 0.05); if (s === 0 && bar % 2 === 0) for (const m of [ch[0] + 12, ch[1], ch[3]]) this.tone(brass, 'sawtooth', hz(m), t, sec * 3.4, 0.045, 0.16, 760); }
    if (proud || bar % 2) for (const [at, m] of (proud ? ANTHEM : SIGH)[bar % 8]) if (at === s) { this.tone(lead, 'triangle', hz(m), t, sec * 2, 0.085, 0.03); this.tone(lead, 'sawtooth', hz(m), t, sec * 1.8, 0.022, 0.06, 1500); }
  }
  /** The home screen: an army gathers before dawn. Tension first, then the theme, and every round it stands taller. */
  private home(t: number, n: number): void {
    const bar = Math.floor(n / 16), s = n % 16, [chords, tune, all] = SONG[Math.floor(bar / 8) % SONG.length], b = bar % 8, ch = chords[b], sec = 60 / TEMPO.menu, { pad, harp, bass, lead, brass } = this.layers, last = b === 7, late = b > 3;
    if (s === 0) { this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.7, 0.09, 0.2); this.tone(bass, 'sawtooth', hz(ch[0]), t, sec * 4.5, 0.1, 0.25, all ? 420 : 260); for (const m of ch.slice(1)) for (const x of [-7, 7]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, x / 1200), t, sec * 4.6, 0.02, sec * 1.1, all ? 760 : 480); }
    // Drums: a heartbeat, then a march, then the whole line.
    const hit = all ? TAIKO[s] : HEART[s]; if (hit && !(last && s > 11 && all)) this.beat('taiko', t, hit * (all === 3 ? 0.95 : all ? 0.72 : 0.62)); if (all > 1 && TOMS[s]) this.beat('tom', t, TOMS[s] * (all === 3 ? 0.5 : 0.32), s % 3 ? 1 : 0.86);
    if (all && (s === 4 || s === 12)) this.beat('rim', t, 0.2); if (all === 3 && (s % 2 === 0 || s > 12)) this.beat('snare', t, s === 4 || s === 12 ? 0.36 : 0.1);
    if (b === 0 && s === 0) this.beat('boom', t, all === 3 ? 1 : 0.8); if (all === 3 && b === 4 && s === 0) this.beat('boom', t, 0.7); if (all > 1 && s === 8 && b % 2) this.beat('iron', t, 0.13, 0.8);
    // The last bar of every part climbs into the next one.
    if (last && s >= 8) { this.beat('tom', t, 0.3 + (s - 8) * 0.07, 0.8 + (s - 8) * 0.045); if (all) this.beat('snare', t, 0.08 + (s - 8) * 0.035); } if (last && s === 0) { const long = sec * 4; this.beat('swell', t + Math.max(0, long - 1.9), 0.5); }
    // The strings gallop underneath, one octave in the calm part, two when the army is complete.
    const [w, k] = SAW[s], m = (w === 3 ? ch[1] + 12 : w ? ch[w + 1] : ch[1] - (ch[1] > 57 ? 12 : 0)); if (all || (late && s % 2 === 0)) { this.bow(m - 12, t, k * (all ? 0.62 : 0.3)); if (all > 1) this.bow(m, t, k * 0.26); if (all === 3) this.bow(m + 12, t, k * 0.15); }
    if (all === 0 && s % 4 === 0) { const q = ch[1 + ((s / 4 + b) % 3)] + 12; this.tone(harp, 'triangle', hz(q), t, 1.5, 0.07, 0.004); this.tone(harp, 'sine', hz(q) * 2, t, 1, 0.02, 0.003); }
    if (all === 1 && late && s === 0) this.horn(brass, ch[1] - 12, t, sec * 3.6, 0.05, 2.6);
    if (all !== 1 && s === 0) this.sing(all === 3 ? [ch[1], ch[2], ch[3], ch[2] + 12] : ch.slice(1), t, sec * 4.3, all === 3 ? 0.2 : all ? 0.12 : 0.17);
    // Low brass answers on the strong beats when everything plays.
    if (all === 3 && (s === 0 || s === 6 || s === 12)) for (const q of [ch[0] < 36 ? ch[0] + 12 : ch[0], ch[1] - 12]) this.horn(brass, q, t, sec * (s ? 0.42 : 1.1), 0.07, 4.2);
    for (const [at, q, len] of tune[b] ?? []) if (at === s) { const dur = (sec / 4) * len * 0.94, far = all === 0; if (far && !late) continue; this.horn(brass, q, t, dur, far ? 0.05 : 0.1, far ? 2 : all === 3 ? 4.6 : 3.4); if (all === 3) { this.horn(brass, q - 12, t, dur, 0.07, 4); this.tone(lead, 'sawtooth', hz(q + 12), t, dur * 1.25, 0.035, 0.05, 2600); this.tone(lead, 'triangle', hz(q + 12), t, dur * 1.25, 0.05, 0.04); } }
  }
  private note(t: number, n: number): void {
    if (this.mood === 'menu') { this.home(t, n); return; }
    if (this.mood === 'glory' || this.mood === 'dusk') { this.after(t, n, this.mood === 'glory'); return; }
    this.war(t, n);
  }
  /** A battle: the same march at a run. How much of the army plays depends on how close the fight is. */
  private war(t: number, n: number): void {
    const bar = Math.floor(n / 16), s = n % 16, part = Math.floor(bar / 8) % SONG.length, [chords, tune] = SONG[part], b = bar % 8, ch = chords[b], fast = this.mood === 'fast', v = fast ? 1 : this.hot, sec = 60 / TEMPO[this.mood], { pad, bass, lead, brass } = this.layers;
    if (s === 0) { this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.6, 0.08, 0.2); for (const m of ch.slice(1)) for (const x of [-6, 6]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, x / 1200), t, sec * 4.5, 0.02, sec * 0.8, 620); this.sing(ch.slice(1), t, sec * 4.2, 0.17); }
    if (s % 4 !== 1 && (s % 2 === 0 || fast)) this.tone(bass, 'sawtooth', hz(ch[0] < 36 ? ch[0] + 12 : ch[0]) * (s === 14 ? 1.5 : 1), t, sec * 0.42, s % 8 ? 0.13 : 0.18, 0.006, fast ? 620 : 420);
    const [w, k] = SAW[s], m = w === 3 ? ch[1] + 12 : w ? ch[w + 1] : ch[1] - (ch[1] > 57 ? 12 : 0); this.bow(m - 12, t, k * 0.62); if (v > 0.35) this.bow(m, t, k * (0.18 + v * 0.16)); if (fast) this.bow(m + 12, t, k * 0.16);
    const roll = b % 4 === 3 && s >= 10; if (TAIKO[s] && !roll) this.beat('taiko', t, TAIKO[s] * (0.6 + v * 0.3)); if (TOMS[s] && v > 0.25) this.beat('tom', t, TOMS[s] * (0.2 + v * 0.3), s % 3 ? 1 : 0.86); if (roll) this.beat('tom', t, 0.35 + (s - 10) * 0.06, 0.85 + (s - 10) * 0.05);
    if (s === 4 || s === 12) this.beat('snare', t, 0.3 + v * 0.14); else if ((v > 0.5 && s % 2 === 0) || fast) this.beat('snare', t, 0.07 + v * 0.04); if (s === 0 && b % 4 === 0) this.beat('boom', t, 0.6 + v * 0.3); if (b === 7 && s === 0) this.beat('swell', t + Math.max(0, sec * 4 - 1.9), 0.42);
    if (s === 0 && b % 2 === 0 && part % 3 === 0) { this.horn(brass, ch[1] - 12, t, sec * 2.8, 0.08, 3); this.horn(brass, ch[3] - 12, t, sec * 2.8, 0.055, 3); }
    if (v > 0.55 && (s === 6 || s === 12) && b % 2) for (const q of [ch[1] - 12, ch[2]]) this.horn(brass, q, t, sec * 0.45, 0.06, 4.6);
    for (const [at, q, len] of tune[b] ?? []) if (at === s) { const dur = (sec / 4) * len * 0.92; this.horn(brass, q, t, dur, 0.075, 3 + v * 1.4); if (v > 0.6) this.tone(lead, 'sawtooth', hz(q + 12), t, dur * 1.2, 0.03, 0.04, 2400); }
  }
}
