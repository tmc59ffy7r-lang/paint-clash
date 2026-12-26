/** Everything a pose may react to. Filled in by the battle view or by the menu previews. */
export interface Anim {
  t: number;
  /** 0..1 how much the character is walking, and the walk cycle phase in radians. */
  walk: number; step: number;
  /** Attack: wind runs 0..1 while preparing, rel runs 0..1 after the hit (1 = finished). */
  wind: number; rel: number;
  /** 1 right after being hit, fades to 0. */ hit: number;
  /** 0..1 while appearing. */ spawn: number;
  /** 0 while alive, 0..1 while dying. */ death: number;
  /** 1 when the special power fires, fades to 0. */ special: number;
  /** Sponge swelling, paint level of a tower, growth of a building, 0..1. */ swell: number;
  /** 1 at the moment an enemy is noticed, fades to 0. */ alert: number;
  /** Win hop, 1 to 0. */ cheer: number;
  /** 0..1 fight stance while in combat. */ stance: number;
  /** 0..1 slumped after losing the match. */ sad: number;
  /** Which blow of a combination this is: 0, 1, or 2 for the big finisher. */ combo: number;
  /** 1 while bracing (Tanks), fades to 0. */ guard: number;
  /** 0..1 running instead of walking. */ run: number;
  /** 0..1 through a leap, 0 when on the ground. */ leap: number;
  /** Turrets: direction of the barrel around the vertical axis. */ turn: number;
}
export const restAnim = (): Anim => ({ t: 0, walk: 0, step: 0, wind: 0, rel: 1, hit: 0, spawn: 1, death: 0, special: 0, swell: 0, alert: 0, cheer: 0, stance: 0, sad: 0, combo: 0, guard: 0, run: 0, leap: 0, turn: 0 });

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const easeOut = (k: number) => 1 - (1 - k) * (1 - k);
export const easeIn = (k: number) => k * k;
export const elastic = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -9 * k) * Math.cos(k * 14));
/** 0 idle, down to -1 fully wound up, then +1 exactly when the hit lands (wind = 1), a short hold, and recovery. */
export const STRIKE_AT = 0.68;
export function swing(a: Anim): number {
  if (a.wind > 0) { const w = clamp01(a.wind); if (w < STRIKE_AT) return -easeOut(w / STRIKE_AT); const q = (w - STRIKE_AT) / (1 - STRIKE_AT); return -1 + 2 * q * q; }
  if (a.rel >= 1) return 0;
  if (a.rel < 0.14) return 1;
  const k = (a.rel - 0.14) / 0.86;
  return Math.pow(1 - k, 2) * (1 + 0.3 * Math.sin(k * 9));
}
