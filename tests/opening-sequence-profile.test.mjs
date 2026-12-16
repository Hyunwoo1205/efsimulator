import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemble } from '../prototypes/opening-stage3/build.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { decode, deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { START, R } from '../prototypes/opening-sequence/camera.mjs';
import { buildPerformance } from '../prototypes/opening-sequence/export.mjs';
import { animateFace, expression } from '../prototypes/opening-sequence/expression.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';
import { actorScale, featured } from '../prototypes/opening-sequence/profile.mjs';

const bytes=buildPerformance(featured),end=20+bytes.readUInt32LE(12);
const doc=JSON.parse(bytes.toString('utf8',20,end));
const clip=doc.animations[0],scale=actorScale(featured);
const model=decode(encodeGLB({...assemble(false,true,featured),clips:[]}));
const prop=doc.nodes.findIndex(n=>n.name==='Football');
function floats(id){
  const a=doc.accessors[id],v=doc.bufferViews[a.bufferView];
  assert.equal(a.componentType,5126);
  return new Float32Array(bytes.buffer,bytes.byteOffset+end+8+v.byteOffset,v.byteLength/4);
}
function track(node,path){
  const channel=clip.channels.find(c=>c.target.node===node&&c.target.path===path);
  const sampler=clip.samplers[channel.sampler];
  assert.equal(sampler.input,clip.samplers[0].input);
  return floats(sampler.output);
}

test('T059 the fitting changes the face, curls, jersey and build on the shared rig',()=>{
  const plain=decode(encodeGLB({...assemble(false,true),clips:[]}));
  assert.deepEqual(model.bones,plain.bones);
  const part=(m,n)=>m.parts.find(p=>p.name===n);
  function width(m,name,minY,maxY){
    const p=part(m,name).positions;
    let left=Infinity,right=-Infinity;
    for(let i=0;i<p.length;i+=3)if(p[i+1]>=minY&&p[i+1]<=maxY){
      left=Math.min(left,p[i]);right=Math.max(right,p[i]);
    }
    assert.ok(right>left);
    return right-left;
  }
  for(const section of [['kit',1.28,1.39],['arm.L',1.15,1.28],['leg.L',.61,.70]]){
    const ratio=width(model,...section)/width(plain,...section);
    assert.ok(ratio>.8&&ratio<.96,section[0]+' span ratio '+ratio);
  }
  assert.ok(width(model,'hair',1.62,1.84)>width(plain,'hair',1.62,1.84));
  assert.notDeepEqual(part(model,'head').positions,part(plain,'head').positions);
  assert.ok(part(model,'print').indices.length>part(plain,'print').indices.length);
  const shirt=part(model,'kit').rgb;
  const dominant=(channel,other)=>shirt.some((v,i)=>i%3===0&&shirt[i+channel]>2*shirt[i+other]);
  assert.ok(dominant(0,2)&&dominant(2,0));
  for(const boot of ['boot.L','boot.R'])assert.deepEqual(part(model,boot).positions,part(plain,boot).positions);
});

test('T059 five lifts, volley, shoulder and trap retain their contact vertices after fitting',()=>{
  const mesh={parts:model.parts.filter(p=>['boot.L','boot.R','sleeve.R'].includes(p.name))},cache=[];
  for(const [t,name] of [[6.44,'boot.R'],[7.12,'boot.L'],[7.88,'boot.R'],[8.52,'boot.L'],[9.36,'boot.R'],
    [11.64,'boot.R'],[12.267,'sleeve.R'],[13.63,'boot.R'],[19,'boot.R']]){
    const {frame,ball}=perform(model,t+START);
    let floor=Infinity;
    for(const {name:part,positions:p} of deform(mesh,frame,cache)){
      let gap=Infinity;
      for(let i=0;i<p.length;i+=3){
        if(part.startsWith('boot.'))floor=Math.min(floor,p[i+1]);
        gap=Math.min(gap,scale*(Math.hypot(p[i]-ball[0],p[i+1]-ball[1],p[i+2]-ball[2])-R));
      }
      assert.ok(gap>=-1e-6);
      assert.equal(gap<.001,part===name,part+' at '+t);
    }
    assert.ok(Math.abs(floor)<1e-6);
  }
});

test('T059 the selected appearance has a metre-scale bind pose and matching inverse binds',()=>{
  assert.equal(actorScale(null),1);
  assert.deepEqual(doc.scenes[0].extras.athlete,{name:'Lamine Yamal',number:10,height:1.78,position:'RWF'});
  const inverse=floats(doc.skins[0].inverseBindMatrices);
  assert.equal(doc.skins[0].joints.length,42);
  model.bones.forEach(({local},i)=>{
    assert.ok(local.every((v,j)=>Math.abs(doc.nodes[i].translation[j]-v*scale)<1e-7));
    for(let j=12;j<15;j++)assert.ok(Math.abs(inverse[16*i+j]-model.inverse[16*i+j]*scale)<2e-7);
  });
  let base=Infinity,top=-Infinity;
  for(const node of doc.nodes.filter(n=>n.skin===0)){
    for(const primitive of doc.meshes[node.mesh].primitives){
      const p=floats(primitive.attributes.POSITION);
      const source=model.parts.find(part=>part.name===primitive.extras.part);
      assert.equal(p.length,source.positions.length);
      assert.ok(p.every((v,i)=>Math.abs(v-scale*source.positions[i])<2e-7));
      for(let i=1;i<p.length;i+=3){base=Math.min(base,p[i]);top=Math.max(top,p[i]);}
    }
  }
  assert.ok(Math.abs(base)<1e-6&&Math.abs(top-1.78)<1e-6);
});

test('T059 interpolated first hold keeps the right sole clear of the stationary ball',()=>{
  const times=floats(clip.samplers[0].input),ball=track(prop,'translation');
  const bones=model.bones.map((bone,i)=>({...bone,local:doc.nodes[i].translation}));
  const tracks=bones.map((_,id)=>{
    const path=id?'rotation':'translation';
    return {id,path,keys:track(id,path)};
  });
  const boot=doc.meshes[0].primitives.find(p=>p.extras.part==='boot.R');
  const source=model.parts.find(p=>p.name==='boot.R');
  const player={bones,inverse:floats(doc.skins[0].inverseBindMatrices),clips:[{times,tracks,duration:19}],
    parts:[{...source,positions:floats(boot.attributes.POSITION)}]};
  const cache=[],first=times.indexOf(Math.fround(10.16)),last=times.indexOf(Math.fround(10.23));
  assert.ok(first>=0&&last>first);
  for(let i=first;i<last;i++){
    const t=(times[i]+times[i+1])/2;
    const [{positions:p}]=deform(player,pose(player,0,t),cache);
    const [x,y,z]=ball.subarray(3*i,3*i+3).map((v,j)=>(v+ball[3*i+3+j])/2);
    let gap=Infinity;
    for(let k=0;k<p.length;k+=3)gap=Math.min(gap,Math.hypot(p[k]-x,p[k+1]-y,p[k+2]-z)-R*scale);
    assert.ok(gap>0&&gap<.0001,'first trap gap '+gap+' at '+t);
  }
});

test('T059 the prop and facial displacements keep the same scale as the selected athlete',()=>{
  const p=floats(doc.meshes[doc.nodes[prop].mesh].primitives[0].attributes.POSITION);
  let radius=0;
  for(let i=0;i<p.length;i+=3)radius=Math.max(radius,Math.hypot(p[i],p[i+1],p[i+2]));
  assert.ok(Math.abs(radius-R*scale)<1e-7);
  const times=floats(clip.samplers[0].input),root=track(0,'translation'),ball=track(prop,'translation');
  const face=doc.nodes.findIndex(n=>n.name==='Expression'),weights=track(face,'weights');
  const eye=doc.meshes[doc.nodes[face].mesh].primitives.find(p=>p.extras.part==='eye');
  const shapes=eye.targets.map(t=>floats(t.POSITION)),bind=model.parts.find(p=>p.name==='eye');
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0];
  for(const t of [0,1.67,6.44,7.12,7.88,8.52,9.36,11.64,12.267,13.63,16.53,19]){
    const i=times.indexOf(Math.fround(t)),s=t+START;
    assert.ok(i>=0);
    const {frame,ball:centre}=perform(model,s);
    assert.ok(frame.points[0].every((v,j)=>Math.abs(root[3*i+j]-v*scale)<1e-6));
    assert.ok(centre.every((v,j)=>Math.abs(ball[3*i+j]-v*scale)<1e-6));
    const positions=new Float32Array(bind.positions.length);
    animateFace({name:'eye',positions},bind,identity,expression(s));
    for(let k=0;k<positions.length;k++){
      const d=shapes.reduce((sum,target,j)=>sum+target[k]*weights[i*shapes.length+j],0);
      assert.ok(Math.abs(d-positions[k]*scale)<1.1e-6);
    }
  }
});
