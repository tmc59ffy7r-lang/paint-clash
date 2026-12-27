import { CARDS, type CardId } from '../data';
import type { Palette } from '../render/pen';
import { restAnim, type Anim } from './anim';
import { wx, wz } from './camera';
import { give, take } from './library';
import type { Puppet } from './mesh';
import { MODELS, pose } from './models';

/** How much of its full size a character has on the battlefield, and how quickly its legs go per tile. */
const SCALE: Partial<Record<CardId, number>> = { droplets: 1.12, cinders: 1.25, quills: 1.22, grumblers: 1.12, puffwhale: 1.1, moonWell: 1, bigBucket: 1.02, gravel: 1.04, slagheart: 1.08, inkwyrm: 1.3, tower: 1.08, paperPlane: 1.25, fountain: 1, inkMortar: 1, bubblePit: 1, chillTotem: 1, thornwall: 1, strawMan: 1, snapJar: 1, signalBell: 1, trojanDuck: 1.05, ballistaBeetle: 1.05, rustMoth: 1.3, scarabs: 1.0, frostWolves: 1.05, coalImps: 1.12, webSpinner: 0.95, elderTreant: 1.05, turnipTitan: 1.12, royalGriffin: 1.15, phoenix: 1.15, icicleTower: 1, obsidianForge: 1, treasury: 1, mirrorIdol: 1, phoenixEgg: 1.05 };
const PACE: Partial<Record<CardId, number>> = { droplets: 3.4, bigBucket: 4.2, gravel: 3.6, slagheart: 3.6, roller: 1.1, shellback: 4, fizz: 6.5, ramhorn: 3.4, trojanDuck: 2.6, ballistaBeetle: 5, scarabs: 7, frostWolves: 3.6, webSpinner: 5, elderTreant: 3.4, turnipTitan: 4 };

/** One character on the battlefield: its puppet plus everything the battle view remembers about it. */
export class UnitView {
  readonly puppet: Puppet; readonly anim: Anim = restAnim(); readonly scale: number; readonly tall: number; readonly pace: number;
  flashT = 0; barLift = 0; dying = false; barHp = 1; showBar = false; windTotal = 0; relTotal = 0.5; prevX = 0; prevY = 0; lift = 0; missing = false; fresh = true;
  /** Recoil from the last hit, in tiles. */ kickX = 0; kickY = 0; mood = 0;
  /** Where the current blow is aimed, in tiles. */ aimX = 0; aimY = 0;
  /** Frozen for a moment at the point of contact, so a hit has weight. */ holdT = 0;
  /** Which way a defeated character is thrown, in tiles. */ flyX = 0; flyY = 0; foot = 0; leapT = 0;
  private solid = 1; private shade = 0xffffff; private readonly building: boolean; private readonly flying: boolean;
  constructor(readonly card: CardId, pal: Palette, private readonly plain: boolean, private yaw: number) {
    const d = CARDS[card]; this.puppet = take(card, pal); if (this.puppet.outline) this.puppet.outline.visible = !plain; this.scale = SCALE[card] ?? 1.18; this.tall = MODELS[card].tall * this.scale; this.pace = PACE[card] ?? 5; this.anim.t = Math.random() * 10; this.anim.turn = yaw; this.building = d.kind === 'building'; this.flying = d.flying; if (this.building) this.yaw = 0;
  }
  tint(c: number): void { if (c === this.shade) return; this.shade = c; this.puppet.mat.fx.tint.value.setHex(c); }
  /** See-through: hidden, a copy, or a trap only its owner sees. 1 is solid. */
  fade(a: number): void {
    if (a === this.solid) return; const m = this.puppet.mat, thin = a < 1; this.solid = a; if (m.transparent !== thin) { m.transparent = thin; m.needsUpdate = true; }
    m.opacity = a; this.puppet.mesh.castShadow = !thin; if (this.puppet.outline) this.puppet.outline.visible = !thin && !this.plain;
  }
  face(want: number, dt: number, rate: number): void { const d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += d * (1 - Math.exp(-dt * rate)); }
  /** Turns only the barrel. */
  turn(want: number, dt: number, rate: number): void { const a = this.anim, d = Math.atan2(Math.sin(want - a.turn), Math.cos(want - a.turn)); a.turn += d * (1 - Math.exp(-dt * rate)); }
  draw(x: number, y: number, z: number, _dt: number, limbs = true): void {
    const p = this.puppet, r = p.root; r.position.set(wx(x), z, wz(y)); r.rotation.set(0, this.yaw, 0); r.scale.setScalar(this.scale); p.mat.fx.flash.value = this.flashT > 0 ? 0.6 : 0;
    if (limbs) { p.reset(); pose(this.card, p.joints, this.anim, this.flying, this.building); p.apply(); }
  }
  dispose(): void { this.fade(1); give(this.puppet); }
}
