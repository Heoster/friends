import { useEffect } from 'react';
import type Lenis from 'lenis';

declare global { interface Window { __saareLenis?: Lenis } }
const compactQuery = '(max-width: 700px), (pointer: coarse)';

// Keep touch devices on native scrolling; load Lenis/GSAP only for fine-pointer desktop layouts.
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
      if (compact.matches || reducedMotion.matches) return;
      const [LenisModule, gsapModule, triggerModule] = await Promise.all([
        import('lenis'), import('gsap'), import('gsap/ScrollTrigger'),
      ]);
      if (disposed || current !== generation || compact.matches || reducedMotion.matches) return;
      const smooth = new LenisModule.default({ autoRaf: false, lerp: .11, smoothWheel: true, syncTouch: false, respectReducedMotion: true });
      const gsap = gsapModule.default;
      const { ScrollTrigger } = triggerModule;
      gsap.registerPlugin(ScrollTrigger);
      const update = (time: number) => smooth.raf(time * 1000);
      smooth.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(update);
      gsap.ticker.lagSmoothing(0);
      lenis = smooth;
      removeScrollListener = () => smooth.off('scroll', ScrollTrigger.update);
      removeTicker = () => gsap.ticker.remove(update);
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
