/**
 * The eleven moments, each drawn and played the way the playground did it,
 * with the owner's saved numbers (`s`) and the real data (`d`).
 *
 * Overlays (message bar, sheet, full screen) draw into their own layer over
 * the page. Cards (lesson, quiz, jump paper and mock exam results) draw into a
 * spot the page gives them, replacing the old plain result box.
 */
import { applyLook, centre, el, esc, heroIcon, ICONS, makeRun, Stale, type Run, type S } from "./engine";
import { SETTINGS, type MomentId } from "./settings";

const { svg } = ICONS;
const LOCK = (open: boolean, size = 30) =>
  `<img src="/celebrate/icons/${open ? "unlocked" : "locked"}.png" alt="" style="width:${size}px;height:${size}px">`;
const q = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T | null;
const fill = (t: string, v: Record<string, unknown>) => String(t).replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

/* ── Data each moment needs ────────────────────────────────────────────── */
export interface MomentData {
  "streak-daily": { from: number; to: number };
  "streak-started": Record<string, never>;
  "streak-milestone": { n: number };
  "streak-lost": { lost: number; best: number };
  "lesson-complete": { cards: number; exercises: number; next: { label: string; detail: string; button: string } | null };
  "topic-passed": { score: number; passMark: number; next: { number: number; name: string } | null; button: string };
  "topic-mastered": { topicName: string };
  "course-finished": { name: string; topics: number; lessons: number; days: number };
  "jump-passed": { score: number; rows: string[]; heading: string; button: string };
  "mock-passed": { score: number; passMark: number; bars: { label: string; score: number }[] };
  "first-time": { which: "lesson" | "case" | "mock" | "upload" };
}
type Handlers = Partial<Record<string, () => void>>;

interface Scene<K extends MomentId> {
  kind: "overlay" | "card";
  render: (root: HTMLElement, s: S, d: MomentData[K]) => void;
  play: (root: HTMLElement, s: S, d: MomentData[K], run: Run) => Promise<void>;
  /** How an overlay leaves when closed. */
  exit?: (root: HTMLElement, run: Run) => Promise<void>;
}

const sheetExit = async (root: HTMLElement, run: Run) => {
  const dim = q(root, "[data-dim]"), sheet = q(root, "[data-sheet]");
  if (dim) void run.fade(dim, Number(getComputedStyle(dim).opacity), 0, 300);
  if (sheet) await run.leave(sheet, [{ transform: getComputedStyle(sheet).transform }, { transform: "translateY(105%)" }]);
};
const fullExit = async (root: HTMLElement, run: Run) => {
  const full = q(root, "[data-full]");
  if (full) await run.fade(full, 1, 0, 260);
};
const toastExit = async (root: HTMLElement, run: Run) => {
  const toast = q(root, "[data-toast]");
  if (toast) await run.leave(toast, [{ transform: getComputedStyle(toast).transform }, { transform: "translateY(-160%)" }]);
};

const sheetShell = (inner: string, label: string) => `
  <div class="cb-dim" data-dim data-act="close"></div>
  <div class="cb-sheet" data-sheet role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">
    <div class="cb-grab"></div>${inner}
  </div>`;
const fullShell = (inner: string, label: string) => `
  <div class="cb-full" data-full role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">
    <div class="cb-glowbg" data-glow></div><div class="cb-col">${inner}</div>
  </div>`;
const btn = (text: string, act: string, extra = "", cls = "btn btn-primary") =>
  `<button type="button" class="${cls}" data-act="${act}" ${extra}>${text}</button>`;
const canShare = () => typeof navigator !== "undefined" && typeof navigator.share === "function";
const POP = (s: S, rot = 0): Keyframe[] => [
  { opacity: 0, transform: `scale(.3) rotate(${-rot}deg)` },
  { opacity: 1, transform: `scale(${s.swell}) rotate(${rot ? rot / 3 : 0}deg)`, offset: .35 },
  { opacity: 1, transform: "scale(1) rotate(0)" },
];

/* 1. Streak goes up: the chip's bolt swells, the number rolls, a message bar drops in */
const streakDaily: Scene<"streak-daily"> = {
  kind: "overlay",
  render(root, s, d) {
    const v = { next: d.to, after: d.to + 1 };
    root.innerHTML = `<div class="cb-toast" data-toast role="status">
      <span class="cb-bolt-disc" style="width:44px;height:44px">${heroIcon(s.icon, 28, "data-toasticon")}</span>
      <div><b>${esc(fill(s.title, v))}</b><small>${esc(fill(s.body, v))}</small></div></div>`;
  },
  async play(root, s, d, run) {
    await run.wait(s.anticipation);
    const chip = document.querySelector("[data-cb-streak]");
    const bolt = chip?.querySelector("svg") ?? null;
    run.fx(s);
    void run.swell(bolt, s);
    await run.wait(90);
    rollChip(chip, d.from, d.to, s, run);
    if (s.confetti) run.confetti(s, centre(chip));
    if (!s.toast) return;
    await run.wait(s.stagger);
    const toast = q(root, "[data-toast]")!;
    run.hero(q(root, "[data-toasticon]"));
    swipeUpToClose(toast, root);
    await run.anim(toast, [{ transform: "translateY(-160%)" }, { transform: "translateY(0)" }], s);
    await run.wait(s.hold);
    root.dispatchEvent(new Event("cb-close"));
  },
  exit: toastExit,
};
/** Rolls the streak chip's number without touching the DOM React owns: a copy
 *  rolls on top while the real number hides. */
function rollChip(chip: Element | null, from: number, to: number, s: S, run: Run) {
  const num = chip?.querySelector<HTMLElement>("[data-cb-roll]");
  if (!num) return;
  const r = num.getBoundingClientRect(), cs = getComputedStyle(num);
  const lineH = r.height || 20;
  const box = el(`<span aria-hidden="true" style="position:fixed;left:${r.left}px;top:${r.top}px;height:${lineH}px;overflow:hidden;z-index:75;pointer-events:none;font:${cs.font};color:${cs.color};font-variant-numeric:tabular-nums"><span style="display:block"><span style="display:block;height:${lineH}px;line-height:${lineH}px">${from}</span><span style="display:block;height:${lineH}px;line-height:${lineH}px">${to}</span></span></span>`);
  document.body.appendChild(box);
  num.style.visibility = "hidden";
  const done = () => { num.style.visibility = ""; box.remove(); };
  void run.anim(box.firstElementChild, [{ transform: "translateY(0)" }, { transform: `translateY(-${lineH}px)` }], s).then(done, done);
}
function swipeUpToClose(node: HTMLElement, root: HTMLElement) {
  let y0: number | null = null;
  node.addEventListener("pointerdown", (e) => { y0 = e.clientY; });
  node.addEventListener("pointermove", (e) => {
    if (y0 !== null && y0 - e.clientY > 20) { y0 = null; root.dispatchEvent(new Event("cb-close")); }
  });
  node.addEventListener("pointerup", () => { y0 = null; });
}

/* 2. Streak started: a sheet with the bolt, today lit in the week row */
const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
const streakStarted: Scene<"streak-started"> = {
  kind: "overlay",
  render(root, s) {
    const today = (new Date().getDay() + 6) % 7;
    root.innerHTML = sheetShell(`
      <div style="display:grid;place-items:center">
        <div class="cb-rays" data-rays></div>
        <span class="cb-bolt-disc plain" data-big style="position:relative;width:${s.boltSize + 36}px;height:${s.boltSize + 36}px;transform:scale(0);opacity:0">${heroIcon(s.icon, s.boltSize)}</span>
      </div>
      <h3 class="cb-h" data-t style="margin-top:6px;font-size:24px;opacity:0">${esc(s.title)}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(s.body)}</p>
      <div class="cb-week ${s.week ? "" : "cb-hidden"}" data-week style="margin:6px 0 4px;opacity:0">${DAYS.map((dd, i) => `<div class="d"><span class="c" ${i === today ? "data-today" : ""}>${heroIcon("bolt", 18)}</span>${dd}</div>`).join("")}</div>
      ${btn(esc(s.button), "close", 'data-btn style="margin-top:8px;opacity:0"')}`, s.title);
  },
  async play(root, s, _d, run) {
    void run.fade(q(root, "[data-dim]")!, 0, 1, 240);
    await run.anim(q(root, "[data-sheet]"), [{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], s);
    await run.wait(s.anticipation);
    const big = q(root, "[data-big]");
    run.fx(s);
    void run.anim(big, [{ transform: "scale(0.3)", opacity: 0 }, { transform: `scale(${s.swell})`, opacity: 1, offset: 0.35 }, { transform: "scale(1)", opacity: 1 }], s, 1.6);
    run.hero(big);
    run.rays(q(root, "[data-rays]"), s);
    if (s.confetti) run.confetti(s, centre(big));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    if (s.week) {
      await run.wait(s.stagger);
      void run.rise(q(root, "[data-week]"), s);
      await run.wait(s.stagger);
      const today = q(root, "[data-today]")!;
      today.style.background = "#fff6d6";
      void run.anim(today.firstElementChild, [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: `scale(${s.swell})`, offset: .4 }, { opacity: 1, transform: "scale(1)" }], s, 1.4);
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
  },
  exit: sheetExit,
};

/* 3. Streak milestone: full screen, the badge charges up, the number counts */
const streakMilestone: Scene<"streak-milestone"> = {
  kind: "overlay",
  render(root, s, d) {
    const v = { n: d.n };
    root.innerHTML = fullShell(`
      <div style="display:grid;place-items:center">
        <div class="cb-rays" data-rays></div>
        <span class="cb-bolt-disc plain" data-big style="position:relative;width:130px;height:130px">${heroIcon(s.icon, 124)}</span>
      </div>
      <span class="cb-big-num" data-num>0</span>
      <h3 class="cb-h" data-t style="font-size:26px;opacity:0">${esc(fill(s.title, v))}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(fill(s.body, v))}</p>
      <div class="cb-week ${s.dots ? "" : "cb-hidden"}" data-week style="margin:8px 0">${Array.from({ length: Math.min(7, d.n) }, () => `<div class="d"><span class="c">${heroIcon("bolt", 18)}</span></div>`).join("")}</div>
      <div class="cb-btns" data-btns style="margin-top:10px;opacity:0">
        ${s.share && canShare() ? btn(`${svg(ICONS.share, 18)} Share`, "share", "", "btn btn-secondary") : ""}
        ${btn("Continue", "close")}</div>`, fill(s.title, v));
  },
  async play(root, s, d, run) {
    const bolt = q(root, "[data-big]");
    await run.fade(q(root, "[data-full]")!, 0, 1, 260);
    if (s.glow) void run.fade(q(root, "[data-glow]")!, 0, 1, 600);
    const pulse = s.pulses ? s.anticipation / s.pulses : 0;
    for (let i = 0; i < s.pulses; i++) {
      void run.anim(bolt, [{ transform: "scale(1)" }, { transform: "scale(.88)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }], s, 0, pulse);
      await run.wait(pulse);
    }
    if (!s.pulses) await run.wait(s.anticipation);
    await run.count(q(root, "[data-num]"), 0, d.n, s.countMs);
    run.fx(s);
    void run.swell(bolt, s);
    run.hero(bolt);
    run.rays(q(root, "[data-rays]"), s);
    if (s.confetti) run.confetti(s, centre(bolt));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    if (s.dots) {
      await run.wait(s.stagger);
      for (const c of root.querySelectorAll<HTMLElement>("[data-week] .c")) {
        c.style.background = "#fff6d6";
        void run.anim(c.firstElementChild, [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: `scale(${s.swell})`, offset: .4 }, { opacity: 1, transform: "scale(1)" }], s, 1.4);
        await run.wait(Math.max(40, s.stagger / 2));
      }
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btns]"), s);
  },
  exit: fullExit,
};

/* 4. Lesson complete: in the lesson's own space */
const lessonComplete: Scene<"lesson-complete"> = {
  kind: "card",
  render(root, s, d) {
    root.innerHTML = `<div class="cb-card">
      <div style="display:grid;place-items:center"><div class="cb-rays" data-rays></div>
        <span data-tick style="position:relative;display:grid;place-items:center;transform:scale(0)">${heroIcon(s.icon, 112)}</span></div>
      <h2 class="cb-h" data-t style="margin-top:4px;font-size:22px;opacity:0">${esc(s.title)}</h2>
      <div class="cb-stats ${s.stats ? "" : "cb-hidden"}" data-stats style="opacity:0">
        <div class="cb-stat"><b data-c1>0</b><span>Cards</span></div>
        <div class="cb-stat"><b data-c2>0</b><span>Exercises</span></div></div>
      <div class="cb-row ${s.next && d.next ? "" : "cb-hidden"}" data-next style="opacity:0">
        <span class="ico" style="background:var(--primary);color:#fff">${svg(ICONS.book, 20)}</span>
        <div><small>Up next · ${esc(d.next?.label ?? "")}</small><b>${esc(d.next?.detail ?? "")}</b></div></div>
      <div class="cb-col-btns">
        ${d.next ? btn(`${esc(d.next.button)} ${svg(ICONS.arrow, 18)}`, "primary", 'data-btn style="opacity:0"') : ""}
        ${btn("Back to the path", "secondary", `data-btn2 style="opacity:0"`, d.next ? "btn btn-quiet" : "btn btn-primary")}
      </div></div>`;
  },
  async play(root, s, d, run) {
    await run.wait(s.anticipation);
    const tick = q(root, "[data-tick]");
    run.fx(s);
    void run.anim(tick, [{ transform: "scale(0.3)" }, { transform: `scale(${s.swell})`, offset: .35 }, { transform: "scale(1)" }], s, 1.6);
    run.hero(tick);
    run.rays(q(root, "[data-rays]"), s);
    if (s.confetti) run.confetti(s, centre(tick));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    if (s.stats) {
      await run.wait(s.stagger);
      void run.rise(q(root, "[data-stats]"), s);
      void run.count(q(root, "[data-c1]"), 0, d.cards, s.countMs);
      void run.count(q(root, "[data-c2]"), 0, d.exercises, s.countMs);
      await run.wait(s.countMs * 0.6);
    }
    if (s.next && d.next) { await run.wait(s.stagger); void run.rise(q(root, "[data-next]"), s); }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
    await run.wait(s.stagger / 2);
    void run.rise(q(root, "[data-btn2]"), s);
  },
};

/* 5. Topic passed: the score ring fills, the badge pops, the next topic unlocks */
const topicPassed: Scene<"topic-passed"> = {
  kind: "card",
  render(root, s, d) {
    const r = 60, C = 2 * Math.PI * r;
    root.innerHTML = `<div class="cb-card">
      <div class="cb-ring"><svg viewBox="0 0 150 150"><circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--raised)" stroke-width="${s.ringWidth}"/>
        <circle data-arc cx="75" cy="75" r="${r}" fill="none" stroke="var(--green)" stroke-width="${s.ringWidth}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"/>
        <line x1="75" y1="${75 - r - s.ringWidth / 2 - 3}" x2="75" y2="${75 - r + s.ringWidth / 2 + 3}" stroke="var(--ink)" stroke-width="2" transform="rotate(${d.passMark * 3.6} 75 75)"/></svg>
        <div class="num"><span><span data-num>0</span><small style="font-size:20px">%</small></span></div></div>
      <div style="display:flex;align-items:center;justify-content:center;gap:10px">
        ${s.showHero ? `<span data-trophy style="opacity:0;display:inline-grid">${heroIcon(s.icon, 64)}</span>` : ""}
        <span class="cb-stamp" data-stamp>${svg(ICONS.check, 16)} ${esc(s.stamp)}</span></div>
      <p class="cb-p" style="font-size:15px">Pass mark ${d.passMark}%</p>
      <div class="cb-row ${s.unlock && d.next ? "" : "cb-hidden"}" data-next>
        <span class="ico" data-lockico>${LOCK(false)}</span>
        <div><small data-nextsmall>Locked</small><b>${d.next ? `Topic ${d.next.number}: ${esc(d.next.name)}` : ""}</b></div></div>
      <div class="cb-col-btns">
        ${btn(esc(d.button), "primary", 'data-btn style="opacity:0"')}
        ${btn("Another round", "secondary", 'data-btn2 style="opacity:0"', "btn btn-quiet")}
      </div></div>`;
  },
  async play(root, s, d, run) {
    await run.wait(s.anticipation);
    const arc = q<SVGCircleElement>(root, "[data-arc]")!, C = 2 * Math.PI * 60;
    await run.count(q(root, "[data-num]"), 0, d.score, s.countMs, (v) => arc.setAttribute("stroke-dashoffset", String(C * (1 - v / 100))));
    run.fx(s);
    const stamp = q(root, "[data-stamp]");
    void run.anim(stamp, [{ opacity: 0, transform: "scale(.4) rotate(-8deg)" }, { opacity: 1, transform: `scale(${s.swell}) rotate(-3deg)`, offset: .35 }, { opacity: 1, transform: "scale(1) rotate(0)" }], s, 1.6);
    const trophy = q(root, "[data-trophy]");
    if (trophy) {
      void run.anim(trophy, [{ opacity: 0, transform: "scale(.3) rotate(-14deg)" }, { opacity: 1, transform: `scale(${s.swell}) rotate(4deg)`, offset: .35 }, { opacity: 1, transform: "scale(1) rotate(0)" }], s, 1.6);
      run.hero(trophy);
    }
    if (s.confetti) run.confetti(s, centre(stamp));
    if (s.unlock && d.next) {
      await run.wait(s.stagger + 150);
      const ico = q(root, "[data-lockico]")!, row = q(root, "[data-next]")!;
      await run.anim(ico, [{ transform: "scale(1) rotate(0)" }, { transform: "scale(.8) rotate(-12deg)" }], s, 0, 140);
      ico.innerHTML = LOCK(true);
      row.style.background = "var(--primary-soft)";
      q(root, "[data-nextsmall]")!.textContent = "Unlocked";
      void run.anim(ico, [{ transform: "scale(.8) rotate(-12deg)" }, { transform: `scale(${s.swell}) rotate(6deg)`, offset: .4 }, { transform: "scale(1) rotate(0)" }], s, 1.4);
      if (s.unlockSound !== "none") run.fx({ ...s, sound: s.unlockSound, haptic: "none" });
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
    await run.wait(s.stagger / 2);
    void run.rise(q(root, "[data-btn2]"), s);
  },
};

/* 6. Course finished: full screen with the trophy and three numbers */
const courseFinished: Scene<"course-finished"> = {
  kind: "overlay",
  render(root, s, d) {
    const v = { name: d.name };
    root.innerHTML = fullShell(`
      <div style="display:grid;place-items:center">
        <div class="cb-rays" data-rays></div>
        <span data-hero style="position:relative;display:inline-grid;opacity:0">${heroIcon(s.icon, 140)}</span>
      </div>
      <h3 class="cb-h" data-t style="margin-top:4px;font-size:26px;opacity:0;text-wrap:balance">${esc(fill(s.title, v))}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(fill(s.body, v))}</p>
      <div class="cb-stats ${s.stats ? "" : "cb-hidden"}" data-stats style="grid-template-columns:repeat(3,1fr);margin-top:6px;opacity:0">
        <div class="cb-stat"><b data-c1>0</b><span>Topics</span></div>
        <div class="cb-stat"><b data-c2>0</b><span>Lessons</span></div>
        <div class="cb-stat"><b data-c3>0</b><span>Days</span></div></div>
      <div class="cb-btns" data-btns style="margin-top:10px;opacity:0">
        ${s.share && canShare() ? btn(`${svg(ICONS.share, 18)} Share`, "share", "", "btn btn-secondary") : ""}
        ${btn("Continue", "close")}</div>`, fill(s.title, v));
  },
  async play(root, s, d, run) {
    const hero = q(root, "[data-hero]");
    await run.fade(q(root, "[data-full]")!, 0, 1, 260);
    void run.fade(q(root, "[data-glow]")!, 0, 1, 600);
    await run.wait(s.anticipation);
    run.fx(s);
    void run.anim(hero, [{ opacity: 0, transform: "scale(.3) translateY(30px)" }, { opacity: 1, transform: `scale(${s.swell})`, offset: .35 }, { opacity: 1, transform: "scale(1)" }], s, 1.6);
    run.hero(hero);
    run.rays(q(root, "[data-rays]"), s);
    if (s.confetti) run.confetti(s, centre(hero));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    if (s.stats) {
      await run.wait(s.stagger);
      void run.rise(q(root, "[data-stats]"), s);
      void run.count(q(root, "[data-c1]"), 0, d.topics, s.countMs);
      void run.count(q(root, "[data-c2]"), 0, d.lessons, s.countMs);
      void run.count(q(root, "[data-c3]"), 0, d.days, s.countMs);
      await run.wait(s.countMs * 0.6);
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btns]"), s);
  },
  exit: fullExit,
};

/* 7. Jump paper passed: paper and rocket, then the skipped topics unlock one by one */
const jumpPassed: Scene<"jump-passed"> = {
  kind: "card",
  render(root, s, d) {
    root.innerHTML = `<div class="cb-card" style="gap:10px;padding:16px">
      <span data-hero style="display:inline-grid;opacity:0">${heroIcon(s.icon, 96)}</span>
      <div style="font-size:44px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums"><span data-num>0</span><small style="font-size:20px">%</small></div>
      <h2 class="cb-h" data-t style="font-size:20px;opacity:0">${esc(s.title)}</h2>
      <p class="cb-p" data-t2 style="font-size:15px;opacity:0">${esc(d.heading)}</p>
      <div style="display:flex;flex-direction:column;gap:6px;width:100%">
        ${d.rows.map((name) => `<div class="cb-row" data-row style="padding:6px 10px">
          <span class="ico" data-lock style="width:32px;height:32px">${LOCK(false, 26)}</span>
          <div><small data-st>Locked</small><b style="font-size:14px">${esc(name)}</b></div></div>`).join("")}
      </div>
      ${btn(esc(d.button), "primary", 'data-btn style="opacity:0"')}
    </div>`;
  },
  async play(root, s, d, run) {
    await run.wait(s.anticipation);
    const hero = q(root, "[data-hero]");
    void run.anim(hero, POP(s, 10), s, 1.6);
    run.hero(hero);
    await run.count(q(root, "[data-num]"), 0, d.score, s.countMs);
    run.fx(s);
    if (s.confetti) run.confetti(s, centre(hero));
    void run.rise(q(root, "[data-t]"), s);
    void run.rise(q(root, "[data-t2]"), s);
    await run.wait(s.stagger);
    for (const row of root.querySelectorAll<HTMLElement>("[data-row]")) {
      const ico = q(row, "[data-lock]")!;
      ico.innerHTML = LOCK(true, 26);
      row.style.background = "var(--primary-soft)";
      q(row, "[data-st]")!.textContent = "Unlocked";
      void run.anim(ico, [{ transform: "scale(.7) rotate(-12deg)" }, { transform: `scale(${s.swell}) rotate(6deg)`, offset: .4 }, { transform: "scale(1) rotate(0)" }], s, 1.4);
      if (s.rowSound !== "none") run.fx({ ...s, sound: s.rowSound, haptic: "none" });
      await run.wait(s.rowGap);
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
  },
};

/* 8. Mock exam passed: the clipboard stamps, the paper bars fill */
const mockPassed: Scene<"mock-passed"> = {
  kind: "card",
  render(root, s, d) {
    root.innerHTML = `<div class="cb-card" style="gap:10px;padding:18px">
      <span class="cb-eyebrow">Your last sitting</span>
      <span data-hero style="display:inline-grid">${heroIcon(s.icon, 104)}</span>
      <div style="font-size:48px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums"><span data-num>0</span><small style="font-size:20px">%</small></div>
      <span class="cb-stamp" data-stamp>${svg(ICONS.check, 16)} ${esc(s.stamp)}</span>
      <h2 class="cb-h" data-t style="font-size:20px;opacity:0">${esc(s.title)}</h2>
      <p class="cb-p" style="font-size:14px">Pass mark ${d.passMark}%</p>
      <div class="${s.bars ? "" : "cb-hidden"}" style="display:flex;flex-direction:column;gap:8px;width:100%;text-align:left">
        ${d.bars.map((b) => `<div><div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:var(--ink-muted)"><span>${esc(b.label)}</span><span>${b.score}%</span></div>
          <div style="height:8px;border-radius:4px;background:var(--raised);overflow:hidden;margin-top:3px"><div data-bar="${b.score}" style="height:100%;width:0;border-radius:4px;background:${b.score >= d.passMark ? "var(--green)" : "var(--amber)"}"></div></div></div>`).join("")}
      </div></div>`;
  },
  async play(root, s, d, run) {
    await run.wait(s.anticipation);
    await run.count(q(root, "[data-num]"), 0, d.score, s.countMs);
    const hero = q(root, "[data-hero]"), stamp = q(root, "[data-stamp]");
    run.fx(s);
    run.hero(hero);
    void run.anim(stamp, [{ opacity: 0, transform: "scale(.4) rotate(-8deg)" }, { opacity: 1, transform: `scale(${s.swell}) rotate(-3deg)`, offset: .35 }, { opacity: 1, transform: "scale(1) rotate(0)" }], s, 1.6);
    if (s.confetti) run.confetti(s, centre(stamp));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    if (s.bars) {
      for (const b of root.querySelectorAll<HTMLElement>("[data-bar]")) {
        await run.wait(s.stagger);
        void run.anim(b, [{ width: "0%" }, { width: b.dataset.bar + "%" }], s);
      }
    }
  },
};

/* 9. Topic mastered: a sheet, the crown drops in, the gold bar fills */
const topicMastered: Scene<"topic-mastered"> = {
  kind: "overlay",
  render(root, s, d) {
    root.innerHTML = sheetShell(`
      <div style="display:grid;place-items:center">
        <div class="cb-rays" data-rays></div>
        <span data-hero style="position:relative;display:inline-grid;opacity:0">${heroIcon(s.icon, 120)}</span>
      </div>
      <h3 class="cb-h" data-t style="margin-top:4px;font-size:24px;opacity:0">${esc(s.title)}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(d.topicName)}: you know this one for the long run.</p>
      <div data-barwrap class="${s.bar ? "" : "cb-hidden"}" style="width:100%;opacity:0">
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;color:var(--ink-muted)"><span>Mastery</span><span><span data-pc>0</span>%</span></div>
        <div style="height:12px;border-radius:6px;background:var(--raised);overflow:hidden;margin-top:4px"><div data-fill style="height:100%;width:0;background:linear-gradient(90deg,#f5c518,#ffd95a)"></div></div></div>
      ${btn(esc(s.button), "close", 'data-btn style="margin-top:8px;opacity:0"')}`, s.title);
  },
  async play(root, s, _d, run) {
    void run.fade(q(root, "[data-dim]")!, 0, 1, 240);
    await run.anim(q(root, "[data-sheet]"), [{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], s);
    await run.wait(s.anticipation);
    const hero = q(root, "[data-hero]");
    run.fx(s);
    void run.anim(hero, [{ opacity: 0, transform: "scale(.4)" }, { opacity: 1, transform: `scale(${s.swell})`, offset: .35 }, { opacity: 1, transform: "scale(1)" }], s, 1.6);
    run.hero(hero);
    run.rays(q(root, "[data-rays]"), s);
    if (s.confetti) run.confetti(s, centre(hero));
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    if (s.bar) {
      await run.wait(s.stagger);
      void run.rise(q(root, "[data-barwrap]"), s);
      const bar = q(root, "[data-fill]")!;
      await run.count(q(root, "[data-pc]"), 0, 100, s.countMs, (v) => { bar.style.width = v + "%"; });
    }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
  },
  exit: sheetExit,
};

/* 10. First time: the party popper, once each ever */
const FIRSTS = {
  lesson: ["First lesson done!", "That's the hardest one. The next is easier.", "Next"],
  case: ["Your first case!", "You took a full history. That's how real ward rounds start.", "See how you did"],
  mock: ["First mock exam done!", "Now you know what the real one feels like.", "See results"],
  upload: ["First slides uploaded!", "We've turned them into questions for you.", "Start practising"],
} as const;
const firstTime: Scene<"first-time"> = {
  kind: "overlay",
  render(root, s, d) {
    const [t, b, label] = FIRSTS[d.which];
    root.innerHTML = sheetShell(`
      <span data-hero style="position:relative;display:inline-grid;opacity:0">${heroIcon(s.icon, 104)}</span>
      <h3 class="cb-h" data-t style="margin-top:4px;font-size:24px;opacity:0">${esc(t)}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(b)}</p>
      ${btn(esc(label), "close", 'data-btn style="margin-top:8px;opacity:0"')}`, t);
  },
  async play(root, s, _d, run) {
    const hero = q(root, "[data-hero]");
    void run.fade(q(root, "[data-dim]")!, 0, 1, 240);
    await run.anim(q(root, "[data-sheet]"), [{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], s);
    await run.wait(s.anticipation);
    run.fx(s);
    void run.anim(hero, [{ opacity: 0, transform: "scale(.4) rotate(-12deg)" }, { opacity: 1, transform: `scale(${s.swell}) rotate(4deg)`, offset: .35 }, { opacity: 1, transform: "scale(1) rotate(0)" }], s, 1.6);
    run.hero(hero);
    if (s.confetti) { const r = centre(hero); run.confetti(s, r && { x: r.x + 20, y: r.y - 20 }); }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
  },
  exit: sheetExit,
};

/* 11. Streak lost: gentle, never a punishment */
const streakLost: Scene<"streak-lost"> = {
  kind: "overlay",
  render(root, s, d) {
    const v = { lost: d.lost };
    root.innerHTML = sheetShell(`
      <span data-hero style="position:relative;display:inline-grid;opacity:0">${heroIcon(s.icon, 96)}</span>
      <h3 class="cb-h" data-t style="margin-top:4px;font-size:22px;opacity:0;text-wrap:balance">${esc(fill(s.title, v))}</h3>
      <p class="cb-p" data-b style="opacity:0">${esc(s.body)}</p>
      <p data-best class="${s.best ? "" : "cb-hidden"}" style="margin:0;font-size:13px;font-weight:700;color:var(--ink-subtle);opacity:0">Best streak: ${d.best} day${d.best === 1 ? "" : "s"}</p>
      <div class="cb-col-btns">
        ${btn(esc(s.button), "close", 'data-btn style="margin-top:8px;opacity:0"')}
        ${s.later ? btn("Not now", "close", 'data-btn2 style="opacity:0"', "btn btn-quiet") : ""}
      </div>`, fill(s.title, v));
  },
  async play(root, s, _d, run) {
    await run.wait(s.anticipation);
    void run.fade(q(root, "[data-dim]")!, 0, 1, 400);
    await run.anim(q(root, "[data-sheet]"), [{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], s);
    const hero = q(root, "[data-hero]")!;
    run.fx(s);
    void run.fade(hero, 0, 1, 400);
    run.hero(hero);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-t]"), s);
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-b]"), s);
    if (s.best) { await run.wait(s.stagger); void run.rise(q(root, "[data-best]"), s); }
    await run.wait(s.stagger);
    void run.rise(q(root, "[data-btn]"), s);
    if (s.later) { await run.wait(s.stagger / 2); void run.rise(q(root, "[data-btn2]"), s); }
  },
  exit: sheetExit,
};

const SCENES: { [K in MomentId]: Scene<K> } = {
  "streak-daily": streakDaily,
  "streak-started": streakStarted,
  "streak-milestone": streakMilestone,
  "streak-lost": streakLost,
  "lesson-complete": lessonComplete,
  "topic-passed": topicPassed,
  "topic-mastered": topicMastered,
  "course-finished": courseFinished,
  "jump-passed": jumpPassed,
  "mock-passed": mockPassed,
  "first-time": firstTime,
};

function wire(root: HTMLElement, handlers: Handlers, shareText?: string) {
  const stop = new AbortController();
  root.addEventListener("click", (e) => {
    const target = (e.target as Element).closest<HTMLElement>("[data-act]");
    if (!target || !root.contains(target)) return;
    const act = target.dataset.act!;
    if (act === "share" && shareText) {
      navigator.share?.({ text: shareText, url: location.origin }).catch(() => {});
      return;
    }
    handlers[act]?.();
  }, { signal: stop.signal });
  return () => stop.abort();
}

const playSafely = (p: Promise<void>) => p.catch((e) => { if (!(e instanceof Stale)) console.error(e); });

/* ── Overlays: one at a time, in the order they were asked for ─────────── */
let queue: Promise<void> = Promise.resolve();

/**
 * Shows an overlay moment and resolves once it has been closed. Overlays
 * queue, so a first-time sheet and a streak milestone never stack.
 */
export function showMoment<K extends MomentId>(id: K, data: MomentData[K], opts: { onClose?: () => void } = {}): Promise<void> {
  const next = queue.then(() => new Promise<void>((resolve) => {
    const s = SETTINGS[id] as S, scene = SCENES[id] as Scene<K>;
    const layer = document.createElement("div");
    layer.className = "cb-layer";
    applyLook(layer, s);
    scene.render(layer, s, data);
    document.body.appendChild(layer);
    const blocking = !!layer.querySelector("[data-dim], [data-full]");
    const previousOverflow = document.body.style.overflow;
    if (blocking) document.body.style.overflow = "hidden";
    (layer.querySelector("[role=dialog]") as HTMLElement | null)?.focus({ preventScroll: true });

    const run = makeRun();
    let closing = false;
    const close = async () => {
      if (closing) return;
      closing = true;
      run.stop();
      const exitRun = makeRun();
      try { await scene.exit?.(layer, exitRun); } catch { /* finished early */ }
      layer.remove();
      if (blocking) document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
      opts.onClose?.();
      resolve();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") void close(); };
    window.addEventListener("keydown", onKey);
    layer.addEventListener("cb-close", () => void close());
    const title = layer.querySelector("[aria-label]")?.getAttribute("aria-label") ?? "MedPrep";
    wire(layer, { close: () => void close() }, `${title} — on MedPrep`);
    void playSafely(scene.play(layer, s, data, run));
  }));
  queue = next;
  return next;
}

/** Draws a card moment into `host` and plays it. Returns a cleanup. */
export function mountCard<K extends MomentId>(host: HTMLElement, id: K, data: MomentData[K], handlers: Handlers) {
  const s = SETTINGS[id] as S, scene = SCENES[id] as Scene<K>;
  applyLook(host, s);
  scene.render(host, s, data);
  const unwire = wire(host, handlers);
  const run = makeRun();
  void playSafely(scene.play(host, s, data, run));
  return () => { run.stop(); unwire(); host.innerHTML = ""; };
}
