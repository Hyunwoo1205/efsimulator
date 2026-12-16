import test from 'node:test';
import assert from 'node:assert/strict';
import {uniformBody} from '../prototypes/opening-stage3/build.mjs';
import {encodeGLB} from '../prototypes/opening-stage3/export.mjs';
import {decode,deform} from '../prototypes/opening-stage3/player.mjs';
import {perform} from '../prototypes/opening-sequence/motion.mjs';
import {START,H,R,VOLLEY_AT,lens} from '../prototypes/opening-sequence/camera.mjs';
import {compose} from '../prototypes/opening-sequence/composition.mjs';

const model=decode(encodeGLB(uniformBody())),cache=[];
const formats=[16/9,4/3,9/16];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const deg=180/Math.PI;

// Physical camera rotation includes bank. The trace of the relative
// orientation is 1 + 2 cos(angle), independent of field of view and shift.
function basis({eye,target,roll}){
  const delta=target.map((v,i)=>v-eye[i]),depth=Math.hypot(...delta);
  const forward=delta.map(v=>v/depth),[x,y,z]=forward,h=Math.hypot(x,z);
  const right=[-z/h,0,x/h],up=[-x*y/h,h,-z*y/h];
  const c=Math.cos(roll/deg),s=Math.sin(roll/deg);
  const axes=[right.map((v,i)=>v*c+up[i]*s),up.map((v,i)=>v*c-right[i]*s),forward];
  return {axes,depth};
}
function turn(a,b){
  const trace=a.axes.reduce((sum,v,i)=>sum+dot(v,b.axes[i]),0);
  return deg*Math.acos(Math.max(-1,Math.min(1,(trace-1)/2)));
}

// Visibility probes on the GLB, separate from simple frame containment.
// The ball is on the optical axis throughout the shot. Project into ray
// slopes, so all formats share the same depth test. Sample the centre and
// eight rays at 75% of the apparent radius, not a pixel coverage estimate.
function occluded({axes,depth},eye,parts){
  const radius=R/Math.sqrt(depth*depth-R*R);
  const probes=Array.from({length:9},(_,i)=>{
    const angle=i*Math.PI/4,r=i?radius*.75:0;
    // Intersect (u*z,v*z,z) with the sphere centred at (0,0,depth).
    const near=(depth-Math.sqrt(R*R-r*r*(depth*depth-R*R)))/(1+r*r);
    return {u:r*Math.cos(angle),v:r*Math.sin(angle),near,blocked:false};
  });
  const [right,up,forward]=axes;
  for(const {positions:p,indices} of parts){
    const q=new Float64Array(p.length);
    for(let i=0;i<p.length;i+=3){
      const x=p[i]-eye[0],y=p[i+1]-eye[1],z=p[i+2]-eye[2];
      const d=x*forward[0]+y*forward[1]+z*forward[2];
      assert.ok(d>.02);
      q[i]=(x*right[0]+y*right[1]+z*right[2])/d;
      q[i+1]=(x*up[0]+y*up[1]+z*up[2])/d;
      q[i+2]=1/d;
    }
    for(let j=0;j<indices.length;j+=3){
      const a=3*indices[j],b=3*indices[j+1],c=3*indices[j+2];
      if(Math.max(q[a+2],q[b+2],q[c+2])<=1/depth)continue;
      const x=q[a],y=q[a+1];
      if(Math.min(x,q[b],q[c])>radius||Math.max(x,q[b],q[c])< -radius||
        Math.min(y,q[b+1],q[c+1])>radius||Math.max(y,q[b+1],q[c+1])< -radius)continue;
      const bx=q[b]-x,by=q[b+1]-y,cx=q[c]-x,cy=q[c+1]-y,det=bx*cy-by*cx;
      if(Math.abs(det)<1e-15)continue;
      for(const ray of probes){
        const dx=ray.u-x,dy=ray.v-y;
        const u=(dx*cy-dy*cx)/det,v=(bx*dy-by*dx)/det,w=1-u-v;
        if(Math.min(u,v,w)<-1e-9)continue;
        // Inverse depth interpolates linearly on the projection plane.
        if(w*q[a+2]+u*q[b+2]+v*q[c+2]>1/ray.near)ray.blocked=true;
      }
    }
  }
  return probes.map(p=>Number(p.blocked));
}
function sample(t){
  const s=START+t,{frame,ball}=perform(model,s);
  const raw=lens(s,ball,frame.points[5],frame.points[0][2]),aim=basis(raw);
  assert.deepEqual(raw.target,ball);
  const apertures=formats.map(aspect=>{
    const c=compose(raw,s,aspect);
    assert.deepEqual(c.target,ball);assert.deepEqual(c.eye,raw.eye);
    // The optical axis projects to the shifted principal point.
    const r=c.f*R/Math.sqrt(aim.depth**2-R**2);
    return {x:c.x,y:c.y,margin:Math.min(c.x,H*aspect-c.x,c.y,H-c.y)-r};
  });
  const blocked=occluded(aim,raw.eye,deform(model,frame,cache));
  return {t,axes:aim.axes,apertures,blocked};
}

// Work in elapsed seconds. Exclude the edit at 11.08. The grid is
// anchored at playback zero, not the edit or a peak between two ticks.
const first=Math.ceil((VOLLEY_AT-START)*60),last=Math.floor(13.63*60);
const samples=Array.from({length:last-first+1},(_,i)=>sample((first+i)/60));

// C137 reference peaks, not performance targets. Each row lists the step in
// 60 Hz ticks, number of pairs, degrees per pair, and ball-centre travel in
// film units (height 398) for the two landscape formats and for portrait.
// Rotation and displacement need not peak on the same pair.
const reference=[
  [1,'60 Hz',152,8.004,16.346,11.919],
  [2,'30 Hz',75,15.839,32.227,23.598],
  [3,'50 ms gap',150,23.373,47.928,34.930],
  [6,'100 ms gap',147,42.434,87.812,64.118]
];

test('T059 volley to trap: regular frames and single delayed intervals on the 60 Hz grid',ctx=>{
  assert.equal(VOLLEY_AT-START,11.08);
  for(const [step,label,count,peak,wide,tall] of reference){
    // For delayed intervals remove two or five intermediate callbacks
    // in turn, sweeping every possible start time within this shot.
    let angle=0,start=0,pairs=0;
    const travel=formats.map(()=>0),travelStart=[];
    for(let i=0;i+step<samples.length;i++){
      if(step===2&&(first+i)%2)continue;
      const a=samples[i],b=samples[i+step],delta=turn(a,b);
      if(delta>angle){angle=delta;start=a.t;}
      for(const [j,point] of a.apertures.entries()){
        const end=b.apertures[j];
        const distance=Math.hypot(end.x-point.x,end.y-point.y);
        if(distance>travel[j]){travel[j]=distance;travelStart[j]=a.t;}
      }
      pairs++;
    }
    ctx.diagnostic(JSON.stringify({label,pairs,start,angle,travel,travelStart}));
    assert.equal(pairs,count);
    assert.ok(start>=11.5&&start+step/60<=11.61,label+' peak rotation time');
    assert.ok(Math.abs(angle-peak)<.001,label+' full rotation');
    for(const [i,expected] of [wide,wide,tall].entries()){
      assert.ok(Math.abs(travel[i]-expected)<.001,label+' travel at '+formats[i]);
    }
  }
});
test('T059 volley to trap: ball silhouette and centre visibility at frame and contact times',ctx=>{
  // Positive and negative controls. The same projected triangle straddles
  // the centre line in both cases, but only one is ahead of the sphere.
  const eye=[0,0,0],aim=basis({eye,target:[0,0,1],roll:0});
  const probe=d=>occluded(aim,eye,[{
    positions:[-.01*d,-.01*d,d,.01*d,-.01*d,d,0,.01*d,d],indices:[0,1,2]
  }]);
  assert.deepEqual(probe(.5),[1,0,0,0,0,0,0,0,0]);
  assert.deepEqual(probe(.95),Array(9).fill(0));
  const contacts=[11.08,11.64,12.267,13.46,13.59,13.63].map(sample);
  const all=[...samples,...contacts];
  const margins=formats.map((_,i)=>Math.min(...all.map(f=>f.apertures[i].margin)));
  const blocks=all.filter(f=>f.blocked.includes(1)).map(f=>[f.t,f.blocked]);
  ctx.diagnostic(JSON.stringify({count:all.length,margins,blocks}));
  assert.equal(all.length,159);
  assert.ok(margins.every(value=>value>22));
  assert.deepEqual(blocks,[]);
});
