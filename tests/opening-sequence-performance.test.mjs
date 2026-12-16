import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { decode } from '../prototypes/opening-stage3/player.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

// The full, detailed and light meshes use the same joint hierarchy.
const model=decode(buildGLB());
const id=name=>model.bones.findIndex(b=>b.name===name);
const hz=300;
const head=id('head');

test('T059 · head tracks the lifts, volley and shoulder rebound',ctx=>{
  // Angle from the head's forward (+Z) axis, independent of eye animation.
  // Leave room for the eyes to lead the head when the ball reverses course.
  for(const [start,end,limit] of [[9.44,12.36,27],[14.2,15.26,22],[15.26,16.53,29]]){
    let n=0,sum=0,peak=0;
    for(let i=Math.ceil(start*hz);i<=end*hz;i++){
      const {frame,ball}=perform(model,i/hz);
      const m=frame.skin[head],forward=[m[2],m[6],m[10]];
      const ray=ball.map((v,k)=>v-frame.points[head][k]);
      const cos=forward.reduce((v,x,k)=>v+x*ray[k],0)/Math.hypot(...ray);
      const angle=Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
      sum+=angle;
      peak=Math.max(peak,angle);
      n++;
    }
    assert.ok(sum/n<limit&&peak<40);
    ctx.diagnostic(JSON.stringify({start,end,samples:n,meanDegrees:sum/n,peakDegrees:peak}));
  }
});

test('T059 · arms decelerate after the volley and the reveal pose stays alive',ctx=>{
  const ids=model.bones.map(({name},i)=>/^(forearm|hand|\w+Tip)\./.test(name)?i:-1).filter(i=>i>=0);
  assert.equal(ids.length,14);
  let older,last,peak=0;
  for(let i=Math.ceil(14.66*hz);i<=16.8*hz;i++){
    const {points}=perform(model,i/hz).frame;
    if(older)for(const j of ids){
      const second=points[j].map((v,k)=>v-2*last[j][k]+older[j][k]);
      peak=Math.max(peak,Math.hypot(...second)*hz*hz);
    }
    older=last;
    last=points;
  }
  assert.ok(peak<35);
  const first=perform(model,18.64).frame,second=perform(model,20.24).frame;
  const sway=first.points[id('hips')][0]-second.points[id('hips')][0];
  assert.ok(sway>.008&&sway<.020);
  assert.ok(first.skin[head][2]-second.skin[head][2]>.1);
  for(const side of ['.R','.L']){
    const foot=id('foot'+side);
    assert.ok(Math.hypot(...first.points[foot].map((v,k)=>v-second.points[foot][k]))<1e-6);
  }
  ctx.diagnostic(JSON.stringify({peakAcceleration:peak,sway}));
});
