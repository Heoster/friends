// Global "air" state for the whole app. One shared wind drives the CSS text
// drift (via classes on <html>), the godswood scene (leaves, branch shake,
// falling leaves) and the ticker mood — so text, foliage and particles always
// agree on which way the air is blowing.
//
// The DOM is only touched on discrete phase changes (a few times per minute),
// never per frame: class toggles re-resolve CSS variables once, and CSS keyframe
// animations do the continuous motion on the compositor.
export type WindPhase = 'calm' | 'breeze' | 'gust';
export type WindState = { dir: 1 | -1; phase: WindPhase; strength: number };

const STRENGTH: Record<WindPhase, number> = { calm: .3, breeze: .55, gust: 1 };

let state: WindState = { dir: Math.random() < .5 ? 1 : -1, phase: 'calm', strength: STRENGTH.calm };
let timer = 0;
let started = false;

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function apply() {
  const root = document.documentElement;
  root.classList.toggle('wind-rtl', state.dir === -1);
  root.classList.toggle('wind-breeze', state.phase === 'breeze');
  root.classList.toggle('wind-gust', state.phase === 'gust');
}

function schedule() {
  const roll = Math.random();
  let next: WindPhase;
  let hold: number;
  if (state.phase === 'calm') {
    // Mostly a building breeze, sometimes straight into a gust.
    next = roll < .55 ? 'breeze' : 'gust';
    hold = rand(3800, 7600);
  } else if (state.phase === 'breeze') {
    next = roll < .55 ? 'calm' : 'gust';
    hold = rand(4200, 8400);
  } else {
    next = roll < .5 ? 'breeze' : 'calm';
    hold = rand(3600, 7000);
  }
  timer = window.setTimeout(() => {
    // Flip the direction on most phase changes so the air visibly changes
    // side: sometimes left → right, sometimes right → left.
    const dir = Math.random() < .6 ? (state.dir === 1 ? -1 : 1) : state.dir;
    state = { dir, phase: next, strength: STRENGTH[next] };
    apply();
    schedule();
  }, hold);
}

/** Start the air cycle. No-op under prefers-reduced-motion or when already running. */
export function startWind() {
  if (started) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  started = true;
  apply();
  schedule();
}

/** Current wind; the scene loop eases toward `strength` itself for smooth gusts. */
export function getWind(): Readonly<WindState> {
  return state;
}

export function stopWind() {
  window.clearTimeout(timer);
}
