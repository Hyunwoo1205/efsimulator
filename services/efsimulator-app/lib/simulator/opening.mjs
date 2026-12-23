import { orderSimulatorResults } from './result-order.mjs';

export const OPENING_DURATION_MS = 1800;
export const FIRST_PREPARE_LIMIT_MS = 5000;
export const PREPARE_LIMIT_MS = 1500;

// The first successful frame warms this window. A cancelled mount, failed
// preload or 2D fallback must leave the full first-play budget available.
const warmedWindows = new WeakSet();

const patterns = new Set(['plain','piping','sleeves','stripes','thin','pins','split','hoops','sash','centre','panel','bands','chevron','slant','diagonal','quarters','checks','nordic','cross']);
const label = (value, max) => typeof value === 'string' && value.trim() && [...value].length <= max && !/[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(value);

// The overlay is deliberately outside the pool and the persisted session.
// A replay can pick up a corrected shirt without changing the saved result.
function leaderShirt(opening, id) {
  if (!id || !opening || !Object.hasOwn(opening, id)) return null;
  const row = opening[id];
  if (!label(row?.team, 64)) return null;
  const { team, shirtName, number, kit } = row;
  const colors = ['main','second','accent','shorts','socks'];
  const uniform = kit && label(kit.club, 64) && patterns.has(kit.pattern)
    && colors.every(key => typeof kit[key] === 'string' && /^#[a-f0-9]{6}$/i.test(kit[key]))
    ? Object.freeze({ club: kit.club, pattern: kit.pattern, main: kit.main, second: kit.second,
        accent: kit.accent, shorts: kit.shorts, socks: kit.socks }) : null;
  return Object.freeze({ id, team, shirtName: label(shirtName, 36) ? shirtName : null,
    number: Number.isSafeInteger(number) && number > 0 && number <= 99 ? number : null, kit: uniform });
}

// Copy only the fields a scene may see. Never pass prices, URLs, storage,
// random sources, callbacks, or the rest of the pack to the renderer.
export function createOpeningInput(batch, players, opening = {}) {
  const { count, results } = batch ?? {};
  if ((count !== 1 && count !== 10) || !Array.isArray(results) ||
      results.length !== count || !Array.isArray(players)) return null;

  const ids = new Set(), display = [], rows = [];
  for (const result of results) {
    if (!result || typeof result !== 'object' || Array.isArray(result) || !Object.hasOwn(result, 'kind')) return null;
    if (result.kind === 'standard' && !Object.hasOwn(result, 'cardId') && Object.keys(result).length === 1) {
      display.push(Object.freeze({ kind: 'standard' }));
      continue;
    }
    const id = result.cardId;
    if (result.kind !== 'special' || !Object.hasOwn(result, 'cardId') || Object.keys(result).length !== 2 ||
        typeof id !== 'string' || !/^\d+$/.test(id) || ids.has(id)) return null;
    ids.add(id);
    display.push(Object.freeze({ kind: 'special', cardId: id }));
  }
  const seen = new Set();
  for (const player of players) {
    if (!ids.has(player?.id)) continue;
    const { id, name, position, playerType, overallRating } = player;
    if (seen.has(id) || typeof name !== 'string' || !name.trim() ||
        (position != null && typeof position !== 'string') ||
        (playerType != null && !Number.isSafeInteger(playerType)) ||
        (overallRating != null && !Number.isFinite(overallRating))) return null;
    seen.add(id);
    rows.push(Object.freeze({ id, name, position, playerType, overallRating }));
  }
  if (seen.size !== ids.size) return null;
  const leaderId = orderSimulatorResults(display, rows)[0].player?.id ?? null;
  const shirt = leaderShirt(opening, leaderId);
  return Object.freeze({ count, leaderId, ...(shirt ? { shirt } : {}), results: Object.freeze(display), players: Object.freeze(rows) });
}

// Each mount (including a replay) owns its timers, abort signal and callbacks.
// No result acknowledgement is reachable from this controller.
export function playOpening({ input, load, canvas, layer, onPhase, onResults, env }) {
  const doc = env.document, motion = env.matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  let state = 'loading', scene = null, timer = null, frame = null;
  let hidden = doc.hidden, elapsed = 0, last = null;
  const now = () => env.performance.now();
  const limit = warmedWindows.has(env) ? PREPARE_LIMIT_MS : FIRST_PREPARE_LIMIT_MS;
  const deadline = now() + limit;

  function release(candidate) {
    try { candidate?.dispose?.(); } catch { /* A failed teardown must never block the results. */ }
  }
  function pause() {
    if (frame !== null) env.cancelAnimationFrame(frame);
    frame = last = null;
  }
  function clear() {
    if (timer !== null) env.clearTimeout(timer);
    timer = null;
    pause();
    doc.removeEventListener('visibilitychange', visibility);
    env.removeEventListener('pagehide', hide);
    env.removeEventListener('pageshow', show);
    canvas?.removeEventListener('contextlost', lost);
    const current = scene;
    scene = null;
    controller.abort();
    release(current);
  }
  function finish(notify) {
    if (state === 'closed') return;
    state = 'closed';
    motion.removeEventListener('change', reduce);
    clear();
    if (notify) onResults();
  }
  const skip = () => finish(true);
  const handle = { skip, dispose: () => finish(false) };
  function reduce() { if (motion.matches) skip(); }
  function fallback() {
    if (state !== 'loading') return;
    state = '2d';
    clear();
    if (state !== '2d') return;
    timer = env.setTimeout(skip, OPENING_DURATION_MS);
    onPhase('2d');
  }
  function lost() {
    if (state === 'loading') fallback();
    else if (state === '3d') skip();
  }
  function schedule() {
    if (state === '3d' && !hidden && frame === null) frame = env.requestAnimationFrame(tick);
  }
  function hide() { hidden = true; pause(); }
  function show() { hidden = doc.hidden; schedule(); }
  function visibility() { if (doc.hidden) hide(); else show(); }
  function tick(timestamp) {
    frame = null;
    if (state !== '3d' || hidden || doc.hidden) { last = null; return; }
    if (last !== null) elapsed = Math.min(scene.durationMs, elapsed + Math.max(0, timestamp - last));
    last = timestamp;
    try {
      if (elapsed > 0) scene.draw(elapsed);
      if (state !== '3d') return;
      if (elapsed >= scene.durationMs) skip();
      else schedule();
    } catch { skip(); }
  }
  async function prepare() {
    try {
      const module = await load();
      if (state !== 'loading' || now() >= deadline) return fallback();
      const candidate = await module.prepare({ input, canvas, layer, signal: controller.signal });
      if (state !== 'loading') { release(candidate); return; }
      scene = candidate;
      if (now() >= deadline || !Number.isFinite(scene?.durationMs) || scene.durationMs <= 0) return fallback();
      scene.draw(0);
      // Synchronous shader work may run past the deadline before the timer can fire.
      if (state !== 'loading' || now() >= deadline) return fallback();
      env.clearTimeout(timer);
      timer = null;
      warmedWindows.add(env);
      state = '3d';
      onPhase('3d');
      schedule();
    } catch { lost(); }
  }

  motion.addEventListener('change', reduce);
  if (motion.matches) skip();
  else if (!input || !load || !canvas || !layer) fallback();
  else {
    canvas.addEventListener('contextlost', lost);
    doc.addEventListener('visibilitychange', visibility);
    env.addEventListener('pagehide', hide);
    env.addEventListener('pageshow', show);
    timer = env.setTimeout(fallback, limit);
    onPhase('loading');
    void prepare();
  }
  return handle;
}
