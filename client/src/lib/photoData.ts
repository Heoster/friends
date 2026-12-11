import type { Memory } from '../types';

type LocalPhoto = Omit<Memory, 'sourceLabel' | 'image' | 'hearts'> & { label?: string; src: string };
type PhotoMetadata = { images: LocalPhoto[] };
const HEARTS_KEY = 'saare-hearts';

function readLocalHearts(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(HEARTS_KEY) || '[]') as string[]); }
  catch { return new Set(); }
}

/** Load and filter the shipped photo manifest; no server API or database is used. */
export async function loadPhotos(query = '', source = 'all', signal?: AbortSignal): Promise<Memory[]> {
  const response = await fetch('/photo-metadata.json', { signal });
  if (!response.ok) throw new Error('Static photo archive could not be loaded');
  const metadata = await response.json() as PhotoMetadata;
  const liked = readLocalHearts();
  const needle = query.trim().toLocaleLowerCase();
  return (metadata.images || []).map((photo, index): Memory => ({
    id: photo.id || `mem-${String(index + 1).padStart(3, '0')}`,
    index: photo.index || index + 1,
    title: photo.title,
    caption: photo.caption,
    alt: photo.alt,
    collection: photo.collection,
    sourceLabel: photo.label || '',
    sourceUrl: photo.sourceUrl,
    image: photo.src,
    tags: photo.tags || [],
    width: photo.width || 0,
    height: photo.height || 0,
    hearts: liked.has(photo.id) ? 1 : 0,
  })).filter(photo => (!source || source === 'all' || photo.collection.toLocaleLowerCase().includes(source.toLocaleLowerCase()))
    && (!needle || `${photo.title} ${photo.caption} ${photo.alt} ${photo.collection} ${photo.tags.join(' ')}`.toLocaleLowerCase().includes(needle)));
}
