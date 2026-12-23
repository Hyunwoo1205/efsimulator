import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeRules, loadOpeningBook, verifyRuleLock, RULE_LOCK_PATH, assertApprovedMappings, mappingDigest, approvalDigest, loadMappingApprovals } from '../scripts/lifecycle/rules.mjs';

const root = new URL('../', import.meta.url);
const mapping = { saleId: 'synthetic-sale', packSlug: 'synthetic-pack', officialTitle: 'Synthetic official', newPlayersSection: 'Synthetic section', expectedEndsAt: '2026-11-02T01:59:59.000Z', expectedTotalPlayerCount: 150, expectedSpecialCount: 2, memberIds: ['0002', '0001'], matchEvidence: { source: 'synthetic fixture' } };
const approval = value => ({ schemaVersion: 1, reviews: [{ saleId: value.saleId, mappingSha256: mappingDigest(value), reviewId: 'synthetic-review', authority: 'test_fixture', evidenceRefs: ['synthetic source'] }] });

test('rule lock covers all mutation logic and fails closed for changed or missing rule files', async () => {
  const lock = JSON.parse(readFileSync(RULE_LOCK_PATH));
  const identity = await activeRules();
  assert.equal(identity.version, lock.version);
  assert.match(identity.version, /^catalog-rules-\d+\.\d+\.\d+$/);
  assert.match(identity.sha256, /^[a-f0-9]{64}$/);
  const read = path => readFileSync(new URL(path, root));
  assert.deepEqual(verifyRuleLock(lock, read), identity);
  assert.throws(() => verifyRuleLock(lock, path => path === 'lib/catalog-contract.mjs' ? Buffer.from('changed rule') : read(path)), /changed without a reviewed version/);
  assert.throws(() => verifyRuleLock({ ...lock, files: lock.files.slice(1) }, read), /Incomplete locked rule file set/);
  assert.throws(() => verifyRuleLock({ ...lock, files: [...lock.files.slice(1), lock.files[1]] }, read), /Incomplete/);
});

test('only exact reviewed round/roster data passes; cosmetic key/roster order does not change review digest', () => {
  const document = { schemaVersion: 1, mappings: [mapping] };
  assert.doesNotThrow(() => assertApprovedMappings(document, approval(mapping)));
  const shuffled = Object.fromEntries(Object.entries(mapping).reverse()); shuffled.memberIds = [...mapping.memberIds].reverse();
  assert.equal(mappingDigest(shuffled), mappingDigest(mapping));
  assert.doesNotThrow(() => assertApprovedMappings({ ...document, mappings: [shuffled] }, approval(mapping)));
  for (const altered of [{ ...mapping, expectedTotalPlayerCount: 151 }, { ...mapping, officialTitle: 'Guessed match' }, { ...mapping, memberIds: ['0001', '0003'] }, { ...mapping, matchEvidence: { guessed: true } }]) {
    assert.throws(() => assertApprovedMappings({ ...document, mappings: [altered] }, approval(mapping)), /Unreviewed or changed/);
  }
  assert.throws(() => assertApprovedMappings({ schemaVersion: 2, mappings: [mapping] }, approval(mapping)), /schemaVersion/);
  assert.throws(() => assertApprovedMappings({ ...document, mappings: [mapping, mapping] }, approval(mapping)), /Duplicate/);
  assert.throws(() => assertApprovedMappings({ ...document, mappings: [{ ...mapping, guessedField: 1 }] }, approval(mapping)), /fields/);
  assert.throws(() => assertApprovedMappings({ ...document, mappings: [{ ...mapping, memberIds: [1, 2] }] }, approval(mapping)), /string card IDs/);
});

test('the retained review registry authorizes the current source mapping without inventing new relationships', () => {
  const registry = loadMappingApprovals();
  const document = JSON.parse(readFileSync(new URL('../../../data/research/catalog-sale-mappings.json', import.meta.url)));
  assertApprovedMappings(document, registry);
  assert.equal(registry.reviews.length, document.mappings.length);
  assert.equal(approvalDigest(registry), approvalDigest({ ...registry, reviews: [...registry.reviews].reverse() }));
  assert.throws(() => assertApprovedMappings({ schemaVersion: 1, mappings: [{ ...mapping, saleId: 'unreviewed-sale' }] }), /Unreviewed/);
});

test('review locks an official registration to its exact source, calendar date and sale', () => {
  const proof = { authority: 'konami_special_player_list', registeredOn: '2026-10-27',
    sourceUrl: 'https://www.konami.com/efootball/ko/topic/promotion/agent/123/', saleId: mapping.saleId,
    officialTitle: mapping.officialTitle, totalPlayerCount: mapping.expectedTotalPlayerCount, endsAt: mapping.expectedEndsAt };
  const row = delta => ({ ...mapping, matchEvidence: { ...mapping.matchEvidence, officialRelease: { ...proof, ...delta } } });
  const check = (value, trusted = value) => assertApprovedMappings({ schemaVersion: 1, mappings: [value] }, approval(trusted));
  assert.doesNotThrow(() => check(row({})));
  assert.throws(() => check(row({ registeredOn: '2026-10-26' }), row({})), /Unreviewed/);
  for (const delta of [{ registeredOn: '2026-02-30' }, { registeredOn: '2026-11-03' }, { endsAt: '2026-11-03T01:59:59Z' },
    { sourceUrl: 'https://efhub.com/new-players' }, { authority: 'efhub' }, { saleId: 'resale' },
    { officialTitle: 'Other' }, { totalPlayerCount: 100 }, { sourceUrl: proof.sourceUrl + '?guess=1' }]) {
    assert.throws(() => check(row(delta)), /official release|Official release|registration date/);
  }
});

test('reviewed opening book hash protects all uniform and print evidence', () => {
  assert.throws(() => loadOpeningBook({ openingBookSha256: '0'.repeat(64) }), /register differs/);
  assert.throws(() => loadOpeningBook({}), /register differs/);
  const book = loadOpeningBook();
  assert.ok(book.home.size > 0 && Object.keys(book.cards).length > 0);
});
