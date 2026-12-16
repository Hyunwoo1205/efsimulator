import { walk } from './walk.mjs';
import { juggle } from './juggle.mjs';
// Original Studio XI choreography, sampled on the display timeline (seconds).
// Coordinates in metres, +Y up, +Z towards the arch. Athlete's right is -X.
import { pose } from '../opening-stage3/player.mjs';
import { rotation } from '../opening-stage3/rig.mjs';
import { ease, mix } from '../opening-stage2/camera.mjs';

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

const radius=.11;
const restPoses=new WeakMap();
function restPose(model){
  if(!restPoses.has(model)){
    const {points}=pose(model);
    restPoses.set(model,Object.fromEntries(model.bones.map((b,i)=>[b.name,points[i]])));
  }
  return restPoses.get(model);
}

// Cubic Hermite channel [time, value, optional velocity]. A held key has
// zero velocity. Planted soles stay in world space as the pelvis moves.
function curve(t,knots) {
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

// A rolling receive, toe lift, volley, shoulder rebound, then a damped
// landing. Flight parameters use physical seconds, retimed for the shot.
const liftOff=[-.235,.11,.338],volley=[-.65,1.382,.625];
const shoulder=[-.165,1.5816,.07],landing=[-.30,.11,.42];
function arc(a,b,u,duration){
  const ball=a.map((x,i)=>mix(x,b[i],u));
  ball[1]+=4.905*duration*duration*u*(1-u);
  return ball;
}
function football(t){
  if(t<=13.94){
    const x=curve(t,[[8.1,-.06],[8.66,-.111,-.23],[8.89,-.16,-.12],
      [9.05,-.173678,-.131],[9.23,-.19],[10.48,-.14],[11.56,-.135],
      [12.36,-.245],[13.23,-.245],[13.94,liftOff[0]]]);
    const z=curve(t,[[8.1,.37],[8.66,-.244,-1.24],[8.89,-.47,-.18],
      [9.05,-.417891,.586],[9.23,-.305,.58],[10.32,.07,.25],
      [10.65,.139,.19],[11.28,.37,.18],[11.62,.4],[12.36,.29],
      [13.23,.29],[13.45,.382,-.08],[13.94,liftOff[2],-.1]]);
    return {ball:[x,radius,z],spin:(z+.45)/radius,sideSpin:-(x+.16)/radius};
  }
  const roll=(liftOff[2]+.45)/radius;
  const lateral=-(liftOff[0]+.16)/radius;
  if(t<14.64){
    const u=(t-13.94)/.7;
    return {ball:arc(liftOff,volley,u,.81),spin:roll-4.2*u,sideSpin:lateral+1.43*u};
  }
  if(t<15.267){
    const u=(t-14.64)/.627;
    return {ball:arc(volley,shoulder,u,.55),spin:roll-4.2-2.45*u,sideSpin:lateral+1.43-.81*u};
  }
  const u=curve(t,[[15.267,0,.9],[15.877,.588,.9],[16.12,.81,.56],[16.46,1,.59]]);
  const ball=arc(shoulder,landing,u,.89);
  ball[2]=curve(t,[[15.267,shoulder[2],.91],[15.87,.52],[16.46,.42]]);
  // Reduced rebound, then rolling resistance as the sole traps the ball.
  const rebound=Math.max(0,t-16.46);
  // Carry the lateral velocity through the first bounce. Bleed it off
  // over the last centimetre instead of freezing X before the foot arrives.
  const drift=curve(t,[[16.46,0,.59],[16.63,.05]])-.05*ease(16.12,16.46,t);
  ball[0]+=(landing[0]-shoulder[0])*drift;
  ball[1]+=Math.max(0,4.905*rebound*(.130-rebound));
  const spin=roll-6.65+3.48*u+curve(t,[[16.46,0,2.05],[16.63,.174]]);
  return {ball,spin,sideSpin:lateral+.62-1.24*(u+drift)};
}

function feet(t,ball){
  const channel=knots=>curve(t,knots);
  const roll=t>=8.89&&t<=9.05;
  const pin=t>=11.62&&t<=13.23;
  const control=roll||pin||t>=16.63;
  const x=channel([[8.49,-.205],[8.72,-.305],[8.89,-.142,-.12],[9.05,-.155678,-.131],[9.266,-.292],[9.55,-.208],
    [10.10,-.208],[10.64,-.109],[11.42,-.109],[11.62,-.117],
    [13.23,-.227],[13.78,-.224],[13.94,-.208,-.12],[14.19,-.325],
    [14.41,-.364,-.49],[14.64,-.585,-.19],[14.70,-.58],[15.38,-.22],
    [15.66,-.22],[16.10,-.527],[16.3,-.556],[16.46,-.398,1.72],[16.59,-.282],[16.63,-.282]]);
  const y=channel([[8.49,.092],[8.73,.388],[8.89,.3101],[9.05,.3101],
    [9.127,.335],[9.266,.147,-.35],[9.55,.092],[10.10,.092],[10.36,.155],[10.68,.114],[10.914,.092],
    [11.42,.092],[11.55,.357],[11.62,.3101],[13.23,.3101],[13.46,.38],
    [13.78,.092],[13.90,.111],[13.94,.116,.48],[14.21,.568],[14.39,.523],
    [14.47,.724,3.83],[14.64,1.2537,1.14],[14.70,1.27],[15.38,.092],
    [15.66,.092],[16.11,.56],[16.35,.57],[16.51,.552,-.78],[16.591,.383,-3.65],[16.63,.3101]]);
  const z=channel([[8.49,-.782],[8.69,-.74,.57],[8.89,-.555,-.18],[9.05,-.502891,.586],
    [9.237,-.573],[9.55,-.516],[10.1,-.516],[10.64,-.1904,.44],[10.914,-.0654],[11.42,-.0654],
    [11.53,.159,2.14],[11.62,.315],[13.23,.205],[13.58,-.045],[13.78,-.045],
    [13.94,.06835,1.20],[14.21,.123],[14.39,.138],[14.47,.218,2.14],
    [14.64,.535,.36],[14.70,.534],[15.38,.076],[15.66,.076],[16.13,.197],[16.3,.19],
    [16.48,.306,.39],[16.63,.335]]);
  const pitch=channel([[8.50,0],[8.73,-14],[8.89,0],[9.05,0],[9.162,-6],[9.55,0],
    [10.10,0],[10.36,9],[10.7,-6],[10.914,0],[11.42,0],[11.54,-13],[11.62,0],
    [13.23,0],[13.58,9],[13.78,0],[13.88,4.7],[13.94,4,-108],[14.19,-25],[14.39,21],
    [14.64,-22],[14.81,-15],[15.2,8],[15.38,0],[15.66,0],[16.09,13],[16.29,11],[16.515,13],[16.63,4,-180],[16.674,0]]);
  const yaw=channel([[13.94,0],[14.6,-40],[14.80,-38],[15.38,0],[15.87,0],[16.43,10],[16.63,0]]);
  const ankle=control?[ball[0]+.018,.3101,ball[2]-.085]:[x,y,z];
  if(t>16.5&&t<16.674){
    // Roll the forefoot onto the ball before the heel settles. In sole
    // space the nearest stud is 15 mm off centre and 14 mm aft at rest.
    const arcLength=radius*pitch*Math.PI/180;
    const height=z=>Math.sqrt(radius**2-.015**2-z*z);
    const dy=height(.014+arcLength)-height(.014);
    const offset=rotate(rotation(pitch),[0,.2001+dy,-.085-arcLength]);
    const weight=ease(16.5,16.60,t);
    ankle[1]+=weight*(offset[1]-.2001);
    ankle[2]+=weight*(offset[2]+.085);
  }
  const right={ankle,q:rotation(pitch,yaw)};
  const step1=ease(9.55,10.1,t),step2=ease(10.914,11.42,t);
  const swing=Math.sin(step1*Math.PI)+Math.sin(step2*Math.PI);
  const left={ankle:[.19+.043*swing-.02*step2,.092+.129*swing,-.83+.553*step1+.297*step2],
    q:rotation(11*Math.sin(2*Math.PI*(step1+step2))*swing)};
  return [left,right];
}

// Same two-link reach constraint as the entrance. The bend plane rotates
// up through the volley so the knee cannot flip as the leg goes horizontal.
function solve(upper,lower,axis,pole){
  const d=length(axis),n=unit(axis);
  const a=(length(upper)**2-length(lower)**2+d*d)/(2*d);
  const forward=unit(sub(pole,scale(n,dot(n,pole))));
  const bend=add(scale(n,a),scale(forward,Math.sqrt(Math.max(0,length(upper)**2-a*a))));
  return [align(upper,bend),align(lower,sub(axis,bend))];
}

function lowerBody(t,rest,ball,breath,joints,gait){
  const x=gait?.x??curve(t,[[8.1,0],[8.88,.076],[9.7,-.085],[10.33,.084],[11.19,-.05],
    [11.84,.071],[13.61,.076],[14.55,.046],[15.42,.03],[16.29,.097],[17.33,.057],[18.64,.068],[20.24,.056],[21.6,.063]]);
  const z=gait?.z??curve(t,[[8.13,-.74],[8.96,-.682,.177],[9.65,-.445,.45],
    [10.38,-.223,.27],[11.28,-.044,.17],[11.68,.019],[13.68,.026],
    [14.58,.081],[15.32,.028],[16.19,.049],[17.29,.03],[18.61,.04],[20.42,.023],[21.48,.032]]);
  const turn=pulse(t,13.78,14.58,14.89,15.8);
  const hips=joints.hips=gait?.hips??rotation(0,curve(t,[[8.15,-6],[8.89,9],[9.93,-7],
    [10.95,10],[11.6,4],[12.5,6],[13.84,-7],[14.58,-27],[15.58,2],[17.25,8],[18.76,10],[20.31,6],[21.74,8]]),x*32+7*turn);
  const legs=(gait?.targets??feet(t,ball)).map((foot,i)=>{
    const side=i?'.R':'.L';
    const base=add(rest.hips,rotate(hips,sub(rest['thigh'+side],rest.hips)));
    const upper=sub(rest['shin'+side],rest['thigh'+side]);
    const lower=sub(rest['foot'+side],rest['shin'+side]);
    return {side,base,upper,lower,reach:length(upper)+length(lower),foot};
  });
  let y=-.018+.003*breath-.047*pulse(t,8.1,8.73,9.19,9.81)
    -.068*pulse(t,13.31,13.78,13.84,14.38)-.047*pulse(t,14.9,15.42,15.61,16.16)
    -.043*pulse(t,16.36,16.7,16.73,17.41);
  if(gait)y=gait.y;
  for(const {foot,base,reach} of legs){
    const [dx,dy,dz]=sub(foot.ankle,add(base,[x,0,z]));
    const cap=dy+Math.sqrt((reach-.006)**2-dx*dx-dz*dz);
    y=(y+cap-Math.hypot(y-cap,.005))/2;
  }
  const travel=[x,y,z];
  for(const {side,foot,base,upper,lower} of legs){
    const right=side==='.R';
    const pole=foot.pole??(right?[-.20-.42*turn-1.35*pulse(t,13.43,13.89,14.06,14.53)-1.35*pulse(t,15.72,16.05,16.31,16.72),1.31*turn+.48*pulse(t,14.1,14.43,14.48,14.6),1]:[.16,0,1]);
    const [thigh,shin]=solve(upper,lower,sub(foot.ankle,add(base,travel)),pole);
    joints['thigh'+side]=mul(inverse(hips),thigh);
    joints['shin'+side]=mul(inverse(thigh),shin);
    joints['foot'+side]=mul(inverse(shin),foot.q);
  }
  return travel;
}

function upperBody(t,rest,breath,joints){
  const dribble=pulse(t,7.9,8.71,11.67,12.41);
  const swing=dribble*Math.cos((t-8.88)*4.45);
  const gather=pulse(t,12.77,13.73,13.85,14.35);
  const kick=pulse(t,13.84,14.56,14.76,15.71);
  const catchBall=pulse(t,15.81,16.43,16.63,17.29);
  const balance=pulse(t,15.32,15.886,16.074,16.435);
  const poseWeight=ease(16.35,17.26,t);
  const ready=pulse(t,13.84,14.53,14.72,15.20);
  const recoil=pulse(t,15.267,15.443,15.494,15.81);
  const exhale=pulse(t,17.02,17.58,17.81,18.49);
  const shift=curve(t,[[17.32,0],[18.63,1],[20.38,-.75],[21.56,.14]]);
  // Keep the chin down through the sole trap, then settle into the pose
  // with a short upward look and a second, smaller refocus on the lens.
  const tracking=curve(t,[[6.81,0],[8.68,34],[11.62,19],[12.48,32],[13.86,26],
    [14.40,2],[14.67,8],[15.12,-23,-18],[15.31,-20],[15.58,-28],
    [15.84,-12,107],[16.46,36],[16.72,33],[17.61,-5],[18.2,6],[18.49,5],
    [19.42,-1],[20.25,3],[21.53,-2],[22,1]]);
  const look=curve(t,[[6.9,1],[8.82,-18],[11.76,-3],[12.52,-26],[13.86,-17],[14.53,-30],
    [14.81,-28],[15.22,-20],[15.54,-16],[16.52,-24],[17.69,-11],[18.64,5],
    [19.34,4],[20.19,-8],[21.26,-2],[22,7]]);
  joints.spine=rotation(8*dribble+14*gather-15*kick+9*catchBall-2*poseWeight-breath+1.8*recoil+1.3*exhale,
    -7*swing+14*kick-3*poseWeight-2.8*shift,-5*dribble-12*kick-6*catchBall-3*poseWeight+.82*shift);
  joints.chest=rotation(-1.4*breath+5*gather-9*kick+2.7*recoil,-5*swing+12*kick-4*poseWeight-3*ready+2*recoil,
    -2*kick-2*recoil-.75*exhale);
  joints.neck=rotation(.35*tracking+8*kick,.35*look);
  joints.head=rotation(.65*tracking+10*kick,.65*look,1.7*breath-3*kick+2*shift+3*recoil);
  for(const s of [1,-1]){
    const side=s>0?'.L':'.R';
    // Fold the counterbalancing arm in as the striking leg starts to fall.
    const recover=s>0?pulse(t,14.758,15.064,15.098,15.304):0;
    const spread=(s>0?78:10)*kick+11*dribble+21*gather+39*catchBall+balance*(s>0?9:18)-22*recover;
    const shoulder=rotation(0,3*swing,s*(7*kick+(s<0?12*pulse(t,15.09,15.267,15.32,15.56):0)));
    joints['clavicle'+side]=shoulder;
    const load=s>0?2.8:4;
    const arm=rotation(-16*s*swing-13*gather+(s>0?14:43)*kick-11*catchBall-(s>0?24:21)*balance+load*ready,
      -4*ready,s*(spread+1.5*breath+3*recoil));
    const follow=s>0?pulse(t,14.761,15.16,15.30,15.66):0;
    const elbow=rotation(-12-14*dribble-8*catchBall-14*kick-(s>0?68:48)*balance-55*follow-(s>0?9:0)*ready,
      -28*balance-40*follow,s*4*kick);
    const wrist=rotation(-3-8*ready+6*balance,7*ready-5*balance,s*(4*kick+7*recoil));
    // The two arms do not arrive on the hip at precisely the same instant.
    const restWeight=s>0?ease(16.42,17.224,t):ease(16.44,17.29,t);
    const upper=sub(rest['forearm'+side],rest['upperArm'+side]);
    const lower=sub(rest['hand'+side],rest['forearm'+side]);
    // Clear the raised shorts on approach. Match the two wrist targets
    // separately to the turned waist and follow its lateral drift.
    const arc=s<0?pulse(t,16.6,16.95,17.02,17.29):0;
    const target=sub([s*((s>0?.199:.202)-.003*shift+.052*arc),
      1.095+s*.006+.002*breath,(s>0?.056:.061)-.003*shift+.026*arc],rest['upperArm'+side]);
    // Draw each elbow behind the ribs while keeping the forearm clear
    // of the waist. The wrist still reaches the same point on the hip.
    const [a,b]=solve(upper,lower,target,[s,0,-.96]);
    const blend=(from,to)=>unit(add(scale(from,1-restWeight),scale(to,restWeight*(dot(from,to)<0?-1:1))));
    joints['upperArm'+side]=blend(arm,a);
    joints['forearm'+side]=blend(elbow,mul(inverse(a),b));
    joints['hand'+side]=blend(wrist,mul(inverse(b),rotation(-28,-4*s,-s*(21+shift))));
    // Fingers uncurl progressively as the wrist opens. The ulnar side
    // retains more flex than the index finger, even at the final hold.
    for(const [i,digit] of ['thumb','index','middle','ring','pinky'].entries()){
      const tension=.5+.5*Math.cos((t-.028*i+.24*s)*4.46);
      const bend=[5,9,13,17,21][i]*(1+.34*tension-.58*kick-.77*restWeight);
      const fan=[9,4.5,1.5,-1.5,-5][i]*restWeight;
      joints[digit+side]=rotation(-fan,0,-s*bend);
      joints[digit+'Tip'+side]=rotation(0,0,-s*bend*.68);
    }
  }
}

// A pair of equal keys feeds the existing GLB skinning path, leaving the
// model's authored clips untouched. No integration or previous frame needed.
export function perform(model,s){
  const rest=restPose(model);
  const breath=Math.sin((s-5.23)*2*Math.PI/3.25),joints={};
  const freestyle=juggle(s,breath,curve);
  const {ball,spin,sideSpin}=freestyle??football(s);
  const gait=s<8.1?walk(s,breath):freestyle;
  const travel=lowerBody(s,rest,ball,breath,joints,gait);
  upperBody(s,rest,breath,joints);
  if(gait){
    for(const [key,q] of Object.entries(gait.joints)){
      const from=joints[key]??[0,0,0,1];
      joints[key]=unit(from.map((v,i)=>mix(v,q[i],gait.weight)));
    }
  }
  const tracks=[{id:0,path:'translation',keys:[...travel,...travel]}];
  model.bones.forEach(({name},id)=>{
    const q=joints[name];
    if(q)tracks.push({id,path:'rotation',keys:Float64Array.from([...q,...q])});
  });
  const frame=pose({...model,clips:[{times:[0,1],duration:1,tracks}]},0);
  return {frame,ball,spin,sideSpin};
}
