// Aperture coordinates use 398 units of film height at every aspect ratio.
// The opening side shot has a separate portrait track. No framing option
// changes the pose or the playback clock.
import { W, H, ease, mix, sample, cardAt, VOLLEY_AT, FIREWORKS_AT, entrance } from './camera.mjs';
export const original=W/H;
const portrait=9/16,tablet=4/3,wide=16/9;

// Fit the protected part of a shot inside the live viewport. Expanding
// the camera's field beyond it still fills the canvas with the stadium.
// Apply the same uniform scale and centre shift to the DOM reveal.
function aperture(aspect){
  const ref=aspect<1?portrait:Math.max(tablet,aspect);
  return {ref,k:Math.min(1,aspect/ref)};
}

function reframe(c,aspect,ref,k){
  return {...c,x:H*aspect/2+(c.x-H*ref/2)*k,y:H/2+(c.y-H/2)*k};
}

// Reframe the narrow insert around the two contacts. Horizontal offsets are
// relative to the tracked ball until the lens starts following the face.
const verticalVolley=[
  [14.08,.65,-33],[14.42,.70,-37],[14.64,.63,-62],[14.77,.63,-62],
  [15.16,.74,-24],[15.63,.80,-7],[16.04,.79,-18],[16.32,.68,-30],
  [16.67,.57,-57],[17.17,.57,-57],[17.42,.57,-33],[17.78,.58,0]
];

export function compose(base,s,aspect=original,view='film'){
  if(aspect===original)return base;
  if(view==='film'||view==='standard'){
    const {ref,k}=aperture(aspect);
    if(ref!==aspect){
      const c=compose(base,s,ref,view);
      return {...reframe(c,aspect,ref,k),f:c.f*k};
    }
    // Both landscape tracks use the same world-space eye and target.
    // Interpolate their projection instead of snapping at 3:2.
    if(view==='film'&&aspect>tablet&&aspect<wide){
      const a=compose(base,s,tablet,view),b=compose(base,s,wide,view);
      const u=(aspect-tablet)/(wide-tablet);
      return {...a,x:mix(a.x,b.x,u),y:mix(a.y,b.y,u),f:mix(a.f,b.f,u)};
    }
  }
  const w=H*aspect,mid=w/2;
  const upright=aspect<1;
  let x=mid,y=H/2,k=1;
  if(view==='board')k=Math.min(1,w/W);
  else if(view==='standard')k=upright ? .58:1;
  else if(view!=='film')k=upright ? .78:1;
  else if(s<FIREWORKS_AT){
    if(upright){
      const shot=entrance(s,base.target[2],true);
      return {...shot,x:mid+11};
    }
    const compact=aspect<1.5;
    x+=compact?-12:(base.x-W/2)*.80;
    k=compact ? .91:1;
    y=base.y*k;
  }else if(s<6.89){
    // The trailing studs cross the original lower edge just before the cut.
    const down=ease(4.35,6.45,s);
    k=upright?1-.50*down:1-.18*down;
    x+=upright?12*down:(base.x-W/2)*(aspect>1.5 ? .75:.42);
    y=H/2+(base.y-H/2)*k+(upright?down*32:-down*18);
  }else if(s<8.66){
    k=upright ? .58:.90;
    x+=(base.x-W/2)*(upright ? .21:.77);
    y+=(base.y-H/2)*(upright ? .54:.53);
  }else if(s<VOLLEY_AT){
    // Pull back early enough to show both boots in the first lift, then
    // leave enough room either side of the two shields on the rear gate.
    const lift=ease(8.70,9.82,s),gate=ease(12.28,13.30,s);
    k=upright ? .49+.32*lift-.34*gate:1;
    x+=upright?28*(1-lift):(base.x-W/2)*.56+16*(1-lift);
    y+=(base.y-H/2)*k+(upright?52*(1-lift)-16*gate:0);
  }else{
    const settle=ease(17.16,17.79,s);
    if(upright){
      const [scale,offset]=sample(verticalVolley,s);
      k=scale;x+=offset;
      y+=(base.y-H/2)*k-68*settle;
    }else{
      // Keep the late shoulder turn on the right. Prevent the original
      // final pan from pushing the hand into the edge on a 4:3 screen.
      k=1-.09*settle;
      x+=mix(.77*(base.x-W/2),w*.205+(aspect>1.5 ? .48 : .29)*(base.x-563),settle);
      y+=(base.y-H/2)*k+7*settle;
    }
  }
  return {...base,x,y,f:base.f*k};
}

export function composedCard(s,aspect=original){
  if(aspect===original)return cardAt(s);
  const {ref,k}=aperture(aspect);
  if(ref!==aspect){
    const card=composedCard(s,ref);
    return {...reframe(card,aspect,ref,k),w:card.w*k,h:card.h*k};
  }
  const c=cardAt(s);
  const vertical=aspect<1,span=H*aspect;
  const u=ease(17.711,17.92,s);
  const w=vertical?span*.515:Math.min(span*.34,194);
  const h=w*340/240;
  // Reveal from inside the frame so the first legible rating is never cut.
  return {
    x:vertical?span/2:span*.28-32*(1-u),y:vertical?H*.735+12*(1-u):H*.49,
    w,h,roll:c.roll,opacity:ease(17.711,17.831,s)
  };
}
