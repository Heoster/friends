import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { lockPageScroll, unlockPageScroll } from '../lib/scrollLock';

type Props = { getSnapshot: () => string | null; onClose: () => void };
type Phase = 'loading' | 'live' | 'result' | 'error';
type Source = 'camera' | 'photo';

// Frame aspect of the preview (and of the exported PNG) plus how far the
// snapshot is cropped into the tree — the full stage reads too small.
const FRAME_ASPECT = 16 / 10;
const TREE_ZOOM = 1.65;
const OUT_WIDTH = 1280;

// "Godswood selfie": the weirwood zoomed to fill the frame, with either the
// live camera or an old photo from the gallery in a mirrored bubble,
// composed to a downloadable PNG (shareable where the Web Share API accepts
// files). Camera starts only while selected and stops on close/switch.
export default function SelfieDialog({ getSnapshot, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [source, setSource] = useState<Source>('camera');
  const [error, setError] = useState('');
  const [treeUrl, setTreeUrl] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState('');
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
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

  // Camera (re-requested only when `attempt` bumps, i.e. Retry / WAPAS CAMERA).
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
        setSource('camera');
        setPhase('live');
      } catch {
        if (cancelled) return;
        setError('Camera nahi mil raha — permission allow karo, ya purani photo se kar lo.');
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, [attempt]);

  // (Re)attach the stream whenever we return to the live/camera phase (the
  // video element unmounts while showing the result).
  useEffect(() => {
    if (phase !== 'live' || source !== 'camera') return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) return;
    video.srcObject = stream;
    void video.play().catch(() => { /* autoplay already granted via gesture */ });
  }, [phase, source]);

  // Gallery photo as the bubble source: stops the camera to save battery.
  const pickPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setPhotoUrl(previous => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(file);
    });
    setSource('photo');
    setError('');
    setPhase('live');
  };

  const capture = async () => {
    const video = videoRef.current;
    if (!treeUrl) return;
    if (source === 'camera' && (!video || !video.videoWidth)) {
      setError('Camera ka frame nahi aa raha — Retry dabao.');
      setPhase('error');
      return;
    }
    let person: HTMLImageElement | null = null;
    if (source === 'photo') {
      if (!photoUrl) return;
      person = new Image();
      person.src = photoUrl;
      try { await person.decode(); } catch { return; }
    }
    try { await document.fonts.ready; } catch { /* font loading is optional */ }
    const tree = new Image();
    tree.src = treeUrl;
    try { await tree.decode(); } catch { return; }

    const width = tree.naturalWidth || 1280;
    const height = tree.naturalHeight || 720;
    const out = document.createElement('canvas');
    out.width = OUT_WIDTH;
    out.height = Math.round(OUT_WIDTH / FRAME_ASPECT);
    const outHeight = out.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // Stage background (matches the CSS radial gradient)…
    const gradient = ctx.createRadialGradient(OUT_WIDTH * .5, outHeight * .56, 10, OUT_WIDTH * .5, outHeight * .5, OUT_WIDTH * .8);
    gradient.addColorStop(0, '#f2ead8');
    gradient.addColorStop(.58, '#e8e2d4');
    gradient.addColorStop(1, '#d9d0bd');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, OUT_WIDTH, outHeight);

    // …then the tree, cover-cropped to the frame and zoomed into the tree
    // (matches the preview's object-fit + transform-origin exactly).
    let coverWidth: number; let coverHeight: number; let coverX: number; let coverY: number;
    if (width / height > FRAME_ASPECT) {
      coverHeight = height; coverWidth = height * FRAME_ASPECT;
      coverX = (width - coverWidth) / 2; coverY = 0;
    } else {
      coverWidth = width; coverHeight = width / FRAME_ASPECT;
      coverX = 0; coverY = (height - coverHeight) / 2;
    }
    const anchorX = coverX + coverWidth * .46;
    const anchorY = coverY + coverHeight * .53;
    const cropWidth = coverWidth / TREE_ZOOM;
    const cropHeight = coverHeight / TREE_ZOOM;
    const cropX = anchorX - cropWidth * .46;
    const cropY = anchorY - cropHeight * .53;
    ctx.drawImage(tree, cropX, cropY, cropWidth, cropHeight, 0, 0, OUT_WIDTH, outHeight);

    // Bubble, bottom-right: live camera (mirrored) or the chosen old photo.
    const radius = outHeight * .18;
    const centerX = OUT_WIDTH - OUT_WIDTH * .04 - radius;
    const centerY = outHeight - outHeight * .09 - radius;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(centerX, centerY);
    if (person) {
      const personWidth = person.naturalWidth;
      const personHeight = person.naturalHeight;
      const side = Math.min(personWidth, personHeight);
      ctx.drawImage(person, (personWidth - side) / 2, (personHeight - side) / 2, side, side, -radius, -radius, radius * 2, radius * 2);
    } else if (video) {
      ctx.scale(-1, 1);
      const videoWidth = video.videoWidth;
      const videoHeight = video.videoHeight;
      const side = Math.min(videoWidth, videoHeight);
      ctx.drawImage(video, (videoWidth - side) / 2, (videoHeight - side) / 2, side, side, -radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
    ctx.lineWidth = Math.max(4, radius * .06);
    ctx.strokeStyle = '#f5f0e4';
    ctx.beginPath(); ctx.arc(centerX, centerY, radius, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(2, radius * .025);
    ctx.strokeStyle = '#8d643e';
    ctx.beginPath(); ctx.arc(centerX, centerY, radius + ctx.lineWidth, 0, Math.PI * 2); ctx.stroke();

    // Caption bar.
    const barHeight = Math.round(outHeight * .085);
    ctx.fillStyle = '#18372f';
    ctx.fillRect(0, outHeight - barHeight, OUT_WIDTH, barHeight);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e5b955';
    ctx.font = `600 ${Math.round(barHeight * .34)}px monospace`;
    ctx.fillText('GODSWOOD SELFIE · SAARE YAAR', OUT_WIDTH * .035, outHeight - barHeight / 2);
    ctx.fillStyle = '#c6d1c1';
    ctx.textAlign = 'right';
    ctx.font = `${Math.round(barHeight * .3)}px monospace`;
    ctx.fillText(new Date().toLocaleDateString('en-GB'), OUT_WIDTH * .965, outHeight - barHeight / 2);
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
    if (streamRef.current) { setError(''); setSource('camera'); setPhase('live'); }
    else { setError(''); setAttempt(value => value + 1); }
  };

  const showPhotoButton = source !== 'photo';
  return <div className="selfie-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <input ref={photoRef} type="file" accept="image/*" hidden onChange={pickPhoto} />
    <section className="selfie-dialog" role="dialog" aria-modal="true" aria-labelledby="selfie-title" data-lenis-prevent>
      <button ref={closeRef} type="button" className="modal-close" aria-label="Selfie band karo" onClick={onClose}>×</button>
      <p className="section-label-inline">GODSWOOD SELFIE · NEW</p>
      <h2 id="selfie-title">{phase === 'result' ? 'Ho gaya, yaar!' : 'Tree ke saath ek pic.'}</h2>
      {phase === 'result'
        ? <div className="selfie-frame selfie-result"><img src={resultUrl} alt="Aapki Godswood selfie" /></div>
        : <div className="selfie-frame">
            {treeUrl && <img className="selfie-tree" src={treeUrl} alt="" />}
            {source === 'camera'
              ? <video ref={videoRef} className={phase === 'live' ? 'selfie-cam' : 'selfie-cam is-hidden'} autoPlay muted playsInline aria-label="Camera preview" />
              : photoUrl && <img className="selfie-cam selfie-cam-photo" src={photoUrl} alt="Chuni hui purani photo" />}
            {phase === 'live' && <span className="selfie-frame-caption">{source === 'photo' ? 'Purani photo · Godswood selfie' : 'Godswood ke saath selfie · live'}</span>}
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
        {phase !== 'result' && showPhotoButton && <button type="button" className="selfie-secondary" onClick={() => photoRef.current?.click()}>Purani photo <span aria-hidden="true">📁</span></button>}
        {phase === 'live' && source === 'photo' && <button type="button" className="selfie-secondary" onClick={() => { setAttempt(value => value + 1); }}>Wapas camera</button>}
      </div>
    </section>
  </div>;
}
