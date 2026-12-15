import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { decode, deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { framing4 } from '../prototypes/opening-stage4/scene.mjs';
import { buildEntrance } from '../prototypes/opening-stage4/build.mjs';

const models=[false,true].map(low=>decode(buildEntrance(low)));
const id=(m,name)=>m.bones.findIndex(b=>b.name===name);

test('T059 both entrance clips share the 60 Hz root and rotations, leaving stage 3 intact',()=>{
  const hashes=['6c46708be3a1a0391ac9f90f6ea6fc759def8308ea5ac20c42edf5cea341ac7a',
    '80b61b388ff6d1f199e6e840d5acd85a1a0e14158e520bc6a91032b28b82bd74'];
  for(const [i,m] of models.entries()){
    assert.equal(createHash('sha256').update(buildGLB(Boolean(i))).digest('hex'),hashes[i]);
    assert.equal(m.bones.length,42);
    assert.equal(m.clips.length,1);
    const c=m.clips[0];
    assert.equal(c.name,'03_Entrance_and_salute');
    assert.deepEqual(c.times,Float32Array.from({length:361},(_,j)=>j/60));
    assert.deepEqual(c.tracks.filter(t=>t.path==='translation').map(t=>t.id),[0]);
    assert.equal(m.bones[0].name,'root');
    assert.deepEqual(pose(m).points[0],[0,0,0]);
  }
  assert.deepEqual(models[0].bones,models[1].bones);
  assert.deepEqual(models[0].clips,models[1].clips);
});

test('T059 local rotations, weight transfer, head turn and salute survive the reveal',ctx=>{
  const m=models[0];
  const at=(name,time)=>pose(m,0,time).points[id(m,name)];
  assert.ok(at('root',.98)[0]<-.07 && at('root',1.67)[0]>.07);
  assert.ok(Math.abs(at('root',0)[2]+.71)<1e-6 && at('root',2.42)[2]>.025);
  assert.ok(at('hand.R',2.74)[1]<1);
  let firstComplete;
  let low=Infinity,high=-Infinity;
  for(let i=198;i<=360;i++){
    const p=pose(m,0,i/60).points;
    assert.ok(Math.hypot(p[0][0]+.012,p[0][2])<1e-6);
    if(i<225||i>336) continue;
    const y=p[id(m,'hand.R')][1];
    low=Math.min(low,y);high=Math.max(high,y);
    if(framing4(1280,720,i/60).reveal===1)firstComplete ??= i;
  }
  assert.ok(336-firstComplete>=60);
  assert.ok(low>1.4 && high-low<.03 && high-low>.005);
  const headY=t=>pose(m,0,t).skin[id(m,'head')][2];
  assert.ok(Math.abs(headY(1.4)-headY(3.24))>.25);
  // Shortest arc of successive local orientations, in degrees per displayed frame.
  const peaks=[];
  for(const stride of [1,2]){
    let peak=0,name;
    for(const {path,keys:q,id:index} of m.clips[0].tracks){
      if(path!=='rotation')continue;
      for(let j=stride*4;j<q.length;j+=stride*4){
        const a=q.subarray(j-stride*4,j-stride*4+4),b=q.subarray(j,j+4);
        const dot=a.reduce((s,x,k)=>s+x*b[k],0)/(Math.hypot(...a)*Math.hypot(...b));
        const degrees=360/Math.PI*Math.acos(Math.min(1,Math.abs(dot)));
        assert.ok(Number.isFinite(degrees));
        if(degrees>peak){peak=degrees;name=m.bones[index].name;}
      }
    }
    peaks.push({hz:60/stride,peak,name});
  }
  ctx.diagnostic(JSON.stringify({low,high,peaks}));
  for(const {hz,peak} of peaks)assert.ok(peak<8*60/hz);
});

// Derive the contact patches from the exported studs rather than the IK targets.
// A planted stud may remain fixed while the ankle moves in an arc around it.
function patches({name,positions:p}){
  const all=[];
  for(let i=0;i<p.length;i+=3)if(Math.abs(p[i+1])<1e-7)all.push(i);
  assert.ok(all.length>20);
  const ends=all.map(i=>p[i+2]);
  const toe=all.filter(i=>p[i+2]===Math.max(...ends));
  const heel=all.filter(i=>p[i+2]===Math.min(...ends));
  const [roll,off,land,flat]=name==='boot.L'?[.8,.95,1.4,1.5]:[1.4,1.55,2.1,2.2];
  return [[0,roll,all],[roll,off,toe],[land,flat,heel],[flat,6,all]]
    .map(([start,end,indices])=>({start,end,indices,drift:0}));
}

for(const [lod,m] of models.entries()) test('T059 '+(lod?'lite':'full')+' rolling contacts, sole height and two advances at 240 Hz',ctx=>{
  const boots={...m,parts:m.parts.filter(p=>p.name.startsWith('boot.'))};
  assert.deepEqual(boots.parts.map(p=>p.name).sort(),['boot.L','boot.R']);
  const phases=boots.parts.map(patches),peak=[0,0],cache=[];
  const stats=[30,60,240].map(hz=>({hz,drift:0,contactY:0,minY:Infinity}));
  for(let tick=0;tick<=1440;tick++){
    const t=tick/240;
    const mesh=deform(boots,pose(m,0,t),cache);
    let drift=0,contactY=0,minY=Infinity,supports=0;
    for(const [k,{positions:p}] of mesh.entries()){
      let bottom=Infinity;
      for(let i=1;i<p.length;i+=3)bottom=Math.min(bottom,p[i]);
      peak[k]=Math.max(peak[k],bottom);
      minY=Math.min(minY,bottom);
      for(const phase of phases[k]){
        if(t<phase.start||t>phase.end)continue;
        if(t===phase.start)phase.first=p.slice();
        supports++;
        for(const i of phase.indices){
          const delta=Math.hypot(p[i]-phase.first[i],p[i+2]-phase.first[i+2]);
          phase.drift=Math.max(phase.drift,delta);
          drift=Math.max(drift,delta);
          contactY=Math.max(contactY,Math.abs(p[i+1]));
        }
      }
    }
    assert.ok(supports>=1);
    for(const s of stats)if(tick%(240/s.hz)===0){
      s.drift=Math.max(s.drift,drift);s.contactY=Math.max(s.contactY,contactY);
      s.minY=Math.min(s.minY,minY);
    }
  }
  ctx.diagnostic(JSON.stringify({peak,stats,phaseDrifts:phases.map(list=>list.map(p=>p.drift))}));
  for(const [k,list] of phases.entries()){
    const dz=list[3].first[2]-list[0].first[2];
    assert.ok(Math.abs(dz-(boots.parts[k].name==='boot.L'?.747:.713))<1e-6);
    assert.ok(peak[k]>.07 && peak[k]<.08);
    for(const phase of list)assert.ok(phase.drift<=.02);
  }
  for(const {hz,drift,contactY,minY} of stats){
    const tolerance=hz===240?.0003:1e-6;
    assert.ok(drift<tolerance && contactY<tolerance && minY>=-tolerance);
  }
});
