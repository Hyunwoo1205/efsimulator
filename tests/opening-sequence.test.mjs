import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encodeGLB} from '../prototypes/opening-stage3/export.mjs';
import {buildGLB,assemble} from '../prototypes/opening-stage3/build.mjs';
import {decode,deform} from '../prototypes/opening-stage3/player.mjs';
import {lens,R,W,H,START,END,cardAt} from '../prototypes/opening-sequence/camera.mjs';
import {featured} from '../prototypes/opening-sequence/profile.mjs';
import {perform} from '../prototypes/opening-sequence/motion.mjs';

const evidence=JSON.parse(readFileSync(new URL('../data/research/opening-screen-T059.json',import.meta.url),'utf8'));
const rows=evidence.rows.map(row=>Object.fromEntries(evidence.fields.map((key,i)=>[key,row[i]])));
const full=decode(buildGLB()),rad=Math.PI/180;
const distance=([x,y],[u,v])=>Math.hypot(x-u,y-v);

// Independent pinhole projection in the measured crop. Right and up are
// perpendicular to the viewing ray. Positive roll is clockwise on screen.
function shot(t,model=full){
  const {frame,ball}=perform(model,t);
  const cam=lens(t,ball,frame.points[5],frame.points[0][2]);
  const {target,eye,f,roll}=cam;
  const ray=target.map((x,i)=>x-eye[i]),d=Math.hypot(...ray);
  const [a,b,c]=ray.map(x=>x/d),h=Math.hypot(a,c);
  const cos=Math.cos(roll*rad),sin=Math.sin(roll*rad);
  function project(x,y,z){
    x-=eye[0];y-=eye[1];z-=eye[2];
    const k=f/(a*x+b*y+c*z);
    const right=(a*z-c*x)/h,up=h*y-b*(a*x+c*z)/h;
    return [cam.x+k*(cos*right+sin*up),cam.y+k*(sin*right-cos*up)];
  }
  return {project,frame,ball,cam,d};
}

// Bounds use all vertices, including hidden ones. These estimates are useful
// for blocking, but are not segmented screen pixels or a visual similarity score.
function partCentre(parts,name,project){
  const p=parts.find(part=>part.name===name).positions;
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(let j=0;j<p.length;j+=3){
    const [x,y]=project(p[j],p[j+1],p[j+2]);
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  return [(l+r)/2,(t+b)/2];
}

test('T059 · opening move keeps both boots visible and descends to turf level before the insert',()=>{
  assert.deepEqual([START,END],[3,22]);
  const first=shot(START),last=shot(6.88);
  assert.ok(first.cam.eye[1]>.35&&last.cam.eye[1]<.1);
  const head=first.project(...first.frame.points[5]);
  assert.ok(head[1]>0&&head[1]<H*.25);
  for(let i=0;i<3.89*60;i++){
    const t=START+i/60;
    const {cam,frame,project}=shot(t);
    assert.ok(!cam.studio&&cam.eye[1]>.05);
    for(const side of ['L','R']){
      const boot=frame.points[full.bones.findIndex(b=>b.name==='foot.'+side)];
      const [x,y]=project(...boot);
      assert.ok(x>0&&x<W&&y>0&&y<H,side+' at '+t+' projected to '+[x,y]);
    }
  }
  assert.ok(shot(6.89).cam.studio);
});

test('T059 · ball centre and tangent diameter follow the 21 E/P circle fits',()=>{
  assert.deepEqual([W,H,R],[894,398,.11]);
  const studio=rows.filter(r=>r.pass==='P'&&r.ballX!==null);
  assert.equal(studio.length,21);
  for(const r of studio){
    const {project,cam,d}=shot(r.t);
    assert.ok(cam.studio);
    // The isolated ball is centred at the studio origin, not on the pitch.
    const diameter=2*cam.f*R/Math.sqrt(d*d-R*R);
    assert.ok(distance(project(0,0,0),[r.ballX,r.ballY])<3,'centre at '+r.t);
    assert.ok(Math.abs(diameter-r.diameter)<2,'diameter at '+r.t);
  }
});

// The projected cube encloses the perspective silhouette even off axis.
function ballMargin(project,ball){
  let margin=Infinity;
  for(const x of [-R,R])for(const y of [-R,R])for(const z of [-R,R]){
    const [u,v]=project(ball[0]+x,ball[1]+y,ball[2]+z);
    margin=Math.min(margin,u,v,W-u,H-v);
  }
  return margin;
}

test('T059 · moving camera frames the sphere and both feet throughout the five lifts',ctx=>{
  const hits=[9.44,10.12,10.88,11.52,12.36],rises=[];
  const boots={...full,parts:full.parts.filter(p=>p.name.startsWith('boot.'))},cache=[];
  assert.equal(boots.parts.length,2);
  let minMargin=Infinity,bootMargin=Infinity;
  for(let i=0;i/120<12.72-8.66;i++){
    const {ball,project,frame}=shot(8.66+i/120);
    minMargin=Math.min(minMargin,ballMargin(project,ball));
    for(const {positions:p} of deform(boots,frame,cache)){
      for(let j=0;j<p.length;j+=3){
        const [u,v]=project(p[j],p[j+1],p[j+2]);
        bootMargin=Math.min(bootMargin,u,v,W-u,H-v);
      }
    }
  }
  const y=t=>{const {project,ball}=shot(t);return project(...ball)[1];};
  for(const [i,t] of hits.entries())rises.push(y(t)-y((t+(hits[i+1]??12.94))/2));
  ctx.diagnostic(JSON.stringify({minMargin,bootMargin,rises}));
  assert.ok(minMargin>6&&bootMargin>6);
  assert.ok(rises.slice(0,4).every(n=>n>73)&&rises[4]>41);
});

test('T059 · volley and trap keep the ball on the 10 late E landmarks',ctx=>{
  const tracked=evidence.landmarks.observations.filter(({xy,t})=>xy.ball&&t>=14);
  assert.equal(tracked.length,10);
  const maximum={head:0,boot:0,knee:0,hand:0},cache=[];
  for(const {t,xy} of tracked){
    const {project,ball,frame}=shot(t);
    const parts=deform(full,frame,cache);
    for(const [key,name] of [['head','head'],['handL','hand.R'],['handR','hand.L'],
      ['boot','boot.R'],['otherBoot','boot.L']]){
      if(!xy[key])continue;
      const centre=partCentre(parts,name,project);
      const group=name.split('.')[0];
      maximum[group]=Math.max(maximum[group],distance(centre,xy[key]));
      if(key==='boot'&&t>16.59&&t<16.61)assert.ok(distance(centre,xy.boot)<33);
      if(key==='boot'&&xy.otherBoot){
        assert.ok(centre[0]>partCentre(parts,'boot.L',project)[0]=== (xy.boot[0]>xy.otherBoot[0]),
          'boot order at '+t);
      }
    }
    if(xy.knee){
      const j=full.bones.findIndex(b=>b.name==='shin.R');
      maximum.knee=Math.max(maximum.knee,distance(project(...frame.points[j]),xy.knee));
    }
    assert.ok(distance(project(...ball),xy.ball)<1,'ball at '+t);
  }
  ctx.diagnostic(JSON.stringify(maximum));
  // Loose regression bounds for the action. Final hold has tighter tolerances.
  assert.ok(maximum.head<30&&maximum.boot<45&&maximum.knee<60&&maximum.hand<50);
});

test('T059 · the single dolly pulls back to the opposite gate and closes in without a cut',ctx=>{
  const apex=13.336,step=1/120;
  const delta=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
  let peakSpeed=0,peakStep=0,margin=Infinity,previous;
  for(let i=0;8.66+i*step<=15.09;i++){
    const t=8.66+i*step;
    const {project,cam,d,ball}=shot(t);
    // The lens stays on the pitch, inside the 36 m LED ring and on the
    // player's front side. Follow a fixed mark independently of ball impact.
    assert.ok(!cam.studio&&cam.eye[1]>.1&&cam.eye[2]>cam.target[2]);
    assert.ok(Math.hypot(cam.eye[0],cam.eye[2])<10);
    const mark=project(0,1,.2);
    if(previous){
      if(t<=apex)assert.ok(d>=previous.d,'pullback at '+t);
      if(t-step>=apex&&t<=14.64)assert.ok(d<=previous.d,'approach at '+t);
      peakSpeed=Math.max(peakSpeed,delta(cam.eye,previous.cam.eye)/step);
      peakStep=Math.max(peakStep,distance(mark,previous.mark));
      assert.ok(Math.abs(cam.f-previous.cam.f)<8&&Math.abs(cam.roll-previous.cam.roll)<.6);
    }
    previous={cam,d,mark};
    if(t>=12.72)margin=Math.min(margin,ballMargin(project,ball));
  }
  ctx.diagnostic(JSON.stringify({peakSpeed,peakStep,margin}));
  assert.ok(peakSpeed<15&&peakStep<7&&margin>6);
  // Finite differences on both sides of the former edit points and
  // direction changes catch a stop or a kink even between display frames.
  const dt=1e-5;
  const state=t=>{
    const {eye,target,f,x,y,roll}=shot(t).cam;
    return [...eye,...target,f,x,y,roll];
  };
  for(const t of [9.44,12.36,12.72,apex,13.996,14.08,14.181,14.47,14.64]){
    const a=state(t-dt),b=state(t),c=state(t+dt);
    b.forEach((v,i)=>{
      const velocityChange=Math.abs((c[i]-v)/dt-(v-a[i])/dt);
      assert.ok(velocityChange<(i<6?.005:.25),'velocity at '+t+' channel '+i);
    });
  }
});

test('T059 · three E crest pairs bracket the widest front view',()=>{
  // The rear hold was replaced by travel. Only the apex of that travel
  // shares the recorded framing. Left and right now face the opposite gate.
  const arch=rows.filter(r=>r.pass==='P'&&r.gateLX!==null&&r.t>=13.30&&r.t<13.40);
  assert.equal(arch.length,3);
  for(const r of arch){
    const {project}=shot(r.t);
    const l=project(-7.8,3.25,-8),q=project(7.8,3.25,-8);
    const tilt=Math.atan2(q[1]-l[1],q[0]-l[0])/rad;
    assert.ok(distance(l,[r.gateLX,r.gateLY])<3,'left crest at '+r.t);
    assert.ok(distance(q,[r.gateRX,r.gateRY])<3,'right crest at '+r.t);
    assert.ok(Math.abs(tilt-r.tilt)<.5,'roll at '+r.t);
  }
});

test('T059 · E/Q card enters from the left and stays put through the final reframe',()=>{
  const reveal=rows.filter(r=>r.pass==='Q'&&r.right!==null);
  assert.equal(reveal.length,75);
  assert.equal(cardAt(17.711).opacity,0);
  for(const r of reveal){
    const {x,y,w,h,opacity}=cardAt(r.t);
    assert.ok(Math.abs(w/h-240/340)<1e-9);
    assert.ok(opacity>0);
    assert.ok(Math.abs(x+w/2-r.right)<2,'right edge at '+r.t);
    if(r.left!==null){
      assert.equal(opacity,1);
      assert.ok(Math.abs(x-w/2-r.left)<2,'left edge at '+r.t);
    }
    if(r.t>=20.289){
      assert.ok(Math.abs(y-h/2-r.top)<1&&Math.abs(y+h/2-r.bottom)<1);
    }
  }
});

for(const level of ['full','lite','detailed','yamal'])test('T059 · '+level+' skinned elbows, hands and fingers clear the tilted card at 60 Hz',ctx=>{
  // The same scale is applied to the fitted player and lens, so it
  // cancels in the projection of the athlete (not the stadium).
  const model=level==='full'?full:level==='lite'?decode(buildGLB(true)):
    decode(encodeGLB(assemble(false,true,level==='yamal'?featured:null)));
  const cache=[];
  let arm=Infinity,hand=Infinity;
  // Use the entire projected mesh of each arm. A horizontal separating
  // axis against the outermost rotated corner also excludes edge crossings.
  const start=17.711;
  for(let i=0;i<=Math.ceil((END-start)*60);i++){
    const t=Math.min(END,start+i/60);
    const {frame,project}=shot(t,model);
    const {x,w,h,roll}=cardAt(t);
    const edge=x+(w*Math.abs(Math.cos(roll*rad))+h*Math.abs(Math.sin(roll*rad)))/2;
    for(const {name,positions:p} of deform(model,frame,cache)){
      const isArm=/^(arm|sleeve|tape)\./.test(name);
      if(!isArm&&!/^(hand|thumb|index|middle|ring|pinky)\./.test(name))continue;
      for(let j=0;j<p.length;j+=3){
        const gap=project(p[j],p[j+1],p[j+2])[0]-edge;
        if(isArm)arm=Math.min(arm,gap);
        else hand=Math.min(hand,gap);
      }
    }
  }
  assert.ok(Number.isFinite(arm)&&arm>10,'arm gap '+arm);
  assert.ok(Number.isFinite(hand)&&hand>60,'hand gap '+hand);
  // Measured hands are screen left/right. Compare projected part bounds
  // with the observed silhouettes, not the wrist and neck joint pivots.
  const held=evidence.landmarks.observations.filter(({t,xy})=>t>start&&xy.head);
  assert.equal(held.length,2);
  for(const {t,xy} of held){
    const {frame,project}=shot(t,model);
    const parts=deform(model,frame,cache);
    for(const [name,point,tolerance] of [['head',xy.head,8],['hand.R',xy.handL,32],['hand.L',xy.handR,32]]){
      const centre=partCentre(parts,name,project);
      assert.ok(distance(centre,point)<tolerance,name+' at '+t+' projected to '+centre);
    }
  }
  ctx.diagnostic(JSON.stringify({level,arm,hand}));
});
