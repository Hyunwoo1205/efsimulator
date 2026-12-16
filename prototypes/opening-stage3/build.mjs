import { isOverlay } from './physique.mjs';
import { homeDye } from './kit.mjs';
import { makeBody } from './body.mjs';
import { makeHead, finishPortrait } from './head.mjs';
import { skeleton, weightField, motion } from './rig.mjs';
import { encodeGLB } from './export.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const linear = v => v<=.04045 ? v/12.92 : ((v+.055)/1.055)**2.4;

const srgb=v=>Math.round(255*(v<.0031308?12.92*v:1.055*v**(1/2.4)-.055));

export function assemble(low=false,detailed=false,profile=null){
  if(profile&&(!detailed||low))throw Error('Appearances require the detailed rig');
  const bones=skeleton();
  const base={bones,parts:geometry(bones,low,detailed,null),clips:motion(bones),low};
  return applyLook(base,profile);
}

// A single unprinted player for all C131 uniforms. The shared garment
// carries the print in its bind coordinates, with no fixed 11 underneath.
export function uniformBody(){
  const body=assemble(false,true);
  return {...body,parts:body.parts.filter(p=>p.name!=='print'),clips:[]};
}

// Derive a portable snapshot without rebuilding the skeleton or limbs.
export function applyLook(base,profile){
  if(!profile)return base;
  if(profile.id!=='yamal'||base.low)throw Error('Unknown appearance or incompatible rig');
  const surfaces=new Map(geometry(base.bones,false,true,profile).map(p=>[p.name,p]));
  const parts=base.parts.map(p=>{
    if(isOverlay(p.name)){
      if(!surfaces.has(p.name))throw Error('Missing appearance part: '+p.name);
      return surfaces.get(p.name);
    }
    if(p.name==='tape.R')return p;
    const colors=p.colors.slice(),dye=homeDye(p.name);
    for(let i=0;i<colors.length;i+=3){
      if(p.name==='neck'){
        colors[i]*=.57843;colors[i+1]*=.43111;colors[i+2]*=.38207;
        continue;
      }
      const key='#'+colors.slice(i,i+3).map(v=>srgb(v).toString(16).padStart(2,'0')).join('');
      if(dye[key])for(let j=0;j<3;j++)colors[i+j]=linear(parseInt(dye[key].slice(1+j*2,3+j*2),16)/255);
    }
    return {...p,colors};
  });
  return {...base,parts};
}

function geometry(bones,low,detailed,profile){
  const weights=weightField(bones,detailed&&!low);
  const groups=new Map();
  // The same base dye travels with the close-up GLB, on-field shirt and card.
  const kit={ '#163149':'#0d796c', '#0a1b30':'#043f4a', '#102840':'#075856', '#21435d':'#148d82' };
  const sock={ '#163149':'#0b615c', '#0a1b30':'#042e3b', '#102840':'#064449', '#21435d':'#10746c' };
  function emit(name,a,b,c,hex) {
    if(profile&&name==='neck')return;
    if(!profile&&detailed&&!low&&/^(kit|sleeve|collar|sock)/.test(name)){
      hex=(name.startsWith('sock.')?sock:kit)[hex]??hex;
    }
    if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Invalid colour '+hex);
    const [u,v,w]=b.map((x,i)=>x-a[i]),[x,y,z]=c.map((x,i)=>x-a[i]);
    const n=[v*z-w*y,w*x-u*z,u*y-v*x],len=Math.hypot(...n);
    if(len<1e-7)return;
    if(!groups.has(name))groups.set(name,{name,positions:[],indices:[],colors:[],normals:[],
      weights:[],joints:[],vertices:new Map(),smooth:new Map(),refs:[]});
    const g=groups.get(name);
    for(const point of [a,b,c]) {
      const key=point.map(v=>Math.round(v*1e5)).join(',');
      const id=key+hex;
      if(!g.smooth.has(key))g.smooth.set(key,[0,0,0]);
      const normal=g.smooth.get(key);
      for(let i=0;i<3;i++)normal[i]+=n[i]/len;
      if(!g.vertices.has(id)){
        g.vertices.set(id,g.positions.length/3);
        g.positions.push(...point.map(v=>v/1000));
        for(let j=1;j<=5;j+=2)g.colors.push(linear(parseInt(hex.slice(j,j+2),16)/255));
        g.refs.push(normal);
        const pairs=weights(name,point);
        for(let j=0;j<4;j++){
          const [index,value]=pairs[j]||[0,0];
          g.joints.push(index);g.weights.push(value);
        }
      }
      g.indices.push(g.vertices.get(id));
    }
  }
  // Only the close-up study opts into denser geometry and facial colour.
  makeBody(emit,low,detailed&&!low,profile);
  makeHead(emit,low,detailed&&!low,profile);
  const parts=[];
  for(const {vertices,smooth,refs,...part} of groups.values()){
    for(const normal of refs){
      const n=Math.hypot(...normal);
      part.normals.push(...(n<1e-8?[0,1,0]:normal.map(v=>v/n)));
    }
    if(detailed&&!low)finishPortrait(part.name,part.positions,part.colors,profile);
    parts.push(part);
  }
  return parts;
}
// Store the rig and physical surfaces exactly once. Each additional look
// adds only face, uniform and small sRGB streams for unchanged surfaces.
export function packLooks(profiles){
  const base=assemble(false,true),parts=base.parts.slice();
  const looks=profiles.map(profile=>{
    const tints={};
    if(profile)for(const [i,p] of applyLook(base,profile).parts.entries()){
      if(isOverlay(p.name))parts.push({...p,name:profile.id+'/'+p.name});
      else if(p.colors!==base.parts[i].colors)tints[p.name]=Buffer.from(p.colors.map(srgb)).toString('base64');
    }
    return {profile,tints};
  });
  return {looks,model:encodeGLB({...base,parts,clips:[]}).toString('base64')};
}

export function buildGLB(low=false) {
  return encodeGLB(assemble(low));
}
const read = async file => (await readFile(new URL(file,import.meta.url),'utf8')).replaceAll('\r\n','\n');
export function buildViewer(files) {
  return inlineViewer(files);
}

export async function inlineViewer(files,stage4=false) {
  // Inline only our fixed list of scene modules. Both meshes are decoded from
  // the same binary files that open in glTF tools, without web requests.
  const sources=['../opening-stage2/camera','../opening-stage2/arena','player','render'];
  if(stage4)sources.push('../opening-stage4/scene');
  const modules=await inlineModules(sources);
  return (await read(stage4?'../opening-stage4/viewer.html':'viewer.html')).replace('/* MODULES */',()=>modules)
    .replace('/* MODELS */',()=>JSON.stringify(files.map(f=>f.toString('base64'))));
}

// All source paths are fixed at build time, relative to this module.
export async function inlineModules(sources){
  const modules=[];
  const symbol=name=>name.replaceAll('-','_');
  for(const p of sources){
    const name=symbol(p.split('/').at(-1)),source=await read(p+'.mjs');
    const exports=[...source.matchAll(/^export (?:function|const) (\w+)/gm)].map(m=>m[1]);
    const body=source.replace(/^import (\{[^\n]+\}) from '[^']*\/([\w-]+)\.mjs';/gm,(_,names,id)=>'const '+names+'='+symbol(id)+';')
      .replace(/^export /gm,'');
    modules.push('const '+name+'=(()=>{\n'+body+'\nreturn {'+exports.join(',')+'};\n})();');
  }
  return modules.join('\n');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=new URL('../../artifacts/stage3/',import.meta.url);
  await mkdir(dir,{recursive:true});
  const files=[buildGLB(),buildGLB(true)];
  const manifest={author:'eFsimulator / Studio XI',source:'Studio XI figure and fit (T059 C120), rig and two test clips (C118)',
    units:'metres',axes:'Y up, +Z forward',models:[]};
  for(const [index,file] of files.entries()){
    const name=index?'StudioXI_Lite.glb':'StudioXI.glb';
    await writeFile(new URL(name,dir),file);
    const json=JSON.parse(file.toString('utf8',20,20+file.readUInt32LE(12)));
    const props=json.meshes[0].primitives;
    manifest.models.push({name,sha256:createHash('sha256').update(file).digest('hex'),bytes:file.length,
      bones:json.skins[0].joints.length,clips:json.animations.map(a=>a.name),
      vertices:props.reduce((n,p)=>n+json.accessors[p.attributes.POSITION].count,0),
      triangles:props.reduce((n,p)=>n+json.accessors[p.indices].count/3,0)});
  }
  const report=JSON.stringify(manifest,null,2)+'\n';
  console.log(report);
  await writeFile(new URL('StudioXI.json',dir),report);
  // Keep template errors isolated. GLB and manifest export
  // must also be usable without a browser template.
  if(process.argv.includes('--viewer')){
    await writeFile(new URL('eFsimulator_Stage3.html',dir),await buildViewer(files));
  }
}
