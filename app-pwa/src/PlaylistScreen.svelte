<script lang="ts">
  import { AUDIO_ACCEPT, formatDuration, isSupportedAudio, playlistSongs } from '@musik/core';
  import Icon from '@musik/ui/components/Icon.svelte';
  import { tick } from 'svelte';
  import { pushBack } from './back';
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

  let titleEl = $state<HTMLInputElement | null>(null);
  let importMsg = $state('');
  let importing = $state(false);

  /** New playlist with a default name; the name is edited right in the title. */
  // Back from an open playlist returns to the list of playlists.
  $effect(() => {
    if (openId === null) return;
    return pushBack(() => {
      void closeOpen();
    });
  });

  async function create() {
    const pl = await player.createPlaylist(`${t.defaultName} ${player.playlists.length + 1}`);
    openId = pl.id;
    await tick();
    titleEl?.focus();
    titleEl?.select();
  }

  /** Text currently typed in the title box; null while it matches the saved name. */
  let draft = $state<string | null>(null);
  const dirty = $derived(
    open !== null && draft !== null && draft.trim() !== '' && draft.trim() !== open.name,
  );

  async function saveName() {
    if (!open || draft === null) return;
    const name = draft.trim();
    draft = null;
    if (name && name !== open.name) await player.renamePlaylist(open, name);
  }

  /** Leave the open playlist, keeping a name that was typed but not yet saved. */
  async function closeOpen() {
    await saveName();
    openId = null;
  }

  /** Songs from the phone storage: copied into the Library, then put on this playlist. */
  async function onPhoneFiles(pl: Playlist, e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = Array.from(input.files ?? []).filter(isSupportedAudio);
    input.value = '';
    if (files.length === 0) {
      importMsg = lib.unsupported;
      return;
    }
    importing = true;
    importMsg = `${t.importing} ${files.length}…`;
    const before = new Set(player.songs.map((s) => s.id));
    await player.addFiles(files);
    const fresh = player.songs.filter((s) => !before.has(s.id)).map((s) => s.id);
    await player.addToPlaylist(pl, fresh);
    importing = false;
    importMsg = `${fresh.length} ${t.imported}`;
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
    importMsg = '';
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
      <button type="button" class="back" aria-label={t.back} onclick={closeOpen}>←</button>
      <input
        class="title"
        id="playlist-title"
        type="text"
        value={draft ?? open.name}
        aria-label={t.nameLabel}
        enterkeyhint="done"
        bind:this={titleEl}
        oninput={(e) => (draft = e.currentTarget.value)}
        onblur={saveName}
        onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
      {#if dirty}
        <button
          type="button"
          class="savename"
          onmousedown={(e) => e.preventDefault()}
          onclick={saveName}>{t.saveName}</button
        >
      {/if}
    </div>
    <div class="actions">
      <button
        type="button"
        class="primary"
        id="playlist-play"
        aria-label={t.playAll}
        title={t.playAll}
        disabled={items.length === 0}
        onclick={() => playAll(open, false)}><Icon name="play" size={22} /></button
      >
      <button
        type="button"
        id="playlist-shuffle"
        aria-label={t.shuffle}
        title={t.shuffle}
        disabled={items.length === 0}
        onclick={() => playAll(open, true)}><Icon name="shuffle" size={22} /></button
      >
      <button
        type="button"
        id="playlist-add-songs"
        aria-label={t.addSongs}
        title={t.addSongs}
        onclick={startAdd}><Icon name="plus" size={22} /></button
      >
      <button
        type="button"
        class="danger"
        id="playlist-delete"
        aria-label={t.deletePlaylist}
        title={t.deletePlaylist}
        onclick={() => dropPlaylist(open)}><Icon name="trash" size={22} /></button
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
            <button type="button" class="open numbered" onclick={() => play(open, song)}>
              <span class="no" aria-hidden="true">{i + 1}</span>
              <span class="txt">
                <span class="name">{song.title}</span>
                <span class="meta">{formatDuration(song.duration)}</span>
              </span>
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
              onclick={() => (removing = song)}><Icon name="trash" size={20} /></button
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
        <label class="btn file" class:busy={importing}>
          <Icon name="phone" size={20} />
          {t.fromPhone}
          <input
            type="file"
            id="playlist-import"
            accept={AUDIO_ACCEPT}
            multiple
            disabled={importing}
            onchange={(e) => onPhoneFiles(open, e)}
          />
        </label>
        {#if importMsg}<p class="muted" role="status">{importMsg}</p>{/if}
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
    grid-template-columns: var(--tap) 1fr auto;
    align-items: center;
    gap: 8px;
  }
  .savename {
    min-height: var(--tap);
    padding: 0 14px;
    border-radius: var(--radius);
    border: 0;
    background: var(--accent);
    color: var(--bg, #000);
    font: inherit;
    font-weight: 700;
  }
  .title {
    min-width: 0;
    min-height: var(--tap);
    padding: 0 12px;
    border-radius: var(--radius);
    border: 1px solid var(--edge);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
    font-size: 1.1rem;
    font-weight: 700;
  }
  .title:focus {
    outline: 2px solid var(--accent);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
  .actions button,
  #playlist-songs li button:not(.open) {
    display: grid;
    place-items: center;
    padding: 0;
  }
  .file {
    position: relative;
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: center;
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .numbered {
    grid-template-columns: 2.5ch 1fr;
    gap: 10px;
    align-items: center;
  }
  .no {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .txt {
    display: grid;
    min-width: 0;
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
