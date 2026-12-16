import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB, assemble } from '../prototypes/opening-stage3/build.mjs';
import { decode, deform } from '../prototypes/opening-stage3/player.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';
import { steps } from '../prototypes/opening-sequence/walk.mjs';

const models=[false,true].map(low=>decode(buildGLB(low)));
models.push(decode(encodeGLB(assemble(false,true))));
const frame=t=>perform(models[0],t).frame;
const index=name=>models[0].bones.findIndex(b=>b.name===name);
const joint=(f,name)=>f.points[index(name)];
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));

test('T059 entrance is in stride from frame zero with six alternating steps before the ball insert',ctx=>{
  const seen=steps.filter(s=>s.heel>=3&&s.heel<6.89);
  assert.deepEqual(seen.map(s=>s.side),['L','R','L','R','L','R']);
  const start=frame(3),end=frame(6.89);
  assert.ok(joint(start,'foot.L')[1]>.145);
  const travel=end.points[0][2]-start.points[0][2];
  assert.ok(travel>3.7&&travel<3.9);
  for(const {heel,side} of seen){
    const f=frame(heel),sign=side==='L'?1:-1;
    assert.ok(sign*(joint(f,'foot.L')[2]-joint(f,'foot.R')[2])>.51);
    assert.ok(sign*(joint(f,'hand.R')[2]-joint(f,'hand.L')[2])>.35);
    assert.ok(sign*frame(heel+.34).points[0][0]>.03);
  }
  // Check the handoff to ball control, including hidden parts of the gait.
  let previous=start,prior,speed=0,acceleration=0;
  for(let i=1;i<=612;i++){
    const f=frame(3+i/120);
    for(const [k,p] of f.points.entries()){
      const q=previous.points[k];
      speed=Math.max(speed,120*distance(p,q));
      if(prior)acceleration=Math.max(acceleration,120**2*Math.hypot(...p.map((x,j)=>x-2*q[j]+prior.points[k][j])));
    }
    prior=previous;previous=f;
  }
  assert.ok(speed<3.6 && acceleration<55);
  assert.ok(distance(frame(8.1-1e-6).points[0],frame(8.1).points[0])<1e-6);
  ctx.diagnostic(JSON.stringify({travel,speed,acceleration}));
});

// Track the physical heel and toe studs. An ankle above a planted stud is
// expected to move when the sole rolls, so ankle travel is not foot slip.
function contactPatches({positions:p,name}){
  const studs=[];
  for(let i=1;i<p.length;i+=3)if(Math.abs(p[i])<1e-7)studs.push(i-1);
  assert.ok(studs.length>20);
  const ends=studs.map(i=>p[i+2]);
  const toe=studs.filter(i=>p[i+2]===Math.max(...ends));
  const heel=studs.filter(i=>p[i+2]===Math.min(...ends));
  const patches=[];
  let start=3;
  for(const step of steps.filter(s=>name==='boot.'+s.side)){
    if(step.roll>start)patches.push([start,step.roll,studs]);
    if(step.lift>=3)patches.push([step.roll,step.lift,toe]);
    patches.push([step.heel,step.flat,heel]);
    start=step.flat;
  }
  patches.push([start,8.1,studs]);
  return patches.map(([from,to,ids])=>({from,to,ids}));
}

test('T059 planted studs hold and one shoe stays on the pitch on all three meshes at 240 Hz',ctx=>{
  const feet=models.map(m=>({parts:m.parts.filter(p=>p.name.startsWith('boot.'))}));
  const patches=feet.map(m=>m.parts.map(contactPatches)),cache=models.map(()=>[]);
  const stats=feet.map(()=>({slip:0,minY:Infinity,contact:0,peak:0}));
  for(let i=0;i<=1224;i++){
    const t=3+i/240,f=frame(t);
    for(const [k,m] of feet.entries()){
      const boots=deform(m,f,cache[k]),r=stats[k];
      let supported=false;
      for(const [n,{positions:p}] of boots.entries()){
        let bottom=Infinity;
        for(let j=1;j<p.length;j+=3)bottom=Math.min(bottom,p[j]);
        r.minY=Math.min(r.minY,bottom);
        r.peak=Math.max(r.peak,bottom);
        for(const phase of patches[k][n]){
          if(t<phase.from||t>phase.to)continue;
          supported=true;
          phase.fixed??=p.slice();
          for(const j of phase.ids){
            r.slip=Math.max(r.slip,Math.hypot(p[j]-phase.fixed[j],p[j+2]-phase.fixed[j+2]));
            r.contact=Math.max(r.contact,Math.abs(p[j+1]));
          }
        }
      }
      assert.ok(supported);
    }
  }
  for(const r of stats){
    assert.ok(r.slip<.00001&&r.minY>-.00001&&r.contact<.00001);
    assert.ok(r.peak>.07&&r.peak<.09);
  }
  ctx.diagnostic(JSON.stringify(stats));
});

test('T059 changing cadence keeps the pelvis smooth and limits knee snap through the stop',ctx=>{
  const intervals=steps.slice(1,6).map(({heel},i)=>heel-steps[i].heel);
  assert.ok(Math.max(...intervals)-Math.min(...intervals)>.015);
  assert.ok(intervals.every(t=>t>.59&&t<.65));
  // Finite differences on the skinned hierarchy. Keep a fixed sampling
  // frequency so the jerk limit is comparable across animation revisions.
  const hz=240,names=['hips','shin.L','shin.R'];
  const delta=(u,v)=>u.map((x,i)=>x.map((p,j)=>(p-v[i][j])*hz));
  let position,velocity,acceleration,hipAcceleration=0,kneeJerk=0;
  for(let i=0;i<=1224;i++){
    const f=frame(3+i/hz),p=names.map(name=>joint(f,name));
    if(position){
      const v=delta(p,position);
      if(velocity){
        const a=delta(v,velocity);
        hipAcceleration=Math.max(hipAcceleration,Math.hypot(...a[0]));
        if(acceleration){
          const [,left,right]=delta(a,acceleration);
          kneeJerk=Math.max(kneeJerk,Math.hypot(...left),Math.hypot(...right));
        }
        acceleration=a;
      }
      velocity=v;
    }
    position=p;
  }
  assert.ok(hipAcceleration<6 && kneeJerk<3200);
  ctx.diagnostic(JSON.stringify({intervals,hipAcceleration,kneeJerk}));
});
