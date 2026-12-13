import { useEffect, useRef, type CSSProperties } from 'react';
import { animate, stagger } from 'animejs';
import { playSfx } from '../lib/sfx';
import type { Memory } from '../types';

type Props = { photos: Memory[]; onOpen: (index: number) => void };

/** Deterministic per-photo rotation in the -2deg…2deg scrapbook range. */
function seededRotation(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(hash) % 41) - 20) / 10;
}

/**
 * Tactile scrapbook of every memory (same photos as the landing archive).
 * Cards carry a seeded organic rotation; the entrance is a time-based
 * animejs stagger (no scroll-triggered motion on mobile). `data-mv-img`
 * marks the card image as the shared-element source for the viewer's
 * GSAP Flip morph.
 */
export default function MemoryScrapbook({ photos, onOpen }: Props) {
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const cards = Array.from(grid.querySelectorAll<HTMLElement>('.ms-card'));
    if (!cards.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Compositor-only: will-change lives only while the entrance runs.
    cards.forEach(card => { card.style.willChange = 'transform, opacity'; });
    const animation = animate(cards, {
      opacity: [0, 1],
      y: [28, 0],
      duration: 700,
      delay: stagger(45),
      ease: 'outExpo',
      onComplete: () => cards.forEach(card => { card.style.willChange = 'auto'; }),
    });
    return () => {
      animation.pause();
      cards.forEach(card => { card.style.willChange = 'auto'; });
    };
  }, [photos]);

  return (
    <section className="ms-section" aria-labelledby="ms-title">
      <div className="section-label"><span>02 / MEMORIES KA SCRAPBOOK</span><span>Tap karo, kholo ↓</span></div>
      <h2 id="ms-title" className="ms-title">Yaadon ke <em>pages.</em></h2>
      <p className="ms-lead">School ki wahi purani photos—har frame par ek scene. Card tap karo, pinch karke dekho, neeche se kahani padho.</p>
      <div className="ms-grid" ref={gridRef}>
        {photos.map((photo, index) => (
          <article className="ms-card" key={photo.id} style={{ '--rot': `${seededRotation(photo.id)}deg` } as CSSProperties}>
            <button
              type="button"
              className="ms-card-btn"
              onClick={() => { playSfx('shutter'); onOpen(index); }}
              aria-label={`${photo.title} — memory kholo`}
            >
              <img
                data-mv-img={photo.id}
                src={photo.image}
                alt={photo.alt}
                width={photo.width}
                height={photo.height}
                loading={index < 4 ? 'eager' : 'lazy'}
                decoding="async"
              />
              <span className="ms-card-meta">
                <strong>{photo.title}</strong>
                <small>{photo.collection}</small>
              </span>
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
