<script lang="ts">
  import { formatDuration, playlistSongs } from '@musik/core';
  import type { Playlist, SongMeta } from '@musik/core';
  import { id } from '@musik/ui';
  import type { Player } from './player.svelte';
  import Sheet from './Sheet.svelte';

  interface Props {
    player: Player;
    onplay: () => void;
  }
  let { player, onplay }: Props = $props();
  const t = id.playlist;
  const lib = id.library;

  let openId = $state<string | null>(null);
  let adding = $state(false);
  let picked = $state<string[]>([]);
  let removing = $state<SongMeta | null>(null);

  const open = $derived(player.playlists.find((p) => p.id === openId) ?? null);
  const items = $derived(open ? playlistSongs(open, player.songs) : []);

  async function create() {
    const name = prompt(t.namePrompt, '');
    if (name === null) return;
    const pl = await player.createPlaylist(name);
    openId = pl.id;
  }

  async function rename(pl: Playlist) {
    const name = prompt(t.namePrompt, pl.name);
    if (name !== null) await player.renamePlaylist(pl, name);
  }

  async function dropPlaylist(pl: Playlist) {
    if (!confirm(t.deletePlaylistConfirm)) return;
    openId = null;
    await player.deletePlaylist(pl);
  }

  async function play(pl: Playlist, song: SongMeta) {
    await player.selectFromPlaylist(pl, song);
    onplay();
  }

  async function playAll(pl: Playlist, shuffle: boolean) {
    const first = items[0];
    if (!first) return;
    if (player.shuffle !== shuffle) player.toggleShuffle();
    await player.selectFromPlaylist(pl, first);
    onplay();
  }

  function startAdd() {
    picked = [];
    adding = true;
  }

  function toggle(songId: string) {
    picked = picked.includes(songId) ? picked.filter((x) => x !== songId) : [...picked, songId];
  }

  async function finishAdd() {
    if (open && picked.length) await player.addToPlaylist(open, picked);
    adding = false;
  }

  async function removeListOnly(pl: Playlist, song: SongMeta) {
    removing = null;
    await player.removeFromPlaylist(pl, song);
  }

  async function removeWithFile(song: SongMeta) {
    removing = null;
    await player.remove(song);
  }
</script>

{#if !open}
  <div class="wrap">
    <button type="button" class="primary" id="playlist-new" onclick={create}>＋ {t.new}</button>
    {#if player.playlists.length === 0}
      <div class="empty">
        <p>{t.empty}</p>
        <p class="muted">{t.emptyHint}</p>
      </div>
    {:else}
      <ul id="playlist-list">
        {#each player.playlists as pl (pl.id)}
          <li>
            <button type="button" class="open" onclick={() => (openId = pl.id)}>
              <span class="name">{pl.name}</span>
              <span class="meta">{playlistSongs(pl, player.songs).length} {t.songs}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{:else}
  <div class="wrap">
    <div class="head">
      <button type="button" class="back" aria-label={t.back} onclick={() => (openId = null)}
        >←</button
      >
      <h2>{open.name}</h2>
    </div>
    <div class="actions">
      <button
        type="button"
        class="primary"
        id="playlist-play"
        disabled={items.length === 0}
        onclick={() => playAll(open, false)}>▶ {t.playAll}</button
      >
      <button type="button" disabled={items.length === 0} onclick={() => playAll(open, true)}
        >{t.shuffle}</button
      >
      <button type="button" id="playlist-add-songs" onclick={startAdd}>＋ {t.addSongs}</button>
      <button type="button" onclick={() => rename(open)}>{t.rename}</button>
      <button type="button" class="danger" onclick={() => dropPlaylist(open)}
        >{t.deletePlaylist}</button
      >
    </div>

    {#if items.length === 0}
      <div class="empty">
        <p>{t.emptyList}</p>
        <p class="muted">{t.emptyListHint}</p>
      </div>
    {:else}
      <ul id="playlist-songs">
        {#each items as song, i (song.id)}
          <li class:current={player.current?.id === song.id}>
            <button type="button" class="open" onclick={() => play(open, song)}>
              <span class="name">{song.title}</span>
              <span class="meta">{formatDuration(song.duration)}</span>
            </button>
            <button
              type="button"
              aria-label="{t.moveUp}: {song.title}"
              disabled={i === 0}
              onclick={() => player.moveInPlaylist(open, song.id, -1)}>↑</button
            >
            <button
              type="button"
              aria-label="{t.moveDown}: {song.title}"
              disabled={i === items.length - 1}
              onclick={() => player.moveInPlaylist(open, song.id, 1)}>↓</button
            >
            <button
              type="button"
              class="rm"
              aria-label="{t.removeTitle}: {song.title}"
              onclick={() => (removing = song)}>🗑</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </div>

  {#if adding}
    <Sheet title={t.addSongsTitle} onclose={() => (adding = false)}>
      {#if player.songs.length === 0}
        <p class="muted">{t.noLibrary}</p>
      {:else}
        <ul class="pick">
          {#each player.songs as song (song.id)}
            {@const already = open.songIds.includes(song.id)}
            <li>
              <label class:dim={already}>
                <input
                  type="checkbox"
                  disabled={already}
                  checked={already || picked.includes(song.id)}
                  onchange={() => toggle(song.id)}
                />
                <span class="name">{song.title}</span>
                {#if already}<span class="meta">{t.inPlaylist}</span>{/if}
              </label>
            </li>
          {/each}
        </ul>
      {/if}
      {#snippet footer()}
        <button type="button" class="primary" id="playlist-add-done" onclick={finishAdd}
          >{picked.length ? `${t.addSave} (${picked.length})` : t.addDone}</button
        >
      {/snippet}
    </Sheet>
  {/if}

  {#if removing}
    {@const song = removing}
    <Sheet title="{t.removeTitle}: {song.title}" onclose={() => (removing = null)}>
      <button
        type="button"
        class="choice"
        id="remove-list-only"
        onclick={() => removeListOnly(open, song)}
      >
        <strong>{t.removeList}</strong>
        <small>{t.removeListHint}</small>
      </button>
      <button
        type="button"
        class="choice danger"
        id="remove-with-file"
        onclick={() => removeWithFile(song)}
      >
        <strong>{t.removeBoth}</strong>
        <small>{t.removeBothHint}</small>
      </button>
      <button type="button" onclick={() => (removing = null)}>{lib.cancel}</button>
    </Sheet>
  {/if}
{/if}

<style>
  .wrap {
    display: grid;
    gap: 12px;
  }
  p {
    margin: 0;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
    overflow-wrap: anywhere;
  }
  .muted {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .empty {
    padding: 28px 0;
    text-align: center;
    display: grid;
    gap: 6px;
  }
  .head {
    display: grid;
    grid-template-columns: var(--tap) 1fr;
    align-items: center;
    gap: 8px;
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 8px;
  }
  .danger {
    color: var(--bad);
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
    grid-template-columns: 1fr;
    gap: 6px;
    background: var(--panel);
    border-radius: var(--radius);
    padding: 4px;
  }
  #playlist-songs li {
    grid-template-columns: 1fr var(--tap) var(--tap) var(--tap);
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
  .pick li {
    padding: 0;
    background: transparent;
  }
  .pick label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--tap);
    padding: 4px 8px;
    border-radius: var(--radius);
    background: var(--bg);
  }
  .pick label.dim {
    opacity: 0.55;
  }
  .pick input {
    width: 22px;
    height: 22px;
    flex: none;
    accent-color: var(--accent);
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
</style>
