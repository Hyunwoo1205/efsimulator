import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB, assemble } from '../prototypes/opening-stage3/build.mjs';
import { decode, deform } from '../prototypes/opening-stage3/player.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

const models=[false,true].map(low=>decode(buildGLB(low)));
models.push(decode(encodeGLB(assemble(false,true))));
const touches=[9.44,10.12,10.88,11.52,12.36];
const landing=12.94,radius=.11;
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

test('T059 five alternating lifts vary height, spin and weight transfer before a damped bounce',ctx=>{
  const [model]=models;
  const at=t=>perform(model,t);
  const joint=(frame,key)=>frame.points[model.bones.findIndex(b=>b.name===key)];
  const crests=[];
  for(const [i,t] of touches.entries()){
    const end=touches[i+1]??landing,dt=end-t;
    const a=at(t),b=at(end),sign=i%2?1:-1,side=i%2?'.L':'.R';
    assert.ok(sign*a.ball[0]>.17 && sign*joint(a.frame,'hips')[0]<-.09);
    const foot=u=>joint(at(u).frame,'foot'+side);
    assert.ok(foot(t+.01)[1]>foot(t-.01)[1]+.008);
    assert.ok(at(t+.01).ball[1]>a.ball[1]);
    if(i)assert.ok(at(t-.01).ball[1]>a.ball[1]);
    for(const k of [.25,.5,.75]){
      const sample=at(t+k*dt);
      for(const axis of [0,1,2]){
        const base=a.ball[axis]*(1-k)+b.ball[axis]*k;
        const rise=axis===1?4.905*dt*dt*k*(1-k):0;
        assert.ok(Math.abs(sample.ball[axis]-base-rise)<1e-7);
      }
      assert.ok(Math.abs(sample.spin-a.spin*(1-k)-b.spin*k)<1e-7);
    }
    assert.ok(Math.abs(b.spin-a.spin)>1);
    if(end!==landing)assert.ok(sign*(b.sideSpin-a.sideSpin)>1);
    const apex=dt/2+(b.ball[1]-a.ball[1])/(9.81*dt);
    crests.push(at(t+apex).ball[1]);
  }
  assert.ok(Math.min(...crests)>.65 && Math.max(...crests)>1.25);
  assert.ok(Math.abs(at(landing).ball[1]-radius)<1e-7);
  assert.ok(at(13).ball[1]>radius+.018 && at(13).ball[1]<radius+.021);
  assert.deepEqual(at(13.16).ball,at(13.23).ball);
  // Watch for the shin snapping forward as the planted foot unloads.
  // The two models share the same skeleton.
  let prev,older,peakAcceleration=0;
  const hz=300;
  for(let i=9*hz;i<=13.25*hz;i++){
    const {points}=at(i/hz).frame;
    if(older)for(const [j,p] of points.entries()){
      const delta=sub(sub(p,prev[j]),sub(prev[j],older[j]));
      peakAcceleration=Math.max(peakAcceleration,Math.hypot(...delta)*hz**2);
    }
    older=prev;
    prev=points;
  }
  assert.ok(peakAcceleration<100);
  ctx.diagnostic(JSON.stringify({crests,peakAcceleration}));
});

// Translate so the query point is the origin. Check triangle interiors as well as edges:
// a vertex-only check would miss the ball intersecting a broad shin panel.
function triangleDistance(a,b,c){
  const edge=(x,y)=>{
    const d=sub(y,x),k=Math.max(0,Math.min(1,-dot(x,d)/(dot(d,d)||1)));
    return Math.hypot(x[0]+k*d[0],x[1]+k*d[1],x[2]+k*d[2]);
  };
  const u=sub(b,a),v=sub(c,a);
  const uu=dot(u,u),uv=dot(u,v),vv=dot(v,v),au=dot(a,u),av=dot(a,v);
  const det=uu*vv-uv*uv;
  if(det>1e-20){
    const s=(av*uv-au*vv)/det,t=(au*uv-av*uu)/det;
    if(s>=0 && t>=0 && s+t<=1)return Math.hypot(...a.map((x,i)=>x+s*u[i]+t*v[i]));
  }
  return Math.min(edge(a,b),edge(b,c),edge(c,a));
}

function nearestSurface({positions:p,indices},point,clearance=radius){
  const local=k=>[p[k]-point[0],p[k+1]-point[1],p[k+2]-point[2]];
  let nearest=clearance+.002;
  triangles:for(let i=0;i<indices.length;i+=3){
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    for(const k of [1,0,2]){
      if(Math.min(p[a+k],p[b+k],p[c+k])>point[k]+nearest ||
         Math.max(p[a+k],p[b+k],p[c+k])<point[k]-nearest)continue triangles;
    }
    nearest=Math.min(nearest,triangleDistance(local(a),local(b),local(c)));
  }
  return nearest-clearance;
}

test('T059 all three deformed players contact each tap with the intended boot and clear the ball between taps',ctx=>{
  const contacts=new Map(touches.map((t,i)=>[t,i%2?'boot.L':'boot.R']));
  contacts.set(13.16,'boot.R');
  const times=new Set(contacts.keys());
  for(let i=9*120;i<=13.25*120;i++)times.add(i/120);
  let maxStep=0,maxGap=0;
  for(const model of models){
    const cache=[];
    let last;
    for(const t of [...times].sort((a,b)=>a-b)){
      const {frame,ball}=perform(model,t);
      if(last)for(const [i,p] of frame.points.entries()){
        maxStep=Math.max(maxStep,Math.hypot(...sub(p,last.points[i])));
      }
      last=frame;
      let ground=Infinity,hit;
      const parts=deform(model,frame,cache);
      const thigh=parts.find(p=>p.name==='leg.R');
      for(const part of parts){
        if(t>=12.72 && t<=13.23 && /^(hand|thumb|index|middle|ring|pinky)\.R$/.test(part.name)){
          const p=part.positions;
          for(let k=0;k<p.length;k+=3){
            const gap=nearestSurface(thigh,[p[k],p[k+1],p[k+2]],.05);
            assert.ok(gap>=0,part.name+' too close to the raised thigh at '+t);
          }
        }
        if(part.name.startsWith('boot.')){
          for(let k=1;k<part.positions.length;k+=3)ground=Math.min(ground,part.positions[k]);
        }
        const gap=nearestSurface(part,ball);
        assert.ok(gap>=-1e-6,'ball intersects '+part.name+' at '+t);
        if(gap<.001 && contacts.has(t)){
          assert.equal(part.name,contacts.get(t));
          hit=part.name;
          maxGap=Math.max(maxGap,gap);
        }
      }
      assert.equal(hit,contacts.get(t),'missing boot at '+t);
      assert.ok(Math.abs(ground)<1e-6,'missing planted sole at '+t);
    }
  }
  assert.ok(maxStep<.034);
  ctx.diagnostic(JSON.stringify({frames:times.size,maxGap,maxStep}));
});
