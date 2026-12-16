import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uniformBody } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { decode, deform } from '../prototypes/opening-stage3/player.mjs';
import { START, END } from '../prototypes/opening-sequence/camera.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';
import { steps } from '../prototypes/opening-sequence/walk.mjs';

const model=decode(encodeGLB(uniformBody()));
const feet={parts:model.parts.filter(p=>p.name.startsWith('boot.'))};
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const tolerance=1e-6; // metres, allowing Float32 skinning roundoff
function bottom(p){
  let y=Infinity;
  for(let j=1;j<p.length;j+=3)y=Math.min(y,p[j]);
  return y;
}

// Schedule support independently of measured height. Track the actual pivot
// studs during a roll, not ankle travel or a different nearest vertex per frame.
function schedule(boot){
  const p=boot.positions,sole=[],plants=[],swings=[];
  for(let j=0;j<p.length;j+=3)if(Math.abs(p[j+1])<1e-7)sole.push(j);
  assert.ok(sole.length>20);
  const z=sole.map(j=>p[j+2]);
  const toe=sole.filter(j=>p[j+2]===Math.max(...z));
  const heel=sole.filter(j=>p[j+2]===Math.min(...z));
  let start=START;
  function plant(from,to,ids=sole){
    if(from>start)swings.push({from:start,until:from,peak:0});
    // Always measure drift from the exact first instant of support.
    const fixed=deform({parts:[boot]},perform(model,from).frame)[0].positions;
    plants.push({from,to,ids,fixed});
    start=to;
  }
  for(const step of steps.filter(s=>boot.name==='boot.'+s.side)){
    if(step.roll>start)plant(start,step.roll);
    if(step.lift>=START)plant(step.roll,step.lift,toe);
    plant(step.heel,step.flat,heel);
  }
  if(boot.name==='boot.L'){
    plant(start,9.79);plant(10.41,11.18);plant(11.89,END);
  }else{
    plant(start,8.49);plant(9.77,10.47);plant(11.14,11.99);
    plant(13.78,13.78);plant(15.38,15.66);
    swings.push({from:start,until:END,peak:0});
  }
  return {plants,swings};
}

test('T059 generic kit holds planted studs and preserves joint lengths throughout the 30/60 fps clips',ctx=>{
  assert.deepEqual(feet.parts.map(p=>p.name),['boot.L','boot.R']);
  const reference=[];
  const held=deform(feet,perform(model,16.674).frame)[1].positions;
  for(const fps of [30,60]){
    const phases=feet.parts.map(schedule),cache=[];
    const r={fps,frames:0,single:0,double:0,slip:0,trapSlip:0,float:0,minY:Infinity,lift:[0,0],lengthError:0,speed:0};
    let last;
    for(let i=0;i<=(END-START)*fps;i++){
      const t=START+i/fps,state=perform(model,t),{frame}=state;
      if(fps===30)reference.push(state);
      else if(i%2===0)assert.deepEqual(state,reference[i/2],`pose mismatch at ${t}`);
      r.frames++;
      for(const [k,{parent,local}] of model.bones.entries()){
        const point=frame.points[k];
        if(parent>=0)r.lengthError=Math.max(r.lengthError,Math.abs(distance(point,frame.points[parent])-Math.hypot(...local)));
        if(last)r.speed=Math.max(r.speed,distance(point,last[k])*fps);
      }
      last=frame.points;
      let supported=0;
      for(const [k,{positions:p,name}] of deform(feet,frame,cache).entries()){
        const y=bottom(p),{plants,swings}=phases[k];
        r.minY=Math.min(r.minY,y);
        const patch=plants.find(a=>t>=a.from-1e-10&&t<=a.to+1e-10);
        if(!patch){
          const swing=swings.find(a=>t>=a.from&&t<=a.until);
          assert.ok(swing,`${name} unscheduled lift at ${t}`);
          // Ease-in and ease-out can fall inside skinning tolerance in
          // the last few milliseconds near a ground contact.
          if(t-swing.from>.005&&swing.until-t>.005)assert.ok(y>tolerance,`${name} grounded during lift at ${t}`);
          swing.peak=Math.max(swing.peak,y);
          r.lift[k]=Math.max(r.lift[k],y);
          // The final right sole rests on the ball, not the pitch.
          if(k===1&&t>=16.674){
            assert.ok(Math.abs(y-.2181)<tolerance);
            for(let j=0;j<p.length;j+=3)r.trapSlip=Math.max(r.trapSlip,Math.hypot(p[j]-held[j],p[j+2]-held[j+2]));
          }
          continue;
        }
        supported++;
        for(const j of patch.ids){
          r.slip=Math.max(r.slip,Math.hypot(p[j]-patch.fixed[j],p[j+2]-patch.fixed[j+2]));
          r.float=Math.max(r.float,p[j+1]);
        }
      }
      assert.ok(supported,`no scheduled support at ${t}`);
      if(supported===1)r.single++;else r.double++;
    }
    ctx.diagnostic(JSON.stringify(r));
    for(const {swings} of phases)for(const {from,peak} of swings)assert.ok(peak>.01,`missing lift after ${from}`);
    assert.ok(r.slip<tolerance&&r.trapSlip<tolerance&&r.float<tolerance&&r.minY>-tolerance);
    assert.ok(r.lengthError<1e-10&&r.speed<5.5);
  }
});

test('T059 right sole briefly touches the pitch between sampled frames before the volley',()=>{
  const right=t=>bottom(deform(feet,perform(model,t).frame)[1].positions);
  assert.ok(right(13.77)>1e-5);
  assert.ok(Math.abs(right(13.78))<tolerance);
  assert.ok(right(13.79)>1e-5);
});
