import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { decode, pose, deform } from '../prototypes/opening-stage3/player.mjs';
import { framing } from '../prototypes/opening-stage2/camera.mjs';

const dimensions=[[1280,720],[960,720],[540,960]];
for (const low of [false,true]) test('T059 reopened '+(low?'light':'full')+' GLB holds planted boots and clears the card',()=>{
  const bytes=buildGLB(low);
  assert.ok(bytes.equals(buildGLB(low)));
  const model=decode(bytes);
  const cache=[];
  const margins=[Infinity,Infinity,Infinity];
  let floor=Infinity,peak=0,drift=0,bindError=0;
  for(const [c,clip] of model.clips.entries()){
    for(let step=0;step<=clip.duration*60;step++){
      const t=step/60;
      const mesh=deform(model,pose(model,c,t),cache);
      for(const [i,p] of mesh.entries()){
        const xyz=p.positions,base=model.parts[i].positions;
        if(!step||step===clip.duration*60){
          for(let j=0;j<xyz.length;j++)bindError=Math.max(bindError,Math.abs(xyz[j]-base[j]));
        }
        if(!p.name.startsWith('boot.'))continue;
        let sole=Infinity;
        for(let j=1;j<xyz.length;j+=3)sole=Math.min(sole,xyz[j]);
        floor=Math.min(floor,sole);
        if(c===1&&p.name==='boot.L')peak=Math.max(peak,sole);
        else for(let j=0;j<xyz.length;j++)drift=Math.max(drift,Math.abs(xyz[j]-base[j]));
      }
      if(c!==0||t<=3.82)continue;
      for(const [k,[w,h]] of dimensions.entries())for(const path of ['A','B'])for(const side of ['left','right']){
        const {project,card}=framing(w,h,t,path,side);
        for(const p of mesh){
          // In portrait the shins may be hidden. Keep the head and hands visible.
          if(k===2&&!/^(head|hair|eye|ear|brow|lip|hand|thumb|index|middle|ring|pinky)/.test(p.name))continue;
          const v=p.positions;
          for(let j=0;j<v.length;j+=3){
            const [x,y]=project(v[j],v[j+1],v[j+2]);
            const gap=k===2?card.y-y:side==='left'?x-card.x-card.w:card.x-x;
            margins[k]=Math.min(margins[k],gap);
          }
        }
      }
    }
  }
  console.log({low,floor,peak,drift,bindError,margins});
  assert.ok(floor>=-1e-6&&peak>.13&&peak<.16);
  assert.ok(drift<1e-6&&bindError<1e-6);
  assert.ok(margins.every(gap=>Number.isFinite(gap)&&gap>45));
});
