import type { ActiveFestival } from './festivals';

// The celebration: one simulation in viewport coordinates, drawn onto several canvases (behind the
// page, inside the top bar, inside the sidebar). Each shows its own part of the same scene, so a
// ribbon seems to fall through the whole frame while always staying behind text and cards.

export const CELEBRATION_MS = 3500;
const LIFE_S = CELEBRATION_MS / 1000;
const MAX_PIECES = 360; // several celebrations in quick succession
const MIN_GAP_MS = 300;

// The party popper: how fast the air slows a piece down, and how hard it falls. The equivalent of
// vx *= 0.96 and vy += 0.4 a frame at 60 frames a second, whatever the screen's real rate.
const AIR = -Math.log(0.96) * 60;
const GRAVITY = 0.4 * 60 * 60;

export interface Point {
  x: number;
  y: number;
}

type Shape = 'ribbon' | 'star' | 'snowflake' | 'petal' | 'spark' | 'flare' | 'cloud';

interface Piece {
  shape: Shape;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  fall: number; // the vertical speed it settles at; negative rises
  drag: number;
  sway: number;
  phase: number;
  tilt: number;
  spin: number;
  rotationX: number;
  rotationY: number;
  spinX: number;
  spinY: number;
  age: number; // below zero while it waits to be launched
  life: number;
}

// The party popper's pieces, per festival
const POPPER: Record<ActiveFestival['motion'], Shape[]> = {
  parade: ['ribbon', 'ribbon', 'ribbon', 'star', 'snowflake'],
  fireworks: ['spark', 'star', 'star', 'flare', 'ribbon'],
  cannons: ['ribbon', 'ribbon', 'star'],
  petals: ['petal', 'petal', 'ribbon'],
  tricolour: ['ribbon', 'ribbon', 'ribbon', 'star'],
  clouds: ['cloud'],
};

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

// A colour moved towards white (amount > 0) or black (amount < 0)
const shades = new Map<string, string>();
function shade(hex: string, amount: number): string {
  const key = hex + amount;
  let value = shades.get(key);
  if (!value) {
    const target = amount > 0 ? 255 : 0;
    const mix = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16);
      return Math.round(c + (target - c) * Math.abs(amount));
    });
    value = `rgb(${mix.join(',')})`;
    shades.set(key, value);
  }
  return value;
}

const SIZES: Record<Shape, () => [number, number]> = {
  ribbon: () => [rand(11, 16), rand(6, 8)],
  star: () => {
    const size = rand(13, 20);
    return [size, size];
  },
  snowflake: () => {
    const size = rand(12, 18);
    return [size, size];
  },
  petal: () => [rand(13, 19), rand(8, 11)],
  spark: () => [rand(16, 28), rand(2.5, 3.5)],
  flare: () => [rand(12, 16), rand(20, 28)],
  cloud: () => {
    const size = rand(150, 260);
    return [size, size];
  },
};

function make(shape: Shape, colors: string[], at: Partial<Piece>): Piece {
  const [w, h] = SIZES[shape]();
  return {
    shape,
    color: pick(colors),
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w,
    h,
    fall: rand(190, 520),
    drag: rand(1.6, 2.6),
    sway: rand(20, 60),
    phase: rand(0, Math.PI * 2),
    tilt: rand(0, Math.PI * 2),
    spin: rand(-2, 2),
    rotationX: rand(0, Math.PI * 2),
    rotationY: rand(0, Math.PI * 2),
    spinX: rand(3, 8),
    spinY: rand(3, 8),
    age: 0,
    life: rand(2.5, 2.9),
    ...at,
  };
}

// ---- Where things can be seen ----

interface Frame {
  width: number;
  height: number;
  top: number; // bottom edge of the top bar
  left: number; // left edge of the top bar
  lanes: [number, number][]; // the open columns: sidebar and the margins beside the content
}

function measure(): Frame {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const bar = document.querySelector('header')?.getBoundingClientRect();
  const side = document.querySelector('aside')?.getBoundingClientRect();
  const main = document.querySelector('main')?.getBoundingClientRect();
  const sideRight = side && side.right > 0 ? side.right : 0;
  const lanes: [number, number][] = [];
  if (side && sideRight) lanes.push([side.left, side.right]);
  if (main) {
    lanes.push([sideRight, main.left + 16], [main.right - 16, width]);
  }
  return {
    width,
    height,
    top: bar?.bottom ?? 68,
    left: bar?.left ?? 0,
    lanes: lanes.filter(([a, b]) => b - a >= 12),
  };
}

// Mostly in the open columns, where cards do not hide it
const laneX = (f: Frame, chance = 0.78) => {
  if (!f.lanes.length || Math.random() > chance) return rand(0, f.width);
  const [a, b] = pick(f.lanes);
  return rand(a, b);
};

// ---- Scenes ----

type Scene = (f: Frame, colors: string[]) => Piece[];

const many = (n: number, build: (i: number) => Piece) => Array.from({ length: n }, (_, i) => build(i));

// Pops up out of the top bar, then falls
const fromBar = (f: Frame, over: Partial<Piece> = {}): Partial<Piece> => ({
  x: laneX(f),
  y: f.top - rand(0, 30),
  vx: rand(-160, 160),
  vy: rand(-190, 40),
  age: -rand(0, 0.7),
  ...over,
});

const around = (x: number, y: number, speed: number): Partial<Piece> => {
  const angle = rand(0, Math.PI * 2);
  const v = rand(0.35, 1) * speed;
  return { x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v };
};

const SCENES: Record<ActiveFestival['motion'], Scene> = {
  parade: (f, colors) => [
    ...many(66, () => make('ribbon', colors, fromBar(f))),
    ...many(26, () => make('star', colors.slice(0, 3), fromBar(f, { fall: rand(150, 420) }))),
    ...many(12, () => make('snowflake', ['#7dd3fc', '#bae6fd'], fromBar(f, { fall: rand(130, 380), sway: rand(40, 80) }))),
  ],
  fireworks: (f, colors) => [
    ...many(34, () =>
      make('spark', colors, {
        x: laneX(f, 0.7),
        y: f.height + rand(0, 40),
        vy: rand(-760, -480),
        fall: -rand(120, 260),
        sway: rand(4, 14),
        age: -rand(0, 0.8),
      })
    ),
    ...many(14, () =>
      make('flare', colors.slice(0, 2), {
        x: laneX(f, 0.8),
        y: f.height + 20,
        vy: rand(-780, -420),
        fall: -rand(90, 260),
        sway: rand(10, 24),
        age: -rand(0, 0.7),
        tilt: 0,
        spin: 0,
      })
    ),
    // Six golden starbursts: in the open columns, and along the top bar
    ...[0.1, 0.35, 0.65, 0.95, 1.2, 1.45].flatMap((delay, i) => {
      const x = i % 2 ? f.left + (f.width - f.left) * rand(0.5, 0.85) : laneX(f, 1);
      const y = i % 2 ? f.top - 22 : f.height * rand(0.35, 0.65);
      return many(14, (n) =>
        make(n % 3 ? 'spark' : 'star', colors.slice(0, 3), {
          ...around(x, y, 520),
          drag: 3.2,
          fall: rand(60, 120),
          sway: 4,
          age: -delay,
          life: rand(1.4, 2),
        })
      );
    }),
  ],
  // Two cannons, three volleys each
  cannons: (f, colors) =>
    many(110, (i) => {
      const fromLeft = i % 2 === 0;
      const angle = rand(-0.25, 0.95);
      const power = rand(350, 1900);
      return make(i % 5 === 0 ? 'star' : 'ribbon', colors, {
        x: fromLeft ? 0 : f.width,
        y: f.top + rand(-20, 10),
        vx: Math.cos(angle) * power * (fromLeft ? 1 : -1),
        vy: Math.sin(angle) * power * 0.5 - 60,
        fall: rand(170, 460),
        age: -Math.floor(i / 37) * 0.32 - rand(0, 0.08),
      });
    }),
  petals: (f, colors) => [
    ...many(64, () =>
      make('petal', colors, fromBar(f, { vx: rand(-40, 150), fall: rand(140, 420), sway: rand(50, 100), spinX: rand(1.5, 4) }))
    ),
    ...many(26, () => make('ribbon', ['#ea580c', '#f97316'], fromBar(f, { w: rand(16, 22), h: 5 }))),
    ...many(14, () => make('spark', ['#fbbf24', '#f59e0b'], fromBar(f, { w: rand(12, 18), fall: rand(120, 360), sway: 10 }))),
  ],
  // Three bands side by side, falling together
  tricolour: (f, colors) =>
    many(110, (i) => {
      const at = fromBar(f, { vx: rand(-60, 60), vy: rand(-120, 0), sway: 34, phase: rand(0, 0.8), fall: rand(190, 480) });
      return make(i % 9 === 8 ? 'star' : 'ribbon', [colors[i % 3]], at);
    }),
  clouds: (f, colors) => [
    ...many(10, (i) =>
      make('cloud', [colors[i % colors.length]], {
        x: i < 6 ? (f.width * (i + 0.5)) / 6 : laneX(f, 1),
        y: i < 6 ? f.top - rand(0, 30) : f.height * rand(0.3, 0.9),
        fall: rand(8, 24),
        sway: 12,
        age: -rand(0, 0.5),
        life: rand(2.7, 3),
      })
    ),
    ...many(76, () => make('ribbon', colors, fromBar(f, { w: rand(8, 12), h: rand(6, 9) }))),
    ...many(12, () => make('star', colors, fromBar(f))),
  ],
};

// ---- Drawing ----

const isPale = (color: string) => color === '#ffffff' || color === '#f0f9ff' || color === '#f1f5f9';

// Glowing shapes are drawn once and reused: blurring a shadow for every piece, on every canvas, in
// every frame is what makes canvas animations stutter
const sprites = new Map<string, HTMLCanvasElement>();
function sprite(key: string, size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  let canvas = sprites.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.translate(size / 2, size / 2);
      paint(ctx);
    }
    sprites.set(key, canvas);
  }
  return canvas;
}

function starPath(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.3 : r;
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
}

// Each is painted at twice the size it is usually shown, with room around it for the glow
const SPRITES = {
  star: (color: string, dark: boolean) =>
    sprite(`star${color}${dark}`, 80, (ctx) => {
      ctx.shadowBlur = 16;
      ctx.shadowColor = color;
      ctx.fillStyle = !dark && isPale(color) ? '#94a3b8' : color;
      starPath(ctx, 20);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = shade(color, 0.65);
      starPath(ctx, 10);
      ctx.fill();
    }),
  snowflake: (color: string, dark: boolean) =>
    sprite(`snow${color}${dark}`, 80, (ctx) => {
      const r = 20;
      ctx.strokeStyle = dark ? color : '#0284c7';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.shadowBlur = 14;
      ctx.shadowColor = color;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r);
        ctx.moveTo(-r * 0.28, -r * 0.85);
        ctx.lineTo(0, -r * 0.55);
        ctx.lineTo(r * 0.28, -r * 0.85);
      }
      ctx.stroke();
    }),
  // A streak 40 long and 6 thick, its head at +20
  spark: (color: string) =>
    sprite(`spark${color}`, 80, (ctx) => {
      const trail = ctx.createLinearGradient(-20, 0, 20, 0);
      trail.addColorStop(0, 'transparent');
      trail.addColorStop(1, color);
      ctx.strokeStyle = trail;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.shadowBlur = 14;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();
    }),
  // A diya's flame, 20 wide and 40 tall
  flare: (color: string) =>
    sprite(`flare${color}`, 96, (ctx) => {
      ctx.shadowBlur = 24;
      ctx.shadowColor = color;
      for (const [size, fill] of [[1, color], [0.55, '#fef08a']] as [number, string][]) {
        const w = 12 * size;
        const h = 20 * size;
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, -h);
        ctx.bezierCurveTo(w * 1.2, -h * 0.1, w, h, 0, h);
        ctx.bezierCurveTo(-w, h, -w * 1.2, -h * 0.1, 0, -h);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }),
  // Powder, soft to its edge
  cloud: (color: string) =>
    sprite(`cloud${color}`, 160, (ctx) => {
      const powder = ctx.createRadialGradient(0, 0, 0, 0, 0, 80);
      powder.addColorStop(0, color);
      powder.addColorStop(0.5, `${color}99`);
      powder.addColorStop(1, `${color}00`);
      ctx.fillStyle = powder;
      ctx.fillRect(-80, -80, 160, 160);
    }),
};

// `w` and `h` are the size the whole sprite, glow included, is shown at
const stamp = (ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, w: number, h = w) =>
  ctx.drawImage(image, -w / 2, -h / 2, w, h);

function drawPiece(ctx: CanvasRenderingContext2D, p: Piece, dark: boolean) {
  const left = 1 - p.age / p.life;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = Math.max(0, Math.min(1, p.age / 0.06, left / 0.28));

  switch (p.shape) {
    case 'ribbon':
    case 'petal': {
      // Turning about X and Y flattens the shape and shows its darker back, like paper in the air
      const faceX = Math.cos(p.rotationX);
      const faceY = Math.cos(p.rotationY);
      const front = faceX * faceY > 0;
      ctx.rotate(p.tilt);
      ctx.scale(Math.sign(faceY || 1) * Math.max(0.35, Math.abs(faceY)), Math.max(0.4, Math.abs(faceX)));
      if (p.shape === 'ribbon') {
        // A bright stripe travels along it as it turns, for the foil
        const shine = 0.5 + 0.4 * Math.sin(p.rotationY);
        const foil = ctx.createLinearGradient(-p.w / 2, 0, p.w / 2, 0);
        const base = front ? p.color : shade(p.color, -0.25);
        foil.addColorStop(0, base);
        foil.addColorStop(shine, front ? shade(p.color, 0.45) : base);
        foil.addColorStop(1, base);
        ctx.fillStyle = foil;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        // White and silver need an edge to show on a white page
        if (!dark && isPale(p.color)) {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1;
          ctx.strokeRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
      } else {
        ctx.fillStyle = front ? p.color : shade(p.color, -0.2);
        ctx.beginPath();
        ctx.moveTo(-p.w / 2, 0);
        ctx.bezierCurveTo(-p.w / 4, -p.h * 0.8, p.w / 3, -p.h * 0.7, p.w / 2, 0);
        ctx.bezierCurveTo(p.w / 3, p.h * 0.7, -p.w / 4, p.h * 0.8, -p.w / 2, 0);
        ctx.fill();
        ctx.strokeStyle = shade(p.color, -0.3);
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-p.w / 2, 0);
        ctx.lineTo(p.w / 4, 0);
        ctx.stroke();
      }
      break;
    }
    case 'star': {
      const twinkle = 0.75 + 0.25 * Math.sin(p.age * 9 + p.phase);
      ctx.rotate(p.tilt * 0.25);
      stamp(ctx, SPRITES.star(p.color, dark), p.w * 2 * twinkle);
      break;
    }
    case 'snowflake':
      ctx.rotate(p.tilt);
      stamp(ctx, SPRITES.snowflake(p.color, dark), p.w * 2);
      break;
    case 'spark':
      // Points the way it is travelling, its head at the piece's position
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.translate(-p.w / 2, 0);
      stamp(ctx, SPRITES.spark(p.color), p.w * 2, (p.h / 6) * 80);
      break;
    case 'flare': {
      const flicker = 1 + 0.12 * Math.sin(p.age * 17 + p.phase);
      stamp(ctx, SPRITES.flare(p.color), (p.w / 24) * 96, (p.h / 40) * 96 * flicker);
      break;
    }
    case 'cloud':
      // Spreads out as it goes
      ctx.globalAlpha *= dark ? 0.4 : 0.34;
      stamp(ctx, SPRITES.cloud(p.color), p.w * (0.4 + 0.6 * Math.sqrt(Math.min(1, p.age / 1.2))));
      break;
  }
  ctx.restore();
}

// Fired from a point: out in an arc to the left, centre and right. Most are thrown exactly
// as hard as it takes to come down in one of the open columns, since the cards hide the rest.
function popper(f: Frame, { motion, confetti }: ActiveFestival, from: Point): Piece[] {
  const puffs = motion === 'clouds';
  return many(puffs ? 60 : 78, (i) => {
    const shape = pick(POPPER[motion]);
    const arm = i % 3; // left, centre, right
    const lanes = f.lanes.filter(([a, b]) => (arm === 0 ? (a + b) / 2 < from.x : (a + b) / 2 > from.x));
    const lane = arm !== 1 && lanes.length ? pick(lanes) : null;
    // Air resistance brings it to a stop after travelling speed / AIR
    const vx = lane ? (rand(lane[0], lane[1]) - from.x) * AIR : rand(-620, 620) * (arm === 1 ? 1 : 1.6);
    const size = rand(50, 120);
    return make(shape, confetti, {
      x: from.x,
      y: from.y,
      vx: vx * rand(0.96, 1.06),
      // Gently upwards at most: the badge is at the top of the screen, and higher would be out of sight
      vy: rand(-190, 260),
      drag: AIR,
      // Light foil falls slower than its weight: between a fifth of gravity and all of it
      fall: (GRAVITY / AIR) * (puffs ? rand(0.12, 0.5) : rand(0.22, 1)),
      sway: shape === 'spark' ? 4 : rand(14, 46),
      spinX: rand(6, 14),
      spinY: rand(6, 14),
      age: -rand(0, 0.1),
      life: rand(2.7, 3.3),
      ...(puffs ? { w: size, h: size } : {}),
    });
  });
}

export class Celebration {
  dark = false;
  private pieces: Piece[] = [];
  private surfaces = new Set<HTMLCanvasElement>();
  private painted = new WeakSet<HTMLCanvasElement>(); // those with something on them
  private frame = 0;
  private last = 0;
  private lastBurst = -Infinity;

  addSurface(canvas: HTMLCanvasElement) {
    this.surfaces.add(canvas);
    return () => {
      this.surfaces.delete(canvas);
    };
  }

  // The festival's opening scene, or with a point, the party popper fired from there
  burst(festival: ActiveFestival, from?: Point) {
    const now = performance.now();
    if (prefersReducedMotion() || now - this.lastBurst < MIN_GAP_MS) return;
    this.lastBurst = now;

    const frame = measure();
    const added = from ? popper(frame, festival, from) : SCENES[festival.motion](frame, festival.confetti);
    this.pieces = [...this.pieces, ...added].slice(-MAX_PIECES);
    if (!this.frame) {
      this.last = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.pieces = [];
    this.lastBurst = -Infinity;
    // Setting the size also wipes the canvas, whatever its transform
    this.surfaces.forEach((canvas) => {
      canvas.width = canvas.width;
      this.painted.delete(canvas);
    });
    sprites.clear();
    shades.clear();
  }

  private tick = (now: number) => {
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0;
    this.last = now;

    for (const p of this.pieces) {
      p.age += dt;
      if (p.age <= 0) continue;
      const ease = 1 - Math.exp(-p.drag * dt);
      p.vx -= p.vx * ease;
      p.vy += (p.fall - p.vy) * ease;
      p.x += (p.vx + Math.sin(p.age * 2.6 + p.phase) * p.sway) * dt;
      p.y += p.vy * dt;
      p.tilt += p.spin * dt;
      p.rotationX += p.spinX * dt;
      p.rotationY += p.spinY * dt;
    }
    this.pieces = this.pieces.filter((p) => p.age < p.life && p.age < LIFE_S);

    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.surfaces.forEach((canvas) => this.paint(canvas, ratio));
    // Nothing left: stop drawing altogether
    this.frame = this.pieces.length ? requestAnimationFrame(this.tick) : 0;
  };

  private paint(canvas: HTMLCanvasElement, ratio: number) {
    const ctx = canvas.getContext('2d');
    const box = canvas.getBoundingClientRect();
    if (!ctx) return;
    const visible = this.pieces.filter((p) => {
      const reach = Math.max(p.w, p.h) + 16;
      return p.age > 0 && p.x > box.left - reach && p.x < box.right + reach && p.y > box.top - reach && p.y < box.bottom + reach;
    });
    // Nothing to show and nothing to wipe
    if (!visible.length && !this.painted.has(canvas)) return;

    const width = Math.round(box.width * ratio);
    const height = Math.round(box.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    // The canvas's own corner becomes its place in the shared scene
    ctx.setTransform(ratio, 0, 0, ratio, -box.left * ratio, -box.top * ratio);
    visible.forEach((p) => drawPiece(ctx, p, this.dark));
    if (visible.length) this.painted.add(canvas);
    else this.painted.delete(canvas);
  }
}
