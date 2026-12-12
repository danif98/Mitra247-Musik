<script lang="ts">
  import { id } from '@musik/ui';

  type SortKey = 'name' | 'date' | 'size';
  type SortDir = 'asc' | 'desc';

  interface Props {
    query: string;
    sortKey: SortKey;
    sortDir: SortDir;
    placeholder: string;
    /** Element ids: `${idBase}-search`, `${idBase}-sort`, `${idBase}-sort-dir`. */
    idBase: string;
  }
  let {
    query = $bindable(),
    sortKey = $bindable(),
    sortDir = $bindable(),
    placeholder,
    idBase,
  }: Props = $props();
  const t = id.device;
  const dirLabel = $derived(sortDir === 'asc' ? t.sortAsc : t.sortDesc);
</script>

<div class="row">
  <input
    class="search"
    id="{idBase}-search"
    type="search"
    {placeholder}
    aria-label={placeholder}
    bind:value={query}
  />
  <select id="{idBase}-sort" aria-label={t.sortLabel} bind:value={sortKey}>
    <option value="name">{t.sortName}</option>
    <option value="date">{t.sortDate}</option>
    <option value="size">{t.sortSize}</option>
  </select>
  <button
    type="button"
    id="{idBase}-sort-dir"
    class="dir"
    aria-label={dirLabel}
    title={dirLabel}
    onclick={() => (sortDir = sortDir === 'asc' ? 'desc' : 'asc')}
    >{sortDir === 'asc' ? '↑' : '↓'}</button
  >
</div>

<style>
  .row {
    display: flex;
    gap: 6px;
    align-items: stretch;
  }
  .search {
    flex: 1;
    min-width: 0;
    min-height: var(--tap);
    padding: 0 12px;
    border-radius: var(--radius);
    border: 1px solid var(--panel-2);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }
  select {
    flex: none;
    max-width: 104px;
    min-height: var(--tap);
    padding: 0 6px;
    border-radius: var(--radius);
    border: 1px solid var(--panel-2);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }
  .dir {
    flex: none;
    min-width: var(--tap);
    min-height: var(--tap);
  }
</style>
