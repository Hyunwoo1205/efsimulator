import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { batchCases } from '../prototypes/opening-sequence/review-batches.mjs';
import { reviewData } from '../prototypes/opening-sequence/review-packs.mjs';
import { orderSimulatorResults } from '../services/efsimulator-app/lib/simulator/result-order.mjs';

const archive=reviewData(JSON.parse(readFileSync(
  new URL('../data/research/current-catalog-observations.json',import.meta.url),'utf8')));
const keys=['mixed','special','trend','standard'];

test('T059 fixed tens keep a single original snapshot, immutable acquisition records and anonymous Standards',()=>{
  const before=structuredClone(archive);
  const cases=batchCases(archive);
  assert.deepEqual(cases.map(c=>c.id),keys);
  assert.equal(new Set(cases.map(c=>c.batch.id)).size,4);
  for(const {id,label,snapshot,batch} of cases){
    assert.ok(label.trim());
    assert.ok(archive.packs.includes(snapshot));
    assert.ok(Object.isFrozen(batch)&&Object.isFrozen(batch.results));
    assert.equal(batch.results.length,10);
    assert.deepEqual(batch,{
      id:'review:'+id,commandId:'review:'+id,roundId:'review',roundNumber:1,
      count:10,coinCost:900,createdAt:archive.observedAt,acknowledged:false,
      results:batch.results
    });
    const seen=new Set();
    for(const item of batch.results){
      assert.ok(Object.isFrozen(item));
      if(item.kind==='standard'){
        assert.deepEqual(item,{kind:'standard'});
        continue;
      }
      assert.deepEqual(item,{kind:'special',cardId:item.cardId});
      assert.match(item.cardId,/^\d+$/);
      assert.equal(snapshot.players.filter(p=>p.id===item.cardId).length,1);
      assert.ok(!seen.has(item.cardId));
      seen.add(item.cardId);
    }
  }
  assert.deepEqual(batchCases(archive),cases);
  assert.deepEqual(archive,before);
});

test('T059 original grades and pack ordering pick the eighth, ninth and tenth acquisitions or no player',()=>{
  const expected=[
    ["Magical Dribblers 22 Oct '26",'106800804376628','Raphinha',85,[8,6,6],[7,4,1,0,2,3,5,6,8,9]],
    ['Borussia Dortmund Pack 26-27','106802146570881','Felix Nmecha',85,[8,...Array(9).fill(6)],[8,4,6,2,5,0,1,7,9,3]],
    ["POTW 22 Oct '26",'52904333543847','Erling Haaland',97,Array(10).fill(3),[9,4,7,2,6,1,3,0,5,8]],
    ["Magical Dribblers 22 Oct '26",undefined,undefined,undefined,[],[0,1,2,3,4,5,6,7,8,9]]
  ];
  for(const [i,{snapshot,batch}] of batchCases(archive).entries()){
    const [title,id,name,rating,types,indexes]=expected[i];
    assert.equal(snapshot.packTitle,title);
    const display=orderSimulatorResults(batch.results,snapshot.players);
    const lead=display[0].player;
    assert.deepEqual([lead?.id,lead?.name,lead?.overallRating],[id,name,rating]);
    assert.deepEqual(display.flatMap(e=>e.player?[e.player.playerType]:[]),types);
    assert.deepEqual(display.map(e=>e.acquisitionIndex),indexes);
    for(const item of display)assert.equal(item.result,batch.results[item.acquisitionIndex]);
  }
});

test('T059 incomplete or ambiguous archives omit unavailable examples without borrowing or substituting a card',()=>{
  for(const data of [undefined,null,{}, {packs:{}},{packs:[null,{}]}])assert.deepEqual(batchCases(data),[]);
  const [{snapshot:dribblers},{snapshot:dortmund},{snapshot:potw}]=batchCases(archive);
  const available=(...packs)=>batchCases({...archive,packs}).map(c=>c.id);
  assert.deepEqual(available(potw,dortmund,dribblers),keys);
  assert.deepEqual(available({...dribblers,players:[]},dortmund,potw),['special','trend']);
  assert.deepEqual(available(dribblers,dortmund,dortmund,potw),['mixed','trend','standard']);
  const players=dribblers.players.filter(p=>p.id!=='106800804376628');
  const missing={...dribblers,players};
  assert.deepEqual(available(missing,{...dribblers,packTitle:'Other'}),['standard']);
  assert.deepEqual(available({...dortmund,players:[...dortmund.players,dortmund.players[0]]},potw),['trend']);
  assert.deepEqual(available({...potw,players:[null]},dortmund),['special']);
});
