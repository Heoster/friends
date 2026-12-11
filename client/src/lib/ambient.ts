// Ambient atmosphere layer: a fixed canvas of drifting paper motes and red
// petals that lean with the shared wind, plus little spark bursts when the
// visitor taps buttons or links (phone and desktop both).
//
// One canvas, one delta-time loop (~60fps desktop / ~30fps phone), zero DOM
// writes per frame — cheap enough to run next to the three.js grove.
import { getWind } from './wind';

let started = false;

type Mote = {
  x: number; y: number; vx: number; vy: number;
  r: number; rot: number; spin: number;
  petal: boolean; alpha: number; phase: number;
};

type Spark = {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; r: number;
  petal: boolean; rot: number; spin: number;
};

export function startAmbient() {
  if (started) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  started = true;

  const compact = window.matchMedia('(max-width:700px), (pointer:coarse)').matches;
  const canvas = document.createElement('canvas');
  canvas.className = 'ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0;
  let height = 0;
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  const makeMote = (): Mote => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: 0,
    vy: 0,
    r: 1.3 + Math.random() * (compact ? 1.5 : 2.3),
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - .5) * 1.5,
    petal: Math.random() < .4,
    alpha: .14 + Math.random() * .28,
    phase: Math.random() * Math.PI * 2,
  });
  const motes: Mote[] = Array.from({ length: compact ? 13 : 26 }, makeMote);
  const sparks: Spark[] = [];

  // Tap/click sparks — only on real interactive activations, never on scroll
  // drags (those never produce a click).
  window.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('button, a, summary')) return;
    const count = compact ? 7 : 11;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 135;
      sparks.push({
        x: event.clientX,
        y: event.clientY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0,
        maxLife: .5 + Math.random() * .45,
        r: 1.4 + Math.random() * 2.3,
        petal: Math.random() < .55,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - .5) * 10,
      });
    }
    if (sparks.length > 90) sparks.splice(0, sparks.length - 90);
  }, { passive: true });

  const paint = (x: number, y: number, r: number, rot: number, petal: boolean, alpha: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    if (petal) {
      ctx.fillStyle = '#b93542';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#e5c982';
      ctx.beginPath();
      ctx.arc(0, 0, r * .8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  let raf = 0;
  let last = 0;
  const frame = (time: number) => {
    raf = 0;
    if (document.hidden) return;
    const minStep = compact ? 32 : 15.5;
    if (time - last < minStep) { raf = requestAnimationFrame(frame); return; }
    const dt = last ? Math.min((time - last) / 1000, .05) : .033;
    last = time;

    const wind = getWind();
    ctx.clearRect(0, 0, width, height);

    for (const mote of motes) {
      // Ease toward the wind's drift, with a slow vertical wander on top.
      mote.vx += (wind.dir * wind.strength * 26 - mote.vx) * Math.min(1, dt * 1.4);
      mote.vy += (Math.sin(time * .0011 + mote.phase) * 9 - mote.vy) * Math.min(1, dt * 1.1) - 3 * dt;
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt;
      mote.rot += mote.spin * dt;
      if (mote.x < -14) mote.x = width + 14;
      else if (mote.x > width + 14) mote.x = -14;
      if (mote.y < -14) mote.y = height + 14;
      else if (mote.y > height + 14) mote.y = -14;
      paint(mote.x, mote.y, mote.r, mote.rot, mote.petal, mote.alpha);
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.life += dt;
      if (spark.life >= spark.maxLife) { sparks.splice(i, 1); continue; }
      spark.vy += 230 * dt;
      spark.vx *= 1 - 1.7 * dt;
      spark.vy *= 1 - 1.1 * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.rot += spark.spin * dt;
      paint(spark.x, spark.y, spark.r, spark.rot, spark.petal, (1 - spark.life / spark.maxLife) * .85);
    }
  };
  const start = () => { if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; }
    else start();
  });
  start();
}
