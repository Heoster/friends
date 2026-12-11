import { useEffect } from 'react';

const compactQuery = '(max-width: 700px), (pointer: coarse)';
const desktopBlocks = [
  '.section-label',
  '.story-intro', '.story-lower', '.timeline-strip > article', '.chalk-quote',
  '.archive-heading', '.archive-grid > .archive-card', '.archive-end',
  '.friends-heading', '.friend-tree-intro', '.friends-tools', '.friend-list > .friend-card', '.profile-note',
  '.heoster-teaser > div:not(.teaser-mark)', '.sendoff',
  '.heoster-hero', '.heoster-content > .heoster-chapter', '.heoster-content > .memory-note',
  '.friend-profile-hero-inner', '.friend-profile-grid > article', '.friend-profile-foot',
].join(',');

// A small number of content groups only on mobile: native scroll + IntersectionObserver,
// no per-photo ScrollTriggers or per-card transforms on touch devices.
const mobileBlocks = [
  '.section-label', '.story-intro', '.story-lower', '.timeline-strip', '.chalk-quote',
  '.archive-heading', '.archive-tools', '.archive-end', '.friends-heading', '.friend-tree-intro',
  '.friends-tools', '.profile-note', '.ride-mobile-shell', '.heoster-teaser > div:not(.teaser-mark)',
  '.sendoff', '.heoster-hero', '.heoster-content > .heoster-chapter', '.heoster-content > .memory-note',
  '.friend-profile-hero-inner', '.friend-profile-grid', '.friend-profile-foot',
].join(',');

export function useScrollReveals() {
  useEffect(() => {
    const compact = window.matchMedia(compactQuery);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cleanup = () => {};
    let generation = 0;
    let disposed = false;

    const setupMobile = () => {
      if (!('IntersectionObserver' in window)) return () => {};
      const selector = mobileBlocks;
      const observed = new Set<HTMLElement>();
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting && entry.target instanceof HTMLElement) {
          entry.target.classList.add('mobile-revealed');
          observer.unobserve(entry.target);
          observed.delete(entry.target);
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: .02 });
      const watch = (element: HTMLElement) => {
        if (element.dataset.mobileRevealReady) return;
        element.dataset.mobileRevealReady = 'true';
        element.classList.add('mobile-reveal');
        observer.observe(element); observed.add(element);
      };
      const scan = (node: ParentNode) => {
        if (node instanceof HTMLElement && node.matches(selector)) watch(node);
        node.querySelectorAll<HTMLElement>(selector).forEach(watch);
      };
      scan(document);
      const mutations = new MutationObserver(records => {
        for (const record of records) {
          record.addedNodes.forEach(node => { if (node instanceof HTMLElement) scan(node); });
          record.removedNodes.forEach(node => {
            if (!(node instanceof HTMLElement)) return;
            [node, ...Array.from(node.querySelectorAll<HTMLElement>(selector))].forEach(element => {
              observer.unobserve(element); observed.delete(element);
            });
          });
        }
      });
      mutations.observe(document.body, { childList: true, subtree: true });
      return () => {
        mutations.disconnect(); observer.disconnect();
        document.querySelectorAll<HTMLElement>('.mobile-reveal').forEach(element => {
          element.classList.remove('mobile-reveal', 'mobile-revealed');
          delete element.dataset.mobileRevealReady;
        });
        observed.clear();
      };
    };

    const setupDesktop = async (current: number) => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import('gsap'), import('gsap/ScrollTrigger'),
      ]);
      if (disposed || current !== generation || compact.matches || reducedMotion.matches) return () => {};
      gsap.registerPlugin(ScrollTrigger);
      const tweens = new Map<HTMLElement, gsap.core.Tween>();
      let refreshFrame = 0;
      let blockSequence = 0;
      const scheduleRefresh = () => {
        if (refreshFrame) cancelAnimationFrame(refreshFrame);
        refreshFrame = requestAnimationFrame(() => { refreshFrame = 0; ScrollTrigger.refresh(); });
      };
      const reveal = (element: HTMLElement) => {
        if (tweens.has(element) || element.dataset.scrollBlockReady) return;
        element.dataset.scrollBlockReady = 'true';
        const direction = blockSequence++ % 2 === 0 ? -1 : 1;
        // Paper-settle: content drops in with a slight tilt, like a page laid
        // onto the table — calmer and more tactile than the old lateral slide.
        const distance = () => window.matchMedia('(max-width: 640px)').matches ? 34 : 64;
        const siblingIndex = element.parentElement ? Array.from(element.parentElement.children).indexOf(element) : 0;
        const delay = element.matches('.archive-card,.friend-card') ? (siblingIndex % 3) * .075 : 0;
        const tween = gsap.fromTo(element,
          { y: () => distance(), rotation: direction * .9, autoAlpha: 0 },
          {
            y: 0, rotation: 0, autoAlpha: 1, duration: .95, delay, ease: 'power3.out', overwrite: 'auto',
            onStart: () => gsap.set(element, { willChange: 'transform,opacity' }),
            onComplete: () => gsap.set(element, { willChange: 'auto' }),
            onReverseComplete: () => gsap.set(element, { willChange: 'auto' }),
            scrollTrigger: { trigger: element, start: 'top 84%', toggleActions: 'play none none reverse', invalidateOnRefresh: true },
          },
        );
        tweens.set(element, tween);
      };
      const scan = (node: ParentNode) => {
        if (node instanceof HTMLElement && node.matches(desktopBlocks)) reveal(node);
        node.querySelectorAll<HTMLElement>(desktopBlocks).forEach(reveal);
      };
      scan(document); scheduleRefresh();
      const mutations = new MutationObserver(records => {
        let changed = false;
        for (const record of records) {
          record.addedNodes.forEach(node => { if (node instanceof HTMLElement) { scan(node); changed = true; } });
          record.removedNodes.forEach(node => {
            if (!(node instanceof HTMLElement)) return;
            [node, ...Array.from(node.querySelectorAll<HTMLElement>(desktopBlocks))].forEach(element => {
              const tween = tweens.get(element); if (!tween) return;
              tween.scrollTrigger?.kill(); tween.kill(); gsap.set(element, { clearProps: 'all' });
              delete element.dataset.scrollBlockReady; tweens.delete(element);
            });
            changed = true;
          });
        }
        if (changed) scheduleRefresh();
      });
      mutations.observe(document.body, { childList: true, subtree: true });
      return () => {
        mutations.disconnect(); if (refreshFrame) cancelAnimationFrame(refreshFrame);
        tweens.forEach((tween, element) => {
          tween.scrollTrigger?.kill(); tween.kill(); gsap.set(element, { clearProps: 'all' });
          delete element.dataset.scrollBlockReady;
        });
        tweens.clear();
      };
    };

    const configure = async () => {
      const current = ++generation;
      cleanup(); cleanup = () => {};
      if (reducedMotion.matches) return;
      if (compact.matches) { cleanup = setupMobile(); return; }
      const desktopCleanup = await setupDesktop(current);
      if (disposed || current !== generation) { desktopCleanup(); return; }
      cleanup = desktopCleanup;
    };
    compact.addEventListener('change', configure);
    reducedMotion.addEventListener('change', configure);
    void configure();
    return () => {
      disposed = true; generation++;
      compact.removeEventListener('change', configure);
      reducedMotion.removeEventListener('change', configure);
      cleanup();
    };
  }, []);
}
