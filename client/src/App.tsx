import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigationType, useParams } from 'react-router-dom';
const PhotoRide = lazy(() => import('./components/PhotoRide'));
const HeosterPage = lazy(() => import('./components/HeosterPage'));
const FriendPage = lazy(() => import('./components/FriendPage'));
const MobileLanding = lazy(() => import('./components/MobileLanding'));
import PhotoArchive from './components/PhotoArchive';
import Friends from './components/Friends';
import SoundToggle from './components/SoundToggle';
import { BackgroundMusicProvider, MusicToggle } from './components/BackgroundMusic';
import { useSmoothScroll } from './lib/useSmoothScroll';
import { useScrollReveals } from './lib/useScrollReveals';
import { lockPageScroll, unlockPageScroll } from './lib/scrollLock';
import { startWind } from './lib/wind';
import { initScrambleReveals } from './lib/motionText';
import { startAmbient } from './lib/ambient';
import { startPointerFx } from './lib/pointerFx';
import { playSfx } from './lib/sfx';
import { loadPhotos } from './lib/photoData';
import { applyRouteSeo } from './lib/seo';
import type { Memory } from './types';

const RIDE_FRAME_IDS = ['mem-001', 'mem-002', 'mem-003', 'mem-004', 'mem-014', 'mem-019', 'mem-020', 'mem-024', 'mem-026', 'mem-033', 'mem-057', 'mem-063', 'mem-016', 'mem-017', 'mem-008', 'mem-046'];


// Where each history entry was scrolled to, so back/forward can restore it
// after the route's content remounts (the browser's own restore runs before
// the async photo grid re-renders and clamps to the wrong spot).
const scrollMemory = new Map<string, number>();

// The hash target should land this far below the viewport top; CSS
// `scroll-padding-top` on <html> already encodes the header height per
// breakpoint, and Lenis honours it for element targets — no manual offset
// (passing one as well would double the gap).
function hashScrollPadding() {
  return Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
}

function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();

  // Snapshot this entry's scroll position on every frame while it is active
  // (same tick also paints the top scroll-vine — no extra listener).
  useEffect(() => {
    let frame = 0;
    const vine = document.querySelector<HTMLElement>('.scroll-vine');
    const paintVine = () => {
      if (!vine) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      vine.style.transform = `scaleX(${max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0})`;
    };
    const record = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => { frame = 0; scrollMemory.set(key, window.scrollY); paintVine(); });
    };
    paintVine();
    window.addEventListener('scroll', record, { passive: true });
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      scrollMemory.set(key, window.scrollY);
      window.removeEventListener('scroll', record);
    };
  }, [key]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const compact = window.matchMedia('(max-width: 700px), (pointer: coarse)');
    let cancelled = false;
    let userInteracted = false;
    let frame = 0;
    let fallbackTimer = 0;
    const markInteraction = () => { userInteracted = true; };
    const interactEvents = ['wheel', 'pointerdown', 'keydown'] as const;
    interactEvents.forEach(name => window.addEventListener(name, markInteraction, { passive: true }));

    const scrollToHash = (immediate: boolean) => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!target) return;
      if (window.__saareLenis) {
        // No offset: scroll-padding-top on <html> applies to element targets.
        window.__saareLenis.scrollTo(target, immediate ? { immediate: true } : { duration: .55 });
      } else target.scrollIntoView({ behavior: reduced || immediate || compact.matches ? 'instant' : 'smooth', block: 'start' });
    };
    const scrollToTop = () => {
      if (window.__saareLenis) window.__saareLenis.scrollTo(0, { immediate: true });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    };

    // Second pass once fonts and async content (the archive grid) have
    // settled: snap the target back into place only if it moved noticeably
    // and the visitor has not started scrolling themselves.
    const realign = () => {
      if (cancelled || userInteracted) return;
      if (hash) {
        const target = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (target && Math.abs(target.getBoundingClientRect().top - hashScrollPadding()) > 80) scrollToHash(true);
        return;
      }
      if (navigationType !== 'POP') return;
      const savedY = scrollMemory.get(key);
      if (savedY === undefined) return; // no memory of this entry: keep the browser's restore
      if (Math.abs(window.scrollY - savedY) > 80) {
        if (window.__saareLenis) window.__saareLenis.scrollTo(savedY, { immediate: true });
        else window.scrollTo({ top: savedY, behavior: 'instant' });
      }
    };

    frame = window.requestAnimationFrame(() => {
      if (cancelled) return;
      if (hash) { scrollToHash(false); return; }
      // Back/forward keeps the remembered (or browser-restored) position
      // instead of yanking the page to the top.
      if (navigationType !== 'POP') scrollToTop();
    });
    const settled = Promise.all([
      document.fonts?.ready ?? Promise.resolve(),
      document.readyState === 'complete'
        ? Promise.resolve()
        : new Promise<void>(resolve => window.addEventListener('load', () => resolve(), { once: true })),
    ]);
    void settled.then(() => {
      if (cancelled) return;
      window.requestAnimationFrame(() => window.requestAnimationFrame(realign));
    });
    fallbackTimer = window.setTimeout(realign, 1400);

    return () => {
      cancelled = true;
      if (frame) window.cancelAnimationFrame(frame);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
      interactEvents.forEach(name => window.removeEventListener(name, markInteraction));
    };
  }, [pathname, hash, key, navigationType]);
  return null;
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const close = () => setMenuOpen(false);
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenuOpen(false); document.querySelector<HTMLButtonElement>('.nav-toggle')?.focus(); } };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);
  return <header className={`topbar ${location.pathname === '/heoster' ? 'topbar-dark' : ''}`}>
    <Link to="/" className="brand-lockup" aria-label="Saare Yaar home" onClick={close}><span className="brand-seal">SY</span><span>SAARE YAAR<small>CLASS WALI YAARI · 2024</small></span></Link>
    <nav id="primary-navigation" className={`top-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation" data-lenis-prevent>
      <a href="/#story" onClick={close}>Kahaani</a><a href="/#ride" onClick={close}>Photo ride</a><a href="/#friends" onClick={close}>Apne log</a><Link to="/heoster" onClick={close}>Heoster ka page ↗</Link>
    </nav>
    <div className="topbar-actions"><span className="api-badge local-badge" title="Photos aur dost ke profiles website ke saath hi bundled hain"><i />STATIC ARCHIVE</span><SoundToggle /><MusicToggle /></div>
    <button className="nav-toggle" type="button" aria-label={menuOpen ? 'Menu band karo' : 'Menu kholo'} aria-controls="primary-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(value => !value)}><i /><i /></button>
  </header>;
}

function Home({ onToast, photoId }: { onToast: (message: string) => void; photoId?: string }) {
  const [photos, setPhotos] = useState<Memory[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    loadPhotos('', 'all', controller.signal).then(setPhotos).catch(() => { if (!controller.signal.aborted) setPhotos([]); });
    return () => controller.abort();
  }, []);
  const rideFrames = useMemo(() => RIDE_FRAME_IDS.map(id => photos.find(photo => photo.id === id)).filter((photo): photo is Memory => Boolean(photo)), [photos]);
  return <>
    <Header />
    <main id="main">
      <section className="opening" id="top" aria-labelledby="opening-title">
        <div className="chalk-orbit" aria-hidden="true"><span /><i /><b>↗</b></div>
        <div className="opening-note"><span className="status-dot" /> ek chhota sa message, apni gang ke naam</div>
        <p className="opening-hello">Oye <span data-scramble>dosto,</span></p>
        <h1 id="opening-title"><span data-scramble>school waale</span><br /><span data-scramble>din</span> <em data-scramble>yaad hain?</em></h1>
        <p className="opening-copy">Class khatam hui thi. <b>Apni yaari nahi.</b><br />Chalo, thoda sa rewind karte hain.</p>
        <a className="scroll-invite" href="#story" onClick={() => playSfx('flip')}><span className="scroll-line" /><span>neeche chalo yaar</span><b>↓</b></a>
        <div className="opening-side">MEIN HEOSTER HOON. YEH HAMARI KAHANI HAI. <span>INDIA · 2022—24</span></div>
        <div className="opening-index"><span>01</span><span>·</span><span>YAARI REWIND</span></div>
      </section>
      <div className="ticker" aria-label="Dosti ke moments"><div className="ticker-track"><span>LAST BENCH KI BAATEIN</span><b>✳</b><span>GROUP PHOTO KA SHOR</span><b>✳</b><span>“BHAI EK AUR LE”</span><b>✳</b><span>FAREWELL WALE HUGS</span><b>✳</b><span>LAST BENCH KI BAATEIN</span><b>✳</b><span>GROUP PHOTO KA SHOR</span><b>✳</b><span>“BHAI EK AUR LE”</span><b>✳</b></div></div>
      <section className="story-section section-pad" id="story" aria-labelledby="story-title">
        <div className="section-label"><span data-scramble>01 / THODI SI BACKSTORY</span><span>Heoster bol raha hai ↓</span></div>
        <div className="story-intro"><p className="side-whisper" data-scramble>Sach bolun?</p><h2 id="story-title"><span data-scramble>Tab lagta tha</span><br /><span data-scramble>bas school chal raha hai.</span><br /><em data-scramble>Ab lagta hai, wahi toh scene tha.</em></h2></div>
        <div className="story-lower"><p>Hum Class 10 ke students the, 2024 mein. Roz ka school, chhoti-chhoti masti, trip ka plan, annual day ki practice… uss time sab normal lagta tha. Ab camera roll kholta hoon toh har photo bolti hai: <strong>“bhai, yeh din wapas nahi aayenge.”</strong></p><p>Isliye yeh site. Na perfect timeline, na fake nostalgia. Jo photos purani websites par bachi thi, unko ek jagah rakha—aur har frame ko dhyaan se dekha.</p></div>
        <div className="timeline-strip"><article><span>APR · 2022</span><h3>Pehli mulaqat</h3><p>Naye chehre. Nayi class. Dosti ko abhi naam bhi nahi diya tha.</p></article><article><span>OCT · 2023</span><h3>School trip</h3><p>Bus ki awaaz, photos ke liye “idhar aa”, aur waapas aate hue aur bhi zyada jokes.</p></article><article><span>DEC · 2023</span><h3>Annual day</h3><p>Practice, teamwork, stage ka scene—aur first prize ka proud moment.</p></article><article><span>MAR · 2024</span><h3>Farewell</h3><p>Uniform ka last chapter. Dosti ka? Abhi bhi chal raha hai.</p></article></div>
        <div className="chalk-quote"><span className="quote-glyph">“</span><p>Us waqt bas maze kar rahe the.<br />Baad mein pata chala, <em>memories ban rahi thi.</em></p><span className="quote-sign">— apni gang</span></div>
      </section>
      <Suspense fallback={<div className="ride-loading">3D gallery ready ho rahi hai…</div>}><PhotoRide frames={rideFrames} /></Suspense>
      <PhotoArchive onToast={onToast} initialPhotoId={photoId} />
      <Friends />
      <section className="heoster-teaser section-pad" aria-labelledby="heoster-teaser-title"><figure className="heoster-author-portrait"><img src="/media/memories/harsh-school-profile-photo.webp" alt="Harsh ki original public school-profile photo" loading="lazy" width="864" height="1184"/><figcaption><span>THE MAKER</span><strong>HARSH · HEOSTER</strong></figcaption></figure><div><span className="section-label-inline">THE KEEPER BEHIND THESE MEMORIES</span><h2 id="heoster-teaser-title"><span data-scramble>Harsh ‘Heoster’.</span><br /><em data-scramble>Is kahani ka maker.</em></h2><p>Yeh tree, yeh archive, aur yeh yaari ka page Harsh ne banaya—apne doston ki school memories ko ek jagah sambhaalne ke liye.</p><a className="heoster-photo-source" href="https://2024wallepals.netlify.app/assets/friends/harsh.png" target="_blank" rel="noreferrer">Harsh ki original school-profile photo · source ↗</a><Link to="/heoster" className="arrow-link" onClick={() => playSfx('flip')}>Creator ki poori kahani kholo <span>↗</span></Link></div><span className="teaser-foot">CREATOR OF THIS ARCHIVE<br />YAARI KA KAHANI-KAAR</span></section>
      <section className="sendoff section-pad" aria-labelledby="sendoff-title"><span className="sendoff-top" data-scramble>LAST PAGE OF THIS SCROLL</span><h2 id="sendoff-title"><span data-scramble>Ab group chat mein</span><br /><em data-scramble>bhej bhi de, yaar.</em></h2><p>Kisi ko tag kar. Koi na koi bolega: “yeh photo kisne li thi?” Bas, wahi toh magic hai.</p><div className="sendoff-actions"><button className="send-button" type="button" onClick={async () => { playSfx('tap'); try { if (navigator.share) await navigator.share({ title: document.title, text: 'Dosto, yeh apni school wali yaadon ka page hai. Dekh ke bata kaunsi photo yaad hai?', url: location.href }); else { await navigator.clipboard.writeText(location.href); onToast('Link copy ho gaya. Group mein bhej de!'); } } catch (e) { if ((e as Error).name !== 'AbortError') onToast('Link ready hai—copy karke bhej dena.'); } }}>Doston ko bhej <span>↗</span></button><Link to="/heoster" onClick={() => playSfx('flip')}>Heoster se mil <span>→</span></Link></div><span className="sendoff-scribble">yaad rakhna, attendance optional thi. dosti nahi.</span></section>
    </main>
    <Footer />
  </>;
}

function PhotoRoute({ onToast }: { onToast: (message: string) => void }) {
  const { id } = useParams();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    let restoreSeo = () => {};
    loadPhotos('', 'all', controller.signal).then(photos => {
      const photo = photos.find(item => item.id === id);
      if (!photo) return;
      restoreSeo = applyRouteSeo({ title: `${photo.title} · Saare Yaar`, description: photo.caption, image: photo.image, imageAlt: photo.alt, imageWidth: photo.width, imageHeight: photo.height, url: `/photos/${photo.id}/`, type: 'article' });
    }).catch(() => {});
    return () => { controller.abort(); restoreSeo(); };
  }, [id]);
  return <Home onToast={onToast} photoId={id} />;
}

// Phones land on the crafted /mobile experience automatically; desktop
// keeps the full landing page. Hash links (/#story, /#ride…) survive the
// swap so in-page anchors keep working on the mobile page.
function HomeRoute({ onToast }: { onToast: (message: string) => void }) {
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px), (pointer: coarse)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 700px), (pointer: coarse)');
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  if (isMobile) return <Navigate to={{ pathname: '/mobile', hash: location.hash }} replace />;
  return <Home onToast={onToast} />;
}

function Footer() {
  return <footer className="footer"><Link to="/" className="brand-lockup"><span className="brand-seal">SY</span><span>SAARE YAAR<small>CLASS WALI YAARI · 2024</small></span></Link><p>59 photos · 30 dost · likes saved on this device</p><span className="footer-status">STATIC ARCHIVE · NO SERVER OR DATABASE · CREATED BY HARSH ‘HEOSTER’ · INDIA</span></footer>;
}

function CareReminder() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLElement>(null);
  const primaryAction = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try { if (sessionStorage.getItem('saare-care-seen')) return; } catch { /* Continue without session storage. */ }
    let seconds = 0; let shown = false;
    const timer = window.setInterval(() => {
      if (shown || document.visibilityState !== 'visible') return;
      seconds += 1;
      if (seconds >= 60) { shown = true; setOpen(true); }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const close = (accepted: boolean) => { setOpen(false); if (accepted) { try { sessionStorage.setItem('saare-care-seen', 'yes'); } catch { /* Optional preference. */ } } };
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockPageScroll();
    primaryAction.current?.focus({ preventScroll: true });
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); close(false); return; }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),[tabindex]:not([tabindex="-1"])') || []);
      if (!focusable.length) { event.preventDefault(); return; }
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      unlockPageScroll();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  return <div className="care-overlay" role="presentation"><section ref={dialogRef} className="care-dialog" role="alertdialog" aria-modal="true" aria-labelledby="care-title" tabIndex={-1} data-lenis-prevent><div className="care-symbol">♥</div><p className="section-label-inline">60 SECOND WAALI DOSTI REMINDER</p><h2 id="care-title">Ek chhoti si baat, yaar.</h2><p>Is album mein tumhare doston ke photos aur unke old public pages se liye gaye naam/links hain. Public hone ka matlab yeh nahi ki har photo kahin bhi repost kar dein—share karne se pehle group ki permission le lena.</p><p>Kisi dost ko photo ya link hatwana ho, uski baat maan lena. Yeh site tumse personal details ya login nahi maangti.</p><div className="care-actions"><button ref={primaryAction} type="button" onClick={() => close(true)}>Samajh gaya, aage chalo</button><button type="button" onClick={() => close(false)}>Abhi baad mein</button></div></section></div>;
}

export default function App() {
  useSmoothScroll();
  useScrollReveals();
  useEffect(() => {
    // One shared wind for text + scene, scramble reveals for headings,
    // ambient petal/dust field, and the desktop pointer play.
    startWind();
    void initScrambleReveals();
    startAmbient();
    startPointerFx();
  }, []);
  const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 2900); return () => window.clearTimeout(timer); }, [toast]);
  return <BackgroundMusicProvider><>
    <a className="skip-link" href="#main">Skip to content</a>
    <ScrollManager />
    <div className="scroll-vine" aria-hidden="true" />
    <div className="film-grain" aria-hidden="true" />
    <Routes><Route path="/" element={<HomeRoute onToast={setToast} />} /><Route path="/photos/:id" element={<PhotoRoute onToast={setToast} />} /><Route path="/heoster" element={<><Header /><Suspense fallback={<main className="not-found">Heoster ka page khul raha hai…</main>}><HeosterPage /></Suspense><Footer /></>} /><Route path="/friends/:slug" element={<><Header /><Suspense fallback={<main className="friend-profile-loading">Dost ka page khul raha hai…</main>}><FriendPage /></Suspense><Footer /></>} /><Route path="/mobile" element={<Suspense fallback={<main className="ride-loading">Mobile experience khul rahi hai…</main>}><MobileLanding onToast={setToast} /></Suspense>} /><Route path="*" element={<><Header /><main className="not-found"><h1>Arre, yeh page toh gayab hai.</h1><Link to="/">Gang ke paas wapas aa ↗</Link></main><Footer /></>} /></Routes>
    <CareReminder />{toast && <div className="toast" role="status" aria-live="polite">{toast}</div>}
  </></BackgroundMusicProvider>;
}
