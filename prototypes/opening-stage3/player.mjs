// Reader for our own GLBs (one mesh, one skin, ordered joints and rotation
// tracks with optional root travel). No model-generation inputs are used to reconstruct the pose.
// Decode without the boxed character array allocated by Uint8Array.from(string).
export function unpackBase64(source){
  if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(source);
  const raw=atob(source),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return bytes;
}

export function decode(bytes) {
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u=i=>view.getUint32(i,true);
  const end=20+u(12), base=bytes.byteOffset+end+8;
  if(u(0)!==0x46546c67||u(4)!==2||u(8)!==bytes.length||u(16)!==0x4e4f534a||
    u(end+4)!==0x004e4942||end+8+u(end)!==bytes.length)throw Error('Invalid Studio XI GLB');
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)));
  const table=doc.accessors.map(a=>{
    const v=doc.bufferViews[a.bufferView];
    const T=({5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    return new T(bytes.buffer,base+v.byteOffset+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC3:3,VEC4:4,MAT4:16})[a.type]);
  });
  const skin=doc.skins[0];
  const inverse=table[skin.inverseBindMatrices];
  const bones=skin.joints.map(index=>{
    const node=doc.nodes[index];
    return {name:node.name,local:node.translation,parent:-1};
  });
  bones.forEach((b,i)=>{
    for(const c of doc.nodes[i].children||[])bones[c].parent=i;
  });
  const parts=doc.meshes[0].primitives.map(p=>{
    const a=p.attributes;
    const positions=table[a.POSITION];
    const rgb=table[a.COLOR_0].map(v=>255*(v<.0031308?12.92*v:1.055*v**(1/2.4)-.055));
    return {name:p.extras.part,positions,indices:table[p.indices],rgb,normals:table[a.NORMAL],
      joints:table[a.JOINTS_0],weights:table[a.WEIGHTS_0]};
  });
  const clips=(doc.animations??[]).map(a=>{
    const times=table[a.samplers[0].input];
    const tracks=a.channels.map(c=>{
      const {node:id,path}=c.target, sampler=a.samplers[c.sampler];
      if (sampler.input!==a.samplers[0].input || sampler.interpolation!=='LINEAR' ||
          !(path==='rotation' || (path==='translation' && id===0))) throw Error('Unsupported Studio XI track');
      const keys=table[sampler.output];
      if (keys.length!==times.length*(path==='translation'?3:4)) throw Error('Invalid key count');
      return {id,path,keys};
    });
    return {name:a.name,times,duration:times.at(-1),tracks};
  });
  const triangles=parts.reduce((n,p)=>n+p.indices.length/3,0);
  return {bones,parts,inverse,clips,triangles};
}

function normalizeRotation(q){
  const norm=Math.hypot(q[0],q[1],q[2],q[3]);
  return [q[0]/norm,q[1]/norm,q[2]/norm,q[3]/norm];
}

function interpolate(keys,j,k) {
  const a=keys.subarray(j*4,j*4+4),b=keys.subarray(j*4+4,j*4+8);
  const dot=a.reduce((sum,v,i)=>sum+v*b[i],0);
  const theta=Math.acos(Math.min(1,Math.abs(dot))), den=Math.sin(theta);
  const s=theta<1e-6?1-k:Math.sin((1-k)*theta)/den;
  const t=(dot<0?-1:1)*(theta<1e-6?k:Math.sin(k*theta)/den);
  return normalizeRotation(Array.from(a,(v,i)=>s*v+t*b[i]));
}

function compose(parent,[x,y,z,w],offset) {
  const local=[
    1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),offset[0],
    2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),offset[1],
    2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y),offset[2]
  ];
  if(!parent)return local;
  const m=[];
  for(let i=0;i<12;i+=4)for(let j=0;j<4;j++){
    m.push(parent[i]*local[j]+parent[i+1]*local[j+4]+parent[i+2]*local[j+8]+(j===3?parent[i+3]:0));
  }
  return m;
}
export function pose(model,index=-1,seconds=0) {
  const {clips,bones}=model,clip=clips[index],rotations=[];
  let root=bones[0].local;
  if(clip) {
    const t=Math.max(0,Math.min(clip.duration,seconds));
    const times=clip.times;
    let j=0;
    while(j<times.length-2&&t>times[j+1])j++;
    const k=(t-times[j])/(times[j+1]-times[j]);
    for(const {id,path,keys} of clip.tracks) {
      if(path==='translation')root=[0,1,2].map(i=>keys[3*j+i]*(1-k)+keys[3*j+3+i]*k);
      else rotations[id]=interpolate(keys,j,k);
    }
  }
  return poseFromRotations(model,root,rotations);
}

// Procedural motion already supplies a single instant. At the first of two
// identical keys interpolation only normalizes q. Keep that exact division.
export function poseFromJoints(model,root,joints){
  const rotations=model.bones.map(({name})=>{
    const q=joints[name];
    return q&&normalizeRotation(q);
  });
  return poseFromRotations(model,root,rotations);
}

function poseFromRotations({bones,inverse},root,rotations){
  const global=[],skin=[],points=[];
  bones.forEach((b,i)=>{
    const m=compose(global[b.parent],rotations[i]||[0,0,0,1],i===0?root:b.local);
    global.push(m);points.push([m[3],m[7],m[11]]);
    const a=m.slice();
    const f=i*16+12;
    for(let k=0;k<12;k+=4)a[k+3]+=m[k]*inverse[f]+m[k+1]*inverse[f+1]+m[k+2]*inverse[f+2];
    skin.push(a);
  });
  return {points,skin};
}

// Pre-bind the existing pose cache directly to the renderer's attributes.
// Keep the bind pose immutable, including between blinks and reverse seeks.
export function deformationViews(parts,positions,normals){
  let offset=0;
  return parts.map(part=>{
    const start=offset;
    offset+=part.positions.length;
    return {...part,positions:positions.subarray(start,offset),normals:normals.subarray(start,offset)};
  });
}

// Linear blend skinning of positions and normals, with a scratch output
// buffer per primitive. Pass a separate cache to retain an earlier frame.
export function deform(model,frame,cache=[]) {
  return model.parts.map((p,i)=>{
    const {positions:pos,normals:n,joints,weights}=p;
    const out=cache[i]??={...p,positions:new Float32Array(pos.length),normals:new Float32Array(n.length)};
    for(let a=0,j=0;a<pos.length;a+=3,j+=4){
      const x=pos[a],y=pos[a+1],z=pos[a+2],nx=n[a],ny=n[a+1],nz=n[a+2];
      let X=0,Y=0,Z=0,A=0,B=0,C=0;
      for(let k=j;k<j+4&&weights[k];k++){
        const m=frame.skin[joints[k]],w=weights[k];
        X+=w*(m[0]*x+m[1]*y+m[2]*z+m[3]);
        Y+=w*(m[4]*x+m[5]*y+m[6]*z+m[7]);
        Z+=w*(m[8]*x+m[9]*y+m[10]*z+m[11]);
        A+=w*(m[0]*nx+m[1]*ny+m[2]*nz);
        B+=w*(m[4]*nx+m[5]*ny+m[6]*nz);
        C+=w*(m[8]*nx+m[9]*ny+m[10]*nz);
      }
      out.positions[a]=X;out.positions[a+1]=Y;out.positions[a+2]=Z;
      const inv=1/(Math.hypot(A,B,C)||1);
      out.normals[a]=A*inv;out.normals[a+1]=B*inv;out.normals[a+2]=C*inv;
    }
    return out;
  });
}
