/** Pure helpers for playlists (no browser APIs, unit-tested). A playlist only lists library song ids. */
import type { SongMeta } from './meta';

export interface Playlist {
  id: string;
  name: string;
  /** Library song ids, in play order. */
  songIds: string[];
  createdAt: number;
  updatedAt: number;
}

export function newPlaylist(name: string, id: string, now = Date.now()): Playlist {
  return { id, name: name.trim() || 'Playlist', songIds: [], createdAt: now, updatedAt: now };
}

/** Add ids that are not in the list yet (order kept). Returns the same object when nothing changed. */
export function withSongs(pl: Playlist, ids: string[], now = Date.now()): Playlist {
  const have = new Set(pl.songIds);
  const add = ids.filter((x, i) => !have.has(x) && ids.indexOf(x) === i);
  if (add.length === 0) return pl;
  return { ...pl, songIds: [...pl.songIds, ...add], updatedAt: now };
}

/** Remove one song id from the list only (the song file is not touched). */
export function withoutSong(pl: Playlist, songId: string, now = Date.now()): Playlist {
  if (!pl.songIds.includes(songId)) return pl;
  return { ...pl, songIds: pl.songIds.filter((x) => x !== songId), updatedAt: now };
}

/** Move a song one place up (-1) or down (1). */
export function movedSong(pl: Playlist, songId: string, delta: -1 | 1, now = Date.now()): Playlist {
  const from = pl.songIds.indexOf(songId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= pl.songIds.length) return pl;
  const songIds = [...pl.songIds];
  [songIds[from], songIds[to]] = [songIds[to]!, songIds[from]!];
  return { ...pl, songIds, updatedAt: now };
}

/** Songs of a playlist in its order; ids of songs that no longer exist are skipped. */
export function playlistSongs(pl: Playlist, songs: SongMeta[]): SongMeta[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const out: SongMeta[] = [];
  for (const sid of pl.songIds) {
    const s = byId.get(sid);
    if (s) out.push(s);
  }
  return out;
}

/** Accept only well-formed rows from storage. */
export function normalizePlaylist(raw: unknown): Playlist | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Playlist>;
  if (typeof r.id !== 'string' || typeof r.name !== 'string') return null;
  const songIds = Array.isArray(r.songIds)
    ? r.songIds.filter((x): x is string => typeof x === 'string')
    : [];
  return {
    id: r.id,
    name: r.name,
    songIds,
    createdAt: typeof r.createdAt === 'number' ? r.createdAt : 0,
    updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
  };
}
