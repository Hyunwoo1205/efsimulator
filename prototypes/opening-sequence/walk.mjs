// Timings in scene seconds. Keep the average cadence and six visible steps.
// The seventh heel strike and the closing step settle under the ball insert.
import { rotation } from '../opening-stage3/rig.mjs';
import { ease, mix } from '../opening-stage2/camera.mjs';

const cadence=.62, first=3.37, stride=.60;
const pulse=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));
// Small variations in step length and timing are authored together.
const offsets=[0,.012,.007,-.007,-.012,-.004,0,.022];
const landing=i=>first+cadence*i+(offsets[i]??0);
const footfall=i=>{
  if(i===6)return [.19,-.83];
  if(i===7)return [-.205,-.782];
  const sign=i%2?-1:1;
  return [sign*(.090+.009*Math.cos(i*1.2)),-.83+stride*(i-6)+(offsets[i]??0)*stride/cadence];
};

export const steps=Array.from({length:8},(_,i)=>{
  const heel=landing(i),prior=landing(i-1);
  return {side:i%2?'R':'L',from:footfall(i-2),to:footfall(i),
    roll:prior-.11,lift:prior+.063,heel,flat:heel+.117};
});

// Mean of a cubic ease over a short shutter. Velocity and acceleration
// both reach zero at the ends, including the transition into a fixed stud.
function rollEase(a,b,t){
  const u=(t-a)/(b-a);
  if(u<=0||u>=1)return u<=0?0:1;
  const w=.063;
  const integral=x=>{
    if(x<=0)return 0;
    if(x>=1-w)return x-(1-w)/2;
    const k=x/(1-w);
    return x*k*k*(1-.5*k);
  };
  return (integral(u)-integral(u-w))/w;
}

function foot(t,side){
  const step=steps.find(s=>s.side===side&&t<s.flat)??steps.at(side==='L'?-2:-1);
  const {from,to,roll,lift,heel,flat}=step;
  const sign=side==='L'?1:-1,middle=(lift+heel)/2;
  const k=rollEase(lift,heel,t),swing=Math.sin(Math.PI*k);
  // The heel rises over a fixed toe, the ankle dorsiflexes during swing,
  // then the forward heel takes the weight. Turn the boot only in flight.
  const push=rollEase(roll,lift+.148,t)*(1-rollEase(lift+.148,middle+.095,t));
  const plant=rollEase(middle-.016,heel-.051,t)*(1-rollEase(heel,flat,t));
  const pitch=(23.5+sign*.5)*push-(10-sign*.5)*plant;
  const a=pitch*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const pivot=mix(.149869,-.050687,rollEase(middle-.008,middle+.095,t));
  const x=mix(from[0],to[0],k)+sign*.016*swing;
  const y=.092*c+pivot*s+(.077+.002*sign)*swing;
  const z=mix(from[1],to[1],k)+pivot*(1-c)+.092*s;
  return {ankle:[x,y,z],q:rotation(pitch,sign*5*swing*swing,sign*2*swing*swing)};
}

export function walk(t,breath){
  const phase=Math.PI*(t-first)/cadence;
  const sway=Math.sin(phase-.12);
  const twist=Math.cos(phase+.10);
  const weight=1-rollEase(7.08,8.04,t);
  const x=weight*(.042*sway+.003*Math.sin(2*phase+.23));
  // Carry the pelvis over the stance foot and absorb the next heel strike.
  const load=Math.cos(phase-.09)**2;
  const y=mix(-.018+.003*breath,-.009-.049*load+.001*sway-.009*pulse(t,6.79,7.02,7.08,7.34),weight);
  const stop=landing(6), speed=stride/cadence;
  const dt=Math.min(.806,t-stop);
  // Vary forward speed through support, then brake into a wide stance.
  const z=-.74-.403*speed+speed*(dt-Math.max(0,dt)**2/1.612)
    +weight*.005*Math.cos(2*phase+1.05);
  const hips=rotation(.9*weight*Math.cos(2*phase-.66),mix(-6,-8*twist,weight),-3.3*sway*weight);
  const targets=[foot(t,'L'),foot(t,'R')];

  // Shoulder, elbow, wrist and finger actions trail one another. Counter
  // rotation of the chest and neck keeps the head quieter than the pelvis.
  const swing=Math.cos(phase-.15),lag=Math.cos(phase-.55);
  const look=pulse(t,3.18,3.98,4.27,5.31)-.56*pulse(t,5.45,6.16,6.59,7.46);
  const joints={
    spine:rotation(4.8-.66*breath+.8*load,7.8*twist,2.3*sway),
    chest:rotation(-1.6-.95*breath-.45*load,7.8*swing,1.55*Math.sin(phase-.43)),
    neck:rotation(-2.6,-2.2*swing+3*look),
    head:rotation(1.35*Math.cos(2*phase-.91)-1.2,-4.4*swing+8*look,-.76*sway)
  };
  for(const sign of [1,-1]){
    const side=sign>0?'.L':'.R';
    const lead=sign*Math.cos(phase-.22),trail=sign*Math.cos(phase-.82);
    joints['clavicle'+side]=rotation(0,2.7*swing,sign*(1.1-.85*lead)-sway);
    joints['upperArm'+side]=rotation(6+(18+sign)*lead,sign*(3-6*lead),sign*(-1.5+2.9*lead));
    joints['forearm'+side]=rotation(-22+sign*8*lag,-sign*4);
    joints['hand'+side]=rotation(-2+7*trail,sign*(4-5*lead),-sign*(2+2*trail));
    for(const [digit,curl] of [['thumb',7],['index',12],['middle',16],['ring',19],['pinky',22]]){
      const bend=curl*(1+.22*sign*Math.cos(phase-.98));
      joints[digit+side]=rotation(0,0,-sign*bend);
      joints[digit+'Tip'+side]=rotation(0,0,-sign*bend*.72);
    }
  }
  return {x,y,z,hips,targets,joints,weight};
}
