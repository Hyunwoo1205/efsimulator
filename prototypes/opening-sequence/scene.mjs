export { createPlaybackPanel } from './playback-panel.mjs';
import { preload, withPreload } from './asset-loader.mjs';
import { managedScene } from './scene-dispose.mjs';
export { preload };
export { createReview } from './review.mjs';
export { createBatchOpening, createSingleOpening } from './single-result.mjs';
import { loadMarks, drawMark } from './marks.mjs';
import { resolveOpening } from './card-uniform.mjs';
import { samples,resolveUniform } from './uniforms.mjs';
import { createFitting } from './fitting.mjs';
import * as THREE from 'three';
import { readVenue } from '../opening-stage4/venue.mjs';
import { decode, unpackBase64 } from '../opening-stage3/player.mjs';
import { createCard } from '../opening-stage5/card.mjs';
import { grades } from '../opening-stage5/timeline.mjs';
import { stageFor } from './stage.mjs';
import { perform } from './motion.mjs';
import { createActor } from './actor.mjs';
import { createArch } from './arch.mjs';
import { createBall } from './ball.mjs';
import { createFountains } from './fountains.mjs';
import { createEmptyStage } from './empty-stage.mjs';
import { createStadium } from './stadium.mjs';
import { createBeams, finishLight } from './lights.mjs';
import { createPitch } from './pitch.mjs';
import { createFrameCost, sameImage } from './render-cost.mjs';
import { W,H,WIDE_AT,VOLLEY_AT,lens,inspectionLens,ease,ballInsert } from './camera.mjs';
import { compose, composedCard, original } from './composition.mjs';

const sheet=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
function setLens(cam,{eye,target,x,y,f,roll},aspect,screenFrame){
  cam.aspect=aspect;
  cam.position.fromArray(eye);cam.lookAt(...target);cam.rotateZ(roll*Math.PI/180);
  cam.fov=360/Math.PI*Math.atan(H/(2*f));
  cam.updateProjectionMatrix();
  // A shifted optical centre keeps the action on the measured pixel at any resolution.
  const p=cam.projectionMatrix.elements;
  p[8]=1-2*x/(H*aspect);p[9]=2*y/H-1;
  // Map the unchanged film onto the canvas. Scale the off-axis terms too,
  // so the extra area beyond the original frame is shared by both sides.
  if(screenFrame){
    p[0]*=screenFrame.sx;p[8]*=screenFrame.sx;
    p[5]*=screenFrame.sy;p[9]*=screenFrame.sy;
  }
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
function portrait(renderer,model,player,update,cost){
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
  cost.mark('model');
  renderer.render(studio,cam);
  cost.submitted(renderer.info.render);
  still.getContext('2d').drawImage(renderer.domElement,0,0);
  cost.copied();
  studio.remove(player);
  return still;
}

export async function start(canvas,data,options={}){
  const now=()=>performance.now(),started=now();
  const {signal,env}=options;
  if(signal?.aborted)throw new DOMException('Opening cancelled','AbortError');
  return withPreload(data,assets=>managedScene(canvas,signal,
    ()=>new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'}),
    life=>buildScene(canvas,data,assets,now,started,life,signal)),env);
}

async function buildScene(canvas,data,assets,now,started,life,signal){
  const {renderer,own,check:ensureActive}=life;
  const scene=own(new THREE.Scene()),cam=new THREE.PerspectiveCamera(35,W/H,.02,315);
  const g=canvas.getContext('2d',{alpha:false}),mini=sheet(224,100),m=mini.getContext('2d');
  const glow=sheet(224,100),b=glow.getContext('2d');b.filter='contrast(215%) brightness(138%) blur(2.3px)';
  const loading=now();
  const {data:source,stats}=await assets;
  ensureActive();
  // Keep the GLTF worker and atlas decoder busy while parsing the player.
  const [venue,marks,model]=await Promise.all([
    readVenue(source).then(value=>{own(value.scene);return value;}),loadMarks(source.marks),
    Promise.resolve().then(()=>decode(source.model instanceof Uint8Array?source.model:unpackBase64(source.model)))
  ]);
  ensureActive();
  const building=now();
  const stadium=createStadium(scene,venue);
  // One skeleton, one animation clock and one physical body. Changing
  // appearances leaves the camera, contact solver and pitch coordinates alone.
  const {player,update,select}=createActor(model);
  own(player); // The portrait pass temporarily detaches this from the cast.
  const examples=samples.map(p=>resolveUniform(p)),ball=own(createBall());
  // A single visibility switch also excludes the pitch shadow, jets and
  // all other special-card effects from an anonymous batch.
  const cast=new THREE.Group();
  scene.add(cast);
  const field=createPitch(cast),arch=createArch(cast,marks),fountains=createFountains(cast);
  const beams=createBeams(cast),light=studioLight(cast);
  cast.add(ball,player);
  let empty;
  function resize(w,h){
    if(w===width&&h===height)return;
    canvas.width=width=w;canvas.height=height=h;
    renderer.setSize(w,h,false);
  }
  // Retain only the current print and card, even after many edits.
  let width=0,height=0,active=null,card=null,previous=null;
  function draw(cost){
    cost.mark('model');
    renderer.render(scene,cam);
    cost.submitted(renderer.info.render);
    g.drawImage(renderer.domElement,0,0);
    cost.copied();
  }
  function render(s,w,h,view='film',selection=0,linkedFace=false,preview='auto',aspect=original,screenFrame){
    ensureActive();
    if(renderer.getContext().isContextLost())throw Error('WebGL context lost');
    const profile=typeof selection==='number'?examples[selection]:selection;
    if(!profile)return null; // Missing or cancelled result.
    if(sameImage(previous,s,w,h,view,profile,linkedFace,preview,aspect)){
      render.lastCost={reused:true};
      return canvas;
    }
    previous=null;
    const cost=createFrameCost(now);
    function done(){
      previous={s,w,h,view,profile,linkedFace,preview,aspect};
      render.firstCost??=cost.frame;
      render.lastCost=cost.frame;
      return canvas;
    }
    const filmAspect=screenFrame?.aspect??aspect;
    if(profile.standard===true||profile.trend===true){
      empty??=createEmptyStage(scene,stadium);
      cast.visible=false;
      empty.group.visible=true;
      resize(w,h);
      setLens(cam,compose(empty.update(s,profile.trend===true),s,filmAspect,'standard'),filmAspect,screenFrame);
      renderer.setClearColor(0x020712);
      draw(cost);
      return done();
    }
    if(empty)empty.group.visible=false;
    cast.visible=true;
    const stage=profile.cardId?stageFor(profile,preview):grades[5];
    if(profile!==active){
      select(profile,marks.get(profile.kit.id));
      active=profile;
      card=null;
    }
    if(!linkedFace&&!card&&view==='film'&&s>=17.711){
      player.visible=true;
      const art=marks.get(profile.kit.id);
      const crest=art?g=>drawMark(g,art,'crest',119,390,145,156):null;
      card=createCard(sheet,portrait(renderer,model,player,update,cost),profile,crest);
      cast.add(player);
      width=height=0;
    }
    resize(w,h);
    // The studio cut has its own lens and ball rotation, with no visible
    // actor or projected shadow. Inspection cameras always need the pose.
    const insert=view==='film'&&ballInsert(s);
    const {frame,ball:xyz,spin,sideSpin}=insert?{}:perform(model,s);
    const check=view==='film'?null:inspectionLens(view,frame);
    const camera=check??(insert?lens(s):lens(s,xyz,frame.points[5],frame.points[0][2]));
    const macro=!!camera.studio;
    renderer.setClearColor(macro?0x010205:0x020712);
    // In the inspection views keep the floodlights steady, even during
    // the insert. Do not modify the action clock, pose or ball transform.
    const board=view==='board';
    stadium(check?16.4:s);
    arch.group.visible=board||!check&&(s<6.89||s>=8.66&&s<VOLLEY_AT);
    if(arch.group.visible)arch(board?13.1:s,profile,stage);
    fountains(check?8:s,stage);light(check?16.4:s,macro);
    beams(check?8:s,stage);field(check?16.4:s,frame?.points,xyz,macro,stage);
    player.visible=!macro;ball.visible=!!check||s>=6.89;
    if(!macro)update(frame,s,xyz,!!check);
    if(macro){
      const k=1-ease(6.8,7.64,s);
      ball.position.set(0,0,0);
      ball.rotation.set(-k*3.88+.125*(s-7.68),k*2.74-.18*(s-7.66),k*.74);
    }else{
      ball.position.fromArray(xyz);ball.rotation.set(spin,.28,.13+sideSpin,'ZXY');
    }
    setLens(cam,compose(camera,s,filmAspect,view),filmAspect,screenFrame);
    draw(cost);
    if(check)return done();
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
    finishLight(g,s,(1+ball.position.clone().project(cam).x)*W/2,stage);
    if(!linkedFace&&s>=17.711){
      const c=composedCard(s,aspect);
      g.scale(original/aspect,1);
      g.translate(c.x,c.y);g.rotate(c.roll*Math.PI/180);
      const palette=stageFor(profile);
      card(g,model,palette,{x:-c.w/2,y:-c.h/2,w:c.w,h:c.h,alpha:c.opacity});
    }
    g.restore();
    cost.frame.postImages=5; // downsample, filter, three glow overlays
    cost.mark('post');
    return done();
  }
  render.setup={contextMs:loading-started,assetsMs:building-loading,sceneMs:now()-building};
  render.assets=stats;
  // Reuse the decoded club crest rather than loading another image.
  render.paintCrest=(id,target)=>{
    const art=marks.get(id);
    if(!art?.crest)return false;
    const ctx=target.getContext('2d');
    if(!ctx)return false;
    const {width,height}=target;
    ctx.clearRect(0,0,width,height);
    ctx.imageSmoothingQuality='high';
    drawMark(ctx,art,'crest',width/2,height/2,width,height);
    return true;
  };
  // The ball is hidden on the first frame. Use the actual lighting and
  // texture objects of this context without drawing a hidden animation.
  let warmup;
  render.prime=()=>{
    if(life.closed)return null;
    if(warmup)return warmup;
    if(!cast.visible||renderer.getContext().isContextLost())return null;
    const textures=new Set();
    ball.traverse(o=>{
      if(o.material?.map)textures.add(o.material.map);
      if(o.material?.normalMap)textures.add(o.material.normalMap);
    });
    for(const texture of textures)renderer.initTexture(texture);
    // Three's async compiler polls material state even after disposal.
    // A cancellable host may remove this scene in the middle of that poll.
    if(signal){
      renderer.compile(ball,cam,scene);
      warmup=Promise.resolve(textures.size);
    }else warmup=renderer.compileAsync(ball,cam,scene).then(()=>life.closed?0:textures.size);
    return warmup;
  };
  render.describe=kit=>{
    const art=marks.get(kit.id);
    return art?[art.maker,art.partner].join('  ·  '):'';
  };
  // Snapshot only at completion. These are live Three.js resource counts,
  // not memory sizes or a measurement of other contexts on the device.
  render.resources=()=>({
    geometries:renderer.info.memory.geometries,
    textures:renderer.info.memory.textures,
    programs:renderer.info.programs.length
  });
  render.configure=createFitting;
  // Prototype adapter only. Resolve once per confirmed card, then pass the
  // resulting profile to render for each frame. Never touch simulator state.
  render.opening=(snapshot,result,options={})=>{
    const id=result?.cardId;
    const meta={...data.teams?.[id],...options.metadata?.[id]};
    return resolveOpening(snapshot,result,{...options,metadata:{[id]:meta}});
  };
  return render;
}
