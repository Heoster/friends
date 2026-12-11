import { useEffect } from 'react';
import type Lenis from 'lenis';
import { isPageScrollLocked } from './scrollLock';

declare global { interface Window { __saareLenis?: Lenis } }
const compactQuery = '(max-width: 700px), (pointer: coarse)';

// Lenis runs on every device except prefers-reduced-motion. Exactly one driver
// calls lenis.raf in either mode:
//   - phone/tablet (compact): Lenis's own `autoRaf`, so the GSAP/ScrollTrigger
//     bundle is never downloaded on touch devices (nothing on the compact path
//     uses ScrollTrigger — reveals use IntersectionObserver, the ride is a DOM
//     carousel, the tree reads native scroll);
//   - desktop: the GSAP ticker, which ScrollTrigger must share.
// `syncTouch` stays off so native touch scrolling keeps its momentum; Lenis
// only smooths wheel and programmatic scrolls on phones.
export function useSmoothScroll() {
  useEffect(() => {
    const compact = window.matchMedia(compactQuery);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lenis: Lenis | undefined;
    let removeScrollListener: (() => void) | undefined;
    let removeTicker: (() => void) | undefined;
    let generation = 0;
    let disposed = false;

    const stop = () => {
      removeScrollListener?.(); removeScrollListener = undefined;
      removeTicker?.(); removeTicker = undefined;
      lenis?.destroy(); lenis = undefined;
      delete window.__saareLenis;
    };

    const configure = async () => {
      const current = ++generation;
      stop();
      if (reducedMotion.matches) return;
      const onCompact = compact.matches;
      const LenisModule = await import('lenis');
      if (disposed || current !== generation || reducedMotion.matches || compact.matches !== onCompact) return;
      const smooth = new LenisModule.default({
        autoRaf: onCompact,
        lerp: .11,
        smoothWheel: true,
        syncTouch: false,
        stopInertiaOnNavigate: true,
        anchors: true,
        respectReducedMotion: true,
      });
      if (!onCompact) {
        const [gsapModule, triggerModule] = await Promise.all([
          import('gsap'), import('gsap/ScrollTrigger'),
        ]);
        if (disposed || current !== generation || compact.matches !== onCompact || reducedMotion.matches) {
          smooth.destroy();
          return;
        }
        const gsap = gsapModule.default;
        const { ScrollTrigger } = triggerModule;
        gsap.registerPlugin(ScrollTrigger);
        const update = (time: number) => smooth.raf(time * 1000);
        smooth.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(update);
        gsap.ticker.lagSmoothing(0);
        removeScrollListener = () => smooth.off('scroll', ScrollTrigger.update);
        removeTicker = () => gsap.ticker.remove(update);
      }
      // Checked after every await so a dialog that opened (and possibly
      // closed) while chunks loaded cannot leave Lenis stuck stopped.
      if (isPageScrollLocked()) smooth.stop();
      lenis = smooth;
      window.__saareLenis = smooth;
    };

    compact.addEventListener('change', configure);
    reducedMotion.addEventListener('change', configure);
    void configure();
    return () => {
      disposed = true; generation++;
      compact.removeEventListener('change', configure);
      reducedMotion.removeEventListener('change', configure);
      stop();
    };
  }, []);
}
