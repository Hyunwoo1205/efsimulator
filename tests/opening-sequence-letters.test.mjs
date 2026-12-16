import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positionLabel, positionWord } from '../prototypes/opening-sequence/position-glyphs.mjs';
import { buildGLB } from '../prototypes/opening-stage3/build.mjs';
import { decode } from '../prototypes/opening-stage3/player.mjs';
import { perform } from '../prototypes/opening-sequence/motion.mjs';
import { lens, W, H, R, WIDE_AT, VOLLEY_AT } from '../prototypes/opening-sequence/camera.mjs';
import { createCard } from '../prototypes/opening-stage5/card.mjs';
import { grades, sample } from '../prototypes/opening-stage5/timeline.mjs';

const codes='GK LB CB RB DMF CMF AMF LMF RMF LWF RWF SS CF'.split(' ');

test('T059 gate letters fit the opening and use the generic XI for missing positions',()=>{
  for(const value of [null,undefined,'','other','__proto__'])assert.equal(positionLabel(value),'XI');
  for(const code of [...codes,'XI']){
    const {letters,y,scaleX,scaleY}=positionWord(code);
    assert.equal(letters.map(a=>a.key).join(''),code);
    let right=-Infinity;
    for(const letter of letters){
      // 2.1 glyph units of raised edging on either side of the slanted stroke.
      assert.ok(letter.x-right>4.2*scaleX);
      right=letter.x+scaleX*Math.max(...letter.outline.map(([x])=>x));
      for(const loop of [letter.outline,...letter.holes]){
        assert.ok(loop.length>=3);
        for(const [a,b] of loop){
          const px=letter.x+(a+.15*(b-50))*scaleX,py=y+(b-50)*scaleY;
          assert.ok(Math.abs(px)<=2.36&&py>=3.50&&py<=5.60,code);
          assert.ok(Math.hypot(px,py-2.5)<3.92,code);
        }
      }
    }
  }
  const [first,last]=positionWord('SS').letters;
  assert.equal(first.outline,last.outline);
  assert.ok(first.x<last.x);
});

test('T059 the illuminated wide view keeps all position faces in frame, above the head and ball',ctx=>{
  const model=decode(buildGLB()),vertices=[];
  for(const code of [...codes,'XI']){
    const {letters,y,scaleX,scaleY}=positionWord(code);
    for(const letter of letters)for(const [a,b] of letter.outline){
      // The gate faces the player at +8 m. Rotate its local X and Z by 180°.
      vertices.push([-letter.x-scaleX*(a+.15*(b-50)),y+scaleY*(b-50),8.147]);
    }
  }
  let margin=Infinity,head=Infinity,ball=Infinity;
  for(let i=0; WIDE_AT+i/120<VOLLEY_AT; i++){
    const t=WIDE_AT+i/120,state=perform(model,t);
    const cam=lens(t,state.ball,state.frame.points[5],state.frame.points[0][2]);
    const ray=cam.target.map((x,j)=>x-cam.eye[j]),d=Math.hypot(...ray);
    const [a,b,c]=ray.map(x=>x/d),h=Math.hypot(a,c),angle=cam.roll*Math.PI/180;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    function project(x,y,z){
      x-=cam.eye[0];y-=cam.eye[1];z-=cam.eye[2];
      const k=cam.f/(a*x+b*y+c*z),right=(a*z-c*x)/h,up=h*y-b*(a*x+c*z)/h;
      return [cam.x+k*(cos*right+sin*up),cam.y+k*(sin*right-cos*up)];
    }
    let bottom=-Infinity;
    for(const point of vertices){
      const [x,y]=project(...point);
      margin=Math.min(margin,x,W-x,y,H-y);
      bottom=Math.max(bottom,y);
    }
    function gap([x,y,z],r){
      let top=Infinity;
      for(const dx of [-r,r])for(const dy of [-r,r])for(const dz of [-r,r]){
        top=Math.min(top,project(x+dx,y+dy,z+dz)[1]);
      }
      return top-bottom;
    }
    head=Math.min(head,gap(state.frame.points[5],.185));
    ball=Math.min(ball,gap(state.ball,R));
  }
  ctx.diagnostic(JSON.stringify({margin,head,ball}));
  // Include the ball rising off the ground just before the cut.
  assert.ok(margin>20&&head>7&&ball>45);
});

// Exercise the real canvas print path without a WebGL or font dependency.
function readCard(profile){
  const calls=[],inks=[];
  const gradient=()=>({addColorStop(at,hex){inks.push(hex);}});
  const context=new Proxy({
    createLinearGradient:gradient,createRadialGradient:gradient,
    measureText(s){return {width:Array.from(s).length*58};},
    fillText(text,x,y,maxWidth){calls.push({text,x,y,maxWidth});}
  },{get:(target,key)=>target[key]??(()=>{})});
  const render=createCard(()=>({getContext:()=>context}),{},profile),model={};
  const bounds={x:0,y:0,w:240,h:340,alpha:1};
  render(context,model,grades[5],bounds);
  const count=calls.length;
  render(context,model,grades[5],bounds);
  assert.equal(calls.length,count);
  return {calls,inks,labels:calls.map(c=>c.text)};
}

test('T059 the reveal prints the selected club, Unicode name and valid number, without stale fields',()=>{
  const kit={main:'#192d34',second:'#af051c',accent:'#f7df22'};
  const profile={kit,position:'DMF',rating:101,number:0,name:'Été 한별',club:'서울 XI'};
  const {labels,inks}=readCard(profile);
  assert.deepEqual(labels,['DMF','101','#0','서울 XI','Été 한별']);
  assert.deepEqual(readCard({...profile,grade:'Show Time'}).labels,
    ['DMF','101','#0','SHOW TIME','서울 XI','Été 한별']);
  assert.ok(inks.includes(kit.second));
  assert.deepEqual(readCard({name:'가람',kit}).labels,['가람']);
  assert.deepEqual(readCard({name:'가람',kit,number:100,rating:null,club:''}).labels,['가람']);
  assert.deepEqual(readCard(null).labels,['OVR',String(sample.ovr),'XI','EPIC',sample.name]);
});

test('T059 long names fit two card rows without losing words or splitting a combined character',()=>{
  for(const name of ['Jean-Aimé François 도윤','아름다운이름을가진공용축구선수열한번째이야기','E\u0301'.repeat(23)]){
    const {calls}=readCard({name});
    assert.deepEqual(calls.map(c=>c.y),[854,917]);
    assert.ok(calls.every(c=>c.x+c.maxWidth<=670));
    assert.ok(!/^\p{Mark}/u.test(calls[1].text));
    assert.equal(calls.map(c=>c.text).join('').replaceAll(' ',''),name.replaceAll(' ',''));
  }
});
