import { createOpening } from '../opening-stage4/scene.mjs';
import { cardFrame, lightingAt } from './timeline.mjs';
import { illuminate } from './light.mjs';
import { createCard } from './card.mjs';

export function createShow(sheet,venue){
  const card=createCard(sheet);
  let settings;
  const draw=createOpening(sheet,{
    camera:venue.camera,
    draw(g,C){
      const cue=lightingAt(C.t,settings);
      C.cue=cue;
      C.keyLight=cue.key;
      C.rimLight=[1,3,5].map(i=>parseInt(cue.palette.accent.slice(i,i+2),16)*cue.back);
      C.reveal=0; // The artwork below replaces the stage 4 placement study.
      venue.draw(g,C);
      illuminate(g,C);
    }
  });
  return (canvas,model,options={})=>{
    settings=options;
    const {C}=draw(canvas,model,{...options,t:options.reduced?6:options.t,view:'arena'});
    const bounds=cardFrame(C,options.variant);
    card(canvas.getContext('2d'),model,C.cue.palette,bounds);
    return {bounds,cue:C.cue};
  };
}
