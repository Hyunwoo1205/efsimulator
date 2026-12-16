import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemble, applyLook, packLooks } from '../prototypes/opening-stage3/build.mjs';
import { decode } from '../prototypes/opening-stage3/player.mjs';
import { isOverlay, unpackLooks } from '../prototypes/opening-stage3/physique.mjs';
import { featured } from '../prototypes/opening-sequence/profile.mjs';
import { inspectionLens } from '../prototypes/opening-sequence/camera.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

const {model,looks}=packLooks([featured,null]);
const rig=decode(Buffer.from(model,'base64'));
const {body,shared,variants:[home,base]}=unpackLooks(rig,looks);

test('T059 one player contains a neutral body plus only the face and kit replacements',()=>{
  assert.equal(body.bones.length,42);
  assert.equal(body.bones,rig.bones);
  assert.equal(body.parts,base);
  assert.equal(shared.length,22);
  assert.equal(rig.parts.length,base.length+base.filter(p=>isOverlay(p.name)).length);
  assert.ok(rig.parts.every(p=>!p.name.includes('/')||p.name.startsWith('yamal/')));
  assert.deepEqual(home.map(p=>p.name),base.map(p=>p.name));
  const neutral=assemble(false,true),look=applyLook(neutral,featured);
  assert.equal(look.bones,neutral.bones);
  assert.equal(look.clips,neutral.clips);
  for(const [i,p] of base.entries()){
    const q=home[i];
    if(isOverlay(p.name)){
      assert.notEqual(q.positions,p.positions,p.name);
      continue;
    }
    for(const k of ['positions','normals','indices','joints','weights']){
      assert.equal(q[k],p[k],p.name+' '+k);
      assert.equal(look.parts[i][k],neutral.parts[i][k],p.name+' '+k);
    }
    if(p.name!=='tape.R')assert.notDeepEqual(q.rgb,p.rgb,p.name);
  }
  assert.ok(!looks.some(l=>l.detail));
});

test('T059 reject body geometry in an appearance, incomplete clothing and malformed dye',()=>{
  assert.throws(()=>unpackLooks({...rig,parts:[...rig.parts,{name:'yamal/arm.L'}]},looks),/Body replacement/);
  assert.throws(()=>unpackLooks({...rig,parts:rig.parts.filter(p=>p.name!=='yamal/kit')},looks),/Missing appearance/);
  const broken=structuredClone(looks);
  broken[0].tints.neck='AA==';
  assert.throws(()=>unpackLooks(rig,broken),/colour stream/);
});

test('T059 portrait and profile cameras stay orthogonal throughout the same performance',()=>{
  for(let i=0;i<=190;i++){
    const {frame}=perform(body,3+i/10);
    const a=inspectionLens('portrait',frame),b=inspectionLens('profile',frame);
    assert.deepEqual(a.target,b.target);
    const dot=a.target.reduce((v,c,j)=>v+(a.eye[j]-c)*(b.eye[j]-c),0);
    assert.ok(Math.abs(dot)<1e-5);
    const back=inspectionLens('shirt',frame);
    assert.ok(back.eye[2]<frame.points[0][2]&&back.target[2]===frame.points[0][2]);
  }
});

test('T059 close rear views keep the scalp underneath the short curls',()=>{
  // Orthographic rays from -Z through the back of the head. Look at the
  // first triangle of each material, including valleys between ringlets.
  const depthGrid=({positions:v,indices})=>{
    const grid=new Float64Array(17*17).fill(Infinity);
    const point=(i,k)=>(v[3*i+k]*1000-(k?1685:-40))/5;
    for(let j=0;j<indices.length;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2];
      const x=point(a,0),y=point(a,1),u=point(b,0),w=point(b,1),p=point(c,0),q=point(c,1);
      const det=(u-x)*(q-y)-(w-y)*(p-x);
      if(Math.abs(det)<1e-9)continue;
      for(let r=Math.max(0,Math.ceil(Math.min(x,u,p)));r<=Math.min(16,Math.max(x,u,p));r++)
        for(let s=Math.max(0,Math.ceil(Math.min(y,w,q)));s<=Math.min(16,Math.max(y,w,q));s++){
          const f=((r-x)*(q-y)-(s-y)*(p-x))/det,g=((s-y)*(u-x)-(r-x)*(w-y))/det;
          if(f<0||g<0||f+g>1)continue;
          const z=(1-f-g)*v[3*a+2]+f*v[3*b+2]+g*v[3*c+2];
          grid[17*s+r]=Math.min(grid[17*s+r],z);
        }
    }
    return grid;
  };
  const hair=depthGrid(home.find(p=>p.name==='hair')),head=depthGrid(home.find(p=>p.name==='head'));
  assert.ok(head.every((z,i)=>Number.isFinite(z)&&hair[i]<z));
});
