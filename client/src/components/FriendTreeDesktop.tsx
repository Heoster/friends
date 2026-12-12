import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Friend } from '../types';
import { createGodswood, type Godswood } from '../lib/godswood';
import { playSfx } from '../lib/sfx';
import SelfieDialog from './SelfieDialog';

type Props = { friends: Friend[]; quality: 'full' | 'mobile' };

// React shell around the Godswood scene (client/src/lib/godswood.ts): it owns
// scroll progress, visibility, the touch-drag orbit (GSAP Observer) and the
// friend card UI — the three.js work lives in the scene module.
export default function FriendTree({ friends, quality }: Props) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<Godswood | null>(null);
  const progressRef = useRef(0);
  const friendIndexRef = useRef(0);
  const [rotationEnabled, setRotationEnabled] = useState(() => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const rotationRef = useRef(rotationEnabled);
  rotationRef.current = rotationEnabled;
  const [activeFriendIndex, setActiveFriendIndex] = useState(0);
  friendIndexRef.current = activeFriendIndex;
  const [selfieOpen, setSelfieOpen] = useState(false);
  const activeFriend = friends[activeFriendIndex] || friends[0];

  useEffect(() => {
    const root = section.current;
    const canvasNode = canvas.current;
    if (!root || !canvasNode) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) root.classList.add('tree-motion-reduced');

    const scene = createGodswood({
      canvas: canvasNode,
      root,
      quality,
      reducedMotion,
      getProgress: () => progressRef.current,
    });
    if (!scene) {
      document.documentElement.classList.add('tree-webgl-failed');
      return () => document.documentElement.classList.remove('tree-webgl-failed', 'tree-motion-reduced');
    }
    sceneRef.current = scene;
    scene.setRotationEnabled(rotationRef.current);

    let scrollIdleTimer = 0;
    // While the grove is scrolling, the friend card steps aside (phone CSS
    // gates the visual to small screens) so the tree stays unobstructed; it
    // returns once the visitor stops.
    const markTreeScrolling = () => {
      root.classList.add('tree-scrolling');
      window.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = window.setTimeout(() => root.classList.remove('tree-scrolling'), 700);
    };
    // measureTree/applyTreeProgress live in the component body so arrow
    // navigation and the scroll reader share one set of numbers.
    measureTree();
    applyTreeProgress();
    const onViewportChange = () => { measureTree(); applyTreeProgress(); };
    const onTreeScroll = () => { applyTreeProgress(); markTreeScrolling(); };
    window.addEventListener('resize', onViewportChange, { passive: true });
    window.addEventListener('scroll', onTreeScroll, { passive: true });
    const bodyResizeObserver = new ResizeObserver(onViewportChange);
    bodyResizeObserver.observe(document.body);

    // Only render while the grove is on screen.
    const visibility = new IntersectionObserver(entries => {
      scene.setActive(entries.some(entry => entry.isIntersecting));
    });
    visibility.observe(root);

    // GSAP Observer: drag-to-spin the tree with touch AND mouse (the canvas
    // is the interaction surface). lockAxis keeps vertical swipes scrolling
    // the page (touch-action: pan-y on the section already claims only the
    // vertical axis), preventDefault:false leaves native scrolling alone,
    // and the press gate ignores hover moves — only an actual drag spins.
    let cancelled = false;
    let killDrag: (() => void) | null = null;
    void (async () => {
      const { default: Observer } = await import('gsap/Observer');
      if (cancelled) return;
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
        onChangeX: self => { if (dragging) scene.addSpin(self.deltaX * .005); },
      });
      killDrag = () => drag.kill();
    })();

    return () => {
      cancelled = true;
      killDrag?.();
      visibility.disconnect();
      bodyResizeObserver.disconnect();
      window.clearTimeout(scrollIdleTimer);
      root.classList.remove('tree-scrolling');
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onTreeScroll);
      scene.dispose();
      sceneRef.current = null;
      document.documentElement.classList.remove('tree-webgl-failed', 'tree-motion-reduced');
    };
  }, [friends.length, quality]);

  useEffect(() => { sceneRef.current?.setRotationEnabled(rotationEnabled); }, [rotationEnabled]);

  const safeProfileNote = activeFriend && ['public-bio', 'public-limited'].includes(activeFriend.profileStatus) && activeFriend.profileSummary
    ? activeFriend.profileSummary
    : 'Public bio confirm nahi hui—face se pehchaan ya details guess nahi ki.';
  // Shared scroll metrics: the reader and the arrows must use the exact
  // same numbers, and travel = the stage's sticky range (stage height, NOT
  // window height — the stage can be taller than innerHeight via
  // min-height/svh vs browser chrome, which used to overshoot the sticky
  // range and scroll the name card off-screen after an arrow jump).
  const metricsRef = useRef({ docTop: 0, travel: 1 });
  const measureTree = () => {
    const root = section.current;
    if (!root) return;
    const rect = root.getBoundingClientRect();
    const stageHeight = root.querySelector<HTMLElement>('.friend-tree-stage')?.offsetHeight ?? window.innerHeight;
    metricsRef.current.docTop = rect.top + window.scrollY;
    metricsRef.current.travel = Math.max(1, root.offsetHeight - stageHeight);
  };
  const applyTreeProgress = () => {
    const { docTop, travel } = metricsRef.current;
    const progress = Math.min(1, Math.max(0, (window.scrollY - docTop) / travel));
    progressRef.current = progress;
    const next = Math.min(friends.length - 1, Math.floor(progress * friends.length));
    if (next !== friendIndexRef.current) { friendIndexRef.current = next; setActiveFriendIndex(next); }
  };
  // Arrow navigation: measure first, then scroll to that friend's slice —
  // landing index is guaranteed to equal the intended index.
  const stepFriend = (delta: number) => {
    if (!friends.length) return;
    measureTree();
    const { docTop, travel } = metricsRef.current;
    const index = (friendIndexRef.current + delta + friends.length) % friends.length;
    friendIndexRef.current = index;
    setActiveFriendIndex(index);
    const target = docTop + ((index + .5) / friends.length) * travel;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (window.__saareLenis) window.__saareLenis.scrollTo(target, reduced ? { immediate: true } : { duration: .6 });
    else window.scrollTo({ top: target, behavior: reduced ? 'instant' : 'smooth' });
  };
  return <>
    <div className="friend-tree-intro">
      <div><p>ONE ROOT · {friends.length} DOST · ONE FULL ORBIT</p><h3 id="friend-tree-title"><span data-scramble>Ek hi jad se.</span><br /><em data-scramble>Har apni direction.</em></h3></div>
      <p>Sakura-jaisi phaili shaakhein, safed heartwood, surkh Godswood leaves, aur jadon ke paas nam mitti—har scroll par ek dost ki shaakh. Naam sirf confirmed list se; chehre se koi pehchaan guess nahi.</p>
    </div>
    <section className="friend-tree-scroll" id="friend-tree" ref={section} aria-labelledby="friend-tree-title">
    <div className="friend-tree-stage">
      <canvas ref={canvas} className="friend-tree-webgl" aria-hidden="true" />
      <div className="friend-tree-header"><span>SAKURA FORM · RED HEART-TREE LEAVES</span><div className="friend-tree-controls"><span>SCROLL TO ROTATE · MEET THE GANG</span><button type="button" className="friend-tree-motion-toggle" onClick={() => { playSfx('tap'); setSelfieOpen(true); }}>SELFIE LO</button><button type="button" className="friend-tree-motion-toggle" aria-pressed={rotationEnabled} onClick={() => { playSfx('tap'); setRotationEnabled(value => !value); }}>{rotationEnabled ? 'PAUSE ROTATION' : 'START ROTATION'}</button></div></div>
      <div className="friend-tree-step">
        <button type="button" aria-label="Pichla dost" onClick={() => { playSfx('tap'); stepFriend(-1); }}>‹</button>
        <button type="button" aria-label="Agla dost" onClick={() => { playSfx('tap'); stepFriend(1); }}>›</button>
      </div>
      {activeFriend && <div key={activeFriend.slug} className="friend-tree-friend-card" aria-live="polite">
        <div className="friend-tree-friend-meta"><span>YAAR {String(activeFriendIndex + 1).padStart(2, '0')} / {String(friends.length).padStart(2, '0')}</span><span>AUTO · SCROLL</span></div>
        <h4 data-scramble>{activeFriend.name}</h4>
        <p>{safeProfileNote}</p>
        <Link to={`/friends/${activeFriend.slug}`} onClick={() => playSfx('tap')}>Is dost ka page kholo <span aria-hidden="true">↗</span></Link>
      </div>}
      <div className="friend-tree-bottom"><div className="friend-tree-progress"><span style={{ width: `${friends.length ? (activeFriendIndex + 1) / friends.length * 100 : 0}%` }} /></div><span className="friend-tree-bottom-name">{activeFriend?.name}</span><span>YAAR {String(activeFriendIndex + 1).padStart(2, '0')} / {String(friends.length).padStart(2, '0')}<span className="friend-tree-bottom-hint"> · SCROLL PAR AGLE DOST</span></span></div>
      <div className="tree-webgl-fallback-message">WebGL is unavailable here—friend names are still below.</div>
    </div>
    </section>
    {selfieOpen && <SelfieDialog getSnapshot={() => sceneRef.current?.snapshot() ?? null} onClose={() => setSelfieOpen(false)} />}
  </>;
}
