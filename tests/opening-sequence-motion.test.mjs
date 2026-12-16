import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGLB, assemble } from '../prototypes/opening-stage3/build.mjs';
import { decode, deform, pose } from '../prototypes/opening-stage3/player.mjs';
import { encodeGLB } from '../prototypes/opening-stage3/export.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';

const models=[false,true].map(low=>decode(buildGLB(low)));
models.push(decode(encodeGLB(assemble(false,true))));
const [model]=models;
const id=name=>model.bones.findIndex(b=>b.name===name);
const joint=(frame,name)=>frame.points[id(name)];
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('T059 ball control, high volley, eye line and hands-on-hips hold follow the display clock',()=>{
  const at=t=>perform(model,t).frame;
  const stand=at(8.1),touch=at(11.52),windup=at(14.47),strike=at(14.64);
  assert.ok(joint(at(12.36),'hips')[2]-joint(stand,'hips')[2]>.65);
  assert.ok(joint(touch,'foot.L')[1]-joint(touch,'foot.R')[1]>.06);
  assert.ok(joint(windup,'shin.R')[1]-joint(windup,'foot.R')[1]>.34);
  assert.ok(joint(strike,'foot.R')[1]-joint(strike,'shin.R')[1]>.09);
  assert.ok(joint(strike,'foot.R')[0]<-.5);
  assert.ok(joint(strike,'hand.L')[0]-joint(strike,'hand.R')[0]>1.15);
  assert.ok(perform(model,15.4).ball[1]>1.77);
  // Vertical component of the head's forward axis rises and falls with the ball.
  assert.ok(at(15.45).skin[id('head')][6]>.33);
  assert.ok(at(16.63).skin[id('head')][6]<-.4);
  for(const t of [17.3,18,20,22]){
    const frame=at(t);
    for(const side of ['.L','.R']){
      const wrist=joint(frame,'hand'+side),elbow=joint(frame,'forearm'+side);
      assert.ok(distance(wrist,joint(frame,'hips'))<.315);
      assert.ok(Math.abs(elbow[0]-wrist[0])>.14);
    }
    assert.deepEqual(perform(model,t).ball,perform(model,16.63).ball);
  }
  assert.notDeepEqual(at(18).skin[id('head')],at(19).skin[id('head')]);
});

test('T059 three resolutions can seek out of order without overwriting GLB tracks',()=>{
  const before=pose(model,0,2.1);
  const times=[14.64,9.23,21.46,5.4,11.62,16.63,15.45];
  const samples=times.map(t=>perform(model,t));
  for(const m of models){
    for(let i=times.length-1;i>=0;i--)assert.deepEqual(perform(m,times[i]),samples[i]);
  }
  assert.deepEqual(pose(model,0,2.1),before);
});

test('T059 planted feet stay locked, the ball rolls and the right boot meets both flights',ctx=>{
  const planted=[
    ['foot.L',8.1,9.79],['foot.R',9.77,10.47],['foot.L',10.41,11.18],
    ['foot.R',11.14,11.99],['foot.L',11.89,22]
  ].map(([name,from,to])=>({name,from,to,anchor:joint(perform(model,from).frame,name)}));
  const contacts=[8.89,9.05,9.44,10.88,12.36,13.16,13.23,13.94,14.64,16.63,17.2,22];
  const times=new Set(contacts);
  for(let i=486;i<=1320;i++)times.add(i/60);
  const boots=models.map(m=>({parts:m.parts.filter(p=>p.name.startsWith('boot.'))}));
  const caches=models.map(()=>[]);
  let last,peak=0,drift=0,maxGap=0;
  for(const t of [...times].sort((a,b)=>a-b)){
    const {frame,ball,spin,sideSpin}=perform(model,t);
    assert.ok(ball[1]>=.11-1e-8 && Number.isFinite(spin)&&Number.isFinite(sideSpin));
    for(const {name,from,to,anchor} of planted){
      if(t>=from&&t<=to)drift=Math.max(drift,distance(joint(frame,name),anchor));
    }
    if(last){
      for(let i=0;i<frame.points.length;i++){
        peak=Math.max(peak,distance(frame.points[i],last.frame.points[i]));
      }
      if((last.t>=8.66 && t<=9.44)||(last.t>=13.23 && t<=13.94)){
        assert.equal(ball[1],.11);
        assert.ok(Math.abs((spin-last.spin)*.11-(ball[2]-last.ball[2]))<1e-7);
        assert.ok(Math.abs((sideSpin-last.sideSpin)*.11+(ball[0]-last.ball[0]))<1e-7);
      }
    }
    last={frame,ball,spin,sideSpin,t};
    for(const [i,mesh] of boots.entries()){
      let ground=Infinity;
      for(const {name,positions:p} of deform(mesh,frame,caches[i])){
        let nearest=Infinity;
        for(let k=0;k<p.length;k+=3){
          ground=Math.min(ground,p[k+1]);
          const dx=p[k]-ball[0],dy=p[k+1]-ball[1],dz=p[k+2]-ball[2];
          nearest=Math.min(nearest,dx*dx+dy*dy+dz*dz);
        }
        const gap=Math.sqrt(nearest)-.11;
        assert.ok(gap>=-1e-5,'ball crosses '+name+' vertex at '+t);
        if(name==='boot.R'&&contacts.includes(t))maxGap=Math.max(maxGap,gap);
      }
      assert.ok(Math.abs(ground)<1e-6,'missing ground contact at '+t);
    }
  }
  assert.ok(drift<1e-6 && peak<.095 && maxGap<.0015,JSON.stringify({drift,peak,maxGap}));
  ctx.diagnostic(JSON.stringify({frames:times.size,drift,peak,maxGap}));
});

test('T059 ball changes height direction at the sleeve and rebounds briefly before the sole stops it',ctx=>{
  const at=t=>perform(model,t),height=t=>at(t).ball[1];
  assert.ok(at(8.66).ball[2]>at(8.89).ball[2] && at(9.05).ball[2]>at(8.89).ball[2]);
  // Each strike starts a new flight. Samples on either side of the crest
  // must follow the same parabola on a uniformly retimed segment.
  for(const [a,b] of [[13.94,14.64],[14.64,15.267]]){
    const h=(b-a)/4;
    const y=[0,1,2,3,4].map(i=>height(a+i*h));
    const change=y.slice(2).map((v,i)=>v-2*y[i+1]+y[i]);
    assert.ok(change[0]<0 && change.every(v=>Math.abs(v-change[0])<1e-7));
  }
  const touch=15.267;
  assert.ok(height(touch-.01)>height(touch)&&height(touch+.01)>height(touch));
  const gaps=[];
  for(const m of models){
    const shoulder={parts:m.parts.filter(p=>p.name==='sleeve.R')};
    const cache=[];
    for(let i=-12;i<=12;i++){
      const {frame,ball}=perform(m,touch+i/300);
      const [{positions}]=deform(shoulder,frame,cache);
      let gap=Infinity;
      for(let k=0;k<positions.length;k+=3){
        gap=Math.min(gap,Math.hypot(positions[k]-ball[0],positions[k+1]-ball[1],positions[k+2]-ball[2])-.11);
      }
      assert.ok(gap>=0);
      if(i===0){
        assert.ok(gap<.002,'unsupported shoulder rebound');
        gaps.push(gap);
      }else assert.ok(gap>gaps.at(-1)||i<0);
    }
  }
  const rise=height(16.529)-.11;
  assert.ok(Math.abs(height(16.46)-.11)<1e-8 && rise>.01 && rise<.03);
  const trap=at(16.63);
  for(const t of [16.75,17,20,22]){
    const hold=at(t);
    assert.deepEqual(hold.ball,trap.ball);
    assert.equal(hold.spin,trap.spin);
    assert.equal(hold.sideSpin,trap.sideSpin);
  }
  ctx.diagnostic(JSON.stringify({gaps,rise}));
});
