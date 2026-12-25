import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { collectCycle } from '../scripts/lifecycle/collect-cycle.mjs';
import { replayCollectionReceipt } from '../scripts/lifecycle/collection-receipt.mjs';
import { readEvidence, matchSale, discoverSales } from '../scripts/lifecycle/automatic-sales.mjs';
import { fixtureApproval } from './helpers/source-fixture.mjs';

const now = '2026-10-27T00:00:00.000Z';
const date = '2026-10-26';
const end = '2026-11-02T01:59:59.000Z';
const sale = 'Epic: Coast';
const members = ['001234567890123456789','02'];
const url = 'https://efhub.com/packs/coast-26';
const rosterUrl = 'https://pesdb.net/efootball/packs/coast-' + date;
const noticeUrl = 'https://www.konami.com/efootball/ko/topic/promotion/agent/123/';
const page = body => '<html><head></head><body>' + body + '</body></html>';
const link = id => '<a href="/players/' + id + '"><p>Player ' + id + '</p></a>';
const flight = data => '<script>self.__next_f.push(' + JSON.stringify([1, 'a:' + JSON.stringify(data) + '\n']) + ')</script>';
const snapshot = (source_url, html) => ({source_url, html, observed_at:now, status:200, complete:true,
  sha256:createHash('sha256').update(html).digest('hex'), bytes: Buffer.byteLength(html)});
const notice = snapshot(noticeUrl,page('<dt class="info_title">Epic: Coast</dt><dd class="info_data"><time class="date" datetime="2026/10/26">2026/10/26</time><span class="category">SPECIAL PLAYER LIST</span></dd>'));
const roster = snapshot(rosterUrl,'<html><head><title>Epic: Coast — Player packs | pesdb.net</title><link rel="canonical" href="' + rosterUrl
  + '"></head><body><main class="pack-detail-main"><div class="pack-detail-header"><h1>Coast</h1><span class="pack-detail-type">Epic</span>'
  + '<div class="pack-detail-meta"><time datetime="' + date + '">' + date + '</time><span>2 Players</span></div></div>'
  + '<section aria-label="Players — Coast"><div class="pack-player-grid">' + members.map(id =>
    '<article class="home-player-card"><a href="/efootball/players/player-' + id + '"><img src="/assets/img/card/f' + id + '.png"></a></article>').join('')
  + '</div></section></main></body></html>');
const discovery = {packUrls:[url],rosters:[roster],notices:[notice]};
const official = page('<dl class="probability"><dt>선수 영입 확률</dt><dd><div class="probability_data"><p class="data_title">Epic: Coast</p><p>종료 일시(UTC)：2026-11-02 01:59:59</p><p>처음 영입할 때의 선수 수：150</p><p>처음 영입할 때의 영입 확률：0.6667%</p></div><div class="probability_ntc_msg">주의 사항</div></dd></dl>');
const raw = (id, playerType) => ({id, name:'Player ' + id, nameJa:'', nameZh:'', slug:'player-' + id,
  nationality:'', nationalityCode:'', team:'Original team', position:'CF', overallRating:85,
  imageUrl:'https://efimg.com/' + id + '.png', playerType});
function exercise(type=5) {
  const html = new Map([
    ['https://efootball-web.konami.net/probability_kr.php', official],
    ['https://efhub.com/new-players', page('<h1>New Players</h1><section><h2>Other spelling</h2><div>' + link(members[0]) + '</div></section>')],
    [url, page('<main><h1>The Coast</h1>2026-10-25 1 Player<div class="grid">' + link(members[0]) + '</div></main>')],
  ]);
  return collectCycle({mappings:[], rawPlayers:[raw(members[0],6),raw(members[1],type)], rawPacks:[],
    now:()=>new Date(now), discovery, fetchHtml:async u=>snapshot(u,html.get(u))});
}

test('new unregistered sale matches the complete independent IDs and adds only a confirmed Epic',async()=>{
  const result = await exercise();
  assert.deepEqual(result.pending,[]);
  const [item] = result.candidates;
  assert.equal(result.receipt.schemaVersion,5);
  assert.equal(item.evidence.match.officialRelease.registeredOn,date);
  assert.equal(item.rawPack.date,'2026-10-25');
  assert.equal(item.rawPack.playerCount,1);
  assert.equal(item.expectedSpecialCount,2);
  assert.deepEqual(item.evidence.supplementalEpicIds,[members[1]]);
  assert.equal(item.countCorrection.status,'verified_source_correction');
  assert.deepEqual(item.memberIds,members);
  const wrong = await exercise(6);
  assert.equal(wrong.pending[0].reason,'supplement_not_epic');
  assert.equal(wrong.candidates.length,0);
});

test('offline replay binds auxiliary HTML, mapping registry, CURRENT sales and the computed result',async()=>{
  const {receipt,candidates}=await exercise();
  const options = {receipt, now, rawPlayers:[raw(members[0],6),raw(members[1],5)],rawPacks:[],approval:fixtureApproval([])};
  assert.deepEqual((await replayCollectionReceipt(options)).candidates,candidates);
  await assert.rejects(replayCollectionReceipt({...options,retained:[{}]}),/retained sales/);
  await assert.rejects(replayCollectionReceipt({...options,approval:fixtureApproval([{saleId:'omitted'}])}),/reviewed/i);
  const bad = structuredClone(receipt);
  bad.discovery.rosters[0].html += ' ';
  await assert.rejects(replayCollectionReceipt({...options,receipt:bad}),/invalid_discovery_snapshot/);
  await assert.rejects(replayCollectionReceipt({...options,receipt:{...receipt,resultSha256:'0'.repeat(64)}}),/recomputed/);
});

test('input requires complete current documents on the exact hosts, without manual joins',()=>{
  for (const extra of [{candidates:[]},{packUrls:['https://efhub.com/api/players']},{packUrls:[url,url]},
    {notices:[{...notice,source_url:noticeUrl.replace('www.','fake.')}]},{notices:[{...notice,finalUrl:'https://example.com'}]},
    {rosters:[{...roster,observed_at:'2026-10-26T00:00:00.000Z'}]},{rosters:[{...roster,complete:false}]}])
    assert.throws(()=>readEvidence({...discovery,...extra},now));
});

function inputs() {
  const evidence = readEvidence(discovery,now);
  const offer = {title:sale, endsAt:end,totalPlayerCount:150};
  const listing = {sections:[{title:'Coast selection',complete:true,players:members.map(id=>({id}))}]};
  const detail = {membershipComplete:true,playerIds:members,pack:{name:'Coast',date,slug:'coast',playerCount:2}};
  return {offer, listing, details:[detail],...evidence, retained:[],now};
}
test('a similar title cannot override a wrong card ID, edition, capacity or tie',()=>{
  const args = inputs();
  const detail=args.details[0];
  const other={...detail,pack:{...detail.pack,slug:'second'}};
  assert.equal(matchSale({...args,details:[{...other,pack:{...other.pack,name:'Distant'}},detail]}).packSlug,'coast');
  assert.throws(()=>matchSale({...args,details:[other,detail]}),/ambiguous/);
  assert.throws(()=>matchSale({...args,details:[{...detail,playerIds:[members[0],'9']}]}),/missing_verified/);
  assert.throws(()=>matchSale({...args,offer:{...args.offer,totalPlayerCount:1}}),/missing_verified/);
  assert.throws(()=>matchSale({...args,notices:[{...args.notices[0],registeredOn:'2026-10-25'}]}),/round_mismatch/);
  assert.throws(()=>matchSale({...args,retained:[{officialTitle:sale,endsAt:end}]}),/resale/);
  assert.throws(()=>matchSale({...args,rosters:[],notices:[]}),/missing_round/);
});
test('retained rounds are skipped and corrected counts never change an active sale in place',()=>{
  const args=inputs();
  const held = {officialTitle:sale,endsAt:end,totalPlayerCount:150};
  const options={...args,rows:[args.offer],retained:[held],mappings:[],evidence:readEvidence(discovery,now)};
  assert.deepEqual(discoverSales(options),{additions:[],pending:[],corrections:[]});
  assert.equal(discoverSales({...options,rows:[{...args.offer,totalPlayerCount:151}]}).pending[0].reason,'official_round_guard_mismatch');
});
