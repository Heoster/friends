import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

const STORAGE_KEY = 'saare-yaar-background-music';
const MUSIC_SRC = '/media/music/Game%20of%20Thrones%20Season%208%20HBO.mp3';

type MusicContextValue = { enabled: boolean; blocked: boolean; toggle: () => void };
const MusicContext = createContext<MusicContextValue | null>(null);

function readPreference() {
  try { return localStorage.getItem(STORAGE_KEY) === 'on'; } catch { return false; }
}

export function BackgroundMusicProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [enabled, setEnabled] = useState(readPreference);
  const [blocked, setBlocked] = useState(false);

  const savePreference = (value: boolean) => {
    try { localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off'); } catch { /* Optional preference. */ }
  };

  const toggle = () => {
    const audio = audioRef.current;
    if (enabled && blocked && audio) {
      // A persisted ON preference can be blocked after a full reload; one tap retries playback.
      audio.volume = .2;
      void audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
      return;
    }
    const next = !enabled;
    setEnabled(next); savePreference(next); setBlocked(false);
    if (!audio) return;
    if (next) {
      audio.volume = .2;
      // Called directly from the user's click so browser media-gesture rules are respected.
      void audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    } else {
      audio.pause(); audio.currentTime = 0;
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !enabled) return;
    audio.volume = .2;
    void audio.play().then(() => setBlocked(false)).catch(() => setBlocked(true));
    return () => audio.pause();
  }, []);

  return <MusicContext.Provider value={{ enabled, blocked, toggle }}>
    {children}
    <audio ref={audioRef} src={MUSIC_SRC} preload="none" loop onError={() => setBlocked(true)} aria-hidden="true" />
  </MusicContext.Provider>;
}

export function MusicToggle() {
  const music = useContext(MusicContext);
  if (!music) throw new Error('MusicToggle must be rendered inside BackgroundMusicProvider');
  const label = music.blocked ? 'Background music could not play; tap to retry' : music.enabled ? 'Turn background music off' : 'Turn background music on';
  return <button className={`sfx-toggle music-toggle ${music.enabled ? 'on' : ''}`} type="button" aria-pressed={music.enabled} aria-label={label} onClick={music.toggle} title={label}>
    <span aria-hidden="true">{music.enabled ? '♫' : '♪'}</span><span>MUSIC {music.enabled ? 'ON' : 'OFF'}</span>
  </button>;
}
