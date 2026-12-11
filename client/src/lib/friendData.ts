import type { Friend } from '../types';

/** Friend profiles are a checked-in static asset; no API or database is needed. */
export async function loadFriends(query = '', signal?: AbortSignal): Promise<Friend[]> {
  const response = await fetch('/friends.json', { signal });
  if (!response.ok) throw new Error('Static friend archive could not be loaded');
  const friends = await response.json() as Friend[];
  const needle = query.trim().toLocaleLowerCase();
  return friends.filter(friend => !needle || `${friend.name} ${friend.role} ${friend.bio}`.toLocaleLowerCase().includes(needle));
}
