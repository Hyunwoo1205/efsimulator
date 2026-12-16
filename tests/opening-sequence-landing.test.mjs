import test from 'node:test';
import assert from 'node:assert/strict';
import {buildGLB,assemble} from '../prototypes/opening-stage3/build.mjs';
import {decode,deform} from '../prototypes/opening-stage3/player.mjs';
import {encodeGLB} from '../prototypes/opening-stage3/export.mjs';
import {perform} from '../prototypes/opening-sequence/motion.mjs';

const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// Closest distance to the skinned triangles, including the stud faces.
// Project the ball centre onto each plane. Outside the triangle (or for
// a degenerate face), the closest point lies on an edge.
function bootGap({positions:p,indices},ball){
  let low=Infinity;
  const vertex=i=>[p[i*3]-ball[0],p[i*3+1]-ball[1],p[i*3+2]-ball[2]];
  function edge(a,b){
    const d=sub(b,a),h=dot(d,d);
    const t=h===0?0:Math.max(0,Math.min(1,-dot(a,d)/h));
    low=Math.min(low,dot(a,a)+2*t*dot(a,d)+t*t*h);
  }
  for(let i=0;i<indices.length;i+=3){
    const a=vertex(indices[i]),b=vertex(indices[i+1]),c=vertex(indices[i+2]);
    const u=sub(b,a),v=sub(c,a);
    const m=dot(u,u),n=dot(v,v),r=dot(u,v),s=dot(a,u),q=dot(a,v),d=m*n-r*r;
    const x=(q*r-s*n)/d,y=(s*r-q*m)/d;
    if(x>=0&&y>=0&&x+y<=1)low=Math.min(low,dot(a,a)+x*s+y*q);
    else{edge(a,b);edge(b,c);edge(c,a)}
  }
  return Math.sqrt(low)-.11;
}

for(const level of ['full','lite','detailed'])test('T059 · '+level+' rebound, sole trap and heel settlement at 13.35–13.70 s',ctx=>{
  const model=decode(level==='detailed'?encodeGLB(assemble(false,true)):buildGLB(level==='lite')),cache=[];
  const mesh={parts:model.parts.filter(p=>p.name==='boot.R')};
  const id=name=>model.bones.findIndex(b=>b.name===name);
  const support=id('foot.L'),right=[id('foot.R'),id('shin.R')];
  const at=t=>perform(model,t);
  const anchor=at(16.35).frame.points[support],held=at(16.63);
  let minGap=Infinity,maxTrap=0,peakSpeed=0,peakAcceleration=0,prev,velocities;
  // Scene seconds = file seconds + 3. Sample across key boundaries,
  // including the 44 ms in which the heel continues lowering after touch.
  for(let ms=16350;ms<=16700;ms++){
    const {frame,ball,spin,sideSpin}=at(ms/1000),points=frame.points;
    const gap=bootGap(deform(mesh,frame,cache)[0],ball);
    minGap=Math.min(minGap,gap);
    assert.ok(ball[1]>=.11-1e-8 && Math.hypot(...sub(points[support],anchor))<1e-6);
    if(ms===16596)assert.ok(gap>.045&&gap<.065);
    if(ms>=16630){
      maxTrap=Math.max(maxTrap,gap);
      assert.deepEqual(ball,held.ball);
      assert.equal(spin,held.spin);
      assert.equal(sideSpin,held.sideSpin);
    }
    if(prev){
      const next=right.map(i=>sub(points[i],prev[i]).map(x=>x*1000));
      for(const [i,v] of next.entries()){
        peakSpeed=Math.max(peakSpeed,Math.hypot(...v));
        if(velocities)peakAcceleration=Math.max(peakAcceleration,1000*Math.hypot(...sub(v,velocities[i])));
      }
      velocities=next;
    }
    prev=points;
  }
  assert.ok(minGap>=0&&maxTrap<.0005);
  assert.ok(peakSpeed<4&&peakAcceleration<100);
  assert.ok(held.frame.points[right[0]][1]-at(16.674).frame.points[right[0]][1]>.004);
  // Horizontal velocity must carry through the turf bounce, then reach zero.
  const x=t=>at(t).ball[0];
  const vx=(a,b)=>(x(b)-x(a))/(b-a);
  assert.ok(vx(16.46,16.461)<-.07&&Math.abs(vx(16.459,16.46)-vx(16.46,16.461))<.002);
  assert.ok(Math.abs(vx(16.629,16.63))<.001);
  ctx.diagnostic(JSON.stringify({minGap,maxTrap,peakSpeed,peakAcceleration}));
});
