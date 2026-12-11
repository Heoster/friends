export type Memory = {
  id: string;
  index: number;
  title: string;
  caption: string;
  alt: string;
  collection: string;
  sourceLabel: string;
  sourceUrl: string;
  image: string;
  tags: string[];
  width: number;
  height: number;
  hearts: number;
};

export type Friend = {
  slug: string;
  name: string;
  role: string;
  originalTribute: string;
  bio: string;
  instagram: string | null;
  instagramUrl: string | null;
  sourceNote: string;
  profileStatus: 'public-bio' | 'public-limited' | 'private' | 'unverified' | 'identity-unclear' | 'no-handle';
  profileSummary: string;
  profileChecked: string;
};

