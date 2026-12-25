import { createHash } from 'node:crypto';
import { canonical, compareText } from '../../lib/catalog-contract.mjs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseOfficialHtml, readIndependentRoster, readRegistration } from './html-sources.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const unique = a => new Set(a).size === a.length;
const sorted = ids => [...ids].sort(compareText);
const subset = (a,b) => a.length > 0 && unique(a) && a.every(id => b.includes(id));
const same = (a,b) => a.length === b.length && subset(a,b);
const fail = code => { throw Object.assign(new Error(code), { code }); };
const check = (test, code) => { if (!test) fail(code); };
const stamp = at => new Date(at).toISOString();
const words = title => [...new Set(title.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase()
  .replace(/\b(big time|epic|show time|highlight|selection|worldwide|season['’]s best)\b/g, ' ')
  .replace(/\b\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec) ['’]?\d{2,4}\b|\b20\d\d\b/g, ' ')
  .match(/[\p{Letter}\d]+/gu) ?? [])];
export function titleSimilarity(a,b) {
  const left = words(a), right = words(b);
  const shared = left.filter(word => right.includes(word)).length;
  return shared ? 2 * shared / (left.length + right.length) : 0;
}
// A single named Epic can be absent from pack detail while present on
// the same dated New Players section. Require a one-card difference,
// exact IDs, full printed edition, unique featured type and direct pages.
const normalizedName = name => (name ?? '').normalize('NFD').replace(/\p{Mark}/gu,'').trim().toLowerCase();
function namedEpic(title, section, detail, facts, on) {
  if (!on || !/^Epic: [^:]+$/.test(title) || !facts
    || dateInName(section.title) !== on || dateInName(detail.pack.name) !== on
    || normalizedName(section.title) !== normalizedName(detail.pack.name)) return null;
  const listed = section.players.map(p => p.id);
  if (listed.length !== detail.playerIds.length + 1 || !unique(listed) || !subset(detail.playerIds,listed)) return null;
  const id = listed.find(value => !detail.playerIds.includes(value));
  const featured = facts.get(id);
  if (featured?.playerType !== 5 || !featured.name || normalizedName(featured.name) !== normalizedName(title.slice(6))
    || !detail.playerIds.every(value => facts.get(value)?.playerType === 6)
    || section.players.some(p => p.name !== facts.get(p.id)?.name || p.detailUrl !== 'https://efhub.com/players/' + p.id)) return null;
  return { id, listed };
}
function winner(rows, label) {
  const order = rows.sort((a,b) => b.score - a.score);
  check(order.length, 'missing_' + label);
  check(order[0].score !== order[1]?.score, 'ambiguous_' + label);
  return order[0].value;
}
const epicTitle = title => /^(?:Big Time & )?Epic: /.test(title);
const dateInName = title => {
  const m = /\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) ['’](\d\d)\b/.exec(title);
  if (!m) return null;
  const month = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(m[2]) + 1;
  return '20' + m[3] + '-' + String(month).padStart(2,'0') + '-' + m[1].padStart(2,'0');
};
function verifyDocument(snapshot, now) {
  check(snapshot && Object.keys(snapshot).every(k=>['source_url','source_kind','status','observed_at','complete','bytes','sha256','html','finalUrl'].includes(k))
    && typeof snapshot.html === 'string' && snapshot.bytes === Buffer.byteLength(snapshot.html)
    && snapshot.bytes <= 8*1024*1024 && snapshot.complete === true && snapshot.sha256 === hash(snapshot.html)
    && (snapshot.source_kind === 'browser_dom' ? snapshot.status === null : snapshot.status === 200 && !snapshot.source_kind)
    && typeof snapshot.source_url === 'string' && (!snapshot.finalUrl || snapshot.finalUrl === snapshot.source_url)
    && Number.isFinite(Date.parse(snapshot.observed_at)) && stamp(snapshot.observed_at) === snapshot.observed_at
    && Date.parse(now)-Date.parse(snapshot.observed_at) >= -60_000 && Date.parse(now)-Date.parse(snapshot.observed_at) <= 7200000,
    'invalid_discovery_snapshot');
}
export function readEvidence(discovery, now) {
  const { rosters, notices, packUrls } = discovery;
  check(Object.keys(discovery).sort().join(',') === 'notices,packUrls,rosters'
    && [rosters, notices, packUrls].every(x => Array.isArray(x) && x.length <= 30)
    && packUrls.every(url => typeof url === 'string' && /^https:\/\/efhub\.com\/packs\/[a-z0-9-]+$/.test(url))
    && unique([...packUrls,...[...rosters,...notices].map(d=>d?.source_url)]), 'invalid_discovery_input');
  for (const item of [...rosters,...notices]) verifyDocument(item,now);
  return { rosters: rosters.map(readIndependentRoster), notices: notices.map(readRegistration), packUrls: sorted(packUrls) };
}

const officialUrl = 'https://efootball-web.konami.net/probability_kr.php';

// Only checked, content-addressed observations may move a newly discovered
// sale back to a previous day. Re-read these inside the workspace lock too.
export async function readOfficialHistory(root, before) {
  const log = await readFile(join(root,'checks.jsonl'),'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const history = [];
  const seen = new Set();
  for (const line of log.split('\n').filter(Boolean)) {
    const { official, checkedAt, receiptSha256, status } = JSON.parse(line);
    if (!['changed','no_change'].includes(status) || !official?.usable || !official.complete
      || official.status !== 'ok' || Date.parse(checkedAt) >= Date.parse(before) || !receiptSha256
      || seen.has(receiptSha256)) continue;
    check(/^[0-9a-f]{64}$/.test(receiptSha256), 'invalid_history_reference');
    const bytes = await readFile(join(root,'receipts',receiptSha256 + '.json'));
    check(hash(bytes) === receiptSha256, 'history_receipt_digest_mismatch');
    const receipt = JSON.parse(bytes);
    const snapshot = receipt.schemaVersion === 2 ? receipt.officialSnapshot
      : receipt.requests.find(x => x.url === officialUrl)?.snapshot;
    check(receipt.checkedAt === checkedAt && snapshot?.source_url === officialUrl
      && snapshot.observed_at === official.observedAt && snapshot.sha256 === official.sha256,
      'history_observation_mismatch');
    verifyDocument(snapshot, checkedAt);
    const parsed = parseOfficialHtml(snapshot.html, {sourceUrl:officialUrl, observedAt:snapshot.observed_at});
    history.push({ ...parsed, receiptSha256 });
    seen.add(receiptSha256);
  }
  return history.sort((a,b) => compareText(a.observed_at,b.observed_at) || compareText(a.receiptSha256,b.receiptSha256));
}

function firstListing(offer, current, history) {
  const sale = {officialTitle:offer.title, endsAt:offer.endsAt, totalPlayerCount:offer.totalPlayerCount};
  check(current?.complete && current.source_url === officialUrl && current.records.some(row => sameSale(row,sale)),
    'missing_current_official_row');
  const prior = history.filter(h => h.observed_at < current.observed_at);
  const first = prior.find(h => h.records.some(row => sameSale(row,sale))) ?? current;
  const absent = prior.findLast(h => h.observed_at < first.observed_at && !h.records.some(row => sameSale(row,sale)));
  const proof = h => ({observedAt:h.observed_at, sha256:h.sha256, receiptSha256:h.receiptSha256 ?? null});
  return { authority:'konami_kr_probability_first_seen', sourceUrl:officialUrl,
    observedOn:stamp(Date.parse(first.observed_at) + 9*3600000).slice(0,10), ...proof(first),
    officialTitle:offer.title, totalPlayerCount:offer.totalPlayerCount, endsAt:stamp(offer.endsAt),
    ...(absent ? {previousAbsence:proof(absent)} : {}) };
}

const sameSale = (row, mapping) => row.title === mapping.officialTitle
  && Date.parse(row.endsAt) === Date.parse(mapping.expectedEndsAt ?? mapping.endsAt)
  && row.totalPlayerCount === (mapping.expectedTotalPlayerCount ?? mapping.totalPlayerCount);
function releaseFor(offer, saleId, notice) {
  return { authority:'konami_special_player_list', registeredOn:notice.registeredOn, sourceUrl:notice.sourceUrl,
    saleId, officialTitle:offer.title, totalPlayerCount:offer.totalPlayerCount, endsAt:stamp(offer.endsAt) };
}

// Persist no hand-authored candidate or user approval. Everything that binds
// the new sale is re-derived from captured documents on receipt replay.
export function matchSale({ offer, listing, details, rosters, notices, retained, now, officialListing, facts }) {
  const { title, totalPlayerCount, endsAt } = offer;
  check(Date.parse(endsAt) > Date.parse(now), 'official_product_expired');
  const independent = rosters.filter(r => r.title === title);
  check(independent.length <= 1, 'ambiguous_independent_round');
  const roster = independent[0];
  // Notices can corroborate an edition. A missing, late or unrelated
  // announcement cannot veto a complete independent roster and live row.
  const noticesForTitle = notices.filter(n => n.title === title);
  const notice = noticesForTitle.length === 1 ? noticesForTitle[0] : null;
  const printed = dateInName(title);
  const roundDate = roster?.date ?? printed ?? officialListing?.observedOn ?? notice?.registeredOn;
  check(roundDate, 'missing_round_evidence');
  if (!officialListing) check(!notice || notice.registeredOn === roundDate, 'independent_round_mismatch');
  check(roundDate <= stamp(Date.parse(now) + 9*3600000).slice(0,10) && Date.parse(roundDate + 'T00:00:00+09:00') < Date.parse(endsAt)
    && (!dateInName(title) || dateInName(title) === roundDate), 'invalid_sale_date');
  const prior = retained.filter(p => p.officialTitle === title);
  check(prior.every(p => Date.parse(p.endsAt) <= Date.parse(roundDate + 'T23:59:59Z')
    && p.provenance?.match?.officialListing?.observedOn !== roundDate
    && p.provenance?.officialRelease?.registeredOn !== roundDate), 'resale_not_distinct');
  const combos = [];
  for (const detail of details) {
    const {pack, playerIds} = detail;
    if (!detail.membershipComplete || !playerIds.length || !unique(playerIds) || playerIds.length !== pack.playerCount) continue;
    if (retained.some(p => p.slug === pack.slug)) continue;
    for (const section of listing.sections) {
      if (section.complete !== true || (section.packSlug && section.packSlug !== pack.slug)) continue;
      const named = !roster && namedEpic(title, section, detail, facts, officialListing?.observedOn);
      const ids = roster?.playerIds ?? named?.listed ?? playerIds;
      if (ids.length > totalPlayerCount || (totalPlayerCount === 11 && ids.length !== 11)) continue;
      if (!same(playerIds,ids) && !((roster || named) && subset(playerIds,ids))) continue;
      if (prior.some(p => same(p.members.map(m=>m.id),ids))) continue;
      const observed = section.players.map(p=>p.id);
      if (!same(observed,ids) && !(roster && subset(observed,ids))) continue;
      // Where both EFHub views omit members only an independently
      // verified Epic may be added. All other additions need both complete
      // roster evidence and an exact card in the New Players section.
      if (!same(observed,ids) && !epicTitle(title)) continue;
      if ([pack.name,section.title].some(name => dateInName(name) && dateInName(name) !== roundDate)) continue;
      const score = titleSimilarity(title, section.title) + titleSimilarity(title,pack.name);
      // With no independent roster, insist on a distinctive name, a matching
      // printed edition on both pages and all direct links.
      if (!roster && !named && (epicTitle(title) || score < 1.5 || dateInName(section.title) !== roundDate
        || dateInName(pack.name) !== roundDate || !same(observed, playerIds))) continue;
      combos.push({ value: { section, detail, ids, named }, score: (observed.length + playerIds.length)*4 + score
        + titleSimilarity(section.title, pack.name) + Number(section.packSlug === pack.slug) });
    }
  }
  const { section, detail, ids, named } = winner(combos, 'verified_pack');
  const { pack } = detail;
  const saleId = pack.slug + '::' + stamp(endsAt).slice(0,10);
  const matchEvidence = {
    method: 'automatic_roster_v1', roundDate,
    pack:{ name: pack.name, originalPlayerCount: pack.playerCount, rawDate:pack.date, reportedMemberIds:sorted(detail.playerIds) },
    ...(named ? { namedEpicId:named.id } : {}),
    ...(roster ? { independent:{url:roster.sourceUrl, sha256:roster.sha256} } : {}),
    ...(officialListing ? { officialListing } : {}),
    ...(notice && notice.registeredOn === roundDate && (!officialListing || notice.registeredOn === officialListing.observedOn)
      ? { officialRelease:releaseFor(offer,saleId,notice), noticeSha256:notice.sha256 } : {}),
  };
  const mapping = { saleId, packSlug:pack.slug, newPlayersSection:section.title, officialTitle:title,
    expectedEndsAt:stamp(endsAt), expectedTotalPlayerCount:totalPlayerCount, expectedSpecialCount:ids.length,
    memberIds:sorted(ids), matchEvidence };
  matchEvidence.bindingSha256 = hash(canonical(mapping));
  return mapping;
}

export function discoverSales({ evidence, rows, listing, details, mappings, retained, now, official, facts, history = [] }) {
  const additions = [], corrections = [], pending = [];
  for (const offer of rows) {
    if (mappings.some(m => sameSale(offer,m)) || retained.some(p => sameSale(offer,p))) continue;
    if ([...mappings,...retained].some(m => m.officialTitle===offer.title
      && Date.parse(m.expectedEndsAt ?? m.endsAt)===Date.parse(offer.endsAt))) {
      pending.push({officialTitle:offer.title, endsAt:offer.endsAt,reason:'official_round_guard_mismatch'});
      continue;
    }
    try {
      check(rows.filter(row=>row.title===offer.title).length===1,'ambiguous_official_round');
      const officialListing = firstListing(offer, official, history);
      const item = matchSale({offer, listing, details, ...evidence, retained, now, officialListing, facts});
      check(!mappings.some(m=>m.saleId===item.saleId || m.packSlug===item.packSlug), 'reviewed_pack_conflict');
      additions.push(item);
    } catch (e) {
      if (!e.code) throw e;
      pending.push({officialTitle:offer.title, endsAt:offer.endsAt, reason:e.code});
    }
  }
  for (const p of retained) {
    if (p.provenance?.match?.officialListing || p.provenance?.officialRelease || p.provenance?.match?.method !== 'automatic_roster_v1') continue;
    const proofs = evidence.notices.filter(n=>n.title === p.officialTitle && n.registeredOn === p.provenance.match.roundDate);
    if (proofs.length !== 1) continue;
    const offer = { title:p.officialTitle, totalPlayerCount:p.totalPlayerCount, endsAt:p.endsAt };
    corrections.push({ saleId:p.saleId, packSlug:p.slug, officialTitle:p.officialTitle, expectedTotalPlayerCount:p.totalPlayerCount,
      expectedEndsAt:p.endsAt, memberIds:p.members.map(m=>m.id), matchEvidence:{officialRelease:releaseFor(offer,p.saleId,proofs[0])} });
  }
  const accepted = additions.filter(item=>{
    if (additions.filter(a=>a.packSlug===item.packSlug || a.newPlayersSection===item.newPlayersSection).length===1) return true;
    pending.push({ officialTitle:item.officialTitle, endsAt:item.expectedEndsAt, reason:'competing_sales' });return false;
  });
  return { additions:accepted, corrections, pending };
}
