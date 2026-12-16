import { actorScale } from './profile.mjs';
import * as THREE from 'three';
import { readVenue } from '../opening-stage4/venue.mjs';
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
import { createPitch } from './pitch.mjs';
import { W,H,WIDE_AT,lens,inspectionLens,cardAt,ease } from './camera.mjs';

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

function studioLight(scene){
  const top=new THREE.DirectionalLight(0xfff9ea),edge=new THREE.DirectionalLight(0xb8fff0);
  const hemi=new THREE.HemisphereLight(0xc5e3ff,0x193534);
  scene.add(top,edge,hemi);
  return (s,macro)=>{
    const k=ease(6.89,7.59,s);
    top.position.set(-1,1.4,macro?-.73+.87*k:1);
    edge.position.set(1,.8,-1.9);
    top.intensity=macro?1.27:1.54+.63*ease(9.8,10.45,s);edge.intensity=macro?2.08:1.65;
    hemi.intensity=macro?.068+.20*k:.35;
  };
}

// Photograph the same shaded mesh once for the card. The card keeps that
// still on seeks and during blinks. Share the main context with the field.
function portrait(renderer,model,player,update){
  const still=sheet(720,1020),studio=new THREE.Scene(),time=18.89;
  const {frame}=perform(model,time);
  update(frame,time);
  const [x,y,z]=frame.points[5],d=2.23;
  const cam=new THREE.PerspectiveCamera(15.4,720/1020,.02,8);
  cam.position.set(x-.36*d,y+.105,z+.933*d);
  cam.lookAt(x,y-.011,z);
  cam.projectionMatrix.elements[8]=1-2*436/720;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  studio.add(player);
  renderer.setClearColor(0,0);
  renderer.setSize(720,1020,false);
  renderer.render(studio,cam);
  still.getContext('2d').drawImage(renderer.domElement,0,0);
  studio.remove(player);
  return still;
}

export async function start(canvas,data){
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(35,W/H,.02,315);
  const g=canvas.getContext('2d',{alpha:false}),mini=sheet(224,100),m=mini.getContext('2d');
  const glow=sheet(224,100),b=glow.getContext('2d');b.filter='contrast(215%) brightness(138%) blur(2.3px)';
  const stadium=createStadium(scene,await readVenue(data));
  const ball=createBall(),actors=new Map();
  const field=createPitch(scene),arch=createArch(scene),fountains=createFountains(scene);
  const beams=createBeams(scene),light=studioLight(scene);
  scene.add(ball);
  let width=0,height=0,current;
  function select(index){
    if(!actors.has(index)){
      const profile=data.profiles[index],scale=actorScale(profile);
      const model=decode(Uint8Array.from(atob(data.models[index]),c=>c.charCodeAt(0)));
      const {player,update}=createActor(model);
      const card=createCard(sheet,portrait(renderer,model,player,update),profile);
      width=height=0; // the portrait temporarily resized the shared context
      player.scale.setScalar(scale);
      actors.set(index,{model,player,update,card,profile,scale});
    }
    const next=actors.get(index);
    if(next!==current){
      if(current)scene.remove(current.player);
      current=next;
      scene.add(next.player);
    }
    return next;
  }
  return function render(s,w,h,view='film',index=0){
    const {model,player,update,card,profile,scale}=select(index);
    if(w!==width||h!==height){
      canvas.width=width=w;canvas.height=height=h;
      renderer.setSize(w,h,false);
    }
    const {frame,ball:xyz,spin,sideSpin}=perform(model,s);
    const check=inspectionLens(view,frame);
    const camera=check??lens(s,xyz,frame.points[5],frame.points[0][2]),macro=!!camera.studio;
    // Convert the moving objects and the matching lens into pitch metres.
    // The 105 m field, lights and stadium remain at their surveyed sizes.
    const metres=point=>point.map(v=>v*scale);
    const world=frame.points.map(metres),centre=metres(xyz);
    if(!macro){
      camera.eye=metres(camera.eye);camera.target=metres(camera.target);
    }
    ball.scale.setScalar(macro?1:scale);
    renderer.setClearColor(macro?0x010205:0x020712);
    // In the inspection views keep the floodlights steady, even during
    // the insert. Do not modify the action clock, pose or ball transform.
    stadium(check?16.4:s);arch(s,profile);fountains(check?8:s);light(check?16.4:s,macro);
    beams(check?8:s);field(check?16.4:s,world,centre,macro);
    arch.group.visible=!check&&(s<6.89||s>=8.66&&s<14.28);
    player.visible=!macro;ball.visible=!!check||s>=6.89;
    if(!macro)update(frame,s,xyz,!!check);
    if(macro){
      const k=1-ease(6.8,7.64,s);
      ball.position.set(0,0,0);
      ball.rotation.set(-k*3.88+.125*(s-7.68),k*2.74-.18*(s-7.66),k*.74);
    }else{
      ball.position.fromArray(centre);ball.rotation.set(spin,.28,.13+sideSpin,'ZXY');
    }
    setLens(cam,camera);
    renderer.render(scene,cam);
    g.drawImage(renderer.domElement,0,0);
    if(check)return canvas;
    // Small, softened copy for bloom, leaving the foreground type razor sharp.
    m.drawImage(canvas,0,0,mini.width,mini.height);
    b.clearRect(0,0,glow.width,glow.height);b.drawImage(mini,0,0);
    g.save();g.scale(w/W,h/H);
    const wide=ease(WIDE_AT-.42,WIDE_AT+.42,s)*(1-ease(13.82,14.36,s));
    g.save();g.globalCompositeOperation='lighter';
    g.globalAlpha=macro?.16:s<6.89?.25:.13+.115*wide+.01*ease(14,14.4,s)-.025*ease(17,17.4,s);
    g.drawImage(glow,0,0,W,H);
    // Narrow horizontal halation, with a second softer, wider falloff.
    g.globalAlpha*=.30;
    g.drawImage(glow,-34,-2,W+68,H+4);g.drawImage(glow,21,0,W-42,H);
    g.restore();
    finishLight(g,s,(1+ball.position.clone().project(cam).x)*W/2);
    if(s>=17.711){
      const c=cardAt(s);
      g.translate(c.x,c.y);g.rotate(c.roll*Math.PI/180);
      card(g,model,grades[5],{x:-c.w/2,y:-c.h/2,w:c.w,h:c.h,alpha:c.opacity});
    }
    g.restore();return canvas;
  };
}
