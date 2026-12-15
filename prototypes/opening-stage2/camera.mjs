// Metres, +Y up, +Z towards the front of the kit. Time is in seconds.
export const DURATION = 6;
export const CUT = 2.1;
export const REVEAL = 3.82;
export const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
export const mix = (x, y, k) => x + (y - x) * k;
export function ease(a,b,t) {
  const k = clamp((t-a)/(b-a));
  return k*k*(3-2*k);
}

// Independent design choices. A keeps the lens fixed. B uses one hard edit.
export function shotAt(seconds, path = 'A') {
  const t = clamp(seconds, 0, DURATION);
  if (path === 'A') {
    const push = ease(0,1.25,t), open = ease(1.25,2.84,t), settle = ease(2.84,4.78,t);
    return {
      angle: -1.15 + 1.43 * ease(0,3.42,t) - .31 * ease(3.42,5.78,t),
      distance: 6.95 - 4.77*push + 3.56*open - 2.52*settle - .045*ease(4.78,6,t),
      height: .16 + 1.04*ease(.61,2.55,t) - .34*ease(2.55,4.91,t),
      aim: .3 + .71*ease(.53,2.48,t) - .076*ease(2.48,4.66,t), fov: 35.5
    };
  }
  if (path !== 'B') throw new Error('Unknown camera');
  if (t < CUT) {
    return {
      angle: .38 - .86*ease(0,2.35,t), distance: 2.38 - .47*ease(0,2.3,t),
      height: .13 + .74*ease(0,2.15,t), aim: .31 + .96*ease(.22,2.08,t), fov: 36
    };
  }
  return {
    angle: -.22 + .32*ease(CUT,5.8,t),
    distance: 8.95 - 4.98*ease(CUT,4.68,t) - .065*ease(4.68,6,t),
    height: 2.06 - 1.18*ease(CUT,4.58,t), aim: .97 - .04*ease(CUT,4.84,t), fov: 29
  };
}

export function framing(w,h,seconds,path='A',side='left') {
  if (!(w>0 && h>0 && Number.isFinite(seconds))) throw new Error('Invalid frame');
  const t=clamp(seconds,0,DURATION), portrait=w/h<1, left=side==='left';
  const shot=shotAt(t,path);
  const slide=ease(3.05,4.27,t), reveal=ease(REVEAL,4.53,t);
  const cardH=Math.min(h*(portrait?.405:.675),w*(portrait?.68:.39)*340/240);
  const cardW=cardH*240/340;
  const cardX=w*(portrait?.5:left?.285:.715);
  const cardY=h*(portrait?.715:.509);
  const card={x:cardX-cardW/2, y:cardY-cardH/2+(1-reveal)*.055*h, w:cardW,h:cardH};
  const cx=w*(.5+(portrait?0:(left?1:-1)*.176*slide));
  const cy=h*(.5-(portrait?.146*slide:0));
  const zoom=portrait?mix(.81,.63,slide):.945;
  const f=.5*h*zoom/Math.tan(shot.fov*Math.PI/360);
  const s=Math.sin(shot.angle),c=Math.cos(shot.angle);
  const tilt=Math.atan2(shot.aim-shot.height,shot.distance),u=Math.sin(tilt),v=Math.cos(tilt);
  const eye=[shot.distance*s,shot.height,shot.distance*c];
  const horizon=cy+f*u/v;
  function project(x,y,z) {
    const depth=shot.distance-x*s-z*c, up=y-shot.height;
    const d=depth*v+up*u;
    const scale=f/Math.max(.02,d);
    return [cx+(x*c-z*s)*scale,cy-(up*v-depth*u)*scale,d];
  }
  const unit=Math.min(h,w*1.28);
  const skip={x:w-.19*unit,y:h-.097*unit,w:.157*unit,h:.065*unit};
  return {w,h,t,path,side,shot,portrait,reveal,slide,card,cx,cy,f,eye,horizon,project,skip,unit};
}
