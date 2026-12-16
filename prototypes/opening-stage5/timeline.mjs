import { REVEAL, clamp, ease, mix } from '../opening-stage2/camera.mjs';

// These are style studies using a fictional athlete, never draw results.
export const sample=Object.freeze({name:'STUDIO XI',ovr:96});
export const grades=Object.freeze({
  7:{name:'Big Time',accent:'#ffd77b',warm:'#ff922b',ink:'#693514',strength:1},
  5:{name:'Epic',accent:'#72ffd5',warm:'#16e699',ink:'#035a51',strength:.93},
  8:{name:'Show Time',accent:'#fca7ff',warm:'#c75efa',ink:'#5e207c',strength:.87},
  3:{name:'Trend',accent:'#8be9ff',warm:'#369bff',ink:'#0e3683',strength:.74},
  6:{name:'Highlight',accent:'#ffaaa9',warm:'#ff586e',ink:'#721531',strength:.62},
  unknown:{name:'Unclassified',accent:'#d8e7f6',warm:'#94b3ca',ink:'#334361',strength:.35}
});
export const effects=['back','band','points','beams','jets','front','title'];
export const SETTLED=4.53;
export const PEAK=3.94;

// Start from the same final camera-space rectangle in both designs.
// Preserve the 240:340 aspect ratio throughout, even when the card is tiny.
export function cardFrame(C,variant='quick'){
  const {t,card,portrait,side}=C;
  const u=clamp((t-REVEAL)/(SETTLED-REVEAL));
  const slow=ease(0,1,u);
  if(u>=1)return {...card,alpha:1};
  const fast=variant==='quick';
  const k=fast?1-(1-u)**3:slow;
  const scale=fast?mix(.58,1,k):mix(.48,1,k);
  const w=card.w*scale,h=card.h*scale;
  const x0=card.x+(card.w-w)/2;
  const y0=card.y-(1-slow)*.055*C.h+(card.h-h)/2;
  const inset=.042*Math.min(C.w,C.h);
  const edge=side==='left'?inset:C.w-w-inset;
  return {
    x:fast&&!portrait?mix(edge,x0,k):x0,
    y:fast?(portrait?mix(C.h-h-inset,y0,k):y0):card.y+(card.h-h)/2,
    w,h,alpha:fast?ease(0,.43,u):k
  };
}

export function lightingAt(t,{lighting='show',grade='7',disabled=[],reduced=false}={}){
  const palette=Object.hasOwn(grades,grade)?grades[grade]:grades.unknown;
  const on=key=>!disabled.includes(key);
  const soft=lighting==='soft';
  const intensity=palette.strength*(soft?.52:1);
  const pulse=reduced?0:ease(3.56,PEAK,t)*(1-ease(PEAK,4.48,t));
  const rising=ease(1.68,3.56,t),rest=ease(4,4.64,t);
  const base=.24+.76*ease(.08,3.3,t);
  const cue={
    palette,pulse,energy:base*(soft?1:.87),
    key:mix(soft?.58:.37,1,ease(.63,3.61,t)),
    band:on('band')?intensity*ease(.05,1.66,t):0,
    points:on('points')?intensity*ease(.31,2.52,t):0,
    back:on('back')?intensity*(.15+.47*rising+.38*pulse-.18*rest):0,
    beams:on('beams')?intensity*(.14+.74*rising-.5*rest):0,
    jets:on('jets')&&!reduced?intensity*(soft?.32:1)*ease(2.52,3.52,t)*(1-ease(4.03,5.41,t)):0,
    front:on('front')&&!reduced?intensity*(soft?.38:1)*ease(3.06,3.86,t)*(1-ease(4.22,5.72,t)):0,
    title:on('title')&&!reduced?ease(2.17,2.65,t)*(1-ease(3.24,3.72,t)):0
  };
  return cue;
}

export function titleFrame({w,h,portrait,side}){
  const width=w*(portrait?.73:.305);
  const height=width*.329;
  return {x:portrait?(w-width)/2:side==='left'?.038*w:w*.962-width,
    y:portrait?.047*h:.438*h,w:width,h:height};
}
