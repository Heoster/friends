import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
const FriendTree = lazy(() => import('./FriendTree'));
import type { Friend } from '../types';
import { loadFriends } from '../lib/friendData';
import { playSfx } from '../lib/sfx';

export default function Friends() {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [treeFriends, setTreeFriends] = useState<Friend[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const treeMount = useRef<HTMLDivElement>(null);
  const [treeReady, setTreeReady] = useState(false);
  useEffect(() => {
    const node = treeMount.current; if (!node) return;
    let idleId = 0;
    let timerId = 0;
    const start = () => setTreeReady(true);
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      // Mount the heavy three.js tree (747 kB chunk + synchronous procedural
      // generation) during browser idle time instead of mid-scroll, so phones
      // don't jank exactly as the section enters the viewport. The timeout
      // guarantees it still mounts on busy frames.
      if (typeof window.requestIdleCallback === 'function') idleId = window.requestIdleCallback(start, { timeout: 2000 });
      else timerId = window.setTimeout(start, 400);
    }, { rootMargin: '300px 0px' });
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (idleId) window.cancelIdleCallback(idleId);
      if (timerId) window.clearTimeout(timerId);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      loadFriends(query, controller.signal)
        .then(data => { setFriends(data); if (!query.trim()) {
          // Heoster is the opening branch in the tree; keep the archive's roll-call order untouched.
          const treeOrder = [...data];
          const heosterIndex = treeOrder.findIndex(friend => friend.slug === 'harsh');
          if (heosterIndex > 0) treeOrder.unshift(treeOrder.splice(heosterIndex, 1)[0]);
          setTreeFriends(treeOrder);
        } setLoading(false); setError(''); })
        .catch(e => { if (e.name !== 'AbortError') { setLoading(false); setError('Static dost list load nahi hui. Page reload karke try karna.'); } });
    }, 160);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);
  return (
    <section className="friends-section section-pad" id="friends" aria-labelledby="friends-title">
      <div className="section-label"><span data-scramble>04 / APNI GANG</span><span>30 dost · original roll call</span></div>
      <div className="friends-heading"><div><p className="side-whisper" data-scramble>naam sunke hi scene yaad aata hai</p><h2 id="friends-title"><span data-scramble>Ek class.</span><br /><em data-scramble>Saare yaar.</em></h2></div><p>Har dost ka apna page hai. Original tribute ke saath sirf public bio ki safe, self-written baat—private ya unclear profile se kuch guess nahi kiya.</p></div>
      <div ref={treeMount} className="friend-tree-mount">{treeReady && treeFriends.length ? <Suspense fallback={<div className="friend-tree-loading">Dosti ka 3D tree grow ho raha hai…</div>}><FriendTree friends={treeFriends} /></Suspense> : <div className="friend-tree-loading" aria-hidden="true">Ek trunk. Saare yaar.</div>}</div>
      <div className="friends-tools"><label className="search-control"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Kis dost ko dhoond rahe ho?" aria-label="Dost ka naam search karo" /></label><span>{loading ? 'DHOOND RAHA HOON…' : `${friends.length} apne log`}</span></div>
      {error && <p className="api-error">{error}</p>}
      <div className="friend-list" aria-live="polite">{friends.map(friend => <article className="friend-card" key={friend.name}>
        <div className="friend-head"><span className="friend-stamp" aria-hidden="true">{friend.name[0]}</span><h3 className="friend-name"><Link to={`/friends/${friend.slug}/`} onClick={() => playSfx('tap')}>{friend.name}</Link></h3></div>
        <p className="friend-role">{friend.role}</p><p>{friend.bio}</p>
        <div className="friend-card-links"><Link className="friend-link page-link" to={`/friends/${friend.slug}/`}>Dost ka page kholo ↗</Link>{friend.instagramUrl ? <a className="friend-link" href={friend.instagramUrl} target="_blank" rel="noopener noreferrer" onClick={() => playSfx('tap')}>{friend.instagram} · Instagram ↗</a> : <span className="friend-link missing">old page par handle nahi</span>}</div>
      </article>)}{!loading && !friends.length && <p className="no-results">Naam nahi mila, yaar. Spelling check karna?</p>}</div>
      <p className="profile-note">Profile links were on the old friendship pages. Public, non-sensitive self-descriptions only; private, missing, or identity-unclear profiles get no invented bio. <a href="/instagram-links.csv" download>Original handle list — CSV ↓</a></p>
    </section>
  );
}
