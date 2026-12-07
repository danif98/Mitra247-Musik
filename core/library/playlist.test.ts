import { describe, expect, it } from 'vitest';
import {
  movedSong,
  newPlaylist,
  normalizePlaylist,
  playlistSongs,
  withoutSong,
  withSongs,
} from './playlist';
import type { SongMeta } from './meta';

const song = (id: string) => ({ id, title: id }) as unknown as SongMeta;

describe('playlist helpers', () => {
  it('names an empty playlist', () => {
    expect(newPlaylist('  ', 'p1').name).toBe('Playlist');
    expect(newPlaylist(' Latihan ', 'p1').name).toBe('Latihan');
  });

  it('adds songs once, in order', () => {
    const pl = withSongs(newPlaylist('a', 'p'), ['1', '2', '1']);
    expect(pl.songIds).toEqual(['1', '2']);
    expect(withSongs(pl, ['2'])).toBe(pl);
    expect(withSongs(pl, ['3']).songIds).toEqual(['1', '2', '3']);
  });

  it('removes a song from the list only', () => {
    const pl = withSongs(newPlaylist('a', 'p'), ['1', '2']);
    expect(withoutSong(pl, '1').songIds).toEqual(['2']);
    expect(withoutSong(pl, 'x')).toBe(pl);
  });

  it('moves a song up and down within bounds', () => {
    const pl = withSongs(newPlaylist('a', 'p'), ['1', '2', '3']);
    expect(movedSong(pl, '2', -1).songIds).toEqual(['2', '1', '3']);
    expect(movedSong(pl, '2', 1).songIds).toEqual(['1', '3', '2']);
    expect(movedSong(pl, '1', -1)).toBe(pl);
    expect(movedSong(pl, '3', 1)).toBe(pl);
  });

  it('skips songs that are gone', () => {
    const pl = withSongs(newPlaylist('a', 'p'), ['1', '2', '3']);
    expect(playlistSongs(pl, [song('3'), song('1')]).map((s) => s.id)).toEqual(['1', '3']);
  });

  it('rejects bad stored rows', () => {
    expect(normalizePlaylist(null)).toBeNull();
    expect(normalizePlaylist({ id: 1 })).toBeNull();
    expect(normalizePlaylist({ id: 'a', name: 'b', songIds: ['x', 2] })?.songIds).toEqual(['x']);
  });
});
