import test from 'node:test';
import assert from 'node:assert/strict';
import { uniformBody } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { decode, deform, deformationViews, unpackBase64 } from '../prototypes/opening-stage3/player.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';
import { animateFace, expression } from '../prototypes/opening-sequence/expression.mjs';
import { ballInsert, lens } from '../prototypes/opening-sequence/camera.mjs';
import { aisleCount, aisleJets } from '../prototypes/opening-sequence/aisle.mjs';
import { createCostSummary, createFrameCost, sameImage } from '../prototypes/opening-sequence/render-cost.mjs';
import { createPlaybackPanel } from '../prototypes/opening-sequence/playback-panel.mjs';

test('T059 separate wall times and add both the portrait and scene draws',()=>{
  let t=50;
  const cost=createFrameCost(()=>t);
  for(const triangles of [40242,88000]){
    t+=1;cost.mark('model');
    t+=2;cost.submitted({calls:3,triangles});
    t+=5;cost.copied();
  }
  t+=4;cost.mark('post');
  assert.deepEqual(cost.frame,{model:2,webgl:4,copy:10,post:4,
    calls:6,triangles:128242,copies:2,postImages:0,passes:2});
  const run=createCostSummary();
  assert.equal(run.report(),null);
  run.sample({reused:true});
  assert.equal(run.report().timing.webgl.p95,null);
  for(let i=1;i<=20;i++)run.sample({...cost.frame,copy:i});
  const r=run.report();
  assert.equal(r.requests,21);
  assert.equal(r.drawn,20);
  assert.equal(r.reused,1);
  assert.deepEqual(r.timing.copy,{mean:10.5,p95:19});
  assert.equal(r.first.copy,1);
  assert.equal(r.totals.calls,120);
  assert.equal(r.totals.copies,40);
});

test('T059 reuse only the last completed image with all inputs unchanged',()=>{
  const profile={cardId:'a'};
  const args=[7.5,304,540,'film',profile,true,'auto',9/16];
  const keys=['s','w','h','view','profile','linkedFace','preview','aspect'];
  const previous=Object.fromEntries(keys.map((key,i)=>[key,args[i]]));
  assert.equal(sameImage(null,...args),false);
  assert.equal(sameImage(previous,...args),true);
  [7.501,305,541,'front',{...profile},false,'epic',4/3].forEach((value,i)=>{
    const next=args.slice();next[i]=value;
    assert.equal(sameImage(previous,...next),false,keys[i]);
  });
});

test('T059 the ball cut needs no pose and both adjacent shots do',()=>{
  assert.equal(ballInsert(6.89-1e-8),false);
  assert.equal(ballInsert(6.89),true);
  assert.equal(ballInsert(8.66-1e-8),true);
  assert.equal(ballInsert(8.66),false);
  for(let i=6890;i<8660;i++){
    const s=i/1000;
    assert.equal(lens(s).studio,true);
    assert.deepEqual(lens(s),lens(s,[100,10,20],[-100,-10,-20],27));
  }
});

test('T059 the entrance omits only rows rejected before ignition, including reverse seeks',()=>{
  const n=898;
  for(const s of [13.45,5.64,4,3,6.88,3.12,13.4]) {
    const pairs=aisleCount(s,n)/n;
    assert.equal(pairs,s>10?6:aisleJets.filter(([,start])=>start<=s).length);
  }
  for(const [,start] of aisleJets)for(const dt of [-1e-4,-1e-8,0,1e-8,1e-4]){
    const s=start+dt;
    for(const [,on] of aisleJets.slice(aisleCount(s,n)/n)){
      assert.ok(Math.fround(s)<=Math.fround(on));
    }
  }
  for(let i=0;i<3890;i++){
    const s=3+i/1000;
    const count=aisleCount(s,n);
    assert.ok(count>=0&&count<=n*6&&count%n===0);
    assert.ok(aisleJets.slice(count/n).every(([,on])=>Math.fround(s)<=Math.fround(on)));
  }
});

test('T059 direct pose writes match independent buffers across blinks, the kick and seeks',()=>{
  const glb=encodeGLB(uniformBody());
  const bytes=unpackBase64(glb.toString('base64'));
  assert.deepEqual(bytes,new Uint8Array(glb));
  const model=decode(bytes),{parts}=model,reference=[];
  const size=parts.reduce((n,p)=>n+p.positions.length,0);
  const pos=new Float32Array(size),norm=new Float32Array(size);
  const output=deformationViews(parts,pos,norm);
  for(const s of [3,4.67,8.66,13.47,14.50,15.25,17.711,19.53,22,3]){
    const {frame}=perform(model,s),state=expression(s);
    deform(model,frame,reference);
    deform(model,frame,output);
    let at=0;
    for(let i=0;i<parts.length;i++){
      for(const part of [reference[i],output[i]])animateFace(part,parts[i],frame.skin[5],state);
      const end=at+parts[i].positions.length;
      assert.equal(output[i].positions.buffer,pos.buffer);
      assert.equal(output[i].normals.buffer,norm.buffer);
      assert.deepEqual(pos.subarray(at,end),reference[i].positions);
      assert.deepEqual(norm.subarray(at,end),reference[i].normals);
      at=end;
    }
    assert.equal(at,size);
  }
});

test('T059 preparation is separate and cancelled runs cannot contaminate playback work',()=>{
  const nodes={};
  const panel=createPlaybackPanel({getElementById:id=>nodes[id]??={}},{
    coarse:true,now:()=>0,resources:()=>({}),repaint(){}
  });
  const draw={model:1,webgl:2,copy:3,post:0,calls:6,triangles:20,copies:1,passes:1,postImages:0};
  panel.ready(500,{contextMs:12,assetsMs:287,sceneMs:90},draw);
  const begin=()=>{
    panel.begin({start:0,speed:1,view:'film',mode:'standard',aspect:'9:16'});
    panel.size(390,9/16,3,true,false);
    panel.sample(0,0);
  };
  begin();panel.record({...draw,webgl:999});panel.cancel();
  begin();panel.record(draw);panel.record({reused:true});
  panel.sample(4200,4.2);panel.complete();
  const {startup,first}=panel.report();
  assert.equal(startup.assetsMs,287);
  assert.equal(startup.firstDraw.copy,3);
  assert.equal(first.renderCost.drawn,1);
  assert.equal(first.renderCost.reused,1);
  assert.equal(first.renderCost.timing.webgl.p95,2);
  assert.equal(first.renderCost.totals.postImages,0);
  assert.equal(nodes.meancopy.textContent,'3.0 ms');
  nodes.clearStats.onclick();
  assert.equal(nodes.meancopy.textContent,'—');
  assert.equal(nodes.initcopy.textContent,'3.0 ms');
  assert.equal(panel.report().first,null);
});
