/* Campus Gravity: two quiet background animations.
 *  1. Behind the opening (Explore tab): faint pixel cells fade in and out, and every
 *     so often a slow wave of cells piles up from left to right, holds, then fades.
 *  2. The pixel band at the bottom of the page flickers gently.
 * Both use the page's own ink color at low opacity, run at about 12 frames a second,
 * pause when off screen, and are skipped for visitors who ask for reduced motion.
 */
(() => {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const CG = window.CG;
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const FPS = 12;

  function rgb(hex) {
    const h = hex.replace("#", "");
    const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
  }
  let INK = rgb(css("--ink") || "#1F1F1D"), ACCENT = rgb(css("--accent") || "#3F5A70"), BG = rgb(css("--bg") || "#D6D5D0");
  document.addEventListener("cg-theme", () => {
    INK = rgb(css("--ink")); ACCENT = rgb(css("--accent")); BG = rgb(css("--bg"));
  });
  const fill = (ctx, c, a) => { ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

  // Runs draw(t) at about FPS while the element is on screen and the tab is visible
  function loop(target, draw) {
    let on = false, raf = 0, last = 0;
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 1000 / FPS) return;
      last = t;
      draw(t / 1000);
    };
    const start = () => { if (!on) { on = true; raf = requestAnimationFrame(tick); } };
    const stop = () => { on = false; cancelAnimationFrame(raf); };
    new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? start() : stop()))).observe(target);
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : null));
  }

  /* ---------------- 1. opening background ---------------- */
  function hero() {
    const host = document.querySelector(".opening");
    if (!host) return;
    const cv = document.createElement("canvas");
    cv.className = "hero-pixels";
    cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    const ctx = cv.getContext("2d");
    const CELL = 14;
    let cols = 0, rows = 0, cells = [], sweep = null, nextSweep = 2;

    function size() {
      const r = host.getBoundingClientRect();
      const W = document.documentElement.clientWidth;
      cv.style.left = -r.left + "px";       // span the full window width behind the opening
      cv.style.width = W + "px";
      cv.width = Math.ceil(W / CELL) * CELL;
      cv.height = Math.ceil((host.offsetHeight + 36) / CELL) * CELL;
      cv.style.height = cv.height + "px";
      cols = cv.width / CELL; rows = cv.height / CELL;
      cells = [];
    }
    size();
    addEventListener("resize", () => { clearTimeout(size.t); size.t = setTimeout(size, 200); });

    // a cell: position, peak opacity, color, and its timeline (fade in, hold, fade out)
    const spawn = (c, r, t, peak, color, rise, hold, fall) => cells.push({ c, r, t0: t, peak, color, rise, hold, fall });
    const alphaAt = (k, t) => {
      const d = t - k.t0;
      if (d < 0) return 0;
      if (d < k.rise) return k.peak * (d / k.rise);
      if (d < k.rise + k.hold) return k.peak;
      if (d < k.rise + k.hold + k.fall) return k.peak * (1 - (d - k.rise - k.hold) / k.fall);
      return -1;   // finished
    };

    loop(host, (t) => {
      if (Math.abs(host.offsetHeight + 36 - cv.height) > CELL) size();   // the opening changed height
      // twinkle: a few cells appear and fade anywhere
      const n = Math.max(1, Math.round((cols * rows) / 900));
      for (let i = 0; i < n; i++) {
        spawn(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows), t,
          0.04 + Math.random() * 0.07, Math.random() < 0.12 ? "accent" : "ink",
          1.2 + Math.random(), 0.6 + Math.random() * 1.5, 1.8 + Math.random() * 1.2);
      }
      // sweep: a slow front moves left to right and leaves cells piled up behind it
      if (!sweep && t > nextSweep) sweep = { start: t, dur: 16, last: -1 };
      if (sweep) {
        const p = (t - sweep.start) / sweep.dur;
        const front = Math.min(cols - 1, Math.floor(p * cols));
        for (let c = sweep.last + 1; c <= front; c++) {
          const density = 0.38 * (1 - c / cols) + 0.06;   // denser on the left
          for (let r = 0; r < rows; r++) {
            if (Math.random() < density) {
              const left = sweep.dur * (1 - c / cols) + 2.5;          // hold until the wave finishes
              spawn(c, r, t + Math.random() * 0.6, 0.035 + Math.random() * 0.05,
                Math.random() < 0.08 ? "accent" : "ink", 0.9, left, 3.2);
            }
          }
        }
        sweep.last = front;
        if (p >= 1) { sweep = null; nextSweep = t + 8; }
      }
      ctx.clearRect(0, 0, cv.width, cv.height);
      const keep = [];
      for (const k of cells) {
        const a = alphaAt(k, t);
        if (a < 0) continue;
        keep.push(k);
        if (a > 0.002) { fill(ctx, k.color === "accent" ? ACCENT : INK, a.toFixed(3)); ctx.fillRect(k.c * CELL, k.r * CELL, CELL - 1, CELL - 1); }
      }
      cells = keep;
    });
  }

  /* ---------------- 2. bottom band flicker ---------------- */
  function band() {
    const host = document.querySelector(".pixel-band");
    const base = document.getElementById("band");
    if (!host || !base) return;
    const cv = document.createElement("canvas");
    cv.className = "band-flicker";
    cv.setAttribute("aria-hidden", "true");
    host.appendChild(cv);
    const ctx = cv.getContext("2d");
    let flashes = [];
    loop(host, (t) => {
      const m = CG.bandMask;
      if (!m) return;
      if (cv.width !== base.width || cv.height !== base.height) { cv.width = base.width; cv.height = base.height; flashes = []; }
      const total = m.cols * m.rows;
      // a few cells at a time either dim toward the page color or darken slightly
      for (let i = 0; i < Math.max(2, Math.round(total / 260)); i++) {
        const idx = Math.floor(Math.random() * total);
        const kept = m.mask[idx];
        flashes.push({ idx, t0: t, life: 0.35 + Math.random() * 0.9, kind: kept ? (Math.random() < 0.6 ? "dim" : "dark") : "spark" });
      }
      ctx.clearRect(0, 0, cv.width, cv.height);
      flashes = flashes.filter((f) => t - f.t0 < f.life);
      for (const f of flashes) {
        const p = (t - f.t0) / f.life, a = Math.sin(Math.PI * p);   // up then down
        const c = f.idx % m.cols, r = Math.floor(f.idx / m.cols);
        if (f.kind === "dim") fill(ctx, BG, (0.7 * a).toFixed(3));
        else if (f.kind === "dark") fill(ctx, INK, (0.22 * a).toFixed(3));
        else fill(ctx, INK, (0.14 * a).toFixed(3));                 // a brief cell where the band has dissolved
        ctx.fillRect(c * m.cell, r * m.cell, m.cell, m.cell);
      }
    });
  }

  document.addEventListener("cg-ready", () => { hero(); band(); });
})();
