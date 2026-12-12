import { useEffect, useRef, useState } from 'react';
import { createGodswood, type Godswood, type GodswoodQuality } from '../lib/godswood';
import SelfieDialog from './SelfieDialog';

const mobileQuery = '(max-width: 700px), (pointer: coarse)';

// A compact Godswood for a friend's page: same weirwood scene, no scroll
// orbit (gentle auto-drift + pointer + drag only), and a nameplate carrying
// exactly one name — this friend's. Scene builds only when the stage comes
// near the viewport, and the selfie button offers the same camera composite
// as the main tree.
export default function FriendGodswood({ friendName }: { friendName: string }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Godswood | null>(null);
  const [selfieOpen, setSelfieOpen] = useState(false);
  const [quality, setQuality] = useState<GodswoodQuality>(() =>
    typeof window !== 'undefined' && window.matchMedia(mobileQuery).matches ? 'mobile' : 'full');

  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const update = () => setQuality(query.matches ? 'mobile' : 'full');
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const root = section.current;
    const canvasNode = canvas.current;
    if (!root || !canvasNode) return;
    let scene: Godswood | null = null;
    let killed = false;
    let cancelled = false;
    let killDrag: (() => void) | null = null;

    const observer = new IntersectionObserver(entries => {
      const near = entries.some(entry => entry.isIntersecting);
      if (near && !scene && !killed) {
        scene = createGodswood({
          canvas: canvasNode,
          root,
          quality,
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          getProgress: () => 0,
        });
        sceneRef.current = scene;
        if (!scene) { root.classList.add('tree-webgl-failed'); return; }
        // Horizontal drag (touch + mouse) spins the tree — same press-gated
        // Observer setup as the main grove.
        void (async () => {
          const { default: Observer } = await import('gsap/Observer');
          if (cancelled || !scene) return;
          let dragging = false;
          const drag = Observer.create({
            target: root,
            type: 'pointer',
            lockAxis: true,
            dragMinimum: 6,
            allowClicks: true,
            preventDefault: false,
            onPress: () => { dragging = true; },
            onRelease: () => { dragging = false; },
            onChangeX: self => { if (dragging) scene?.addSpin(self.deltaX * .005); },
          });
          killDrag = () => drag.kill();
        })();
      }
      scene?.setActive(near);
    }, { rootMargin: '400px' });
    observer.observe(root);

    return () => {
      cancelled = true;
      killed = true;
      killDrag?.();
      observer.disconnect();
      scene?.dispose();
      sceneRef.current = null;
      root.classList.remove('tree-webgl-failed');
    };
  }, [quality]);

  return <section className="friend-godswood" ref={section} aria-label={`${friendName} ka Godswood`}>
    <canvas ref={canvas} className="friend-godswood-canvas" aria-hidden="true" />
    <div className="friend-godswood-controls">
      <button type="button" className="friend-tree-motion-toggle" onClick={() => setSelfieOpen(true)}>SELFIE LO</button>
    </div>
    <div className="friend-godswood-plate">
      <span>GODSWOOD · EK DOST · EK NAAM</span>
      <h2 key={friendName} data-scramble>{friendName}</h2>
    </div>
    <div className="tree-webgl-fallback-message">WebGL is unavailable here — naam neeche body mein hai.</div>
    {selfieOpen && <SelfieDialog getSnapshot={() => sceneRef.current?.snapshot() ?? null} onClose={() => setSelfieOpen(false)} />}
  </section>;
}
