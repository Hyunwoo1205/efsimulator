import test from 'node:test';
import assert from 'node:assert/strict';
import { drawArena } from '../prototypes/opening-stage2/arena.mjs';
import { venueCamera } from '../prototypes/opening-stage4/venue-camera.mjs';
import { framing } from '../prototypes/opening-stage2/camera.mjs';

// Retain world coordinates at the canvas boundary. Tracking paths instead
// of constants also catches a wrong axis, missing end or stale small ring.
function capture(C) {
  const vertices=new Map(),fills=[];
  let path;
  const gradient=()=>({addColorStop(){}});
  function add(id) { if(vertices.has(id))path.push(vertices.get(id)); }
  const g={
    createLinearGradient:gradient,createRadialGradient:gradient,globalAlpha:1,
    save(){},restore(){},translate(){},scale(){},fillRect(){},clip(){},
    beginPath(){path=[];},closePath(){},moveTo:add,lineTo:add,stroke(){},
    fill(){if(path.length)fills.push(path);}
  };
  drawArena(g,{...C,project(x,y,z){
    const depth=C.project(x,y,z)[2];
    // Place all points in view, with a unique horizontal coordinate.
    const key=C.w/2+vertices.size/10000;
    vertices.set(key,{x,y,z,depth});
    return [key,C.h/2,depth];
  }});
  return fills;
}
const near=(a,b)=>Math.abs(a-b)<1e-7;
const markings=fills=>fills.find(path=>path.length>100&&path.every(v=>v.y===0));

test('T059 fallback draws the full pitch, markings and goal openings at player scale',()=>{
  const C=framing(1280,720,3);
  const fills=capture({...C,shot:{...C.shot,distance:125},project:()=>[0,0,125]});
  const paint=markings(fills);
  assert.ok(paint);
  const has=(x,z)=>paint.some(v=>near(v.x,x)&&near(v.z,z));
  assert.ok(has(-34,-.06)&&has(34,.06));
  for(const s of [-1,1]){
    for(const u of [-1,1]){
      assert.ok(has(u*34,s*52.5)&&has(u*33.88,s*52.5));
      assert.ok(has(u*20.16,s*36)&&has(u*9.16,s*47));
      assert.ok(has(u*33,s*52.5)&&has(u*34,s*51.5));
      const frame=fills.flat().filter(v=>near(v.z,s*52.5)&&near(v.x,u*3.66));
      assert.ok(frame.some(v=>near(v.y,0))&&frame.some(v=>near(v.y,2.44)));
    }
    assert.ok(has(0,s*32.35)&&has(0,s*41.61));
  }
  const radii=paint.map(v=>Math.hypot(v.x,v.z)).filter(r=>r>.2&&r<25);
  assert.ok(radii.length>100);
  assert.ok(near(Math.min(...radii),9.03)&&near(Math.max(...radii),9.15));
});

test('T059 near-camera markings stay in front of the lens through both paths and the cut',()=>{
  for(const path of ['A','B'])for(const t of [0,.8,1.25,2.09,2.1,2.84,4.53,6]){
    for(const camera of [framing,venueCamera]){
      const paint=markings(capture(camera(1280,720,t,path)));
      assert.ok(paint && paint.every(v=>v.depth>=.1-1e-7),path+' at '+t);
    }
  }
});

test('T059 no-WebGL venue views fit the full pitch from above and the centre circle in all views',()=>{
  for(const [w,h] of [[1280,720],[960,720],[540,960]])for(const view of ['top','bowl','circle']){
    const C={...venueCamera(w,h,3,'A','left',view),view};
    const paint=markings(capture(C));
    const required=view==='top'?paint:paint.filter(v=>near(Math.hypot(v.x,v.z),9.15));
    assert.ok(required.length>100);
    for(const {x,y,z} of required){
      const [u,v,d]=C.project(x,y,z);
      assert.ok(d>0&&Math.min(u,v,w-u,h-v)>20,view+' '+w);
    }
  }
});
