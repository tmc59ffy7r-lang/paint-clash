/** Which music plays: the dancing tune of the menus, the drums before a battle, the battle, its last seconds, the warm or quiet time after it, or silence. */
export type Mood = 'off' | 'menu' | 'versus' | 'battle' | 'fast' | 'glory' | 'dusk';
type Layer = 'pad' | 'harp' | 'bass' | 'drums' | 'lead' | 'strings' | 'brass' | 'choir';

/**
 * The music of the game, played live by the browser instead of from a file, so it never has a seam.
 * Everything lives in E minor. The home theme is a bright, dancing tune that takes 48 bars before it comes around; the battle
 * takes the same tune at a run. Changing mood never starts the song over: other instruments simply take it from there.
 * A battle has a heat of its own (0..1): the closer the fight, the more strings, voices and war drums play.
 */
const EM = [40, 59, 64, 67], C = [36, 60, 64, 67], G = [43, 59, 62, 67], D = [38, 57, 62, 66], AM = [45, 60, 64, 69], B7 = [35, 59, 63, 66];
const CHORDS = [EM, EM, C, D, EM, EM, AM, B7, C, D, EM, G, AM, C, B7, B7];
/** Melody notes: [step in the bar, note]. */
type Line = [number, number][];
const TUNE: Line[] = [[[0, 76], [3, 79], [6, 83], [10, 81], [12, 79]], [[0, 76], [6, 74], [8, 71]], [[0, 76], [3, 79], [6, 84], [10, 83], [12, 79]], [[0, 81], [6, 78], [8, 74], [12, 78]], [[0, 76], [3, 79], [6, 83], [10, 86], [12, 83]], [[0, 88], [6, 86], [8, 83]], [[0, 84], [6, 81], [8, 76], [12, 81]], [[0, 83], [6, 81], [8, 78], [12, 75]],
  [[0, 84], [8, 83], [12, 79]], [[0, 81], [8, 78], [12, 81]], [[0, 83], [6, 86], [8, 88]], [[0, 86], [8, 83], [12, 79]], [[0, 81], [6, 84], [8, 88], [12, 86]], [[0, 84], [6, 83], [8, 79]], [[0, 78], [4, 81], [8, 83], [12, 87]], [[0, 87], [8, 83]]];
const GLORY = [[38, 57, 62, 66], [45, 57, 61, 64], [35, 59, 62, 66], [43, 55, 59, 62], [38, 57, 62, 66], [40, 55, 59, 64], [43, 59, 62, 67], [45, 57, 61, 64]], DUSK = [[38, 57, 62, 65], [34, 58, 62, 65], [31, 55, 58, 62], [33, 57, 61, 64], [38, 57, 62, 65], [36, 55, 60, 64], [34, 58, 62, 65], [33, 57, 61, 64]];
const ANTHEM = [[[0, 78], [6, 76], [8, 74]], [[0, 76], [8, 73], [12, 69]], [[0, 74], [6, 76], [8, 78]], [[0, 79], [8, 78], [12, 76]], [[0, 81], [6, 79], [8, 78]], [[0, 79], [6, 78], [8, 76]], [[0, 74], [4, 76], [8, 78], [12, 79]], [[0, 76]]], SIGH = [[], [[0, 74], [8, 70]], [], [[0, 73], [8, 69]], [], [[0, 72], [8, 67]], [], [[0, 69]]];
/** The home theme in its parts, eight bars each: a hook, its answer that climbs, and a breather before it comes back bigger. */
const HOOK = [EM, C, G, D, EM, C, AM, B7], RISE = [C, D, EM, G, C, D, EM, EM], REST = [AM, EM, C, G, AM, EM, D, B7];
const HOOK_TUNE: Line[] = [[[0, 76], [3, 79], [6, 83], [10, 81], [12, 79]], [[0, 76], [3, 79], [6, 84], [10, 83], [12, 79]], [[0, 74], [3, 79], [6, 83], [10, 81], [12, 83]], [[0, 81], [6, 78], [8, 74], [12, 78]], [[0, 76], [3, 79], [6, 83], [10, 81], [12, 83]], [[0, 88], [6, 86], [8, 84], [12, 83]], [[0, 81], [3, 84], [6, 88], [10, 86], [12, 84]], [[0, 83], [6, 81], [8, 78], [12, 75]]];
const RISE_TUNE: Line[] = [[[0, 84], [6, 83], [8, 79], [14, 81]], [[0, 81], [6, 78], [8, 81], [14, 83]], [[0, 83], [6, 81], [8, 79], [12, 76]], [[2, 79], [4, 81], [6, 83], [8, 86]], [[0, 84], [6, 86], [8, 88], [14, 86]], [[0, 86], [6, 84], [8, 81], [14, 84]], [[0, 83], [3, 86], [6, 88], [10, 91], [12, 88]], [[0, 88], [8, 83], [12, 86]]];
const REST_TUNE: Line[] = [[[4, 76], [8, 72]], [[4, 71], [8, 67]], [[4, 76], [8, 79]], [[4, 74]], [[4, 76], [8, 81]], [[4, 79], [8, 83]], [[0, 81], [4, 78], [8, 81], [12, 86]], [[0, 87], [8, 83]]];
/** [chords, tune, how much is playing: 0 breather, 1 groove, 2 tune, 3 everything]. The first round starts with the groove alone. */
const SONG: [number[][], Line[], number][] = [[HOOK, [], 1], [HOOK, HOOK_TUNE, 2], [RISE, RISE_TUNE, 2], [REST, REST_TUNE, 0], [HOOK, HOOK_TUNE, 3], [RISE, RISE_TUNE, 3]];
/** All moods count the same steps, so this many fit every one of them. */
const ROUND = 48 * 16;
const HARP = [0, 2, 3, 2, 1, 3, 2, 1, 0, 3, 2, 3, 1, 2, 3, 1];
/** Which notes of the chord the strings saw through, sixteen to a bar. */
const SAW = [0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 2, 3, 2, 1, 0];
const TAIKO = [1, 0, 0, 0.55, 0, 0, 0.8, 0, 0, 0, 0.7, 0, 1, 0, 0.5, 0.6];
const TEMPO: Record<Mood, number> = { off: 84, menu: 114, versus: 128, battle: 128, fast: 146, glory: 92, dusk: 66 };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Music {
  private readonly out: GainNode; private readonly wet: GainNode; private readonly layers: Record<Layer, GainNode>;
  private mood: Mood = 'off'; private timer = 0; private next = 0; private step = 0; private hot = 0.3;
  constructor(private readonly c: AudioContext, dest: AudioNode, private readonly noise: AudioBuffer) {
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    // The echo of a very large cave.
    const len = Math.round(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let low = 0; for (let i = 0; i < len; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * Math.pow(1 - i / len, 2.6); } }
    const room = c.createConvolver(); room.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = 0.5; this.wet.connect(room); room.connect(this.out);
    const layer = (send: number) => { const g = c.createGain(), s = c.createGain(); g.gain.value = 0; s.gain.value = send; g.connect(this.out); g.connect(s); s.connect(this.wet); return g; };
    this.layers = { pad: layer(0.7), harp: layer(0.8), bass: layer(0.1), drums: layer(0.25), lead: layer(0.7), strings: layer(0.35), brass: layer(0.6), choir: layer(0.9) };
  }
  get playing(): Mood { return this.mood; }
  set(mood: Mood): void {
    if (mood === this.mood) return; const t = this.c.currentTime, was = this.mood; this.mood = mood;
    this.balance(mood === 'versus' ? 0.12 : 0.5); this.out.gain.setTargetAtTime(mood === 'off' ? 0 : mood === 'menu' ? 1.15 : mood === 'glory' || mood === 'dusk' ? 1 : 0.86, t, mood === 'off' ? 0.35 : 0.8);
    if (mood === 'off') { window.clearInterval(this.timer); this.timer = 0; return; }
    if (was === 'off') { this.step = 0; this.next = t + 0.12; this.timer = window.setInterval(() => this.ahead(), 60); }
  }
  /** How close the fight is, 0..1. */
  heat(v: number): void { v = Math.max(0, Math.min(1, v)); if (Math.abs(v - this.hot) < 0.04) return; this.hot = v; this.balance(1.2); }
  private balance(ease: number): void {
    const v = this.hot, t = this.c.currentTime, mix: Record<Mood, number[]> = { // pad, harp, bass, drums, lead, strings, brass, choir
      off: [0, 0, 0, 0, 0, 0, 0, 0], menu: [0.9, 0.9, 0.8, 0.85, 0.95, 0.8, 0.6, 0], versus: [0.3, 0, 0.7, 1, 0, 0.7, 0.9, 0.7],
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
  /** After a battle: a warm, proud walk in D major for a win, a quiet one in D minor otherwise. */
  private after(t: number, n: number, proud: boolean): void {
    const bar = Math.floor(n / 16), s = n % 16, ch = (proud ? GLORY : DUSK)[bar % 8], sec = 60 / TEMPO[this.mood], { pad, harp, bass, drums, lead, brass } = this.layers;
    if (s === 0) { for (const [i, m] of ch.slice(1).entries()) for (const c of [-6, 6]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, c / 1200), t, sec * 4.7, 0.03, sec * (0.5 + i * 0.2), proud ? 1100 : 600); this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.6, 0.15, 0.3); }
    if (s % (proud ? 2 : 4) === 0) { const m = ch[1 + [0, 1, 2, 1, 2, 0, 1, 2][(s / 2) % 8]] + 12 + (proud && s >= 8 ? 12 : 0); this.tone(harp, 'triangle', hz(m), t, 1.2, s % 8 ? 0.05 : 0.075, 0.004); this.tone(harp, 'sine', hz(m) * 2, t, 0.7, 0.018, 0.003); }
    if (proud) { if (s === 0 || s === 6 || s === 8) this.tone(bass, 'triangle', hz(ch[0] + (s === 6 ? 7 : 0)), t, sec * 1.4, 0.2, 0.01, 500); if (s === 0 || s === 10) this.tone(drums, 'sine', 84, t, 0.45, 0.32, 0.004, 0, 0.6); if (s % 4 === 2) this.hit(t, 'highpass', 7200, 0.05, 0.05); if (s === 0 && bar % 2 === 0) for (const m of [ch[0] + 12, ch[1], ch[3]]) this.tone(brass, 'sawtooth', hz(m), t, sec * 3.4, 0.045, 0.16, 760); }
    if (proud || bar % 2) for (const [at, m] of (proud ? ANTHEM : SIGH)[bar % 8]) if (at === s) { this.tone(lead, 'triangle', hz(m), t, sec * 2, 0.085, 0.03); this.tone(lead, 'sawtooth', hz(m), t, sec * 1.8, 0.022, 0.06, 1500); }
  }
  /** The home screen: a bouncing bass and bright chords on the off-beat, a tune to hum, hands clapping. */
  private home(t: number, n: number): void {
    const bar = Math.floor(n / 16), s = n % 16, [chords, tune, all] = SONG[Math.floor(bar / 8) % SONG.length], b = bar % 8, ch = chords[b], sec = 60 / TEMPO.menu, { pad, harp, bass, drums, lead, strings, brass } = this.layers, low = ch[0] < 38 ? ch[0] + 12 : ch[0], turn = b === 7;
    if (s === 0) for (const [i, m] of ch.slice(1).entries()) for (const c of [-7, 7]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, c / 1200), t, sec * 4.5, all ? 0.017 : 0.028, sec * (0.3 + i * 0.2), all ? 900 : 1300);
    // Short bright chords between the beats: this is what makes a foot tap.
    if (all && (s === 3 || s === 6 || s === 11 || s === 14)) for (const m of ch.slice(1)) this.tone(strings, 'sawtooth', hz(m + 12), t, sec * 0.34, s === 6 || s === 14 ? 0.03 : 0.022, 0.005, all === 3 ? 3400 : 2500);
    // The plucked run never plays the same bar twice in a row.
    if (s % 2 === 0 || (all === 3 && s % 4 === 3)) { const k = [0, 1, 2, 1, 3, 2, 1, 2][(s / 2 + (b % 3) * 2) & 7], m = (k === 3 ? ch[1] + 12 : ch[1 + k]) + 12; this.tone(harp, 'triangle', hz(m), t, 0.55, s % 8 ? 0.05 : 0.08, 0.003); this.tone(harp, 'sine', hz(m) * 3, t, 0.12, 0.016, 0.002); }
    const walk = all ? [1, 0, 0, 2, 0, 0, 1, 0, 3, 0, 1, 0, 0, 2, 4, 0][s] : s === 0 ? 1 : 0;
    if (walk) { const f = hz(low + [0, 0, 12, 7, 10][walk] - 12); this.tone(bass, 'sawtooth', f, t, all ? sec * 0.42 : sec * 3, 0.2, 0.006, 520); this.tone(bass, 'sine', f, t, all ? sec * 0.5 : sec * 3.4, 0.26, 0.008); }
    if (all) {
      if (s % 4 === 0 && !(turn && s === 12)) { this.tone(drums, 'sine', 128, t, 0.24, 0.5, 0.002, 0, 0.36); this.hit(t, 'lowpass', 900, 0.03, 0.16); }
      if (s === 4 || s === 12) { this.hit(t, 'bandpass', 1750, 0.11, 0.26); this.hit(t + 0.012, 'bandpass', 2300, 0.09, 0.18); }
      this.hit(t, 'highpass', 8200, s % 4 === 2 ? 0.075 : 0.03, s % 4 === 2 ? 0.1 : all > 1 || s % 2 === 0 ? 0.04 : 0.0005);
      if (turn && s > 9) this.tone(drums, 'triangle', 300 - (s - 10) * 26, t, 0.14, 0.2, 0.002, 0, 0.6);
    } else { if (s % 4 === 2) this.hit(t, 'highpass', 8200, 0.05, 0.05); if (b > 5) this.hit(t, 'bandpass', 1500 + s * 45, 0.06, 0.03 + ((b - 6) * 16 + s) * 0.0045); }
    if (b === 0 && s === 0 && all > 1) this.hit(t, 'highpass', 4800, 1.4, 0.13);
    if (all === 3 && (s === 0 || (s === 6 && b % 2))) for (const m of [ch[0] + 12, ch[1], ch[3]]) this.tone(brass, 'sawtooth', hz(m), t, sec * (s ? 0.5 : 1.3), 0.05, 0.02, 1500);
    for (const [at, m] of tune[b] ?? []) if (at === s) {
      this.tone(lead, 'triangle', hz(m), t, sec * (all ? 1.1 : 1.9), 0.13, 0.008); this.tone(lead, 'square', hz(m), t, sec * 0.8, 0.022, 0.01, 2600); this.tone(lead, 'sine', hz(m) * 4, t, 0.08, 0.02, 0.002);
      if (all === 3) this.tone(lead, 'triangle', hz(m - 12), t, sec, 0.07, 0.01);
    }
  }
  private note(t: number, n: number): void {
    if (this.mood === 'menu') { this.home(t, n); return; }
    if (this.mood === 'glory' || this.mood === 'dusk') { this.after(t, n, this.mood === 'glory'); return; }
    const bar = Math.floor(n / 16), s = n % 16, ch = CHORDS[bar % 16], half = bar % 32 >= 16, { pad, harp, bass, drums, lead, strings, brass, choir } = this.layers, fast = this.mood === 'fast', v = this.hot, sec = 60 / TEMPO[this.mood], spare = Math.random();
    if (s === 0) for (const [i, m] of ch.slice(1).entries()) for (const cents of [-6, 6]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, cents / 1200), t, sec * 4.6, 0.028, sec * (0.8 + i * 0.3), 620);
    if (s === 0) this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.6, 0.15, 0.5);
    // The harp leaves a few notes out, never the same ones.
    if (spare > 0.25) { const m = ch[1 + (HARP[s] % 3)] + (HARP[s] === 3 ? 12 : 0) + (half && s > 11 ? 12 : 0); this.tone(harp, 'triangle', hz(m), t, 0.9, s % 4 ? 0.05 : 0.08, 0.004); this.tone(harp, 'sine', hz(m + 12), t, 0.5, 0.02, 0.003); }
    {
      if (s % 4 !== 1 && (s % 2 === 0 || this.mood === 'fast')) this.tone(bass, 'sawtooth', hz(ch[0] + (s === 14 ? 7 : s === 6 ? 12 : 0)), t, sec * 0.42, s % 8 ? 0.13 : 0.18, 0.006, fast ? 620 : 420);
      this.war(t, bar, s, ch, sec, fast, v, strings, brass, choir, drums);
      if (s % 4 === 0 || s === 10) { this.tone(drums, 'sine', 118, t, 0.32, s ? 0.34 : 0.5, 0.003, 0, 0.36); this.hit(t, 'lowpass', 420, 0.08, 0.2); }
      if (s === 4 || s === 12) { this.hit(t, 'bandpass', 1500, 0.16, 0.26); this.tone(drums, 'triangle', 205, t, 0.13, 0.18, 0.002, 0, 0.6); }
      if (s % 2 === 0 || this.mood === 'fast') this.hit(t, 'highpass', 7600, 0.04, s % 4 ? 0.045 : 0.08);
      if (bar % 4 === 3 && s > 11) this.tone(drums, 'sine', 230 - (s - 12) * 34, t, 0.2, 0.3, 0.003, 0, 0.5); // a fill leads into the next four bars
      if (bar % 8 === 0 && s === 0) this.hit(t, 'highpass', 4200, 1.3, 0.1);
    }
    if (half || this.mood === 'fast') for (const [at, m] of TUNE[bar % 16]) if (at === s) { this.tone(lead, 'square', hz(m), t, sec * 1.5, 0.034, 0.03, 1500); this.tone(lead, 'triangle', hz(m - 12), t, sec * 1.4, 0.05, 0.03); }
  }
  /** The orchestra of a battle: sawing strings, low horns, a choir without words, and big drums. */
  private war(t: number, bar: number, s: number, ch: number[], sec: number, fast: boolean, v: number, strings: GainNode, brass: GainNode, choir: GainNode, drums: GainNode): void {
    const n = [ch[1], ch[2], ch[3], ch[1] + 12][SAW[s]], loud = s % 4 === 0 ? 1 : 0.62;
    if (s % 2 === 0 || fast || v > 0.45) for (const c of [-7, 7]) this.tone(strings, 'sawtooth', hz(n - 12) * Math.pow(2, c / 1200), t, sec * 0.27, 0.05 * loud, 0.008, 1500 + v * 1300 + (s % 4 ? 0 : 700));
    if (fast && s % 2 === 0) this.tone(strings, 'sawtooth', hz(n), t, sec * 0.3, 0.026 * loud, 0.01, 3000);
    // Horns: a long call every second bar, short stabs when it gets hot.
    if (s === 0 && bar % 2 === 0) for (const [m, g] of [[ch[0] + 12, 0.085], [ch[1], 0.06], [ch[2], 0.045]]) { this.tone(brass, 'sawtooth', hz(m), t, sec * 2.6, g, 0.09, 640, 1); this.tone(brass, 'sawtooth', hz(m) * 1.004, t, sec * 2.6, g * 0.8, 0.12, 900, 1); }
    if ((v > 0.55 || fast) && (s === 6 || s === 12) && bar % 2) for (const m of [ch[0] + 12, ch[1], ch[3]]) this.tone(brass, 'sawtooth', hz(m), t, sec * 0.5, 0.055, 0.015, 1300);
    if (s === 0) for (const m of [ch[1], ch[2], ch[3]]) { const c = this.c, o = c.createOscillator(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), d = c.createGain(), len = sec * 4.2; o.type = 'sawtooth'; o.frequency.value = hz(m); w.frequency.value = 5.2; d.gain.value = hz(m) * 0.006; w.connect(d); d.connect(o.frequency); a.type = b.type = 'bandpass'; a.frequency.value = 620; a.Q.value = 5; b.frequency.value = 1150; b.Q.value = 7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + sec * 0.9); g.gain.linearRampToValueAtTime(0, t + len); o.connect(a); o.connect(b); a.connect(g); b.connect(g); g.connect(choir); o.start(t); w.start(t); o.stop(t + len + 0.05); w.stop(t + len + 0.05); }
    // War drums, with a roll at the end of every fourth bar.
    const k = bar % 4 === 3 && s >= 8 ? 0.45 + (s - 8) * 0.07 : TAIKO[s] * (v > 0.3 || fast || s % 6 === 0 ? 1 : 0.5); if (k) { this.tone(drums, 'sine', 92 + (s % 3) * 9, t, 0.42, 0.4 * k, 0.003, 0, 0.5); this.hit(t, 'lowpass', 260 + 160 * k, 0.15, 0.34 * k); }
    if (fast && s % 2) this.hit(t, 'bandpass', 2300, 0.05, 0.09);
    if (bar % 4 === 0 && s === 0) { this.hit(t, 'highpass', 5200, 1.7, 0.16); this.tone(drums, 'sine', 62, t, 0.9, 0.5, 0.003, 0, 0.6); }
  }
}
