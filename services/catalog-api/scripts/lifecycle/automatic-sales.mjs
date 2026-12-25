import { createHash } from 'node:crypto';
import { canonical, compareText } from '../../lib/catalog-contract.mjs';
import { readIndependentRoster, readRegistration } from './html-sources.mjs';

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

const sameSale = (row, mapping) => row.title === mapping.officialTitle
  && Date.parse(row.endsAt) === Date.parse(mapping.expectedEndsAt ?? mapping.endsAt)
  && row.totalPlayerCount === (mapping.expectedTotalPlayerCount ?? mapping.totalPlayerCount);
function releaseFor(offer, saleId, notice) {
  return { authority:'konami_special_player_list', registeredOn:notice.registeredOn, sourceUrl:notice.sourceUrl,
    saleId, officialTitle:offer.title, totalPlayerCount:offer.totalPlayerCount, endsAt:stamp(offer.endsAt) };
}

// Persist no hand-authored candidate or user approval. Everything that binds
// the new sale is re-derived from captured documents on receipt replay.
export function matchSale({ offer, listing, details, rosters, notices, retained, now }) {
  const { title, totalPlayerCount, endsAt } = offer;
  check(Date.parse(endsAt) > Date.parse(now), 'official_product_expired');
  const noticesForTitle = notices.filter(n => n.title === title);
  check(noticesForTitle.length <= 1, 'ambiguous_registration');
  const notice = noticesForTitle[0];
  const independent = rosters.filter(r => r.title === title);
  check(independent.length <= 1, 'ambiguous_independent_round');
  const roster = independent[0];
  check(roster || notice, 'missing_round_evidence');
  const roundDate = notice?.registeredOn ?? roster.date;
  check(!roster || roster.date === roundDate, 'independent_round_mismatch');
  check(Date.parse(roundDate) <= Date.parse(now) && Date.parse(roundDate) < Date.parse(endsAt)
    && (!dateInName(title) || dateInName(title) === roundDate), 'invalid_sale_date');
  const prior = retained.filter(p => p.officialTitle === title);
  check(prior.every(p => Date.parse(p.endsAt) <= Date.parse(roundDate + 'T23:59:59Z')
    && p.provenance?.officialRelease?.registeredOn !== roundDate), 'resale_not_distinct');
  const combos = [];
  for (const detail of details) {
    const {pack, playerIds} = detail;
    if (!detail.membershipComplete || !playerIds.length || !unique(playerIds) || playerIds.length !== pack.playerCount) continue;
    const ids = roster?.playerIds ?? playerIds;
    if (ids.length > totalPlayerCount || (totalPlayerCount === 11 && ids.length !== 11)) continue;
    if (!same(playerIds, ids) && !(roster && subset(playerIds, ids))) continue;
    if (prior.some(p => same(p.members.map(m=>m.id),ids))) continue;
    if (retained.some(p => p.slug === pack.slug)) continue;
    for (const section of listing.sections) {
      if (section.complete !== true || (section.packSlug && section.packSlug !== pack.slug)) continue;
      const observed = section.players.map(p=>p.id);
      if (!same(observed,ids) && !(roster && subset(observed,ids))) continue;
      // Where both EFHub views omit members only an independently
      // verified Epic may be added. All other additions need both complete
      // roster evidence and an exact card in the New Players section.
      if (!same(observed,ids) && !epicTitle(title)) continue;
      if ([pack.name,section.title].some(name => dateInName(name) && dateInName(name) !== roundDate)) continue;
      const score = titleSimilarity(title, section.title) + titleSimilarity(title,pack.name);
      // With no independent roster, insist on a distinctive name, a matching
      // printed edition, full direct links and the actual KONAMI announcement.
      if (!roster && (epicTitle(title) || score < 1.5 || dateInName(section.title) !== roundDate
        || dateInName(pack.name) !== roundDate || !same(observed, playerIds))) continue;
      combos.push({ value: { section, detail, ids }, score: (observed.length + playerIds.length)*4 + score
        + titleSimilarity(section.title, pack.name) + Number(section.packSlug === pack.slug) });
    }
  }
  const { section, detail, ids } = winner(combos, 'verified_pack');
  const { pack } = detail;
  const saleId = pack.slug + '::' + stamp(endsAt).slice(0,10);
  const matchEvidence = {
    method: 'automatic_roster_v1', roundDate,
    pack:{ name: pack.name, originalPlayerCount: pack.playerCount, rawDate:pack.date, reportedMemberIds:sorted(detail.playerIds) },
    ...(roster ? { independent:{url:roster.sourceUrl, sha256:roster.sha256} } : {}),
    ...(notice ? { officialRelease:releaseFor(offer,saleId,notice), noticeSha256:notice.sha256 } : {}),
  };
  const mapping = { saleId, packSlug:pack.slug, newPlayersSection:section.title, officialTitle:title,
    expectedEndsAt:stamp(endsAt), expectedTotalPlayerCount:totalPlayerCount, expectedSpecialCount:ids.length,
    memberIds:sorted(ids), matchEvidence };
  matchEvidence.bindingSha256 = hash(canonical(mapping));
  return mapping;
}

export function discoverSales({ evidence, rows, listing, details, mappings, retained, now }) {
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
      const item = matchSale({offer, listing, details, ...evidence, retained, now});
      check(!mappings.some(m=>m.saleId===item.saleId || m.packSlug===item.packSlug), 'reviewed_pack_conflict');
      additions.push(item);
    } catch (e) {
      if (!e.code) throw e;
      pending.push({officialTitle:offer.title, endsAt:offer.endsAt, reason:e.code});
    }
  }
  for (const p of retained) {
    if (p.provenance?.officialRelease || p.provenance?.match?.method !== 'automatic_roster_v1') continue;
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
