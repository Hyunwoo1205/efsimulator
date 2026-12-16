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
  assert.equal(clubKits.length,36);
  assert.equal(solidKits.length,24);
  assert.equal(new Set([...clubKits,...solidKits].map(k=>k.id)).size,60);
  for(const kit of clubKits){
    assert.equal(findClub(kit.club),kit);
    assert.equal(findClub(kit.label),kit);
    assert.equal(resolveUniform({name:'A',club:kit.club,number:99}).kit,kit);
    assert.equal(resolveUniform({name:'B',club:kit.club,number:0}).kit,kit);
    assert.ok(Object.isFrozen(kit));
  }
});

test('T059 recognise exact club aliases without matching a different club or a country',()=>{
  for(const [alias,id] of [
    ['바르셀로나','BAR'],['Barça','BAR'],[' FC 바르셀로나 ','BAR'],
    ['Paris SG','PSG'],['Madrid Chamartin B','RMA'],['Inter Miami','MIA'],
    ['Internazionale Milano','INT'],['토트넘','TOT'],['아스날','ARS'],['Fenerbahçe SK','FEN']
  ])assert.equal(findClub(alias)?.id,id);
  for(const miss of ['CHE','POR','Paris FC','FC Barcelona B','Nottingham RW','',null])assert.equal(findClub(miss),null);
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
  const count={club:0,card:0};
  for(const {id} of snapshot.players){
    const profile=snapshotUniform(snapshot,{kind:'special',cardId:id},{metadata,image});
    count[profile.source]++;
    assert.equal(profile.number,null);
    if(profile.source==='card')assert.equal(profile.kit.main,'#225cd6');
  }
  assert.deepEqual(count,{club:54,card:25});
});
