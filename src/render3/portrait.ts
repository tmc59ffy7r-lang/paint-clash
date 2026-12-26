import * as THREE from 'three';
import type { CardId } from '../data';
import { restAnim, type Anim } from './anim';
import type { Palette } from '../render/pen';
import { Diorama } from './diorama';
import { shootChest, type ChestKind, type ChestPose } from './chests';
import { light, puppet, surroundings } from './library';
import { shootPodium, type PodiumPose } from './podium';
import type { Puppet } from './mesh';
import { FineStudio } from './fine';
import { MODELS, pose, type Colors } from './models';

/** One hidden 3D stage photographs characters for cards, menus and results. */
class Studio {
  readonly r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(20, 1, 0.5, 60);
  private readonly cast = new Map<string, Puppet>();
  private shown: Puppet | null = null; private size = 0;
  constructor() { this.r.setClearColor(0, 0); this.scene.environment = surroundings(this.r); this.scene.environmentIntensity = 0.75; light(this.scene); }
  private room(px: number): void { if (px > this.size) { this.size = px; this.r.setSize(px + 3, px + 3, false); } this.r.setViewport(0, 0, px, px); this.r.setScissor(0, 0, px + 3, px + 3); this.r.setScissorTest(true); }
  chest(k: ChestKind, paint: string, px: number, o: ChestPose): HTMLCanvasElement { this.room(px); shootChest(this.r, k, paint, o); return this.r.domElement; }
  stage(px: number, f: (r: THREE.WebGLRenderer) => void): HTMLCanvasElement { this.room(px); f(this.r); return this.r.domElement; }
  /** Renders into the lower left corner of the hidden canvas and returns it; "px" is the square size in real pixels. */
  shoot(card: CardId, c: Colors, px: number, a: Anim, yaw: number, flying: boolean, building: boolean): HTMLCanvasElement {
    const key = card + c.base; let p = this.cast.get(key); if (!p) { p = puppet(card, c); this.cast.set(key, p); this.scene.add(p.root); }
    if (this.shown && this.shown !== p) this.shown.root.visible = false; this.shown = p; p.root.visible = true;
    this.room(px);
    p.reset(); pose(card, p.joints, a, flying, building); p.apply(); p.root.rotation.y = yaw; p.mat.fx.flash.value = Math.max(0, a.hit - 0.5) * 0.8;
    const m = MODELS[card], h = Math.max(m.tall, (m.wide ?? 1) * 1.5), mid = m.tall * 0.5, d = (h * 1.32) / (2 * Math.tan((10 * Math.PI) / 180));
    this.cam.position.set(0, mid + Math.sin(0.3) * d, Math.cos(0.3) * d); this.cam.lookAt(0, mid, 0); this.r.render(this.scene, this.cam); return this.r.domElement;
  }
}
let studio: Studio | null = null, fine: FineStudio | null = null;
/** The slow, detailed picture for a card, drawn into the square (x, y, size) in real pixels. Taken at twice the size, so its lines stay sharp. */
export function photoFine(g: CanvasRenderingContext2D, card: CardId, c: Colors, glow: string, x: number, y: number, size: number): void {
  studio ??= new Studio(); const px = Math.max(256, Math.min(1024, Math.ceil(size * 2))), cv = studio.stage(px, (r) => { r.setPixelRatio(1); (fine ??= new FineStudio(r)).shoot(r, card, c, glow, px); }); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, cv.height - px, px, px, x, y, size, size);
}
/** Draws a character standing in the square (x, y, size), y at the top. */
export function photograph(g: CanvasRenderingContext2D, card: CardId, c: Colors, x: number, y: number, size: number, a: Anim = restAnim(), yaw = 0.3, flying = false, building = false): void {
  studio ??= new Studio(); const t = g.getTransform(), px = Math.max(16, Math.min(1024, Math.ceil(size * Math.abs(t.a || 1)))), cv = studio.shoot(card, c, px, a, yaw, flying, building);
  g.drawImage(cv, 1, cv.height - px + 1, px - 2, px - 2, x, y, size, size);
}
/** Draws a chest into the square (0, 0, px), in real pixels. */
export function photoChest(g: CanvasRenderingContext2D, k: ChestKind, paint: string, px: number, o: ChestPose): void {
  studio ??= new Studio(); px = Math.min(1024, Math.round(px)); const cv = studio.chest(k, paint, px, o); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); g.drawImage(cv, 1, cv.height - px + 1, px - 2, px - 2, 0, 0, g.canvas.width, g.canvas.height);
  if (o.veil) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#0d0618'; g.fillRect(0, 0, px, px); g.globalCompositeOperation = 'source-over'; }
}
let stand: Diorama | null = null;
/** Draws the hill of the home screen over the whole canvas. */
export function photoStand(g: CanvasRenderingContext2D, you: CardId, foe: CardId, a: Palette, b: Palette, t: number): void {
  studio ??= new Studio(); const { width: w, height: ht } = g.canvas, cv = studio.stage(Math.max(w, ht), (r) => { r.setViewport(0, 0, w, ht); (stand ??= new Diorama(r)).shoot(r, w, ht, you, foe, a, b, t); }); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, ht); g.drawImage(cv, 0, cv.height - ht, w, ht, 0, 0, w, ht);
}
/** Draws a player's stand with cups and hero over the whole canvas (see PODIUM_RATIO). */
export function photoPodium(g: CanvasRenderingContext2D, o: PodiumPose): void {
  studio ??= new Studio(); const { width: w, height: ht } = g.canvas, cv = studio.stage(w, (r) => shootPodium(r, w, ht, o)); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, ht); g.drawImage(cv, 1, cv.height - ht + 1, w - 2, ht - 2, 0, 0, w, ht);
}
