import test from 'node:test';
import assert from 'node:assert/strict';
import { collectCycle } from '../scripts/lifecycle/collect-cycle.mjs';
import { replayCollectionReceipt } from '../scripts/lifecycle/collection-receipt.mjs';
import { activeRules } from '../scripts/lifecycle/rules.mjs';
import { fixtureApproval } from './helpers/source-fixture.mjs';

const RULES = { version: 'synthetic-collector-test', sha256: 'a'.repeat(64) };
const NOW = new Date('2026-10-27T00:00:00Z');
const document = body => `<html><head></head><body>${body}</body></html>`;
const flight = value => `<script>self.__next_f.push(${JSON.stringify([1, `a:${JSON.stringify(value)}\n`])})</script>`;
const player = id => ({ id, name: `Player ${id}`, nameJa: '', nameZh: '', slug: `player-${id}`, nationality: '', nationalityCode: '', team: '', position: 'CF', overallRating: 85, imageUrl: `https://efimg.com/${id}.png`, playerType: 5 });
const pack = (slug = 'pack-a', playerCount = 1) => ({ name: 'Pack A', slug, date: '2026-10-26', playerCount });
const row = title => `<div class="probability_data"><p class="data_title">${title}</p><p>종료 일시(UTC)：2026-11-02 01:59:59</p><p>처음 영입할 때의 선수 수：150</p><p>처음 영입할 때의 영입 확률：0.6667%</p></div>`;
const official = titles => document(`<dl class="probability"><dt>선수 영입 확률</dt><dd>${titles.map(row).join('')}<div class="probability_ntc_msg">주의 사항</div></dd></dl>`);
const anchor = id => `<a href="/players/${id}"><p>Player ${id}</p></a>`;
const newPlayers = (sections, embedded = []) => document(`<h1>New Players</h1>${sections.map(([title, ids]) => `<section><h2>${title}</h2><div>${ids.map(anchor).join('')}</div></section>`).join('')}${flight(embedded)}`);
const mapping = (extra = {}) => ({ saleId: 'sale-a', officialTitle: 'Official A', packSlug: 'pack-a', newPlayersSection: 'Section A', expectedEndsAt: '2026-11-02T01:59:59Z', expectedTotalPlayerCount: 150, matchEvidence: { reviewed: 'explicit same-round mapping' }, ...extra });
function fetcher(pages) {
  const calls = [];
  const fetchHtml = async url => {
    calls.push(url);
    assert.equal(url.includes('/api/'), false);
    if (!Object.hasOwn(pages, url)) throw new Error(`Unexpected URL ${url}`);
    if (pages[url] instanceof Error) throw pages[url];
    return { status: 200, source_url: url, observed_at: NOW.toISOString(), html: pages[url] };
  };
  return { calls, fetchHtml };
}
const pages = (efhub, titles = ['Official A']) => ({ 'https://efootball-web.konami.net/probability_kr.php': official(titles), 'https://efhub.com/new-players': efhub });

test('collector preserves fresh official rows but produces no candidates after one EFHub denial', async () => {
  const f = fetcher(pages(Object.assign(new Error('Forbidden'), { code: 'source_denied', status: 403 })));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(result.officialObservation.status, 'ok');
  assert.equal(result.officialObservation.rows.length, 1);
  assert.deepEqual(result.candidates, []);
  assert.equal(result.requestCount, 2);
  assert.equal(f.calls.length, 2);
  assert.equal(result.sources.at(-1).http_status, 403);
});

test('reviewed existing raw membership needs only the two HTML checks and appends no raw objects', async () => {
  const f = fetcher(pages(newPlayers([['Section A', ['001']]])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping({ memberIds: ['001'] })], rawPlayers: [player('001')], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(result.candidates.length, 1);
  assert.deepEqual(result.candidates[0].memberIds, ['001']);
  assert.deepEqual(result.candidates[0].rawPlayers, []);
  assert.deepEqual(result.candidates[0].rawPack, pack());
  assert.equal(result.candidates[0].totalPlayerCount, 150);
  assert.equal(result.candidates[0].specialCount, 1);
  assert.equal(result.candidates[0].expectedSpecialCount, 1);
  assert.equal(f.calls.length, 2);
});

test('new-player original fields can come from section HTML without API or detail requests', async () => {
  const original = player('12345678901234567890');
  const f = fetcher(pages(newPlayers([['Section A', [original.id]]], [{ player: original }])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates[0].rawPlayers, [original]);
  assert.equal(f.calls.length, 2);
});

test('missing card fields are collected only from its linked ordinary detail HTML', async () => {
  const original = player('001');
  const f = fetcher({ ...pages(newPlayers([['Section A', ['001']]])), 'https://efhub.com/players/001': document(`<h1>Player 001</h1>${flight({ player: original })}`) });
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates[0].rawPlayers, [original]);
  assert.equal(f.calls.length, 3);
  assert.equal(f.calls.at(-1), 'https://efhub.com/players/001');
});

test('new pack requires canonical four-field metadata and explicit section membership', async () => {
  const original = player('001');
  const sourcePack = pack();
  const f = fetcher({ ...pages(newPlayers([['Section A', ['001']]])), 'https://efhub.com/packs/pack-a': document(`<section><h1>Pack A</h1><div class="grid">${anchor('001')}</div></section>${flight([{ pack: sourcePack }, { player: original }])}`) });
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates[0].rawPack, sourcePack);
  assert.deepEqual(result.candidates[0].rawPlayers, [original]);
  assert.equal(f.calls.length, 3);
});

test('partial raw fields and new unreviewed membership never become append candidates', async () => {
  const { nameJa: _nameJa, ...incomplete } = player('001');
  const f = fetcher(pages(newPlayers([['Section A', ['001']]], [{ player: incomplete }])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.pending.at(-1).reason, 'collection_candidate_invalid');
  assert.match(result.pending.at(-1).message, /raw player|nameJa|fields|Raw player/i);
  const f2 = fetcher(pages(newPlayers([['Section A', ['001']]])));
  const changed = await collectCycle({ rulesIdentity: RULES, mappings: [mapping({ memberIds: ['002'] })], rawPlayers: [player('001')], rawPacks: [pack()], fetchHtml: f2.fetchHtml, now: () => NOW });
  assert.equal(changed.pending.at(-1).reason, 'reviewed_membership_changed');
});

test('reported special-count corrections require explicit user confirmation and preserve the raw count', async () => {
  const f = fetcher(pages(newPlayers([['Section A', ['001', '002']]])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping({ countCorrection: { effectiveCount: 2, userConfirmed: true } })], rawPlayers: [player('001'), player('002')], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(result.candidates[0].specialCount, 2);
  const f2 = fetcher(pages(newPlayers([['Section A', ['001', '002']]])));
  const rejected = await collectCycle({ rulesIdentity: RULES, mappings: [mapping({ countCorrection: { effectiveCount: 2 } })], rawPlayers: [player('001'), player('002')], rawPacks: [pack()], fetchHtml: f2.fetchHtml, now: () => NOW });
  assert.equal(rejected.candidates.length, 0);
  assert.equal(rejected.pending.at(-1).reason, 'unconfirmed_count_correction');
});

// The two missing IDs would collapse to the same value if coerced to Number.
const reviewedIds = ['001', '90071992547409920', '90071992547409921'];
const epicRoster = [{ ...player('001'), playerType: 6 }, ...reviewedIds.slice(1).map(player)];
async function epicFixture({ title = 'Epic: A', listed = null, reported = ['001'], roster = epicRoster,
  rawPlayers = [], rawPacks = [], rulesIdentity = RULES, overrides = {} } = {}) {
  const reviewed = mapping({ officialTitle: title, memberIds: reviewedIds, expectedSpecialCount: reviewedIds.length,
    matchEvidence: { reviewed: 'Synthetic same-round roster', pack: { originalPlayerCount: 1 } }, ...overrides });
  const sections = listed ? [['Section A', listed]] : [['Other Section', ['999']]];
  const f = fetcher({
    ...pages(newPlayers(sections), [title]),
    'https://efhub.com/packs/pack-a': document(`<section><h1>Pack A</h1><p>26 October 2026 · 1 player</p><div class="grid">${reported.map(anchor).join('')}</div></section>`),
    ...Object.fromEntries(roster.map(card => [`https://efhub.com/players/${card.id}`,
      document(`<h1>${card.name}</h1>${flight({ player: card })}`)])),
  });
  const source = await collectCycle({ rulesIdentity, mappings: [reviewed], rawPlayers, rawPacks, fetchHtml: f.fetchHtml, now: () => NOW });
  return { source, reviewed, calls: f.calls };
}

test('missing Epic cards join by exact reviewed ID and the automatic correction replays from the HTML receipt', async () => {
  const rulesIdentity = await activeRules();
  const { source, reviewed, calls } = await epicFixture({ rulesIdentity });
  assert.deepEqual(source.pending, []);
  assert.equal(source.candidates.length, 1);
  const [candidate] = source.candidates;
  assert.deepEqual(candidate.memberIds, reviewedIds);
  assert.deepEqual(candidate.rawPlayers, epicRoster);
  assert.equal(candidate.sourceReportedSpecialCount, 1);
  assert.equal(candidate.specialCount, 3);
  assert.equal(candidate.totalPlayerCount, 150);
  assert.deepEqual(candidate.rawPack, pack('pack-a', 3));
  assert.equal(candidate.countCorrection.status, 'verified_source_correction');
  assert.ok(candidate.countCorrection.reason);
  assert.deepEqual(calls.filter(url => url.includes('/players/')), reviewedIds.map(id => `https://efhub.com/players/${id}`));
  const args = { receipt: source.receipt, rawPlayers: [], rawPacks: [], now: NOW.toISOString(), rulesIdentity };
  assert.deepEqual(await replayCollectionReceipt({ ...args, approval: fixtureApproval([reviewed]) }), source);
  await assert.rejects(replayCollectionReceipt({ ...args, approval: fixtureApproval([]) }), /Unreviewed or changed mapping/);
});

test('a partial or full release listing can complete an Epic or mixed pack with a shorter detail roster', async () => {
  for (const listed of [['001'], reviewedIds]) {
    const { source } = await epicFixture({ title: 'Big Time & Epic: A', listed,
      roster: [{ ...epicRoster[0], playerType: 7 }, ...epicRoster.slice(1)] });
    assert.deepEqual(source.pending, []);
    const [candidate] = source.candidates;
    assert.deepEqual(candidate.memberIds, reviewedIds);
    assert.deepEqual(candidate.rawPlayers.map(card => card.playerType), [7, 5, 5]);
    assert.equal(candidate.sourceReportedSpecialCount, 1);
    assert.equal(candidate.countCorrection.status, 'verified_source_correction');
  }
});

test('a corrected retained pack still validates the original smaller detail without reimport or repeat player requests', async () => {
  const rawPacks = [pack('pack-a', 3)];
  const { source, calls } = await epicFixture({ rawPlayers: epicRoster, rawPacks });
  assert.deepEqual(source.pending, []);
  const [candidate] = source.candidates;
  assert.deepEqual(candidate.memberIds, reviewedIds);
  assert.deepEqual(candidate.rawPlayers, []);
  assert.deepEqual(candidate.rawPack, rawPacks[0]);
  assert.equal(candidate.sourceReportedSpecialCount, 1);
  assert.equal(candidate.countCorrection.status, 'verified_source_correction');
  assert.equal(calls.length, 3);
});

test('a retained Epic correction keeps its prior user confirmation when the section leaves the listing', async () => {
  const countCorrection = { status: 'user_confirmed', reason: 'Synthetic prior approval', effectiveCount: 3 };
  const { source } = await epicFixture({ rawPlayers: epicRoster, rawPacks: [pack('pack-a', 3)], overrides: { countCorrection } });
  assert.deepEqual(source.pending, []);
  const [candidate] = source.candidates;
  assert.deepEqual(candidate.countCorrection, countCorrection);
  assert.equal(candidate.sourceReportedSpecialCount, 1);
  assert.equal(candidate.rawPack.playerCount, 3);
  assert.deepEqual(candidate.rawPlayers, []);
});

test('missing non-Epic cards, conflicting IDs, incomplete evidence and non-Epic packs cannot be auto-corrected', async () => {
  const nonEpic = { ...epicRoster[2], playerType: 6 };
  for (const options of [
    { roster: [...epicRoster.slice(0, 2), nonEpic] }, { rawPlayers: [nonEpic] },
    { listed: reviewedIds, rawPlayers: [...epicRoster.slice(0, 2), nonEpic], rawPacks: [pack('pack-a', 3)] },
    { listed: ['001', '999'] }, { reported: ['999'] }, { reported: ['001', '001'] },
    { roster: epicRoster.slice(0, 2) }, { overrides: { memberIds: ['001', reviewedIds[1]] } },
    { overrides: { matchEvidence: { pack: { originalPlayerCount: 1, rawDate: '2025-10-26' } } } },
    { overrides: { matchEvidence: { pack: { originalPlayerCount: 1, reportedMemberIds: [reviewedIds[1]] } } } },
    { rawPacks: [{ ...pack('pack-a', 3), name: 'Other pack' }] },
    { rawPacks: [pack('pack-a', 1)] },
    { title: 'Show Time: A' }, { overrides: { expectedTotalPlayerCount: 151 } },
  ]) {
    const { source } = await epicFixture(options);
    assert.deepEqual(source.candidates, [], JSON.stringify(options));
    assert.ok(source.pending.length > 0, JSON.stringify(options));
  }
});

test('unmapped official products and changed rounds stay pending rather than fuzzy matching', async () => {
  const f = fetcher(pages(newPlayers([['Section A', ['001']]]), ['Official A', 'Unreviewed B']));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping({ expectedEndsAt: '2026-11-03T01:59:59Z' })], rawPlayers: [player('001')], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(result.candidates.length, 0);
  assert.ok(result.pending.some(item => item.reason === 'unmapped_official_product'));
  assert.ok(result.pending.some(item => item.reason === 'official_round_guard_mismatch'));
});

test('request budget is enforced before fetching another detail', async () => {
  const f = fetcher({ ...pages(newPlayers([['Section A', ['001', '002']]])), 'https://efhub.com/players/001': document(`<h1>Player 001</h1>${flight({ player: player('001') })}`) });
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [], rawPacks: [pack('pack-a', 2)], fetchHtml: f.fetchHtml, now: () => NOW, maxRequests: 3 });
  assert.equal(result.candidates.length, 0);
  assert.equal(result.pending.at(-1).reason, 'request_budget_exhausted');
  assert.equal(f.calls.length, 3);
});

test('a denied detail stops all further EFHub requests and withholds earlier candidates', async () => {
  const f = fetcher({ ...pages(newPlayers([['Section A', ['001']], ['Section B', ['002']]]), ['Official A', 'Official B']), 'https://efhub.com/players/002': Object.assign(new Error('Forbidden'), { code: 'source_denied', status: 403 }) });
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping(), mapping({ saleId: 'sale-b', officialTitle: 'Official B', packSlug: 'pack-b', newPlayersSection: 'Section B' }), mapping({ saleId: 'sale-c', officialTitle: 'Official B', packSlug: 'pack-c', newPlayersSection: 'Section B' })], rawPlayers: [player('001')], rawPacks: [pack(), pack('pack-b'), pack('pack-c')], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(result.candidates.length, 0);
  assert.equal(f.calls.length, 3);
  assert.ok(result.pending.some(item => item.saleId === 'sale-a' && item.reason === 'efhub_cycle_blocked'));
  assert.ok(result.pending.some(item => item.saleId === 'sale-c' && item.reason === 'efhub_cycle_blocked'));
});

test('mapping and roster permutation produce identical request order and append candidates', async () => {
  const player1 = player('001'); const player2 = player('002');
  const html = newPlayers([['Section A', ['002', '001']], ['Section B', ['003']]], [{ player: player1 }, { player: player2 }, { player: player('003') }]);
  const mapA = mapping({ memberIds: ['002', '001'] });
  const mapB = mapping({ saleId: 'sale-b', officialTitle: 'Official B', packSlug: 'pack-b', newPlayersSection: 'Section B', memberIds: ['003'] });
  const one = fetcher(pages(html, ['Official A', 'Official B']));
  const two = fetcher(pages(html, ['Official A', 'Official B']));
  const args = { rulesIdentity: RULES, rawPlayers: [], rawPacks: [pack('pack-a', 2), pack('pack-b')], now: () => NOW };
  const a = await collectCycle({ ...args, mappings: [mapB, mapA], fetchHtml: one.fetchHtml });
  const b = await collectCycle({ ...args, mappings: [mapA, { ...mapB, memberIds: [...mapB.memberIds].reverse() }], fetchHtml: two.fetchHtml });
  assert.deepEqual(a.candidates, b.candidates);
  assert.deepEqual(one.calls, two.calls);
  assert.deepEqual(a.candidates[0].memberIds, ['001', '002']);
});

test('existing card names or observed complete source fields cannot silently conflict with preserved raw', async () => {
  const changed = { ...player('001'), overallRating: 99 };
  const f = fetcher(pages(newPlayers([['Section A', ['001']]], [{ player: changed }])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [player('001')], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.pending.at(-1).reason, 'existing_raw_player_conflict');
});

test('one failed detail URL is requested once even when multiple approved products share the card', async () => {
  const failure = Object.assign(new Error('Temporary source failure'), { code: 'source_http_error', status: 500, observed_at: '2026-10-27T09:00:00+09:00' });
  const f = fetcher({ ...pages(newPlayers([['Section A', ['001']], ['Section B', ['001']]]), ['Official A', 'Official B']), 'https://efhub.com/players/001': failure });
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping(), mapping({ saleId: 'sale-b', officialTitle: 'Official B', packSlug: 'pack-b', newPlayersSection: 'Section B' })], rawPlayers: [], rawPacks: [pack(), pack('pack-b')], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.equal(f.calls.filter(url => url.endsWith('/players/001')).length, 1);
  assert.equal(result.requestCount, 3);
  assert.deepEqual(result.candidates, []);
  assert.equal(result.receipt.requests.at(-1).error.observed_at, NOW.toISOString());
  assert.equal(result.sources.at(-1).observed_at, NOW.toISOString());
});

test('complete newly observed pack metadata cannot silently conflict with an existing raw pack', async () => {
  const f = fetcher(pages(newPlayers([['Section A', ['001']]], [{ pack: { ...pack(), date: '2026-10-27' } }])));
  const result = await collectCycle({ rulesIdentity: RULES, mappings: [mapping()], rawPlayers: [player('001')], rawPacks: [pack()], fetchHtml: f.fetchHtml, now: () => NOW });
  assert.deepEqual(result.candidates, []);
  assert.equal(result.pending.at(-1).reason, 'raw_pack_conflict');
});
