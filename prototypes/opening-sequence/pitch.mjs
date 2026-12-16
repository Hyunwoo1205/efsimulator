import * as THREE from 'three';
import { ease, WIDE_AT } from './camera.mjs';
import { aisleJets, aisleX } from './fountains.mjs';
import { grades } from '../opening-stage5/timeline.mjs';

// The same timed pairs light the turf and the back of the athlete.
export function aisleSpill(s,[,on,off]){
  return ease(on,on+.21,s)*(1-ease(off-.38,off,s));
}

function surface(w,h){
  return Object.assign(document.createElement('canvas'),{width:w,height:h}).getContext('2d');
}

// A repeatable 0.63 m patch of short blades. Mipmaps collapse the fine
// detail into the cut pattern on distant turf instead of shimmering.
function grass(){
  const n=256,g=surface(n,n);
  let seed=641;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  g.fillStyle='#787878';g.fillRect(0,0,n,n);
  for(let i=0;i<14600;i++){
    const x=random()*n,y=random()*n,dx=3*random()-1.5,dy=random()*5;
    const k=Math.round(22+210*random());
    g.fillStyle='rgb('+k+','+k+','+k+')';
    g.beginPath();g.moveTo(x-1,y);g.lineTo(x+dx,y-dy);g.lineTo(x+1.25,y);g.fill();
  }
  const map=new THREE.CanvasTexture(g.canvas);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  return map;
}

// Approximate cast shadows using projected limb capsules. One small local
// mask per pose, sampled in ground coordinates by all patches of grass.
function shadowMap(){
  const ctx=surface(256,256),map=new THREE.CanvasTexture(ctx.canvas);
  map.flipY=false;map.generateMipmaps=false;map.minFilter=THREE.LinearFilter;
  ctx.lineCap='round';
  function update(j,ball,hero){
    const ox=j[1][0],oz=j[1][2];
    const project=([x,y,z],h=0)=>[x-ox+(.54-.24*hero)*(y+h)/.86,z-oz-(.55+.24*hero)*(y+h)/.86];
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,256,256);
    ctx.setTransform(64,0,0,64,128,128);
    ctx.strokeStyle='#000';
    const cast=(a,b,w)=>{
      ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(...project(a));ctx.lineTo(...project(b));ctx.stroke();
    };
    cast(j[1],j[3],.34);cast(j[3],j[4],.32);
    cast(j[5], [j[5][0],j[5][1]+.12,j[5][2]],.21);
    for(const i of [0,18]){
      cast(j[i+20],j[i+21],.152);cast(j[i+21],j[i+22],.10);
      cast(j[i+22],j[i+23],.118);
      cast(j[i+7],j[i+8],.104);cast(j[i+8],j[i+9],.079);
    }
    if(ball){
      ctx.beginPath();ctx.ellipse(...project(ball),.109,.153,.6,0,2*Math.PI);ctx.fill();
    }
    map.needsUpdate=true;
  }
  return {map,update};
}

export function createPitch(scene){
  const mask=shadowMap();
  const u={
    fibre:{value:grass()},shadow:{value:mask.map},
    hip:{value:new THREE.Vector2()},ball:{value:new THREE.Vector3()},
    left:{value:new THREE.Vector3()},right:{value:new THREE.Vector3()},
    cue:{value:new THREE.Vector3()},
    warm:{value:new THREE.Color()},accent:{value:new THREE.Color()},
    exposure:{value:1},
    jetX:{value:aisleX},jets:{value:aisleJets.map(([z])=>new THREE.Vector2(z,0))}
  };
  const material=new THREE.ShaderMaterial({
    uniforms:u,
    vertexShader:`
      varying vec2 pt;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        pt=p.xz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec2 pt;
      uniform sampler2D fibre,shadow;
      uniform vec3 cue,left,right,ball,warm,accent;
      uniform vec2 hip;
      uniform float exposure,jetX;
      uniform vec2 jets[${aisleJets.length}];
      float line(float d){
        float w=max(fwidth(d),.00012);
        return clamp((min(d+w*.5,.06)-max(d-w*.5,-.06))/w,0.,1.);
      }
      float boxEdge(vec2 q,vec2 span){vec2 d=q-span;return line(max(d.x,d.y)+.06);}
      float paint(){
        vec2 p=abs(pt),q=vec2(p.x,52.5-p.y);
        float border=max(p.x-34.,-q.y);
        float centre=length(p),spot=length(q-vec2(0.,11.));
        float mark=max(line(border+.06),line(pt.y));
        mark=max(mark,line(centre-9.09));
        mark=max(mark,boxEdge(q,vec2(20.16,16.5)));
        mark=max(mark,boxEdge(q,vec2(9.16,5.5)));
        mark=max(mark,line(spot-9.09)*step(16.5,q.y));
        mark=max(mark,line(length(vec2(34.-p.x,q.y))-.94));
        float d=min(spot,centre);
        mark=max(mark,1.-smoothstep(.095,.12+fwidth(d),d));
        return mark*(1.-smoothstep(0.,.001+fwidth(border)*.5,border));
      }
      float foot(vec3 pos){
        vec2 d=(pt-pos.xz)*vec2(10.4,6.);
        return exp(-dot(d,d))*(1.-smoothstep(.0,.24,pos.y));
      }
      void main(){
        float mark=paint();
        float nearBlade=texture2D(fibre,pt*1.59).r;
        float tufts=texture2D(fibre,pt*.237).r;
        float grain=.52+.81*nearBlade+.19*tufts;
        float stripe=smoothstep(-.025,.025,sin(pt.y*.5983986));
        vec3 base=mix(vec3(.023,.143,.087),vec3(.037,.198,.114),stripe);
        vec3 pigment=mix(base,vec3(.77,.85,.80),mark*(.74+.18*nearBlade));
        vec2 v=pt-hip;
        float pool=exp(-.21*dot(v,v));
        vec3 lit=pigment*(.26+.13*cue.x+pool*(.94+cue.y*.54));
        vec2 stage=(pt-vec2(0.,7.86))*vec2(.104,.31);
        float spill=exp(-dot(stage,stage))*cue.x;
        lit+=warm*.44*spill*(.55+.4*abs(sin(.86*pt.x)));
        float beam=pt.y+.36*pt.x-cue.z;
        lit+=vec3(.13,.21,.17)*exp(-beam*beam*1.8)*pool;
        lit+=vec3(.034,.094,.072)*tufts*pool;
        // Pull down the centre line under the boot close-up so that
        // the near-white ball and the line have distinct silhouettes.
        lit*=exposure*(1.-.13*mark);
        // Wide pools overlap under the sequenced jets. A short, broken
        // reflection stretches towards the lens across the grass blades.
        if(ball.y>9.){
          float dx=abs(pt.x)-jetX;
          float jitter=(tufts-.53)*.15+(nearBlade-.5)*.09;
          float broad=0.,glint=0.;
          for(int i=0;i<${aisleJets.length};i++){
            float dz=pt.y-jets[i].x;
            float spill=jets[i].y*exp(-1.7*dz*dz);
            broad+=spill;
            float offset=dx+jitter+dz*.15;
            glint+=jets[i].y*exp(-.87*dz*dz-18.*offset*offset);
          }
          vec3 reflected=mix(warm,accent,smoothstep(-.44,.25,dx+jitter));
          lit+=reflected*broad*.18*exp(-1.53*dx*dx);
          lit+=accent*glint*(.06+.26*nearBlade);
        }
        vec2 uv=.25*v+.5;
        float blur=.003+.003*min(2.,length(v));
        float shape=texture2D(shadow,uv).a*.28;
        shape+=.18*(texture2D(shadow,uv+vec2(blur,0.)).a+texture2D(shadow,uv-vec2(blur,0.)).a
                   +texture2D(shadow,uv+vec2(0.,blur)).a+texture2D(shadow,uv-vec2(0.,blur)).a);
        float opacity=shape*(1.-smoothstep(1.7,1.98,max(abs(v.x),abs(v.y))));
        vec2 b=pt-ball.xz;
        float ballAO=exp(-dot(b,b)*75.)*(1.-smoothstep(.11,.48,ball.y));
        float occlusion=max(ballAO,max(foot(left),foot(right)));
        lit*=grain*(1.-.52*opacity)*(1.-.89*occlusion);
        float haze=smoothstep(4.,57.,length(pt));
        gl_FragColor=vec4(mix(lit,vec3(.016,.046,.067),haze*.78),1.);
      }`
  });
  const pitch=new THREE.Mesh(new THREE.PlaneGeometry(81,115),material);
  pitch.rotation.x=-Math.PI/2;
  scene.add(pitch);
  const toe=new THREE.Vector3();
  return function update(s,points,ball,macro,stage=grades[5]){
    pitch.visible=!macro;
    if(macro)return;
    u.warm.value.set(stage.warm).multiplyScalar(stage.strength);
    u.accent.value.set(stage.accent).multiplyScalar(stage.strength);
    const live=s>=8.66,hero=ease(16.79,17.73,s);
    mask.update(points,live?ball:null,hero);
    u.hip.value.set(points[1][0],points[1][2]);
    for(const [side,id] of [[u.left,22],[u.right,40]]){
      side.value.fromArray(points[id]).lerp(toe.fromArray(points[id+1]),.62);
      side.value.y-=.053;
    }
    if(live)u.ball.value.fromArray(ball);
    else u.ball.value.set(0,10,0);
    const gate=s<6.89?ease(3,4.5,s):ease(WIDE_AT-.6,WIDE_AT+.18,s)*(1-ease(13.85,14.26,s));
    const sweep=s<6.89?8-18*ease(3.08,6.7,s):6-12*ease(8.86,10.4,s)+15*ease(12.1,13.72,s)-16*ease(16.9,17.93,s);
    u.cue.value.set(gate,hero,sweep);
    const close=ease(8.55,8.66,s)*(1-ease(WIDE_AT-.4,WIDE_AT+.19,s));
    u.exposure.value=s<6.89?.59:1-.30*close-.16*ease(15.7,16.15,s);
    for(let i=0;i<aisleJets.length;i++)u.jets.value[i].y=aisleSpill(s,aisleJets[i]);
  };
}
