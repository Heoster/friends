import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { Memory } from '../types';
import { loadPhotos } from '../lib/photoData';
import { playSfx } from '../lib/sfx';
import { lockPageScroll, unlockPageScroll } from '../lib/scrollLock';

type Props = { onToast: (message: string) => void; initialPhotoId?: string };
type Filter = 'all' | 'Walle Pals' | 'SARE YAAR' | 'Earlier';

export default function PhotoArchive({ onToast, initialPhotoId }: Props) {
  const [photos, setPhotos] = useState<Memory[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Memory | null>(null);
  const lastAutoOpened = useRef<string | null>(null);
  const closeSelected = useCallback(() => setSelected(null), []);
  // Swipe (touch, via GSAP Observer) and arrow keys step through the filtered
  // set without closing the viewer.
  const stepPhoto = useCallback((delta: number) => {
    setSelected(current => {
      if (!current) return current;
      const index = photos.findIndex(item => item.id === current.id);
      const next = index >= 0 ? photos[index + delta] : undefined;
      return next ?? current;
    });
  }, [photos]);
  const [infoOpen, setInfoOpen] = useState<string[]>([]);
  const [hearted, setHearted] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('saare-hearts') || '[]') as string[]; } catch { return []; }
  });

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true); setError('');
      loadPhotos(query, filter, controller.signal)
        .then(data => { setPhotos(data); setLoading(false); setError(''); })
        .catch(err => { if (err.name !== 'AbortError') { setError('Static photo archive load nahi hua. Page reload karke dobara try karna.'); setLoading(false); } });
    }, query ? 220 : 0);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [query, filter]);

  useEffect(() => {
    if (!initialPhotoId || lastAutoOpened.current === initialPhotoId) return;
    const photo = photos.find(item => item.id === initialPhotoId);
    if (photo) { lastAutoOpened.current = initialPhotoId; setSelected(photo); }
  }, [initialPhotoId, photos]);

  const filteredCount = photos.length;
  const heartMap = useMemo(() => new Set(hearted), [hearted]);

  function toggleHeart(photo: Memory) {
    playSfx('heart');
    const wasLiked = heartMap.has(photo.id);
    const next = wasLiked ? hearted.filter(id => id !== photo.id) : [...hearted, photo.id];
    setHearted(next);
    try { localStorage.setItem('saare-hearts', JSON.stringify(next)); }
    catch { onToast('Like is browser mein save nahi ho paaya.'); }
    setPhotos(current => current.map(item => item.id === photo.id ? { ...item, hearts: Math.max(0, item.hearts + (wasLiked ? -1 : 1)) } : item));
    setSelected(current => current?.id === photo.id ? { ...current, hearts: Math.max(0, current.hearts + (wasLiked ? -1 : 1)) } : current);
  }

  async function sharePhoto(photo: Memory) {
    const url = new URL(`/photos/${encodeURIComponent(photo.id)}/`, window.location.origin).href;
    const shareData = { title: `${photo.title} · Saare Yaar`, text: photo.caption, url };
    try {
      if (navigator.share) { await navigator.share(shareData); return; }
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); onToast('Photo ka share link copy ho gaya.'); return; }
      window.prompt('Photo share link copy karo:', url);
    } catch (error) {
      if ((error as Error).name !== 'AbortError') onToast('Share link yeh hai: ' + url);
    }
  }

  function open(photo: Memory) { playSfx('shutter'); setSelected(photo); }
  function toggleInfo(id: string, event: MouseEvent<HTMLButtonElement>) {
    playSfx('tap');
    const opening = !infoOpen.includes(id);
    setInfoOpen(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
    if (opening && window.matchMedia('(hover: none)').matches) {
      const frame = event.currentTarget.closest<HTMLElement>('.archive-photo-frame');
      if (frame) requestAnimationFrame(() => {
        const rect = frame.getBoundingClientRect();
        const delta = rect.top + rect.height / 2 - window.innerHeight * .54;
        if (Math.abs(delta) < 12) return;
        if (window.__saareLenis) window.__saareLenis.scrollTo(window.scrollY + delta, { duration: .35 });
        // Touch path (≈mobile, no Lenis): instant re-centre, no scroll animation.
        else window.scrollBy({ top: delta, behavior: 'instant' });
      });
    }
  }
  const filters: { key: Filter; text: string }[] = [{ key: 'all', text: 'Sab frames' }, { key: 'Walle Pals', text: 'Walle Pals' }, { key: 'SARE YAAR', text: 'SARE YAAR' }, { key: 'Earlier', text: 'Purana album' }];

  return (
    <section className="archive-section section-pad" id="archive" aria-labelledby="archive-title">
      <div className="section-label"><span data-scramble>03 / SAARI PHOTOS, BINA SKIP KIYE</span><span>{loading ? 'ALBUM KHUL RAHA HAI…' : `${filteredCount} frames · har ek ka note`}</span></div>
      <div className="archive-heading"><div><p className="side-whisper" data-scramble>Ab araam se scroll kar.</p><h2 id="archive-title"><span data-scramble>Har photo ka</span><br /><em data-scramble>apna scene.</em></h2></div><p>Photo ke upar cursor lao—caption, source aur baaki info tabhi dikhegi. Phone par INFO dabao. Full image kholne ke liye photo tap/click karo.</p></div>
      <div className="archive-tools"><label className="search-control"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Koi photo ya keyword dhoondo…" aria-label="Photo aur caption search karo" /></label><div className="filter-pills" role="group" aria-label="Photo sources" data-lenis-prevent>{filters.map(item => <button key={item.key} className={filter === item.key ? 'active' : ''} type="button" onClick={() => { playSfx('tap'); setFilter(item.key); }}>{item.text}</button>)}</div></div>
      <p className="search-status" aria-live="polite">{loading ? 'Purana album khol raha hoon…' : error || `${filteredCount} frames mil gaye — apni pasand se khol ke dekh.`}</p>
      {error && <div className="api-error"><p>{error}</p><button type="button" onClick={() => setQuery(value => value + ' ')}>Try again</button></div>}
      <div className="archive-grid" aria-live="polite">
        {!loading && !error && photos.map(photo => {
          const infoIsOpen = infoOpen.includes(photo.id);
          return <article className={`archive-card ${infoIsOpen ? 'show-info' : ''}`} key={photo.id}>
            <div className="archive-photo-frame">
              <button className="archive-photo-button" type="button" onClick={() => open(photo)} aria-label={`${photo.title}. Full photo aur metadata kholo.`}>
                <img src={photo.image} alt={photo.alt} loading="lazy" decoding="async" />
              </button>
              <div className="archive-info-overlay">
                <span className="photo-tags">{photo.collection} · {photo.id}</span>
                <h3>{photo.title}</h3><p>{photo.caption}</p>
                <span className="archive-overlay-tags">{photo.tags.join(' · ')}</span>
                <p className="archive-alt">ALT / {photo.alt}</p>
                <div className="archive-meta"><span className="photo-source">{photo.sourceLabel}</span><span className="photo-number">{String(photo.index).padStart(3, '0')} / {photo.width}×{photo.height}</span></div>
                <div className="archive-info-actions"><button type="button" onClick={() => open(photo)}>Full details ↗</button><a href={photo.sourceUrl} target="_blank" rel="noreferrer" onClick={() => playSfx('tap')}>Source ↗</a><button className={`heart-action ${heartMap.has(photo.id) ? 'hearted' : ''}`} type="button" aria-pressed={heartMap.has(photo.id)} onClick={() => void toggleHeart(photo)}><span aria-hidden="true">{heartMap.has(photo.id) ? '♥' : '♡'}</span>{photo.hearts}</button></div>
              </div>
              <button className="archive-info-toggle" type="button" aria-expanded={infoIsOpen} aria-label={`${infoIsOpen ? 'Hide' : 'Show'} information for ${photo.title}`} onClick={event => toggleInfo(photo.id, event)}>{infoIsOpen ? 'CLOSE −' : 'INFO +'}</button>
            </div>
          </article>;
        })}
        {loading && Array.from({ length: 8 }, (_, index) => <div key={index} className="archive-skeleton" aria-hidden="true" />)}
      </div>
      <div className="archive-end"><span>LIKES SIRF IS DEVICE PAR SAVE HOTE HAIN. LOGIN NAHI, SERVER NAHI.</span><a href="/photo-metadata.json" download>59 unique photos ka metadata JSON ↓</a></div>
      {selected && <PhotoDialog photo={selected} liked={heartMap.has(selected.id)} onHeart={() => toggleHeart(selected)} onShare={() => void sharePhoto(selected)} onClose={closeSelected} onStep={stepPhoto} />}
    </section>
  );
}

function PhotoDialog({ photo, liked, onHeart, onShare, onClose, onStep }: { photo: Memory; liked: boolean; onHeart: () => void; onShare: () => void; onClose: () => void; onStep: (delta: number) => void }) {
  const [zoom, setZoom] = useState(1);
  const setZoomLevel = (value: number) => setZoom(Math.max(1, Math.min(3, Math.round(value * 100) / 100)));
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  // Latest-step ref: the effect below must not re-run (and re-steal focus)
  // whenever the photo list identity changes.
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  useEffect(() => setZoom(1), [photo.id]);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockPageScroll();
    closeRef.current?.focus({ preventScroll: true });
    // React registers onWheel passively, so preventDefault() in JSX is ignored
    // there: attach a real non-passive listener so wheel zoom doesn't also
    // scroll the modal or the page behind it.
    const viewer = viewerRef.current;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setZoom(current => Math.max(1, Math.min(3, Math.round((current + (event.deltaY < 0 ? .2 : -.2)) * 100) / 100)));
    };
    viewer?.addEventListener('wheel', onWheel, { passive: false });
    // GSAP Observer: horizontal swipes on the image page through the set.
    // lockAxis keeps vertical gestures scrolling the modal, allowClicks keeps
    // tap-to-zoom working, and preventDefault:false leaves native panning of a
    // zoomed image untouched (swipe-stepping is paused while zoomed).
    let cancelled = false;
    let killSwipe: (() => void) | null = null;
    void (async () => {
      const { default: Observer } = await import('gsap/Observer');
      if (cancelled || !viewer) return;
      let pressX: number | null = null;
      const observer = Observer.create({
        target: viewer,
        type: 'touch',
        lockAxis: true,
        dragMinimum: 8,
        allowClicks: true,
        preventDefault: false,
        onPress: self => { pressX = self.startX ?? null; },
        onRelease: self => {
          const startX = pressX;
          pressX = null;
          if (startX == null || self.axis !== 'x' || zoomRef.current > 1.05) return;
          const distance = (self.x ?? startX) - startX;
          if (Math.abs(distance) > 55) stepRef.current(distance < 0 ? 1 : -1);
        },
      });
      killSwipe = () => observer.kill();
    })();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); return; }
      if (event.key === 'ArrowLeft') { event.preventDefault(); stepRef.current(-1); return; }
      if (event.key === 'ArrowRight') { event.preventDefault(); stepRef.current(1); return; }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),[tabindex]:not([tabindex="-1"])') || []);
      if (!focusable.length) { event.preventDefault(); return; }
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      killSwipe?.();
      window.removeEventListener('keydown', onKey);
      viewer?.removeEventListener('wheel', onWheel);
      unlockPageScroll();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} className="photo-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} data-lenis-prevent>
        <button ref={closeRef} className="modal-close" type="button" aria-label="Band karo" onClick={onClose}>×</button>
        <div className="photo-viewer" ref={viewerRef}>
          <img src={photo.image} alt={photo.alt} style={{ transform: `scale(${zoom})`, cursor: zoom === 1 ? 'zoom-in' : 'zoom-out' }} onClick={() => setZoomLevel(zoom === 1 ? 1.5 : 1)} title="Click to zoom; scroll or use the zoom buttons" />
          <div className="photo-zoom-controls" aria-label="Photo zoom controls"><button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoomLevel(zoom - .25)}>−</button><span aria-live="polite">{Math.round(zoom * 100)}%</span><button type="button" aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoomLevel(zoom + .25)}>+</button><button type="button" aria-label="Reset zoom" onClick={() => setZoomLevel(1)}>Reset</button></div>
        </div>
        <div className="modal-info"><span className="photo-tags">{photo.collection} · {photo.id}</span><h2 id="modal-title">{photo.title}</h2><p>{photo.caption}</p><details><summary>Frame ka metadata</summary><p><strong>Alt:</strong> {photo.alt}</p><p><strong>Original file:</strong> {photo.sourceLabel}</p><p><strong>Tags:</strong> {photo.tags.join(', ')}</p><a href={photo.sourceUrl} target="_blank" rel="noreferrer">Original public source ↗</a></details><div className="modal-actions"><button type="button" className="share-photo-button" onClick={onShare}>Share photo ↗</button><button type="button" className={`heart-action big ${liked ? 'hearted' : ''}`} aria-pressed={liked} onClick={onHeart}>{liked ? '♥' : '♡'} {photo.hearts} · {liked ? 'yaad rakh li' : 'yaad rakh'}</button></div></div>
      </section>
    </div>
  );
}
