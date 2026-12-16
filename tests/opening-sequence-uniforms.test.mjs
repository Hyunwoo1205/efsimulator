import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { uniformBody } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { cardMetadata } from '../prototypes/opening-sequence/card-input.mjs';
import {
  clubKits, solidKits, resolveUniform, snapshotUniform, findClub, samples
} from '../prototypes/opening-sequence/uniforms.mjs';

function card(hex){
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16));
  const data=new Uint8ClampedArray(32*32*4);
  for(let offset=0;offset<data.length;offset+=4)data.set([...rgb,255],offset);
  return {width:32,height:32,data};
}

test('T059 one unprinted rig serves every club and plain shirt',()=>{
  const bytes=encodeGLB(uniformBody());
  const gltf=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  assert.equal(gltf.meshes.length,1);
  assert.equal(gltf.skins.length,1);
  assert.equal(gltf.skins[0].joints.length,42);
  const parts=gltf.meshes[0].primitives.map(p=>p.extras.part);
  assert.equal(parts.length,33);
  for(const part of ['kit','head','shorts'])assert.equal(parts.filter(x=>x===part).length,1);
  assert.ok(!parts.includes('print'));
  assert.equal(gltf.animations?.length??0,0);
  assert.equal(clubKits.length,59);
  assert.equal(solidKits.length,24);
  assert.equal(new Set([...clubKits,...solidKits].map(k=>k.id)).size,83);
  for(const kit of clubKits){
    assert.equal(findClub(kit.club),kit);
    assert.equal(findClub(kit.label),kit);
    assert.equal(resolveUniform({name:'A',club:kit.club,number:99}).kit,kit);
    assert.equal(resolveUniform({name:'B',club:kit.club,number:0}).kit,kit);
    assert.ok(Object.isFrozen(kit));
  }
});

// Keep these observed spellings independent of the kit alias registry.
const renamed=[
  ['Aston RB','Aston Villa','AVL'],['Brighton WB','Brighton & Hove Albion','BHA'],
  ['Brugge BZ','Club Brugge KV','BRU'],['Chelsea B','Chelsea FC','CHE'],
  ['Genova RB','Genoa CFC','GEN'],['Liverpool R','Liverpool FC','LIV'],
  ['Madrid Chamartin B','Real Madrid','RMA'],['Madrid Rosas RB','Atlético Madrid','ATM'],
  ['Manchester B','Manchester City','MCI'],['Nottingham RW','Nottingham Forest','NFO'],
  ['Piemonte BN','Juventus','JUV'],['Tottenham WB','Tottenham Hotspur','TOT'],
  ['Valencia BN','Valencia CF','VAL'],['Vasco Gipuzkoa AB','Real Sociedad','RSO'],
  ['Venezia ANV','Venezia FC','VEN'],['Villarreal A','Villarreal CF','VIL']
];

test('T059 each game alias and real club share one home shirt and crest key',()=>{
  for(const [alias,club,id] of renamed){
    const kit=findClub(club);
    assert.equal(kit?.id,id,club);
    assert.equal(findClub(alias),kit,alias);
    const player=resolveUniform({name:'Example',team:alias});
    assert.equal(player.source,'club');
    assert.equal(player.kit,kit);
    assert.equal(player.club,club);
  }
});

test('T059 recognise exact club aliases without matching a different club or a country',()=>{
  for(const [alias,id] of [
    ['바르셀로나','BAR'],['Barça','BAR'],[' FC 바르셀로나 ','BAR'],
    ['Paris SG','PSG'],['Paris FC','PFC'],['Inter Miami','MIA'],['Manchester R','MUN'],
    ['Internazionale Milano','INT'],['토트넘','TOT'],['아스날','ARS'],['Fenerbahçe SK','FEN'],
    ['Amed SFK','AMD'],['Besiktas JK','BJK'],['Kasimpasa SK','KAS'],['Kasımpaşa SK','KAS'],
    ['Trabzonspor','TRA'],['Botafogo FR','BOT'],['Chapecoense AF','CHA'],['Cruzeiro EC','CRU'],
    ['Fluminense FC','FLU'],['SE Palmeiras','PAL'],['Sao Paulo F.C.','SAO'],
    ['FC TOKYO','FCT'],['Fagiano Okayama','FAG'],['Kawasaki Frontale','KAW'],
    ['Shimizu S-Pulse','SHI'],['Urawa Reds','URA'],['Urawa Red Diamonds','URA'],['Vissel Kobe','VIS']
  ])assert.equal(findClub(alias)?.id,id,alias);
  for(const miss of ['CHE','POR','Paris','Paris FC B','FC Barcelona B','Nottingham',
    'Nottingham County','Cercle Brugge','Vasco Gipuzkoa AB II','Real Sociedad B',
    'Manchester','Urawa Reds Ladies','Kasımpaşa U19','Spain','',null])assert.equal(findClub(miss),null,miss);
});

test('T059 local kit takes precedence, otherwise select the closest colour on this card',()=>{
  for(const kit of solidKits){
    const input={name:'Test',club:'Unlisted',color:'#222222'};
    const choice=resolveUniform(input,{image:card(kit.main)});
    assert.equal(choice.kit,kit);
    assert.equal(choice.source,'card');
    assert.equal(kit.main,kit.shorts);
    assert.equal(kit.main,kit.socks);
    assert.notEqual(kit.main,kit.ink);
  }
  const input={...samples[0],color:'#ff8800'};
  const image=card('#225cd6');
  assert.equal(resolveUniform(input,{image}).kit.id,'BAR');
  assert.equal(resolveUniform(input,{image,kitId:'ARS'}).kit.id,'ARS');
  assert.equal(resolveUniform(input,{image,kitId:'solid-0'}).kit.id,'solid-0');
  assert.equal(resolveUniform({name:'Test',color:'#f28324'}).kit.label,'오렌지');
  assert.equal(resolveUniform({name:'Test'}).kit.label,'틸');
});

test('T059 sampled teams resolve by card ID and never assign a demo number',()=>{
  const source=JSON.parse(readFileSync(new URL('../data/research/current-catalog-observations.json',import.meta.url),'utf8'));
  const metadata=cardMetadata(source);
  const snapshot={players:Object.keys(metadata).map(id=>({id,name:'Same Name',position:'GK'}))};
  const image=card('#225cd6');
  const kits=new Set(),aliases=new Set(renamed.map(([name])=>name));
  let aliasCards=0;
  assert.equal(snapshot.players.length,79);
  for(const {id} of snapshot.players){
    const profile=snapshotUniform(snapshot,{kind:'special',cardId:id},{metadata,image});
    assert.equal(profile.source,'club',metadata[id].team);
    kits.add(profile.kit.id);
    if(aliases.has(metadata[id].team))aliasCards++;
    assert.equal(profile.number,null);
  }
  assert.equal(kits.size,48);
  assert.equal(aliases.size,16);
  assert.equal(aliasCards,22);
});
