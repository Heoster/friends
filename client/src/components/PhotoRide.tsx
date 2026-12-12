import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Memory } from '../types';
import { playSfx } from '../lib/sfx';

type Props = { frames: Memory[] };
const DesktopPhotoRide = lazy(() => import('./PhotoRideDesktop'));
const mobileQuery = '(max-width: 700px), (pointer: coarse)';

function useCompactScreen() {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(mobileQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return compact;
}

export default function PhotoRide({ frames }: Props) {
  const compact = useCompactScreen();
  if (!frames.length) return <div className="ride-loading">Album ke frames aa rahe hain…</div>;
  if (compact) return <MobilePhotoRide frames={frames}/>;
  return <Suspense fallback={<div className="ride-loading">3D gallery ready ho rahi hai…</div>}><DesktopPhotoRide frames={frames}/></Suspense>;
}

function MobilePhotoRide({ frames }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const lockUntil = useRef(0);
  const [active, setActive] = useState(0);
  const updateFrame = useCallback(() => {
    frame.current = 0;
    // While an arrow-driven programmatic scroll is settling, the nearest-card
    // math would flip the counter back to the previous frame mid-animation.
    if (performance.now() < lockUntil.current) return;
    const node = track.current;
    if (!node) return;
    const center = node.getBoundingClientRect().left + node.clientWidth / 2;
    let nearest = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    Array.from(node.children).forEach((child, index) => {
      const rect = (child as HTMLElement).getBoundingClientRect();
      const distance = Math.abs(rect.left + rect.width / 2 - center);
      if (distance < nearestDistance) { nearest = index; nearestDistance = distance; }
    });
    setActive(current => current === nearest ? current : nearest);
  }, []);
  const onScroll = () => { if (!frame.current) frame.current = requestAnimationFrame(updateFrame); };
  const go = (direction: number) => {
    playSfx('flip');
    const next = Math.max(0, Math.min(frames.length - 1, active + direction));
    const node = track.current;
    const child = node?.children.item(next) as HTMLElement | null;
    if (node && child) {
      // Scroll the track itself (never scrollIntoView, which can jerk the whole
      // page vertically) to centre the target card; CSS snap keeps it exact.
      const delta = child.getBoundingClientRect().left - node.getBoundingClientRect().left - (node.clientWidth - child.clientWidth) / 2;
      lockUntil.current = performance.now() + 450;
      node.scrollTo({
        left: node.scrollLeft + delta,
        // Mobile path: no scroll animations — snap instantly (CSS snap holds the rest).
        behavior: 'instant',
      });
      // Re-sync with the final resting position once the lock window closes.
      window.setTimeout(() => { lockUntil.current = 0; updateFrame(); }, 470);
    }
    setActive(next);
  };
  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  const current = frames[active] || frames[0];
  return <section className="ride-section ride-section-mobile" id="ride" aria-label="Swipeable school photo memories">
    <div className="ride-mobile-shell">
      <div className="ride-mobile-header"><span data-scramble>02 / PHOTO RIDE</span><span>SWIPE KARO · APNI SPEED PAR</span></div>
      <div className="ride-mobile-intro"><p>Ek-ek frame. Koi jaldi nahi.</p><h2>Yaadon ko <em>araam se</em> dekho.</h2></div>
      <div className="ride-mobile-track" ref={track} onScroll={onScroll} aria-label="Swipe horizontally through memory photos" data-lenis-prevent>
        {frames.map((photo, index) => <article className="ride-mobile-card" key={photo.id} aria-label={`Frame ${index + 1} of ${frames.length}`}>
          <div className="ride-mobile-image-frame"><img src={photo.image} alt={photo.alt || photo.title} loading={index < 2 ? 'eager' : 'lazy'} decoding="async" width={photo.width || 900} height={photo.height || 650}/></div>
          <div className="ride-mobile-copy"><span className="ride-mobile-index">FRAME {String(index + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')} · {photo.collection || 'SARE YAAR ARCHIVE'}</span><h3>{photo.title || 'Ek minute, yeh waali dekho.'}</h3><p>{photo.caption || 'Har photo ke peeche apna ek scene hai, yaar.'}</p></div>
        </article>)}
      </div>
      <div className="ride-mobile-controls"><button type="button" onClick={() => go(-1)} disabled={active === 0} aria-label="Pichhla frame">←</button><div className="ride-mobile-progress" aria-hidden="true"><span style={{ width: `${frames.length < 2 ? 100 : (active + 1) / frames.length * 100}%` }}/></div><span className="ride-mobile-count">{String(active + 1).padStart(2, '0')} / {String(frames.length).padStart(2, '0')}</span><button type="button" onClick={() => go(1)} disabled={active === frames.length - 1} aria-label="Agla frame">→</button></div>
      <p className="ride-mobile-hint">Swipe left/right ya arrows dabao · {current?.collection || 'SARE YAAR'}</p>
    </div>
  </section>;
}
