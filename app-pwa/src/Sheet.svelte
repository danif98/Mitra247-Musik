<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { pushBack } from './back';

  interface Props {
    title: string;
    onclose: () => void;
    children: Snippet;
    /** Always visible below the scrolling body (the save / confirm buttons). */
    footer?: Snippet;
  }
  let { title, onclose, children, footer }: Props = $props();

  // The back button closes the dialog.
  onMount(() => pushBack(() => onclose()));
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="backdrop" role="presentation" onclick={onclose}>
  <div
    class="sheet"
    role="dialog"
    aria-modal="true"
    aria-label={title}
    tabindex="-1"
    onclick={(e) => e.stopPropagation()}
    onkeydown={(e) => e.stopPropagation()}
  >
    <h2>{title}</h2>
    <div class="body">{@render children()}</div>
    {#if footer}<div class="foot">{@render footer()}</div>{/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 50;
    display: grid;
    align-items: end;
    justify-items: center;
    background: rgb(0 0 0 / 0.55);
  }
  .sheet {
    width: min(560px, 100%);
    max-height: calc(100dvh - 24px - var(--sat));
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 10px;
    padding: 16px 14px calc(14px + var(--sab));
    border-radius: 18px 18px 0 0;
    background: var(--panel);
    border: 1px solid var(--edge);
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
    overflow-wrap: anywhere;
  }
  .foot {
    display: grid;
    gap: 8px;
  }
  .body {
    display: grid;
    gap: 8px;
    overflow-y: auto;
    align-content: start;
  }
  @media (orientation: landscape) and (max-height: 600px) {
    .backdrop {
      align-items: center;
      padding: 0 var(--sar) 0 var(--sal);
    }
    .sheet {
      width: min(520px, 100%);
      max-height: calc(100dvh - 16px);
      border-radius: 18px;
      padding-bottom: 14px;
    }
  }
</style>
