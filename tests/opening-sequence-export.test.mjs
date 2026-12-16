import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemble } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { decode, pose } from '../prototypes/opening-stage3/player.mjs';
import { buildPerformance, makeUniformBase } from '../prototypes/opening-sequence/export.mjs';
import { animateFace, expression } from '../prototypes/opening-sequence/expression.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

function inspect(bytes){
  const end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,end));
  function read(id){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView];
    const offset=bytes.byteOffset+end+8+view.byteOffset;
    const ArrayType=a.componentType===5123?Uint16Array:Float32Array;
    return new ArrayType(bytes.buffer,offset,view.byteLength/ArrayType.BYTES_PER_ELEMENT);
  }
  return {bytes,end,doc,read};
}

const {bytes,end,doc,read}=inspect(buildPerformance());
const clip=doc.animations[0],node=doc.nodes.findIndex(n=>n.name==='Football');

test('T059 uniform export removes fixed print and retains the complete shared performance',()=>{
  const base=inspect(makeUniformBase());
  const names=d=>d.meshes[0].primitives.map(p=>p.extras.part);
  assert.ok(names(doc).includes('print'));
  assert.deepEqual(names(base.doc),names(doc).filter(n=>n!=='print'));
  assert.deepEqual(base.doc.scenes,doc.scenes);
  assert.equal(base.doc.scenes[0].extras.athlete,undefined);
  assert.deepEqual(base.doc.nodes,doc.nodes);
  assert.equal(base.doc.skins[0].joints.length,42);
  assert.deepEqual(base.doc.skins,doc.skins);
  assert.equal(base.doc.animations.length,1);
  const motion=base.doc.animations[0];
  assert.deepEqual(motion.channels,clip.channels);
  assert.equal(motion.samplers.length,clip.samplers.length);
  for(const [i,s] of motion.samplers.entries()){
    assert.equal(s.interpolation,clip.samplers[i].interpolation);
    assert.deepEqual(base.read(s.input),read(clip.samplers[i].input));
    assert.deepEqual(base.read(s.output),read(clip.samplers[i].output));
  }
});

test('T059 exported ball is a separate 22 cm mesh with an embedded panel finish',()=>{
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  assert.equal(bytes.readUInt32LE(end),doc.buffers[0].byteLength);
  assert.equal(bytes.length,end+8+doc.buffers[0].byteLength);
  assert.equal(doc.buffers[0].uri,undefined);
  assert.ok(doc.scenes[0].nodes.includes(node));
  assert.equal(doc.nodes[node].skin,undefined);
  assert.ok(!doc.skins[0].joints.includes(node));
  const primitive=doc.meshes[doc.nodes[node].mesh].primitives[0];
  const p=read(primitive.attributes.POSITION),rgb=read(primitive.attributes.COLOR_0);
  const index=read(primitive.indices);
  assert.equal(rgb.length,p.length);
  assert.ok(new Set(rgb).size>6);
  assert.ok(index.every(i=>i<p.length/3));
  for(let i=0;i<p.length;i+=3){
    const r=Math.hypot(p[i],p[i+1],p[i+2]);
    assert.ok(r>.1092&&r<.110001);
  }
});

test('T059 exported local bone keys reconstruct the motion and ball on one 19 s clock',ctx=>{
  const model=decode(encodeGLB(assemble(false,true)));
  const input=clip.samplers[0].input,times=read(input);
  assert.equal(times[0],0);assert.equal(times.at(-1),19);
  assert.equal(clip.channels.length,45);
  const tracks=[],ball={};
  for(const {sampler,target:{node:id,path}} of clip.channels){
    const s=clip.samplers[sampler];
    assert.equal(s.input,input);
    assert.equal(s.interpolation,'LINEAR');
    if(path==='weights')continue;
    const keys=read(s.output);
    assert.equal(keys.length,times.length*(path==='rotation'?4:3));
    if(path==='rotation')for(let i=0;i<keys.length;i+=4){
      const q=keys.subarray(i,i+4);
      assert.ok(Math.abs(Math.hypot(...q)-1)<1e-6);
      if(i)assert.ok(q.reduce((v,k,j)=>v+k*keys[i+j-4],0)>0);
    }
    if(id===node)ball[path]=keys;
    else tracks.push({id,path,keys});
  }
  const playback={...model,clips:[{times,duration:19,tracks}]};
  let maxError=0;
  for(const t of [0,.37,3.47,5.89,6.44,7.12,7.88,8.52,9.36,9.94,10.16,10.94,
    11.64,12.267,13.46,13.525,13.59,13.63,13.674,16.41,19]){
    const i=times.indexOf(Math.fround(t));
    assert.ok(i>=0,'missing key at '+t);
    const {frame,ball:centre}=perform(model,3+t),out=pose(playback,0,times[i]);
    for(const [j,m] of frame.skin.entries()){
      maxError=Math.max(maxError,...m.map((v,k)=>Math.abs(out.skin[j][k]-v)));
    }
    assert.ok(centre.every((v,j)=>Math.abs(v-ball.translation[3*i+j])<1e-6));
  }
  assert.ok(maxError<1e-6);
  ctx.diagnostic(JSON.stringify({keys:times.length,maxError}));
});

test('T059 exported facial targets reproduce gaze, blinking, exertion and the final expression',ctx=>{
  const model=decode(encodeGLB(assemble(false,true)));
  const channel=clip.channels.find(c=>c.target.path==='weights');
  const face=doc.nodes[channel.target.node],mesh=doc.meshes[face.mesh],n=mesh.weights.length;
  assert.equal(face.skin,0);
  assert.ok(n>0&&n<=16);
  const sampler=clip.samplers[channel.sampler],weights=read(sampler.output),times=read(sampler.input);
  assert.equal(weights.length,n*times.length);
  assert.ok(weights.every(w=>Math.abs(w)<=1));
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0];
  let maxError=0;
  for(const primitive of mesh.primitives){
    const name=primitive.extras.part,bind=model.parts.find(p=>p.name===name);
    const targets=primitive.targets.map(p=>read(p.POSITION));
    assert.equal(targets.length,n);
    for(const t of [1.67,6.88,7.33,9.36,11.52,12.25,14.8,16.53,18.76,19]){
      const j=times.indexOf(Math.fround(t));
      const positions=new Float32Array(bind.positions.length);
      animateFace({name,positions},bind,identity,expression(t+3));
      for(let k=0;k<positions.length;k++){
        let actual=0;
        for(let i=0;i<n;i++)actual+=weights[j*n+i]*targets[i][k];
        maxError=Math.max(maxError,Math.abs(actual-positions[k]));
      }
    }
  }
  assert.ok(maxError<1.1e-6);
  ctx.diagnostic(JSON.stringify({morphTargets:n,maxError}));
});
