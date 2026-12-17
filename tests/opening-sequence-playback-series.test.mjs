import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlaybackPanel } from '../prototypes/opening-sequence/playback-panel.mjs';

function fixture(){
  const elements={};
  const el=id=>elements[id]??={};
  const engine=createPlaybackPanel({getElementById:el},{
    now:()=>7,resources:()=>({geometries:50,heapBytes:null,canvases:2}),repaint(){}
  });
  let starts=0;
  function begin(){
    starts++;
    engine.begin({start:0,speed:1,view:'film',mode:'mixed',aspect:'9:16',stage:'auto'});
    engine.size(390,9/16,3,true,false,'mixed');
  }
  const series=engine.attachSeries({condition:()=>({key:'portrait'}),begin,pause:engine.cancel});
  function round(gap=20,n=100){
    for(let i=0;i<=n;i++)engine.sample(i*gap,i*19/n);
    if(series.finish(engine.complete()))begin();
  }
  return {el,begin,round,engine,series,starts:()=>starts};
}

test('T059 separate series export keeps its own 21 rounds through unrelated manual plays',()=>{
  const {el,engine,round,begin,starts}=fixture();
  begin();round();
  el('heatStart').value='warm';
  el('repeatStart').onclick();
  for(let i=0;i<3;i++)round(40);
  el('repeatPause').onclick();
  const partial=engine.report();
  assert.equal(partial.series.status,'paused');
  assert.equal(partial.series.records.length,3);
  assert.equal(partial.series.heatStart,'warm');
  assert.equal(partial.series.interruptions,1);
  assert.deepEqual(partial.series.records.map(x=>x.level),['high','balanced','low']);
  begin();round();
  el('repeatStart').onclick();
  for(let i=0;i<18;i++)round();
  assert.equal(starts(),24); // 21 complete, one paused, two unrelated
  el('heatEnd').value='hot';
  const all=JSON.parse(JSON.stringify(engine.report()));
  assert.equal(all.total,23);assert.equal(all.recent.length,20);
  assert.equal(all.series.status,'complete');
  assert.equal(all.series.heatEnd,'hot');
  assert.deepEqual(all.series.records.map(r=>r.number),[2,3,4,...Array.from({length:18},(_,i)=>6+i)]);
  assert.ok(all.series.records.every(r=>r.resources.heapBytes===null));
  assert.equal(partial.series.records.length,3);
  assert.equal(all.series.records.at(-1).level,'high');
  el('repeatClear').onclick();
  assert.equal(engine.report().series.status,'idle');
  assert.equal(engine.report().total,23);
});

test('T059 a partial run or fewer than 30 gaps cannot count as a series completion',()=>{
  const {el,engine,round,series,starts}=fixture();
  el('heatStart').value='not-a-temperature';
  el('repeatStart').onclick();el('repeatStart').onclick();
  assert.equal(starts(),1);
  el('repeatClear').onclick();assert.ok(series.running);
  round(1000,19);
  assert.equal(engine.report().total,0);
  assert.equal(engine.report().series.heatStart,'unknown');
  assert.equal(engine.report().series.status,'paused');
  assert.equal(engine.report().series.records.length,0);
  assert.equal(starts(),1);
  el('repeatStart').onclick();
  engine.sample(0,0);engine.sample(30,.03);engine.cancel();engine.cancel();
  assert.equal(engine.report().series.interruptions,2);
  assert.equal(engine.report().series.records.length,0);
  el('repeatStart').onclick();round(1000/30,570);
  series.fail();series.fail();
  assert.equal(engine.report().series.status,'failed');
  assert.equal(engine.report().series.interruptions,3);
  assert.equal(engine.report().series.records.length,1);
  assert.equal(el('repeatSave').disabled,false);
  assert.equal(el('repeatStart').disabled,true);
});

test('T059 record output size transitions and only anonymous scene counters across repeats',()=>{
  const {el,engine,round}=fixture();
  const counts={mode:'web',total:5,hits:4,loaded:1,stored:1,repairs:1,bytes:58456};
  engine.ready(510,null,null,{...counts,location:'private',cardId:'test'});
  engine.size(390,9/16,3,false,false,'mixed');
  el('repeatStart').onclick();
  round(20);round(40);round(20);round(20);round(20);
  const output=engine.report();
  assert.deepEqual(output.assets,counts);
  assert.deepEqual(output.series.records.map(r=>r.bufferChanges),[1,0,1,0,1]);
  output.assets.hits=999;
  assert.equal(engine.report().assets.hits,4);
  assert.ok(!('assets' in fixture().engine.report()));
  const inline=fixture().engine;
  inline.ready(330,null,null,{mode:'inline',loaded:42});
  assert.deepEqual(inline.report().assets,{mode:'inline'});
});
