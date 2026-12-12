<script lang="ts">
  import { id } from '@musik/ui';
  import {
    AUDIO_ACCEPT,
    formatBytes,
    formatDuration,
    isSupportedAudio,
    matchesQuery,
  } from '@musik/core';
  import type { Playlist, SongMeta } from '@musik/core';
  import Icon from '@musik/ui/components/Icon.svelte';
  import type { Player } from './player.svelte';
  import type { DeviceMusic } from './device.svelte';
  import DeviceMusicScreen from './DeviceMusicScreen.svelte';
  import PlaylistScreen from './PlaylistScreen.svelte';
  import SearchSort from './SearchSort.svelte';
  import Sheet from './Sheet.svelte';
  import { pushBack } from './back';
  import { native } from './native';
  import { personalSourceLabel } from '@personal';

  interface Props {
    player: Player;
    device: DeviceMusic;
    onplay: () => void;
  }
  let { player, device, onplay }: Props = $props();
  let view = $state<'library' | 'playlist' | 'device'>('library');
  const pt = id.playlist;
  /** Song waiting for a playlist choice (the "+" button of a row). */
  let toAdd = $state<SongMeta | null>(null);
  const t = id.library;

  let query = $state('');
  let message = $state('');
  let busy = $state(false);

  // Default = newest first, the order the list always had.
  let sortKey = $state<'name' | 'date' | 'size'>('date');
  let sortDir = $state<'asc' | 'desc'>('desc');

  const visible = $derived.by(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const byName = (a: SongMeta, b: SongMeta) =>
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true });
    return player.songs
      .filter((s) => matchesQuery(s, query))
      .sort((a, b) => {
        const d =
          sortKey === 'name'
            ? byName(a, b)
            : sortKey === 'size'
              ? a.size - b.size
              : a.addedAt - b.addedAt;
        return d !== 0 ? d * dir : byName(a, b);
      });
  });

  async function onFiles(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const all = Array.from(input.files ?? []);
    input.value = '';
    const files = all.filter(isSupportedAudio);
    const skipped = all.length - files.length;
    if (files.length === 0) {
      message = t.unsupported;
      return;
    }
    busy = true;
    message = `${t.adding} ${files.length}…`;
    const { added, rejected } = await player.addFiles(files);
    busy = false;
    message = `${added} ${t.added}${skipped + rejected ? `, ${skipped + rejected} ${t.unsupported.toLowerCase()}` : ''}`;
  }

  async function onOpenPlay(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(isSupportedAudio);
    input.value = '';
    if (files.length === 0) {
      message = t.unsupported;
      return;
    }
    await player.playFiles(files);
    onplay();
  }

  async function open(song: SongMeta) {
    await player.select(song);
    onplay();
  }

  async function rename(song: SongMeta) {
    const name = prompt(t.renamePrompt, song.title);
    if (name !== null) await player.rename(song, name);
  }

  /** Song waiting for the delete choice. */
  let removing = $state<SongMeta | null>(null);

  // Back from Playlist / Musik di HP returns to the Library list.
  $effect(() => {
    if (view === 'library') return;
    return pushBack(() => {
      view = 'library';
    });
  });

  async function removeFile(song: SongMeta) {
    removing = null;
    await player.remove(song);
  }

  async function removeFromList(pl: Playlist, song: SongMeta) {
    removing = null;
    await player.removeFromPlaylist(pl, song);
  }

  async function addToNew(song: SongMeta) {
    await player.createPlaylist(`${pt.defaultName} ${player.playlists.length + 1}`, [song.id]);
    toAdd = null;
  }
</script>

<section class="screen">
  <h1>{t.title}</h1>

  <div class="views" class:three={native} role="group" aria-label={t.title}>
    <button
      type="button"
      id="view-library"
      aria-pressed={view === 'library'}
      onclick={() => (view = 'library')}>{t.title}</button
    >
    <button
      type="button"
      id="view-playlist"
      aria-pressed={view === 'playlist'}
      onclick={() => (view = 'playlist')}>{pt.tab}</button
    >
    {#if native}
      <button
        type="button"
        id="view-device"
        aria-pressed={view === 'device'}
        onclick={() => (view = 'device')}>{id.device.tab}</button
      >
    {/if}
  </div>

  {#if native && view === 'device'}
    <DeviceMusicScreen {player} {device} {onplay} />
  {:else if view === 'playlist'}
    <PlaylistScreen {player} {onplay} />
  {:else if !player.storageOk}
    <p class="error">{t.storageUnsupported}</p>
  {:else}
    <div class="bar">
      <label class="btn primary file">
        {t.add}
        <input
          type="file"
          id="add-files"
          accept={AUDIO_ACCEPT}
          multiple
          onchange={onFiles}
          disabled={busy}
        />
      </label>
      <label class="btn file">
        <Icon name="folder" size={20} />
        {t.openPlay}
        <input type="file" id="open-play" accept={AUDIO_ACCEPT} multiple onchange={onOpenPlay} />
      </label>
    </div>
    <SearchSort idBase="lib" placeholder={t.search} bind:query bind:sortKey bind:sortDir />
    <p class="muted" id="lib-message" role="status">{message}</p>

    {#if player.songs.length === 0}
      <div class="empty">
        <p>{t.empty}</p>
        <p class="muted">{t.emptyHint}</p>
      </div>
    {:else if visible.length === 0}
      <p class="muted">{t.noResult}</p>
    {:else}
      <ul id="song-list">
        {#each visible as song (song.id)}
          <li class:current={player.current?.id === song.id}>
            <button type="button" class="open" onclick={() => open(song)}>
              <span class="name">{song.title}</span>
              <span class="meta">
                {formatDuration(song.duration)} · {formatBytes(song.size)} · {personalSourceLabel(
                  song.source,
                ) ?? (song.source === 'web' ? (song.credit?.license ?? t.fromWeb) : t.local)}
                {#if player.current?.id === song.id}· {t.now}{/if}
              </span>
            </button>
            <button
              type="button"
              class="addpl"
              aria-label="{pt.addTo}: {song.title}"
              onclick={() => (toAdd = song)}>＋</button
            >
            <button type="button" aria-label="{t.rename}: {song.title}" onclick={() => rename(song)}
              >✎</button
            >
            <button
              type="button"
              aria-label="{t.remove}: {song.title}"
              onclick={() => (removing = song)}>🗑</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

{#if removing}
  {@const song = removing}
  <Sheet title="{t.removeTitle}: {song.title}" onclose={() => (removing = null)}>
    {#each player.playlists.filter((p) => p.songIds.includes(song.id)) as pl (pl.id)}
      <button type="button" class="choice" onclick={() => removeFromList(pl, song)}>
        <strong>{pt.removeList}: {pl.name}</strong>
        <small>{pt.removeListHint}</small>
      </button>
    {/each}
    <button type="button" class="choice danger" id="remove-file" onclick={() => removeFile(song)}>
      <strong>{pt.removeBoth}</strong>
      <small>{pt.removeBothHint}</small>
    </button>
    {#snippet footer()}
      <button type="button" onclick={() => (removing = null)}>{t.cancel}</button>
    {/snippet}
  </Sheet>
{/if}

{#if toAdd}
  {@const song = toAdd}
  <Sheet title="{pt.addToTitle}: {song.title}" onclose={() => (toAdd = null)}>
    {#each player.playlists as pl (pl.id)}
      {@const has = pl.songIds.includes(song.id)}
      <button
        type="button"
        class="plpick"
        disabled={has}
        onclick={async () => {
          await player.addToPlaylist(pl, [song.id]);
          toAdd = null;
        }}
      >
        <span>{pl.name}</span>
        {#if has}<small>{pt.inPlaylist}</small>{/if}
      </button>
    {/each}
    {#snippet footer()}
      <button type="button" class="primary" onclick={() => addToNew(song)}>＋ {pt.new}</button>
      <button type="button" onclick={() => (toAdd = null)}>{t.cancel}</button>
    {/snippet}
  </Sheet>
{/if}

<style>
  .screen {
    display: grid;
    gap: 12px;
  }
  h1 {
    margin: 0;
    font-size: 1.3rem;
  }
  p {
    margin: 0;
  }
  .muted {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .error {
    color: var(--bad);
  }
  .views {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .views.three {
    grid-template-columns: repeat(3, 1fr);
  }
  .choice {
    display: grid;
    gap: 2px;
    justify-items: start;
    text-align: left;
    padding: 10px 14px;
  }
  .choice small {
    color: var(--muted);
  }
  .choice.danger {
    color: var(--bad);
  }
  .plpick {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    text-align: left;
  }
  .plpick small {
    color: var(--muted);
  }
  .bar {
    display: grid;
    gap: 8px;
  }
  .file {
    gap: 8px;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .empty {
    padding: 32px 0;
    text-align: center;
    display: grid;
    gap: 6px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }
  li {
    display: grid;
    grid-template-columns: 1fr var(--tap) var(--tap) var(--tap);
    gap: 6px;
    background: var(--panel);
    border-radius: var(--radius);
    padding: 4px;
  }
  li.current {
    outline: 2px solid var(--accent);
  }
  .open {
    display: grid;
    text-align: left;
    background: transparent;
    padding: 6px 10px;
  }
  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .meta {
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
