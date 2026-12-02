/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * The celebration engine, ported from the owner's celebration playground
 * (assets/celebrations/playground.html, v7). The spring, confetti, sounds,
 * vibration and icon animations are the playground's own code, so a moment
 * here plays exactly as it did there with the same saved numbers.
 *
 * Browser-only: call from effects and event handlers, never while rendering.
 */

/* ── Phosphor paths (256 viewBox), as the playground used them ─────────── */
const P = {
  boltFill: "M213.85,125.46l-112,120a8,8,0,0,1-13.69-7l14.66-73.33L45.19,143.49a8,8,0,0,1-3-13l112-120a8,8,0,0,1,13.69,7L153.18,90.9l57.63,21.61a8,8,0,0,1,3,12.95Z",
  check: "M232.49,80.49l-128,128a12,12,0,0,1-17,0l-56-56a12,12,0,1,1,17-17L96,183,215.51,63.51a12,12,0,0,1,17,17Z",
  book: "M232,48H160a40,40,0,0,0-32,16A40,40,0,0,0,96,48H24a8,8,0,0,0-8,8V200a8,8,0,0,0,8,8H96a24,24,0,0,1,24,24,8,8,0,0,0,16,0,24,24,0,0,1,24-24h72a8,8,0,0,0,8-8V56A8,8,0,0,0,232,48ZM96,192H32V64H96a24,24,0,0,1,24,24V200A39.81,39.81,0,0,0,96,192Zm128,0H160a39.81,39.81,0,0,0-24,8V88a24,24,0,0,1,24-24h64Z",
  arrow: "M224.49,136.49l-72,72a12,12,0,0,1-17-17L187,140H40a12,12,0,0,1,0-24H187L135.51,64.48a12,12,0,0,1,17-17l72,72A12,12,0,0,1,224.49,136.49Z",
  share: "M176,156a43.78,43.78,0,0,0-29.09,11L106.1,140.8a44.070,44.070,0,0,0,0-25.6L146.91,89a43.83,43.83,0,1,0-13-20.17L93.09,95a44,44,0,1,0,0,65.94L133.9,187.2A44,44,0,1,0,176,156Zm0-120a20,20,0,1,1-20,20A20,20,0,0,1,176,36ZM64,148a20,20,0,1,1,20-20A20,20,0,0,1,64,148Zm112,72a20,20,0,1,1,20-20A20,20,0,0,1,176,220Z",
};
const svg = (d: string, size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;

export const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function esc(t: unknown) {
  return String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
}
export function el(html: string): HTMLElement {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild as HTMLElement;
}

/* ── The owner's 3D icons ──────────────────────────────────────────────── */
const CLAY: Record<string, string[]> = {
  "streak-daily": ["base"],
  "streak-milestone": ["base"],
  "lesson-complete": ["base", "badge"],
  "topic-passed": ["base", "badge"],
  "course-finished": ["base"],
  "jump-passed": ["base", "tick", "rocket"],
  "mock-passed": ["base", "tick", "star"],
  "topic-mastered": ["base", "gem"],
  "first-time": ["cone", "confetti"],
  "streak-lost": ["bottom", "top"],
};
const CLAY_ALIAS: Record<string, string> = { bolt: "streak-daily" };

export function heroIcon(name: string, size: number, attrs = "") {
  const key = CLAY[name] ? name : CLAY_ALIAS[name] ?? "streak-daily";
  const layers = CLAY[key];
  const src = (l: string) => `/celebrate/clay/${key}-${l}.webp`;
  return `<span class="cb-hero" data-clay="${key}" style="width:${size}px;height:${size}px" ${attrs}><span class="stack">${layers
    .map((l) => `<img data-part="${l}" src="${src(l)}" alt="" draggable="false">`)
    .join("")}<span class="shine" style="--mask:url('${src(layers[0])}')"></span></span></span>`;
}

const SPARK = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z"/></svg>`;
const OUT = "cubic-bezier(.2,.8,.2,1)", INOUT = "cubic-bezier(.45,0,.25,1)";
function sparks(hero: HTMLElement, points: number[][], delay = 0, colour = "#fff") {
  points.forEach(([x, y, s = 1], i) => {
    const n = el(`<span class="spark" style="left:${x}%;top:${y}%;color:${colour}">${SPARK}</span>`);
    hero.querySelector(".stack")!.appendChild(n);
    n.animate([
      { opacity: 0, transform: `scale(0) rotate(0deg)` },
      { opacity: 1, transform: `scale(${s}) rotate(45deg)`, offset: .4 },
      { opacity: 0, transform: `scale(0) rotate(90deg)` },
    ], { duration: 650, delay: delay + i * 90, easing: OUT, fill: "both" }).finished.then(() => n.remove(), () => n.remove());
  });
}
function shine(hero: HTMLElement, delay = 350) {
  const s = hero.querySelector(".shine") as HTMLElement;
  s.animate([{ opacity: 1, backgroundPosition: "120% 0" }, { opacity: 1, backgroundPosition: "-20% 0" }], { duration: 700, delay, easing: INOUT });
}
function idle(stack: HTMLElement, size: number) {
  if (size < 40) return;
  stack.animate([{ transform: "translateY(0)" }, { transform: "translateY(-3%)" }, { transform: "translateY(0)" }],
    { duration: 3000, iterations: Infinity, easing: "ease-in-out", composite: "add", delay: 1400 });
}
type Parts = Record<string, HTMLElement>;
const RECIPES: Record<string, (h: HTMLElement, p: Parts) => void> = {
  "streak-daily"(h, p) {
    p.stack.style.transformOrigin = "50% 95%";
    p.stack.animate([
      { transform: "translateY(0) scale(1, 1)" },
      { transform: "translateY(2%) scale(1.06, .9)", offset: .15 },
      { transform: "translateY(-12%) scale(.94, 1.08)", offset: .4 },
      { transform: "translateY(0) scale(1.07, .92)", offset: .65 },
      { transform: "translateY(0) scale(1, 1)" },
    ], { duration: 820, easing: INOUT });
    p.base.animate([{ filter: "brightness(1)" }, { filter: "brightness(1.35)" }, { filter: "brightness(1)" }, { filter: "brightness(1.25)" }, { filter: "brightness(1)" }], { duration: 700, delay: 250 });
    sparks(h, [[28, 22, 1], [76, 30, .8], [70, 80, .7]], 300);
    shine(h, 450);
  },
  "streak-milestone"(h, p) {
    p.stack.animate([{ transform: "perspective(500px) rotateY(0)" }, { transform: "perspective(500px) rotateY(360deg)" }],
      { duration: 900, easing: "cubic-bezier(.3,.1,.2,1)" });
    shine(h, 850);
    sparks(h, [[30, 18, 1], [74, 24, .8], [56, 62, .6]], 950);
  },
  "lesson-complete"(h, p) {
    p.stack.animate([{ transform: "translateY(0)" }, { transform: "translateY(-5%)" }, { transform: "translateY(0)" }], { duration: 700, easing: INOUT });
    p.badge.style.transformOrigin = "74% 17%";
    p.badge.animate([
      { transform: "scale(1) rotate(0)" }, { transform: "scale(1.45) rotate(-14deg)", offset: .35 },
      { transform: "scale(.92) rotate(5deg)", offset: .65 }, { transform: "scale(1) rotate(0)" },
    ], { duration: 650, delay: 220, easing: INOUT });
    sparks(h, [[86, 6, .8], [64, 4, .6]], 380);
    shine(h, 500);
  },
  "topic-passed"(h, p) {
    p.stack.style.transformOrigin = "50% 4%";
    p.stack.animate([
      { transform: "rotate(0)" }, { transform: "rotate(5deg)", offset: .25 }, { transform: "rotate(-4deg)", offset: .55 },
      { transform: "rotate(1.5deg)", offset: .8 }, { transform: "rotate(0)" },
    ], { duration: 1300, easing: "ease-in-out" });
    p.badge.style.transformOrigin = "45% 42%";
    p.badge.animate([
      { transform: "scale(1)" }, { transform: "scale(1.28)", offset: .14 }, { transform: "scale(1)", offset: .3 },
      { transform: "scale(1.16)", offset: .44 }, { transform: "scale(1)", offset: .62 }, { transform: "scale(1)" },
    ], { duration: 1000, delay: 150, easing: "ease-out" });
  },
  "course-finished"(h, p) {
    p.stack.style.transformOrigin = "50% 92%";
    p.stack.animate([
      { transform: "translateY(0) rotate(0) scale(1, 1)" },
      { transform: "translateY(1%) rotate(0) scale(1.05, .93)", offset: .12 },
      { transform: "translateY(-14%) rotate(-7deg) scale(.97, 1.04)", offset: .38 },
      { transform: "translateY(-10%) rotate(6deg) scale(1, 1)", offset: .58 },
      { transform: "translateY(0) rotate(0) scale(1.06, .94)", offset: .8 },
      { transform: "translateY(0) rotate(0) scale(1, 1)" },
    ], { duration: 1000, easing: "ease-in-out" });
    sparks(h, [[16, 14, 1], [86, 20, .9], [50, 2, .7], [12, 60, .6], [90, 64, .6]], 380, "#fff6d6");
    shine(h, 780);
  },
  "jump-passed"(h, p) {
    p.rocket.style.transformOrigin = "67% 20%";
    p.rocket.animate([
      { transform: "translate(0, 0) rotate(0)", filter: "brightness(1)" },
      { transform: "translate(1%, 1%) rotate(0)", filter: "brightness(1.15)", offset: .12 },
      { transform: "translate(9%, -12%) rotate(4deg)", filter: "brightness(1.25)", offset: .4 },
      { transform: "translate(8%, -11%) rotate(-2deg)", offset: .5 },
      { transform: "translate(9.5%, -12.5%) rotate(3deg)", offset: .6 },
      { transform: "translate(0, 0) rotate(0)", filter: "brightness(1)" },
    ], { duration: 1300, easing: "ease-in-out" });
    p.stack.style.transformOrigin = "50% 95%";
    p.stack.animate([{ transform: "skewX(0)" }, { transform: "skewX(-2deg)" }, { transform: "skewX(1.5deg)" }, { transform: "skewX(0)" }], { duration: 900, delay: 120, easing: "ease-in-out" });
    p.tick.style.transformOrigin = "50% 59%";
    p.tick.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(.95)" }, { transform: "scale(1)" }], { duration: 500, delay: 1150, easing: INOUT });
  },
  "mock-passed"(h, p) {
    p.tick.style.transformOrigin = "50% 59%";
    p.tick.animate([
      { transform: "scale(1.9) rotate(-10deg)", opacity: 0 },
      { transform: "scale(.88) rotate(2deg)", opacity: 1, offset: .55 },
      { transform: "scale(1.04) rotate(0)", opacity: 1, offset: .78 },
      { transform: "scale(1) rotate(0)", opacity: 1 },
    ], { duration: 520, easing: "cubic-bezier(.5,0,.75,0)", fill: "backwards" });
    p.stack.animate([{ transform: "translateY(0) scale(1)" }, { transform: "translateY(2%) scale(1.02, .97)" }, { transform: "translateY(0) scale(1)" }], { duration: 260, delay: 290, easing: OUT });
    p.star.style.transformOrigin = "67% 33%";
    p.star.animate([{ transform: "rotate(0) scale(1)" }, { transform: "rotate(216deg) scale(1.5)", offset: .5 }, { transform: "rotate(360deg) scale(1)" }], { duration: 700, delay: 480, easing: INOUT });
    sparks(h, [[70, 26, .7]], 760, "#fff6d6");
  },
  "topic-mastered"(h, p) {
    p.stack.style.transformOrigin = "50% 90%";
    p.stack.animate([
      { transform: "translateY(-22%) rotate(-8deg)", opacity: 0 },
      { transform: "translateY(0) rotate(-8deg) scale(1.08, .9)", opacity: 1, offset: .45 },
      { transform: "translateY(-4%) rotate(5deg) scale(1)", offset: .7 },
      { transform: "translateY(0) rotate(0)", opacity: 1 },
    ], { duration: 900, easing: "ease-in-out" });
    p.gem.style.transformOrigin = "49% 62%";
    p.gem.animate([{ transform: "scale(1)", filter: "brightness(1)" }, { transform: "scale(1.25)", filter: "brightness(1.4)" }, { transform: "scale(1)", filter: "brightness(1)" }], { duration: 500, delay: 780, easing: INOUT });
    sparks(h, [[56, 52, 1], [20, 10, .7], [80, 10, .7], [50, 4, .8]], 820);
  },
  "first-time"(h, p) {
    p.cone.style.transformOrigin = "14% 94%";
    p.cone.animate([
      { transform: "translate(0, 0) rotate(0)" }, { transform: "translate(-4%, 4%) rotate(-7deg)", offset: .2 },
      { transform: "translate(1%, -1%) rotate(2deg)", offset: .55 }, { transform: "translate(0, 0) rotate(0)" },
    ], { duration: 700, easing: "ease-out" });
    p.confetti.style.transformOrigin = "58% 36%";
    p.confetti.animate([
      { transform: "scale(.25) rotate(-20deg)", opacity: 0 },
      { transform: "scale(1.15) rotate(6deg)", opacity: 1, offset: .45 },
      { transform: "scale(.97) rotate(-2deg)", opacity: 1, offset: .75 },
      { transform: "scale(1) rotate(0)", opacity: 1 },
    ], { duration: 800, delay: 90, easing: OUT, fill: "backwards" });
  },
  "streak-lost"(h, p) {
    p.top.style.transformOrigin = "50% 50%";
    p.top.animate([
      { transform: "translate(0, 0) rotate(0)" }, { transform: "translate(-3%, -3%) rotate(-6deg)", offset: .45 },
      { transform: "translate(-2%, -1%) rotate(-4deg)", offset: .65 }, { transform: "translate(0, 0) rotate(0)" },
    ], { duration: 2200, easing: "ease-in-out" });
    p.bottom.style.transformOrigin = "51% 75%";
    p.bottom.animate([
      { transform: "translate(0, 0) rotate(0)" }, { transform: "translate(3%, 6%) rotate(7deg)", offset: .45 },
      { transform: "translate(2%, 4%) rotate(5deg)", offset: .65 }, { transform: "translate(0, 0) rotate(0)" },
    ], { duration: 2200, easing: "ease-in-out" });
    p.stack.animate([{ filter: "saturate(1)" }, { filter: "saturate(.6) brightness(.95)" }, { filter: "saturate(1)" }], { duration: 2200 });
  },
};
function playHero(node: Element | null) {
  const hero = (node?.matches("[data-clay]") ? node : node?.querySelector("[data-clay]")) as HTMLElement | null;
  if (!hero) return;
  const recipe = RECIPES[hero.dataset.clay!];
  const stack = hero.querySelector(".stack") as HTMLElement;
  stack.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  stack.querySelectorAll(".spark").forEach((n) => n.remove());
  if (!recipe || reduceMotion()) return;
  const parts: Parts = { stack };
  for (const img of stack.querySelectorAll<HTMLElement>("img[data-part]")) parts[img.dataset.part!] = img;
  parts.base = parts.base || (stack.querySelector("img") as HTMLElement);
  recipe(hero, parts);
  idle(stack, hero.getBoundingClientRect().width);
}

/* ── Spring → easing curve ─────────────────────────────────────────────── */
const springCache = new Map<string, { easing: string; duration: number }>();
function spring(stiffness: number, damping: number, mass = 1) {
  const key = stiffness + "|" + damping + "|" + mass;
  const hit = springCache.get(key);
  if (hit) return hit;
  let x = 0, v = 0, t = 0;
  const dt = 1 / 1000, xs: number[] = [];
  while (t < 4) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt; x += v * dt; t += dt;
    xs.push(x);
    if (t > 0.08 && Math.abs(x - 1) < 0.0015 && Math.abs(v) < 0.02) break;
  }
  const n = 40, pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const val = i === n ? 1 : xs[Math.min(xs.length - 1, Math.round((i / n) * (xs.length - 1)))];
    pts.push(+val.toFixed(4));
  }
  const out = { easing: `linear(${pts.join(", ")})`, duration: Math.round(t * 1000) };
  springCache.set(key, out);
  return out;
}

/* ── Sound ─────────────────────────────────────────────────────────────── */
let audio: AudioContext | null = null;
function ctx() {
  if (typeof window === "undefined") return null;
  if (!audio) {
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      audio = new AC();
    } catch { audio = null; }
  }
  if (audio && audio.state === "suspended") audio.resume().catch(() => {});
  return audio;
}
/** Browsers only let sound start after a tap; wake the audio on the first one. */
export function primeAudio() {
  if (typeof window === "undefined") return;
  const wake = () => { ctx(); window.removeEventListener("pointerdown", wake, true); window.removeEventListener("keydown", wake, true); };
  window.addEventListener("pointerdown", wake, true);
  window.addEventListener("keydown", wake, true);
}
function tone(ac: AudioContext, out: AudioNode, { f, t0, dur, type = "sine", gain = 0.5, attack = 0.005 }: { f: number; t0: number; dur: number; type?: OscillatorType; gain?: number; attack?: number }) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
}
const SYNTH: Record<string, (ac: AudioContext, out: AudioNode, p: number) => void> = {
  rise: (ac, out, p) => { const t = ac.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ac, out, { f: f * p, t0: t + i * 0.085, dur: 0.42, type: "triangle", gain: 0.4 })); },
};
const buffers = new Map<string, Promise<AudioBuffer | null>>();
function loadBuffer(name: string) {
  const ac = ctx(); if (!ac) return Promise.resolve(null);
  if (!buffers.has(name)) {
    buffers.set(name, fetch(`/celebrate/sfx/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => ac.decodeAudioData(b)).catch(() => null));
  }
  return buffers.get(name)!;
}
export function preloadSound(style?: string) {
  if (typeof style === "string" && style.startsWith("k:")) void loadBuffer(style.slice(2));
}
export function playSound(style: string, volume: number, pitch: number) {
  if (!style || style === "none") return;
  const ac = ctx(); if (!ac) return;
  const out = ac.createGain(); out.gain.value = volume; out.connect(ac.destination);
  if (style.startsWith("k:")) {
    loadBuffer(style.slice(2)).then((buf) => {
      if (!buf) return;
      const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = pitch;
      src.connect(out); src.start();
    });
    return;
  }
  SYNTH[style]?.(ac, out, pitch);
}

/* ── Vibration ─────────────────────────────────────────────────────────── */
const HAPTICS: Record<string, number[]> = { light: [12], success: [10, 50, 22], strong: [35, 40, 70] };
function buzz(kind: string) { try { navigator.vibrate?.(HAPTICS[kind] || HAPTICS.light); } catch { /* not allowed yet */ } }

/* ── Confetti, on one canvas over the whole window ─────────────────────── */
const PALETTES: Record<string, string[]> = {
  brand: ["#c8102e", "#f5c518", "#16794a", "#1d63c9", "#6a45c0", "#bf3579"],
  gold: ["#f5c518", "#ffd95a", "#e9b100", "#fff0b0", "#ffffff"],
  redgold: ["#c8102e", "#f5c518", "#86081e", "#ffd95a"],
  soft: ["#fdeef0", "#fff6d6", "#e6f4ec", "#eaf1fc", "#f1ecfb", "#f5c518"],
};
interface Piece { x: number; y: number; vx: number; vy: number; rot: number; vr: number; wob: number; size: number; color: string; shape: string; life: number; max: number }
class Confetti {
  canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; parts: Piece[] = []; raf = 0;
  w = 0; h = 0; gravity = 0.28; drag = 0.985; bolt = new Path2D(P.boltFill);
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "cb-confetti";
    this.canvas.setAttribute("aria-hidden", "true");
    this.g = this.canvas.getContext("2d")!;
  }
  size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  burst(c: any, origin?: { x: number; y: number }) {
    if (!this.canvas.isConnected) document.body.appendChild(this.canvas);
    this.size();
    const shapes = c.shape === "mix" ? ["rect", "circle", "bolt"] : [c.shape];
    const pal = PALETTES[c.palette] || PALETTES.brand;
    const add = (x: number, y: number, angle: number, spreadDeg: number, n: number) => {
      for (let i = 0; i < n; i++) {
        const a = (angle + (Math.random() - 0.5) * spreadDeg) * Math.PI / 180;
        const sp = c.power * (0.55 + Math.random() * 0.6);
        this.parts.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          rot: Math.random() * 360, vr: (Math.random() - 0.5) * 18,
          wob: Math.random() * 6.28, size: c.size * (0.7 + Math.random() * 0.6),
          color: pal[(Math.random() * pal.length) | 0], shape: shapes[(Math.random() * shapes.length) | 0],
          life: 0, max: c.duration * (0.75 + Math.random() * 0.35),
        });
      }
    };
    const n = Math.round(c.count);
    if (c.origin === "cannons") {
      add(0, this.h * 0.9, -60, c.spread, n / 2);
      add(this.w, this.h * 0.9, -120, c.spread, n / 2);
    } else if (c.origin === "rain") {
      for (let i = 0; i < n; i++) add(Math.random() * this.w, -10, 90, 30, 1);
    } else {
      add(origin ? origin.x : this.w / 2, origin ? origin.y : this.h * 0.42, -90, c.spread, n);
    }
    this.gravity = c.gravity; this.drag = c.drag;
    if (!this.raf) this.loop(performance.now());
  }
  loop(last: number) {
    this.raf = requestAnimationFrame((now) => {
      const dt = Math.min(40, now - last) / 16.67;
      const g = this.g; g.clearRect(0, 0, this.w, this.h);
      this.parts = this.parts.filter((p) => p.life < p.max && p.y < this.h + 40);
      for (const p of this.parts) {
        p.life += dt * 16.67;
        p.vx *= Math.pow(this.drag, dt); p.vy = p.vy * Math.pow(this.drag, dt) + this.gravity * dt;
        p.wob += 0.12 * dt; p.x += (p.vx + Math.sin(p.wob) * 0.6) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        const fade = Math.min(1, (p.max - p.life) / (p.max * 0.25));
        g.save(); g.globalAlpha = Math.max(0, fade); g.translate(p.x, p.y); g.rotate(p.rot * Math.PI / 180);
        g.fillStyle = p.color;
        if (p.shape === "circle") { g.beginPath(); g.arc(0, 0, p.size / 2.4, 0, 6.283); g.fill(); }
        else if (p.shape === "bolt") { const s = p.size / 150; g.scale(s, s); g.translate(-128, -128); g.fill(this.bolt); }
        else { const flip = Math.abs(Math.cos(p.wob)); g.fillRect(-p.size / 2, -p.size / 4 * flip - 1, p.size, p.size / 2 * flip + 2); }
        g.restore();
      }
      if (this.parts.length) this.loop(now);
      else { this.raf = 0; g.clearRect(0, 0, this.w, this.h); this.canvas.remove(); }
    });
  }
}
let confettiLayer: Confetti | null = null;
const confetti = () => (confettiLayer ??= new Confetti());

/* ── The runner: the playground's step helpers ─────────────────────────── */
export type S = Record<string, any>;
export interface Run {
  alive: () => boolean;
  stop: () => void;
  wait: (ms: number) => Promise<void>;
  anim: (node: Element | null, frames: Keyframe[], s: S, overshoot?: number, durOverride?: number) => Promise<void>;
  leave: (node: Element, frames: Keyframe[]) => Promise<void>;
  fade: (node: Element, a: number, b: number, ms: number) => Promise<void>;
  rise: (node: Element | null, s: S) => Promise<void>;
  swell: (node: Element | null, s: S) => Promise<void>;
  count: (node: Element | null, from: number, to: number, ms: number, onStep?: (v: number) => void) => Promise<void>;
  confetti: (s: S, origin?: { x: number; y: number }) => void;
  fx: (s: S) => void;
  hero: (node: Element | null) => void;
  rays: (node: Element | null, s: S) => void;
}
export class Stale extends Error {}

export function makeRun(): Run {
  let alive = true;
  const reduce = reduceMotion();
  // A stopped run rejects its remaining steps; fire-and-forget steps must not
  // turn that into an uncaught error, so each guarded promise is marked handled.
  const guard = <T,>(p: Promise<T>) => {
    const g = p.then((v) => { if (!alive) throw new Stale(); return v; });
    g.catch(() => {});
    return g;
  };
  const run: Run = {
    alive: () => alive,
    stop: () => { alive = false; },
    wait: (ms) => guard(new Promise((r) => setTimeout(r, reduce ? 0 : ms))),
    anim(node, frames, s, overshoot = 1, durOverride = 0) {
      if (!node) return Promise.resolve();
      const sp = spring(s.stiffness, s.damping);
      const opts: KeyframeAnimationOptions = durOverride
        ? { duration: reduce ? 1 : durOverride, easing: "ease-in-out", fill: "both" }
        : overshoot > 1
          ? { duration: reduce ? 1 : Math.max(380, sp.duration * 0.9), easing: "ease-out", fill: "both" }
          : { duration: reduce ? 1 : sp.duration, easing: sp.easing, fill: "both" };
      return guard(node.animate(frames, opts).finished.then(() => {}, () => {}));
    },
    leave(node, frames) { return guard(node.animate(frames, { duration: reduce ? 1 : 300, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "both" }).finished.then(() => {}, () => {})); },
    fade(node, a, b, ms) { return guard(node.animate([{ opacity: a }, { opacity: b }], { duration: reduce ? 1 : ms, easing: "ease", fill: "both" }).finished.then(() => {}, () => {})); },
    rise(node, s) { return run.anim(node, [{ opacity: 0, transform: `translateY(${s.rise}px)` }, { opacity: 1, transform: "translateY(0)" }], s); },
    swell(node, s) { return run.anim(node, [{ transform: "scale(1)" }, { transform: `scale(${s.swell})`, offset: 0.18 }, { transform: "scale(1)" }], s, 1.4); },
    count(node, from, to, ms, onStep) {
      return guard(new Promise<void>((res) => {
        if (!node) return res();
        const start = performance.now(), dur = reduce ? 1 : ms;
        const tick = (now: number) => {
          if (!alive) return res();
          const p = Math.min(1, Math.max(0, (now - start) / dur)), e = 1 - Math.pow(1 - p, 3), v = Math.round(from + (to - from) * e);
          node.textContent = String(v); onStep?.(from + (to - from) * e);
          if (p < 1) requestAnimationFrame(tick); else res();
        };
        requestAnimationFrame(tick);
      }));
    },
    confetti(s, origin) {
      if (reduce) return;
      setTimeout(() => {
        if (!alive) return;
        confetti().burst({ origin: s.cOrigin, shape: s.cShape, palette: s.cPalette, count: s.cCount, size: s.cSize, power: s.cPower, spread: s.cSpread, gravity: s.cGravity, drag: s.cDrag, duration: s.cDuration }, origin);
      }, s.cDelay);
    },
    fx(s) {
      playSound(s.sound, s.volume, s.pitch);
      if (s.haptic !== "none") buzz(s.haptic);
    },
    hero(node) { if (alive) playHero(node); },
    rays(node, s) {
      if (!node || !s.rays) return;
      node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduce ? 1 : 500, fill: "both" });
      if (!reduce) node.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: s.raysSpin * 1000, iterations: Infinity });
    },
  };
  return run;
}

/** Centre of a node, in window coordinates (confetti draws over the window). */
export function centre(node: Element | null) {
  if (!node) return undefined;
  const b = node.getBoundingClientRect();
  return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
}

/** Applies a moment's depth and glow dials to the element it draws in. */
export function applyLook(root: HTMLElement, s: S) {
  root.classList.add("cb-scene");
  root.style.setProperty("--glow", String(s.glow ?? 0.7));
  root.style.setProperty("--depth", String(s.depth ?? 0.7));
  root.style.setProperty("--glow-rgb", s.glowColor ?? "245 197 24");
  root.classList.toggle("cb-gloss", !!s.gloss);
  preloadSound(s.sound);
}

export const ICONS = { ...P, svg };
