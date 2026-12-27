/** Which music plays: the quiet tune of the menus, the drums before a battle, the battle, its last seconds, the warm or quiet time after it, or silence. */
export type Mood = 'off' | 'menu' | 'versus' | 'battle' | 'fast' | 'glory' | 'dusk';
type Layer = 'pad' | 'harp' | 'bass' | 'drums' | 'lead' | 'strings' | 'brass' | 'choir';

/**
 * The music of the game, played live by the browser instead of from a file, so it never has a seam and costs no download.
 * There are two songs that have nothing in common but the orchestra. HOME is a slow, swaying tune in G major: a harp, a flute,
 * warm strings, a soft hand drum. BATTLE is a fast heroic one in E minor: short strings, drums, horns; the closer the fight
 * ('heat', 0..1), the more of it plays. Each song has a line of its own to the speaker. Going from one to the other fades the
 * old one out before the new one comes in, and moving between menus changes nothing at all.
 */
/** Melody notes: [step in the bar, note, length in steps]. Chords: the bass note, then three voices. */
type Line = [number, number, number][];
type Chord = [number, number, number, number];
const GLORY = [[38, 57, 62, 66], [45, 57, 61, 64], [35, 59, 62, 66], [43, 55, 59, 62], [38, 57, 62, 66], [40, 55, 59, 64], [43, 59, 62, 67], [45, 57, 61, 64]], DUSK = [[38, 57, 62, 65], [34, 58, 62, 65], [31, 55, 58, 62], [33, 57, 61, 64], [38, 57, 62, 65], [36, 55, 60, 64], [34, 58, 62, 65], [33, 57, 61, 64]];
const ANTHEM = [[[0, 78], [6, 76], [8, 74]], [[0, 76], [8, 73], [12, 69]], [[0, 74], [6, 76], [8, 78]], [[0, 79], [8, 78], [12, 76]], [[0, 81], [6, 79], [8, 78]], [[0, 79], [6, 78], [8, 76]], [[0, 74], [4, 76], [8, 78], [12, 79]], [[0, 76]]], SIGH = [[], [[0, 74], [8, 70]], [], [[0, 73], [8, 69]], [], [[0, 72], [8, 67]], [], [[0, 69]]];

// ---- home: 6/8, twelve steps to a bar, two seconds each
const G: Chord = [43, 59, 62, 67], D: Chord = [42, 57, 62, 66], EM: Chord = [40, 59, 64, 67], C: Chord = [36, 60, 64, 67], AM: Chord = [45, 60, 64, 69], BM: Chord = [47, 59, 62, 66], DD: Chord = [38, 57, 62, 66], FF: Chord = [41, 57, 60, 67], CC: Chord = [48, 60, 64, 71];
const WAY = [G, D, EM, C, G, AM, CC, DD], WAY2 = [G, D, EM, C, G, AM, DD, G], HILLS = [EM, BM, C, G, AM, EM, CC, DD], REST = [CC, G, FF, C, AM, BM, C, DD];
const STROLL: Line[] = [[[0, 74, 4], [4, 79, 2], [6, 83, 4], [10, 81, 2]], [[0, 81, 6], [6, 78, 4], [10, 74, 2]], [[0, 76, 4], [4, 79, 2], [6, 83, 4], [10, 79, 2]], [[0, 79, 6], [6, 76, 5]], [[0, 74, 4], [4, 79, 2], [6, 83, 4], [10, 86, 2]], [[0, 84, 4], [4, 83, 2], [6, 81, 6]], [[0, 79, 4], [4, 81, 2], [6, 83, 2], [8, 81, 2], [10, 79, 2]], [[0, 81, 10]]];
const STROLL2: Line[] = [...STROLL.slice(0, 6), [[0, 78, 4], [4, 79, 2], [6, 81, 4], [10, 78, 2]], [[0, 79, 11]]];
const VIEW: Line[] = [[[0, 83, 6], [6, 88, 6]], [[0, 86, 4], [4, 83, 2], [6, 78, 6]], [[0, 79, 4], [4, 81, 2], [6, 83, 4], [10, 84, 2]], [[0, 83, 10]], [[0, 84, 6], [6, 88, 6]], [[0, 86, 4], [4, 83, 2], [6, 79, 6]], [[0, 76, 4], [4, 79, 2], [6, 84, 6]], [[0, 81, 6], [6, 78, 5]]];
const DROPS: Line[] = [[[0, 91, 6]], [[4, 86, 4], [8, 83, 4]], [[0, 88, 6]], [[4, 84, 4], [8, 79, 4]], [[0, 88, 6]], [[4, 90, 4], [8, 86, 4]], [[0, 91, 4], [6, 88, 6]], [[0, 86, 10]]];
/** [chords, tune, who plays it, how full it is 0..3]. Eight parts of eight bars, a little over two minutes. */
const HOME: [Chord[], Line[], 'bells' | 'flute' | 'strings' | 'horn' | 'both', number][] = [[REST, DROPS, 'bells', 0], [WAY, STROLL, 'flute', 0], [WAY2, STROLL2, 'flute', 1], [HILLS, VIEW, 'strings', 2], [REST, DROPS, 'bells', 1], [WAY, STROLL, 'horn', 2], [HILLS, VIEW, 'both', 3], [WAY2, STROLL2, 'both', 2]];
/** The harp, one note for every eighth: [voice of the chord, octaves up]. Two shapes take turns. */
const HARP: [number, number][][] = [[[1, 0], [2, 0], [3, 0], [1, 1], [3, 0], [2, 0]], [[1, 0], [3, 0], [2, 1], [3, 0], [1, 1], [2, 0]]];

// ---- battle: 4/4, sixteen steps to a bar
const Em: Chord = [40, 59, 64, 67], Cm: Chord = [36, 60, 64, 67], Gm: Chord = [43, 59, 62, 67], Dm: Chord = [38, 57, 62, 66], Am: Chord = [45, 60, 64, 69];
const CHARGE = [Em, Cm, Gm, Dm, Em, Cm, Am, Dm], RISE = [Cm, Dm, Em, Gm, Cm, Dm, Am, Dm], SCOUT = [Em, Em, Cm, Cm, Am, Am, Dm, Dm];
const HERO: Line[] = [[[0, 64, 6], [6, 67, 2], [8, 71, 7]], [[0, 72, 4], [4, 71, 2], [6, 67, 9]], [[0, 62, 4], [4, 67, 4], [8, 71, 4], [12, 74, 4]], [[0, 74, 6], [6, 72, 2], [8, 69, 7]], [[0, 71, 6], [6, 74, 2], [8, 76, 7]], [[0, 76, 4], [4, 74, 2], [6, 72, 6], [12, 74, 4]], [[0, 72, 6], [6, 71, 2], [8, 69, 7]], [[0, 69, 4], [4, 71, 4], [8, 74, 7]]];
const FLAG: Line[] = [[[0, 76, 8], [8, 79, 8]], [[0, 78, 6], [6, 76, 2], [8, 74, 8]], [[0, 79, 8], [8, 83, 8]], [[0, 83, 6], [6, 81, 2], [8, 79, 8]], [[0, 76, 4], [4, 79, 4], [8, 84, 8]], [[0, 83, 4], [4, 81, 4], [8, 78, 8]], [[0, 81, 6], [6, 79, 2], [8, 76, 8]], [[0, 78, 12]]];
/** [chords, tune, how full it is 0..2]. The quiet parts let a long battle breathe. */
const BATTLE: [Chord[], Line[], number][] = [[SCOUT, [], 0], [CHARGE, HERO, 1], [CHARGE, HERO, 2], [RISE, FLAG, 1], [SCOUT, [], 0], [CHARGE, HERO, 1], [RISE, FLAG, 2], [CHARGE, HERO, 2]];
/** The short strings lean on 3 + 3 + 2: [voice of the chord, strength], 0 strength is a rest. */
const DRIVE: [number, number][] = [[1, 1], [1, 0.4], [2, 0.5], [3, 0.95], [1, 0.4], [2, 0.5], [3, 0.9], [2, 0.45], [1, 1], [1, 0.4], [2, 0.5], [3, 0.95], [1, 0.4], [2, 0.5], [3, 0.85], [2, 0.6]];
const TAIKO = [1, 0, 0, 0.55, 0, 0, 0.7, 0, 0, 0, 0.6, 0, 0.8, 0, 0, 0], TOMS = [0, 0, 0, 0, 0, 0, 0, 0.4, 0, 0, 0, 0.45, 0, 0, 0.6, 0.5];

type Song = 'home' | 'battle' | 'after';
const SONG: Record<Exclude<Mood, 'off'>, Song> = { menu: 'home', versus: 'battle', battle: 'battle', fast: 'battle', glory: 'after', dusk: 'after' };
/** Length of one step in seconds. */
const STEP: Record<Mood, number> = { off: 1, menu: 1 / 6, versus: 15 / 124, battle: 15 / 124, fast: 15 / 136, glory: 15 / 92, dusk: 15 / 66 };
/** Steps until a song begins again, right on the beat. */
const ROUND: Record<Song, number> = { home: HOME.length * 8 * 12, battle: BATTLE.length * 8 * 16, after: 8 * 16 };
/** How long the old song takes to leave, and when the next one begins. By then the old one is down to a few hundredths. */
const LEAVE = 0.9, GAP = 0.75;
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

type Hit = 'taiko' | 'tom' | 'boom' | 'snare' | 'rim' | 'iron' | 'swell';
/** Drums are worked out once, sample by sample, and then only played back: a big skin with several tones, the slap of the stick, the room. */
function drums(c: AudioContext, sec: number, at: (t: number, n: () => number) => number): AudioBuffer {
  const r = c.sampleRate, b = c.createBuffer(2, Math.ceil(r * sec), r); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let seed = 7 + k * 91; const n = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; }; for (let i = 0; i < d.length; i++) d[i] = at(i / r, n) * Math.min(1, (d.length - i) / (r * 0.02)); } return b;
}
/** A skin that starts tight and falls to its own tone. */
const skin = (t: number, f: number, fall: number, long: number) => { const p = 2 * Math.PI * (f * t + (f * fall * (1 - Math.exp(-t * 26))) / 26), e = Math.exp(-t / long); return Math.sin(p) * e + Math.sin(p * 1.59 + 0.4) * 0.42 * Math.exp(-t / (long * 0.45)) + Math.sin(p * 2.14 + 1) * 0.24 * Math.exp(-t / (long * 0.3)); };

interface Deck { out: GainNode; send: GainNode; layers: Record<Layer, GainNode>; step: number }
export class Music {
  private readonly kit: Record<Hit, AudioBuffer>; private readonly bows = new Map<number, AudioBuffer>(); private readonly harps = new Map<number, AudioBuffer>();
  private readonly out: GainNode; private readonly deck: Record<Song, Deck>; private now!: Record<Layer, GainNode>;
  private mood: Mood = 'off'; private song: Song | null = null; private timer = 0; private next = 0; private hot = 0.3;
  constructor(private readonly c: AudioContext, dest: AudioNode, private readonly noise: AudioBuffer) {
    this.out = c.createGain();
    const low = c.createBiquadFilter(), high = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 120; low.gain.value = -4; high.type = 'highshelf'; high.frequency.value = 1800; high.gain.value = 3; this.out.connect(low); low.connect(high); high.connect(dest);
    let last = 0, mid = 0; const dull = (n: number, k: number) => (last += (n - last) * k), dull2 = (n: number, k: number) => (mid += (n - mid) * k);
    this.kit = {
      taiko: drums(c, 1.1, (t, n) => Math.tanh((skin(t, 62, 1.5, 0.34) * 1.1 + dull(n(), 0.16) * 1.6 * Math.exp(-t * 34)) * 1.5) * 0.75), tom: drums(c, 0.6, (t, n) => Math.tanh((skin(t, 104, 1.1, 0.17) + dull(n(), 0.3) * 1.1 * Math.exp(-t * 48)) * 1.4) * 0.6),
      boom: drums(c, 2.4, (t, n) => Math.tanh((skin(t, 38, 1.9, 0.8) * 1.2 + dull(n(), 0.05) * 4 * Math.exp(-t * 7)) * 1.5) * 0.8), snare: drums(c, 0.32, (t, n) => 1.7 * (Math.sin(t * 1180) * 0.5 * Math.exp(-t * 34) + (n() - dull2(n(), 0.4)) * 0.62 * Math.exp(-t * 19)) * 0.7),
      rim: drums(c, 0.12, (t, n) => (Math.sin(t * 5200) * 0.5 + Math.sin(t * 9100) * 0.3 + n() * 0.3) * Math.exp(-t * 62)), iron: drums(c, 1.5, (t, n) => ([1, 1.48, 2.31, 3.12, 4.42].reduce((a, f, i) => a + Math.sin(t * 2 * Math.PI * 610 * f + i) * Math.exp(-t * (3.2 + i * 1.7)), 0) * 0.17 + n() * 0.3 * Math.exp(-t * 70))),
      swell: drums(c, 2.6, (t, n) => (n() - dull2(n(), 0.55)) * 0.55 * (t < 1.9 ? Math.pow(t / 1.9, 3.2) : Math.exp(-(t - 1.9) * 5))),
    };
    const len = Math.round(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let low = 0; for (let i = 0; i < len; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * Math.pow(1 - i / len, 2.6); } }
    const room = c.createConvolver(); room.buffer = ir; const wet = c.createGain(); wet.gain.value = 0.5; wet.connect(room); room.connect(this.out);
    const make = (): Deck => {
      const out = c.createGain(), send = c.createGain(); out.gain.value = send.gain.value = 0; out.connect(this.out); send.connect(wet);
      const layer = (v: number) => { const g = c.createGain(), s = c.createGain(); g.gain.value = 0; s.gain.value = v; g.connect(out); g.connect(s); s.connect(send); return g; };
      return { out, send, step: 0, layers: { pad: layer(0.7), harp: layer(0.75), bass: layer(0.1), drums: layer(0.25), lead: layer(0.7), strings: layer(0.35), brass: layer(0.6), choir: layer(0.9) } };
    };
    this.deck = { home: make(), battle: make(), after: make() };
  }
  get playing(): Mood { return this.mood; }
  set(mood: Mood): void {
    if (mood === this.mood) return; const t = this.c.currentTime, song = mood === 'off' ? null : SONG[mood], was = this.song; this.mood = mood; this.song = song;
    if (song === was) { this.balance(1); return; }
    const fade = (d: Deck, v: number, at: number, ease: number) => { for (const g of [d.out.gain, d.send.gain]) { g.cancelScheduledValues(t); g.setTargetAtTime(v, at, ease); } };
    // The one that leaves goes all the way down first. What it had already planned rings out inside its own fade.
    if (was) fade(this.deck[was], 0, t, LEAVE / 4);
    if (!song) { window.clearInterval(this.timer); this.timer = 0; return; }
    // Battles start from the top. The tune at home goes on with the part it was in.
    const d = this.deck[song]; d.step = song === 'home' ? Math.ceil(d.step / 96) * 96 % ROUND.home : 0;
    const from = t + (was ? GAP : 0.1); fade(d, song === 'after' ? 1 : 0.8, from, song === 'home' ? 0.7 : 0.12); this.balance(0.05); this.next = from;
    if (!this.timer) this.timer = window.setInterval(() => this.ahead(), 60);
  }
  /** How close the fight is, 0..1. */
  heat(v: number): void { v = Math.max(0, Math.min(1, v)); if (Math.abs(v - this.hot) < 0.04) return; this.hot = v; if (this.song === 'battle') this.balance(1.5); }
  private balance(ease: number): void {
    if (this.mood === 'off') return; const v = this.hot, t = this.c.currentTime, mix: Record<Exclude<Mood, 'off'>, number[]> = { // pad, harp, bass, drums, lead, strings, brass, choir
      menu: [1, 1, 1, 0.8, 1, 1, 0.8, 0.7], versus: [0.5, 0, 0.8, 0.9, 0, 0.7, 0.8, 0.4],
      battle: [0.7, 0.7 - v * 0.3, 0.9, 0.62 + v * 0.23, 0.6 + v * 0.3, 0.6 + v * 0.3, 0.65 + v * 0.3, 0.2 + v * 0.5], fast: [0.6, 0.4, 1, 0.9, 0.95, 0.95, 0.95, 0.7],
      glory: [0.8, 0.95, 0.4, 0.5, 0.9, 0, 0.55, 0.45], dusk: [0.9, 0.6, 0, 0, 0.4, 0, 0, 0.18] };
    const l = this.deck[this.song!].layers; (Object.keys(l) as Layer[]).forEach((k, i) => l[k].gain.setTargetAtTime(mix[this.mood as Exclude<Mood, 'off'>][i], t, ease));
  }
  /** Plans the notes a moment early, so a busy frame can never make the music stumble. */
  private ahead(): void {
    const now = this.c.currentTime; if (this.c.state !== 'running' || !this.song) return; if (this.next < now) this.next = now + 0.05;
    while (this.next < now + 0.32) { const d = this.deck[this.song]; this.note(this.next, d.step); this.next += STEP[this.mood]; d.step = (d.step + 1) % ROUND[this.song]; }
  }
  private note(t: number, n: number): void {
    if (!this.song) return; this.now = this.deck[this.song].layers;
    if (this.song === 'home') this.home(t, n); else if (this.song === 'battle') this.war(t, n); else this.after(t, n, this.mood === 'glory');
  }
  private tone(to: GainNode, type: OscillatorType, f: number, t: number, dur: number, gain: number, attack: number, cut = 0, bend = 1): void {
    const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + dur * 0.6);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); let end: AudioNode = o;
    if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); end = q; } end.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.05);
  }
  private hit(t: number, type: BiquadFilterType, f: number, dur: number, gain: number): void {
    const c = this.c, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur); s.connect(q); q.connect(g); g.connect(this.now.drums); s.start(t, Math.random() * 0.6, dur + 0.05);
  }
  private beat(k: Hit, t: number, gain: number, rate = 1): void { const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.kit[k]; s.playbackRate.value = rate * (0.985 + Math.random() * 0.03); g.gain.value = gain * (0.9 + Math.random() * 0.16); s.connect(g); g.connect(this.now.drums); s.start(t); }
  private bow(m: number, t: number, gain: number): void {
    const c = this.c; let b = this.bows.get(m); if (!b) { const f = hz(m), r = c.sampleRate; b = c.createBuffer(2, Math.round(r * 0.34), r); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k), ph = [0, 0, 0, 0].map((_, i) => (i * 0.27 + k * 0.13) % 1), det = [-9, -3, 4, 10].map((x) => (f * Math.pow(2, (x + k * 2) / 1200)) / r); let y = 0, z = 0; for (let i = 0; i < d.length; i++) { const u = i / r; let v = 0; for (let q = 0; q < 4; q++) { ph[q] = (ph[q] + det[q]) % 1; v += ph[q] * 2 - 1; } const cut = 0.12 + 0.42 * Math.exp(-u * 13); y += (v / 4 + (Math.random() - 0.5) * 0.35 * Math.exp(-u * 60) - y) * cut; z += (y - z) * Math.min(1, cut * 1.6); d[i] = z * Math.min(1, u / 0.007) * Math.exp(-u * 8.5) * Math.min(1, (d.length - i) / 400); } } this.bows.set(m, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = gain * 1.9 * (0.9 + Math.random() * 0.15); s.connect(g); g.connect(this.now.strings); s.start(t);
  }
  /** A plucked string: many overtones that die sooner the higher they are. Each pitch is worked out once. */
  private pluck(m: number, t: number, gain: number): void {
    const c = this.c; let b = this.harps.get(m);
    if (!b) { const f = hz(m), r = 24000, n = Math.round(r * (m < 55 ? 2.2 : 1.7)), d = (b = c.createBuffer(1, n, r)).getChannelData(0); for (let k = 1; k <= 7 && f * k < 9000; k++) { const w = (2 * Math.PI * f * k * (1 + k * k * 0.00006)) / r, a = Math.sin(k * 0.9) / Math.pow(k, 1.35), q = Math.exp(-(1.7 + k * 1.15 + m * 0.012) / r); let e = a; for (let i = 0; i < n; i++) { d[i] += Math.sin(w * i) * e; e *= q; } } for (let i = 0; i < 60; i++) d[i] *= i / 60; for (let i = 1; i <= 800; i++) d[n - i] *= i / 800; this.harps.set(m, b); }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = gain * (0.92 + Math.random() * 0.16); s.connect(g); g.connect(this.now.harp); s.start(t + Math.random() * 0.008);
  }
  /** A small bell. */
  private bell(m: number, t: number, gain: number): void { this.tone(this.now.harp, 'sine', hz(m), t, 1.9, gain, 0.004); this.tone(this.now.harp, 'sine', hz(m) * 4, t, 0.5, gain * 0.22, 0.002); }
  /** A wooden flute: almost a pure tone, a little air, and a vibrato that only comes once the note stands. */
  private flute(m: number, t: number, dur: number, gain: number): void {
    const c = this.c, g = c.createGain(), v = c.createOscillator(), d = c.createGain(), f = hz(m), end = t + dur + 0.14; v.frequency.value = 4.9; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(dur > 0.5 ? 9 : 2, t + Math.min(0.6, dur)); v.connect(d); v.start(t); v.stop(end);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.07); g.gain.linearRampToValueAtTime(gain * 0.82, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, end); g.connect(this.now.lead);
    for (const [type, k, a] of [['sine', 1, 1], ['triangle', 1, 0.35], ['sine', 2, 0.16]] as const) { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.value = f * k; q.gain.value = a; d.connect(o.detune); o.connect(q); q.connect(g); o.start(t); o.stop(end); }
    const s = c.createBufferSource(), b = c.createBiquadFilter(), q = c.createGain(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f * 2; b.Q.value = 1.4; q.gain.value = 0.05; s.connect(b); b.connect(q); q.connect(g); s.start(t, Math.random() * 0.4, Math.min(0.5, dur + 0.1));
  }
  /** Long strings: players slightly apart, swelling into the note. */
  private legato(to: GainNode, m: number, t: number, dur: number, gain: number, cut: number, attack = 0.12): void {
    const c = this.c, q = c.createBiquadFilter(), g = c.createGain(), v = c.createOscillator(), d = c.createGain(), end = t + dur + 0.3; q.type = 'lowpass'; q.frequency.value = cut; q.Q.value = 0.4; v.frequency.value = 5.3; d.gain.value = 6; v.connect(d); v.start(t); v.stop(end);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(attack, dur * 0.5)); g.gain.setValueAtTime(gain, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, end); q.connect(g); g.connect(to);
    for (const x of [-7, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = x; d.connect(o.detune); o.connect(q); o.start(t); o.stop(end); }
  }
  private horn(to: GainNode, m: number, t: number, dur: number, gain: number, open: number): void {
    gain *= 1.45; open *= 1.5; const c = this.c, q = c.createBiquadFilter(), g = c.createGain(), f = hz(m); q.type = 'lowpass'; q.Q.value = 0.7; q.frequency.setValueAtTime(f * 1.4, t); q.frequency.linearRampToValueAtTime(f * open, t + Math.min(0.16, dur * 0.4)); q.frequency.linearRampToValueAtTime(f * open * 0.6, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.045); g.gain.setValueAtTime(gain * 0.86, t + Math.max(0.05, dur * 0.75)); g.gain.linearRampToValueAtTime(0, t + dur + 0.12); q.connect(g); g.connect(to);
    for (const d of [-7, 1, 8]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * Math.pow(2, (d - 35) / 1200), t); o.frequency.exponentialRampToValueAtTime(f * Math.pow(2, d / 1200), t + 0.05); o.connect(q); o.start(t); o.stop(t + dur + 0.16); }
  }
  private sing(notes: number[], t: number, len: number, gain: number, to: GainNode): void {
    gain *= 1.7; const c = this.c, a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(), w = c.createOscillator(), d = c.createGain(); w.frequency.value = 5.1; d.gain.value = 9; w.connect(d); a.type = b.type = 'bandpass'; a.frequency.value = 640; a.Q.value = 4; b.frequency.value = 1120; b.Q.value = 6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + len * 0.24); g.gain.linearRampToValueAtTime(gain * 0.8, t + len * 0.75); g.gain.linearRampToValueAtTime(0, t + len); a.connect(g); b.connect(g); g.connect(to); w.start(t); w.stop(t + len);
    for (const m of notes) for (const x of [-8, 7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = x; d.connect(o.detune); o.connect(a); o.connect(b); o.start(t); o.stop(t + len + 0.02); }
  }
  private after(t: number, n: number, proud: boolean): void {
    const bar = Math.floor(n / 16), s = n % 16, ch = (proud ? GLORY : DUSK)[bar % 8], sec = STEP[this.mood] * 4, { pad, harp, bass, drums, lead, brass } = this.deck.after.layers;
    if (s === 0) { for (const [i, m] of ch.slice(1).entries()) for (const c of [-6, 6]) this.tone(pad, 'sawtooth', hz(m) * Math.pow(2, c / 1200), t, sec * 4.7, 0.03, sec * (0.5 + i * 0.2), proud ? 1100 : 600); this.tone(pad, 'sine', hz(ch[0]), t, sec * 4.6, 0.15, 0.3); }
    if (s % (proud ? 2 : 4) === 0) { const m = ch[1 + [0, 1, 2, 1, 2, 0, 1, 2][(s / 2) % 8]] + 12 + (proud && s >= 8 ? 12 : 0); this.tone(harp, 'triangle', hz(m), t, 1.2, s % 8 ? 0.05 : 0.075, 0.004); this.tone(harp, 'sine', hz(m) * 2, t, 0.7, 0.018, 0.003); }
    if (proud) { if (s === 0 || s === 6 || s === 8) this.tone(bass, 'triangle', hz(ch[0] + (s === 6 ? 7 : 0)), t, sec * 1.4, 0.2, 0.01, 500); if (s === 0 || s === 10) this.tone(drums, 'sine', 84, t, 0.45, 0.32, 0.004, 0, 0.6); if (s % 4 === 2) this.hit(t, 'highpass', 7200, 0.05, 0.05); if (s === 0 && bar % 2 === 0) for (const m of [ch[0] + 12, ch[1], ch[3]]) this.tone(brass, 'sawtooth', hz(m), t, sec * 3.4, 0.045, 0.16, 760); }
    if (proud || bar % 2) for (const [at, m] of (proud ? ANTHEM : SIGH)[bar % 8]) if (at === s) { this.tone(lead, 'triangle', hz(m), t, sec * 2, 0.085, 0.03); this.tone(lead, 'sawtooth', hz(m), t, sec * 1.8, 0.022, 0.06, 1500); }
  }
  /** The home screen: a quiet road through green hills. Nothing in it is in a hurry. */
  private home(t: number, n: number): void {
    const bar = Math.floor(n / 12), s = n % 12, [chords, tune, who, full] = HOME[Math.floor(bar / 8)], b = bar % 8, ch = chords[b], st = STEP.menu, len = st * 12, { pad, bass, strings, brass, choir } = this.now;
    if (s === 0) {
      for (const [i, m] of ch.slice(1).entries()) this.legato(pad, m, t + i * 0.03, len * 0.98, full ? 0.026 : 0.021, full > 1 ? 1300 : 900, 0.7);
      this.legato(bass, ch[0] < 40 ? ch[0] + 12 : ch[0], t, len * 0.96, 0.05, 420, 0.4); if (full > 1 && b % 2 === 0) this.sing(ch.slice(1), t, len * 2, 0.05, choir);
    }
    if (s % 2 === 0) { const [v, up] = HARP[b % 2][s / 2]; this.pluck(ch[v] + up * 12, t, s ? 0.1 + (s === 6 ? 0.03 : 0) : 0.13); } if (s === 0) this.pluck(ch[0] < 40 ? ch[0] + 12 : ch[0], t, 0.2); if (full && s === 6) this.pluck(ch[1] - 12, t, 0.11);
    // A hand drum and a shaker, so soft that they are felt more than heard.
    if (full) { if (s === 0) this.beat('tom', t, 0.3, 0.72); if (s === 6) this.beat('tom', t, 0.18, 0.95); if (s === 10 && b % 2) this.beat('tom', t, 0.12, 1.12); if (full > 1 && s % 2 === 0) this.hit(t, 'highpass', 6500, 0.05, s % 6 ? 0.012 : 0.022); }
    if (b === 7 && s === 6 && full > 1) for (let i = 0; i < 6; i++) this.pluck(ch[1 + (i % 3)] + 12 + 12 * Math.floor(i / 3), t + i * st, 0.07 + i * 0.006);
    for (const [at, m, l] of tune[b]) if (at === s) {
      const dur = l * st * 0.96; if (who === 'bells') { this.bell(m, t, 0.05); if (full) this.pluck(m - 12, t, 0.08); }
      if (who === 'flute' || who === 'both') this.flute(m, t, dur, 0.085); if (who === 'strings' || who === 'both') this.legato(strings, m - 12, t, dur, who === 'both' ? 0.035 : 0.05, 2100, 0.16); if (who === 'horn') this.horn(brass, m - 12, t, dur, 0.055, 2.2);
    }
  }
  /** A battle: banners up and forward. Lively and proud, with room to think between the big parts. */
  private war(t: number, n: number): void {
    const bar = Math.floor(n / 16), s = n % 16, [chords, tune, was] = BATTLE[Math.floor(bar / 8)], b = bar % 8, ch = chords[b], fast = this.mood === 'fast', v = fast ? 1 : this.hot, full = fast ? 2 : was, st = STEP[this.mood], { pad, bass, lead, brass, choir } = this.now, low = ch[0] < 40 ? ch[0] + 12 : ch[0];
    if (s === 0) { for (const m of ch.slice(1)) this.legato(pad, m, t, st * 15.5, 0.024, full ? 1200 : 800, 0.3); if (full === 2 && b % 2 === 0) this.sing(ch.slice(1), t, st * 30, 0.1, choir); }
    if (s === 0 || s === 6 || s === 12 || (full && s === 10)) this.tone(bass, 'sawtooth', hz(s === 12 ? low + 7 : low), t, st * (s === 0 ? 5 : 3), s ? 0.13 : 0.17, 0.008, 460);
    const [w, k] = DRIVE[s]; if (full || b > 1 || s % 2 === 0) { this.bow(ch[w] - 12, t, k * (full ? 0.5 : 0.34)); if (full === 2 || v > 0.6) this.bow(ch[w], t, k * 0.2); }
    if (!full && s % 4 === 0) this.pluck(ch[1 + ((s / 4) % 3)] + 12, t, 0.13);
    // Drums: a strong step with air in it. They fill in when a new part is about to begin.
    const roll = b === 7 && s >= 10; if (TAIKO[s] && !roll) this.beat('taiko', t, TAIKO[s] * (full ? 0.72 : 0.5)); if (TOMS[s] && !roll && (full || b % 2)) this.beat('tom', t, TOMS[s] * (0.3 + v * 0.25), s % 2 ? 1 : 0.86); if (roll) this.beat('tom', t, 0.3 + (s - 10) * 0.06, 0.85 + (s - 10) * 0.05);
    if (full && (s === 4 || s === 12)) this.beat('snare', t, 0.2 + v * 0.1); if ((full === 2 || v > 0.6) && s % 2 === 0) this.hit(t, 'highpass', 7000, 0.04, s % 4 ? 0.03 : 0.05); if (s === 0 && b === 0) this.beat('boom', t, full ? 0.7 : 0.5); if (b === 7 && s === 0) this.beat('swell', t + Math.max(0, st * 16 - 1.9), 0.32);
    if (full === 2 && s === 0) for (const m of [low, ch[1] - 12]) this.horn(brass, m, t, st * 5, 0.045, 3);
    for (const [at, m, l] of tune[b] ?? []) if (at === s) {
      const dur = l * st * 0.94; if (chords === RISE) { this.legato(lead, m, t, dur, 0.055, 2600, 0.06); this.horn(brass, m - 12, t, dur, full === 2 ? 0.075 : 0.05, 3.2); }
      else { this.horn(brass, m, t, dur, 0.085, 3 + v * 0.8); if (full === 2) this.legato(lead, m + 12, t, dur, 0.035, 2600, 0.06); }
    }
  }
}
