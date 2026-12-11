import { lazy, Suspense, useEffect, useState } from 'react';
import type { Friend } from '../types';

type Props = { friends: Friend[] };
const InteractiveFriendTree = lazy(() => import('./FriendTreeDesktop'));
const mobileQuery = '(max-width: 700px), (pointer: coarse)';

export default function FriendTree({ friends }: Props) {
  const [compact, setCompact] = useState(() => typeof window !== 'undefined' && window.matchMedia(mobileQuery).matches);
  useEffect(() => {
    const query = window.matchMedia(mobileQuery);
    const update = () => setCompact(query.matches);
    update(); query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return <Suspense fallback={<div className="friend-tree-loading">Dosti ka 3D tree grow ho raha hai…</div>}>
    <InteractiveFriendTree friends={friends} quality={compact ? 'mobile' : 'full'}/>
  </Suspense>;
}
