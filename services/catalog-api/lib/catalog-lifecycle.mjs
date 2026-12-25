/**
 * Pure application catalogue reconciliation. Raw JSON is never queried by the
 * HTTP API: it is input to this materialization step only.
 */
import { PLAYER_FIELDS, PROCESSED_PACK_FIELDS, createDrawOptions, assertProcessedPlayer, assertRawPlayer, assertRawPack, assertOfficialListing, assertProcessedPack, assertApiUpdateLog, assertRawUpdateLog, canonical as canonicalJson, compareText } from './catalog-contract.mjs';
export { PLAYER_FIELDS } from './catalog-contract.mjs';
export const CATALOG_FILES = Object.freeze({ players: 'processed/players.json', packs: 'processed/packs.json', active: 'live.json', archive: 'archive.json' });
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const copy = value => structuredClone(value);
const canonical = canonicalJson;
const same = (left, right) => canonical(left) === canonical(right);
const nonempty = value => typeof value === 'string' && value.trim() !== '';
const integer = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => typeof value === 'string' && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value));
const fail = message => { throw new Error(message); };
function indexUnique(records, key, label) {
  if (!Array.isArray(records)) fail(`${label} must be an array`);
  const result = new Map();
  for (const record of records) {
    if (!object(record) || !nonempty(record[key])) fail(`Invalid ${label} ${key}`);
    if (result.has(record[key])) fail(`Duplicate ${label} ${record[key]}`);
    result.set(record[key], record);
  }
  return result;
}
function eventId(value) {
  // Stable event deduplication key, deliberately not a cryptographic signature.
  let hash = 2166136261;
  for (const char of canonical(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return `catalog-${hash.toString(16).padStart(8, '0')}`;
}

export function createLifecycleState() {
  return { schemaVersion: 1, players: [], packs: [], active: [], archive: [], rawUpdates: { players: [], packs: [] }, updates: [], observations: [] };
}

export function projectPlayer(raw) {
  if (!object(raw) || typeof raw.id !== 'string' || !/^\d+$/.test(raw.id)) fail('Player id must remain a decimal string');
  for (const field of ['name', 'slug', 'position', 'imageUrl']) if (!nonempty(raw[field])) fail(`Player ${raw.id} lacks ${field}`);
  if (!integer(raw.overallRating) || raw.overallRating > 200) fail(`Invalid player rating: ${raw.id}`);
  if (!Number.isSafeInteger(raw.playerType) || raw.playerType <= 0) fail(`Invalid player type: ${raw.id}`);
  let image;
  try { image = new URL(raw.imageUrl); } catch { fail(`Invalid player image: ${raw.id}`); }
  if (image.protocol !== 'https:') fail(`Player image must use HTTPS: ${raw.id}`);
  for (const field of ['playingStyle', 'playingStyleDefensive']) if (raw[field] !== undefined && raw[field] !== null && typeof raw[field] !== 'string') fail(`Invalid ${field}: ${raw.id}`);
  return Object.fromEntries(PLAYER_FIELDS.map(field => [field, raw[field] === undefined || raw[field] === '' ? null : raw[field]]));
}

function officialHealth(observation, now, maxAgeMs) {
  if (!object(observation) || observation.status !== 'ok' || observation.complete !== true || !timestamp(observation.observedAt) || !Array.isArray(observation.rows) || observation.rows.length === 0) return { usable: false, reason: 'official_observation_incomplete' };
  const age = now - Date.parse(observation.observedAt);
  if (age < -60_000 || age > maxAgeMs) return { usable: false, reason: 'official_observation_stale' };
  const rows = observation.rows;
  if (rows.some(row => !object(row) || !nonempty(row.title) || !integer(row.totalPlayerCount) || row.totalPlayerCount === 0 || !timestamp(row.endsAt))) return { usable: false, reason: 'official_observation_invalid' };
  const keys = rows.map(row => canonical([row.title, row.endsAt, row.totalPlayerCount]));
  if (new Set(keys).size !== keys.length) return { usable: false, reason: 'official_observation_ambiguous' };
  return { usable: true, reason: null };
}

function matchingOfficial(candidate, observation) {
  return observation.rows.filter(row => row.title === candidate.officialTitle && row.totalPlayerCount === candidate.totalPlayerCount && Date.parse(row.endsAt) === Date.parse(candidate.endsAt));
}

function candidateOfficial(candidate, officialObservation, historicalOfficial, clock, maxAgeMs) {
  const ended = timestamp(candidate?.endsAt) && Date.parse(candidate.endsAt) <= clock;
  const historical = ended && candidate?.evidence?.historicalArchive === true;
  if (!historical) return { observation: officialObservation, health: officialHealth(officialObservation, clock, maxAgeMs), historical: false, ended };
  const observation = nonempty(candidate?.saleId) && own(historicalOfficial, candidate.saleId) ? historicalOfficial[candidate.saleId] : null;
  const base = officialHealth(observation, Date.parse(observation?.observedAt), 0);
  if (!base.usable) return { observation, health: { usable: false, reason: `historical_${base.reason}` }, historical: true, ended };
  if (Date.parse(observation.observedAt) > clock + 60_000 || Date.parse(observation.observedAt) >= Date.parse(candidate.endsAt)) {
    return { observation, health: { usable: false, reason: 'historical_official_observation_outside_sale' }, historical: true, ended };
  }
  if (observation.rows.length !== 1 || matchingOfficial(candidate, observation).length !== 1) {
    return { observation, health: { usable: false, reason: 'historical_official_product_not_matched' }, historical: true, ended };
  }
  return { observation, health: { usable: true, reason: null }, historical: true, ended };
}

function candidateProblem(candidate, observation, health, rawPlayers, rawPacks) {
  if (!health.usable) return health.reason;
  if (!object(candidate) || !nonempty(candidate.saleId) || !nonempty(candidate.packSlug)) return 'invalid_candidate_identity';
  if (candidate.matchVerified !== true) return 'cross_source_match_unverified';
  if (candidate.membershipComplete !== true) return 'special_membership_incomplete';
  if (!nonempty(candidate.officialTitle) || !integer(candidate.totalPlayerCount) || candidate.totalPlayerCount === 0 || !timestamp(candidate.endsAt)) return 'invalid_official_fields';
  if (matchingOfficial(candidate, observation).length !== 1) return 'official_product_not_matched';
  if (!object(candidate.evidence) || Object.keys(candidate.evidence).length === 0) return 'missing_match_evidence';
  const pack = rawPacks.get(candidate.packSlug);
  if (!pack) return 'raw_pack_missing';
  if (!nonempty(pack.name) || !nonempty(pack.date) || !integer(pack.playerCount)) return 'invalid_raw_pack';
  if (!Array.isArray(candidate.memberIds) || candidate.memberIds.length === 0 || candidate.memberIds.some(id => typeof id !== 'string' || !/^\d+$/.test(id))) return 'invalid_member_ids';
  if (new Set(candidate.memberIds).size !== candidate.memberIds.length) return 'duplicate_member_ids';
  if (!integer(candidate.expectedSpecialCount) || candidate.expectedSpecialCount !== candidate.memberIds.length) return 'special_count_mismatch';
  if (candidate.expectedSpecialCount > candidate.totalPlayerCount) return 'special_count_exceeds_total';
  const reported = candidate.sourceReportedSpecialCount ?? pack.playerCount;
  const reviewedCorrection = object(candidate.countCorrection) && ['user_confirmed', 'source_error_confirmed_by_user', 'verified_source_correction'].includes(candidate.countCorrection.status) && nonempty(candidate.countCorrection.reason);
  if (!integer(reported)) return 'source_reported_count_mismatch';
  if (reported !== pack.playerCount && !(reviewedCorrection && pack.playerCount === candidate.expectedSpecialCount)) return 'source_reported_count_mismatch';
  if (reported !== candidate.expectedSpecialCount && !reviewedCorrection) return 'count_correction_unverified';
  for (const id of candidate.memberIds) {
    if (!rawPlayers.has(id)) return `raw_player_missing:${id}`;
    try { projectPlayer(rawPlayers.get(id)); } catch (error) { return `invalid_raw_player:${id}:${error.message}`; }
  }
  return null;
}

function needsRegistration(candidate, previous, observation) {
  const match = candidate.evidence?.match;
  if (!previous && match?.method === 'automatic_roster_v1' && match.officialListing) {
    const listing = assertOfficialListing(match.officialListing, candidate);
    if (listing.receiptSha256 === null) {
      return listing.observedAt !== observation.observedAt || listing.sha256 !== observation.sha256;
    }
    return Date.parse(listing.observedAt) >= Date.parse(observation.observedAt);
  }
  if (candidate.evidence?.match?.officialRelease) return false;
  return !previous || previous.slug !== candidate.packSlug || previous.officialTitle !== candidate.officialTitle
    || previous.totalPlayerCount !== candidate.totalPlayerCount || Date.parse(previous.endsAt) !== Date.parse(candidate.endsAt);
}

function processedPack(candidate, raw, observation, previous) {
  const sourceReportedPlayerCount = candidate.sourceReportedSpecialCount ?? raw.playerCount;
  const officialRelease = candidate.evidence.match?.officialRelease ?? previous?.provenance.officialRelease;
  const evidence = JSON.parse(canonical(candidate.evidence));
  if (object(evidence.match)) delete evidence.match.officialRelease;
  return {
    saleId: candidate.saleId, name: raw.name, slug: raw.slug, date: evidence.match?.officialListing?.observedOn ?? officialRelease?.registeredOn ?? previous.date,
    playerCount: candidate.expectedSpecialCount,
    sourceReportedPlayerCount,
    totalPlayerCount: candidate.totalPlayerCount,
    standardPlayerCount: candidate.totalPlayerCount - candidate.expectedSpecialCount,
    endsAt: new Date(candidate.endsAt).toISOString(), officialTitle: candidate.officialTitle,
    members: [],
    countCorrection: sourceReportedPlayerCount === candidate.expectedSpecialCount ? null : JSON.parse(canonical(candidate.countCorrection)),
    provenance: {
      ...evidence,
      ...(officialRelease ? { officialRelease: JSON.parse(canonical(officialRelease)) } : {}),
      official: {
        url: observation.url ?? observation.sourceUrl ?? 'https://efootball-web.konami.net/probability_kr.php',
        observedAt: observation.observedAt, sha256: observation.sha256 ?? null,
        title: candidate.officialTitle, totalPlayerCount: candidate.totalPlayerCount,
        endsAt: new Date(candidate.endsAt).toISOString(),
      },
    },
    drawOptions: createDrawOptions(candidate.totalPlayerCount),
  };
}

// The caller supplies only mappings from an approved, replayed receipt. Apply
// date-only changes to retained sales too, without reopening archived sales.
function applyReleaseMappings(packs, mappings, clock) {
  for (const mapping of mappings) {
    const pack = packs.get(mapping.saleId);
    if (!pack) continue;
    const release = mapping.matchEvidence.officialRelease;
    if (!release) continue;
    if (pack.slug !== mapping.packSlug || pack.officialTitle !== mapping.officialTitle
      || pack.totalPlayerCount !== mapping.expectedTotalPlayerCount
      || Date.parse(pack.endsAt) !== Date.parse(mapping.expectedEndsAt)
      || !same(pack.members.map(m => m.id).sort(compareText), [...mapping.memberIds].sort(compareText))) {
      fail('Cannot apply official release to a different sale or roster');
    }
    if (Date.parse(release.registeredOn) > clock) fail('Future official registration date');
    if (same(pack.provenance.officialRelease ?? null, release)) continue;
    const updated = { ...pack, date: release.registeredOn, provenance: { ...pack.provenance, officialRelease: JSON.parse(canonical(release)) } };
    assertProcessedPack(updated);
    packs.set(pack.saleId, updated);
  }
}

// Project the exact raw card team even for a newly reviewed sale without
// a print. Never substitute the current club, pack name or another card.
function openingRoster(members, raw, book, prior) {
  return Object.fromEntries(members.map(({ id }) => {
    const source = raw.get(id);
    if (!source || source.id !== id) fail('Missing opening source card');
    const team = source.team && source.team !== '$undefined' ? source.team : null;
    const print = team ? book.cards[id] : null;
    const kitRow = team ? book.cardKits[id] ?? book.home.get(team) : null;
    if ((print && print[0] !== team) || (kitRow && kitRow[0] !== team)
      || (prior?.[id]?.team && prior[id].team !== team)) fail('Opening team conflict for ' + id);
    if (prior?.[id]?.number != null && !print) fail('Previously reviewed opening print missing for ' + id);
    const [, club, pattern, main, second, accent, shorts, socks] = kitRow ?? [];
    const kit = kitRow ? { club, pattern, main, second, accent, shorts, socks } : null;
    if (prior?.[id]?.kit && !kit) fail('Previously reviewed opening uniform missing for ' + id);
    return [id, { team, shirtName: print?.[1] ?? null, number: print?.[2] ?? null, kit }];
  }));
}

function packData(pack) {
  const { provenance, ...data } = pack;
  return data;
}

/** Throws if a generation cannot be published as one consistent unit. */
export function validateLifecycleState(state) {
  if (!object(state) || state.schemaVersion !== 1) fail('Unsupported lifecycle state');
  const players = indexUnique(state.players, 'id', 'processed players');
  const packs = indexUnique(state.packs, 'saleId', 'processed packs');
  const active = indexUnique(state.active, 'saleId', 'live packs');
  const archive = indexUnique(state.archive, 'saleId', 'archive packs');
  const referenced = new Set();
  for (const [id, player] of players) {
    assertProcessedPlayer(player);
  }
  for (const [id, pack] of packs) {
    assertProcessedPack(pack);
    if (!timestamp(pack.endsAt) || !integer(pack.totalPlayerCount) || !integer(pack.playerCount) || pack.playerCount > pack.totalPlayerCount || pack.standardPlayerCount !== pack.totalPlayerCount - pack.playerCount || !Array.isArray(pack.members) || pack.members.length !== pack.playerCount) fail(`Invalid processed pack: ${id}`);
    const ids = new Set();
    for (const member of pack.members) {
      if (!object(member) || !same(Object.keys(member).sort(), ['id', 'name']) || !players.has(member.id) || players.get(member.id).name !== member.name || ids.has(member.id)) fail(`Invalid member in ${id}`);
      ids.add(member.id); referenced.add(member.id);
    }
    if (active.has(id) === archive.has(id)) fail(`Pack must occur in exactly one of live/archive: ${id}`);
    const embedded = active.get(id) ?? archive.get(id);
    const nestedKeys = [...PROCESSED_PACK_FIELDS.filter(field => field !== 'drawOptions' || own(pack, field)), 'players', ...(archive.has(id) ? ['archivedAt', 'archiveReason'] : [])].sort(compareText);
    if (!same(Object.keys(embedded).sort(compareText), nestedKeys)) fail(`Unexpected embedded pack fields: ${id}`);
    const { players: nestedPlayers, archivedAt, archiveReason, ...embeddedPack } = embedded;
    if (!same(embeddedPack, pack) || !same(nestedPlayers, pack.members.map(member => players.get(member.id)))) fail(`Incomplete embedded pack: ${id}`);
    if (archive.has(id) && (!timestamp(archivedAt) || !['ended', 'official_removed'].includes(archiveReason))) fail(`Missing archive transition: ${id}`);
  }
  if (active.size + archive.size !== packs.size || [...active.keys(), ...archive.keys()].some(id => !packs.has(id))) fail('Unknown live/archive pack');
  if (referenced.size !== players.size) fail('Processed players include orphan records');
  for (const key of ['updates', 'observations']) if (!Array.isArray(state[key])) fail(`Invalid ${key}`);
  if (!object(state.rawUpdates) || !Array.isArray(state.rawUpdates.players) || !Array.isArray(state.rawUpdates.packs)) fail('Invalid raw update history');
  state.updates.forEach(assertApiUpdateLog);
  for (const kind of ['players', 'packs']) state.rawUpdates[kind].forEach(record => assertRawUpdateLog(record, kind));
  return { packs: packs.size, players: players.size, active: active.size, archive: archive.size, orphanPlayers: 0 };
}

function fileChange(before, after, key, targetFile, at, observation, transitions) {
  const oldMap = indexUnique(before, key, targetFile);
  const newMap = indexUnique(after, key, targetFile);
  const added = [...newMap.keys()].filter(id => !oldMap.has(id)).sort(compareText);
  const updated = [...newMap.keys()].filter(id => oldMap.has(id) && !same(oldMap.get(id), newMap.get(id))).sort(compareText);
  const removed = [...oldMap.keys()].filter(id => !newMap.has(id)).sort(compareText);
  if (!added.length && !updated.length && !removed.length) return null;
  const event = {
    at, targetFile, action: 'reconcile', added, updated, removed,
    beforeCount: before.length, afterCount: after.length,
    transitions: transitions.filter(item => [...added, ...updated, ...removed].includes(item.saleId)),
    evidence: { officialObservedAt: observation?.observedAt ?? null, officialSha256: observation?.sha256 ?? null },
  };
  return { id: eventId(event), ...event };
}

/** Explicit reviewed draw-option migration; preserves raw, players and sale membership. */
export function enrichPackDrawOptions(state, now) {
  validateLifecycleState(state);
  if (!timestamp(now)) fail('Invalid draw-option migration clock');
  const at = new Date(now).toISOString();
  const next = copy(state);
  for (const key of ['packs', 'active', 'archive']) {
    next[key] = next[key].map(pack => ({ ...pack, drawOptions: createDrawOptions(pack.totalPlayerCount) }));
  }
  const changes = [];
  for (const key of ['packs', 'active', 'archive']) {
    const change = fileChange(state[key], next[key], 'saleId', CATALOG_FILES[key], at, null, []);
    if (change) { changes.push(change); next.updates.push(change); }
  }
  const invariants = validateLifecycleState(next);
  return { state: next, changes, invariants, changed: changes.length > 0 };
}

/** Add only exact source card types; no name, pack grade or OVR inference. */
export function enrichPlayerTypes(state, rawPlayers, now) {
  validateLifecycleState(state);
  if (!timestamp(now)) fail('Invalid player-type migration clock');
  const raw = indexUnique(rawPlayers, 'id', 'raw players');
  const next = copy(state);
  next.players = next.players.map(player => {
    const source = raw.get(player.id);
    if (!source) fail(`Player-type source is missing: ${player.id}`);
    const projected = projectPlayer(source);
    if (own(player, 'playerType') && player.playerType !== projected.playerType) fail(`Existing player type conflicts with source: ${player.id}`);
    return { ...player, playerType: projected.playerType };
  });
  const players = new Map(next.players.map(player => [player.id, player]));
  for (const key of ['active', 'archive']) next[key] = next[key].map(pack => ({ ...pack, players: pack.members.map(member => copy(players.get(member.id))) }));
  const changes = [];
  for (const key of ['players', 'active', 'archive']) {
    const change = fileChange(state[key], next[key], key === 'players' ? 'id' : 'saleId', CATALOG_FILES[key], new Date(now).toISOString(), null, []);
    if (change) { changes.push(change); next.updates.push(change); }
  }
  const invariants = validateLifecycleState(next);
  return { state: next, changes, invariants, changed: changes.length > 0 };
}

/**
 * Only source-verified candidates may grow the cumulative processed catalogue.
 * Expiry uses an already verified UTC deadline even while either source fails.
 */
export function reconcileCatalog({ state = createLifecycleState(), rawPlayers, rawPacks, candidates = [], releaseMappings = [], openingBook = null, officialObservation = null, historicalOfficial = {}, now = new Date().toISOString(), maxAgeMs = 2 * 60 * 60 * 1000 } = {}) {
  validateLifecycleState(state);
  if (!timestamp(now) || !integer(maxAgeMs)) fail('Invalid reconciliation clock/freshness');
  if (!Array.isArray(candidates)) fail('candidates must be an array');
  if (!object(historicalOfficial)) fail('historicalOfficial must be a plain mapping object');
  const playerRaw = indexUnique(rawPlayers, 'id', 'raw players');
  // Preserve raw malformed/dummy packs outside the serving catalogue. They are
  // retained in raw input and never silently assigned fabricated identifiers.
  const packRaw = indexUnique(rawPacks.filter(raw => object(raw) && nonempty(raw.slug) && raw.slug !== 'dummy'), 'slug', 'raw packs');
  const next = copy(state);
  const packMap = indexUnique(next.packs, 'saleId', 'processed packs');
  const playerMap = indexUnique(next.players, 'id', 'processed players');
  const oldActive = indexUnique(state.active, 'saleId', 'live packs');
  const oldArchive = indexUnique(state.archive, 'saleId', 'archive packs');
  const clock = Date.parse(now);
  const at = new Date(now).toISOString();
  const health = officialHealth(officialObservation, clock, maxAgeMs);
  applyReleaseMappings(packMap, releaseMappings, clock);
  const pending = [];
  const accepted = [];
  const conflicts = candidateConflicts(candidates);
  for (const candidate of orderedCandidates(candidates)) {
    const source = candidateOfficial(candidate, officialObservation, historicalOfficial, clock, maxAgeMs);
    let reason = conflicts.get(candidate) ?? candidateProblem(candidate, source.observation, source.health, playerRaw, packRaw);
    if (!reason && source.ended && !source.historical && !packMap.has(candidate.saleId)) reason = 'new_product_already_ended';
    if (reason) { pending.push({ saleId: candidate?.saleId ?? null, packSlug: candidate?.packSlug ?? null, reason }); continue; }
    const previous = packMap.get(candidate.saleId);
    if (previous && previous.slug !== candidate.packSlug) {
      pending.push({ saleId: candidate.saleId, packSlug: candidate.packSlug, reason: 'sale_identity_conflict' }); continue;
    }
    if (previous && previous.members.some(member => !candidate.memberIds.includes(member.id))) {
      pending.push({ saleId: candidate.saleId, packSlug: candidate.packSlug, reason: 'cumulative_membership_removal_requires_review' }); continue;
    }
    if (needsRegistration(candidate, previous, source.observation)) {
      pending.push({ saleId: candidate.saleId, packSlug: candidate.packSlug, reason: 'official_registration_unconfirmed' }); continue;
    }
    const pack = processedPack(candidate, packRaw.get(candidate.packSlug), source.observation, previous);
    if (pack.date && (pack.provenance.match?.officialListing ? Date.parse(pack.provenance.match.officialListing.observedAt) > clock + 60_000 : Date.parse(pack.date) > clock)) fail('Future official registration date');
    for (const id of [...candidate.memberIds].sort(compareText)) {
      const player = projectPlayer(playerRaw.get(id));
      playerMap.set(id, player);
      pack.members.push({ id, name: player.name });
    }
    // A fresh observation alone is not a data revision. Preserve original
    // provenance until a substantive field or membership actually changes.
    packMap.set(candidate.saleId, previous && same(packData(previous), packData(pack)) ? previous : pack);
    accepted.push(candidate.saleId);
  }
  // Names may be shared across historical/active products. Propagate one card
  // revision into every referring pack and both materializations together.
  for (const [id, pack] of packMap) {
    const members = pack.members.map(member => ({ id: member.id, name: playerMap.get(member.id).name }));
    if (openingBook) {
      const prior = state.packs.find(item => item.saleId === id)?.provenance.opening;
      const opening = openingRoster(members, playerRaw, openingBook, prior);
      packMap.set(id, { ...pack, members, provenance: { ...pack.provenance, opening } });
    } else if (!same(pack.members, members)) packMap.set(id, { ...pack, members });
  }
  const ownedPlayerIds = new Set([...packMap.values()].flatMap(pack => pack.members.map(member => member.id)));
  next.players = [...playerMap.values()].filter(player => ownedPlayerIds.has(player.id)).sort((a, b) => compareText(a.id, b.id));
  next.packs = [...packMap.values()].sort((a, b) => compareText(a.saleId, b.saleId));
  next.active = []; next.archive = [];
  const transitions = [];
  const officialRows = health.usable ? officialObservation.rows : [];
  for (const pack of next.packs) {
    const expired = Date.parse(pack.endsAt) <= clock;
    const matchingRows = officialRows.filter(row => row.title === pack.officialTitle && Date.parse(row.endsAt) === Date.parse(pack.endsAt) && row.totalPlayerCount === pack.totalPlayerCount);
    // A changed deadline/count for the same title requires a new verified
    // candidate, not an inference that the prior offer was removed.
    const sameTitle = officialRows.some(row => row.title === pack.officialTitle);
    const removed = health.usable && matchingRows.length === 0 && !sameTitle;
    const wasArchived = oldArchive.has(pack.saleId);
    const mayReactivate = wasArchived && accepted.includes(pack.saleId) && matchingRows.length === 1 && !expired;
    const archive = expired || removed || (wasArchived && !mayReactivate);
    const embedded = { ...copy(pack), players: pack.members.map(member => copy(playerMap.get(member.id))) };
    if (archive) {
      const reason = expired ? 'ended' : removed ? 'official_removed' : oldArchive.get(pack.saleId).archiveReason;
      const old = oldArchive.get(pack.saleId);
      next.archive.push({ ...embedded, archivedAt: old?.archivedAt ?? at, archiveReason: reason });
      if (!wasArchived) transitions.push({ saleId: pack.saleId, action: 'archived', reason });
    } else {
      next.active.push(embedded);
      if (wasArchived) transitions.push({ saleId: pack.saleId, action: 'reactivated', reason: 'verified_official_return' });
      else if (!oldActive.has(pack.saleId)) transitions.push({ saleId: pack.saleId, action: 'activated', reason: 'verified_new_product' });
    }
  }
  const observationRecord = {
    observedAt: officialObservation?.observedAt ?? at, sha256: officialObservation?.sha256 ?? null,
    usable: health.usable, reason: health.reason, pending: copy(pending),
  };
  if (!next.observations.some(record => same(record, observationRecord))) next.observations.push(observationRecord);
  const changes = [];
  for (const [key, target] of Object.entries(CATALOG_FILES)) {
    const change = fileChange(state[key], next[key], key === 'players' ? 'id' : 'saleId', target, at, officialObservation, transitions);
    if (change) { changes.push(change); next.updates.push(change); }
  }
  const invariants = validateLifecycleState(next);
  return { state: next, changes, pending, accepted, transitions, invariants, officialUsable: health.usable, sourceStatus: health.reason };
}

/** Duplicate identities and conflicting source payloads reject every involved
 * candidate, independent of input iteration order. */
function candidateConflicts(candidates) {
  const bad = new Map();
  const groups = key => {
    const map = new Map();
    for (const candidate of candidates) if (object(candidate) && nonempty(candidate[key])) {
      const list = map.get(candidate[key]) ?? []; list.push(candidate); map.set(candidate[key], list);
    }
    return map;
  };
  for (const [key, reason] of [['saleId', 'duplicate_sale_candidates'], ['packSlug', 'duplicate_pack_candidates']]) {
    for (const group of groups(key).values()) if (group.length > 1) for (const candidate of group) bad.set(candidate, reason);
  }
  const payloads = new Map();
  for (const candidate of candidates) if (Array.isArray(candidate?.rawPlayers)) for (const player of candidate.rawPlayers) {
    if (!object(player) || typeof player.id !== 'string') continue;
    const group = payloads.get(player.id) ?? []; group.push({ candidate, player }); payloads.set(player.id, group);
  }
  for (const [id, group] of [...payloads].sort(([a], [b]) => compareText(a, b))) {
    try { if (new Set(group.map(item => canonical(item.player))).size > 1) for (const item of group) bad.set(item.candidate, `raw_player_conflict:${id}`); }
    catch { for (const item of group) bad.set(item.candidate, `invalid_raw_player:${id}`); }
  }
  return bad;
}
function orderedCandidates(candidates) {
  return [...candidates].sort((a, b) => compareText(a?.saleId ?? '', b?.saleId ?? '') || compareText(a?.packSlug ?? '', b?.packSlug ?? ''));
}

/** Plan append-only raw growth; existing raw entries and order are preserved. */
export function planRawAppend({ rawPlayers, rawPacks, retainedSales = [], candidates = [], officialObservation, historicalOfficial = {}, now = new Date().toISOString(), maxAgeMs = 2 * 60 * 60 * 1000 }) {
  if (!Array.isArray(candidates) || !timestamp(now) || !integer(maxAgeMs)) fail('Invalid raw append inputs');
  if (!object(historicalOfficial)) fail('historicalOfficial must be a plain mapping object');
  const retained = indexUnique(retainedSales, 'saleId', 'retained sales');
  const players = copy(rawPlayers); const packs = copy(rawPacks);
  const playerMap = indexUnique(players, 'id', 'raw players');
  const packMap = indexUnique(packs.filter(pack => nonempty(pack?.slug) && pack.slug !== 'dummy'), 'slug', 'raw packs');
  const clock = Date.parse(now);
  const pending = []; const addedPlayers = []; const addedPacks = [];
  const conflicts = candidateConflicts(candidates);
  for (const candidate of orderedCandidates(candidates)) {
    const identityProblem = conflicts.get(candidate);
    if (identityProblem) { pending.push({ packSlug: candidate?.packSlug ?? null, reason: identityProblem }); continue; }
    const source = candidateOfficial(candidate, officialObservation, historicalOfficial, clock, maxAgeMs);
    if (!source.health.usable || candidate?.matchVerified !== true || matchingOfficial(candidate, source.observation).length !== 1) {
      pending.push({ packSlug: candidate?.packSlug ?? null, reason: source.health.reason ?? 'cross_source_match_unverified' }); continue;
    }
    const suppliedPlayers = candidate.rawPlayers ?? [];
    if (!Array.isArray(suppliedPlayers) || !object(candidate.rawPack) || candidate.rawPack.slug !== candidate.packSlug) {
      pending.push({ packSlug: candidate.packSlug, reason: 'raw_payload_missing' }); continue;
    }
    const testPlayers = new Map(playerMap); const testPacks = new Map(packMap);
    let problem = null;
    const suppliedIds = new Set();
    for (const player of suppliedPlayers) {
      try { assertRawPlayer(player); } catch (error) { problem = error.message; break; }
      if (suppliedIds.has(player.id)) { problem = 'duplicate_raw_player_payload'; break; }
      if (!candidate.memberIds?.includes(player.id)) { problem = 'unlinked_raw_player_payload'; break; }
      suppliedIds.add(player.id);
      if (testPlayers.has(player.id) && !same(testPlayers.get(player.id), player)) { problem = `raw_player_conflict:${player.id}`; break; }
      testPlayers.set(player.id, player);
    }
    try { assertRawPack(candidate.rawPack); } catch (error) { problem ??= error.message; }
    if (testPacks.has(candidate.packSlug) && !same(testPacks.get(candidate.packSlug), candidate.rawPack)) problem = 'raw_pack_conflict';
    testPacks.set(candidate.packSlug, candidate.rawPack);
    problem ??= candidateProblem(candidate, source.observation, source.health, testPlayers, testPacks);
    if (!problem && needsRegistration(candidate, retained.get(candidate.saleId), source.observation)) problem = 'official_registration_unconfirmed';
    const growsRaw = !problem && (suppliedPlayers.some(player => !playerMap.has(player.id)) || !packMap.has(candidate.packSlug));
    if (!problem && source.ended && !source.historical && growsRaw) problem = 'new_product_already_ended';
    if (problem) { pending.push({ packSlug: candidate.packSlug, reason: problem }); continue; }
    for (const player of suppliedPlayers) if (!playerMap.has(player.id)) { const record = JSON.parse(canonical(player)); playerMap.set(player.id, record); addedPlayers.push(record); }
    if (!packMap.has(candidate.packSlug)) { const pack = JSON.parse(canonical(candidate.rawPack)); packMap.set(pack.slug, pack); addedPacks.push(pack); }
  }
  addedPlayers.sort((a, b) => compareText(a.id, b.id)); addedPacks.sort((a, b) => compareText(a.slug, b.slug));
  players.push(...addedPlayers); packs.push(...addedPacks);
  return { rawPlayers: players, rawPacks: packs, addedPlayers, addedPacks, pending };
}
