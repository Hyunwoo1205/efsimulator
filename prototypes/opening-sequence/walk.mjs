// A continuous 0.62 s cadence runs into the first frame. The seventh step
// and short closing step settle under the ball insert, before first control.
import { rotation } from '../opening-stage3/rig.mjs';
import { ease, mix } from '../opening-stage2/camera.mjs';

const cadence=.62, first=3.37, stride=.60;
const pulse=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));
const footfall=i=>{
  if(i===6)return [.19,-.83];
  if(i===7)return [-.205,-.782];
  return [i%2?-.105:.105,-.83+stride*(i-6)];
};

export const steps=Array.from({length:8},(_,i)=>{
  const heel=first+cadence*i;
  return {side:i%2?'R':'L',from:footfall(i-2),to:footfall(i),
    roll:heel-cadence-.09,lift:heel-cadence+.089,heel,flat:heel+.108};
});

function foot(t,side){
  const step=steps.find(s=>s.side===side&&t<s.flat)??steps.at(side==='L'?-2:-1);
  const {from,to,roll,lift,heel,flat}=step;
  const middle=(lift+heel)/2;
  const k=ease(lift,heel,t);
  const swing=Math.sin(Math.PI*k);
  // A stud remains fixed while the heel peels off, then the other end of
  // the boot lands first. Off the turf, vary pitch without sliding a stud.
  const push=pulse(t,roll,lift+.142,lift+.142,middle+.083);
  const plant=pulse(t,middle-.03,heel-.048,heel,flat);
  const pitch=25*push-11*plant;
  const a=pitch*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  const pivot=mix(.149869,-.050687,ease(middle-.004,middle+.082,t));
  const x=mix(from[0],to[0],k)+(side==='L'?1:-1)*.024*swing;
  const y=.092*c+pivot*s+.078*swing;
  const z=mix(from[1],to[1],k)+pivot*(1-c)+.092*s;
  return {ankle:[x,y,z],q:rotation(pitch)};
}

export function walk(t,breath){
  const phase=Math.PI*(t-first)/cadence;
  const sway=Math.sin(phase-.21);
  const twist=Math.cos(phase);
  const weight=1-ease(7.08,8.04,t);
  const x=weight*.043*sway;
  const y=mix(-.018+.003*breath,-.016-.036*Math.cos(phase-.27)**2,weight);
  // A linear path until the last heel strike, followed by an eased brake.
  const stop=first+cadence*6, speed=stride/cadence;
  const dt=Math.min(.806,t-stop);
  const z=-.74-.403*speed+speed*(dt-Math.max(0,dt)**2/1.612);
  const hips=rotation(0,mix(-6,-6.8*twist,weight),-2.4*sway*weight);
  const targets=[foot(t,'L'),foot(t,'R')];

  // The chest opposes the pelvis. The relaxed forearms reach the end of
  // their arcs after the shoulders, and the gaze settles ahead of the ball.
  const swing=Math.cos(phase-.16),lag=Math.cos(phase-.46);
  const look=pulse(t,3.18,3.98,4.27,5.31)-.56*pulse(t,5.45,6.16,6.59,7.46);
  const joints={
    spine:rotation(3.3-.55*breath,6.6*twist,1.85*sway),
    chest:rotation(-.75*breath,6.4*swing,1.2*sway),
    neck:rotation(-2.3,-1.8*swing+3*look),
    head:rotation(1.3*Math.cos(2*phase-.63)-1.1,-4*swing+8*look,-.72*sway)
  };
  for(const sign of [1,-1]){
    const side=sign>0?'.L':'.R';
    joints['clavicle'+side]=rotation(0,2*swing,sign*1.1);
    joints['upperArm'+side]=rotation(4+sign*18*swing,0,sign*(2.6+1.1*lag*sign));
    joints['forearm'+side]=rotation(-19+sign*6*lag);
    joints['hand'+side]=rotation(-2+sign*5*lag);
    for(const digit of ['thumb','index','middle','ring','pinky']){
      const bend=digit==='thumb'?5:13;
      joints[digit+side]=rotation(0,0,-sign*bend);
      joints[digit+'Tip'+side]=rotation(0,0,-sign*bend*.7);
    }
  }
  return {x,y,z,hips,targets,joints,weight};
}
