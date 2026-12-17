const legacyHost = 'efsimulator.hyunw09.chatgpt.site';
const publicOrigin = 'https://efsimulator.xyz.ci';

/** Move page links only. Open tabs still need the API and same-origin 3D assets. */
export function legacyPageRedirect(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  if (url.hostname !== legacyHost) return null;
  if (url.pathname !== '/' && !/^\/(?:packs|players|simulator)(?:\/|$)/.test(url.pathname)) return null;

  // Go directly to the home page, preserving encoded IDs and repeated filters.
  // With no fragment in Location the browser retains the original anchor.
  const path = url.pathname === '/' ? '/packs' : url.pathname;
  return new Response(null, {
    status: 308,
    headers: { Location: publicOrigin + path + url.search, 'Cache-Control': 'no-store' },
  });
}
