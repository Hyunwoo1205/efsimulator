// This switch is for an isolated private build. No URL, storage or session
// value can opt a public visitor into the private scene.
export const PRIVATE_OPENING_3D = false;

async function loadPrivateScene() {
  if (!window.isSecureContext || !window.WebGL2RenderingContext) throw Error('3D unavailable');
  // The optional module and hashed assets are supplied together by the private
  // build, never imported into the application bundle or read from catalog data.
  const url = new URL('/opening-3d/scene.mjs', window.location.origin);
  return import(/* webpackIgnore: true */ /* @vite-ignore */ url.href);
}

export const loadOpening = PRIVATE_OPENING_3D ? loadPrivateScene : null;

export async function warmOpening() {
  if (!loadOpening || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  try {
    const module = await loadOpening();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) await module.preload();
  } catch { /* A speculative read must never disable a draw. */ }
}
