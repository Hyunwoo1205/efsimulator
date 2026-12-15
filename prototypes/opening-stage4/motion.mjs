// Studio XI. Positions in metres, Y up, +Z forward, .L is the athlete's left.
// The ground path is independent of the lens and of the card reveal clock.
import { rotation } from '../opening-stage3/rig.mjs';
import { DURATION, ease, mix } from '../opening-stage2/camera.mjs';

export const steps = [
  {side:'L',roll:.80,lift:.95,heel:1.40,flat:1.50,from:[.123,-.812],to:[.155,-.065]},
  {side:'R',roll:1.40,lift:1.55,heel:2.10,flat:2.20,from:[-.126,-.605],to:[-.161,.108]}
];
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,s)=>a.map(v=>v*s);
const length=a=>Math.hypot(...a);
const unit=a=>scale(a,1/length(a));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const inverse=([x,y,z,w])=>[-x,-y,-z,w];
const mul=(a,b)=>[...add(cross(a,b),add(scale(a.slice(0,3),b[3]),scale(b.slice(0,3),a[3]))),
  a[3]*b[3]-dot(a.slice(0,3),b)];
const rotate=(q,v)=>mul(mul(q,[...v,0]),inverse(q)).slice(0,3);
const align=(from,to)=>unit([...cross(from,to),length(from)*length(to)+dot(from,to)]);
const pulse=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));

// Cubic segments with explicit world velocities at the knots (m/s). In
// particular the pelvis keeps moving through the first heel strike.
function trajectory(t,knots) {
  for(let i=1;i<knots.length;i++){
    const [a,x,u=0]=knots[i-1], [b,y,v=0]=knots[i];
    if(t<=a)return x;
    if(t<=b){
      const k=(t-a)/(b-a);
      return mix(x,y,ease(a,b,t))+(b-a)*k*(1-k)*((1-k)*u-k*v);
    }
  }
  return knots.at(-1)[1];
}

function footTarget(t,step){
  const {side,from,to,roll,lift,heel,flat}=step;
  const mid=(lift+heel)/2;
  // Rock on the foremost stud before takeoff and on the heel stud after
  // landing. The ankle follows the pivot's arc, not a horizontal slide.
  const toe=pulse(t,roll,lift,lift+.045,mid+.08);
  const heelDown=pulse(t,mid-.04,heel-.05,heel,flat);
  // At 19° the sole lip reaches below the last stud. Keep the loaded
  // pivot at 14° and point farther only while the foot clears the pitch.
  const pitch=14*toe+8*pulse(t,lift,lift+.10,lift+.10,mid)-10*heelDown;
  const q=rotation(pitch);
  const pivot=[0,-.092,pitch>=0?.149869:-.050687];
  const arc=sub(pivot,rotate(q,pivot));
  const k=ease(lift,heel,t);
  const swing=Math.sin(Math.PI*k);
  const ankle=[mix(from[0],to[0],k)+(side==='L'?1:-1)*.018*swing,
    .092+.076*swing,mix(from[1],to[1],k)];
  return {ankle:add(ankle,arc),q};
}

// Solve each knee from two fixed bone lengths and a forward-facing bend
// plane. Keep the foot in world orientation, independent of hip rotation.
function solveLeg(pose,leg,travel,pelvis) {
  const {suffix,base,foot,upper,lower,reach}=leg;
  const hip=add(base,travel);
  const axis=sub(foot.ankle,hip),d=length(axis),n=unit(axis);
  if(d>=reach)throw Error('Unreachable foot '+suffix);
  const a=(length(upper)**2-length(lower)**2+d*d)/(2*d);
  const pole=[suffix==='.L'?.16:-.16,0,1];
  const forward=unit(sub(pole,scale(n,dot(n,pole))));
  const knee=add(scale(n,a),scale(forward,Math.sqrt(Math.max(0,length(upper)**2-a*a))));
  const thigh=align(upper,knee);
  const shin=align(lower,sub(axis,knee));
  pose['thigh'+suffix]=mul(inverse(pelvis),thigh);
  pose['shin'+suffix]=mul(inverse(thigh),shin);
  pose['foot'+suffix]=mul(inverse(shin),foot.q);
}

function sample(t,rest){
  const loading=ease(.22,.96,t),first=ease(.80,1.41,t),second=ease(1.41,2.13,t);
  const turn=first-second, settle=ease(2.08,3.26,t);
  const breath=Math.sin((t-.32)*2*Math.PI/3.3);
  const x=trajectory(t,[[0,0],[.98,-.076],[1.67,.076],[2.38,-.036],[3.18,-.012]]);
  const z=trajectory(t,[[0,-.71],[.58,-.705],[.97,-.593,.62],[1.4,-.319,.62],
    [1.77,-.115,.46],[2.10,.001,.19],[2.42,.028],[3.24,0]]);
  const hips=rotation(0,3.5+3*loading-13*first+12*second-3*settle, x*26);
  const legs=steps.map(step=>{
    const suffix='.'+step.side;
    const base=add(rest.hips,rotate(hips,sub(rest['thigh'+suffix],rest.hips)));
    const upper=sub(rest['shin'+suffix],rest['thigh'+suffix]);
    const lower=sub(rest['foot'+suffix],rest['shin'+suffix]);
    return {suffix,base,upper,lower,reach:length(upper)+length(lower),foot:footTarget(t,step)};
  });

  // Soften double support and keep a small knee bend even at full stride.
  let y=-.016-.017*pulse(t,.45,.77,.77,1.09)-.029*pulse(t,1.09,1.42,1.42,1.77)
    -.022*pulse(t,1.77,2.12,2.12,2.55)+.005*settle+.0016*breath;
  for(const {foot,base,reach} of legs){
    const [dx,dy,dz]=sub(foot.ankle,add(base,[x,0,z]));
    const cap=dy+Math.sqrt((reach-.004)**2-dx*dx-dz*dz);
    y=(y+cap-Math.hypot(y-cap,.005))/2;
  }
  const travel=[x,y,z],joints={hips};
  for(const leg of legs)solveLeg(joints,leg,travel,hips);

  // Counter-swing, delayed gaze, small nod, then a raised right fist.
  const walk=pulse(t,.35,.92,2.06,2.72);
  const swing=walk*(1-2*turn);
  const raise=ease(2.74,3.75,t)-.08*ease(5.60,6,t);
  const curl=ease(2.90,3.69,t)-.06*ease(5.67,6,t);
  const nod=pulse(t,3.32,3.65,3.68,4.09);
  const look=pulse(t,.22,.94,1.44,2.25)-.62*pulse(t,2.45,3.24,3.48,4.16);
  joints.spine=rotation(4.6*walk-.65*breath,-6*swing-2*raise,-x*38-1.4*raise);
  joints.chest=rotation(-1.25*breath,-7*swing+1.7*look,1.2*raise);
  joints.neck=rotation(1.8*nod-2*walk,4.5*look,0);
  joints.head=rotation(-3*raise+8*nod+2*walk,13*look+4*swing-2,1.7*look);
  joints['clavicle.R']=rotation(0,2*swing,-6*raise);
  joints['upperArm.R']=rotation(17*swing-35*raise,5*raise,-11*raise-3*walk);
  joints['forearm.R']=rotation(-18*walk-82*raise,16*raise,24*raise);
  joints['hand.R']=rotation(-5*raise,16*raise,-9*raise);
  joints['upperArm.L']=rotation(-17*swing+7*raise,0,3*raise+3*walk);
  joints['forearm.L']=rotation(-19*walk-11*raise);
  for(const name of ['thumb','index','middle','ring','pinky']){
    const thumb=name==='thumb';
    joints[name+'.R']=rotation(0,0,(thumb?14:39)*curl+6*walk);
    joints[name+'Tip.R']=rotation(0,0,(thumb?9:41)*curl+7*walk);
    joints[name+'.L']=rotation(0,0,-(thumb?3:10)*walk);
    joints[name+'Tip.L']=rotation(0,0,-9*walk);
  }
  return {travel,joints};
}

export function entrance(bones){
  const rest=Object.fromEntries(bones.map(b=>[b.name,b.position]));
  const times=Array.from({length:DURATION*60+1},(_,i)=>i/60);
  const samples=times.map(t=>sample(t,rest));
  const tracks=[{bone:0,translation:samples.flatMap(p=>p.travel)}];
  bones.forEach(({name},bone)=>{
    if(samples[0].joints[name])tracks.push({bone,rotation:samples.flatMap(p=>p.joints[name])});
  });
  return {name:'03_Entrance_and_salute',times,tracks};
}
