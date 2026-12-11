// Scramble-text reveals built on GSAP's ScrambleTextPlugin.
//
// Elements marked `data-scramble` (plain-text nodes only) decode themselves
// when they scroll into view: the text is garbled at the moment the tween
// starts, then scrambles into the real copy. If the plugin never loads, or
// the visitor prefers reduced motion, the real text simply stays put — the
// garble only ever exists inside a running tween, so nothing can get stuck.
type GsapModule = typeof import('gsap');

let gsapApi: GsapModule['default'] | null = null;
let ready: Promise<void> | null = null;
let booted = false;

const POOL = 'abcdefghijklmnopqrstuvwxyz';

function garble(text: string) {
  let out = '';
  for (const ch of text) out += /[a-z]/i.test(ch) ? POOL[(Math.random() * POOL.length) | 0] : ch;
  return out;
}

function ensureGsap() {
  if (!ready) {
    ready = (async () => {
      const [{ default: g }, { default: plugin }] = await Promise.all([
        import('gsap'), import('gsap/ScrambleTextPlugin'),
      ]);
      g.registerPlugin(plugin);
      gsapApi = g;
    })();
  }
  return ready;
}

function reveal(el: HTMLElement) {
  if (!gsapApi || el.dataset.scrambleDone) return;
  el.dataset.scrambleDone = 'true';
  const final = el.textContent ?? '';
  if (!final.trim()) return;
  el.textContent = garble(final);
  gsapApi.to(el, {
    scrambleText: { text: final, speed: .34, revealDelay: .3 },
    duration: 1.25,
    ease: 'none',
    onComplete: () => { el.textContent = final; },
  });
}

/** Observe every [data-scramble] element now and as routes mount later. */
export async function initScrambleReveals() {
  if (booted) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  booted = true;
  await ensureGsap();
  if (!gsapApi) { booted = false; return; }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting && entry.target instanceof HTMLElement) {
        reveal(entry.target);
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: .3, rootMargin: '0px 0px -4% 0px' });

  const watch = (node: HTMLElement) => {
    if (node.dataset.scrambleReady) return;
    node.dataset.scrambleReady = 'true';
    observer.observe(node);
  };
  const scan = (root: ParentNode) => {
    if (root instanceof HTMLElement && root.matches('[data-scramble]')) watch(root);
    root.querySelectorAll<HTMLElement>('[data-scramble]').forEach(watch);
  };
  scan(document);

  // Catch headings that mount after client-side navigation (Heoster page,
  // friend files) and elements that remount on state changes (ride caption,
  // active tree friend).
  const mutations = new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => { if (node instanceof HTMLElement) scan(node); });
    }
  });
  mutations.observe(document.body, { childList: true, subtree: true });
}
