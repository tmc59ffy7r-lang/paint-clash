export type Ending = 'win' | 'lose' | 'draw';
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
/** Seconds until the last chord has faded enough for calm music to follow. */
export const FANFARE_LENGTH: Record<Ending, number> = { win: 9.2, lose: 6.6, draw: 3.4 };

/** [beat, length in beats, notes from top to bottom] */
type Line = [number, number, number[]][];
// Victory, 132 beats a minute, D major. Two bars announce it, B flat and C lift it like a hero, D brings it home.
const CALL: Line = [[0, 0.62, [69, 66, 62]], [0.67, 0.3, [69, 66, 62]], [1, 0.95, [74, 69, 66]], [2, 0.62, [78, 74, 69]], [2.67, 0.3, [76, 73, 69]], [3, 0.95, [74, 69, 66]], [4, 1.45, [83, 79, 74]], [5.5, 0.45, [81, 78, 74]], [6, 0.95, [79, 76, 73]], [7, 0.95, [76, 73, 69]],
  [8, 1.45, [77, 74, 70]], [9.5, 0.45, [82, 77, 74]], [10, 1.45, [79, 76, 72]], [11.5, 0.45, [84, 79, 76]], [12, 0.62, [81, 78, 74]], [12.67, 0.3, [81, 78, 74]], [13, 5, [86, 81, 78, 74]]];
const GROUND: Line = [[0, 1.9, [50, 45, 38]], [2, 1.9, [50, 45, 38]], [4, 1.9, [55, 50, 43]], [6, 1.9, [57, 52, 45]], [8, 1.9, [58, 53, 46]], [10, 1.9, [60, 55, 48]], [12, 0.9, [57, 50, 45]], [13, 5, [57, 50, 45, 38]]];
const VOICES: Line = [[4, 2, [71, 67, 62]], [6, 2, [73, 69, 64]], [8, 2, [74, 70, 65]], [10, 2, [76, 72, 67]], [12, 6, [78, 74, 69, 62]]];
// Defeat, 72 beats, D minor: horns and cellos step down and find rest on an open fifth. Sad, but not mocking.
const FALL: Line = [[0, 1.4, [69, 65, 62]], [1.5, 0.5, [67, 64]], [2, 1.9, [65, 62, 58]], [4, 1.4, [62, 58, 55]], [5.5, 0.5, [64, 61]], [6, 3, [62, 57]]], LOW: Line = [[0, 2, [50, 38]], [2, 2, [46, 34]], [4, 2, [43, 31]], [6, 3, [45, 38]]];

/** The end of a battle, played by a small synthetic orchestra. Works on a live or an offline context. Returns a function that fades it out. */
export function fanfare(c: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, kind: Ending): () => void {
  const T = c.currentTime + 0.03, beat = 60 / (kind === 'win' ? 132 : kind === 'lose' ? 72 : 100), out = c.createGain(), glue = c.createDynamicsCompressor(), wet = c.createGain(), hall = c.createConvolver();
  glue.threshold.value = -15; glue.ratio.value = 3; glue.attack.value = 0.006; glue.release.value = 0.2; out.connect(glue); { const level = c.createGain(); level.gain.value = 0.74; glue.connect(level); level.connect(dest); } wet.gain.value = 0.34; wet.connect(hall); hall.connect(out);
  { const n = Math.round(c.sampleRate * 2.4), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let low = 0; for (let i = 0; i < n; i++) { low += (Math.random() * 2 - 1 - low) * 0.42; d[i] = low * Math.pow(1 - i / n, 3); } } hall.buffer = b; }
  const bus = (pan: number, send: number) => { const g = c.createGain(), p = c.createStereoPanner(), s = c.createGain(); p.pan.value = pan; s.gain.value = send; g.connect(p); p.connect(out); p.connect(s); s.connect(wet); return g; };
  const trumpets = bus(0.2, 0.8), horns = bus(-0.28, 1), low = bus(0.05, 0.4), choir = bus(0, 1.2), bells = bus(0.34, 1), drums = bus(-0.05, 0.6), strings = bus(-0.15, 0.9);
  /** Three players per note, never quite together, opening up as they blow harder. */
  const brass = (to: AudioNode, m: number, at: number, len: number, gain: number, bright: number, soft = 0.022) => {
    const t = T + at * beat, end = t + len * beat, f = c.createBiquadFilter(), g = c.createGain(), shake = c.createOscillator(), depth = c.createGain(); f.type = 'lowpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(320, t); f.frequency.linearRampToValueAtTime(bright, t + soft * 2.2); f.frequency.setTargetAtTime(bright * 0.58, t + soft * 2.2, 0.22); if (len > 2) f.frequency.linearRampToValueAtTime(bright * 1.05, end - 0.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + soft); g.gain.setTargetAtTime(gain * 0.72, t + soft, 0.12); g.gain.setTargetAtTime(0, Math.max(t + 0.06, end - 0.05), len > 2 ? 0.32 : 0.05);
    shake.frequency.value = 5.4; depth.gain.setValueAtTime(0, t); if (len > 0.9) depth.gain.linearRampToValueAtTime(hz(m) * 0.005, t + Math.min(0.7, len * beat)); shake.connect(depth); f.connect(g); g.connect(to); shake.start(t); shake.stop(end + 1.6);
    for (const cents of [-7, 0, 6]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = cents; o.frequency.setValueAtTime(hz(m) * 0.985, t); o.frequency.exponentialRampToValueAtTime(hz(m), t + 0.045); depth.connect(o.frequency); o.connect(f); o.start(t + Math.abs(cents) * 0.0009); o.stop(end + 1.6); }
  };
  const sing = (m: number, at: number, len: number, gain: number) => { const t = T + at * beat, end = t + len * beat; for (const cents of [-9, 8]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.detune.value = cents; o.frequency.value = hz(m); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.6, len * beat * 0.4)); g.gain.setTargetAtTime(0, end - 0.25, 0.28); for (const [f, q, k] of [[600, 5, 1], [1050, 7, 0.7], [2700, 9, 0.22]]) { const b = c.createBiquadFilter(), a = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; a.gain.value = k; o.connect(b); b.connect(a); a.connect(g); } g.connect(choir); o.start(t); o.stop(end + 1.4); } };
  const drum = (f: number, at: number, gain: number, len = 0.75) => { const t = T + at * beat, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g); g.connect(drums); o.start(t); o.stop(t + len + 0.05); air('lowpass', 520, at, 0.09, gain * 0.55); };
  const air = (type: BiquadFilterType, f: number, at: number, len: number, gain: number, swell = 0) => { const t = T + at * beat, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = noise; s.loop = true; q.type = type; q.frequency.value = f; if (swell) { g.gain.setValueAtTime(0.0005, t); g.gain.exponentialRampToValueAtTime(gain, t + swell); } else g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + swell + len); s.connect(q); q.connect(g); g.connect(drums); s.start(t, Math.random() * 0.4); s.stop(t + swell + len + 0.05); };
  const bell = (m: number, at: number, gain: number, len = 1.8) => { const t = T + at * beat; for (const [k, a, l] of [[1, 1, 1], [2.76, 0.4, 0.5], [5.4, 0.18, 0.25]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz(m) * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + len * l); o.connect(g); g.connect(bells); o.start(t); o.stop(t + len * l + 0.05); } };
  const bow = (m: number, at: number, len: number, gain: number) => brass(strings, m, at, len, gain, 3400, 0.012);

  if (kind === 'win') {
    for (const [at, len, ns] of CALL) ns.forEach((m, i) => brass(i ? horns : trumpets, i ? m : m, at, len, i ? 0.075 : 0.13, i ? 2300 : 4300));
    for (const [at, len, ns] of CALL) if (at >= 8) brass(trumpets, ns[0] - 12, at, len, 0.07, 2600);
    for (const [at, len, ns] of GROUND) for (const m of ns) brass(low, m, at, len, 0.085, 1150, 0.03);
    for (const [at, len, ns] of VOICES) for (const m of ns) sing(m, at, len, at < 12 ? 0.085 : 0.12);
    // Violins race up into the last chord.
    [62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81].forEach((m, i) => bow(m + 12, 12 + i / 12, 0.1, 0.03 + i * 0.002)); for (let i = 0; i < 16; i++) bow([62, 69, 74, 69][i % 4] + (i >= 8 ? 5 : 0), 4 + i / 4, 0.2, 0.028); for (let i = 0; i < 16; i++) bow([70, 74, 77, 74][i % 4] + (i >= 8 ? 2 : 0), 8 + i / 4, 0.2, 0.034);
    for (const [at, m] of [[0, 38], [0.67, 38], [1, 45], [3, 38], [4, 43], [6, 45], [8, 46], [9.5, 46], [10, 48], [11.5, 48], [12, 45], [12.67, 45], [13, 38]]) drum(hz(m), at, at === 13 || at === 0 ? 0.62 : 0.42); drum(41, 0, 0.7, 1.1); drum(41, 13, 0.8, 1.6); drum(hz(38), 16, 0.36); drum(hz(38), 17, 0.5, 1.4);
    for (let i = 0; i < 16; i++) air('bandpass', 1900, 11 + i / 8, 0.06, 0.035 + i * 0.008); for (const at of [1, 3, 5, 7, 9, 11]) { air('bandpass', 1700, at, 0.14, 0.14); air('highpass', 5200, at, 0.1, 0.05); }
    air('highpass', 4600, 0, 1.6, 0.17); air('highpass', 5200, 11.2, 0.1, 0.13, 0.78); air('highpass', 4200, 13, 2.6, 0.25); air('highpass', 5000, 8, 1.2, 0.1);
    [74, 78, 81, 86, 90, 93].forEach((m, i) => bell(m + 12, 13 + i * 0.25, 0.05)); [98, 93, 90, 93, 98].forEach((m, i) => bell(m, 15 + i * 0.5, 0.032, 2.4)); bell(62, 13, 0.12, 4);
  } else if (kind === 'lose') {
    for (const [at, len, ns] of FALL) ns.forEach((m, i) => { brass(horns, m, at, len, i ? 0.055 : 0.1, 1150, 0.09); if (!i) brass(strings, m, at, len, 0.045, 1900, 0.14); });
    for (const [at, len, ns] of LOW) for (const m of ns) brass(low, m, at, len, 0.085, 620, 0.09);
    for (const [at, m] of [[0, 62], [2, 62], [4, 58], [6, 62]]) { sing(m, at, 2, 0.05); sing(m + 3 + (at === 6 ? 4 : 0), at, 2, 0.04); }
    drum(hz(38), 0, 0.5, 1.2); drum(hz(34), 2, 0.34, 1.1); drum(hz(31), 4, 0.34, 1.1); drum(hz(38), 6, 0.5, 1.8); air('lowpass', 900, 0, 0.7, 0.2); bell(74, 6, 0.05, 3.2); bell(69, 6.5, 0.035, 3);
  } else {
    for (const [at, len, ns] of [[0, 0.6, [69, 65]], [0.67, 0.3, [69, 65]], [1, 1, [72, 67]], [2, 2.4, [74, 69, 62]]] as Line) for (const m of ns) brass(horns, m, at, len, 0.09, 1900, 0.03); for (const [at, len, ns] of [[0, 1, [50, 38]], [1, 1, [48, 36]], [2, 2.4, [50, 45, 38]]] as Line) for (const m of ns) brass(low, m, at, len, 0.08, 900, 0.04); drum(hz(38), 0, 0.45); drum(hz(38), 2, 0.5, 1.2); air('highpass', 4800, 2, 1.4, 0.1); bell(86, 2, 0.04);
  }
  return () => { const t = c.currentTime; out.gain.setTargetAtTime(0, t, 0.16); setTimeout(() => out.disconnect(), 1200); };
}
