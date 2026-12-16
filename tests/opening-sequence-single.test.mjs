import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSingleOpening } from '../prototypes/opening-sequence/single-result.mjs';
import { cardMetadata } from '../prototypes/opening-sequence/card-input.mjs';

const cardId='90071992547409931';
const player=Object.freeze({
  id:cardId,name:'한 결',slug:'han',position:'RMF',overallRating:103,playerType:7,
  playingStyle:null,playingStyleDefensive:null,imageUrl:'https://efimg.com/test.png'
});
const snapshot=Object.freeze({players:Object.freeze([
  Object.freeze({...player,id:'09',position:'CF',overallRating:91}),player
])});
const batch=Object.freeze({
  id:'saved:batch:1',commandId:'1',roundId:'saved:round:1',roundNumber:1,count:1,
  coinCost:100,createdAt:'2026-12-16T12:00:00Z',acknowledged:false,
  results:Object.freeze([Object.freeze({kind:'special',cardId})])
});
const metadata=Object.freeze({[cardId]:Object.freeze({team:'Arsenal FC',shirtName:'HAN',number:19})});

function sameSelection(event){
  assert.equal(event.snapshot,snapshot);
  assert.equal(event.batch,batch);
  assert.equal(event.result,batch.results[0]);
  assert.equal(event.acquisitionIndex,0);
  assert.equal(event.cardId,cardId);
  assert.equal(event.player,player);
}

test('T059 single replay uses one stored selection for the shirt, board, card and final result',async()=>{
  const events=[];
  const run=createSingleOpening(snapshot,batch,{metadata,onFinish:event=>{
    events.push(event);
    assert.equal(run.phase,'finished');
    assert.equal(run.finish('error'),false);
  }});
  sameSelection(run.entry);
  assert.equal(run.phase,'preparing');
  const pending=run.prepare();
  assert.equal(run.prepare(),pending);
  const profile=await pending;
  assert.equal(run.phase,'playing');
  assert.equal(profile.name,player.name);
  assert.equal(profile.position,player.position);
  assert.equal(profile.rating,player.overallRating);
  assert.equal(profile.kit.id,'ARS');
  assert.equal(profile.shirtName,'HAN');
  assert.equal(profile.number,19);
  assert.equal(run.finish(),true);
  assert.equal(run.finish('skip'),false);
  assert.equal(await run.prepare(),null);
  assert.equal(events.length,1);
  sameSelection(events[0]);
  assert.equal(events[0].reason,'complete');
  assert.equal(events[0].profile,profile);
});

test('T059 observed cards resolve from nine snapshot fields and exact string IDs without reading the live roster',async()=>{
  const source=JSON.parse(readFileSync(new URL('../data/research/current-catalog-observations.json',import.meta.url),'utf8'));
  const observed=source.observations.flatMap(o=>o.verified_fields?.players_payload??[]);
  const fields=Object.keys(player);
  const players=observed.map(row=>Object.fromEntries(fields.map(key=>[key,row[key]])));
  const teams=cardMetadata(source);
  const saved={players};
  let events=0;
  for(const row of players){
    const single={...batch,id:'saved:batch:'+row.id,commandId:row.id,results:[{kind:'special',cardId:row.id}]};
    const run=createSingleOpening(saved,single,{metadata:teams,readImage:async()=>null,onFinish:event=>{
      assert.equal(event.player,row);
      assert.equal(event.result,single.results[0]);
      assert.equal(event.cardId,row.id);
      events++;
    }});
    const profile=await run.prepare();
    assert.equal(profile.name,row.name);
    assert.equal(profile.position,row.position);
    assert.equal(profile.rating,row.overallRating);
    assert.equal(profile.number,null);
    run.finish();
  }
  assert.equal(events,79);
});

test('T059 single route preserves a missing special and never animates an anonymous, ambiguous or multiple result',async()=>{
  const ten=Array.from({length:10},()=>({kind:'standard'}));
  const cases=[
    [snapshot,{...batch,count:10,results:ten},'multiple'],
    [snapshot,{...batch,results:[{kind:'standard'}]},'standard'],
    [snapshot,{...batch,results:[{kind:'special',cardId:Number(cardId)}]},'invalid'],
    [snapshot,{...batch,results:ten},'invalid'],
    [snapshot,{...batch,results:[null]},'invalid'],
    [null,batch,'missing'],
    [{players:[{...player,id:'0'+cardId}]},batch,'missing'],
    [{players:[player,{...player}]},batch,'missing'],
    [{players:[{...player,name:' '}]},batch,'missing']
  ];
  let reads=0;
  for(const [saved,input,reason] of cases){
    const events=[];
    const run=createSingleOpening(saved,input,{readImage:()=>{reads++;},onFinish:e=>events.push(e)});
    assert.equal(await run.prepare(),null);
    assert.equal(run.finish(),false);
    assert.equal(events.length,1);
    assert.equal(events[0].batch,input);
    assert.equal(events[0].reason,reason);
    assert.equal(events[0].player,undefined);
    assert.equal(events[0].profile,null);
    if(reason==='missing')assert.equal(events[0].result,batch.results[0]);
  }
  assert.equal(reads,0);
});

test('T059 skip, Escape, reduced motion, cancel and errors keep the committed result before and during playback',async()=>{
  for(const reason of ['skip','escape','reduced','cancel','error']){
    for(const ready of [false,true]){
      const events=[];
      const run=createSingleOpening(snapshot,batch,{metadata,onFinish:e=>events.push(e)});
      const profile=ready?await run.prepare():null;
      assert.equal(run.finish(reason),true);
      assert.equal(run.finish('complete'),false);
      assert.equal(await run.prepare(),null);
      assert.equal(events.length,1);
      sameSelection(events[0]);
      assert.equal(events[0].profile,profile);
      assert.equal(events[0].reason,reason);
    }
  }
});

test('T059 pending reads abort on skip or cancellation and cannot overwrite a replay of the same batch',async()=>{
  for(const reason of ['skip','escape','error','cancel']){
    const events=[];
    const controller=new AbortController();
    const onFinish=e=>events.push(e);
    let signal,release;
    const readImage=(_,s)=>{
      signal=s;
      s.addEventListener('abort',()=>first.finish('error'));
      return new Promise(resolve=>{release=resolve;});
    };
    const first=createSingleOpening(snapshot,batch,{readImage,onFinish,signal:controller.signal});
    const pending=first.prepare();
    await Promise.resolve();
    assert.equal(signal.aborted,false);
    if(reason==='cancel')controller.abort();
    else first.finish(reason);
    assert.equal(signal.aborted,true);
    const replay=createSingleOpening(snapshot,batch,{metadata,onFinish});
    const profile=await replay.prepare();
    release(null);
    assert.equal(await pending,null);
    assert.equal(first.finish(),false);
    assert.equal(replay.phase,'playing');
    replay.finish();
    assert.deepEqual(events.map(e=>e.reason),[reason,'complete']);
    assert.equal(events[0].profile,null);
    assert.equal(events[1].profile,profile);
    events.forEach(sameSelection);
  }
});

test('T059 preparation exception settles once while unavailable shirt images still allow a plain fallback',async()=>{
  const events=[];
  const onFinish=e=>events.push(e);
  const broken=createSingleOpening(snapshot,batch,{onFinish,metadata:{
    get [cardId](){throw Error('metadata unavailable');}
  }});
  assert.equal(await broken.prepare(),null);
  assert.equal(broken.finish('skip'),false);
  const plain=createSingleOpening(snapshot,batch,{onFinish,readImage:async()=>{throw Error('offline');}});
  const profile=await plain.prepare();
  assert.equal(profile.source,'default');
  assert.equal(profile.number,null);
  plain.finish();
  assert.deepEqual(events.map(e=>e.reason),['error','complete']);
  events.forEach(sameSelection);
});
