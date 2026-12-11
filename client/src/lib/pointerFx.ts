// Desktop-only pointer play (skipped on touch / coarse pointers and under
// prefers-reduced-motion):
//   1. a lagging cursor ring that grows over interactive elements,
//   2. magnetic pull on the two main CTAs,
//   3. 3D tilt on archive photos and the creator portrait (vars on the card,
//      transform on the img — never fights the scroll-reveal tween),
//   4. hero depth: the headline and hello drift opposite the mouse while the
//      CSS wind keeps animating the separate `translate` property.
import gsap from 'gsap';

let started = false;

export function startPointerFx() {
  if (started) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  started = true;

  /* ——— 1. cursor ring ——— */
  const ring = document.createElement('div');
  ring.className = 'cursor-ring';
  ring.setAttribute('aria-hidden', 'true');
  document.body.appendChild(ring);
  const ringX = gsap.quickTo(ring, 'x', { duration: .32, ease: 'power3.out' });
  const ringY = gsap.quickTo(ring, 'y', { duration: .32, ease: 'power3.out' });
  let ringVisible = false;
  let hoverActive = false;

  /* ——— 2. magnetic CTAs ——— */
  const magneticSelector = '.send-button,.tiny-cta';
  let magnetic: HTMLElement | null = null;
  let magX = 0;
  let magY = 0;
  let magTX = 0;
  let magTY = 0;
  let magRaf = 0;
  const magnetFrame = () => {
    magRaf = 0;
    if (!magnetic) return;
    magX += (magTX - magX) * .22;
    magY += (magTY - magY) * .22;
    magnetic.style.setProperty('--mx', `${magX.toFixed(2)}px`);
    magnetic.style.setProperty('--my', `${magY.toFixed(2)}px`);
    if (Math.abs(magTX - magX) > .1 || Math.abs(magTY - magY) > .1) magRaf = requestAnimationFrame(magnetFrame);
  };
  const clearMagnetic = () => {
    if (!magnetic) return;
    magnetic.style.removeProperty('--mx');
    magnetic.style.removeProperty('--my');
    magnetic = null;
    magTX = magTY = magX = magY = 0;
    if (magRaf) cancelAnimationFrame(magRaf);
    magRaf = 0;
  };

  /* ——— 3. photo tilt ——— */
  const tiltSelector = '.archive-card,.heoster-author-portrait';
  let tilted: HTMLElement | null = null;
  const clearTilt = () => {
    if (!tilted) return;
    tilted.style.removeProperty('--rx');
    tilted.style.removeProperty('--ry');
    tilted = null;
  };

  /* ——— 4. hero depth ——— */
  const hero = document.querySelector<HTMLElement>('.opening');
  const heroTitle = document.querySelector<HTMLElement>('#opening-title');
  const heroHello = document.querySelector<HTMLElement>('.opening-hello');
  const titleX = heroTitle ? gsap.quickTo(heroTitle, 'x', { duration: .7, ease: 'power2.out' }) : null;
  const titleY = heroTitle ? gsap.quickTo(heroTitle, 'y', { duration: .7, ease: 'power2.out' }) : null;
  const helloX = heroHello ? gsap.quickTo(heroHello, 'x', { duration: .9, ease: 'power2.out' }) : null;
  const helloY = heroHello ? gsap.quickTo(heroHello, 'y', { duration: .9, ease: 'power2.out' }) : null;
  hero?.addEventListener('pointermove', event => {
    const rect = hero.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - .5;
    const ny = (event.clientY - rect.top) / rect.height - .5;
    titleX?.(-nx * 14);
    titleY?.(-ny * 8);
    helloX?.(-nx * 26);
    helloY?.(-ny * 15);
  }, { passive: true });
  hero?.addEventListener('pointerleave', () => {
    titleX?.(0); titleY?.(0); helloX?.(0); helloY?.(0);
  }, { passive: true });

  /* ——— shared move handler ——— */
  window.addEventListener('pointermove', event => {
    const target = event.target;
    const element = target instanceof Element ? target : null;

    // ring
    ringX(event.clientX);
    ringY(event.clientY);
    if (!ringVisible) { ringVisible = true; ring.classList.add('is-visible'); }
    const overInteractive = !!element?.closest('a,button,summary,[role="button"]');
    if (overInteractive !== hoverActive) {
      hoverActive = overInteractive;
      ring.classList.toggle('is-active', overInteractive);
    }

    // magnetic pull (max ~7px toward the cursor)
    const nextMagnetic = element?.closest<HTMLElement>(magneticSelector) ?? null;
    if (nextMagnetic !== magnetic) {
      clearMagnetic();
      magnetic = nextMagnetic;
    }
    if (magnetic) {
      const rect = magnetic.getBoundingClientRect();
      magTX = Math.max(-7, Math.min(7, (event.clientX - (rect.left + rect.width / 2)) * .28));
      magTY = Math.max(-7, Math.min(7, (event.clientY - (rect.top + rect.height / 2)) * .36));
      if (!magRaf) magRaf = requestAnimationFrame(magnetFrame);
    }

    // tilt
    const nextTilt = element?.closest<HTMLElement>(tiltSelector) ?? null;
    if (nextTilt !== tilted) {
      clearTilt();
      tilted = nextTilt;
    }
    if (tilted) {
      const rect = tilted.getBoundingClientRect();
      const tx = (event.clientX - rect.left) / rect.width - .5;
      const ty = (event.clientY - rect.top) / rect.height - .5;
      tilted.style.setProperty('--rx', `${(-ty * 9).toFixed(2)}deg`);
      tilted.style.setProperty('--ry', `${(tx * 11).toFixed(2)}deg`);
    }
  }, { passive: true });

  const reset = () => {
    ring.classList.remove('is-visible');
    ringVisible = false;
    hoverActive = false;
    ring.classList.remove('is-active');
    clearMagnetic();
    clearTilt();
  };
  window.addEventListener('blur', reset);
  document.addEventListener('mouseleave', reset);
}
