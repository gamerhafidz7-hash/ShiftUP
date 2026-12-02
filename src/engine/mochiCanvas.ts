import { mochiSquirclePath, OUTFIT_RENDERERS } from './mochiOutfits';
import type { BotEmote, BotState, ResolvedOutfitId } from './types';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hexRgb = (h: string): [number, number, number] => {
  const s = h.replace('#', '');
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
};
const rgba = (c: [number, number, number], a: number) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

const E = {
  out: (t: number) => 1 - Math.pow(1 - t, 3),
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  back: (t: number) => {
    const c1 = 1.7;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  lin: (t: number) => t,
};

export interface BotStateConfig {
  label: string;
  col: string;
  tint: number;
  eye: string;
  badge: [string, string] | null;
  glow: string;
  go: number;
  look?: [number, number];
  scan?: boolean;
  bounce?: boolean;
  tilt?: number;
  sweat?: boolean;
  breathe?: boolean;
  zz?: boolean;
}

export const BOT_STATE_CONFIG: Record<BotState, BotStateConfig> = {
  idle: {
    label: 'Idle',
    col: '#E6E9EE',
    tint: 0,
    eye: 'pill',
    badge: null,
    glow: 'rgba(255,255,255,.32)',
    go: 0.25,
  },
  working: {
    label: 'Working',
    col: '#3B9EFF',
    tint: 0.72,
    eye: 'pill',
    badge: ['dots', '#3B9EFF'],
    glow: '#3B9EFF',
    go: 0.55,
  },
  finished: {
    label: 'Finished',
    col: '#34D399',
    tint: 0.35,
    eye: 'happy',
    badge: ['dot', '#34D399'],
    glow: '#34D399',
    go: 0.5,
  },
  error: {
    label: 'Error',
    col: '#F4505E',
    tint: 0.78,
    eye: 'flat',
    badge: ['dot', '#F4505E'],
    glow: '#F4505E',
    go: 0.55,
  },
  dizzy: {
    label: 'Dizzy',
    col: '#F472B6',
    tint: 0.7,
    eye: 'spiral',
    badge: null,
    glow: '#F472B6',
    go: 0.55,
  },
  thinking: {
    label: 'Thinking',
    col: '#8B5CF6',
    tint: 0.72,
    eye: 'pill',
    badge: ['dots', '#8B5CF6'],
    glow: '#8B5CF6',
    go: 0.5,
    look: [0.55, 0.55],
  },
  searching: {
    label: 'Searching',
    col: '#6366F1',
    tint: 0.72,
    eye: 'pill',
    badge: ['dots', '#6366F1'],
    glow: '#6366F1',
    go: 0.55,
    scan: true,
  },
  approval: {
    label: 'Approval',
    col: '#F5A524',
    tint: 0.78,
    eye: 'wide',
    badge: ['bang', '#F5A524'],
    glow: '#F5A524',
    go: 0.6,
    bounce: true,
  },
  question: {
    label: 'Question',
    col: '#22D3EE',
    tint: 0.75,
    eye: 'pill',
    badge: ['q', '#22D3EE'],
    glow: '#22D3EE',
    go: 0.55,
    tilt: 0.17,
  },
  ratelimit: {
    label: 'Rate limit',
    col: '#FB923C',
    tint: 0.72,
    eye: 'tired',
    badge: ['dot', '#FB923C'],
    glow: '#FB923C',
    go: 0.45,
    sweat: true,
  },
  sleeping: {
    label: 'Sleeping',
    col: '#94A3B8',
    tint: 0.32,
    eye: 'closed',
    badge: null,
    glow: '#94A3B8',
    go: 0.2,
    breathe: true,
    zz: true,
  },
};

const EMOTE_EYES: Record<BotEmote, string> = {
  love: 'heart',
  surprised: 'dot',
  proud: 'star',
  wink: 'wink',
  yawn: 'tired',
  happy: 'happy',
  annoyed: 'line',
};

type AnimProp =
  | 'yaw'
  | 'pitch'
  | 'roll'
  | 'tilt'
  | 'open'
  | 'sx'
  | 'sy'
  | 'oy'
  | 'ox'
  | 'tint'
  | 'morph'
  | 'hands'
  | 'blush'
  | 'es'
  | 'badgeS';

interface Tween {
  p: AnimProp;
  keys: Array<[number, number, (t: number) => number]>;
  i: number;
  from: number;
  t0: number;
  after?: () => void;
}

interface Particle {
  type: 'heart' | 'star' | 'spark' | 'sweat' | 'z';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  rot: number;
  sz: number;
}

function rr(
  x: CanvasRenderingContext2D,
  X: number,
  Y: number,
  W: number,
  H: number,
  R: number
): void {
  const r = Math.max(0, Math.min(R, W / 2, H / 2));
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + W, Y, X + W, Y + H, r);
  x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r);
  x.arcTo(X, Y, X + W, Y, r);
  x.closePath();
}

function drawHeart(x: CanvasRenderingContext2D, s: number): void {
  x.beginPath();
  x.moveTo(0, s * 0.38);
  x.bezierCurveTo(-s * 1.05, -s * 0.15, -s * 0.5, -s * 0.95, 0, -s * 0.38);
  x.bezierCurveTo(s * 0.5, -s * 0.95, s * 1.05, -s * 0.15, 0, s * 0.38);
  x.closePath();
}

function drawStar(x: CanvasRenderingContext2D, ro: number, ri: number): void {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? ri : ro;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
}

export class MochiBotEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private mini: boolean;
  private bodyColor: [number, number, number] | null;
  public outfit: ResolvedOutfitId = 'none';
  public state: BotState = 'idle';
  private cfg: BotStateConfig = BOT_STATE_CONFIG.idle;

  public s: Record<AnimProp, number> = {
    yaw: 0,
    pitch: 0,
    roll: 0,
    tilt: 0,
    open: 1,
    sx: 1,
    sy: 1,
    oy: 0,
    ox: 0,
    tint: 0,
    morph: 0,
    hands: 0,
    blush: 0,
    es: 1,
    badgeS: 0,
  };
  public tg: Record<AnimProp, number> = { ...this.s };
  private tw: Tween[] = [];
  private lock: Partial<Record<AnimProp, boolean>> = {};
  private col: [number, number, number] = [230, 233, 238];
  private colT: [number, number, number] = [230, 233, 238];
  private eyeOv: string | null = null;
  private ovUntil = 0;
  private badge: string | null = null;
  private badgeCol = '#fff';
  private badgeKey = 'none';
  private badgeToken = 0;
  private parts: Particle[] = [];
  private nextBlink = performance.now() + 1800;
  public look = { x: 0, y: 0 };
  private prevYaw = 0;
  private phys = { dx: 0, dy: 0 };
  private t0 = performance.now() - Math.random() * 4000;
  private waveUntil = 0;
  private lastAmb = 0;
  private last = performance.now();

  constructor(canvas: HTMLCanvasElement, opts?: { mini?: boolean; bodyColor?: string | null }) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.mini = Boolean(opts?.mini);
    this.bodyColor = opts?.bodyColor ? hexRgb(opts.bodyColor) : null;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const px = this.mini ? 76 : 240;
    canvas.width = px * dpr;
    canvas.height = px * dpr;
  }

  public setBodyColor(color: string | null): void {
    this.bodyColor = color ? hexRgb(color) : null;
  }

  public anim(
    p: AnimProp,
    keys: Array<[number, number, (t: number) => number]>,
    after?: () => void
  ): void {
    this.tw = this.tw.filter((t) => t.p !== p);
    this.tw.push({ p, keys, i: 0, from: this.s[p], t0: performance.now(), after });
    this.lock[p] = true;
  }

  public setState(n: BotState, force = false): void {
    if (this.state === n && !force) return;
    const prev = this.state;
    this.state = n;
    const c = (this.cfg = BOT_STATE_CONFIG[n]);
    this.colT = hexRgb(c.col);
    this.tg.tint = c.tint;
    this.tg.tilt = c.tilt ?? 0;
    this.setBadge(c.badge);

    if (n === 'finished') {
      this.roll(900, 1);
      window.setTimeout(() => this.emit('spark', 5), 450);
    } else if (n === 'error') {
      this.anim('ox', [
        [0.08, 50, E.out],
        [-0.08, 70, E.inOut],
        [0.05, 70, E.inOut],
        [0, 90, E.out],
      ]);
    } else if (n === 'approval') {
      this.anim('oy', [
        [-0.2, 150, E.out],
        [0, 300, E.back],
      ]);
    } else if (n === 'dizzy') {
      this.roll(1250, 2);
    } else if (n === 'question') {
      this.blink();
    } else if (n === 'ratelimit') {
      this.emit('sweat', 1);
    } else if (prev !== 'idle' || n !== 'idle') {
      this.blink();
    }
  }

  private setBadge(b: [string, string] | null): void {
    const key = b ? b.join(':') : 'none';
    if (key === this.badgeKey) return;
    this.badgeKey = key;
    const tok = ++this.badgeToken;
    this.anim('badgeS', [[0, 90, E.inOut]]);
    window.setTimeout(() => {
      if (tok !== this.badgeToken) return;
      this.badge = b ? b[0] : null;
      this.badgeCol = b ? b[1] : '#fff';
      if (b) this.anim('badgeS', [[1, 260, E.back]]);
    }, 100);
  }

  public blink(): void {
    if (this.lock.open) return;
    this.anim('open', [
      [0.06, 70, E.inOut],
      [1, 130, E.out],
    ]);
  }

  public squash(): void {
    this.anim('sy', [
      [0.78, 70, E.out],
      [1.1, 130, E.out],
      [1, 170, E.inOut],
    ]);
    this.anim('sx', [
      [1.16, 70, E.out],
      [0.95, 130, E.out],
      [1, 170, E.inOut],
    ]);
  }

  public setMorphBox(active: boolean): void {
    this.anim('morph', [[active ? 1 : 0, 340, E.back]]);
  }

  public roll(d = 900, turns = 1): void {
    this.s.roll = 0;
    this.anim('roll', [[Math.PI * 2 * turns, d, E.inOut]], () => {
      this.s.roll = 0;
      this.tg.roll = 0;
    });
  }

  public greet(): void {
    this.anim('hands', [[1, 280, E.back]]);
    this.waveUntil = performance.now() + 1450;
    this.emote('happy', 1450);
    window.setTimeout(() => this.anim('hands', [[0, 240, E.inOut]]), 1500);
  }

  public emote(n: BotEmote, d = 1800): void {
    this.eyeOv = EMOTE_EYES[n];
    this.ovUntil = performance.now() + d;
    if (n === 'love') {
      this.anim('blush', [
        [1, 280, E.out],
        [1, Math.max(100, d - 580), E.lin],
        [0, 300, E.inOut],
      ]);
      this.emit('heart', 4);
      this.anim('oy', [
        [-0.1, 160, E.out],
        [0, 300, E.back],
      ]);
    } else if (n === 'surprised') {
      this.anim('oy', [
        [-0.28, 140, E.out],
        [0, 360, E.back],
      ]);
      this.anim('es', [
        [1.24, 120, E.out],
        [1, 480, E.inOut],
      ]);
    } else if (n === 'proud') {
      this.emit('star', 5);
      this.anim('tilt', [
        [-0.14, 220, E.out],
        [-0.14, Math.max(100, d - 500), E.lin],
        [0, 280, E.inOut],
      ]);
    } else if (n === 'wink') {
      this.anim('tilt', [
        [0.12, 160, E.out],
        [0.12, Math.max(100, d - 400), E.lin],
        [0, 240, E.inOut],
      ]);
    } else if (n === 'yawn') {
      this.anim('sy', [
        [1.12, 480, E.inOut],
        [1, 480, E.inOut],
      ]);
      this.anim('sx', [
        [0.94, 480, E.inOut],
        [1, 480, E.inOut],
      ]);
      window.setTimeout(() => {
        this.eyeOv = 'closed';
        this.emit('z', 2);
      }, 650);
    } else if (n === 'happy') {
      this.anim('blush', [
        [0.6, 200, E.out],
        [0, 600, E.inOut],
      ]);
    }
  }

  public emit(type: Particle['type'], count: number): void {
    for (let i = 0; i < count; i++) {
      this.parts.push({
        type,
        x: (Math.random() - 0.5) * 0.9 + (type === 'z' ? 0.55 : 0),
        y: -0.7 - Math.random() * 0.2,
        vx: (Math.random() - 0.5) * 0.35 + (type === 'z' ? 0.18 : 0),
        vy: -(0.45 + Math.random() * 0.35),
        age: -i * 0.14,
        life: 1.3 + Math.random() * 0.5,
        rot: Math.random() * 6,
        sz: 0.15 + Math.random() * 0.08,
      });
    }
  }

  public update(): void {
    const n = performance.now();
    const dt = Math.min(0.05, (n - this.last) / 1000);
    this.last = n;
    const s = this.s;
    const tg = this.tg;
    const c = this.cfg;
    const t = (n - this.t0) / 1000;

    for (const tw of [...this.tw]) {
      const k = tw.keys[tw.i];
      const p = clamp((n - tw.t0) / k[1], 0, 1);
      s[tw.p] = tw.from + (k[0] - tw.from) * k[2](p);
      if (p >= 1) {
        tw.from = k[0];
        tw.i++;
        tw.t0 = n;
        if (tw.i >= tw.keys.length) {
          const idx = this.tw.indexOf(tw);
          if (idx >= 0) this.tw.splice(idx, 1);
          delete this.lock[tw.p];
          this.tg[tw.p] = tw.keys[tw.keys.length - 1][0];
          tw.after?.();
        }
      }
    }

    let ty = this.look.x * 0.58;
    let tp = this.look.y * 0.45;
    if (c.look) {
      ty = ty * 0.35 + c.look[0] * 0.55;
      tp = tp * 0.3 + c.look[1] * 0.5;
    }
    if (c.scan) {
      ty = Math.sin(t * 2.6) * 0.58;
      tp = -0.06;
    }
    if (this.state === 'sleeping') {
      ty = 0;
      tp = -0.14;
    }
    if (this.state === 'dizzy') {
      ty = Math.sin(t * 9) * 0.25;
    }

    tg.yaw = ty;
    tg.pitch = tp;
    tg.tilt = c.tilt ?? 0;
    tg.oy = c.bounce ? -Math.abs(Math.sin(t * 5.2)) * 0.07 : 0;
    tg.sy = c.breathe ? 1 + Math.sin(t * 1.8) * 0.035 : 1 + Math.sin(t * 2.1) * 0.012;
    tg.sx = c.breathe ? 1 - Math.sin(t * 1.8) * 0.02 : 1 - Math.sin(t * 2.1) * 0.008;

    const kLook = 1 - Math.pow(0.0025, dt);
    const kGen = 1 - Math.pow(0.0008, dt);
    (Object.keys(tg) as AnimProp[]).forEach((k) => {
      if (this.lock[k]) return;
      s[k] += (tg[k] - s[k]) * (k === 'yaw' || k === 'pitch' ? kLook : kGen);
    });

    // Spring physics lag for floppy hat tips & pompoms
    const yawVel = dt > 0.001 ? (s.yaw - this.prevYaw) / dt : 0;
    this.prevYaw = s.yaw;
    this.phys.dx += (clamp(-yawVel * 0.25, -0.7, 0.7) - this.phys.dx) * (1 - Math.pow(0.01, dt));
    this.phys.dy += (clamp(s.oy * 2.2, -0.5, 0.5) - this.phys.dy) * (1 - Math.pow(0.01, dt));

    this.col = mix(this.col, this.colT, 1 - Math.pow(0.002, dt));

    if (n > this.nextBlink) {
      if (this.state !== 'sleeping' && this.state !== 'dizzy') {
        this.blink();
        if (Math.random() < 0.22) window.setTimeout(() => this.blink(), 230);
      }
      this.nextBlink = n + 2300 + Math.random() * 3200;
    }

    if (this.eyeOv && n > this.ovUntil) this.eyeOv = null;
    if (!this.mini && n - this.lastAmb > 1300) {
      this.lastAmb = n;
      if (c.zz) this.emit('z', 1);
      if (c.sweat && Math.random() < 0.5) this.emit('sweat', 1);
    }

    for (const p of this.parts) p.age += dt;
    this.parts = this.parts.filter((p) => p.age < p.life);
  }

  public draw(): void {
    const x = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const s = this.s;
    x.clearRect(0, 0, W, H);

    // Leave extra headroom when wearing hats on main Mochi
    const hasOutfit = !this.mini && this.outfit !== 'none' && s.morph < 0.05;
    const outfitSpec = hasOutfit ? OUTFIT_RENDERERS[this.outfit] : undefined;
    const scaleFactor = hasOutfit ? 0.255 : 0.3;
    const R = W * scaleFactor;
    const rx = R * 1.14;
    const ry = R * 0.88;
    const cx = W / 2 + s.ox * R;
    const cy = H / 2 + s.oy * R + (hasOutfit ? R * 0.28 : R * 0.06);
    const col = this.col;
    const ink = '#1A1412';

    const headFrame = {
      R,
      rx,
      ry,
      view: -0.3,
      yaw: s.yaw,
      pitch: s.pitch,
      phys: this.phys,
    };

    x.save();
    x.translate(cx, cy);
    x.rotate(s.tilt);
    x.scale(s.sx, s.sy);

    // Outfit back layer (e.g. crown back, witch hat brim back, bunny ears)
    if (outfitSpec?.back) {
      outfitSpec.back(x, headFrame);
    }

    const m = s.morph;
    let path: Path2D;
    if (m < 0.01) {
      path = mochiSquirclePath(rx, ry);
    } else {
      path = new Path2D();
      const w = lerp(rx, R * 1.02, m);
      const h = lerp(ry, R * 0.94, m);
      const rad = lerp(Math.min(rx, ry), R * 0.34, m);
      path.roundRect(-w, -h, 2 * w, 2 * h, rad);
    }

    // Body shading
    const bc = this.bodyColor;
    let c0: [number, number, number];
    let c1: [number, number, number];
    if (bc) {
      c0 = mix(bc, [255, 255, 255], 0.35);
      c1 = mix(bc, [0, 0, 0], 0.18);
    } else if (outfitSpec?.bodyColors) {
      c0 = hexRgb(outfitSpec.bodyColors[0]);
      c1 = hexRgb(outfitSpec.bodyColors[1]);
    } else {
      c0 = hexRgb('#FFFAF5');
      c1 = hexRgb('#DDCCBF');
    }

    const g = x.createLinearGradient(rx * 0.7, -ry * 0.85, -rx * 0.8, ry * 0.9);
    g.addColorStop(0, rgba(c0, 1));
    g.addColorStop(1, rgba(c1, 1));
    x.fillStyle = g;
    x.fill(path);

    if (!bc && !outfitSpec?.bodyColors && s.tint > 0.01) {
      const tg2 = x.createLinearGradient(0, ry, 0, -ry * 0.25);
      tg2.addColorStop(0, rgba(col, 0.92 * s.tint));
      tg2.addColorStop(1, rgba(col, 0));
      x.fillStyle = tg2;
      x.fill(path);
    }

    const sh = x.createRadialGradient(rx * 0.25, -ry * 0.32, R * 0.15, 0, 0, R * 1.25);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.6, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.2)');
    x.fillStyle = sh;
    x.fill(path);

    const hl = x.createRadialGradient(rx * 0.34, -ry * 0.46, 0, rx * 0.34, -ry * 0.46, R * 0.42);
    hl.addColorStop(0, 'rgba(255,255,255,0.55)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = hl;
    x.fill(path);

    // Blush cheeks
    const bl = Math.max(s.blush, 0.35) * (1 - m);
    if (bl > 0.01) {
      x.save();
      x.clip(path);
      const yo = Math.sin(s.yaw) * rx * 0.8;
      x.fillStyle = `rgba(255,120,150,${0.5 * bl})`;
      for (const sd of [-1, 1]) {
        x.beginPath();
        x.ellipse(sd * rx * 0.55 + yo, ry * 0.2, R * 0.17, R * 0.1, 0, 0, Math.PI * 2);
        x.fill();
      }
      x.restore();
    }

    // Eyes on sphere
    x.save();
    x.clip(path);
    x.fillStyle = ink;
    x.strokeStyle = ink;
    const shape = this.eyeOv || this.cfg.eye;
    for (const sd of [-1, 1] as const) {
      const yaw = sd * 0.37 + s.yaw;
      let pitch = -0.12 + s.pitch + s.roll;
      pitch = (((pitch + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      const cp = Math.cos(pitch);
      if (Math.cos(yaw) * cp < 0.04) continue;
      const px = Math.sin(yaw) * cp * rx;
      let py = -Math.sin(pitch) * ry;
      if (m > 0) py += ry * 0.14 * m;
      const fx = lerp(Math.max(0.18, Math.cos(yaw)), 1, m * 0.7);
      const fy = lerp(Math.max(0.18, cp), 1, m * 0.7);
      x.save();
      x.translate(px, py);
      x.scale(fx, fy);
      this.drawEye(shape, R * 0.25 * s.es, R * 0.27 * s.es, s.open, sd, ink);
      x.restore();
    }
    x.restore();

    // Box slot when morphed for file drop
    if (m > 0.02) {
      const sw = R * 1.5 * m;
      const shSlot = R * 0.22 * m;
      x.fillStyle = ink;
      rr(x, -sw / 2, -R * 0.94 + R * 0.14, sw, shSlot, shSlot / 2);
      x.fill();
    }

    // Outfit front layer
    if (outfitSpec?.front) {
      outfitSpec.front(x, headFrame, path);
    }

    x.restore();

    // Waving hands
    if (s.hands > 0.01) {
      const hr = R * 0.2 * s.hands;
      const tt = performance.now() / 1000;
      for (const sd of [-1, 1]) {
        let hx = cx + sd * rx * 1.25 * s.sx;
        let hy = cy + ry * 0.42;
        if (sd === 1 && performance.now() < this.waveUntil) {
          hy -= R * 0.38 + Math.sin(tt * 13) * R * 0.16;
          hx += Math.cos(tt * 13) * R * 0.06;
        }
        const hg = x.createLinearGradient(hx + hr, hy - hr, hx - hr, hy + hr);
        hg.addColorStop(0, rgba(c0, 1));
        hg.addColorStop(1, rgba(c1, 1));
        x.fillStyle = hg;
        x.beginPath();
        x.arc(hx, hy, hr, 0, Math.PI * 2);
        x.fill();
      }
    }

    // State badge
    if (this.badge && s.badgeS > 0.01) {
      const bs = s.badgeS * (this.mini ? 1.25 : 1);
      const bx = cx - rx * 0.78 * s.sx;
      const by = cy - ry * 0.72 * s.sy;
      x.save();
      x.translate(bx, by);
      x.scale(bs, bs);
      const bcol = this.badgeCol;
      if (this.badge === 'dots' && !this.mini) {
        const w = R * 0.78;
        const h = R * 0.44;
        x.fillStyle = '#000';
        rr(x, -w / 2 - R * 0.07, -h / 2 - R * 0.07, w + R * 0.14, h + R * 0.14, (h + R * 0.14) / 2);
        x.fill();
        x.fillStyle = bcol;
        rr(x, -w / 2, -h / 2, w, h, h / 2);
        x.fill();
        const tt = performance.now() / 1000;
        for (let i = 0; i < 3; i++) {
          const ph = (((tt * 2.4 - i * 0.22) % 1) + 1) % 1;
          const dr = R * 0.065 * (1 + 0.4 * Math.max(0, Math.sin(ph * Math.PI * 2)));
          x.fillStyle = 'rgba(255,255,255,0.95)';
          x.beginPath();
          x.arc((i - 1) * R * 0.2, 0, dr, 0, Math.PI * 2);
          x.fill();
        }
      } else if (this.badge === 'bang' || this.badge === 'q') {
        x.fillStyle = '#000';
        x.beginPath();
        x.arc(0, 0, R * 0.31, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = bcol;
        x.beginPath();
        x.arc(0, 0, R * 0.24, 0, Math.PI * 2);
        x.fill();
        if (!this.mini) {
          x.fillStyle = '#fff';
          x.font = `800 ${R * 0.32}px -apple-system,system-ui,sans-serif`;
          x.textAlign = 'center';
          x.textBaseline = 'middle';
          x.fillText(this.badge === 'bang' ? '!' : '?', 0, R * 0.02);
        }
      } else {
        x.fillStyle = '#000';
        x.beginPath();
        x.arc(0, 0, R * 0.2, 0, Math.PI * 2);
        x.fill();
        x.fillStyle = bcol;
        x.beginPath();
        x.arc(0, 0, R * 0.135, 0, Math.PI * 2);
        x.fill();
      }
      x.restore();
    }

    // Particles
    for (const p of this.parts) {
      if (p.age < 0) continue;
      const k = p.age / p.life;
      const a = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      const px = cx + (p.x + p.vx * p.age) * R * 1.3;
      const py = cy + (p.y + p.vy * p.age) * R * 1.3;
      const sz = R * p.sz * (1 + k * 0.4);
      x.save();
      x.translate(px, py);
      x.globalAlpha = clamp(a, 0, 1);
      if (p.type === 'heart') {
        x.fillStyle = '#FF4D6D';
        x.rotate(Math.sin(p.age * 6) * 0.3);
        drawHeart(x, sz);
        x.fill();
      } else if (p.type === 'star') {
        x.fillStyle = '#F7B32B';
        x.rotate(p.rot + p.age * 2);
        drawStar(x, sz, sz * 0.45);
        x.fill();
      } else if (p.type === 'spark') {
        x.fillStyle = '#fff';
        x.rotate(p.rot);
        drawStar(x, sz * 0.8, sz * 0.18);
        x.fill();
      } else if (p.type === 'sweat') {
        x.fillStyle = '#7CC7FF';
        x.beginPath();
        x.moveTo(0, -sz);
        x.quadraticCurveTo(sz * 0.8, sz * 0.2, 0, sz * 0.6);
        x.quadraticCurveTo(-sz * 0.8, sz * 0.2, 0, -sz);
        x.fill();
      } else if (p.type === 'z') {
        x.fillStyle = 'rgba(210,220,235,1)';
        x.font = `700 ${sz * 1.9}px -apple-system,system-ui,sans-serif`;
        x.fillText('z', 0, 0);
      }
      x.restore();
    }
  }

  private drawEye(
    shape: string,
    w: number,
    h: number,
    open: number,
    sd: -1 | 1,
    ink: string
  ): void {
    const x = this.ctx;
    const t = performance.now() / 1000;
    switch (shape) {
      case 'wide':
      case 'pill': {
        if (shape === 'wide') {
          w *= 1.16;
          h *= 1.12;
        }
        const hh = Math.max(h * open, w * 0.3);
        rr(x, -w / 2, -hh / 2, w, hh, Math.min(w / 2, hh / 2));
        x.fill();
        break;
      }
      case 'dot':
        x.beginPath();
        x.arc(0, 0, w * 0.45, 0, Math.PI * 2);
        x.fill();
        break;
      case 'line':
        x.rotate(-sd * 0.2);
        rr(x, -w * 0.78, -w * 0.21, w * 1.56, w * 0.42, w * 0.21);
        x.fill();
        break;
      case 'flat':
        rr(x, -w * 0.72, -w * 0.2, w * 1.44, w * 0.4, w * 0.2);
        x.fill();
        break;
      case 'happy':
        x.lineWidth = w * 0.5;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(0, h * 0.18, w * 0.82, Math.PI * 1.12, Math.PI * 1.88);
        x.stroke();
        break;
      case 'closed':
        x.lineWidth = w * 0.36;
        x.lineCap = 'round';
        x.beginPath();
        x.arc(0, -h * 0.08, w * 0.78, Math.PI * 0.15, Math.PI * 0.85);
        x.stroke();
        break;
      case 'spiral':
        x.lineWidth = w * 0.22;
        x.lineCap = 'round';
        x.beginPath();
        for (let a = 0; a < 4.4 * Math.PI; a += 0.2) {
          const r = w * 0.06 + a * w * 0.058;
          const aa = a + t * 9 * sd;
          const px = Math.cos(aa) * r;
          const py = Math.sin(aa) * r;
          if (a) x.lineTo(px, py);
          else x.moveTo(px, py);
        }
        x.stroke();
        break;
      case 'heart':
        x.fillStyle = '#FF4D6D';
        drawHeart(x, w * 1.2);
        x.fill();
        x.fillStyle = ink;
        break;
      case 'star':
        x.fillStyle = '#F7B32B';
        x.rotate(t * 1.5 * sd);
        drawStar(x, w * 1.05, w * 0.46);
        x.fill();
        x.fillStyle = ink;
        break;
      case 'tired':
        rr(x, -w / 2, -h * 0.02, w, h * 0.38, w / 2);
        x.fill();
        rr(x, -w * 0.62, -h * 0.1, w * 1.24, w * 0.22, w * 0.11);
        x.fill();
        break;
      case 'wink':
        if (sd < 0) {
          rr(x, -w / 2, -h / 2, w, h, w / 2);
          x.fill();
        } else {
          x.lineWidth = w * 0.5;
          x.lineCap = 'round';
          x.beginPath();
          x.arc(0, h * 0.18, w * 0.82, Math.PI * 1.12, Math.PI * 1.88);
          x.stroke();
        }
        break;
      default:
        rr(x, -w / 2, -h / 2, w, h, w / 2);
        x.fill();
    }
  }
}
