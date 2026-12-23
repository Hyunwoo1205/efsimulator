import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import test from 'node:test';
import { createOpeningInput, playOpening } from '../lib/simulator/opening.mjs';
import { loadOpening, OPENING_3D, SCENE_PATH, warmOpening } from '../lib/simulator/opening-source.mjs';
import { createSimulatorStore } from '../lib/simulator/storage.mjs';
import { IDBFactory } from 'fake-indexeddb';
import { prepareSimulatorPack } from '../lib/simulator/prepare.mjs';
import { applySimulatorCommand, createSimulatorSession, validateSimulatorSession } from '../lib/simulator/session.mjs';
import { orderSimulatorResults } from '../lib/simulator/result-order.mjs';

const epic = '9007199254740992', big = '9007199254740993';
const special = cardId => ({ kind: 'special', cardId });
const standards = count => Array.from({ length: count }, () => ({ kind: 'standard' }));
const player = (id, playerType, overallRating) => ({
  id, playerType, overallRating, name: 'Test ' + id, slug: 'test-' + id, position: 'CF',
  playingStyle: null, playingStyleDefensive: null, imageUrl: 'https://example.invalid/' + id + '.png',
});
const team = [player(epic, 5, 99), player(big, 7, 80), player('9007199254740994', 777, 100)];

function draw(count, sourceOnly = false) {
  const now = '2026-12-17T07:00:00.000Z';
  const players = structuredClone(team);
  const pack = {
    saleId: 'archived-sale', name: 'Pack', officialTitle: 'Official', totalPlayerCount: 12,
    playerCount: 3, standardPlayerCount: 9, players, members: players.map(({ id, name }) => ({ id, name })),
    drawOptions: {
      single: { supported: true, count: 1, coinCost: 100 },
      ten: { supported: true, count: 10, coinCost: 900, minimumRemaining: 10 },
      provenance: { authority: 'direct_user_confirmation', reference: 'T042', rule: 'total_player_count_gt_11' },
    },
  };
  const catalog = { manifest: { version_id: 'test' }, live: [], archive: [pack], players };
  const preparation = prepareSimulatorPack({ saleId: pack.saleId, catalog });
  if (sourceOnly) return { preparation, pack, saleId: pack.saleId };
  const session = createSimulatorSession({ preparation, pack, sessionId: 'private', now });
  let calls = 0;
  const next = applySimulatorCommand(session, { id: 'draw', type: 'draw', expectedRevision: 0, count },
    { now, randomInt: () => calls++ < 2 ? 0 : 1 });
  assert.equal(calls, count);
  players[0].name = 'changed live name';
  return JSON.parse(JSON.stringify(next));
}

test('the public scene has a fixed version and never preloads on the server', async () => {
  assert.equal(OPENING_3D, true);
  assert.match(SCENE_PATH, /^\/studio-xi\/scene-c\d+\.js$/);
  assert.equal(typeof loadOpening, 'function');
  await warmOpening();
  await assert.rejects(loadOpening(), /3D unavailable/);
});

test('reduced motion, missing WebGL or missing digest avoid any speculative request', async () => {
  let reads = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  try {
    for (const [reduced, secure, gl, digest] of [
      [true, true, true, true], [false, false, true, true],
      [false, true, false, true], [false, true, true, false],
    ]) {
      globalThis.window = {
        matchMedia: () => ({ matches: reduced }), isSecureContext: secure,
        WebGL2RenderingContext: gl, crypto: { subtle: digest },
        get location() { reads++; throw Error('unexpected module request'); },
      };
      await warmOpening();
    }
    assert.equal(reads, 0);
  } finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete globalThis.window;
  }
});

test('replays across two storage connections preserve the pending batch, cost and entire remaining pool', async t => {
  for (const count of [1, 10]) {
    const source = draw(count, true);
    const indexedDB = new IDBFactory();
    let rolls = 0;
    const options = { indexedDB, databaseName: 'private-check', id: () => 'session',
      now: () => '2026-12-17T07:00:00.000Z', randomInt: () => { rolls++; return 0; } };
    const a = createSimulatorStore(options), b = createSimulatorStore(options);
    t.after(async () => { await a.close(); await b.close(); });
    const initial = await a.ensure(source);
    const saved = await a.execute({ ...source,
      command: { id: 'draw', type: 'draw', expectedRevision: initial.revision, count } });
    assert.equal(saved.activeRound.remainingStandardCount + saved.activeRound.remainingSpecialIds.length, 12 - count);
    const restored = await b.load(source.saleId);
    assert.deepEqual(restored, saved);
    const batch = restored.batches.find(row => row.id === restored.pendingBatchId);
    const input = createOpeningInput(batch, restored.snapshot.players);
    assert.equal(input.leaderId, count === 1 ? epic : big);
    for (const action of ['skip', 'error', 'complete', 'fallback']) {
      const run = start({ input, load: action === 'fallback' ? null : undefined });
      await flush();
      if (action === 'skip') run.handle.skip();
      if (action === 'error') send(run.canvas, 'contextlost');
      run.frame(0); run.frame(2000);
      assert.equal(run.results, 1);
      run.handle.dispose();
      run.idle();
      assert.deepEqual(await b.load(source.saleId), saved);
      assert.equal(rolls, count);
    }
    const final = await b.execute({ ...source,
      command: { id: 'ack', type: 'acknowledge', expectedRevision: saved.revision, batchId: batch.id } });
    assert.equal(final.pendingBatchId, null);
    assert.equal(rolls, count);
    assert.equal(final.totals.coinCost, count === 1 ? 100 : 900);
    assert.equal(final.batches.length, 1);
  }
});

test('the opening consumes only the saved draw without revealing private fields or rewriting acquisition order', () => {
  for (const count of [1, 10]) {
    const saved = draw(count);
    validateSimulatorSession(saved);
    const before = structuredClone(saved);
    const batch = saved.batches[0], rows = saved.snapshot.players;
    const input = createOpeningInput(batch, rows);
    assert.equal(input.count, count);
    assert.equal(input.leaderId, count === 10 ? big : epic);
    assert.equal(input.leaderId, orderSimulatorResults(batch.results, rows)[0].player.id);
    assert.equal(input.results[0].cardId, epic);
    assert.deepEqual(input.results, batch.results);
    assert.deepEqual(Object.keys(input).sort(), ['count', 'leaderId', 'players', 'results']);
    assert.deepEqual(input.players.map(p => p.id).sort(), count === 10 ? [epic, big] : [epic]);
    for (const row of input.players) {
      const { id, name, position, playerType, overallRating } = team.find(p => p.id === row.id);
      assert.deepEqual(row, { id, name, position, playerType, overallRating });
    }
    for (const value of [input, input.results, input.players, ...input.results, ...input.players]) assert.ok(Object.isFrozen(value));
    assert.notEqual(input.results[0], batch.results[0]);
    assert.ok(input.players.every(p => !rows.includes(p)));
    const run = start({ input, load: null });
    run.handle.skip();
    run.handle.dispose();
    assert.deepEqual(saved, before);
    assert.equal(saved.pendingBatchId, batch.id);
    assert.deepEqual(saved.totals, { drawCount: count, coinCost: count === 1 ? 100 : 900 });
    const acknowledged = applySimulatorCommand(saved, {
      id: 'ack', type: 'acknowledge', expectedRevision: saved.revision, batchId: batch.id,
    }, { now: saved.updatedAt, randomInt() { assert.fail('Replay must not draw'); } });
    assert.equal(acknowledged.pendingBatchId, null);
    assert.deepEqual(createOpeningInput(acknowledged.batches[0], acknowledged.snapshot.players), input);
  }
});

test('anonymous draws stay anonymous and an unknown grade remains a special card', () => {
  for (const count of [1, 10]) {
    const results = standards(count);
    assert.deepEqual(createOpeningInput({ count, results }, team), { count, results, players: [], leaderId: null });
  }
  const { id, playerType } = team[2];
  const input = createOpeningInput({ count: 1, results: [special(id)] }, team);
  assert.equal(input.leaderId, id);
  assert.equal(input.players[0].playerType, playerType);
});

test('reject ambiguous, missing, duplicate or malformed cards without silently inventing a Standard', () => {
  const single = { count: 1, results: [special(epic)] };
  assert.equal(createOpeningInput(single, []), null);
  assert.equal(createOpeningInput(single, [...team, { ...team[0] }]), null);
  for (const batch of [
    null, {}, { count: 2, results: standards(2) }, { count: 10, results: standards(9) },
    { count: 1, results: [null] }, { count: 1, results: [special(Number(epic))] },
    { count: 1, results: [special('1x')] }, { count: 1, results: [{ kind: 'standard', cardId: big }] },
    { count: 10, results: [special(big), special(big), ...standards(8)] },
    { count: 10, results: [special(big), special('42'), ...standards(8)] },
  ]) assert.equal(createOpeningInput(batch, team), null);
});

const flush = () => new Promise(resolve => setImmediate(resolve));
const send = (target, type) => target.dispatchEvent(new Event(type));

// Drive the controller manually. No real clocks, WebGL, requests or browser globals.
function start({ env = new EventTarget(), reduced = false, load,
  input = createOpeningInput({ count: 1, results: [special(big)] }, team) } = {}) {
  const timers = new Map(), frames = new Map(), phases = [], draws = [];
  const canvas = new EventTarget(), layer = {}, motion = Object.assign(new EventTarget(), { matches: reduced });
  let now = 0, serial = 0, results = 0, disposals = 0, loads = 0, preparation;
  Object.assign(env, {
    document: Object.assign(new EventTarget(), { hidden: false }),
    performance: { now: () => now }, matchMedia: () => motion,
    setTimeout(fn, ms) { timers.set(++serial, { fn, at: now + ms }); return serial; },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  });
  function advance(ms) {
    const end = now + ms;
    while (timers.size) {
      const [id, event] = [...timers].sort((a, b) => a[1].at - b[1].at)[0];
      if (event.at > end) break;
      timers.delete(id);
      now = event.at;
      event.fn();
    }
    now = end;
  }
  function frame(ms) {
    advance(ms);
    const pending = [...frames.values()];
    frames.clear();
    for (const callback of pending) callback(now);
  }
  const scene = { durationMs: 1000, draw(ms) { draws.push(ms); }, dispose() { disposals++; } };
  const handle = playOpening({
    input, canvas, layer, env,
    load: load === null ? null : async () => {
      loads++;
      if (load) return load(scene);
      return { async prepare(args) { preparation = args; return scene; } };
    },
    onPhase: phase => phases.push(phase), onResults: () => { results++; },
  });
  return {
    handle, env, input, canvas, layer, scene, motion, draws, phases, advance, frame,
    block(ms) { now += ms; }, // synchronous work, timer callbacks cannot run yet
    get preparation() { return preparation; }, get loads() { return loads; },
    get results() { return results; }, get disposals() { return disposals; },
    idle() {
      assert.equal(timers.size, 0);
      assert.equal(frames.size, 0);
      for (const [target, name] of [[motion, 'change'], [env.document, 'visibilitychange'],
        [env, 'pagehide'], [env, 'pageshow'], [canvas, 'contextlost']]) {
        assert.equal(getEventListeners(target, name).length, 0, name);
      }
    },
  };
}

test('disabled 3D keeps the 1800 ms opening and skip cancels the only timer', () => {
  for (const skip of [true, false]) {
    const run = start({ load: null });
    assert.deepEqual(run.phases, ['2d']);
    run.advance(1799);
    assert.equal(run.results, 0);
    if (skip) run.handle.skip();
    run.advance(1);
    run.handle.skip();
    run.handle.dispose();
    assert.equal(run.results, 1);
    run.idle();
  }
});

test('reduced motion bypasses loading and a change during playback finishes exactly once', async () => {
  for (const reduced of [true, false]) {
    const run = start({ reduced });
    await flush();
    assert.equal(run.loads, reduced ? 0 : 1);
    run.motion.matches = true;
    send(run.motion, 'change');
    run.handle.skip();
    send(run.canvas, 'contextlost');
    run.frame(3000);
    assert.equal(run.results, 1);
    assert.equal(run.disposals, reduced ? 0 : 1);
    run.idle();
  }
});

test('3D starts at zero, receives only its display input and pauses across background time', async () => {
  const run = start();
  await flush();
  assert.deepEqual(run.phases, ['loading', '3d']);
  assert.deepEqual(run.draws, [0]);
  assert.deepEqual(run.preparation.input, run.input);
  assert.equal(run.preparation.canvas, run.canvas);
  assert.equal(run.preparation.layer, run.layer);
  run.frame(0);
  run.frame(250);
  assert.equal(run.draws.at(-1), 250);
  run.env.document.hidden = true;
  send(run.env.document, 'visibilitychange');
  send(run.env, 'pagehide');
  run.frame(5000);
  assert.equal(run.results, 0);
  assert.equal(run.draws.at(-1), 250);
  run.env.document.hidden = false;
  send(run.env, 'pageshow');
  send(run.env.document, 'visibilitychange');
  run.frame(0);
  run.frame(200);
  assert.equal(run.draws.at(-1), 450);
  run.frame(550);
  assert.equal(run.results, 1);
  run.handle.skip();
  run.handle.dispose();
  assert.equal(run.disposals, 1);
  run.idle();
});

test('the first 3D frame can take 4999 ms and starts immediately once ready', async () => {
  const module = Promise.withResolvers(), prepared = Promise.withResolvers();
  const run = start({ load: () => module.promise });
  run.advance(1500);
  assert.deepEqual(run.phases, ['loading']);
  module.resolve({ prepare: () => prepared.promise });
  await flush();
  run.advance(3499);
  assert.deepEqual(run.phases, ['loading']);
  prepared.resolve(run.scene);
  await flush();
  assert.deepEqual(run.phases, ['loading', '3d']);
  assert.deepEqual(run.draws, [0]);
  run.frame(1);
  run.frame(1000);
  assert.equal(run.results, 1);
  run.idle();
});

test('only a window with a successful frame uses the shorter 1500 ms limit', async () => {
  const first = start();
  await flush();
  assert.deepEqual(first.phases, ['loading', '3d']);
  first.handle.skip();
  first.idle();
  const pending = Promise.withResolvers();
  const replay = start({ env: first.env, load: () => pending.promise });
  const other = start({ load: () => pending.promise });
  replay.advance(1499);
  assert.deepEqual(replay.phases, ['loading']);
  replay.advance(1);
  other.advance(1500);
  assert.deepEqual(replay.phases, ['loading', '2d']);
  assert.deepEqual(other.phases, ['loading']);
  pending.resolve({ prepare: () => other.scene });
  await flush();
  assert.deepEqual(other.phases, ['loading', '3d']);
  assert.deepEqual(replay.draws, []);
  for (const run of [replay, other]) { run.handle.skip(); run.idle(); }
});

test('a cancelled, unsupported, failed or timed-out first attempt leaves 5 seconds on retry', async () => {
  for (const action of ['skip', 'dispose', 'unsupported', 'reduced', 'error', 'timeout']) {
    const pending = Promise.withResolvers();
    const first = start({
      reduced: action === 'reduced',
      load: action === 'unsupported' ? null : () => ({ prepare: () => pending.promise }),
    });
    await flush();
    if (action === 'skip' || action === 'dispose') first.handle[action]();
    if (action === 'timeout') first.advance(5000);
    if (action === 'error') pending.reject(Error('renderer unavailable'));
    else pending.resolve(first.scene);
    await flush();
    first.handle.dispose();
    first.idle();
    const slow = Promise.withResolvers();
    const retry = start({ env: first.env, load: () => slow.promise });
    retry.advance(4999);
    assert.deepEqual(retry.phases, ['loading'], action);
    slow.resolve({ prepare: () => retry.scene });
    await flush();
    assert.deepEqual(retry.phases, ['loading', '3d'], action);
    retry.handle.skip();
    retry.idle();
  }
});

test('the 5000 ms deadline selects 2D permanently and releases a late renderer', async () => {
  const pending = Promise.withResolvers();
  let signal;
  const run = start({ load: () => ({ prepare(args) { signal = args.signal; return pending.promise; } }) });
  await flush();
  run.advance(4999);
  assert.deepEqual(run.phases, ['loading']);
  run.advance(1);
  assert.deepEqual(run.phases, ['loading', '2d']);
  assert.equal(signal.aborted, true);
  pending.resolve(run.scene);
  await flush();
  assert.equal(run.disposals, 1);
  assert.deepEqual(run.draws, []);
  run.advance(1799);
  assert.equal(run.results, 0);
  run.advance(1);
  assert.equal(run.results, 1);
  run.idle();
});

test('a blocking first draw cannot start 3D at or beyond the deadline before its timer fires', async () => {
  for (const elapsed of [5000, 5200]) {
    const run = start();
    run.scene.draw = ms => {
      run.draws.push(ms);
      run.block(elapsed);
    };
    await flush();
    assert.deepEqual(run.draws, [0]);
    assert.deepEqual(run.phases, ['loading', '2d']);
    assert.equal(run.disposals, 1);
    run.advance(1799);
    assert.equal(run.results, 0);
    run.advance(1);
    assert.equal(run.results, 1);
    run.idle();
  }
});

test('fallback teardown can re-enter skip or unmount without a stale timer, phase or second release', async () => {
  for (const action of ['skip', 'dispose']) {
    const run = start({
      load: scene => ({
        prepare({ signal }) {
          signal.addEventListener('abort', () => run.handle[action](), { once: true });
          return { ...scene, draw() { throw Error('initial draw failed'); } };
        },
      }),
    });
    await flush();
    assert.deepEqual(run.phases, ['loading']);
    assert.equal(run.disposals, 1);
    assert.equal(run.results, action === 'skip' ? 1 : 0);
    run.idle();
    run.frame(2000);
    assert.equal(run.results, action === 'skip' ? 1 : 0);
  }
});

test('skip or disposal while preparing ignores late success and leaves no old callbacks', async () => {
  for (const action of ['skip', 'dispose']) {
    const pending = Promise.withResolvers();
    const run = start({ load: () => ({ prepare: () => pending.promise }) });
    await flush();
    run.handle[action]();
    run.handle.skip();
    pending.resolve(run.scene);
    await flush();
    run.handle.dispose();
    run.frame(5000);
    assert.deepEqual(run.draws, []);
    assert.equal(run.disposals, 1);
    assert.equal(run.results, action === 'skip' ? 1 : 0);
    run.idle();
  }
});

test('an unmounted opening never prepares a scene after its loader resolves', async () => {
  const pending = Promise.withResolvers();
  const run = start({ load: () => pending.promise });
  await flush();
  assert.equal(run.loads, 1);
  run.handle.dispose();
  let prepares = 0;
  pending.resolve({ prepare() { prepares++; return run.scene; } });
  await flush();
  assert.equal(prepares, 0);
  assert.equal(run.results, 0);
  run.idle();
});

test('load, prepare and first-frame errors fall back to the existing 2D path', async () => {
  const fail = () => { throw Error('unavailable'); };
  for (const load of [fail, () => ({ prepare: fail }), scene => ({ prepare: async () => ({ ...scene, draw: fail }) })]) {
    const run = start({ load });
    await flush();
    assert.deepEqual(run.phases, ['loading', '2d']);
    run.frame(1800);
    assert.equal(run.results, 1);
    run.idle();
  }
});

test('once visible, context loss and frame failure open results without replaying 2D', async () => {
  for (const reason of ['contextlost', 'draw']) {
    const run = start();
    await flush();
    run.frame(0);
    if (reason === 'contextlost') send(run.canvas, reason);
    else {
      run.scene.draw = () => { throw Error('render failed'); };
      run.frame(100);
    }
    assert.equal(run.results, 1);
    assert.deepEqual(run.phases, ['loading', '3d']);
    run.handle.skip();
    send(run.canvas, 'contextlost');
    run.frame(2000);
    assert.equal(run.disposals, 1);
    assert.equal(run.results, 1);
    run.idle();
  }
});

test('synchronous context loss and skip during a draw cannot restart a closed scene', async () => {
  for (const first of [true, false]) {
    for (const action of ['skip', 'contextlost']) {
      const run = start();
      if (!first) {
        await flush();
        run.frame(0);
      }
      run.scene.draw = () => {
        if (action === 'contextlost') send(run.canvas, 'contextlost');
        else run.handle.skip();
      };
      if (first) await flush();
      else run.frame(250);
      const fallback = first && action === 'contextlost';
      assert.deepEqual(run.phases, first ? (fallback ? ['loading', '2d'] : ['loading']) : ['loading', '3d']);
      assert.equal(run.results, fallback ? 0 : 1);
      run.frame(2000);
      assert.equal(run.results, 1);
      assert.equal(run.disposals, 1);
      run.idle();
    }
  }
});

test('only the current leader receives a validated, immutable shirt without exposing sources or session state', () => {
  const batch = { count:10, results:[special(epic), ...standards(8), special(big)] };
  const kit = { club:'Japan', pattern:'piping', main:'#23242a',second:'#eeeeee',accent:'#acacac', shorts:'#151618',socks:'#111111' };
  const raw = { [big]:{team:'Japan',shirtName:'ACE',number:23,kit:{...kit, url:'hidden'},evidence:'hidden'},
    [epic]:{team:'Elsewhere',number:30} };
  const original = structuredClone([batch,team,raw]);
  const input = createOpeningInput(batch,team,raw);
  assert.equal(input.leaderId,big);
  assert.deepEqual(input.shirt,{id:big,team:'Japan',shirtName:'ACE',number:23,kit});
  assert.ok(Object.isFrozen(input.shirt) && Object.isFrozen(input.shirt.kit));
  assert.deepEqual([batch,team,raw],original);
  raw[big].kit.main='url(unsafe)'; raw[big].number=0;
  const invalid = createOpeningInput(batch,team,raw);
  assert.equal(invalid.shirt.kit,null); assert.equal(invalid.shirt.number,null);
  assert.equal(input.shirt.number,23);
  assert.equal(createOpeningInput({count:1,results:standards(1)},team,raw).shirt,undefined);
  assert.equal(createOpeningInput(batch,team,{[epic]:raw[epic]}).shirt,undefined);
});
