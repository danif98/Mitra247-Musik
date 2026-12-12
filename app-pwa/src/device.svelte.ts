/** Music already on the phone (Android MediaStore), played without copying it into the library. */
import { listFolder, matchesQuery, normalizeFolder, parentFolder } from '@musik/core';
import { id } from '@musik/ui';
import {
  native,
  nativeErrorCode,
  readNativeFile,
  type NativeSong,
  type NativeVolume,
} from './native';
import type { LazyTrack, Player } from './player.svelte';

export class DeviceMusic {
  songs = $state<NativeSong[]>([]);
  volumes = $state<NativeVolume[]>([]);
  /** Folder browser: view mode and the place in the tree (volume null = storage chooser). */
  mode = $state<'folders' | 'all'>('folders');
  volume = $state<string | null>(null);
  path = $state('');
  loaded = $state(false);
  /** Entries Android still lists although the file is gone (hidden from the list). */
  hidden = $state(0);
  loading = $state(false);
  opening = $state('');
  error = $state('');
  query = $state('');
  /** Sort of the songs (and of the folders when sorting by name). */
  sortKey = $state<'name' | 'date' | 'size'>('name');
  sortDir = $state<'asc' | 'desc'>('asc');

  private matching(list: NativeSong[]): NativeSong[] {
    const q = this.query.trim();
    if (!q) return list;
    return list.filter((s) =>
      matchesQuery({ title: s.title, fileName: `${s.artist} ${s.album} ${s.name}` }, q),
    );
  }

  /** Sorted copy by the chosen key; ties fall back to the name. */
  private sorted(list: NativeSong[]): NativeSong[] {
    const dir = this.sortDir === 'asc' ? 1 : -1;
    const name = (a: NativeSong, b: NativeSong) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
    const key = this.sortKey;
    return [...list].sort((a, b) => {
      const d =
        key === 'name'
          ? name(a, b)
          : key === 'size'
            ? a.size - b.size
            : (a.dateModified ?? 0) - (b.dateModified ?? 0);
      return d !== 0 ? d * dir : name(a, b);
    });
  }

  get visible(): NativeSong[] {
    return this.sorted(this.matching(this.songs));
  }

  /** Folder view: subfolders sorted by name (direction follows the sort), songs by the chosen key. */
  get browse() {
    const l = this.listing;
    const dir = this.sortKey === 'name' && this.sortDir === 'desc' ? -1 : 1;
    const q = this.query.trim();
    if (!q) {
      const folders = dir < 0 ? [...l.folders].reverse() : l.folders;
      return { ...l, folders, songs: this.sorted(l.songs) };
    }
    // Searching: look in this folder and everything below it.
    const here = normalizeFolder(this.path);
    const prefix = here === '' ? '' : here + '/';
    const inside = this.songs.filter((s) => {
      if (this.volume !== null && s.volume !== this.volume) return false;
      const f = normalizeFolder(s.folder);
      return prefix === '' || f === here || f.startsWith(prefix);
    });
    return { ...l, folders: [], volumes: [], songs: this.sorted(this.matching(inside)) };
  }

  /** Readable name of a storage volume. */
  volumeLabel(volumeId: string): string {
    const v = this.volumes.find((x) => x.id === volumeId);
    if (v) return v.label;
    return volumeId === 'external_primary'
      ? id.device.internal
      : `${id.device.external} (${volumeId})`;
  }

  get listing() {
    return listFolder(this.songs, this.volume, this.path);
  }

  /** Breadcrumb segments of the current place, each with the path that opens it. */
  get crumbs(): { name: string; path: string }[] {
    const parts = this.path.split('/').filter(Boolean);
    return parts.map((name, i) => ({ name, path: parts.slice(0, i + 1).join('/') }));
  }

  openVolume(volume: string): void {
    this.volume = volume;
    this.path = '';
  }

  openFolder(path: string): void {
    this.path = path;
  }

  /** One level up; from a volume root back to the storage chooser. */
  up(): void {
    if (this.volume === null) return;
    if (this.path === '') this.volume = null;
    else this.path = parentFolder(this.path);
  }

  /** After a refresh: leave a folder (or storage) that has no songs any more. */
  private fixPlace(): void {
    for (let i = 0; i < 32 && this.volume !== null; i++) {
      const l = listFolder(this.songs, this.volume, this.path);
      if (
        this.path === ''
          ? this.songs.some((s) => s.volume === this.volume)
          : l.folders.length + l.songs.length > 0
      ) {
        return;
      }
      this.up();
    }
  }

  /** Ask for the audio permission if needed, then read the list (also used to refresh it). */
  async load(): Promise<void> {
    if (!native || this.loading) return;
    this.loading = true;
    this.error = '';
    try {
      const perm = await native.requestAudioPermission();
      if (!perm.granted) {
        this.error = id.device.permissionDenied;
        return;
      }
      const list = await native.listAudio();
      this.songs = list.songs;
      this.volumes = list.volumes ?? [];
      this.hidden = list.hidden ?? 0;
      // A single storage with music: skip the chooser.
      const first = list.songs[0]?.volume;
      if (
        this.volume === null &&
        first !== undefined &&
        list.songs.every((x) => x.volume === first)
      ) {
        this.volume = first;
      }
      this.fixPlace();
      this.loaded = true;
    } catch (err) {
      this.error =
        nativeErrorCode(err) === 'permission' ? id.device.permissionDenied : id.device.failed;
    } finally {
      this.loading = false;
    }
  }

  /** Where the queue comes from, shown above the list in the Play screen. */
  private originLabel(): string {
    const base = id.device.tab;
    const q = this.query.trim();
    if (this.mode === 'all') {
      return q ? `${base} · "${q}"` : `${base} · ${id.device.modeAll}`;
    }
    const where =
      this.volume === null
        ? base
        : `${base} · ${this.volumeLabel(this.volume)}${this.path ? ' / ' + this.path : ''}`;
    return q ? `${where} · "${q}"` : where;
  }

  /** Songs shown right now: the folder being browsed (or its search result), or the full list. */
  get shown(): NativeSong[] {
    return this.mode === 'all' ? this.visible : this.browse.songs;
  }

  /**
   * Play the tapped song and queue everything shown with it, so next/previous follow the folder
   * (or the search result). Files are read from MediaStore only when their turn comes.
   */
  async play(song: NativeSong, player: Player): Promise<boolean> {
    if (this.opening) return false;
    this.opening = song.id;
    this.error = '';
    try {
      const list = this.shown;
      const start = Math.max(
        0,
        list.findIndex((s) => s.id === song.id),
      );
      return await player.playLazy(list.map(toTrack), start, this.originLabel());
    } catch {
      this.error = id.device.openFailed;
      void this.load();
      return false;
    } finally {
      this.opening = '';
    }
  }
}

/** A MediaStore song as a track that is read when its turn comes. */
function toTrack(song: NativeSong): LazyTrack {
  const fileName = song.name || `${song.title}.mp3`;
  return {
    uri: song.uri,
    artist: song.artist,
    title: song.title,
    fileName,
    size: song.size,
    duration: song.durationMs / 1000,
    mime: song.mime,
    open: () => readNativeFile(song.uri, fileName, song.mime),
  };
}
