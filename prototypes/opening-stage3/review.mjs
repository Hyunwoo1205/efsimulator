// T059 C120 simulation only. Run with node prototypes/opening-stage3/review.mjs.
// Both GLBs are built and reopened in memory. Nothing is written to the viewer.
import { createHash } from 'node:crypto';
import { CUT, DURATION, REVEAL, framing } from '../opening-stage2/camera.mjs';
import { buildGLB } from './build.mjs';
import { decode, deform, pose } from './player.mjs';

const hz = 60;
const times = Array.from({length:DURATION*hz+1}, (_,i)=>i/hz);
const visible = times.filter(t=>t>REVEAL);
const views = [[1280,720],[960,720],[540,960]];
const paths = ['A','B'];

function camera(path) {
  let previous, intervals=0, peakMps=0, endS=0;
  const angles = [];
  for (const t of times) {
    const {eye,shot} = framing(1280,720,t,path);
    angles.push(shot.angle*180/Math.PI);
    // A cut is a discontinuity, not a high-speed camera move.
    if (previous && !(path==='B' && previous.t<CUT && t>=CUT)) {
      const speed = Math.hypot(...eye.map((v,i)=>v-previous.eye[i]))*hz;
      intervals++;
      if (speed>peakMps) { peakMps=speed; endS=t; }
    }
    previous={eye,t};
  }
  return {path,intervals,peakMps,endS,minAzimuthDeg:Math.min(...angles),maxAzimuthDeg:Math.max(...angles)};
}

function wrist(model) {
  const id = model.bones.findIndex(b=>b.name==='hand.R');
  const height = t=>pose(model,0,t).points[id][1];
  const peak = times.map(t=>({t,heightM:height(t)})).reduce((a,b)=>b.heightM>a.heightM?b:a);
  const marks = [0,REVEAL,3.94,4.175,4.53,4.94,DURATION].map(t=>({
    t,heightM:height(t),reveal:framing(1280,720,t).reveal
  }));
  return {peak,marks};
}

// Fixed poses, independent stadium clock. Measure projected vertices in canvas
// pixels, excluding the card shadow/glow. In portrait, protect only head and hands.
function projectHold(mesh, w, h, path, side, shift) {
  const portrait = h>w, sign = side==='left'?1:-1;
  const parts = portrait ? mesh.filter(p=>
    /^(head|hair|eye|ear|brow|lip|hand|thumb|index|middle|ring|pinky)/.test(p.name)) : mesh;
  let gapPx=Infinity, worstS, part, reservedPx=Infinity;
  let playerEdgeXPx=Infinity, cardEdgeXPx=Infinity;
  let hits=0, firstS=null, lastS=null;
  // At the exact onset opacity is zero. Only the reserved area counts then.
  for (const t of [REVEAL,...visible]) {
    const {project,card,reveal,slide} = framing(w,h,t,path,side);
    // Candidate: move the card outwards and slide the player the other way.
    const dx = sign*w*shift;
    const cx = card.x+card.w/2-dx, cy = card.y+card.h/2;
    // Match the C120 drawImage scale in render.mjs.
    const halfW = card.w*(.48+.52*reveal)/2, halfH = card.h*(.85+.15*reveal)/2;
    cardEdgeXPx = Math.min(cardEdgeXPx,cx-card.w/2,w-cx-card.w/2);
    let hit = false;
    for (const {name,positions:p} of parts) {
      for (let i=0;i<p.length;i+=3) {
        const [u,y] = project(p[i],p[i+1],p[i+2]);
        const x = u+dx*slide;
        playerEdgeXPx = Math.min(playerEdgeXPx,x,w-x);
        const distance = portrait ? cy-y : sign*(x-cx);
        reservedPx = Math.min(reservedPx,distance-(portrait?card.h:card.w)/2);
        if (!reveal || (portrait ? Math.abs(x-cx)>halfW : Math.abs(y-cy)>halfH)) continue;
        const gap = distance-(portrait?halfH:halfW);
        if (gap<gapPx) { gapPx=gap; worstS=t; part=name; }
        if (Math.abs(x-cx)<halfW && Math.abs(y-cy)<halfH) hit=true;
      }
    }
    if (hit) { hits++; firstS??=t; lastS=t; }
  }
  return {w,h,path,side,shift,gapPx,worstS,part,reservedPx,playerEdgeXPx,cardEdgeXPx,hits,firstS,lastS};
}

export function review() {
  const models=[], holds=[];
  for (const low of [false,true]) {
    const bytes = buildGLB(low), model = decode(bytes);
    const name = low?'StudioXI_Lite':'StudioXI';
    models.push({name,sha256:createHash('sha256').update(bytes).digest('hex'),wrist:wrist(model)});
    for (const [clip,poseS] of [[0,2.85],[1,1.66]]) {
      const mesh = deform(model,pose(model,clip,poseS));
      for (const [w,h] of views) for (const path of paths) for (const side of ['left','right']) {
        for (const shift of (w*3===h*4 ? [0,.03] : [0])) {
          holds.push({name,clip:model.clips[clip].name,poseS,...projectHold(mesh,w,h,path,side,shift)});
        }
      }
    }
  }
  return {source:'Studio XI C120 simulation',hz,visibleSamples:visible.length,reservedSamples:visible.length+1,
    cameras:paths.map(camera),models,holds};
}

if (import.meta.main) console.log(JSON.stringify(review(),null,2));
