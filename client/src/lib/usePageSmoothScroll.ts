import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import type Lenis from 'lenis';
import { isPageScrollLocked } from './scrollLock';

export type ScrollState = { y: number; velocity: number };

/**
 * Page-scoped smooth scroll for the mobile-only landing (/mobile).
 *
 * Single unified RAF (architectural rule): `lenis.raf(time * 1000)` is driven
 * inside `gsap.ticker.add()` — the same ticker that renders the memory
 * viewer's WebGL frame — so there is never more than one animation loop.
 * Scroll position and velocity are written into a mutable ref, which the
 * viewer's shader uniforms read with zero React re-renders.
 *
 * Scope notes:
 * - The rest of the app keeps native mobile scrolling (standing rule); this
 *   Lenis instance lives only while the /mobile experience is mounted.
 * - It re-registers as `window.__saareLenis` so the shared dialog scroll
 *   lock (`lockPageScroll`) stops it behind overlays, and restores the
 *   previous value on unmount.
 * - `syncTouch: false` keeps native touch momentum; Lenis only smooths wheel
 *   and programmatic scrolls here.
 * - `prefers-reduced-motion`: no Lenis at all — native scroll, velocity
 *   still fed into the ref for completeness.
 */
export function usePageSmoothScroll(): { current: ScrollState } {
  const stateRef = useRef<ScrollState>({ y: 0, velocity: 0 });

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let disposed = false;
    let lenis: Lenis | undefined;
    let removeTicker: (() => void) | undefined;
    let removeListener: (() => void) | undefined;
    const previousLenis = window.__saareLenis;

    if (reduced) {
      let lastY = window.scrollY;
      let lastTime = performance.now();
      const onScroll = () => {
        const now = performance.now();
        const dy = window.scrollY - lastY;
        stateRef.current.y = window.scrollY;
        stateRef.current.velocity = dy / Math.max(now - lastTime, 1);
        lastY = window.scrollY;
        lastTime = now;
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      removeListener = () => window.removeEventListener('scroll', onScroll);
    } else {
      void (async () => {
        const { default: LenisCtor } = await import('lenis');
        if (disposed) return;
        const smooth = new LenisCtor({
          autoRaf: false,
          lerp: .12,
          smoothWheel: true,
          syncTouch: false,
          stopInertiaOnNavigate: true,
          anchors: true,
          respectReducedMotion: true,
        });
        const drive = (time: number) => smooth.raf(time * 1000);
        smooth.on('scroll', instance => {
          stateRef.current.y = instance.scroll;
          stateRef.current.velocity = instance.velocity;
        });
        gsap.ticker.add(drive);
        removeTicker = () => gsap.ticker.remove(drive);
        if (disposed) {
          gsap.ticker.remove(drive);
          smooth.destroy();
          return;
        }
        if (isPageScrollLocked()) smooth.stop();
        lenis = smooth;
        window.__saareLenis = smooth;
      })();
    }

    return () => {
      disposed = true;
      removeListener?.();
      removeTicker?.();
      lenis?.destroy();
      if (window.__saareLenis === lenis) window.__saareLenis = previousLenis;
    };
  }, []);

  return stateRef;
}
