import test from 'node:test';
import assert from 'node:assert/strict';
import {uniformBody} from '../prototypes/opening-stage3/build.mjs';
import {encodeGLB} from '../prototypes/opening-stage3/export.mjs';
import {decode,deform} from '../prototypes/opening-stage3/player.mjs';
import {perform} from '../prototypes/opening-sequence/motion.mjs';
import {START,END,W,H,R,lens,cardAt,standardLens} from '../prototypes/opening-sequence/camera.mjs';
import {compose,composedCard,original} from '../prototypes/opening-sequence/composition.mjs';
import {openingFrame} from '../prototypes/opening-sequence/app-runtime.mjs';

const model=decode(encodeGLB(uniformBody()));
const subset=pattern=>({parts:model.parts.filter(p=>pattern.test(p.name))});
const feet=subset(/^boot\./);
const top=subset(/^(?:head|hair|ear|arm|sleeve|hand|pinky|ring|middle|index|thumb|tape)/);
const ratios=[16/9,4/3,9/16];
const rad=Math.PI/180;

test('T059 fullscreen keeps the entire v21 film centred and undistorted',()=>{
  const displays=[
    [9/16,[9/16,390/844,708/1184,2/5,3/4]],
    [4/3,[.751,.995,1,1.2,4/3]],
    [16/9,[1.334,1.5,1.625,1.7,16/9,844/390,21/9,3]]
  ];
  for(const [ref,screens] of displays)for(const ratio of screens){
    const width=ratio*900,height=900;
    const frame=openingFrame(width,height);
    assert.equal(frame.aspect,ref);
    assert.ok(frame.width<=width&&frame.height<=height);
    assert.ok(frame.width===width||frame.height===height);
    assert.ok(Math.abs(frame.width/frame.height-ref)<1e-10);
    for(const ndc of [-1,-.62,0,.55,1]){
      const x=width*(1+frame.sx*ndc)/2,y=height*(1-frame.sy*ndc)/2;
      assert.ok(Math.abs(x-(width+frame.width*ndc)/2)<1e-9);
      assert.ok(Math.abs(y-(height-frame.height*ndc)/2)<1e-9);
    }
  }
});

// Independent pinhole projection of the actual skinned GLB. Include hidden
// vertices, the tips of the fingers, and the outside of the tilted card.
function bounds(c,vertices){
  const [ox,oy,oz]=c.eye,ray=c.target.map((v,i)=>v-c.eye[i]);
  const d=Math.hypot(...ray),[a,b,z]=ray.map(v=>v/d),h=Math.hypot(a,z);
  const cos=Math.cos(c.roll*rad),sin=Math.sin(c.roll*rad);
  let l=Infinity,t=Infinity,r=-Infinity,bottom=-Infinity;
  for(let j=0;j<vertices.length;j+=3){
    const X=vertices[j]-ox,Y=vertices[j+1]-oy,Z=vertices[j+2]-oz;
    const k=c.f/(a*X+b*Y+z*Z),u=(a*Z-z*X)/h,v=h*Y-b*(a*X+z*Z)/h;
    const x=c.x+k*(cos*u+sin*v),y=c.y+k*(sin*u-cos*v);
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);bottom=Math.max(bottom,y);
  }
  return [l,t,r,bottom];
}
// An off-axis ball projects to an ellipse. For each screen axis the
// two lines from the lens tangent to a circle of radius R bound its span.
// Unlike a cube's corners this also gives a useful gap for a tight crop.
function ballBox(c,position){
  const ray=c.target.map((v,i)=>v-c.eye[i]),d=Math.hypot(...ray);
  const [a,b,z]=ray.map(v=>v/d),h=Math.hypot(a,z);
  const [X,Y,Z]=position.map((v,i)=>v-c.eye[i]);
  const depth=a*X+b*Y+z*Z,denom=depth*depth-R*R;
  assert.ok(depth>R);
  const u=(a*Z-z*X)/h,v=h*Y-b*(a*X+z*Z)/h;
  const cos=Math.cos(c.roll*rad),sin=Math.sin(c.roll*rad);
  function ends(q,centre){
    const tangent=R*Math.sqrt(q*q+denom);
    return [-1,1].map(side=>centre+c.f*(q*depth+side*tangent)/denom);
  }
  const [left,right]=ends(u*cos+v*sin,c.x),[top,bottom]=ends(u*sin-v*cos,c.y);
  return [left,top,right,bottom];
}
function corners({x,y,w,h,roll}){
  const u=Math.abs(Math.cos(roll*rad)),v=Math.abs(Math.sin(roll*rad));
  const dx=(w*u+h*v)/2,dy=(h*u+w*v)/2;
  return [x-dx,y-dy,x+dx,y+dy];
}
function margin([l,t,r,b],width){return Math.min(l,t,width-r,H-b);}

test('T059 new compositions protect the walk, ball insert, lifts and reveal on all three apertures',ctx=>{
  const rows=ratios.map(aspect=>({aspect,counts:[0,0],gap:{}}));
  const bootCache=[],topCache=[];
  // The two grids share the even samples. Evaluate the 60 Hz grid once,
  // compare repeated lens samples explicitly and account for both endpoints.
  for(let i=0;i<=(END-START)*60;i++){
    const s=START+i/60,{frame,ball}=perform(model,s);
    const camera=lens(s,ball,frame.points[5],frame.points[0][2]);
    const onBoots=s<6.89||s>=8.66&&s<14.08,reveal=s>=17.711;
    const boots=onBoots?deform(feet,frame,bootCache):[];
    const upper=reveal?deform(top,frame,topCache):[];
    for(const {aspect,counts,gap} of rows){
      const save=(key,value)=>{gap[key]=Math.min(gap[key]??Infinity,value);};
      const w=H*aspect,c=compose(camera,s,aspect);
      if(aspect<1&&s<START+2.40){
        assert.deepEqual(c.target[2],camera.target[2]);
        assert.ok(c.eye[2]<c.target[2]-1.5,'portrait follows the heels');
      }else{
        assert.deepEqual(c.eye,camera.eye);
        assert.deepEqual(c.target,camera.target);
      }
      assert.ok(c.f>0&&Number.isFinite(c.x)&&Number.isFinite(c.y));
      if(!(i%2)){
        assert.deepEqual(c,compose(camera,START+(i/2)/30,aspect));
        counts[0]++;
      }
      counts[1]++;
      for(const boot of boots)save(s<6.89?'walk':'lifts',margin(bounds(c,boot.positions),w));
      if(c.studio){
        const d=Math.hypot(...c.eye);
        const gap=margin(ballBox(c,[0,0,0]),w);
        assert.ok(Math.abs(gap-(Math.min(c.x,c.y,w-c.x,H-c.y)-c.f*R/Math.sqrt(d*d-R*R)))<1e-10);
        save('sphere',gap);
      }
      // The moving ball follows an off-axis path during the lifts. Project
      // the 8 corners of a cube enclosing the sphere to bound its silhouette.
      if(s>=8.66&&s<14.08){
        const corners=[];
        for(const x of [-R,R])for(const y of [-R,R])for(const z of [-R,R])
          corners.push(ball[0]+x,ball[1]+y,ball[2]+z);
        assert.ok(margin(bounds(c,corners),w)>0);
        save('juggling',margin(ballBox(c,ball),w));
      }
      if(s>=14.08&&s<=16.63)save('volley',margin(ballBox(c,ball),w));
      if(!reveal)continue;
      const card=composedCard(s,aspect),box=corners(card);
      assert.ok(Math.abs(card.w/card.h-240/340)<1e-12);
      save('card',margin(box,w));
      for(const part of upper){
        const rect=bounds(c,part.positions);
        save('subject',margin(rect,w));
        // Landscape reserves the left, portrait reserves the lower part.
        const kind=/^(head|hair|ear)/.test(part.name)?'head':
          /^(arm|sleeve)/.test(part.name)?'arm':'hand';
        save(kind,aspect<1?box[1]-rect[3]:rect[0]-box[2]);
      }
    }
  }
  for(const {aspect,counts,gap} of rows){
    ctx.diagnostic(JSON.stringify({aspect,counts,gap}));
    assert.deepEqual(counts,[571,1141]);
    for(const key of ['walk','lifts','sphere','juggling','volley','card','subject','head','hand','arm'])
      assert.ok(gap[key]>6,aspect+' '+key+' clearance '+gap[key]);
  }
});

test('T059 preserve original framing and share the centre of the anonymous stage at 30/60 Hz',()=>{
  assert.equal(original,W/H);
  for(let i=0;i<=252;i++){
    const time=START+i/60,c=standardLens(time);
    assert.deepEqual(compose(c,time,original,'standard'),c);
    for(const ratio of ratios){
      const shot=compose(c,time,ratio,'standard');
      assert.equal(shot.x,H*ratio/2);
      assert.equal(shot.y,H/2);
      if(i%2===0)assert.deepEqual(shot,compose(standardLens(START+(i/2)/30),time,ratio,'standard'));
    }
  }
  for(let i=0;i<=260;i++){
    const t=END-i/60;
    assert.deepEqual(composedCard(t,original),cardAt(t));
  }
});

test('T059 hide the shirt until 2.40 s and cut directly to the existing fireworks framing',ctx=>{
  const subject=subset(/^(?:boot\.|kit$|head$|sleeve\.)/),cache=[];
  assert.deepEqual(subject.parts.map(p=>p.name).sort(),['boot.L','boot.R','head','kit','sleeve.L','sleeve.R']);
  const rows=[original,...ratios].map(aspect=>({aspect,boot:Infinity,shirt:Infinity}));
  // Include the last instant before the edit even if the frame rate changes.
  for(let i=0;i<=576;i++){
    const s=START+(i===576?2.40-1e-6:i/240),{frame,ball}=perform(model,s);
    const camera=lens(s,ball,frame.points[5],frame.points[0][2]);
    const parts=deform(subject,frame,cache);
    for(const row of rows){
      const c=compose(camera,s,row.aspect);
      for(const {name,positions} of parts){
        const box=bounds(c,positions);
        if(name.startsWith('boot.'))row.boot=Math.min(row.boot,margin(box,row.aspect*H));
        else row.shirt=Math.min(row.shirt,-box[3]);
      }
    }
  }
  const s=START+2.40,base=lens(s,[0,0,0],[0,0,0],0);
  // Reference measurements at the first fireworks frame, with root Z zero.
  const reference=[[598.6685,321.5557,207.2665],[544.7883,259.6945,197.5225],
    [544.7883,212.6467,197.5225],[449.0014,117.9375,221.1999]];
  for(const [i,row] of rows.entries()){
    ctx.diagnostic(JSON.stringify(row));
    assert.ok(row.shirt>8&&row.boot>14);
    const c=compose(base,s,row.aspect);
    const expected=[-.564385,.130381,-1.585444,0,.397651,0,-3.732094,...reference[i]];
    const values=[...c.eye,...c.target,c.roll,c.f,c.x,c.y];
    assert.ok(values.every((v,k)=>Math.abs(v-expected[k])<1e-4));
  }
});
