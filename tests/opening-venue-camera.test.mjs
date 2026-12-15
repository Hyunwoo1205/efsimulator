import test from 'node:test';
import assert from 'node:assert/strict';
import { CUT, REVEAL } from '../prototypes/opening-stage2/camera.mjs';
import { decode, deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { buildEntrance } from '../prototypes/opening-stage4/build.mjs';
import { framing4 } from '../prototypes/opening-stage4/scene.mjs';
import { venueCamera } from '../prototypes/opening-stage4/venue-camera.mjs';

const sizes = [[1280,720],[960,720],[540,960]];
const paths = ['A','B'];

function visible(C,point,pad){
  const [x,y,d]=C.project(...point);
  if(!(d>0 && Math.min(x,y,C.w-x,C.h-y)>pad))assert.fail([C.path,C.w,C.t,x,y,d].join(' '));
}

test('T059 tactical view frames 105 × 68 m and wide shots retain the full 9.15 m circle',()=>{
  for(const [w,h] of sizes){
    const camera=(v,t=0,path='A')=>venueCamera(w,h,t,path,'left',v);
    const top=camera('top');
    for(const x of [-34,34])for(const z of [-52.5,52.5])visible(top,[x,0,z],Math.min(w,h)*.05);
    const mid=top.project(0,0,0),end=top.project(0,0,52.5);
    assert.ok(Math.abs(end[w>h?0:1]-mid[w>h?0:1])>.34*Math.max(w,h));
    for(const view of ['top','circle','bowl']){
      const a=camera(view),b=camera(view,6,'B');
      assert.deepEqual(a.eye,b.eye);
      assert.deepEqual(a.project(1,2,3),b.project(1,2,3));
      assert.equal(b.reveal,0);
      assert.ok(Math.abs(Math.hypot(a.eye[0],a.eye[2])-a.shot.distance)<1e-8);
      const [x,y]=a.project(0,a.shot.aim,0);
      assert.ok(Math.abs(x-w/2)<1e-6 && Math.abs(y-h/2)<1e-6);
    }
    for(const C of [camera('circle'),camera('bowl'),camera('arena'),camera('arena',CUT,'B')]){
      for(let i=0;i<360;i++){
        const a=Math.PI*i/180;
        visible(C,[9.15*Math.cos(a),0,9.15*Math.sin(a)],.05*Math.min(w,h));
      }
    }
  }
});

test('T059 only path B cuts at heel strike, both paths share the stage 4 card framing',()=>{
  for(const [w,h] of sizes)for(const path of paths)for(const side of ['left','right']){
    let prev;
    const times=[...Array.from({length:361},(_,i)=>i/60),REVEAL,4.53].sort((a,b)=>a-b);
    for(const t of times){
      const C=venueCamera(w,h,t,path,side);
      if(prev){
        const delta=Math.hypot(...prev.eye.map((x,i)=>C.eye[i]-x));
        assert.ok(t===CUT && path==='B'?delta>20:delta<.8, [t,path,delta].join(' '));
      }
      prev=C;
      if(t<REVEAL)continue;
      const base=framing4(w,h,t,path,side);
      for(const key of ['card','reveal','eye','shot','f','cx','cy'])assert.deepEqual(C[key],base[key]);
      assert.deepEqual(C.project(-.5,1.7,.4),base.project(-.5,1.7,.4));
    }
  }
});

// Before the reveal, check the projected corners of each moving part's box.
// Positive depth makes these conservative bounds on all contained triangles.
for(const low of [false,true])test('T059 new venue approach keeps the entire '+(low?'lite':'full')+' player inside the shot',()=>{
  const model=decode(buildEntrance(low)),cache=[];
  for(let i=0;i/60<REVEAL;i++){
    const t=i/60;
    const cameras=sizes.flatMap(([w,h])=>paths.map(path=>venueCamera(w,h,t,path)));
    for(const {positions:p} of deform(model,pose(model,0,t),cache)){
      const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
      for(let j=0;j<p.length;j++){
        const k=j%3;
        lo[k]=Math.min(lo[k],p[j]);
        hi[k]=Math.max(hi[k],p[j]);
      }
      for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]]){
        for(const C of cameras)visible(C,[x,y,z],20);
      }
    }
  }
});
