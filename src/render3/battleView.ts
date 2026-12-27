import * as THREE from 'three';
import { CARDS, type CardId } from '../data';
import type { Feedback } from '../audio/feedback';
import type { Palette } from '../render/pen';
import { COLS, ROWS, SPAWN_OFFSETS, type Match } from '../sim/match';
import type { DamageTag, SimEvent, Unit } from '../sim/types';
import { restAnim, swing } from './anim';
import { Atlas, type FxName } from './atlas';
import { Camera, wx, wz, type Box } from './camera';
import { Fx, Quads } from './fx';
import { Ground } from './ground';
import { give, lights, surroundings, take } from './library';
import type { Puppet } from './mesh';
import { showMagic } from './magicFx';
import { shotView, type ShotView } from './shots';
import { pose } from './models';
import { UnitView } from './unitView';
import { World } from './world';

const num = (hex: string) => parseInt(hex.slice(1), 16);
const LIFT = 1.45;

/** (px, py) is where the finger points; (x, y) is where the card will really land. */
export interface Ghost { card: CardId; x: number; y: number; valid: boolean; /** Fine spot, just not enough energy yet. */ waiting?: boolean; px: number; py: number }
interface Popup { x: number; y: number; z: number; life: number; dx: number; id: number; sum: number; size: number; tint: number }
interface BarJob { v: UnitView; u: Unit; x: number; y: number; w: number; h: number }
interface Mark { id: number; card: CardId; side: number; x: number; y: number; t: number; total: number; r: number; /** Seconds it stays after landing. */ done: number; prop: Puppet | null; /** 1 at every pulse, fades. */ beat?: number }

/** From this many characters on, limb animation is thinned out. */
const CROWD = 30;
const QUIET = { play() {}, buzz() {} } as unknown as Feedback;

/** Draws a Match as a real 3D scene. Reads the simulation, never changes it. */
export class BattleView {
  readonly canvas: HTMLCanvasElement;
  readonly cam = new Camera();
  private readonly scene = new THREE.Scene();
  private readonly sun: THREE.DirectionalLight;
  private ground: Ground;
  private world: World; private readonly lamps: ReturnType<typeof lights>;
  private readonly atlas = new Atlas();
  private readonly fx = new Fx(this.atlas);
  /** Health bars, icons and numbers, in screen pixels. */
  private readonly hud = new Quads(this.atlas, 'screen', 900, 9);
  private readonly units = new Map<number, UnitView>();
  private readonly shots = new Map<number, ShotView>();
  private popups: Popup[] = [];
  private barJobs: BarJob[] = [];
  private spellMarks: Mark[] = [];
  private ghosts: UnitView[] = []; private ghostKey = ''; private gx = 0; private gy = 0;
  /** Character the player tapped: shows its range and who it is after. */
  inspect: number | null = null;
  /** Dims enemy ground while a card is selected but not dragged yet. */
  choosing = false;
  ghost: Ghost | null = null;
  /** Demos on the card screens play without sound. */
  silent = false;
  reducedMotion = false;
  /** Characters fall from above when nobody previewed them (the tutorial's scripted ones). */
  fromSky = false;
  private readonly changed: number[] = [];
  private shake = 0; private freeze = 0; private time = 0; private frameNo = 0; private confettiFor = -1;
  /** Average frame time, used to lower the cost on slow phones. */
  private slow = 0; private ratio = 1; private palKey = '';

  private constructor(private readonly renderer: THREE.WebGLRenderer, private pals: [Palette, Palette], pattern: number, arena: string, private readonly feedback: Feedback) {
    this.canvas = renderer.domElement; const s = this.scene; s.background = new THREE.Color('#1d1433'); s.fog = new THREE.Fog('#2a1c48', 62, 105);
    s.environment = surroundings(renderer); s.environmentIntensity = 0.7; this.lamps = lights(s); this.sun = this.lamps.sun;
    const c = this.sun.shadow.camera; this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); c.left = -15; c.right = 15; c.top = 18; c.bottom = -18; c.near = 1; c.far = 46; this.sun.position.set(-8, 19, 7); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.intensity = 0.85;
    this.ground = new Ground(pals, pattern); this.world = new World(pals, arena); this.palKey = pals[0].name + arena; this.wear(); s.add(this.ground.mesh, this.world.root, this.fx.floor.mesh, this.fx.air.mesh, this.hud.mesh);
  }
  static async create(pals: [Palette, Palette], pattern: number, arena: string, feedback: Feedback): Promise<BattleView> {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = true;
    await document.fonts?.load('900 44px "Rubik Variable"').catch(() => {}); return new BattleView(r, pals, pattern, arena, feedback);
  }
  get tw(): number { return this.cam.tw; } get th(): number { return this.cam.th; } get width(): number { return this.cam.width; } get height(): number { return this.cam.height; }

  /** Dresses everything for an arena and its two colors. */
  setPalette(pals: [Palette, Palette], pattern: number, arena: string): void {
    this.pals = pals; this.ground.paint(pals, pattern); if (pals[0].name + arena === this.palKey) return;
    this.palKey = pals[0].name + arena; this.reset(); this.world.dispose(); this.world = new World(pals, arena); this.scene.add(this.world.root); this.wear();
  }
  private wear(): void {
    const { look } = this.world, { sun, hemi, back } = this.lamps, l = look.light; (this.scene.background as THREE.Color).set(look.sky); (this.scene.fog as THREE.Fog).color.set(look.fog);
    hemi.color.set(l.sky); hemi.groundColor.set(l.ground); sun.color.set(l.sun); sun.intensity = l.power; back.color.set(l.back); this.ground.surface(look.floor);
  }
  /** Builds the characters of a match while the screen is still opening, so the first card of each kind does not stutter. */
  warm(decks: [CardId[], CardId[]]): void {
    const made = decks.flatMap((d, s) => d.map((c) => take(c, this.pals[s]))); for (const p of made) this.scene.add(p.root);
    this.renderer.compile(this.scene, this.cam.eye); for (const p of made) give(p);
  }
  /** The picture fills w by h pixels; the arena is fitted into "box", the part nothing covers. */
  resize(w: number, h: number, box: Box = { x: 0, y: 0, w, h }): void { this.size(w, h); this.cam.fit(w, h, box); this.haze(); }
  /** Close-up for the little stage on the card screens. */
  focus(w: number, h: number, x: number, y: number, wide: number): void { if (w !== this.cam.width || h !== this.cam.height) this.size(w, h); this.cam.focus(w, h, x, y, wide); this.haze(); }
  /** Only what lies behind the arena sinks into the dark. */
  private haze(): void { const f = this.scene.fog as THREE.Fog; f.near = this.cam.dist + 12; f.far = this.cam.dist + 34; }
  private size(w: number, h: number): void { this.ratio = Math.min(2, window.devicePixelRatio || 1) * (this.slow > 0.6 ? 0.75 : 1); this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h); this.hud.view.value.set(w, h); }

  private reset(): void {
    for (const u of this.units.values()) u.dispose(); this.units.clear();
    for (const s of this.shots.values()) s.root.removeFromParent(); this.shots.clear();
    for (const g of this.ghosts) g.dispose(); this.ghosts = []; this.ghostKey = '';
    for (const m of this.spellMarks) if (m.prop) give(m.prop); this.spellMarks = [];
    this.popups = []; this.fx.clear(); this.confettiFor = -1; this.freeze = this.shake = 0; this.ghost = null; this.inspect = null; this.choosing = false;
  }
  /** A ring where a card is on its way to land. */
  mark(x: number, y: number): void { this.fx.ring(x, y, 1.4, 0xffffff, 0.5); this.fx.add('reticle', x, y, { ground: true, size: 2.4, grow: -2, life: 0.6, fade: 0.5, spin: 2, tint: this.color(0) }); }
  /** Prepare for a new match. */
  begin(match: Match): void { this.reset(); this.ground.reset(match.grid); this.ground.placing = 0; this.ground.calm = this.reducedMotion ? 0 : 1; }
  /** The arena turns to one color, from the winner's end. */
  flood(side: number): void { this.ground.startFlood(side, COLS / 2, side === 0 ? ROWS : 0); this.bump(8); if (side === 0) this.confettiFor = 0; }
  private color(side: number): number { return num(this.pals[side].base); }
  /** A drop that was refused: a clear red answer on the spot itself. */
  reject(x: number, y: number): void { this.fx.ring(x, y, 1.6, 0xe0263c, 0.4, false); this.fx.add('pressed', x, y, { z: 0.3, vz: 0.8, size: 0.95, life: 0.55, fade: 0.4 }); }
  toTile(px: number, py: number): [number, number] { return this.cam.toTile(px, py); }
  private addView(u: Unit): UnitView { const v = new UnitView(u.card, this.pals[u.side], u.def.count > 2, u.side === 0 ? Math.PI : 0); v.puppet.root.visible = false; this.scene.add(v.puppet.root); this.units.set(u.id, v); return v; }

  // ---------------------------------------------------------------- events from the simulation

  private bump(amount: number, freeze = 0): void { if (this.reducedMotion) return; this.shake = Math.max(this.shake, amount); this.freeze = Math.max(this.freeze, freeze); }
  /** Seconds the battle should hold still (hit-stop). The screen controller subtracts this from its clock. */
  takeFreeze(dt: number): number { const f = Math.min(this.freeze, dt); this.freeze -= f; return f; }

  handle(events: SimEvent[], match: Match): void {
    const fx = this.fx, fb = this.silent ? QUIET : this.feedback;
    for (const e of events) switch (e.type) {
      case 'spawn': {
        if (this.units.has(e.unit.id)) break;
        if (e.unit.def.tower) { const v = this.addView(e.unit); v.anim.spawn = 1; v.barHp = v.anim.swell = e.unit.hp / e.unit.maxHp; break; }
        const u = e.unit, v = this.addView(u); v.anim.spawn = u.def.power?.type === 'burrow' ? 0.2 : u.side === 0 && !this.fromSky ? 0.3 : 0; /* your own card was already standing there as a preview, so it only has to land */ break;
      }
      case 'play': {
        if (CARDS[e.card].power?.type === 'trap' && e.side === 1) break; // hidden
        if (CARDS[e.card].kind !== 'spell') { fx.splat(e.x, e.y, 1.3, this.color(e.side), 0.6); fx.splash(e.x, e.y, this.color(e.side), 2.6, 9); fx.ring(e.x, e.y, 1.5, 0xffffff); fx.ring(e.x, e.y, 2.6, this.color(e.side), 0.45); this.arrive(e.card, e.x, e.y, e.side); fx.puff(e.x, e.y, CARDS[e.card].heavy ? 12 : 5, CARDS[e.card].heavy ? 1.3 : 0.8); if (CARDS[e.card].heavy) { fx.crack(e.x, e.y, 1.9); this.bump(3); } fb.play('deploy', { size: CARDS[e.card].cost, pan: e.x / COLS }); if (e.side === 0) fb.buzz(18); }
        break;
      }
      case 'engage': {
        const v = this.units.get(e.unit.id); if (!v) break;
        v.aimX = e.target.x; v.aimY = e.target.y;
        if (e.unit.def.kind === 'unit' && e.unit.def.count === 1) { v.anim.alert = 1; fx.add('bang', e.unit.x, e.unit.y, { z: v.lift + v.tall * 1.1, vz: 1.4, size: 0.42, life: 0.42, fade: 0.3, tint: e.unit.side === 0 ? 0xffffff : 0xffd0c8 }); }
        break;
      }
      case 'disengage': { const v = this.units.get(e.unit.id); if (v && e.won && e.unit.def.kind === 'unit') v.anim.cheer = 1; break; }
      case 'lunge': { const v = this.units.get(e.unit.id); if (v) { v.leapT = 0.001; fx.puff(e.unit.x, e.unit.y, 4, 0.7); fb.play('swish', { pan: e.unit.x / COLS }); } break; }
      case 'ram': { const { x, y } = e.target; fx.ring(x, y, 1.5, 0xffffff, 0.25); fx.puff(x, y, 7, 1); fx.hit(x, y, 0.6, true); fx.crack(x, y, 1.6); this.bump(3.5, 0.045); fb.play('slam', { pan: x / COLS, size: 1 }); break; }
      case 'block': { const v = this.units.get(e.unit.id); if (v) { v.anim.alert = 0; v.anim.guard = 1; fx.add('block', e.unit.x, e.unit.y, { z: v.tall * 0.5, vz: 0.8, size: 0.85, grow: 0.8, life: 0.5, fade: 0.5 }); fx.ring(e.unit.x, e.unit.y, 1.3, 0xbcd6ff, 0.25); fb.play('slam', { pan: e.unit.x / COLS, size: 0.45 }); } break; }
      case 'attack': { const v = this.units.get(e.unit.id); if (v) { v.windTotal = e.duration; v.anim.wind = 0.001; this.prepare(v, e.unit, e.tx, e.ty); if (e.unit.card === 'needle') fb.play('charge', { pan: e.unit.x / COLS }); } break; }
      // ---- fighting for ground
      case 'siege': { const v = this.units.get(e.unit.id); if (v) { v.windTotal = e.duration; v.anim.wind = 0.001; this.prepare(v, e.unit, e.x, e.y); if (e.unit.card === 'needle') fb.play('charge', { pan: e.x / COLS }); } break; }
      case 'pound': {
        const v = this.units.get(e.unit.id), u = e.unit, foe = this.color(1 - u.side), mine = this.color(u.side); if (!v) break;
        v.anim.wind = 0; v.anim.rel = 0; v.relTotal = Math.min(0.7, u.def.interval * 0.5); v.aimX = e.x; v.aimY = e.y;
        if (u.def.projectile) break; // the shot itself shows where it goes
        const heavy = u.def.cls === 'tank' && u.def.heavy || e.crash, dx = u.x - e.x, dy = u.y - e.y, l = Math.hypot(dx, dy) || 1;
        fx.lash(e.x - (dx / l) * 0.6, e.y - (dy / l) * 0.6, foe, heavy ? 1.35 : u.def.count > 1 ? 0.6 : 0.95); // the ground strikes back
        fx.spray(e.x, e.y, dx / l, dy / l, foe, heavy ? 9 : u.def.count > 1 ? 2 : 5);
        this.slash(u, e.x, e.y, e.sweep ? 2.3 : heavy ? 1.8 : u.def.count > 1 ? 0.7 : 1.25);
        if (heavy) { fx.crack(e.x, e.y, 2); fx.ring(e.x, e.y, 1.8, mine, 0.35); fx.puff(e.x, e.y, 7, 1); this.bump(e.crash ? 3 : 2.2); fb.play('slam', { pan: e.x / COLS, size: e.crash ? 0.9 : 0.75 }); }
        else fb.play('dig', { pan: e.x / COLS, size: u.def.count > 1 ? 0.5 : 1 });
        if (e.sweep) { fx.ring(u.x, u.y, 2, mine, 0.3); fb.play('sweep', { pan: u.x / COLS }); }
        if (e.guard >= 0.35 && !e.taken) fx.add('block', e.x, e.y, { z: 0.5, vz: 0.7, size: 0.6, life: 0.4, fade: 0.5, tint: foe });
        if (e.taken) { fx.splash(e.x, e.y, mine, 2.4, Math.min(12, 3 + e.taken)); fx.surge(e.x, e.y, -dx / l, -dy / l, mine); }
        break;
      }
      case 'rout': { const c = this.color(e.side); fx.ring(e.x, e.y, e.r * 1.25, 0xffffff, 0.4); fx.ring(e.x, e.y, e.r, c, 0.55); fx.splat(e.x, e.y, e.r * 0.9, c, 0.9); fx.splash(e.x, e.y, c, 3.4, 5 + e.taken); fb.play('capture', { pan: e.x / COLS, size: e.side === 0 ? 1 : 0.7 }); break; }
      case 'defend': { const v = this.units.get(e.unit.id); if (v && e.unit.def.count === 1) { v.anim.alert = 1; fx.add('block', e.unit.x, e.unit.y, { z: v.lift + v.tall * 1.05, vz: 1.2, size: 0.55, life: 0.5, fade: 0.3 }); } break; }
      case 'strike': {
        const v = this.units.get(e.unit.id), c = e.unit.card; if (!v) break;
        v.anim.wind = 0; v.anim.rel = 0; v.relTotal = Math.min(0.7, e.unit.def.interval * 0.5); this.prepare(v, e.unit, e.tx, e.ty, false); if (!e.unit.def.projectile) v.holdT = e.unit.def.heavy ? 0.08 : 0.05;
        if (e.sweep) { v.anim.special = 1; fx.ring(e.unit.x, e.unit.y, 2, this.color(e.unit.side), 0.3); fx.splash(e.unit.x, e.unit.y, this.color(e.unit.side), 4, 10); fb.play('sweep', { pan: e.unit.x / COLS }); }
        else if (c === 'bigBucket' || c === 'puffwhale') { fb.play('slam', { pan: e.unit.x / COLS }); fx.puff(e.tx, e.ty, 6, 0.9); fx.crack(e.tx, e.ty, 1.9); fx.ring(e.tx, e.ty, 1.7, 0xffffff, 0.28); this.bump(2.4, 0.03); }
        else if (c === 'roller') { fb.play('slam', { pan: e.unit.x / COLS, size: 0.6 }); this.bump(1.5); }
        else if (!e.unit.def.projectile) fb.play('swish', { pan: e.unit.x / COLS });
        if (!e.unit.def.projectile && c !== 'bigBucket' && c !== 'roller') this.slash(e.unit, e.tx, e.ty, e.unit.def.count > 1 ? 0.7 : e.sweep ? 2.2 : e.lunge ? 1.9 : 1.35);
        break;
      }
      case 'shoot': {
        const s = e.shot, k = s.def.kind, col = this.color(s.side), v = this.units.get(s.from), tower = !!CARDS[s.card].tower, view = shotView(s, tower, this.pals[s.side]), l = Math.hypot(s.tx - s.sx, s.ty - s.sy) || 1, dx = (s.tx - s.sx) / l, dy = (s.ty - s.sy) / l;
        const gun = v ? this.muzzle(v, dx, dy) : { x: s.sx, y: s.sy, z: 0.8 }; view.x = gun.x; view.y = gun.y; view.z = gun.z; view.root.position.set(wx(gun.x), gun.z, wz(gun.y)); this.shots.set(s.id, view); this.scene.add(view.root);
        const { x, y, z } = gun; fx.add('glow', x, y, { z, size: tower || k === 'shell' ? 2.2 : 1.1, grow: 4, life: 0.13, fade: 1, tint: k === 'ice' ? 0xb9f0ff : k === 'breath' || k === 'fire' || k === 'coal' ? 0xff9a3a : k === 'star' ? 0xffe27a : k === 'skull' ? 0x4fe6cf : col });
        if (tower || k === 'shell') { fx.add('spark', x, y, { z, size: 1.3, grow: 4, life: 0.12, fade: 0.8, angle: Math.random() * 6 }); for (let i = 0; i < 7 * fx.density; i++) fx.add(i & 1 ? 'puff' : 'dot', x, y, { z, vx: dx * (1.5 + Math.random() * 4) + Math.random() - 0.5, vy: dy * (1.5 + Math.random() * 4) + Math.random() - 0.5, vz: Math.random() * (k === 'shell' ? 4 : 1.6), size: i & 1 ? 0.6 : 0.24, grow: i & 1 ? 1.4 : -0.3, drag: 4, life: 0.42, fade: 1, tint: i & 1 ? 0xffffff : col }); if (k === 'shell') this.bump(1.6); }
        else if (k === 'needle') { fx.puff(x, y, 4, 0.6); this.bump(1.2); }
        fb.play(tower || k === 'shell' ? 'cannon' : k === 'needle' || k === 'hook' ? 'snipe' : k === 'balloon' ? 'throw' : k === 'ice' ? 'icy' : k === 'breath' || k === 'fire' ? 'breath' : k === 'wisp' || k === 'skull' || k === 'star' || k === 'note' ? 'wisp' : 'shoot', { pan: s.x / COLS }); break;
      }
      case 'land': {
        const v = this.shots.get(e.shot.id); if (v) { v.root.removeFromParent(); this.shots.delete(e.shot.id); }
        const col = this.color(e.shot.side);
        if (e.shot.def.splash) { fx.splat(e.x, e.y, 1.6, col, 0.8); fx.splash(e.x, e.y, col, 3.6, 14); fx.ring(e.x, e.y, 1.5, 0xffffff, 0.25); fb.play('splat', { pan: e.x / COLS }); }
        else if (e.shot.def.linePaint) { const n = 9; for (let i = 0; i <= n; i++) fx.add('dot', e.shot.sx + ((e.x - e.shot.sx) * i) / n, e.shot.sy + ((e.y - e.shot.sy) * i) / n, { size: 0.42, grow: -0.6, life: 0.35, tint: col, ground: true, fade: 1 }); fx.splash(e.x, e.y, col, 2.2, 5); }
        else fx.splash(e.x, e.y, col, 1.6, 3);
        if (e.shot.def.kind === 'ice') { fx.ring(e.x, e.y, 1.2, 0xdff8ff, 0.3); for (let i = 0; i < 7 * fx.density; i++) fx.add('flake', e.x, e.y, { z: 0.6, vx: Math.random() * 6 - 3, vy: Math.random() * 5 - 2.5, vz: 1 + Math.random() * 3, g: 7, size: 0.3, life: 0.7, spin: 4, tint: 0xdff8ff }); }
        if (e.taken) {
          // The team color opens up from the point of impact, as wide as the hit really was.
          const r = Math.max(0.9, e.r), dx = e.shot.tx - e.shot.sx, dy = e.shot.ty - e.shot.sy, l = Math.hypot(dx, dy) || 1;
          fx.splat(e.x, e.y, r * 1.15, col, 0.75); fx.ring(e.x, e.y, r * 1.35, 0xffffff, 0.3); fx.ring(e.x, e.y, r, col, 0.5); fx.splash(e.x, e.y, col, 2.6, Math.min(10, 3 + e.taken)); fx.surge(e.x, e.y, dx / l, dy / l, col);
          fb.play('capture', { pan: e.x / COLS, size: 0.45 });
        }
        if (e.shot.tile) { const l = Math.hypot(e.shot.sx - e.x, e.shot.sy - e.y) || 1; fx.lash(e.x, e.y, this.color(1 - e.shot.side), 0.75); fx.spray(e.x, e.y, (e.shot.sx - e.x) / l, (e.shot.sy - e.y) / l, this.color(1 - e.shot.side), 3); fb.play('dig', { pan: e.x / COLS, size: 0.7 }); }
        break;
      }
      case 'damage': {
        const v = this.units.get(e.unit.id); if (!v) break;
        v.flashT = 0.07; v.showBar = true; v.holdT = Math.max(v.holdT, e.big ? 0.07 : 0.03);
        const src = e.by && !e.by.dead ? e.by : e.unit.target;
        v.anim.hit = 1;
        if (e.unit.def.cls === 'tank') v.anim.guard = 1; // Tanks take it on the shoulder instead of flinching
        { const s = src; const dx = s ? e.unit.x - s.x : 0, dy = s ? e.unit.y - s.y : e.unit.side === 0 ? 1 : -1, l = Math.hypot(dx, dy) || 1, k = (e.big ? 0.32 : 0.18) * (e.unit.def.mass > 6 ? 0.4 : 1); if (e.unit.def.kind === 'unit') { v.kickX = (dx / l) * k; v.kickY = (dy / l) * k; } }
        const z = v.lift + v.tall * 0.5;
        fx.hit(e.unit.x, e.unit.y, z, e.big); { const dx = src ? e.unit.x - src.x : 0, dy = src ? e.unit.y - src.y : 0, l = Math.hypot(dx, dy) || 1; fx.spray(e.unit.x, e.unit.y, dx / l, dy / l, this.color(e.unit.side), e.big ? 7 : 3); }
        this.popup(e.unit.id, e.amount, e.unit.x, e.unit.y, z * 1.1, e.big, e.tag); fb.play('hit', { pan: e.unit.x / COLS, size: Math.min(1.6, 0.5 + e.amount / 160) });
        if (e.big) { this.bump(3.2, 0.055); }
        break;
      }
      case 'heal': { const v = this.units.get(e.unit.id); if (v) fx.add('heart', e.unit.x + Math.random() - 0.5, e.unit.y, { z: v.lift + 0.7 + Math.random() * 0.6, vz: 1.5, size: 0.34, life: 0.6, fade: 0.4 }); break; }
      case 'death': case 'expire': {
        const v = this.units.get(e.unit.id); if (!v) break;
        v.dying = true; v.anim.death = 0.001; v.anim.wind = 0; v.anim.rel = 1; { const by = e.type === 'death' ? e.killer : null, dx = by ? e.unit.x - by.x : 0, dy = by ? e.unit.y - by.y : 0, l = Math.hypot(dx, dy) || 1, k = by && e.unit.def.kind === 'unit' ? (e.unit.def.mass > 6 ? 0.3 : e.unit.def.count > 1 ? 1.5 : 1.1) : 0; v.flyX = (dx / l) * k; v.flyY = (dy / l) * k; } const col = this.color(e.unit.side), big = e.unit.maxHp > 1500;
if (e.type === 'death' || e.unit.def.kind === 'building' || big) { v.flashT = 0.12; fx.defeat(e.unit.x, e.unit.y, col, num(this.pals[e.unit.side].light), big ? 1.9 : e.unit.def.count > 1 ? 0.55 : 1, !!e.unit.def.tower); if (big) fx.splash(e.unit.x, e.unit.y, col, 5.5, 16); }
        else fx.splat(e.unit.x, e.unit.y, 0.9, col, 0.8);
        if (e.unit.def.count < 4 || e.type === 'death') fb.play('die', { pan: e.unit.x / COLS, size: big ? 2 : e.unit.def.count > 1 ? 0.5 : 1 });
        if (big) { this.bump(5, 0.06); fb.buzz(35); }
        break;
      }
      case 'spellCast': {
        const s = e.spell, d = CARDS[s.card].spell!, prop = take(s.card, this.pals[s.side]); prop.root.scale.setScalar(s.card === 'rumble' || s.card === 'inkCloud' ? 1.7 : s.card === 'fallingStar' ? 1.8 : s.card === 'whirlpool' ? 1.9 : 1.25); prop.root.visible = false; this.scene.add(prop.root);
        this.spellMarks.push({ id: s.id, card: s.card, side: s.side, x: s.x, y: s.y, t: 0, total: s.total, r: d.radius, done: 0, prop });
        fb.play(d.type === 'bomb' && s.card !== 'rumble' && s.card !== 'inkCloud' ? 'whistle' : 'throw', { pan: s.x / COLS }); break;
      }
      case 'spellLand': case 'spellPulse': {
        const m = this.spellMarks.find((q) => q.id === e.spell.id), { x, y, card } = e.spell, d = CARDS[card].spell!, col = this.color(e.spell.side), first = e.type === 'spellLand';
        if (m && first) m.done = (d.pulses ?? 1) > 1 ? d.pulses! * d.pulseSec! + 0.3 : d.type === 'frost' || d.type === 'rally' || d.type === 'lock' || d.type === 'jam' || d.type === 'fortify' || d.type === 'freeze' || d.type === 'cloak' || d.type === 'clone' ? 0.7 : 0.001; if (m) m.beat = 1;
        if (card === 'rumble') { fx.crack(x, y, d.radius * 1.5); fx.ring(x, y, d.radius, 0xffffff, 0.35); fx.ring(x, y, d.radius * 0.7, col, 0.5); fx.splat(x, y, d.radius, col, 0.7); for (let i = 0; i < 16 * fx.density; i++) { const a = Math.random() * 6.3, q = Math.random() * d.radius; fx.add('white', x + Math.cos(a) * q, y + Math.sin(a) * q, { vz: 3 + Math.random() * 5, g: 18, size: 0.18 + Math.random() * 0.25, spin: 8, life: 1, tint: i % 3 ? 0x9d93b8 : col }); } this.bump(6, first ? 0.04 : 0); fb.play('quake', { pan: x / COLS }); fb.buzz(40); }
        else if (card === 'inkCloud') { fx.ring(x, y, d.radius, col, 0.4); for (let i = 0; i < 16 * fx.density; i++) { const a = Math.random() * 6.3, q = Math.sqrt(Math.random()) * d.radius, dx = x + Math.cos(a) * q, dy = y + Math.sin(a) * q; fx.add('drop', dx, dy, { z: 3.2 + Math.random(), vz: -11, size: 0.34, life: 0.3, tint: i & 1 ? col : 0x5b4694 }); if (i < 5) fx.splat(dx, dy, 0.5, 0x4a3b72, 0.35); } fb.play('splat', { pan: x / COLS, size: 0.6 }); }
        else if (d.type === 'bomb') { const star = card === 'fallingStar', hard = card === 'sinker' || star; if (star) { fx.stars(x, y, d.radius, 24, 0xffe27a); fx.ring(x, y, d.radius * 1.5, 0xffd84d, 0.6); fx.add('glow', x, y, { z: 1, size: 9, grow: 8, life: 0.35, fade: 1, tint: 0xffe08a }); } fx.add('glow', x, y, { z: 0.8, size: 4, grow: 12, life: 0.2, fade: 1, tint: 0xfff0c0 }); fx.splat(x, y, d.radius * 1.35, col, 1.1); fx.splash(x, y, col, 6.5, 34); fx.ring(x, y, d.radius * 1.1, 0xffffff, 0.3); fx.ring(x, y, d.radius * 0.8, col, 0.45); fx.puff(x, y, hard ? 18 : 12, 1.8); if (hard) { fx.crack(x, y, 3.6); for (let i = 0; i < 14 * fx.density; i++) { const a = Math.random() * 6.3, q = 2 + Math.random() * 5; fx.add('white', x, y, { z: 0.4, vx: Math.cos(a) * q, vy: Math.sin(a) * q, vz: 4 + Math.random() * 6, g: 18, size: 0.3, spin: 9, life: 1.4, fade: 0.3, tint: 0x9d93b8 }); } } this.bump(hard ? 9 : 7, 0.07); fb.play('boom', { pan: x / COLS, size: hard ? 1.4 : 1 }); fb.buzz([30, 30, 20]); }
        else if (d.type === 'frost') { fx.ring(x, y, d.radius, 0xdff6ff, 0.4); fx.puff(x, y, 16, 1.7, 0xdff6ff); for (let i = 0; i < 22 * fx.density; i++) { const a = Math.random() * 6.3, v = 2 + Math.random() * 7; fx.add('flake', x, y, { z: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 2 + Math.random() * 3, g: 6, size: 0.3 + Math.random() * 0.35, life: 0.9, spin: 3, drag: 2, tint: 0xffffff }); } fb.play('frost', { pan: x / COLS }); }
        else if (d.type === 'freeze') { fx.ring(x, y, d.radius, 0xdff6ff, 0.45); fx.ring(x, y, d.radius * 0.6, 0xffffff, 0.3); fx.crack(x, y, d.radius * 1.4); fx.puff(x, y, 18, 1.8, 0xc9efff); fx.add('glow', x, y, { z: 1, size: 5, grow: 9, life: 0.3, fade: 1, tint: 0xb9f0ff }); for (let i = 0; i < 26 * fx.density; i++) { const a = Math.random() * 6.3, v = 2 + Math.random() * 8; fx.add(i % 3 ? 'flake' : 'white', x, y, { z: 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 2 + Math.random() * 5, g: 13, size: 0.26 + Math.random() * 0.3, life: 0.9, spin: 6, tint: i % 2 ? 0xffffff : 0x9fe0ff }); } this.bump(4, 0.04); fb.play('frost', { pan: x / COLS }); fb.play('slam', { pan: x / COLS, size: 0.6 }); }
        else if (d.type === 'cloak' || d.type === 'clone') { const w = d.type === 'cloak' ? 0xffffff : 0xf4f0dc; fx.ring(x, y, d.radius, w, 0.5); fx.ring(x, y, d.radius * 0.7, col, 0.45); fx.stars(x, y, d.radius * 0.95, 20, w); fx.puff(x, y, 9, 1.4, w); for (let i = 0; i < 18 * fx.density; i++) { const a = Math.random() * 6.3, q = Math.sqrt(Math.random()) * d.radius; fx.add('dot', x + Math.cos(a) * q, y + Math.sin(a) * q, { z: 2.4, vz: -1.8, sway: 0.4, size: 0.24, life: 0.9, fade: 0.8, tint: i & 1 ? col : w }); } fb.play('varnish', { pan: x / COLS }); }
        else if (d.type === 'pull') { if (first) { fx.ring(x, y, d.radius, 0xffffff, 0.4); fb.play('whirl', { pan: x / COLS }); } for (let i = 0; i < 3; i++) { const a = Math.random() * 6.3; fx.add('drop', x + Math.cos(a) * d.radius * 0.9, y + Math.sin(a) * d.radius * 0.9, { z: 0.3, vx: -Math.cos(a) * 6 - Math.sin(a) * 3, vy: -Math.sin(a) * 6 + Math.cos(a) * 3, vz: 0.6, size: 0.3, life: 0.5, tint: i ? col : 0xffffff }); } }
        else if (d.type === 'rally') { fx.ring(x, y, d.radius, col, 0.6); fx.ring(x, y, d.radius * 0.6, 0xffffff, 0.4); fx.splash(x, y, col, 4, 16); for (let i = 0; i < 12 * fx.density; i++) { const a = Math.random() * 6.3, q = Math.random() * d.radius; fx.add('chev', x + Math.cos(a) * q, y + Math.sin(a) * q, { z: 0.2, vz: 2.6, size: 0.5, life: 0.7, fade: 0.5, tint: i % 2 ? 0xffffff : 0xffd84d }); } fb.play('rally', { pan: x / COLS }); }
        else if (d.type === 'jam') { fx.ring(x, y, d.radius, 0xff6fa5, 0.45); fx.splat(x, y, d.radius * 0.9, 0xd62a6e, 0.9); fx.splash(x, y, 0xd62a6e, 4.5, 18); fb.play('splat', { pan: x / COLS }); fb.play('bubble', { pan: x / COLS }); }
        else if (d.type === 'fortify') { fx.ring(x, y, d.radius, 0xffd977, 0.5); fx.puff(x, y, 10, 1.3); for (let i = 0; i < 14 * fx.density; i++) { const a = Math.random() * 6.3, q = d.radius * (0.5 + Math.random() * 0.5); fx.add('white', x + Math.cos(a) * q, y + Math.sin(a) * q, { z: 0.2, vx: -Math.cos(a) * 3, vy: -Math.sin(a) * 3, vz: 4, g: 12, size: 0.3, spin: 5, life: 0.6, tint: 0xb3acc6 }); } fb.play('slam', { pan: x / COLS, size: 0.6 }); }
        else if (d.type === 'lock') { fx.ring(x, y, d.radius, 0xffe9a8, 0.45); fx.stars(x, y, d.radius * 0.9, 16, 0xffffff); fb.play('varnish', { pan: x / COLS }); }
        break;
      }
      case 'zap': {
        for (const u of e.hits) { fx.add('bolt', u.x, u.y, { z: 3, size: 1.5, grow: 1, life: 0.2, fade: 0.8 }); fx.add('bolt', u.x + 0.2, u.y, { z: 3, size: 1.1, life: 0.32, fade: 0.9, tint: 0xffe94a }); fx.add('glow', u.x, u.y, { z: 0.8, size: 2.6, grow: 5, life: 0.22, fade: 1, tint: 0xfff3a0 }); fx.splat(u.x, u.y, 1.3, this.color(e.side), 0.8); fx.crack(u.x, u.y, 1.5); }
        if (!e.hits.length) fx.stars(e.x, e.y, 1.5, 8, 0xffe94a); this.bump(5, 0.05); fb.play('zap', { pan: e.x / COLS }); fb.buzz([15, 20, 15]); break;
      }
      case 'chain': {
        const at = (q: { x: number; y: number; up: boolean }) => ({ x: q.x, y: q.y, z: (q.up ? LIFT : 0) + 0.7 }); let a = at(e.path[0]);
        for (const q of e.path.slice(1)) { const b = at(q), n = Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4)); for (let i = 0; i <= n; i++) { const k = i / n, w = Math.sin(k * Math.PI) * 0.35; fx.add('dot', a.x + (b.x - a.x) * k + (Math.random() - 0.5) * w, a.y + (b.y - a.y) * k + (Math.random() - 0.5) * w, { z: a.z + (b.z - a.z) * k + (Math.random() - 0.5) * w, size: 0.3, grow: -0.7, life: 0.26, tint: i % 3 ? 0xffe95a : 0xffffff }); } fx.add('glow', b.x, b.y, { z: b.z, size: 1.8, grow: 3, life: 0.18, fade: 1, tint: 0xfff3a0 }); a = b; }
        fb.play('zap', { pan: e.path[0].x / COLS, size: 0.5 }); break;
      }
      case 'reel': { const n = 9; for (let i = 0; i <= n; i++) fx.add('dot', e.by.x + ((e.unit.x - e.by.x) * i) / n, e.by.y + ((e.unit.y - e.by.y) * i) / n, { z: 0.9, size: 0.16, life: 0.25, tint: 0xf3f6ff }); fx.puff(e.unit.x, e.unit.y, 6, 0.9); fb.play('sweep', { pan: e.unit.x / COLS }); break; }
      case 'gust': {
        const { x, y } = e.unit, a0 = Math.atan2(e.dy, e.dx); for (let i = 0; i < 18 * fx.density; i++) { const q = a0 + (Math.random() - 0.5) * 1.3, v = 7 + Math.random() * 6; fx.add(i % 3 ? 'puff' : 'dot', x + Math.cos(q), y + Math.sin(q), { z: 0.4 + Math.random() * 0.9, vx: Math.cos(q) * v, vy: Math.sin(q) * v, size: 0.5, grow: 1.6, drag: 3, life: 0.42, fade: 1, tint: i % 3 ? 0xffffff : this.color(e.unit.side) }); }
        for (const u of e.hit) fx.puff(u.x, u.y, 4, 0.8); fb.play('sweep', { pan: x / COLS }); break;
      }
      case 'snap': { const { x, y } = e.unit, v = this.units.get(e.unit.id); if (v) v.puppet.root.visible = true; fx.ring(x, y, e.r, 0xffffff, 0.3); fx.crack(x, y, e.r); fx.stars(x, y, e.r * 0.8, 10, 0xffe27a); fx.splat(x, y, e.r, this.color(e.unit.side), 0.7); this.bump(3.5, 0.04); fb.play('slam', { pan: x / COLS, size: 1 }); fb.buzz(20); break; }
      case 'aura': {
        const v = this.units.get(e.unit.id), p = e.unit.def.power!.type, { x, y } = e.unit; if (v) v.anim.special = 1;
        if (p === 'heal') { fx.ring(x, y, e.r, 0x9cff7a, 0.55); fb.play('heal', { pan: x / COLS }); }
        else if (p === 'avenge') { fx.ring(x, y, 1.6, 0xff5a4a, 0.4); fx.stars(x, y, 0.8, 6, 0xffb03a); fb.play('drum', { pan: x / COLS }); }
        else if (p === 'haste') { fx.ring(x, y, e.r, 0xffd84d, 0.45); fx.ring(x, y, e.r * 0.6, 0xffffff, 0.3); fb.play('drum', { pan: x / COLS }); }
        else if (p === 'burn') { fx.ring(x, y, e.r, 0xff8a2a, 0.4); for (let i = 0; i < 6 * fx.density; i++) { const a = Math.random() * 6.3; fx.add('dot', x + Math.cos(a) * e.r * 0.8, y + Math.sin(a) * e.r * 0.8, { z: 0.1, vz: 2.4, size: 0.3, grow: -0.4, life: 0.5, tint: i & 1 ? 0xffc53a : 0xff6a2a }); } }
        else if (p === 'repair') { fx.ring(x, y, e.r, 0xffd84d, 0.4); for (let i = 0; i < 6 * fx.density; i++) fx.add('dot', x + Math.random() - 0.5, y + Math.random() - 0.5, { z: 0.8, vx: Math.random() * 5 - 2.5, vy: Math.random() * 5 - 2.5, vz: 2 + Math.random() * 2, g: 12, size: 0.16, life: 0.4, tint: 0xffe27a }); fb.play('hit', { pan: x / COLS, size: 0.5 }); }
        else if (p === 'banner') { fx.ring(x, y, e.r, 0xff8a2a, 0.55); fx.ring(x, y, e.r * 0.6, 0xffd35a, 0.4); for (let i = 0; i < 9 * fx.density; i++) fx.add('dot', x + Math.random() - 0.5, y + 0.6, { z: 0.6, vx: Math.random() * 5 - 2.5, vy: Math.random() * 3, vz: 2.5 + Math.random() * 3, g: 11, size: 0.18, life: 0.6, tint: i & 1 ? 0xffd35a : 0xff7a2a }); fb.play('hit', { pan: x / COLS, size: 0.8 }); }
        else if (p === 'regrow') { fx.ring(x, y, 1.8, 0x9ce05a, 0.5); for (let i = 0; i < 9 * fx.density; i++) { const a = Math.random() * 6.3; fx.add('dot', x + Math.cos(a), y + Math.sin(a) * 0.7, { z: Math.random() * 1.6, vz: 1.4, size: 0.26, grow: -0.2, life: 0.7, tint: i & 1 ? 0x9ce05a : 0xe7ffb8 }); } }
        else if (p === 'pack') { fx.ring(x, y, 1.4, 0xbfe6ff, 0.35); }
        else if (p === 'bell') { fx.ring(x, y, e.r, 0xffd84d, 0.8); fx.ring(x, y, e.r * 0.66, 0xffe9a8, 0.6); fx.ring(x, y, e.r * 0.33, 0xffffff, 0.4); fb.play('heal', { pan: x / COLS }); }
        else if (p === 'taunt') { fx.ring(x, y, e.r, 0xff5a4a, 0.5); fx.add('bang', x, y, { z: 2.3, vz: 1, size: 0.6, life: 0.6, fade: 0.4, tint: 0xffd0c8 }); fb.play('drum', { pan: x / COLS }); }
        else if (p === 'carry') { fx.puff(x, y, 12, 1.4, 0xe8b45a); fx.ring(x, y, 1.6, 0xffffff, 0.3); for (let i = 0; i < 12 * fx.density; i++) fx.add('white', x, y, { z: 0.8, vx: Math.random() * 8 - 4, vy: Math.random() * 8 - 4, vz: 3 + Math.random() * 4, g: 16, size: 0.24, spin: 8, life: 0.8, tint: i & 1 ? 0xf2bb35 : 0x9c6136 }); fb.play('slam', { pan: x / COLS, size: 0.8 }); }
        else if (p === 'summon') { fx.splash(x, y, this.color(e.unit.side), 3, 12); fx.ring(x, y, 1.4, 0xffffff); fb.play('bubble', { pan: x / COLS }); }
        break;
      }
      case 'blast': { const c = this.color(e.side); fx.ring(e.x, e.y, e.r * 1.2, 0xffffff, 0.3); fx.ring(e.x, e.y, e.r, c, 0.45); fx.splat(e.x, e.y, e.r * 1.1, c, 0.9); fx.crack(e.x, e.y, e.r * 1.4); fx.splash(e.x, e.y, c, 5, 16); fx.puff(e.x, e.y, 9, 1.3); this.bump(4.5, 0.04); fb.play('boom', { pan: e.x / COLS, size: 0.7 }); break; }
      case 'magic': { const at = (u: Unit | null) => { const v = u && this.units.get(u.id); return u ? { x: u.x, y: u.y, z: v?.lift ?? 0, tall: v?.tall ?? 1.6 } : null; }, own = e.unit && this.units.get(e.unit.id); if (own && !['freeze', 'root', 'finish', 'cloak', 'reveal', 'reflect'].includes(e.kind)) own.anim.special = 1; if (e.kind === 'reflect') for (const u of match.units) if (u.def.power?.type === 'reflect' && u.side === e.side && Math.hypot(u.x - e.x, u.y - e.y) < 0.5) { const m = this.units.get(u.id); if (m) m.anim.special = 1; } showMagic(e, { fx, fb, col: this.color(e.side), foe: this.color(1 - e.side), bump: (a, f) => this.bump(a, f), at }); break; }
      case 'towerDown': {
        const { x, y } = e.unit, c = this.color(e.unit.side), mine = this.color(1 - e.unit.side);
        fx.add('glow', x, y, { z: 1.4, size: 6, grow: 10, life: 0.28, fade: 1 }); for (const [r, q, w] of [[2.2, 0.3, 0xffffff], [3.6, 0.5, c], [5, 0.75, mine]] as const) fx.ring(x, y, r, w, q);
        fx.splat(x, y, 4.2, mine, 1.4); fx.splash(x, y, c, 8, 34); fx.splash(x, y, mine, 6, 22); fx.puff(x, y, 16, 2); fx.crack(x, y, 3.4); for (let i = 0; i < 16 * fx.density; i++) { const a = Math.random() * 6.3, q = 3 + Math.random() * 5; fx.add('white', x, y, { z: 1.5, vx: Math.cos(a) * q, vy: Math.sin(a) * q * 0.7, vz: 4 + Math.random() * 6, g: 16, size: 0.2 + Math.random() * 0.25, spin: Math.random() * 20 - 10, life: 1.5, fade: 0.3, tint: i % 3 ? 0xd99a5b : c }); }
        this.bump(11, 0.12); fb.play('boom', { pan: x / COLS }); fb.play('openEpic', { pan: x / COLS }); fb.buzz([50, 40, 80]); break;
      }
      case 'splat': { fx.splat(e.x, e.y, e.r * 1.25, this.color(e.side), 0.9); if (e.r > 2) { fx.splash(e.x, e.y, this.color(e.side), 6, 24); fb.play('boom', { pan: e.x / COLS, size: 0.7 }); } break; }
      case 'end': { if (e.result.winner !== null) { for (const u of match.units) { const v = this.units.get(u.id); if (v) v.mood = u.side === e.result.winner ? 1 : -1; } } break; }
    }
    void match;
  }
  /** Every class lands in its own way: Tanks shake the ground, Melee cuts in, Ranged takes aim, Buildings dig in. */
  private arrive(card: CardId, x: number, y: number, side: number): void {
    const fx = this.fx, cls = CARDS[card].cls, c = this.color(side), f = side === 0 ? -1 : 1;
    if (cls === 'tank') { fx.crack(x, y, 2.2); fx.add('block', x, y, { z: 0.6, vz: 1.4, size: 1.1, grow: 0.5, life: 0.6, fade: 0.5 }); fx.ring(x, y, 2, 0xffffff, 0.35); }
    else if (cls === 'melee') for (const q of [-0.7, 0.7]) fx.add('slash', x, y + f * 0.3, { z: 0.5, size: 1.7, grow: 3, life: 0.26, fade: 0.8, angle: (f * Math.PI) / 2 + q, tint: q < 0 ? 0xffffff : c });
    else if (cls === 'support') { fx.ring(x, y, 2.4, 0xfff2a8, 0.6); fx.stars(x, y, 1.6, 10, 0xffffff); }
    else if (cls === 'ranged') { fx.add('reticle', x, y, { ground: true, size: 3.4, grow: -5.5, life: 0.42, fade: 0.3, spin: 3, tint: 0xffffff }); fx.add('chev', x, y + f * 1.1, { vy: f * 2.6, size: 0.9, life: 0.45, fade: 0.7, angle: f < 0 ? 0 : Math.PI, tint: c }); }
    else { fx.crack(x, y, 2.4); fx.puff(x, y, 12, 1.4); fx.spray(x, y, 0, f, c, 8); }
  }
  /** Turns towards whatever this blow is aimed at and picks the next move of its combination. */
  private prepare(v: UnitView, u: Unit, x: number, y: number, next = true): void {
    v.aimX = x; v.aimY = y; if (next) { const p = u.def.power; v.anim.combo = p?.type === 'sweep' ? u.hits % p.every! : u.hits % 2; }
  }
  /** Weapon trail: a bright arc with the team color behind it. */
  private slash(u: Unit, x: number, y: number, size: number): void {
    const q = Math.atan2(y - u.y, x - u.x), bx = x - Math.cos(q) * 0.5, by = y - Math.sin(q) * 0.5;
    this.fx.add('slash', bx - Math.cos(q) * 0.2, by - Math.sin(q) * 0.2, { z: 0.8, size: size * 1.15, grow: 2.2, life: 0.24, fade: 0.9, angle: q, tint: this.color(u.side) }); this.fx.add('slash', bx, by, { z: 0.8, size, grow: 2.5, life: 0.15, fade: 0.7, angle: q });
  }
  private popup(id: number, amount: number, x: number, y: number, z: number, big: boolean, tag: DamageTag = 'normal'): void {
    // Quick hits on the same character add up in one number instead of piling up.
    const same = this.popups.find((p) => p.id === id && p.life > 0.38);
    if (same) { same.sum += amount; same.life = 0.7; same.y = y; same.z = z; same.size = Math.min(0.85, same.size * 1.08); return; }
    if (this.popups.length > 26) return;
    this.popups.push({ x: x + (Math.random() - 0.5) * 0.7, y, z, life: 0.7, dx: (Math.random() - 0.5) * 0.8, id, sum: amount, size: big ? 0.85 : tag === 'strong' ? 0.7 : tag === 'armor' ? 0.46 : 0.56, tint: tag === 'strong' || tag === 'ram' ? 0xffa53a : tag === 'armor' ? 0xb9cdf5 : big ? 0xffd84d : 0xffffff });
  }

  // ---------------------------------------------------------------- markers

  /** Flat picture on the floor, in tiles. */
  private decal(name: FxName, x: number, y: number, w: number, h: number, tint: number, alpha = 1, rot = 0): void { this.fx.floor.put(name, wx(x), 0.02, wz(y), w, h, tint, alpha, rot); }
  /** Circle on the floor of radius r tiles: soft inside, crisp edge. */
  private circle(x: number, y: number, r: number, tint: number, fill: number, edge: number, edgeTint = 0xffffff): void { if (fill) this.decal('disc', x, y, r * 2.08, r * 2.08, tint, fill); if (edge) this.decal('line', x, y, r * 2.1, r * 2.1, edgeTint, edge); }
  private bar(x: number, y: number, w: number, h: number, color: number, alpha = 1): void { this.hud.put('white', x + w / 2, y + h / 2, 0, w, h, color, alpha); }
  private icon(name: FxName, x: number, y: number, size: number): void { this.hud.put(name, x, y, 0, size, size, 0xffffff); }

  /**
   * Who is after whom. A small arrow at the feet points from every fighter to its opponent; brackets mark enemies your
   * characters are attacking, and your own characters under fire from a distance. Aimed shots show a dotted line.
   */
  private drawTargets(match: Match): void {
    const mark = new Map<number, number>();
    for (const u of match.units) {
      const t = u.target, v = this.units.get(u.id); if (!t || t.dead || !v || u.deploy > 0) continue; const tv = this.units.get(t.id); if (!tv) continue;
      const looked = this.inspect === u.id, dx = tv.prevX - v.prevX, dy = tv.prevY - v.prevY, len = Math.hypot(dx, dy) || 1, q = Math.atan2(dy, dx);
      if (u.combat) { const s = u.def.count > 1 ? 0.5 : 0.8, r = u.def.radius * 1.25 + 0.3 + (u.windup > 0 ? 0.12 : 0); this.decal('arrow', v.prevX + Math.cos(q) * r, v.prevY + Math.sin(q) * r, s, s, this.color(u.side), 1, q); if (u.side === 0 || u.def.range > 1) mark.set(t.id, u.side); }
      if (looked || (u.combat && u.windup > 0 && u.def.range > 1)) { const gap = 0.62, from = v.lift + v.tall * 0.5, to = tv.lift + tv.tall * 0.45, n = Math.floor(len / gap), shift = (this.time * 2.4) % 1; for (let i = 1; i < n; i++) { const k = (i + shift) / (n + 1); this.fx.air.put('dot', wx(v.prevX + dx * k), from + (to - from) * k, wz(v.prevY + dy * k), 0.2, 0.2, u.side === 0 ? 0xffffff : 0xffb0a8, 0.85); } }
    }
    for (const u of match.units) { const side = mark.get(u.id), v = this.units.get(u.id); if (side === undefined || !v) continue; const w = (u.def.radius * 2 + 1) * (1 + Math.sin(this.time * 9) * 0.03); this.decal('reticle', v.prevX, v.prevY, w, w, side === 0 ? 0xffe27a : 0xff4a5c, 0.95); }
  }
  /** Where a shot leaves the character aiming in direction (dx, dy). */
  private muzzle(v: UnitView, dx: number, dy: number): { x: number; y: number; z: number } {
    const [out, up, side] = MUZZLE[v.card] ?? [0.5, 0.75, 0], s = v.scale; return { x: v.prevX + dx * out * s + dy * side * s, y: v.prevY + dy * out * s - dx * side * s, z: v.lift + up * s };
  }

  /** The character under a tap, if any. */
  unitAt(match: Match, x: number, y: number): Unit | null {
    const at = this.cam.at(x, y); let best: Unit | null = null, bd = 1.5;
    for (const u of match.units) { const v = this.units.get(u.id); if (!v) continue; const p = this.cam.at(u.x, u.y, v.lift + v.tall * 0.45), d = Math.hypot(p.x - at.x, (p.y - at.y) * 0.8) / p.k; if (d < bd) { bd = d; best = u; } }
    return best;
  }

  // ---------------------------------------------------------------- frame

  /** dt = real seconds since the last frame, simDt = battle seconds, alpha = position between two simulation steps. */
  frame(match: Match, dt: number, simDt: number, alpha: number): number {
    this.time += dt; this.frameNo++; const was = this.slow; this.slow += ((dt > 0.027 ? 1 : 0) - this.slow) * 0.02;
    if (this.slow > 0.6 && was <= 0.6 && this.renderer.shadowMap.enabled) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.size(this.cam.width, this.cam.height); }
    const fx = this.fx; fx.density = (this.reducedMotion ? 0.4 : 1) * (this.slow > 0.5 ? 0.5 : 1); fx.floor.begin(); fx.air.begin(); this.hud.begin();
    this.ground.update(dt, this.time, match.grid, match.lockUntil, match.hold, match.touched, match.time, this.changed); this.world.update(this.reducedMotion ? 0 : this.time);
    // Bubbles in the attacker's color rise wherever ground is being broken right now.
    if (simDt > 0) for (let k = 0; k < 14 * fx.density; k++) { const i = (Math.random() * match.hold.length) | 0; if (match.time - match.touched[i] < 0.7 && match.hold[i] < 0.95) fx.add('dot', (i % COLS) + Math.random(), Math.floor(i / COLS) + Math.random(), { z: 0.05, vz: 1.2, size: 0.16 + Math.random() * 0.14, grow: -0.2, life: 0.45, tint: this.color(1 - match.grid[i]) }); }
    for (const t of this.changed) if (Math.random() < 0.16 * fx.density) fx.splash((t % COLS) + 0.5, Math.floor(t / COLS) + 0.5, this.color(match.grid[t]), 1.5, 1);
    // Sparks, petals, sand or snow, whatever this arena has in the air.
    if (!this.reducedMotion && Math.random() < this.world.look.air.rate * fx.density) { const air = this.world.look.air, fall = air.up < 0, [x, y, z] = this.world.vents[(Math.random() * this.world.vents.length) | 0]; fx.add('dot', x + Math.random() - 0.5, y + (z ? 0 : Math.random() * 6 - 3), { z: fall ? 3.2 : z, vz: air.up * (1 + Math.random()), vx: Math.random() - 0.5, sway: 0.25, size: air.size * (0.8 + Math.random() * 0.9), life: fall ? 2.6 : 1.6, fade: 0.6, tint: air.tint }); }

    for (const v of this.units.values()) v.missing = true; this.barJobs.length = 0;
    for (const u of match.units) { if (!this.units.has(u.id)) { const v = this.addView(u); v.anim.spawn = 1; v.barHp = v.anim.swell = u.hp / u.maxHp; v.anim.turn = u.side === 0 ? Math.PI : 0; } this.drawUnit(u, match, simDt, alpha); }
    for (const [id, v] of this.units) {
      if (!v.missing) continue; if (!v.dying) { v.dying = true; v.anim.death = 0.001; }
      v.anim.death += dt / (v.tall > 2 ? 0.95 : 0.65); v.anim.t += dt; v.flashT -= dt; v.anim.hit = 0; if (v.anim.death >= 1) { v.dispose(); this.units.delete(id); continue; }
      // Thrown by the last blow: up, away, and down again.
      const q = Math.min(1, v.anim.death * 1.5), away = 1 - (1 - q) * (1 - q); v.lift = v.lift * 0.88; v.draw(v.prevX + v.flyX * away, v.prevY + v.flyY * away, v.lift + (v.flyX || v.flyY ? Math.sin(q * Math.PI) * 0.9 : 0), dt);
    }
    this.drawTargets(match); this.drawBars(dt); this.drawShots(match, dt, alpha); this.drawMarks(match, dt); this.drawGhost(dt);
    let n = 0;
    for (const p of this.popups) {
      p.life -= dt; if (p.life <= 0) continue; this.popups[n++] = p; p.x += p.dx * dt; const q = this.cam.at(p.x, p.y, p.z + (1 - Math.pow(p.life / 0.7, 3)) * 1.1), s = p.size * q.k * (1 + Math.max(0, p.life - 0.6) * 3), text = String(p.sum), a = Math.min(1, p.life * 4);
      for (let i = 0; i < text.length; i++) this.hud.put(('n' + text[i]) as FxName, q.x + (i - (text.length - 1) / 2) * s * 0.62, q.y, 0, s, s * 1.37, p.tint, a);
    }
    this.popups.length = n;
    if (this.confettiFor >= 0 && !this.reducedMotion && Math.random() < 0.5) { const p = this.pals[this.confettiFor]; fx.confetti(COLS, [num(p.base), num(p.light), 0xffffff, 0xffc93c]); }
    fx.update(dt); fx.floor.end(); fx.air.end(); this.hud.end();
    const eye = this.cam.eye, { x, y, z } = eye.position;
    if (this.shake > 0.05) { const k = this.shake * 0.03; eye.position.set(x + (Math.random() - 0.5) * k, y + (Math.random() - 0.5) * k, z); this.shake *= Math.exp(-dt * 11); }
    // Big crowds: shadows are redrawn every second frame, which nobody can see and saves a third of the drawing.
    const sm = this.renderer.shadowMap; sm.autoUpdate = match.units.length < 16 && this.slow < 0.4; if (!sm.autoUpdate && (this.frameNo & 1) === 0) sm.needsUpdate = true;
    this.renderer.render(this.scene, eye); eye.position.set(x, y, z);
    return this.changed.length;
  }

  private drawUnit(u: Unit, match: Match, dt: number, alpha: number): void {
    const v = this.units.get(u.id)!; v.missing = false; const a = v.anim, def = u.def, building = def.kind === 'building', fx = this.fx;
    const x = u.px + (u.x - u.px) * alpha, y = u.py + (u.y - u.py) * alpha, moved = v.fresh ? 0 : Math.hypot(x - v.prevX, y - v.prevY), speed = dt > 0 ? moved / dt : 0; v.fresh = false;
    const under = u.deploy > 0 && def.power?.type === 'burrow'; if (under) { v.puppet.root.visible = false; v.prevX = x; v.prevY = y; a.spawn = 0.35; if (Math.random() < 0.5 && dt > 0) { fx.add('white', x + Math.random() - 0.5, y + Math.random() - 0.5, { vz: 2 + Math.random() * 3, g: 14, size: 0.2, spin: 6, life: 0.8, tint: 0x9a7a5c }); fx.puff(x, y, 1, 0.5, 0xc9a98a); } this.decal('crack', x, y, 1.6, 1.6, 0xffffff, 0.8, this.time * 0.2); return; }
    // Somebody else's trap is nobody's business until it snaps.
    const trap = def.power?.type === 'trap'; if (trap && u.side === 1) { v.puppet.root.visible = false; a.spawn = 1; v.prevX = x; v.prevY = y; return; }
    a.t += dt; if (a.spawn < 1) a.spawn = Math.min(1, a.spawn + dt / 0.65);
    const frozen = match.time < u.slowUntil, stunned = match.time < u.stunUntil, hasty = match.time < u.hasteUntil; if (v.holdT > 0) v.holdT -= dt; const go = v.holdT > 0 ? 0 : dt; // contact pause
    if (match.time < u.iceUntil) a.t -= dt; // caught in the ice: not a finger moves
    a.walk += ((u.moving && speed > 0.12 ? 1 : 0) - a.walk) * Math.min(1, dt * 11); if (dt > 0) a.step += Math.min(moved, 0.3) * v.pace;
    a.run += ((u.moving && (speed > def.speed * 1.08 || (u.target && !u.combat) || u.defending >= 0) ? 1 : 0) - a.run) * Math.min(1, dt * 6);
    if (a.guard > 0) a.guard = Math.max(0, a.guard - dt * 3);
    if (v.leapT > 0) { v.leapT += dt / 0.42; if (v.leapT >= 1 || u.combat) { fx.puff(x, y, 4, 0.7); v.leapT = 0; } else if (Math.random() < 0.7) fx.add('dot', x, y, { z: 0.5 + a.leap, size: 0.5, grow: -1.1, life: 0.3, tint: this.color(u.side) }); } a.leap = v.leapT;
    if (def.heavy && !building && a.walk > 0.5) { const f = Math.floor(a.step / Math.PI); if (f !== v.foot) { v.foot = f; fx.puff(x, y, 3, 0.8); } } // heavy characters land every step
    if (def.power?.type === 'charge' && u.run >= def.power.runUp! && Math.random() < 0.6) fx.add('puff', x, y, { z: 0.2, vz: 0.6, size: 0.7, grow: 1, life: 0.4, fade: 1, tint: 0xffe0c0 });
    if (a.wind > 0) a.wind = u.windup > 0 ? Math.min(1, a.wind + dt / Math.max(0.05, v.windTotal)) : 0; if (a.rel < 1) a.rel = Math.min(1, a.rel + go / v.relTotal); if (a.hit > 0) a.hit = Math.max(0, a.hit - go * 4.6); v.flashT -= dt;
    a.stance += ((u.combat ? 1 : 0) - a.stance) * Math.min(1, dt * 9); if (a.alert > 0) a.alert = Math.max(0, a.alert - dt * 3.2); if (a.cheer > 0) a.cheer = Math.max(0, a.cheer - dt * 1.7); if (v.mood > 0 && a.cheer <= 0) a.cheer = 1; if (v.mood < 0) a.sad += (1 - a.sad) * Math.min(1, dt * 12);
    const settle = Math.exp(-dt * 11); v.kickX *= settle; v.kickY *= settle; if (a.special > 0) a.special = Math.max(0, a.special - dt * (def.power?.type === 'sweep' ? 2.2 : 1.6));
    if (u.card === 'sponge') { const want = Math.min(1, u.absorbed / 45); if (want > a.swell + 0.02 && a.special <= 0) a.special = 0.5; a.swell += (want - a.swell) * Math.min(1, dt * 3); }
    else if (def.tower) { a.swell += (u.hp / u.maxHp - a.swell) * Math.min(1, dt * 5); if (a.swell < 0.4 && Math.random() < dt * 6) fx.add(Math.random() < 0.5 ? 'puff' : 'dot', x + (Math.random() - 0.5) * 1.4, y, { z: 1 + Math.random() * 1.5, vz: 1, size: 0.4, life: 0.8, fade: 1, tint: Math.random() < 0.5 ? 0x5a4c74 : 0xff9a3a }); }
    else if (building) a.swell = u.paintRadius / 3;
    // Turns its whole body towards what it is doing. Towers and mortars turn only the barrel.
    const foe = u.target && !u.target.dead && (u.combat || building || u.def.power?.type === 'heal') ? u.target : null, busy = a.wind > 0 || a.rel < 0.5;
    const tx = foe ? foe.x : busy ? v.aimX : x, ty = foe ? foe.y : busy ? v.aimY : y, home = u.side === 0 ? Math.PI : 0;
    if (building) v.turn(Math.hypot(tx - x, ty - y) > 0.1 ? Math.atan2(tx - x, ty - y) : home + Math.sin(a.t * 0.7) * 0.7, dt, foe || busy ? 13 : 2.5);
    else if (Math.hypot(tx - x, ty - y) > 0.1) v.face(Math.atan2(tx - x, ty - y), dt, 14); else if (u.moving && speed > 0.2) v.face(Math.atan2(u.vx, u.vy), dt, 9);
    const now = match.time, iced = now < u.iceUntil, webbed = now < u.rootUntil, hid = u.cloakUntil > 0, mark = now < u.markUntil, burning = !!u.fire, sharp = now < u.mightUntil;
    v.tint(iced ? 0x7fd0ff : u.copy ? (u.card === 'duneDjinn' ? 0xe9d2ff : 0xcfe4ff) : burning ? 0xffc09a : frozen ? 0x9fd8ff : hasty ? 0xffe6a0 : 0xffffff);
    if (frozen && Math.random() < dt * 2.5) fx.add('flake', x + Math.random() - 0.5, y, { z: 0.8 + Math.random(), vz: -0.5, size: 0.3, life: 0.6, spin: 2 }); if (hasty && a.walk > 0.5 && Math.random() < dt * 9) fx.add('chev', x, y, { z: 0.2, vz: 1.4, size: 0.36, life: 0.35, tint: 0xffd84d }); if (stunned && !iced) for (let i = 0; i < 3; i++) { const q = this.time * 5 + i * 2.1; fx.air.put('star', wx(x) + Math.cos(q) * 0.5, v.lift + v.tall * 1.05, wz(y) + Math.sin(q) * 0.5, 0.42, 0.42, 0xffe94a); }
    if (def.power?.type === 'rage' && hp0(u) < 0.6 && Math.random() < dt * 12 * (1 - hp0(u))) fx.add('dot', x + (Math.random() - 0.5) * 0.8, y, { z: 1.6, vz: 1.4, size: 0.24, grow: -0.3, life: 0.45, tint: 0xff4a3a }); if (u.card === 'fizz' && Math.random() < dt * 22) fx.add('dot', x, y, { z: 1, vx: Math.random() * 2 - 1, vy: Math.random() * 2 - 1, vz: 1.5, size: 0.18, grow: -0.3, life: 0.3, tint: 0xffc53a });
    if (u.card === 'slagheart' && Math.random() < dt * 8) fx.add('dot', x + Math.random() - 0.5, y, { z: 1.4, vz: 1.6, size: 0.22, grow: -0.25, life: 0.6, tint: 0xff8a2a }); if (u.card === 'cinders' && Math.random() < dt * 7) fx.add('dot', x, y, { z: v.lift + 0.6, vz: 0.6, size: 0.2, grow: -0.3, life: 0.4, tint: 0xffa53a });
    v.prevX = x; v.prevY = y; v.lift = def.flying ? LIFT * Math.min(1, a.spawn * 1.2) : a.leap > 0 ? Math.sin(a.leap * Math.PI) * 0.75 : 0;
    // Ring under the feet: whose character this is, at a glance. It swells with every attack that is being prepared.
    const ring = def.tower ? 0 : building ? 2.6 : def.radius * 2 + 0.6, pop = Math.min(1, a.spawn * 2), flare = 1 + (a.wind > 0 ? a.wind * 0.2 : 0); if (this.inspect === u.id) { const q = (ring || 3) * (1.3 + Math.sin(this.time * 6) * 0.05); this.decal('baseA', x, y, q, q, 0xffffff, 0.95); }
    if (ring) this.decal(u.side === 0 ? 'baseA' : 'baseB', x, y, ring * pop * flare, ring * pop * flare, this.color(u.side), def.count > 1 ? 0.75 : 0.95); this.decal('shadow', x, y, (def.radius * 2 + 0.7) * 1.25, (def.radius * 2 + 0.7) * 1.25, 0xffffff, def.flying ? 0.9 : 0.75);
    if (def.power?.type === 'chillAura' || def.power?.type === 'burn') { const r = def.power.radius! + def.radius; this.circle(x, y, r * pop, def.power.type === 'burn' ? 0xff8a2a : 0xbfeaff, 0.16 + Math.sin(this.time * 3) * 0.03, 0.3, def.power.type === 'burn' ? 0xffb03a : 0xffffff); }
    // On the move: a chevron runs ahead of the feet, so you can read where everyone is going.
    if (u.moving && speed > 0.25 && !u.combat && def.count === 1) { const q = Math.atan2(u.vy, u.vx), r = def.radius + 0.75 + ((this.time * 1.6 + u.id * 0.37) % 1) * 0.35; this.decal('chev', x + Math.cos(q) * r, y + Math.sin(q) * r, 0.62, 0.5, u.state === 'approaching' || u.state === 'defending' ? 0xffe27a : 0xffffff, 0.8, q + Math.PI / 2); }
    if (iced) { const n = def.tower ? 7 : 5, R = def.radius + 0.35; for (let i = 0; i < n; i++) { const q = (i / n) * 6.283 + u.id; fx.air.put('flake', wx(x + Math.cos(q) * R), v.lift + 0.25 + (i % 3) * v.tall * 0.3, wz(y + Math.sin(q) * R), 0.55, 0.55, i & 1 ? 0xffffff : 0xb9ecff, 0.95); } this.circle(x, y, R + 0.25, 0xaee6ff, 0.55, 0.9); }
    if (webbed) { this.decal('swirl', x, y, def.radius * 2 + 1.3, def.radius * 2 + 1.3, 0xffffff, 0.9, u.id); for (let i = 0; i < 6; i++) { const q = i * 1.05, R = def.radius + 0.5; for (let k = 1; k < 5; k++) fx.air.put('dot', wx(x + Math.cos(q) * R * (1 - k * 0.17)), k * 0.2 * v.tall * 0.6, wz(y + Math.sin(q) * R * (1 - k * 0.17)), 0.13, 0.13, 0xffffff, 0.95); } }
    if (mark) { const q = def.radius * 2 + 1.1; this.decal('line', x, y, q, q, 0xff5a8a, 0.8 + Math.sin(this.time * 8) * 0.2); fx.air.put('pressed', wx(x), v.lift + v.tall * 1.32, wz(y), 0.46, 0.46, 0xffffff); }
    if (burning && Math.random() < dt * 16) fx.add('dot', x + (Math.random() - 0.5) * (def.radius * 2 + 0.3), y + 0.1, { z: v.lift + Math.random() * v.tall * 0.7, vz: 2, size: 0.34, grow: -0.55, life: 0.45, tint: Math.random() < 0.5 ? 0xffc53a : 0xff6a2a });
    if (sharp && Math.random() < dt * 8) fx.add('spark', x + (Math.random() - 0.5) * 0.9, y, { z: v.lift + v.tall * (0.4 + Math.random() * 0.4), size: 0.5, life: 0.25, fade: 1, tint: 0xffb347 });
    if (hid && Math.random() < dt * 7) fx.add('star', x + (Math.random() - 0.5) * 1.1, y, { z: v.lift + Math.random() * v.tall, vz: 0.5, size: 0.24, life: 0.5, fade: 1, tint: 0xffffff });
    if (building && u.stunUntil > match.time && !iced) { this.circle(x, y, def.radius + 0.75, 0xd62a6e, 0.5, 0.9, 0xff9cc2); if (Math.random() < dt * 5) fx.add('drop', x + (Math.random() - 0.5) * def.radius * 2, y + def.radius * 0.6, { z: v.tall * (0.3 + Math.random() * 0.6), vz: -0.7, size: 0.34, life: 0.8, tint: 0xd62a6e }); }
    if (u.rustUntil > match.time && Math.random() < dt * 9) fx.add('dot', x + (Math.random() - 0.5) * def.radius * 2, y, { z: v.tall * Math.random(), vz: -0.5, size: 0.2, life: 0.7, fade: 1, tint: i2(Math.random()) });
    if (u.coatUntil > match.time) { const n = 7, R = def.radius + 0.55; for (let i = 0; i < n; i++) { const q = this.time * 0.9 + (i / n) * Math.PI * 2; fx.air.put('white', wx(x + Math.cos(q) * R), 0.55 + (i % 3) * 0.4 + Math.sin(this.time * 2 + i) * 0.08, wz(y + Math.sin(q) * R), 0.46, 0.32, i & 1 ? 0xb3acc6 : 0xd8d2e4); } this.decal('baseA', x, y, R * 2.4, R * 2.4, 0xffe9a8, 0.8); }
    if (u.shieldUntil > match.time) { const q = (ring || 3) * 1.3; this.decal('baseA', x, y, q, q, 0xffe9a8, 0.9); if (Math.random() < dt * 4) fx.stars(x, y - 0.4, 0.6, 1, 0xffe9a8); }
    // Close fighters throw themselves at the target and recoil when hit, so both sides of a fight move together.
    let sx = x + v.kickX, sy = y + v.kickY; if ((foe || busy) && !def.projectile && !building) { const reach = Math.max(-0.35, swing(a)) * (def.cls === 'tank' ? 0.25 : 0.42), l = Math.hypot(tx - x, ty - y) || 1; sx += ((tx - x) / l) * reach; sy += ((ty - y) / l) * reach; }
    // In a crowd, characters that are only walking move their limbs every other frame. Positions still update every frame.
    v.puppet.root.visible = true; v.fade(trap ? 0.62 : hid ? (u.side === 0 ? 0.5 : 0.24) : u.copy ? 0.78 : 1); v.draw(sx, sy, v.lift, dt, a.wind > 0 || a.rel < 1 || a.hit > 0 || a.spawn < 1 || match.units.length < CROWD || ((this.frameNo + u.id) & 1) === 0);
    const hp = Math.max(0, u.hp / u.maxHp); v.barHp += (hp - v.barHp) * Math.min(1, dt * 6);
    if (a.spawn > 0.5 && (def.count === 1 || v.showBar)) { const p = this.cam.at(sx, sy, v.lift + v.tall * (def.tower ? 1.04 : 1.12)), w = (def.count > 1 ? 0.95 : def.tower ? 2.5 : Math.max(1.35, def.radius * 2)) * p.k, h = Math.max(3.5, this.tw * (def.count > 1 ? 0.17 : def.tower ? 0.34 : 0.23)); this.barJobs.push({ v, u, x: p.x - w / 2, y: p.y - h, w, h }); }
  }
  /** Health bars, moved apart where characters stand close together. */
  private drawBars(dt: number): void {
    const tw = this.tw, jobs = this.barJobs.sort((a, b) => b.y - a.y), ease = Math.min(1, dt * 10), top: { x: number; y: number; w: number; h: number }[] = [];
    for (const j of jobs) {
      const { v, u, w, h, x: bx } = j, pad = u.def.count === 1 ? tw * 0.4 : 1; let want = j.y;
      for (const o of top) if (bx - pad < o.x + o.w && bx + w + pad > o.x && want + h + 3 > o.y && want < o.y + o.h + 3) want = o.y - h - 5;
      v.barLift += (j.y - want - v.barLift) * ease; top.push({ x: bx - pad, y: want, w: w + pad * 2, h: h + (u.def.lifetime ? 5 : 0) });
      const by = j.y - v.barLift, hp = Math.max(0, u.hp / u.maxHp);
      this.bar(bx - 1.5, by - 1.5, w + 3, h + 3, v.flashT > 0 ? 0xffffff : 0x1d1130); this.bar(bx, by, w, h, 0x54426e); this.bar(bx, by, w * v.barHp, h, 0xfff4dd); this.bar(bx, by, w * hp, h, this.color(u.side)); this.bar(bx, by, w * hp, h * 0.4, 0xffffff, 0.32);
      if (u.def.count === 1) {
        const s = Math.max(12, Math.min(22, tw * 0.74)), cls = u.def.cls; if (cls === 'tank' || cls === 'melee' || cls === 'ranged') this.icon(cls, bx - s * 0.36, by + h / 2, s);
        const state: FxName | null = u.state === 'defending' ? 'block' : u.pressed && u.combat ? 'pressed' : null; if (state) this.icon(state, bx + w + s * 0.36, by + h / 2, s);
      }
      if (u.def.lifetime) { this.bar(bx - 1.5, by + h + 1, w + 3, 4, 0x1d1130); this.bar(bx, by + h + 1.5, w * Math.max(0, Math.min(1, 1 - (u.age - u.extraLife) / u.def.lifetime)), 2.4, 0xffc93c); }
    }
  }
  private drawShots(match: Match, dt: number, alpha: number): void {
    // A shot can vanish without landing (the tutorial clears the field), so views follow the match, not only events.
    if (this.shots.size > match.shots.length) for (const [id, v] of this.shots) if (!match.shots.some((q) => q.id === id)) { v.root.removeFromParent(); this.shots.delete(id); }
    for (const s of match.shots) {
      const v = this.shots.get(s.id); if (!v) continue; const k = Math.min(1, (s.t + alpha / 30) / s.total), kind = v.kind, to = s.target ? (s.target.def.flying ? LIFT + 0.5 : Math.min(1, s.target.def.radius + 0.3)) : 0.2, lob = s.def.lob;
      const height = (q: number) => v.z + (to - v.z) * q + (lob ? Math.sin(q * Math.PI) * (kind === 'shell' ? 4.5 : 1.2) * (0.6 + s.total) : kind === 'blob' || kind === 'cannon' || kind === 'breath' ? Math.sin(q * Math.PI) * 0.6 : 0);
      const gx = v.x + (s.tx - v.x) * k, gy = v.y + (s.ty - v.y) * k, gz = height(k), r = v.root; r.position.set(wx(gx), gz, wz(gy)); if (k < 0.97) { const n = k + 0.02; r.lookAt(wx(v.x + (s.tx - v.x) * n), height(n), wz(v.y + (s.ty - v.y) * n)); } if (kind === 'star') { v.spin += dt * 11; r.rotateZ(v.spin); } if (kind === 'note') r.rotation.set(0, Math.sin(this.time * 9) * 0.4, 0); if (kind === 'boomerang') { v.spin += dt * 20; r.rotation.set(0, v.spin, 0); } else if (lob && kind !== 'bolt') { v.spin += dt * 7; r.rotateX(v.spin); }
      this.decal('shadow', gx, gy, lob ? 0.9 : 0.6, lob ? 0.9 : 0.6, 0xffffff, 0.8); if (lob) { const q = (s.def.splash ?? 1) * (0.5 + 0.5 * k); this.circle(s.tx, s.ty, q, this.color(s.side), 0.35 * k, 0.4 + 0.5 * k); }
      if (kind === 'hook' || kind === 'lure') { const n = 10; for (let i = 0; i < n; i++) { const q = (i / n) * k; this.fx.air.put('dot', wx(v.x + (s.tx - v.x) * q), height(q), wz(v.y + (s.ty - v.y) * q), 0.14, 0.14, 0xb9c3dc); } }
      else if (kind !== 'needle' && kind !== 'nib' && Math.random() < (kind === 'cannon' || kind === 'shell' || kind === 'breath' ? 0.95 : 0.5) * this.fx.density) this.fx.add(kind === 'ice' ? 'flake' : 'dot', gx, gy, { z: gz, size: kind === 'cannon' || kind === 'shell' ? 0.42 : 0.26, grow: -0.7, life: 0.36, tint: kind === 'ice' ? 0xdff8ff : kind === 'breath' ? 0x7a5cd0 : kind === 'wisp' || kind === 'star' ? 0xfff2a8 : kind === 'fire' || kind === 'coal' ? 0xff9a3a : kind === 'skull' ? 0x4fe6cf : kind === 'web' ? 0xffffff : kind === 'sand' ? 0xe6c88a : kind === 'spark' ? 0xffe95a : this.color(s.side) });
    }
  }
  private drawMarks(match: Match, dt: number): void {
    let n = 0;
    for (const m of this.spellMarks) {
      m.t += dt; const d = CARDS[m.card].spell!, c = this.color(m.side), p = m.prop!, a = this.propAnim; a.t = m.t * (m.card === 'rumble' ? 1.55 : 1.4); a.spawn = 1; m.beat = Math.max(0, (m.beat ?? 0) - dt * 4); p.root.visible = true; p.reset(); pose(m.card, p.joints, a, false, false);
      if (!m.done) {
        const k = Math.min(1, m.t / m.total), falls = d.type === 'bomb' && m.card !== 'rumble' && m.card !== 'inkCloud'; this.circle(m.x, m.y, m.r * (1 + Math.sin(m.t * 22) * 0.02), c, 0.45, 0.95); this.circle(m.x, m.y, m.r * k, c, 0.5, 0.9);
        const z = m.card === 'whirlpool' || m.card === 'rumble' ? -1.6 * (1 - k) : (1 - k * k) * (falls ? 13 : 6); p.root.position.set(wx(m.x), z, wz(m.y)); p.root.rotation.set(falls ? 0 : (1 - k) * 2, falls ? m.t * 5 : 0, 0);
        this.decal('shadow', m.x, m.y, 1.2 + k * 1.8, 1.2 + k * 1.8, 0xffffff, 0.4 + 0.5 * k); if (falls && Math.random() < 0.7) this.fx.add('dot', m.x + (Math.random() - 0.5) * 0.6, m.y, { z: z + 1.5, vz: 2, size: 0.4, grow: -0.8, life: 0.35, tint: Math.random() < 0.5 ? 0xffc93c : c });
      } else {
        m.done -= dt; if (m.done <= 0) { give(p); m.prop = null; continue; }
        const q = Math.min(1, m.done / 0.35); p.root.rotation.set(0, 0, 0); p.root.position.set(wx(m.x), (q - 1) * 1.6, wz(m.y));
        if (d.type === 'pull') { this.decal('swirl', m.x, m.y, m.r * 2, m.r * 2, c, 0.75 * q, -this.time * 5); this.decal('swirl', m.x, m.y, m.r * 1.2, m.r * 1.2, 0xffffff, 0.55 * q, -this.time * 8); }
        else if (m.card === 'inkCloud') { this.circle(m.x, m.y, m.r, 0x4a3b72, 0.42 * q, 0.7 * q, c); p.root.position.y = 1.7 + (m.beat ?? 0) * 0.12; p.root.scale.setScalar(1.7 * Math.max(0.01, q)); }
        else if (m.card === 'rumble') { this.circle(m.x, m.y, m.r, c, 0.4 * q, 0.8 * q); p.joints.root.y += (m.beat ?? 0) * -0.3; }
        else { this.circle(m.x, m.y, m.r, d.type === 'frost' || d.type === 'freeze' ? 0xc9efff : d.type === 'lock' || d.type === 'fortify' ? 0xffe9a8 : d.type === 'jam' ? 0xff6fa5 : c, q * 0.6, q); p.joints.root.sx = p.joints.root.sz = q; p.joints.root.sy = q; }
      }
      p.apply(); this.spellMarks[n++] = m;
    }
    this.spellMarks.length = n;
    const eye = this.inspect !== null ? match.units.find((u) => u.id === this.inspect) : undefined; if (eye) { const r = Math.max(1, eye.def.range + eye.def.radius); this.circle(eye.x, eye.y, r, this.color(eye.side), 0.3, 1); } else this.inspect = null;
    const h = this.ghost; if (!h) return;
    const def = CARDS[h.card], r = def.spell?.radius ?? (def.range > 1 ? def.range + def.radius : def.power?.radius && def.power.type !== 'deathSplat' ? def.power.radius : Math.max(0.9, def.radius + 0.45)), c = h.valid ? 0xffffff : h.waiting ? 0xffc93c : 0xff3b4e, off = Math.hypot(h.px - h.x, h.py - h.y);
    // Snapped to the border: show from where to where.
    if (off > 0.4) { const n2 = Math.max(2, Math.floor(off / 0.32)); for (let i = 0; i <= n2; i++) { const s = 0.16 + 0.1 * (i / n2); this.decal('dot', h.px + ((h.x - h.px) * i) / n2, h.py + ((h.y - h.py) * i) / n2, s, s, c); } }
    this.circle(h.x, h.y, r, def.kind === 'spell' ? this.color(0) : c, 0.4, 0); this.decal('dash', h.x, h.y, r * 2.15, r * 2.15, c, 1, this.time * 1.2); if (def.minRange) this.decal('dash', h.x, h.y, def.minRange * 2, def.minRange * 2, 0xff8a7a, 0.8, -this.time); if (def.power?.type === 'spread') this.circle(h.x, h.y, def.power.radius!, this.color(0), 0.2, 0.7);
    this.decal('reticle', h.x, h.y, 0.9, 0.9, c, 1, Math.PI / 4); if (!h.valid && !h.waiting) this.fx.air.put('cross', wx(h.x), 2.4, wz(h.y), 1.3, 1.3, 0xffffff);
  }
  private readonly propAnim = restAnim();
  private drawGhost(dt: number): void {
    const h = this.ghost; this.ground.placing += (((h && CARDS[h.card].kind !== 'spell' && CARDS[h.card].power?.type !== 'burrow') || this.choosing ? 1 : 0) - this.ground.placing) * Math.min(1, dt * 14);
    const key = h ? h.card : '';
    if (key !== this.ghostKey) { for (const g of this.ghosts) g.dispose(); this.ghosts = []; this.ghostKey = key; if (h) { for (let i = 0; i < Math.max(1, CARDS[h.card].count); i++) { const v = new UnitView(h.card, this.pals[0], true, CARDS[h.card].kind === 'unit' ? Math.PI : 0.3); v.anim.t = i; v.fade(0.78); this.scene.add(v.puppet.root); this.ghosts.push(v); } this.gx = h.x; this.gy = h.y; } }
    if (!h) return;
    // The preview glides between tiles instead of jumping.
    const glide = 1 - Math.exp(-dt * 45); this.gx += (h.x - this.gx) * glide; this.gy += (h.y - this.gy) * glide; const off = SPAWN_OFFSETS[this.ghosts.length] ?? [[0, 0]], spell = CARDS[h.card].kind === 'spell';
    this.ghosts.forEach((v, i) => { v.anim.t += dt; v.tint(h.valid ? 0xffffff : h.waiting ? 0xffe08a : 0xff6a6a); v.draw(this.gx + off[i][0], this.gy + off[i][1], CARDS[h.card].flying ? LIFT : spell ? 0.6 + Math.sin(this.time * 4) * 0.12 : 0, dt); });
  }
}
/** Where shots leave the model: forward, up and to the right, in tiles. */
const hp0 = (u: Unit) => u.hp / u.maxHp;
const MUZZLE: Partial<Record<CardId, [number, number, number]>> = { tower: [0.95, 2.05, 0], needle: [1.05, 1.0, -0.3], foxBard: [0.6, 0.9, 0], coalImps: [0.3, 0.9, -0.2], webSpinner: [0.6, 0.6, 0], icicleTower: [0.4, 2.1, 0], graveOracle: [0.5, 1.7, -0.45], starWeaver: [0.6, 1.4, 0], phoenix: [0.8, 0.9, 0], duneDjinn: [0.7, 1.1, 0], skyhook: [0.95, 1.1, -0.3], popper: [0.5, 1.2, -0.3], frostling: [0.5, 1.5, -0.35], quills: [0.35, 0.55, -0.1], angler: [0.9, 1.5, -0.25], stormcaller: [0.25, 1.75, 0], queenBlot: [0.45, 1.15, -0.4], wispKeeper: [0.55, 1.6, -0.35], inkwyrm: [1.05, 1.0, 0], inkMortar: [0.5, 1.35, 0], fountain: [0.3, 1.5, 0], paperPlane: [0.9, 0.4, 0] };
/** A flake of rust. */
const i2 = (r: number) => (r < 0.5 ? 0xc9652a : 0x8a4a22);
