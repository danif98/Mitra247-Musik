/**
 * Back button (Android). Screens register what "back" means for them while it applies (an open
 * dialog, a playlist, a sub view). The newest handler runs first. The Android wrapper asks
 * `window.__musikBack()` on every back press: true = handled here, false = nothing left to go
 * back to, so the wrapper asks for a second press before it closes the app.
 */
/** Return false when there is nothing to go back to (the next handler then gets its turn). */
type Handler = () => boolean | void;

const stack: Handler[] = [];

/** Register a handler; returns the function that removes it again. */
export function pushBack(fn: Handler): () => void {
  stack.push(fn);
  return () => {
    const i = stack.lastIndexOf(fn);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Run the newest handler. Returns false when there is none. */
export function handleBack(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i]!() !== false) return true;
  }
  return false;
}

if (typeof window !== 'undefined') {
  (window as unknown as { __musikBack: () => boolean }).__musikBack = handleBack;
}
