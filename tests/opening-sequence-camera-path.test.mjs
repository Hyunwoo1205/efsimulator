import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uniformBody} from '../prototypes/opening-stage3/build.mjs';
import {encodeGLB} from '../prototypes/opening-stage3/export.mjs';
import {decode} from '../prototypes/opening-stage3/player.mjs';
import {perform} from '../prototypes/opening-sequence/motion.mjs';
import {lens,standardLens,START,END,W,H} from '../prototypes/opening-sequence/camera.mjs';

const model=decode(encodeGLB(uniformBody()));
function specialLens(s){
  const {frame,ball}=perform(model,s);
  return lens(s,ball,frame.points[5],frame.points[0][2]);
}
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const norm=v=>Math.hypot(...v);
const degrees=180/Math.PI;

// Build the same right/up/back basis as lookAt followed by local roll.
// The trace of the relative rotation measures the complete turn, even
// when an azimuth wraps through 180 degrees or a tracking shot tilts.
function camera(c){
  const delta=sub(c.eye,c.target),distance=norm(delta);
  const back=delta.map(v=>v/distance),[x,y,z]=back,h=Math.hypot(x,z);
  const right=[z/h,0,-x/h],up=[-x*y/h,h,-z*y/h];
  const cos=Math.cos(c.roll/degrees),sin=Math.sin(c.roll/degrees);
  const basis=[right.map((v,i)=>v*cos+up[i]*sin),up.map((v,i)=>v*cos-right[i]*sin),back];
  const fov=2*degrees*Math.atan(H/(2*c.f));
  assert.ok(distance>.5&&h>.8&&c.f>0&&fov>23&&fov<55);
  assert.ok([...basis.flat(),c.x,c.y].every(Number.isFinite));
  return {basis,fov};
}
function step(a,b){
  const left=camera(a),right=camera(b);
  const trace=left.basis.reduce((sum,axis,i)=>sum+dot(axis,right.basis[i]),0);
  return [
    norm(sub(a.eye,b.eye)),
    degrees*Math.acos(Math.max(-1,Math.min(1,(trace-1)/2))),
    Math.abs(left.fov-right.fov),
    Math.hypot(a.x-b.x,a.y-b.y)
  ];
}

// Per-second regression ceilings in m, degrees (full rotation and vertical
// FOV), and pixels on the reference film. Intentional edits are independent
// of the physical camera. They never contribute to within-shot motion.
const shots=[
  ['tracking',3,[1.8,12,4,22]],
  ['fireworks',5.4,[3,14,8,111]],
  ['insert',6.89,[1.5,.001,.001,1450]],
  ['pullback',8.66,[30,152,22,241]],
  ['volley',14.08,[23,485,56,990]]
];
const standard=[['empty',3,[10.5,7.2,5,0]]];

function inspect(ctx,sample,segments,duration){
  // Include both endpoints. Seek in reverse on the second pass to expose
  // any hidden dependence on playback history or a reused mutable lens.
  const at30=Array.from({length:duration*30+1},(_,i)=>sample(START+i/30));
  const at60=Array.from({length:duration*60+1},(_,i)=>sample(START+(duration*60-i)/60)).reverse();
  for(const [i,frame] of at30.entries())assert.deepEqual(frame,at60[i*2],'shared time '+i+'/30');
  for(const [hz,frames] of [[30,at30],[60,at60]]){
    const cuts=[],peaks=segments.map(()=>[0,0,0,0]);
    for(let i=1;i<frames.length;i++){
      const s=START+i/hz,channel=segments.findLastIndex(([,t])=>s>=t);
      const [name,,limits]=segments[channel],a=frames[i-1],b=frames[i];
      assert.equal(!!b.studio,name==='insert');
      if(!b.studio)assert.ok(b.eye[1]>.07,'lens below pitch at '+s);
      const changes=step(a,b);
      if(changes[1]>45){
        cuts.push(i);
        continue;
      }
      changes.forEach((v,k)=>{
        const rate=v*hz;
        assert.ok(rate<=limits[k],name+' channel '+k+' at '+s+' rate '+rate);
        peaks[channel][k]=Math.max(peaks[channel][k],rate);
      });
    }
    // Use the playback clock itself: (5.4 - 3) * 30 rounds just above 72.
    const expected=segments.slice(1).map(([,t])=>frames.findIndex((_,i)=>START+i/hz>=t));
    assert.deepEqual(cuts,expected);
    ctx.diagnostic(JSON.stringify({hz,cuts,peaks:peaks.map(p=>p.map(v=>+v.toFixed(3)))}));
  }
}

test('T059 the 19-second special has four cuts and identical 30/60 Hz camera samples',ctx=>{
  assert.equal(END-START,19);
  inspect(ctx,specialLens,shots,19);
  for(const [,t] of shots.slice(1)){
    const before=specialLens(t-1e-6),at=specialLens(t),after=specialLens(t+1e-6);
    assert.ok(step(before,at)[1]>45);
    assert.ok(step(at,after)[1]<.001);
  }
});

test('T059 the 4.2-second anonymous camera decelerates to one centred hold without a studio cut',ctx=>{
  inspect(ctx,standardLens,standard,4.2);
  assert.deepEqual(standardLens(START-1),standardLens(START));
  assert.deepEqual(standardLens(START+4.2),standardLens(END));
  let previous=standardLens(START),speed=Infinity;
  assert.deepEqual(previous.eye,[-3.65,6.28,-22.5]);
  for(let i=1;i<=252;i++){
    const next=standardLens(START+i/60);
    const travel=norm(sub(next.eye,previous.eye));
    assert.ok(travel>0&&travel<speed);
    assert.deepEqual([next.x,next.y],[W/2,H/2]);
    assert.ok(next.f>previous.f&&next.roll>previous.roll);
    previous=next;
    speed=travel;
  }
  assert.ok(speed<1e-6);
  assert.ok(norm(sub(previous.eye,[0,1.59,-9.2]))<1e-9);
  assert.equal(previous.f,445);
});
