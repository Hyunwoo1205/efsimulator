import * as THREE from 'three';
import { readVenue, turf } from '../opening-stage4/venue.mjs';
import { decode } from '../opening-stage3/player.mjs';
import { createCard } from '../opening-stage5/card.mjs';
import { grades } from '../opening-stage5/timeline.mjs';
import { perform } from './motion.mjs';
import { createActor } from './actor.mjs';
import { createArch } from './arch.mjs';
import { createBall } from './ball.mjs';
import { createFountains } from './fountains.mjs';
import { createStadium } from './stadium.mjs';
import { createBeams, finishLight } from './lights.mjs';
import { W,H,R,lens,cardAt,ease } from './camera.mjs';

const sheet=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
function setLens(cam,{eye,target,x,y,f,roll}){
  cam.position.fromArray(eye);cam.lookAt(...target);cam.rotateZ(roll*Math.PI/180);
  cam.fov=360/Math.PI*Math.atan(H/(2*f));
  cam.updateProjectionMatrix();
  // A shifted optical centre keeps the action on the measured pixel at any resolution.
  const p=cam.projectionMatrix.elements;
  p[8]=1-2*x/W;p[9]=2*y/H-1;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.updateMatrixWorld(true);
}

function ground(scene){
  const pitch=turf(),u=pitch.material.uniforms;
  const blob=sheet(64,64),ctx=blob.getContext('2d');
  const gradient=ctx.createRadialGradient(32,32,0,32,32,32);
  gradient.addColorStop(0,'#000');gradient.addColorStop(.32,'#000b');gradient.addColorStop(1,'#0000');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,64,64);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(blob),transparent:true,depthWrite:false
  }));
  shadow.rotation.x=-Math.PI/2;
  scene.add(shadow,pitch);
  return (s,points,[x,y,z],macro)=>{
    pitch.visible=shadow.visible=!macro;
    shadow.visible=s>=8.66;
    const r=.36+(y-R)*.7;
    shadow.position.set(x,.002,z);shadow.scale.set(r,r,1);
    shadow.material.opacity=.97/(1+4*(y-R));
    u.energy.value=s>=11.44&&s<14.19?.53:-.32;
    u.root.value.set(points[0][0],points[0][2]);
    for(let i=0;i<6;i++){
      const j=i<3?22:40;
      const a=u.feet.value[i].fromArray(points[j]).lerp(new THREE.Vector3(...points[j+1]),(i%3)*.5);
      a.y-=.08;
    }
  };
}

function studioLight(scene){
  const top=new THREE.DirectionalLight(0xfff9ea),edge=new THREE.DirectionalLight(0xb8fff0);
  const hemi=new THREE.HemisphereLight(0xc5e3ff,0x193534);
  scene.add(top,edge,hemi);
  return (s,macro)=>{
    const k=ease(6.89,7.59,s);
    top.position.set(-1,1.4,macro?-.73+.87*k:1);
    edge.position.set(1,.8,-1.9);
    top.intensity=macro?1.11:1.68;edge.intensity=macro?1.42:2.2;
    hemi.intensity=macro?.043+.145*k:.52;
  };
}

export async function start(canvas,data){
  const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,W/H,.02,315);
  const g=canvas.getContext('2d',{alpha:false}),mini=sheet(224,100),m=mini.getContext('2d');
  const glow=sheet(224,100),b=glow.getContext('2d');b.filter='blur(2px)';
  const stadium=createStadium(scene,await readVenue(data));
  const model=decode(Uint8Array.from(atob(data.models[0]),c=>c.charCodeAt(0)));
  const {player,update}=createActor(model),ball=createBall(),card=createCard(sheet);
  const field=ground(scene),arch=createArch(scene),fountains=createFountains(scene);
  const beams=createBeams(scene),light=studioLight(scene);
  scene.add(player,ball);
  let width=0,height=0;
  return function render(s,w,h){
    if(w!==width||h!==height){
      canvas.width=width=w;canvas.height=height=h;
      renderer.setSize(w,h,false);
    }
    const {frame,ball:xyz,spin}=perform(model,s);
    const camera=lens(s,xyz,frame.points[5]),macro=!!camera.studio;
    renderer.setClearColor(macro?0x010205:0x020712);
    stadium(s);arch(s);fountains(s);light(s,macro);beams(s);field(s,frame.points,xyz,macro);
    arch.group.visible=s<6.89||s>=11.44&&s<14.185;
    player.visible=!macro;ball.visible=s>=6.89;
    if(!macro)update(frame,s);
    if(macro){
      const k=1-ease(6.8,7.64,s);
      ball.position.set(0,0,0);
      ball.rotation.set(-k*3.88+.125*(s-7.68),k*2.74-.18*(s-7.66),k*.74);
    }else{
      ball.position.fromArray(xyz);ball.rotation.set(spin,.28,.13);
    }
    function expose(C,alpha){
      setLens(cam,C);
      renderer.render(scene,cam);
      g.globalAlpha=alpha;g.drawImage(renderer.domElement,0,0);g.globalAlpha=1;
    }
    if(s>=13.996&&s<14.181){
      expose(lens(s,xyz,frame.points[5],false),1);
      expose(lens(s,xyz,frame.points[5],true),ease(13.996,14.181,s));
    }else expose(camera,1);
    // Small, softened copy for bloom, leaving the foreground type razor sharp.
    m.drawImage(canvas,0,0,mini.width,mini.height);
    b.clearRect(0,0,glow.width,glow.height);b.drawImage(mini,0,0);
    g.save();g.scale(w/W,h/H);
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha=macro?.1:.205;
    g.drawImage(glow,0,0,W,H);g.restore();
    finishLight(g,s);
    if(s>=17.711){
      const c=cardAt(s);
      g.translate(c.x,c.y);g.rotate(c.roll*Math.PI/180);
      card(g,model,grades[5],{x:-c.w/2,y:-c.h/2,w:c.w,h:c.h,alpha:c.opacity});
    }
    g.restore();return canvas;
  };
}
