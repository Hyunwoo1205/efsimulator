// Ship the scene and this switch in the same Site version. The previous
// 2D path remains available without changing a saved session.
export const OPENING_3D = true;
export const SCENE_PATH = '/studio-xi/scene-c150.js';

async function loadScene() {
  if (typeof window === 'undefined' || !window.isSecureContext ||
      !window.WebGL2RenderingContext || !window.crypto?.subtle) throw Error('3D unavailable');
  const url = new URL(SCENE_PATH, window.location.origin);
  return import(/* webpackIgnore: true */ /* @vite-ignore */ url.href);
}

export const loadOpening = OPENING_3D ? loadScene : null;

export async function warmOpening() {
  if (!loadOpening || typeof window === 'undefined') return;
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const module = await loadOpening();
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) await module.preload();
  } catch { /* A speculative read must never disable a draw. */ }
}
