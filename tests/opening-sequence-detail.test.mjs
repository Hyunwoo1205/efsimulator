import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { assemble, buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { decode, deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { expression, animateFace } from '../prototypes/opening-sequence/expression.mjs';
import { inspectionLens } from '../prototypes/opening-sequence/camera.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

const detail=decode(encodeGLB({...assemble(false,true),clips:[]}));
const rest=pose(detail);
const part=(m,n)=>m.parts.find(p=>p.name===n);

test('T059 close-up geometry preserves the two baseline GLBs, full rig and cleat surfaces',()=>{
  for(const [low,sha] of [[false,'6c46708be3a1a0391ac9f90f6ea6fc759def8308ea5ac20c42edf5cea341ac7a'],
    [true,'80b61b388ff6d1f199e6e840d5acd85a1a0e14158e520bc6a91032b28b82bd74']]){
    assert.equal(createHash('sha256').update(buildGLB(low)).digest('hex'),sha);
  }
  const full=decode(buildGLB());
  assert.deepEqual(detail.bones,full.bones);
  assert.deepEqual(detail.clips,[]);
  assert.ok(detail.triangles>full.triangles*2);
  for(const name of ['boot.L','boot.R'])assert.deepEqual(part(detail,name),part(full,name));
  let top=-Infinity,base=Infinity;
  for(const {positions:p,indices,weights,normals} of detail.parts){
    assert.ok(indices.every(i=>3*i<p.length)&&p.every(Number.isFinite));
    for(let i=0,j=0;i<p.length;i+=3,j+=4){
      top=Math.max(top,p[i+1]);base=Math.min(base,p[i+1]);
      assert.ok(Math.abs(Math.hypot(...normals.subarray(i,i+3))-1)<1e-5);
      assert.ok(Math.abs(weights[j]+weights[j+1]+weights[j+2]+weights[j+3]-1)<1e-5);
    }
  }
  assert.ok(Math.abs(top-1.839)<1e-6&&Math.abs(base)<1e-6);
});

test('T059 eye closure and release use bind coordinates and are deterministic on seek',()=>{
  const eye=part(detail,'eye'),cache=[];
  function at(t){
    const posed=deform({parts:[eye]},rest,cache)[0];
    animateFace(posed,eye,rest.skin[5],expression(t));
    const y=posed.positions.filter((_,i)=>i%3===1);
    return Math.max(...y)-Math.min(...y);
  }
  const before=at(19.41),closed=at(19.53);
  assert.ok(before>.008&&closed<.004);
  assert.ok(at(19.66)>.008);
  assert.equal(at(19.53),closed);
  assert.equal(at(19.41),before);
});

test('T059 full-body inspection cameras retain the mesh silhouette at 50 Hz',ctx=>{
  const cache=[];
  let margin=Infinity;
  for(let i=0;i<=950;i++){
    const {frame}=perform(detail,3+i/50);
    const parts=deform(detail,frame,cache);
    assert.equal(inspectionLens('film',frame),null);
    for(const view of ['front','side','back']){
      const {eye,target,f}=inspectionLens(view,frame);
      const [x,y,z]=target.map((v,k)=>v-eye[k]),d=Math.hypot(x,y,z),h=Math.hypot(x,z);
      // Bounding boxes contain every projected triangle, including hidden limbs.
      for(const {positions:p} of parts){
        for(let j=0;j<p.length;j+=3){
          const a=p[j]-eye[0],b=p[j+1]-eye[1],c=p[j+2]-eye[2];
          const forward=(x*a+z*c)/h,depth=(h*forward+y*b)/d;
          const side=(x*c-z*a)/h,up=(h*b-y*forward)/d;
          margin=Math.min(margin,447-f*Math.abs(side)/depth,199-f*Math.abs(up)/depth);
        }
      }
    }
  }
  ctx.diagnostic(JSON.stringify({margin}));
  assert.ok(margin>5);
});

test('T059 narrow shoulder caps and elbow volume are preserved through the final bend',()=>{
  // The hold is 15.46 s into the movie. Use rest rows so the same surface
  // is sampled even when the elbow moves behind the torso.
  const {frame}=perform(detail,18.46),posed=deform(detail,frame);
  const row=(name,lo,hi)=>{
    const rest=part(detail,name).positions,xyz=posed.find(p=>p.name===name).positions;
    const points=[];
    for(let j=0;j<rest.length;j+=3)if(rest[j+1]>=lo&&rest[j+1]<=hi)
      points.push(Array.from(xyz.slice(j,j+3)));
    assert.ok(points.length>10);
    return points;
  };
  const xs=['L','R'].flatMap(side=>row('sleeve.'+side,1.42,1.47).map(p=>p[0]));
  const width=Math.max(...xs)-Math.min(...xs);
  assert.ok(width>.54&&width<.60);
  for(const side of ['L','R']){
    const pts=row('arm.'+side,1.1799,1.1801);
    const centre=[0,1,2].map(k=>pts.reduce((sum,v)=>sum+v[k],0)/pts.length);
    const radius=Math.min(...pts.map(v=>Math.hypot(...v.map((x,i)=>x-centre[i]))));
    assert.ok(radius>.036&&radius<.044);
  }
});
