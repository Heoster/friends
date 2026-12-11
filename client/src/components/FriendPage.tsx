import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Friend } from '../types';
import { playSfx } from '../lib/sfx';
import { loadFriends } from '../lib/friendData';
import { applyRouteSeo } from '../lib/seo';

const FriendGodswood = lazy(() => import('./FriendGodswood'));

const labels: Record<Friend['profileStatus'], string> = {
  'public-bio': 'Public bio · self-described',
  'public-limited': 'Public page · details limited',
  private: 'Private profile · no posts used',
  unverified: 'Could not verify a current public bio',
  'identity-unclear': 'Profile-name match unclear',
  'no-handle': 'No handle in the original archive',
};

export default function FriendPage() {
  const { slug = '' } = useParams();
  const [friend, setFriend] = useState<Friend | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(''); setFriend(null);
    let restoreSeo = () => {};
    const oldTitle = document.title;
    loadFriends('', controller.signal)
      .then(friends => {
        const data = friends.find(item => item.slug === slug);
        if (!data) throw new Error('missing');
        setFriend(data); setLoading(false);
        restoreSeo = applyRouteSeo({ title: `${data.name} · Saare Yaar`, description: `${data.name}: ${data.role}. ${data.bio}`, image: '/media/memories/class-ka-full-frame.webp', imageAlt: 'School friends together in a classroom group photo.', url: `/friends/${data.slug}/`, type: 'article' });
      })
      .catch(cause => {
        if (cause.name === 'AbortError') return;
        setError(cause.message === 'missing' ? 'Is naam ka dost archive mein nahi mila.' : 'Static profile data load nahi ho paaya.');
        setLoading(false);
      });
    return () => { controller.abort(); restoreSeo(); document.title = oldTitle; };
  }, [slug]);

  if (loading) return <main id="main" className="friend-profile-loading"><span>APNI GANG KE PAGE KHOL RAHA HOON…</span></main>;
  if (error || !friend) return <main id="main" className="friend-profile-error"><p>{error || 'Yeh page abhi available nahi.'}</p><Link to="/#friends">Saare yaaron ke paas wapas ↗</Link></main>;

  return <main id="main" className="friend-profile-page">
    <section className="friend-profile-hero">
      <div className="friend-profile-orbit" aria-hidden="true"><span>{friend.name.slice(0, 1).toUpperCase()}</span></div>
      <div className="friend-profile-hero-inner">
        <Link className="friend-breadcrumb" to="/#friends" onClick={() => playSfx('flip')}>← APNI GANG / FRIEND FILE</Link>
        <p className="friend-profile-kicker">SAARE YAAR ARCHIVE · EK DOST KA SCENE</p>
        <h1><span data-scramble>{friend.name}</span><em>.</em></h1>
        <p className="friend-profile-role">{friend.role}</p>
        <p className="friend-profile-deck">Har yaar ka apna ek corner. Yeh page purani tribute aur sirf utni public profile info rakhta hai jitni responsibly verify ho saki—baaki hum guess nahi karte.</p>
        <div className="friend-profile-chips"><span>ONE OF 30</span><span>ORIGINAL FRIEND TRIBUTE</span><span>NO LOGIN · NO TRACKING PROFILE</span></div>
      </div>
      <span className="friend-file-number">FILE / {friend.slug.toUpperCase()}</span>
    </section>

    <Suspense fallback={<div className="friend-godswood-loading">Godswood grow ho raha hai…</div>}>
      <FriendGodswood friendName={friend.name} />
    </Suspense>

    <section className="friend-profile-body">
      <div className="section-label"><span>FRIEND FILE / {friend.name.toUpperCase()}</span><span>OLD SCHOOL PAGE → PRESENT-DAY PUBLIC BIO CHECK</span></div>
      <div className="friend-profile-grid">
        <article className="friend-tribute-card">
          <span className="friend-note-index">01 · PURANI TRIBUTE</span>
          <h2>Gang ki nazar se.</h2>
          <p className="friend-original-line">“{friend.originalTribute}”</p>
          <p className="friend-memory-copy">{friend.bio}</p>
          <p className="friend-source-note">{friend.sourceNote || 'Yeh one-line memory pehle wale friendship archive se aayi thi.'}</p>
        </article>
        <article className="friend-instagram-card">
          <span className="friend-note-index">02 · PUBLIC PROFILE CHECK</span>
          <div className={`profile-status-chip status-${friend.profileStatus}`}><i aria-hidden="true" />{labels[friend.profileStatus]}</div>
          <h2>Instagram par<br /><em>jo verify hua.</em></h2>
          <p className="friend-profile-summary">{friend.profileSummary || 'Profile se koi detail confirm nahi hui.'}</p>
          {friend.instagram ? <div className="friend-profile-linkbox">
            <div><span>HANDLE ON THE ORIGINAL PAGE</span><strong>{friend.instagram}</strong></div>
            {friend.instagramUrl && <a href={friend.instagramUrl} target="_blank" rel="noopener noreferrer" onClick={() => playSfx('tap')}>Profile kholo ↗</a>}
          </div> : <div className="friend-profile-linkbox no-handle"><span>Purane page par Instagram handle nahi diya gaya tha.</span></div>}
          <p className="friend-research-note">{friend.profileChecked ? `Public profile check: ${friend.profileChecked}. ` : ''}Profiles, names, and bios can change. Handle ka old page se aana identity ki independent guarantee nahi hai. Private posts, personal locations/dates, religion, contact details, ya sensitive bio content yahan copy nahi karte.</p>
        </article>
      </div>
      <div className="friend-profile-foot"><Link to="/#friends" onClick={() => playSfx('flip')}>← Gang list par laut</Link><span>AGAR KOI LINE CHANGE/REMOVE KARNI HO, FRIEND KI BAAT FINAL.</span></div>
    </section>
  </main>;
}
