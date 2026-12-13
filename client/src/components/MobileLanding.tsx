import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, stagger } from 'animejs';
import { loadPhotos } from '../lib/photoData';
import { playSfx } from '../lib/sfx';
import { usePageSmoothScroll } from '../lib/usePageSmoothScroll';
import SoundToggle from './SoundToggle';
import Friends from './Friends';
import MemoryScrapbook from './MemoryScrapbook';
import MemoryViewer from './MemoryViewer';
import type { Memory } from '../types';

type Props = { onToast: (message: string) => void };

const compactQuery = '(max-width: 700px), (pointer: coarse)';

/**
 * Mobile-only landing (/mobile): the same content as the landing page,
 * re-presented as a tactile, gesture-first experience and gated to phone
 * viewports (desktop gets a proper notice). Built on the unified stack:
 * page-scoped Lenis inside gsap.ticker, animejs time-based entrances (no
 * scroll-triggered motion — the site's mobile rule stands), the memory
 * scrapbook with Flip + gestures + shader viewer, and svh/dvh sizing.
 */
export default function MobileLanding({ onToast }: Props) {
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia(compactQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(compactQuery);
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  if (!isMobile) return <MobileDesktopNotice />;
  return <MobileExperience onToast={onToast} />;
}

function MobileDesktopNotice() {
  return (
    <main className="ml-desktop-notice">
      <div className="ml-notice-card">
        <span className="brand-seal" aria-hidden="true">SY</span>
        <span className="section-label-inline">SAARE YAAR · MOBILE EXPERIENCE</span>
        <h1>Yeh page <em>phone</em> ke liye hai.</h1>
        <p>Scrapbook, pinch gestures aur memory viewer—sab chhoti screen ke liye banaya gaya hai. Phone par kholo, ya desktop wali website par jao.</p>
        <div className="ml-notice-actions">
          <Link to="/" className="send-button">Desktop site kholo <span>↗</span></Link>
          <span className="ml-notice-path">/mobile · MOBILE ONLY</span>
        </div>
      </div>
    </main>
  );
}

function MobileExperience({ onToast }: Props) {
  const scrollState = usePageSmoothScroll();
  const heroRef = useRef<HTMLElement>(null);
  const [photos, setPhotos] = useState<Memory[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    loadPhotos('', 'all', controller.signal)
      .then(setPhotos)
      .catch(() => { if (!controller.signal.aborted) setPhotos([]); });
    return () => controller.abort();
  }, []);

  // Hero entrance: time-based animejs stagger (never scroll-triggered).
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const targets = Array.from(hero.children).filter(child => !child.classList.contains('chalk-orbit'));
    if (!targets.length) return;
    // Compositor-only: will-change lives exactly as long as the entrance.
    targets.forEach(target => { (target as HTMLElement).style.willChange = 'transform, opacity'; });
    const animation = animate(targets, {
      opacity: [0, 1],
      y: [22, 0],
      duration: 800,
      delay: stagger(70),
      ease: 'outExpo',
      onComplete: () => targets.forEach(target => { (target as HTMLElement).style.willChange = 'auto'; }),
    });
    return () => {
      animation.pause();
      targets.forEach(target => { (target as HTMLElement).style.willChange = 'auto'; });
    };
  }, []);

  return (
    <div className="ml-page">
      <header className="ml-topbar">
        <Link to="/mobile" className="brand-lockup" aria-label="Saare Yaar mobile home">
          <span className="brand-seal">SY</span>
          <span>SAARE YAAR<small>CLASS WALI YAARI · 2024</small></span>
        </Link>
        <div className="ml-topbar-actions">
          <span className="api-badge local-badge" title="Photos aur dost ke profiles website ke saath hi bundled hain"><i />STATIC ARCHIVE</span>
          <SoundToggle />
        </div>
      </header>

      <main id="main">
        <section className="opening" id="top" ref={heroRef} aria-labelledby="ml-opening-title">
          <div className="chalk-orbit" aria-hidden="true"><span /><i /><b>↗</b></div>
          <div className="opening-note"><span className="status-dot" /> ek chhota sa message, apni gang ke naam</div>
          <p className="opening-hello">Oye <span data-scramble>dosto,</span></p>
          <h1 id="ml-opening-title"><span data-scramble>school waale</span><br /><span data-scramble>din</span> <em data-scramble>yaad hain?</em></h1>
          <p className="opening-copy">Class khatam hui thi. <b>Apni yaari nahi.</b><br />Chalo, thoda sa rewind karte hain.</p>
          <a className="scroll-invite" href="#story" onClick={() => playSfx('flip')}><span className="scroll-line" /><span>neeche chalo yaar</span><b>↓</b></a>
          <div className="opening-side">MEIN HEOSTER HOON. YEH HAMARI KAHANI HAI. <span>INDIA · 2022—24</span></div>
          <div className="opening-index"><span>01</span><span>·</span><span>YAARI REWIND</span></div>
        </section>

        <div className="ticker" aria-label="Dosti ke moments"><div className="ticker-track"><span>LAST BENCH KI BAATEIN</span><b>✳</b><span>GROUP PHOTO KA SHOR</span><b>✳</b><span>“BHAI EK AUR LE”</span><b>✳</b><span>FAREWELL WALE HUGS</span><b>✳</b><span>LAST BENCH KI BAATEIN</span><b>✳</b><span>GROUP PHOTO KA SHOR</span><b>✳</b><span>“BHAI EK AUR LE”</span><b>✳</b></div></div>

        <section className="story-section section-pad" id="story" aria-labelledby="ml-story-title">
          <div className="section-label"><span data-scramble>01 / THODI SI BACKSTORY</span><span>Heoster bol raha hai ↓</span></div>
          <div className="story-intro"><p className="side-whisper" data-scramble>Sach bolun?</p><h2 id="ml-story-title"><span data-scramble>Tab lagta tha</span><br /><span data-scramble>bas school chal raha hai.</span><br /><em data-scramble>Ab lagta hai, wahi toh scene tha.</em></h2></div>
          <div className="story-lower"><p>Hum Class 10 ke students the, 2024 mein. Roz ka school, chhoti-chhoti masti, trip ka plan, annual day ki practice… uss time sab normal lagta tha. Ab camera roll kholta hoon toh har photo bolti hai: <strong>“bhai, yeh din wapas nahi aayenge.”</strong></p><p>Isliye yeh site. Na perfect timeline, na fake nostalgia. Jo photos purani websites par bachi thi, unko ek jagah rakha—aur har frame ko dhyaan se dekha.</p></div>
          <div className="timeline-strip"><article><span>APR · 2022</span><h3>Pehli mulaqat</h3><p>Naye chehre. Nayi class. Dosti ko abhi naam bhi nahi diya tha.</p></article><article><span>OCT · 2023</span><h3>School trip</h3><p>Bus ki awaaz, photos ke liye “idhar aa”, aur waapas aate hue aur bhi zyada jokes.</p></article><article><span>DEC · 2023</span><h3>Annual day</h3><p>Practice, teamwork, stage ka scene—aur first prize ka proud moment.</p></article><article><span>MAR · 2024</span><h3>Farewell</h3><p>Uniform ka last chapter. Dosti ka? Abhi bhi chal raha hai.</p></article></div>
          <div className="chalk-quote"><span className="quote-glyph">“</span><p>Us waqt bas maze kar rahe the.<br />Baad mein pata chala, <em>memories ban rahi thi.</em></p><span className="quote-sign">— apni gang</span></div>
        </section>

        <MemoryScrapbook photos={photos} onOpen={setViewerIndex} />

        <Friends />

        <section className="heoster-teaser section-pad" aria-labelledby="ml-heoster-title"><figure className="heoster-author-portrait"><img src="/media/memories/harsh-school-profile-photo.webp" alt="Harsh ki original public school-profile photo" loading="lazy" width="864" height="1184" /><figcaption><span>THE MAKER</span><strong>HARSH · HEOSTER</strong></figcaption></figure><div><span className="section-label-inline">THE KEEPER BEHIND THESE MEMORIES</span><h2 id="ml-heoster-title"><span data-scramble>Harsh ‘Heoster’.</span><br /><em data-scramble>Is kahani ka maker.</em></h2><p>Yeh tree, yeh archive, aur yeh yaari ka page Harsh ne banaya—apne doston ki school memories ko ek jagah sambhaalne ke liye.</p><a className="heoster-photo-source" href="https://2024wallepals.netlify.app/assets/friends/harsh.png" target="_blank" rel="noreferrer">Harsh ki original school-profile photo · source ↗</a><Link to="/heoster" className="arrow-link" onClick={() => playSfx('flip')}>Creator ki poori kahani kholo <span>↗</span></Link></div><span className="teaser-foot">CREATOR OF THIS ARCHIVE<br />YAARI KA KAHANI-KAAR</span></section>

        <section className="sendoff section-pad" aria-labelledby="ml-sendoff-title"><span className="sendoff-top" data-scramble>LAST PAGE OF THIS SCROLL</span><h2 id="ml-sendoff-title"><span data-scramble>Ab group chat mein</span><br /><em data-scramble>bhej bhi de, yaar.</em></h2><p>Kisi ko tag kar. Koi na koi bolega: “yeh photo kisne li thi?” Bas, wahi toh magic hai.</p><div className="sendoff-actions"><button className="send-button" type="button" onClick={async () => { playSfx('tap'); try { if (navigator.share) await navigator.share({ title: document.title, text: 'Dosto, yeh apni school wali yaadon ka page hai. Dekh ke bata kaunsi photo yaad hai?', url: location.href }); else { await navigator.clipboard.writeText(location.href); onToast('Link copy ho gaya. Group mein bhej de!'); } } catch (e) { if ((e as Error).name !== 'AbortError') onToast('Link ready hai—copy karke bhej dena.'); } }}>Doston ko bhej <span>↗</span></button><Link to="/heoster" onClick={() => playSfx('flip')}>Heoster se mil <span>→</span></Link></div><span className="sendoff-scribble">yaad rakhna, attendance optional thi. dosti nahi.</span></section>
      </main>

      <footer className="footer"><Link to="/mobile" className="brand-lockup"><span className="brand-seal">SY</span><span>SAARE YAAR<small>CLASS WALI YAARI · 2024</small></span></Link><p>59 photos · 30 dost · likes saved on this device</p><span className="footer-status">STATIC ARCHIVE · NO SERVER OR DATABASE · CREATED BY HARSH ‘HEOSTER’ · INDIA</span></footer>

      {viewerIndex !== null && photos[viewerIndex] ? (
        <MemoryViewer
          photos={photos}
          index={viewerIndex}
          onChange={setViewerIndex}
          onClose={() => setViewerIndex(null)}
          scrollState={scrollState}
        />
      ) : null}
    </div>
  );
}
