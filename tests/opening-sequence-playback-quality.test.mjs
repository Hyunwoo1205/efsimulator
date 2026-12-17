import test from 'node:test';
import assert from 'node:assert/strict';
import {drawingSize,nextLevel,createAdaptiveQuality} from '../prototypes/opening-sequence/playback-quality.mjs';
import {createPlaybackPanel} from '../prototypes/opening-sequence/playback-panel.mjs';

test('T059 high retains the original three resolution bounds at every aperture',()=>{
  for(const ratio of [894/398,16/9,4/3,9/16])for(const width of [280,390,679,680,960,1440]){
    for(const dpr of [1,1.25,2,3])for(const [playing,drag] of [[false,false],[true,false],[false,true]]){
      const cap=drag?894:playing?(width<680?900:1100):1788;
      const w=Math.round(Math.min(cap,ratio*cap,width*dpr));
      const ref=drawingSize(width,ratio,dpr,playing,drag,'high');
      assert.deepEqual(ref,{w,h:Math.round(w/ratio)});
      for(const [level,fraction] of [['balanced',.64],['low',.36]]){
        const size=drawingSize(width,ratio,dpr,playing,drag,level);
        const pixels=size.w*size.h/(ref.w*ref.h);
        assert.ok(Math.abs(pixels-fraction)<.012);
        assert.ok(Math.abs(size.w/size.h-ratio)<.015);
      }
    }
  }
});

test('T059 automatic policy requires a full sample and changes only by one level',()=>{
  for(const level of ['high','balanced','low']){
    for(const stats of [{count:29,p95:200},{count:30,p95:35},{count:1140,p95:1000/30}])
      assert.equal(nextLevel(level,stats),level);
    assert.equal(nextLevel(level,{count:30,p95:35.01}),level==='high'?'balanced':'low');
  }
});

function fixture(coarse=true){
  const nodes={};
  let now=500;
  const panel=createPlaybackPanel({getElementById:id=>nodes[id]??={}},{
    coarse,now:()=>now,resources:()=>({geometries:25,textures:9}),repaint(){}
  });
  panel.ready(600);
  const run=(gap,change={})=>{
    now+=23000;
    panel.begin({start:0,speed:1,view:'film',mode:'mixed',aspect:'9:16',stage:'auto',...change});
    const size=panel.size(390,9/16,3,true,false);
    const start=now;
    now+=49;
    for(let i=0;i<=Math.ceil(19000/gap);i++){
      panel.sample(start+gap*i,Math.min(19,gap*i/1000));
    }
    panel.complete();
    return size;
  };
  return {nodes,panel,run};
}

test('T059 desktop and touch share one adaptive policy; fixed choices persist through slow runs',()=>{
  for(const touch of [false,true]){
    const {panel,nodes,run}=fixture(touch);
    const initial='high';
    run(40);
    const first=panel.report().first;
    assert.equal(first.level,initial);
    assert.equal(first.firstCallbackMs,49);
    assert.equal(first.setting,'auto');
    assert.equal(first.overall.p95,40);
    assert.equal(nodes.measurementCount.textContent,'1회 완료');
    run(40);
    assert.equal(panel.report().recent[1].level,'balanced');
    run(20);
    assert.equal(panel.report().recent[2].level,'low');
    for(const fixed of ['high','low','balanced']){
      nodes.quality.value=fixed;nodes.quality.onchange();
      run(100);run(100);
      assert.ok(panel.report().recent.slice(-2).every(r=>r.level===fixed&&r.setting===fixed));
    }
    nodes.quality.value='auto';nodes.quality.onchange();
    run(20);
    assert.equal(panel.report().recent.at(-1).level,initial);
  }
});

test('T059 first run and last twenty valid completions are distinct and stay in the tab',()=>{
  const {panel,nodes,run}=fixture();
  for(const options of [{start:2.4},{speed:.25},{view:'face'},{mode:null}])run(100,options);
  assert.equal(panel.report().total,0);
  assert.ok(nodes.saveStats.disabled);
  for(let i=0;i<24;i++)run(20);
  const x=panel.report();
  assert.equal(x.total,24);
  assert.equal(x.first.number,1);
  assert.equal(x.readyMs,600);
  assert.equal(x.recent.length,20);
  assert.equal(x.recent[0].number,5);
  assert.equal(x.recent[19].resources.textures,9);
  assert.ok(!nodes.saveStats.disabled);
  nodes.clearStats.onclick();
  assert.equal(nodes.lastP95.textContent,'—');
  assert.equal(panel.report().recent.length,0);
  assert.equal(panel.report().first,null);
  assert.ok(nodes.saveStats.disabled);
  assert.equal(run(50).h,900);
});

test('T059 slow playback is scoped to the tab, empty/player stage and full resolution',()=>{
  const {panel,run}=fixture(true);
  assert.equal(run(50).h,900);
  assert.equal(fixture(true).run(50).h,900);
  assert.equal(run(20,{mode:'standard'}).h,900);
  assert.equal(run(40).h,720);
  assert.equal(panel.size(390,9/16,3,false,false,'mixed').h,drawingSize(390,9/16,3,false,false,'high').h);
  assert.equal(run(20,{mode:'standard'}).h,900);
  const auto=createAdaptiveQuality();
  const mixed=auto.key('mixed',9/16,390,3);
  auto.finish(mixed,'high',{count:100,p95:36});
  assert.equal(auto.levelFor(auto.key('single',9/16,390,3)),'balanced');
  assert.equal(auto.levelFor(auto.key('mixed',16/9,390,3)),'high');
  assert.equal(auto.levelFor(auto.key('mixed',9/16,390,1)),'high');
  assert.equal(auto.levelFor(auto.key('standard',9/16,390,3)),'high');
});

test('T059 recovery needs two fast full runs per step, and a single late frame stays high',()=>{
  const {panel,run}=fixture();
  panel.begin({start:0,speed:1,view:'film',mode:'mixed',aspect:'9:16'});
  panel.size(390,9/16,3,true,false);
  for(let i=0;i<=100;i++)panel.sample(20*i+(i>=50?150:0),i*.19);
  panel.complete();
  assert.equal(panel.report().first.overall.p95,20);
  const heights=[40,40,20,30,25,25,20,20,20].map(gap=>run(gap).h);
  assert.deepEqual(heights,[900,720,540,540,540,540,720,720,900]);
});
