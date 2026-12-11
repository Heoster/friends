import { useEffect, useRef, useState } from 'react';
import { lockPageScroll, unlockPageScroll } from '../lib/scrollLock';

type Props = { getSnapshot: () => string | null; onClose: () => void };
type Phase = 'loading' | 'live' | 'result' | 'error';

// "Godswood selfie": live camera in a mirrored bubble over a fresh snapshot
// of the weirwood, composed to a downloadable PNG (shareable where the
// Web Share API accepts files). Camera starts only while the dialog is open
// and stops on close.
export default function SelfieDialog({ getSnapshot, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [error, setError] = useState('');
  const [treeUrl, setTreeUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState('');
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Latest snapshot getter without re-running the camera effect.
  const snapRef = useRef(getSnapshot);
  snapRef.current = getSnapshot;

  // Page scroll lock + Escape + initial focus.
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    lockPageScroll();
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockPageScroll();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [onClose]);

  // One tree snapshot per open.
  useEffect(() => { setTreeUrl(snapRef.current()); }, []);

  // Camera (re-requested only when `attempt` bumps, i.e. from an error).
  useEffect(() => {
    let cancelled = false;
    setPhase('loading');
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach(track => track.stop()); return; }
        streamRef.current = stream;
        setPhase('live');
      } catch {
        if (cancelled) return;
        setError('Camera nahi mil raha — permission allow karo, aur https ya localhost pe try karo.');
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, [attempt]);

  // (Re)attach the stream whenever we return to the live phase (the video
  // element unmounts while showing the result).
  useEffect(() => {
    if (phase !== 'live') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => { /* autoplay already granted via gesture */ });
  }, [phase]);

  const capture = async () => {
    const video = videoRef.current;
    if (!video || !treeUrl) return;
    if (!video.videoWidth) {
      setError('Camera ka frame nahi aa raha — Retry dabao.');
      setPhase('error');
      return;
    }
    try { await document.fonts.ready; } catch { /* font loading is optional */ }
    const img = new Image();
    img.src = treeUrl;
    try { await img.decode(); } catch { return; }
    const width = img.naturalWidth || 1280;
    const height = img.naturalHeight || 720;
    const out = document.createElement('canvas');
    out.width = width; out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // Stage background (matches the CSS radial gradient), then the tree frame.
    const gradient = ctx.createRadialGradient(width * .5, height * .56, 10, width * .5, height * .5, Math.max(width, height) * .75);
    gradient.addColorStop(0, '#f2ead8');
    gradient.addColorStop(.58, '#e8e2d4');
    gradient.addColorStop(1, '#d9d0bd');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Mirrored camera bubble, bottom-right (mirrors the live preview layout).
    const radius = height * .18;
    const centerX = width - width * .04 - radius;
    const centerY = height - height * .09 - radius;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.clip();
    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;
    const side = Math.min(videoWidth, videoHeight);
    ctx.translate(centerX, centerY);
    ctx.scale(-1, 1);
    ctx.drawImage(video, (videoWidth - side) / 2, (videoHeight - side) / 2, side, side, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.lineWidth = Math.max(4, radius * .06);
    ctx.strokeStyle = '#f5f0e4';
    ctx.beginPath(); ctx.arc(centerX, centerY, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(2, radius * .025);
    ctx.strokeStyle = '#8d643e';
    ctx.beginPath(); ctx.arc(centerX, centerY, radius + ctx.lineWidth, 0, Math.PI * 2); ctx.stroke();

    // Caption bar.
    const barHeight = Math.round(height * .085);
    ctx.fillStyle = '#18372f';
    ctx.fillRect(0, height - barHeight, width, barHeight);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e5b955';
    ctx.font = `600 ${Math.round(barHeight * .34)}px monospace`;
    ctx.fillText('GODSWOOD SELFIE · SAARE YAAR', width * .035, height - barHeight / 2);
    ctx.fillStyle = '#c6d1c1';
    ctx.textAlign = 'right';
    ctx.font = `${Math.round(barHeight * .3)}px monospace`;
    ctx.fillText(new Date().toLocaleDateString('en-GB'), width * .965, height - barHeight / 2);
    ctx.textAlign = 'left';

    setResultUrl(out.toDataURL('image/png'));
    setPhase('result');
  };

  const download = () => {
    const link = document.createElement('a');
    link.href = resultUrl;
    link.download = 'godswood-selfie.png';
    link.click();
  };

  const share = async () => {
    if (!resultUrl) return;
    try {
      const blob = await (await fetch(resultUrl)).blob();
      const file = new File([blob], 'godswood-selfie.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Godswood selfie', text: 'Godswood ke saath selfie — Saare Yaar.' });
        return;
      }
    } catch { /* user cancelled or unsupported — fall through to download */ }
    download();
  };

  const retry = () => {
    if (streamRef.current) { setError(''); setPhase('live'); }
    else { setError(''); setAttempt(value => value + 1); }
  };

  return <div className="selfie-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="selfie-dialog" role="dialog" aria-modal="true" aria-labelledby="selfie-title" data-lenis-prevent>
      <button ref={closeRef} type="button" className="modal-close" aria-label="Selfie band karo" onClick={onClose}>×</button>
      <p className="section-label-inline">GODSWOOD SELFIE · NEW</p>
      <h2 id="selfie-title">{phase === 'result' ? 'Ho gaya, yaar!' : 'Tree ke saath ek pic.'}</h2>
      {phase === 'result'
        ? <div className="selfie-frame selfie-result"><img src={resultUrl} alt="Aapki Godswood selfie" /></div>
        : <div className="selfie-frame">
            {phase === 'live' && treeUrl && <img className="selfie-tree" src={treeUrl} alt="" />}
            <video ref={videoRef} className={phase === 'live' ? 'selfie-cam' : 'selfie-cam is-hidden'} autoPlay muted playsInline aria-label="Camera preview" />
            {phase === 'live' && <span className="selfie-frame-caption">Godswood ke saath selfie · live</span>}
          </div>}
      {phase === 'loading' && <p className="selfie-note">Camera khul raha hai…</p>}
      {phase === 'error' && <p className="selfie-note" role="alert">{error}</p>}
      <div className="selfie-actions">
        {phase === 'live' && <button type="button" className="selfie-primary" onClick={() => void capture()}>CLICK! <span aria-hidden="true">📸</span></button>}
        {phase === 'result' && <>
          <button type="button" className="selfie-primary" onClick={download}>Download <span aria-hidden="true">↓</span></button>
          <button type="button" className="selfie-secondary" onClick={() => void share()}>Share <span aria-hidden="true">↗</span></button>
          <button type="button" className="selfie-secondary" onClick={() => { setResultUrl(''); setTreeUrl(snapRef.current()); setPhase('live'); }}>Retake</button>
        </>}
        {phase === 'error' && <button type="button" className="selfie-primary" onClick={retry}>Retry</button>}
      </div>
    </section>
  </div>;
}
