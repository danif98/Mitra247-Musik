/**
 * YouTube to MP3: keyword search (newest first, loaded page by page), a preview, and a convert
 * queue. The queue runs one video at a time with a random 5-10 second pause between videos, so
 * the app never hammers YouTube. Each video: create job, follow its status, fetch the MP3 and
 * store it in the library (on the phone: yt-dlp runs inside the app).
 */
import {
  ApiError,
  parseYoutubeVideoId,
  simplifyTitle,
  type SongMeta,
  type YoutubeSearchResult,
} from '@musik/core';
import { idp } from './strings';
import type { Player } from '../player.svelte';
import type { ServerSettings } from './server.svelte';
import { native, nativeErrorCode, nativeFileUrl, readNativeFile } from '../native';
import { nativeP, type NativeDownload, type NativeQueueState } from './native-personal';
import { saveFolder } from './save-folder.svelte';

export type Phase = 'idle' | 'queued' | 'download' | 'convert' | 'saving' | 'done' | 'error';

type ErrorTexts = Record<string, string>;

/** Pause between two queued conversions. */
export const MIN_GAP_MS = 5000;
export const MAX_GAP_MS = 10000;

/** Random pause in [MIN_GAP_MS, MAX_GAP_MS], whole seconds. */
export function randomGapMs(rand: () => number = Math.random): number {
  const seconds = Math.round(MIN_GAP_MS / 1000 + rand() * ((MAX_GAP_MS - MIN_GAP_MS) / 1000));
  return Math.max(MIN_GAP_MS, Math.min(MAX_GAP_MS, seconds * 1000));
}

export function describeError(err: unknown): string {
  const texts = idp.youtube.errors as ErrorTexts;
  if (err instanceof ApiError) {
    if (err.code === 'job_failed') {
      return texts[err.details.jobError ?? 'failed'] ?? texts['failed']!;
    }
    return texts[err.code] ?? texts['server']!;
  }
  return texts['server']!;
}

/** Error text for a failure reported by the native plugin (it only sends a short code). */
export function describeNativeError(err: unknown): string {
  const texts = idp.youtube.errors as ErrorTexts;
  return texts[nativeErrorCode(err)] ?? texts['failed']!;
}

/** A search result with its shortened "Song - Artist" label. */
export interface FoundVideo extends YoutubeSearchResult {
  label: string;
}

export interface QueueItem {
  videoId: string;
  /** Shortened "Song - Artist" title (the video id until the real title is known). */
  title: string;
  status: 'waiting' | 'running' | 'done' | 'error';
  phase: Phase;
  error: string;
  song: SongMeta | null;
  /** Android: the MP3 copied to the chosen folder (and what happened to it). */
  savedUri: string;
  savedName: string;
  savedFolder: string;
  saveFailed: boolean;
  duration: number;
  /** Video ids already tried for this item (the original and any alternative uploads). */
  tried: string[];
}

/** True when the failure means this particular video cannot be downloaded (not a network or bot problem). */
function isUnavailable(err: unknown): boolean {
  if (err instanceof ApiError)
    return err.code === 'job_failed' && err.details.jobError === 'unavailable';
  if (err instanceof SaveError) return false;
  return nativeErrorCode(err) === 'unavailable';
}

/** Lowercase letters and digits only, for comparing song names. */
function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

const noop = (): void => undefined;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class YoutubeFlow {
  /** Manual URL field. */
  url = $state('');
  urlError = $state('');

  // Search by keyword (yt-dlp ytsearchdate: newest uploads first), loaded page by page.
  query = $state('');
  results = $state<FoundVideo[]>([]);
  searching = $state(false);
  loadingMore = $state(false);
  searched = $state(false);
  hasMore = $state(false);
  searchError = $state('');
  private searchSeq = 0;
  private searchedQuery = '';
  private offset = 0;

  /** Video shown in the preview player (YouTube embed), or ''. */
  previewId = $state('');
  previewTitle = $state('');

  queue = $state<QueueItem[]>([]);
  /** Seconds left of the pause before the next queued video starts (0 = not pausing). */
  waitSec = $state(0);
  private pumping = false;
  /** Replaced in tests to run without real waiting. */
  gap: () => number = () => randomGapMs();
  pause: (ms: number) => Promise<void> = sleep;

  /** True while a conversion is running or the queue still has waiting items. */
  get busy(): boolean {
    return this.queue.some((q) => q.status === 'running' || q.status === 'waiting');
  }

  itemFor(videoId: string): QueueItem | undefined {
    // An item that switched to another upload still answers to the id it was added with.
    return this.queue.find((q) => q.videoId === videoId || q.tried.includes(videoId));
  }

  // ---------- search ----------

  private async fetchPage(
    server: ServerSettings,
    q: string,
    offset: number,
  ): Promise<{ results: YoutubeSearchResult[]; hasMore: boolean }> {
    return native
      ? await nativeP!.ytSearch({ query: q, offset })
      : await server.client().search(q, offset);
  }

  private label(r: YoutubeSearchResult): FoundVideo {
    return { ...r, label: simplifyTitle(r.title, r.channel) };
  }

  /** New search from the first page. */
  async search(server: ServerSettings): Promise<void> {
    const q = this.query.trim();
    if (q === '' || this.searching) return;
    this.searchError = '';
    if (!native && !server.configured) {
      this.searchError = describeError(new ApiError('no_server', 'no server'));
      return;
    }
    const seq = ++this.searchSeq;
    this.searching = true;
    this.loadingMore = false;
    try {
      const page = await this.fetchPage(server, q, 0);
      if (seq !== this.searchSeq) return;
      this.results = page.results.map((r) => this.label(r));
      this.hasMore = page.hasMore;
      this.offset = 15;
      this.searchedQuery = q;
      this.searched = true;
    } catch (err) {
      if (seq !== this.searchSeq) return;
      this.results = [];
      this.hasMore = false;
      this.searched = false;
      this.searchError = native ? describeNativeError(err) : describeError(err);
    } finally {
      if (seq === this.searchSeq) this.searching = false;
    }
  }

  /** Next page of the current search (called by the scroll sentinel or the "more" button). */
  async loadMore(server: ServerSettings): Promise<void> {
    if (!this.searched || !this.hasMore || this.searching || this.loadingMore) return;
    const seq = this.searchSeq;
    const q = this.searchedQuery;
    this.loadingMore = true;
    this.searchError = '';
    try {
      const page = await this.fetchPage(server, q, this.offset);
      if (seq !== this.searchSeq) return;
      const known = new Set<string>(this.results.map((r) => r.videoId)); // eslint-disable-line svelte/prefer-svelte-reactivity
      this.results.push(
        ...page.results.filter((r) => !known.has(r.videoId)).map((r) => this.label(r)),
      );
      this.hasMore = page.hasMore;
      this.offset += 15;
    } catch (err) {
      if (seq !== this.searchSeq) return;
      // Keep what is shown; the "more" button stays so the user can retry.
      this.searchError = native ? describeNativeError(err) : describeError(err);
    } finally {
      if (seq === this.searchSeq) this.loadingMore = false;
    }
  }

  // ---------- preview ----------

  openPreview(r: FoundVideo, player: Player): void {
    player.pause();
    this.previewId = r.videoId;
    this.previewTitle = r.label;
  }

  closePreview(): void {
    this.previewId = '';
    this.previewTitle = '';
  }

  // ---------- queue ----------

  /** Add one video to the convert queue and start the queue if it is idle. */
  enqueue(
    videoId: string,
    title: string,
    server: ServerSettings,
    player: Player,
    length = 0,
  ): void {
    const existing = this.itemFor(videoId);
    if (existing && existing.status !== 'error') return;
    if (existing) this.queue = this.queue.filter((q) => q !== existing);
    this.queue.push({
      tried: [videoId],
      videoId,
      title: title || videoId,
      status: 'waiting',
      phase: 'queued',
      error: '',
      song: null,
      savedUri: '',
      savedName: '',
      savedFolder: '',
      saveFailed: false,
      duration: length,
    });
    if (native) void this.nativeAdd(videoId, player);
    else void this.pump(server, player);
  }

  /** Manual URL: validate it and put it in the queue. */
  addUrl(server: ServerSettings, player: Player): void {
    const videoId = parseYoutubeVideoId(this.url);
    if (!videoId) {
      this.urlError = describeError(new ApiError('invalid_url', 'invalid url'));
      return;
    }
    if (!native && !server.configured) {
      this.urlError = describeError(new ApiError('no_server', 'no server'));
      return;
    }
    this.urlError = '';
    const known = this.results.find((r) => r.videoId === videoId);
    this.enqueue(videoId, known?.label ?? videoId, server, player);
    this.url = '';
  }

  /** Remove a waiting or finished item (a running one cannot be removed). */
  remove(videoId: string): void {
    const item = this.itemFor(videoId);
    if (item && item.status !== 'running') {
      this.queue = this.queue.filter((q) => q !== item);
      if (native) void nativeP?.ytQueueRemove({ videoId: item.tried[0] ?? videoId }).catch(noop);
    }
  }

  clearFinished(): void {
    this.queue = this.queue.filter((q) => q.status === 'waiting' || q.status === 'running');
    if (native) void nativeP?.ytQueueClear().catch(noop);
  }

  /** One video at a time; after each one a random 5-10 s pause while more are waiting. */
  private async pump(server: ServerSettings, player: Player): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      let first = true;
      for (;;) {
        const next = this.queue.find((q) => q.status === 'waiting');
        if (!next) break;
        if (!first) await this.countdown(this.gap());
        // The item may have been removed during the pause.
        if (!this.queue.includes(next)) continue;
        first = false;
        next.status = 'running';
        await this.run(next, server, player);
      }
    } finally {
      this.pumping = false;
      this.waitSec = 0;
    }
  }

  private async countdown(ms: number): Promise<void> {
    // Nothing to wait for when every waiting item was removed.
    if (!this.queue.some((q) => q.status === 'waiting')) return;
    // Screen off: the browser slows chained one-second timers to about one tick per minute, which
    // turned a 5-10 s pause into minutes. One single timer for the whole pause is not slowed that way.
    if (typeof document !== 'undefined' && document.hidden) {
      this.waitSec = Math.ceil(ms / 1000);
      await this.pause(ms);
      this.waitSec = 0;
      return;
    }
    let left = Math.ceil(ms / 1000);
    while (left > 0) {
      this.waitSec = left;
      await this.pause(Math.min(1000, ms));
      left--;
    }
    this.waitSec = 0;
  }

  /** Server mode (browser): one video through a server job. The phone uses the native queue. */
  private async run(item: QueueItem, server: ServerSettings, player: Player): Promise<void> {
    item.phase = 'queued';
    try {
      await this.runServer(item, server, player);
      item.status = 'done';
      item.phase = 'done';
    } catch (err) {
      // Private, removed, restricted or region-blocked: look for another upload of the same song.
      if (isUnavailable(err) && (await this.useAlternative(item, server))) {
        return this.run(item, server, player);
      }
      item.error =
        err instanceof ApiError
          ? describeError(err)
          : err instanceof SaveError
            ? idp.youtube.errors.save
            : describeNativeError(err);
      item.status = 'error';
      item.phase = 'error';
    }
  }

  /**
   * The video cannot be downloaded: search again with the "Song - Artist" label and switch the item
   * to the first other upload that has the same song name and about the same length. At most two
   * switches per item. Returns false when nothing suitable is found.
   */
  private async useAlternative(item: QueueItem, server: ServerSettings): Promise<boolean> {
    if (item.tried.length >= 3 || item.title === item.videoId) return false;
    if (!item.tried.includes(item.videoId)) item.tried.push(item.videoId);
    const song = normalizeName(item.title.split(' - ')[0] ?? item.title);
    if (song === '') return false;
    try {
      const page = await this.fetchPage(server, item.title, 0);
      const taken = new Set<string>(this.queue.filter((q) => q !== item).map((q) => q.videoId)); // eslint-disable-line svelte/prefer-svelte-reactivity
      const pick = page.results.find(
        (r) =>
          !item.tried.includes(r.videoId) &&
          !taken.has(r.videoId) &&
          normalizeName(simplifyTitle(r.title, r.channel)).includes(song) &&
          (item.duration <= 0 || Math.abs(r.duration - item.duration) <= item.duration * 0.2),
      );
      if (!pick) return false;
      item.tried.push(pick.videoId);
      item.videoId = pick.videoId;
      item.error = '';
      return true;
    } catch {
      return false;
    }
  }

  private async runServer(item: QueueItem, server: ServerSettings, player: Player): Promise<void> {
    if (!server.configured) throw new ApiError('no_server', 'no server');
    const api = server.client();
    const created = await api.createJob(`https://www.youtube.com/watch?v=${item.videoId}`);
    const done = await api.waitForJob(created.id, (job) => {
      if (job.status === 'running') item.phase = job.stage === 'convert' ? 'convert' : 'download';
      else if (job.status === 'queued') item.phase = 'queued';
    });
    item.phase = 'saving';
    const link = done.downloadUrl;
    if (!link) throw new ApiError('not_found', 'no link');
    const blob = await api.download(link);
    if (item.title === item.videoId) item.title = simplifyTitle(done.title ?? done.videoId);
    await this.store(item, blob, player);
  }

  // ---------- phone: the queue runs inside the app ----------
  //
  // With the screen off the WebView is hidden and Android stops its timers and callbacks, so a
  // queue driven from here stalled after a few videos. The Android plugin runs the queue (one video
  // at a time, 5-10 s pause); this class adds items and mirrors the state it reports. Saving a
  // copy in the Library needs the page, so that part waits until the page is visible again.

  private nativeSynced = false;
  /** Videos whose finished file is being (or has been) handled here. */
  private readonly finalizing = new Set<string>(); // eslint-disable-line svelte/prefer-svelte-reactivity

  private startNativeSync(player: Player): void {
    if (this.nativeSynced || !nativeP) return;
    this.nativeSynced = true;
    const plugin = nativeP;
    void plugin.addListener('ytQueue', (s) => this.applyNative(s, player));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      void plugin
        .ytQueueState()
        .then((s) => this.applyNative(s, player))
        .catch(noop);
    });
  }

  private async nativeAdd(videoId: string, player: Player): Promise<void> {
    const item = this.queue.find((q) => q.tried[0] === videoId);
    if (!item || !nativeP) return;
    this.startNativeSync(player);
    try {
      this.finalizing.delete(videoId);
      this.applyNative(
        await nativeP.ytQueueAdd({
          videoId,
          title: item.title,
          ...(item.duration > 0 ? { duration: item.duration } : {}),
        }),
        player,
      );
    } catch (err) {
      item.error = describeNativeError(err);
      item.status = 'error';
      item.phase = 'error';
    }
  }

  /** Copy the state reported by the plugin into the queue shown on screen. */
  private applyNative(state: NativeQueueState, player: Player): void {
    const texts = idp.youtube.errors as ErrorTexts;
    for (const n of state.items) {
      if (this.finalizing.has(n.origId)) continue;
      let item = this.queue.find((q) => q.tried[0] === n.origId);
      if (!item) {
        // Known to the plugin only (the page was reloaded): show it too.
        this.queue.push({
          tried: [n.origId],
          videoId: n.videoId,
          title: n.title,
          status: 'waiting',
          phase: 'queued',
          error: '',
          song: null,
          savedUri: '',
          savedName: '',
          savedFolder: '',
          saveFailed: false,
          duration: 0,
        });
        item = this.queue[this.queue.length - 1]!;
      }
      item.videoId = n.videoId;
      if (!item.tried.includes(n.videoId)) item.tried.push(n.videoId);
      if (n.status === 'waiting') {
        item.status = 'waiting';
        item.phase = 'queued';
      } else if (n.status === 'running') {
        item.status = 'running';
        item.phase = n.phase === 'download' || n.phase === 'convert' ? n.phase : 'queued';
      } else if (n.status === 'error') {
        item.status = 'error';
        item.phase = 'error';
        item.error = texts[n.error] ?? texts['failed']!;
      } else if (n.result) {
        this.finalizing.add(n.origId);
        void this.finishNative(item, n.result, player);
      }
    }
  }

  /** A file is ready: remember where it was saved and, when wanted, add it to the Library. */
  private async finishNative(item: QueueItem, done: NativeDownload, player: Player): Promise<void> {
    item.status = 'running';
    item.phase = 'saving';
    try {
      if (item.title === item.tried[0]) item.title = simplifyTitle(done.title);
      item.saveFailed = done.saveError === true;
      if (done.savedUri) {
        item.savedUri = done.savedUri;
        item.savedName = done.savedName ?? '';
        item.savedFolder = done.savedFolder ?? '';
        item.duration = done.duration;
      }
      // The Library copy is kept when asked for, and always when nothing was saved in the folder.
      if (saveFolder.keepInLibrary || !done.savedUri) {
        const res = await fetch(nativeFileUrl(done.path));
        if (!res.ok) throw new ApiError('server', 'read failed');
        await this.store(item, await res.blob(), player);
      }
      item.status = 'done';
      item.phase = 'done';
    } catch (err) {
      item.error =
        err instanceof SaveError
          ? idp.youtube.errors.save
          : err instanceof ApiError
            ? describeError(err)
            : describeNativeError(err);
      item.status = 'error';
      item.phase = 'error';
    } finally {
      void nativeP?.ytCleanup({ videoId: done.videoId }).catch(noop);
    }
  }

  private async store(item: QueueItem, blob: Blob, player: Player): Promise<void> {
    const name = `${item.title.replace(/[\\/:*?"<>|]+/g, '_')}.mp3`;
    let song: SongMeta;
    try {
      song = await player.store.add(new File([blob], name, { type: 'audio/mpeg' }), 'youtube');
    } catch {
      throw new SaveError();
    }
    await player.refresh();
    item.song = song;
    item.title = song.title;
  }

  /** Open a finished item in the player. Returns false when there is nothing to play. */
  async play(item: QueueItem, player: Player): Promise<boolean> {
    if (item.song) {
      await player.select(item.song);
      return true;
    }
    if (!item.savedUri) return false;
    const uri = item.savedUri;
    const fileName = item.savedName || `${item.title}.mp3`;
    return player.playLazy(
      [
        {
          uri,
          title: item.title,
          fileName,
          size: 0,
          duration: item.duration,
          mime: 'audio/mpeg',
          open: () => readNativeFile(uri, fileName, 'audio/mpeg'),
        },
      ],
      0,
      item.savedFolder,
    );
  }
}

/** The MP3 was downloaded but the library refused it. */
class SaveError extends Error {}
