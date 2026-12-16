import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBatchOpening } from '../prototypes/opening-sequence/single-result.mjs';
import { orderSimulatorResults } from '../services/efsimulator-app/lib/simulator/result-order.mjs';

const largeId='90071992547409931';
const player=(id,playerType,overallRating,name='Player '+id)=>Object.freeze({
  id,name,slug:'example',position:'CF',overallRating,playerType,
  playingStyle:null,playingStyleDefensive:null,imageUrl:'https://efimg.com/'+id+'.png'
});
const snapshot=(...players)=>Object.freeze({players:Object.freeze(players)});
const ten=(...ids)=>Object.freeze({
  id:'saved:ten',roundId:'saved:round:1',roundNumber:1,commandId:'ten',
  count:10,coinCost:900,acknowledged:false,createdAt:'2026-12-16T18:00:00Z',
  results:Object.freeze(Array.from({length:10},(_,i)=>Object.freeze(
    ids[i]==null?{kind:'standard'}:{kind:'special',cardId:ids[i]})))
});
const saved=snapshot(
  player('12',5,104),player('003',7,82),player('28',8,102),player(largeId,7,83),
  player('15',3,115),player('4',6,120),player('3',7,82),player('51',99,125)
);
const batch=ten(null,'51','12','3','28','4','003','15',null,largeId);
const metadata={ [largeId]:{team:'Vasco Gipuzkoa AB',number:10,shirtName:'DEMO'} };

test('T059 ten-card display order uses the committed roster, preserves acquisition and presents Big Time first',async()=>{
  const events=[];
  const run=createBatchOpening(saved,batch,{metadata,onFinish:e=>events.push(e)});
  const {entry}=run;
  assert.equal(run.phase,'preparing');
  assert.equal(entry.mode,'special');
  assert.equal(entry.snapshot,saved);
  assert.equal(entry.batch,batch);
  assert.ok(Object.isFrozen(entry)&&Object.isFrozen(entry.ordered));
  assert.deepEqual(entry.ordered,orderSimulatorResults(batch.results,saved.players));
  assert.deepEqual(entry.ordered.map(row=>row.acquisitionIndex),[9,6,3,2,4,7,5,1,0,8]);
  for(const row of entry.ordered){
    assert.ok(Object.isFrozen(row));
    assert.equal(row.result,batch.results[row.acquisitionIndex]);
    assert.equal(row.player,saved.players.find(p=>p.id===row.result.cardId));
  }
  assert.equal(entry.acquisitionIndex,9);
  assert.equal(entry.result,batch.results[9]);
  assert.equal(entry.cardId,largeId);
  assert.equal(entry.player,saved.players[3]);
  const pending=run.prepare();
  assert.equal(pending,run.prepare());
  const profile=await pending;
  assert.ok(Object.isFrozen(profile));
  assert.equal(profile.cardId,largeId);
  assert.equal(profile.grade,'Big Time');
  assert.equal(profile.kit.id,'RSO');
  assert.equal(profile.number,10);
  assert.equal(run.phase,'playing');
  assert.equal(run.finish(),true);
  assert.equal(run.finish('skip'),false);
  assert.equal(events.length,1);
  assert.equal(events[0].ordered,entry.ordered);
  assert.equal(events[0].profile,profile);
  assert.equal(events[0].reason,'complete');
});

test('T059 numeric types alone grant priority and unresolved specials keep their original IDs',async()=>{
  const source=snapshot(
    player('1',7,112),player('1',7,113,''),player('2',7,102,'  '),player('3','7',110),
    player('4',6,77),player('5',99,90),player(6,7,109),player('7',6,'120')
  );
  const input=ten('1',null,'3','2','6','4','5','7','8');
  const run=createBatchOpening(source,input);
  assert.equal(run.entry.mode,'special');
  assert.equal(run.entry.cardId,'4');
  assert.deepEqual(run.entry.ordered.map(r=>r.acquisitionIndex),[5,7,2,6,0,3,4,8,1,9]);
  for(const row of run.entry.ordered.slice(4,8)){
    assert.equal(row.result.kind,'special');
    assert.equal(row.player,undefined);
    assert.equal(row.result,input.results[row.acquisitionIndex]);
  }
  assert.equal((await run.prepare()).grade,'Highlight');
  run.finish();
  const neutral=createBatchOpening(source,ten('1','5','8'));
  assert.equal(neutral.entry.cardId,'5');
  const profile=await neutral.prepare();
  assert.equal(profile.playerType,99);
  assert.equal(profile.grade,'등급 미확인');
  neutral.finish();
});

test('T059 all standards play an anonymous stage without reading the roster, artwork or shirt metadata',async()=>{
  const input=ten(),events=[];
  const source={get players(){assert.fail('Anonymous draws need no players');}};
  const run=createBatchOpening(source,input,{onFinish:e=>events.push(e),
    readImage:()=>assert.fail('Unexpected card read'),metadata:new Proxy({},{get(){assert.fail('Unavailable');}})});
  assert.equal(run.entry.mode,'standard');
  assert.equal(run.entry.ordered.length,10);
  for(const [i,row] of run.entry.ordered.entries()){
    assert.equal(row.result,input.results[i]);
    assert.equal(row.player,undefined);
    assert.equal(row.acquisitionIndex,i);
  }
  for(const key of ['player','cardId','acquisitionIndex','result'])assert.ok(!Object.hasOwn(run.entry,key));
  const profile=await run.prepare();
  assert.ok(Object.isFrozen(profile));
  assert.deepEqual(profile,{standard:true});
  assert.equal(run.phase,'playing');
  run.finish();
  assert.equal(events.length,1);
  assert.equal(events[0].profile,profile);
  assert.equal(events[0].reason,'complete');
});

test('T059 no resolved special ends as missing, even with nine anonymous cards',async()=>{
  const input=ten(null,null,'7');
  for(const source of [null,{},snapshot(),snapshot(player('7',5,80),player('7',7,90)),snapshot(player('7',7,99,'<>'))]){
    const events=[];
    const run=createBatchOpening(source,input,{onFinish:e=>events.push(e)});
    assert.equal(run.entry.mode,'missing');
    assert.equal(run.entry.ordered.length,10);
    assert.equal(run.entry.ordered[0].result,input.results[2]);
    assert.equal(run.entry.ordered[0].player,undefined);
    assert.equal(run.entry.cardId,undefined);
    assert.equal(await run.prepare(),null);
    assert.equal(run.finish('skip'),false);
    assert.equal(events.length,1);
    assert.equal(events[0].reason,'missing');
    assert.equal(events[0].profile,null);
  }
});

test('T059 ten-card route rejects malformed, sparse and duplicate acquisitions before reading a player',async()=>{
  const cases=[null,{},ten('1','1'),{...batch,count:'10'},{...batch,count:1},
    {...batch,results:batch.results.slice(1)},{...batch,results:Array(10)}];
  for(const bad of [null,[],{kind:'unrecognised'},{kind:'standard',cardId:undefined},
    {kind:'standard',name:'Added'},{kind:'special',cardId:7},{kind:'special',cardId:'7x'},
    {kind:'special',cardId:'7',grade:7}]){
    cases.push({...batch,results:[...batch.results.slice(0,9),bad]});
  }
  for(const input of cases){
    const source={get players(){assert.fail('Unexpected roster access');}},events=[];
    const run=createBatchOpening(source,input,{onFinish:e=>events.push(e)});
    assert.equal(run.entry.mode,'invalid');
    assert.deepEqual(run.entry.ordered,[]);
    assert.ok(Object.isFrozen(run.entry.ordered));
    assert.equal(await run.prepare(),null);
    assert.equal(run.phase,'finished');
    assert.equal(events.length,1);
    assert.equal(events[0].batch,input);
    assert.equal(events[0].reason,'invalid');
  }
});

test('T059 early or late skip, Escape, cancellation, reduced motion and errors finish each ten once',async()=>{
  for(const input of [batch,ten()])for(const ready of [false,true]){
    for(const reason of ['skip','escape','cancel','reduced','error']){
      const controller=new AbortController(),events=[];
      const run=createBatchOpening(saved,input,{metadata,signal:controller.signal,onFinish:event=>{
        events.push(event);
        assert.equal(run.finish(),false);
      }});
      const preparation=run.prepare();
      const profile=ready?await preparation:null;
      if(reason==='cancel')controller.abort();
      else assert.equal(run.finish(reason),true);
      controller.abort();
      assert.equal(await preparation,profile);
      assert.equal(await run.prepare(),null);
      assert.equal(events.length,1);
      assert.equal(events[0].batch,input);
      assert.equal(events[0].ordered,run.entry.ordered);
      assert.equal(events[0].profile,profile);
      assert.equal(events[0].reason,reason);
    }
  }
});

test('T059 only the representative loads and an aborted ten cannot change the next playback',async()=>{
  const events=[],reads=[];
  let release,signal;
  const onFinish=e=>events.push(e);
  const run=createBatchOpening(saved,batch,{onFinish,readImage:(url,s)=>{
    reads.push(url);
    signal=s;
    s.addEventListener('abort',()=>run.finish('error'));
    return new Promise(resolve=>{release=resolve;});
  }});
  const pending=run.prepare();
  await Promise.resolve();
  assert.deepEqual(reads,[saved.players[3].imageUrl]);
  assert.equal(run.finish('cancel'),true);
  assert.equal(signal.aborted,true);
  const replay=createBatchOpening(saved,batch,{onFinish,metadata});
  const profile=await replay.prepare();
  release(null);
  assert.equal(await pending,null);
  assert.equal(replay.phase,'playing');
  replay.finish();
  assert.deepEqual(events.map(e=>e.reason),['cancel','complete']);
  assert.equal(events[0].profile,null);
  assert.equal(events[1].profile,profile);
  assert.equal(events[1].cardId,largeId);
});
