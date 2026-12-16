// A portable full-body motion study. The camera insert, stadium, card and
// shader-only effects stay in the viewer. Ball motion is always in pitch space.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assemble, applyLook, uniformBody } from '../opening-stage3/build.mjs';
import { encodeGLB } from '../opening-stage3/export.mjs';
import { decode } from '../opening-stage3/player.mjs';
import { START, END, R } from './camera.mjs';
import { animateFace, expression } from './expression.mjs';
import { perform } from './motion.mjs';
import { sharedHeight } from './profile.mjs';

const unit=v=>{const d=Math.hypot(...v);return v.map(x=>x/d);};
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0);

// The bind transforms contain translations only. The columns of each
// skin matrix are therefore the joint's world axes. Convert P^T C using
// the largest quaternion component to avoid dividing by small numbers.
function localRotation(p,c){
  const m=(i,j)=>p[i]*c[j]+p[i+4]*c[j+4]+p[i+8]*c[j+8];
  const d=[m(0,0),m(1,1),m(2,2)],trace=d[0]+d[1]+d[2];
  const q=d.map((x,i)=>1+2*x-trace);
  q.push(1+trace);
  const i=q.indexOf(Math.max(...q));
  if(i===3)return unit([m(2,1)-m(1,2),m(0,2)-m(2,0),m(1,0)-m(0,1),q[3]]);
  const j=(i+1)%3,k=(i+2)%3;
  q[j]=m(i,j)+m(j,i);q[k]=m(i,k)+m(k,i);q[3]=m(k,j)-m(j,k);
  return unit(q);
}

function append(track,q){
  const a=track.rotation;
  // Equivalent antipodes should not cause a spin in an external editor.
  if(a.length&&dot(a.slice(-4),q)<0)q=q.map(x=>-x);
  a.push(...q);
}

function bake(model){
  const times=Array.from({length:(END-START)*100+1},(_,i)=>i/100);
  // Shoulder deflection, rebound apex and the end of the heel roll.
  times.push(12.267,12.877,13.525,13.591,13.674);
  // The first sole trap has less than 0.05 mm clearance. Between full keys,
  // linear travel and spherical joint interpolation can close that gap.
  // Sample this 70 ms hold at 200 Hz for every appearance.
  for(let ms=10165;ms<10230;ms+=10)times.push(ms/1000);
  times.sort((a,b)=>a-b);
  const tracks=model.bones.map((_,bone)=>bone?{bone,rotation:[]}:{bone,translation:[]});
  const ball={translation:[],rotation:[]};
  for(const time of times){
    const {frame,ball:xyz,spin,sideSpin}=perform(model,START+time);
    tracks[0].translation.push(...frame.points[0]);
    for(let j=1;j<tracks.length;j++){
      append(tracks[j],localRotation(frame.skin[model.bones[j].parent],frame.skin[j]));
    }
    ball.translation.push(...xyz);
    // Same rotating shell as the stage, Euler ZXY.
    const [x,y,z]=[spin,.28,.13+sideSpin].map(a=>a*.5);
    const [a,b,c]=[x,y,z].map(Math.cos),[u,v,w]=[x,y,z].map(Math.sin);
    append(ball,[u*b*c-a*v*w,a*v*c+u*b*w,a*b*w+u*v*c,a*b*c-u*v*w]);
  }
  return {clip:{name:'Studio XI entrance and control',times,tracks},ball};
}

// A truncated icosahedron with inset seams and coloured concentric panels.
// No external texture or renderer is needed to see the rotation.
function football(){
  const verts=[],faces=[],position=[],normal=[],color=[],indices=[];
  const phi=(1+Math.sqrt(5))/2;
  for(const a of [-1,1])for(const b of [-phi,phi])verts.push([0,a,b],[a,b,0],[b,0,a]);
  const adjacent=(a,b)=>Math.abs(dot(verts[a],verts[b])-phi)<1e-7;
  const edge=(a,b)=>unit(verts[a].map((x,j)=>2*x+verts[b][j]));
  for(let a=0;a<12;a++){
    const pent=[];
    for(let b=0;b<12;b++)if(adjacent(a,b)){
      pent.push(edge(a,b));
      if(a<b)for(let c=b+1;c<12;c++)if(adjacent(a,c)&&adjacent(b,c)){
        faces.push([edge(a,b),edge(b,a),edge(b,c),edge(c,b),edge(c,a),edge(a,c)]);
      }
    }
    faces.push(pent);
  }
  const white=[.89,.93,.97],navy=[.006,.024,.067],jade=[.024,.63,.41],seam=[.012,.026,.035];
  for(const face of faces){
    const n=unit(face.reduce((p,q)=>p.map((x,i)=>x+q[i])));
    const x=unit(Math.abs(n[1])>.99?[0,-n[2],n[1]]:[n[2],0,-n[0]]);
    const y=[n[1]*x[2]-n[2]*x[1],n[2]*x[0]-n[0]*x[2],n[0]*x[1]-n[1]*x[0]];
    const angle=p=>Math.atan2(dot(p,y),dot(p,x));
    face.sort((p,q)=>angle(p)-angle(q));
    const pent=face.length===5,steps=face.length*4;
    const centre=position.length/3;
    function vertex(p,rgb,radius=R){
      position.push(...p.map(k=>radius*k));normal.push(...p);color.push(...rgb);
    }
    vertex(n,pent?navy:white);
    let prev;
    for(const [t,rgb] of [[.32,pent?navy:white],[.53,pent?navy:white],[.57,pent?jade:white],
      [.65,pent?jade:white],[.69,pent?navy:white],[.86,pent?navy:white],[.965,pent?navy:white],[1,seam]]){
      const row=position.length/3;
      for(let j=0;j<steps;j++){
        const i=Math.floor(j/4),u=(j%4)/4,a=face[i],b=face[(i+1)%face.length];
        const v=unit(n.map((k,l)=>k*(1-t)+t*(a[l]*(1-u)+b[l]*u)));
        vertex(v,rgb,t===1?R-.0007:R);
        const next=(j+1)%steps;
        if(prev===undefined)indices.push(centre,row+j,row+next);
        else indices.push(prev+j,row+j,row+next,prev+j,row+next,prev+next);
      }
      prev=row;
    }
  }
  return {position,normal,color,indices};
}

const face=new Set(['head','eye','lip','brow']);
function facePose(parts,time){
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0];
  const state=expression(time+START);
  const frame=new Float32Array(parts.reduce((n,p)=>n+p.positions.length,0));
  let at=0;
  for(const part of parts){
    const positions=frame.subarray(at,at+part.positions.length);
    animateFace({name:part.name,positions},part,identity,state);
    at+=positions.length;
  }
  return frame;
}

// Select the facial poses and their weight curves once from the base face.
// Pivot on the largest remaining displacement until all residuals are
// below one micrometre. This captures coupled movements such as blinking
// while looking sideways without picking different timings for each head.
function expressionTrack(model,times){
  const parts=model.parts.filter(p=>face.has(p.name));
  const frames=times.map(t=>facePose(parts,t));
  const poses=[],weights=frames.map(()=>[]);
  for(;;){
    let peak=1e-6,chosen=-1,pivot;
    frames.forEach((frame,j)=>{
      for(let i=0;i<frame.length;i++){
        const a=Math.abs(frame[i]);
        if(a>peak){peak=a;chosen=j;pivot=i;}
      }
    });
    if(chosen<0)return {poses,weights:weights.flat()};
    if(poses.length>=16)throw Error('Unexpected expression rank');
    const shape=frames[chosen].slice();
    poses.push({time:times[chosen],prior:weights[chosen].slice()});
    frames.forEach((frame,j)=>{
      const weight=frame[pivot]/shape[pivot];
      weights[j].push(weight);
      if(weight)for(let i=0;i<frame.length;i++)frame[i]-=weight*shape[i];
    });
  }
}

// Each selected frame had contributions from earlier poses. Subtract
// those contributions on the new geometry to recover its morph targets.
function blendShapes(parts,poses){
  const shapes=[];
  for(const {time,prior} of poses){
    const target=facePose(parts,time);
    prior.forEach((weight,j)=>{
      const prev=shapes[j];
      if(weight)for(let i=0;i<target.length;i++)target[i]-=weight*prev[i];
    });
    shapes.push(target);
  }
  return shapes;
}

// Extend the finished character GLB with an independent, unskinned prop.
// The original studio decoder intentionally supports only the character.
function addDetails(glb,ball,model,{poses,weights},profile){
  const boundary=20+glb.readUInt32LE(12);
  const doc=JSON.parse(glb.toString('utf8',20,boundary));
  doc.scenes[0].extras={sharedHeight};
  if(profile){
    const {name,number,position}=profile;
    doc.scenes[0].name=name+' / Studio XI';
    doc.scenes[0].extras.athlete={name,number,position};
  }
  const chunks=[glb.subarray(boundary+8)],buffer=doc.buffers[0];
  function put(data,type,target){
    const index=target===34963,n=type==='SCALAR'?1:type==='VEC3'?3:4;
    const bytes=Buffer.alloc(data.length*(index?2:4));
    data.forEach((v,i)=>index?bytes.writeUInt16LE(v,2*i):bytes.writeFloatLE(v,4*i));
    const view={buffer:0,byteOffset:buffer.byteLength,byteLength:bytes.length,target};
    const accessor={bufferView:doc.bufferViews.push(view)-1,componentType:index?5123:5126,type,count:data.length/n};
    if(type==='VEC3'&&target===34962){
      accessor.min=[Infinity,Infinity,Infinity];accessor.max=accessor.min.map(()=>-Infinity);
      data.forEach((v,i)=>{
        const j=i%3;
        accessor.min[j]=Math.min(accessor.min[j],Math.fround(v));
        accessor.max[j]=Math.max(accessor.max[j],Math.fround(v));
      });
    }
    chunks.push(bytes);buffer.byteLength+=bytes.length;
    return doc.accessors.push(accessor)-1;
  }
  const {position,normal,color,indices}=football();
  const material=doc.materials.push({name:'Panel leather',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.45}})-1;
  const attributes={POSITION:put(position,'VEC3',34962),NORMAL:put(normal,'VEC3',34962),COLOR_0:put(color,'VEC3',34962)};
  const mesh=doc.meshes.push({primitives:[{attributes,indices:put(indices,'SCALAR',34963),material}]})-1;
  const node=doc.nodes.push({name:'Football',mesh,translation:ball.translation.slice(0,3),rotation:ball.rotation.slice(0,4)})-1;
  doc.scenes[0].nodes.push(node);
  const {samplers,channels}=doc.animations[0];
  for(const path of ['translation','rotation']){
    const output=put(ball[path],path==='translation'?'VEC3':'VEC4');
    const sampler=samplers.push({input:samplers[0].input,output,interpolation:'LINEAR'})-1;
    channels.push({target:{node,path},sampler});
  }
  // Only the facial primitives need morph data. They share the same skin.
  const body=doc.meshes[0],primitives=body.primitives.filter(p=>face.has(p.extras.part));
  body.primitives=body.primitives.filter(p=>!face.has(p.extras.part));
  const parts=model.parts.filter(p=>face.has(p.name));
  const shapes=blendShapes(parts,poses);
  let start=0;
  primitives.forEach((primitive,i)=>{
    const end=start+parts[i].positions.length;
    primitive.targets=shapes.map(shape=>({POSITION:put(shape.subarray(start,end),'VEC3',34962)}));
    start=end;
  });
  const faceMesh=doc.meshes.push({primitives,weights:shapes.map(()=>0)})-1;
  const faceNode=doc.nodes.push({name:'Expression',mesh:faceMesh,skin:0})-1;
  doc.scenes[0].nodes.push(faceNode);
  const output=put(weights,'SCALAR');
  const sampler=samplers.push({input:samplers[0].input,output,interpolation:'LINEAR'})-1;
  channels.push({target:{node:faceNode,path:'weights'},sampler});
  const json=Buffer.from(JSON.stringify(doc)),padding=Buffer.alloc((4-json.length%4)%4,32);
  const header=Buffer.from(glb.subarray(0,20)),bin=Buffer.from(glb.subarray(boundary,boundary+8));
  header.writeUInt32LE(28+json.length+padding.length+buffer.byteLength,8);
  header.writeUInt32LE(json.length+padding.length,12);
  bin.writeUInt32LE(buffer.byteLength,0);
  return Buffer.concat([header,json,padding,bin,...chunks]);
}

// Portable GLBs are snapshots. Derive all 45 animation channels from
// the same base actor, including the ball and expression weights.
function prepare(base){
  const bind=decode(encodeGLB({...base,clips:[]}));
  const {clip,ball}=bake(bind),expressions=expressionTrack(bind,clip.times);
  return (profile=null)=>{
    const parts=applyLook(base,profile).parts;
    const glb=encodeGLB({...base,parts,clips:[clip]});
    return addDetails(glb,ball,profile?decode(glb):bind,expressions,profile);
  };
}

export function preparePerformance(){
  return prepare(assemble(false,true));
}

export function buildPerformance(profile=null){
  return preparePerformance()(profile);
}

// The viewer applies kit graphics at draw time. External tools get the
// same detailed garment without a player name, number or fixed print.
export function makeUniformBase(){
  return prepare(uniformBody())();
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=new URL('../../artifacts/sequence/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const out=new URL('StudioXI_Base_C131.glb',dir),glb=makeUniformBase();
  await writeFile(out,glb);
  console.log(fileURLToPath(out),glb.length);
}
