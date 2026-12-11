// Shared page-scroll lock for modal dialogs. Depth-counted so stacked dialogs
// (photo viewer + care reminder) keep the page locked until the last one
// closes. Lenis is stopped too: `body { overflow: hidden }` alone does not
// stop Lenis, which writes the scroll position itself every frame — wheel and
// touch would still glide the page behind the modal.
let lockDepth = 0;

export function isPageScrollLocked() {
  return lockDepth > 0;
}

export function lockPageScroll() {
  lockDepth += 1;
  if (lockDepth > 1) return;
  document.body.style.overflow = 'hidden';
  // stop() also freezes any running glide (it resets target to the current
  // position), so start() later resumes without jumping.
  window.__saareLenis?.stop();
}

export function unlockPageScroll() {
  lockDepth = Math.max(0, lockDepth - 1);
  if (lockDepth > 0) return;
  document.body.style.overflow = '';
  window.__saareLenis?.start();
}
