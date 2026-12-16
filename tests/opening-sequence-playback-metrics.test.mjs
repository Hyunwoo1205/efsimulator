import test from 'node:test';
import assert from 'node:assert/strict';
import {createMeter} from '../prototypes/opening-sequence/playback-metrics.mjs';
import {START,cardAt} from '../prototypes/opening-sequence/camera.mjs';
import {composedCard} from '../prototypes/opening-sequence/composition.mjs';

const empty={count:0,p95:null,max:null,over50:0,over100:0};
function uniform(hz,duration=19,speed=1,wide=false){
  const meter=createMeter({wide}),ticks=duration*hz/speed;
  for(let i=0;i<=ticks;i++)assert.ok(meter.sample(321.5+i*1000/hz,i*speed/hz));
  return meter.report();
}

test('T059 playback counts wall time gaps and clip windows independently at 30/60 Hz',()=>{
  for(const hz of [30,60]){
    const row=uniform(hz);
    assert.equal(row.frames,19*hz+1);
    assert.equal(row.overall.count,19*hz);
    assert.equal(row.volley.count,Math.ceil(13.63*hz)-Math.floor(11.08*hz));
    assert.equal(row.reveal.count,hz/5);
    assert.equal(row.fadeFrames,hz===30?3:7);
    for(const stats of [row.overall,row.volley,row.reveal]){
      assert.ok(Math.abs(stats.p95-1000/hz)<1e-8);
      assert.ok(Math.abs(stats.max-1000/hz)<1e-8);
      assert.equal(stats.over50+stats.over100,0);
    }
  }
  const slow=uniform(60,19,.25);
  assert.equal(slow.frames,4561);
  assert.ok(Math.abs(slow.overall.p95-1000/60)<1e-8);
  assert.equal(slow.reveal.count,48);
  const standard=uniform(60,4.2);
  assert.equal(standard.overall.count,252);
  assert.deepEqual(standard.volley,empty);
  assert.deepEqual(standard.reveal,empty);
  assert.equal(standard.fadeFrames,0);
});

test('T059 playback uses nearest rank and strict 50/100 ms thresholds without rounding noise',()=>{
  const meter=createMeter();
  let ms=0;
  meter.sample(ms,0);
  const gaps=[...Array(16).fill(10),50+1e-7,51,100+1e-7,116];
  for(const gap of gaps){
    ms+=gap;
    meter.sample(ms,ms/1000);
  }
  const row=meter.report();
  const {p95,...stats}=row.overall;
  assert.ok(Math.abs(p95-(100+1e-7))<1e-10);
  assert.deepEqual(stats,{count:20,max:116,over50:3,over100:1});
  assert.equal(meter.sample(ms+250,1),true);
  assert.equal(meter.report().overall.p95,116);
  assert.equal(row.overall.max,116);
});

test('T059 playback records a skipped volley or reveal and excludes edge-only touches',()=>{
  const meter=createMeter();
  for(const t of [11,11.08,13.63,13.64,14.7,14.9,15])meter.sample(Math.round(t*1000),t);
  const row=meter.report();
  assert.deepEqual(row.volley,{count:1,p95:2550,max:2550,over50:1,over100:1});
  assert.deepEqual(row.reveal,{count:1,p95:200,max:200,over50:1,over100:1});
  assert.equal(row.fadeFrames,0);
  const shared=createMeter();
  shared.sample(0,11);
  shared.sample(4000,15);
  const both=shared.report();
  assert.equal(both.overall.count,1);
  assert.equal(both.volley.max,4000);
  assert.equal(both.reveal.max,4000);
});

test('T059 playback counts callbacks strictly inside each camera opacity ramp',()=>{
  for(const wide of [true,false]){
    const meter=createMeter({wide});
    let visible=0;
    for(let ms=14700;ms<=14900;ms++){
      const time=ms/1000;
      const {opacity}=wide?cardAt(START+time):composedCard(START+time,9/16);
      if(opacity>0&&opacity<1)visible++;
      meter.sample(ms,time);
    }
    assert.equal(meter.report().fadeFrames,wide?25:119);
    assert.equal(meter.report().fadeFrames,visible);
  }
});

test('T059 playback ignores malformed or stale timestamps and bounds retained samples',()=>{
  const meter=createMeter();
  assert.deepEqual(meter.report(),{frames:0,overall:empty,volley:empty,reveal:empty,fadeFrames:0});
  assert.equal(meter.sample(-1,0),false);
  assert.equal(meter.sample(100,1),true);
  for(const pair of [[101,NaN],[Infinity,2],[99,2],[100,2],[101,1],[110,.8],[115,22]]){
    assert.equal(meter.sample(...pair),false);
  }
  assert.deepEqual(meter.report().overall,empty);
  assert.ok(meter.sample(120,1.02));
  assert.deepEqual(meter.report().overall,{count:1,p95:20,max:20,over50:0,over100:0});
  const stream=createMeter();
  for(let i=0;i<70000;i++)stream.sample(i,i/10000);
  const row=stream.report();
  assert.equal(row.frames,65536);
  assert.equal(row.overall.count,row.frames-1);
  assert.equal(stream.sample(70001,10),false);
});
