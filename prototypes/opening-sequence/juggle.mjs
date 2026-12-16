// Studio XI keep-ups. Match the rolling receive at 9.05 s and the sole trap
// at 13.23 s. Times here are scene seconds (three seconds ahead of the file).
import { rotation } from '../opening-stage3/rig.mjs';
import { ease, mix } from '../opening-stage2/camera.mjs';

const radius=.11, gravity=9.81;
const pulse=(t,a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));

// time, ball centre, spin and lateral spin. Velocities can change at a touch,
// never at the apex. Alternating insteps move the ball across the body.
const arcs=[
  [9.44,-.22,radius,-.284,.166/radius,.06/radius],
  [10.12,.19,.38,.178,-2.48,-1.95],
  [10.88,-.19,.46,.369,-4.11,1.15],
  [11.52,.205,.355,.502,-1.25,-1.40],
  [12.36,-.24,.43,.62,2.45,.71],
  [12.94,-.245,radius,.29,6.45,.085/radius]
];

function flight(t,curve){
  if(t<9.44){
    const x=curve(t,[[9.05,-.173678,-.131],[9.44,-.22,-.07]]);
    const z=curve(t,[[9.05,-.417891,.586],[9.44,-.284,.046]]);
    return {ball:[x,radius,z],spin:(z+.45)/radius,sideSpin:-(x+.16)/radius};
  }
  for(let i=1;i<arcs.length;i++){
    const a=arcs[i-1],b=arcs[i];
    if(t>b[0])continue;
    const dt=t-a[0],k=dt/(b[0]-a[0]),at=j=>mix(a[j],b[j],k);
    return {ball:[at(1),at(2)+.5*gravity*dt*(b[0]-t),at(3)],spin:at(4),sideSpin:at(5)};
  }
  const bounce=Math.max(0,.5*gravity*(t-12.94)*(13.066-t));
  return {ball:[-.245,radius+bounce,.29],
    spin:curve(t,[[12.94,6.45,3.1],[13.16,.74/radius]]),sideSpin:.085/radius};
}

// Ankle position and dorsiflexion followed by optional velocities. Rests
// are explicit world-space anchors. The tap keys place the ball tangent
// to the raised toe box of both versions of the boot.
const left=[
  [9.79,.19,.092,-.83,0],
  [9.95,.234,.185,-.466,9,-.19,.38,3.55],
  [10.12,.166,.2676,.013,-15,-.30,1.16,.95,-78],
  [10.218,.146,.338,.082,-20],
  [10.41,.18,.092,-.21,0],
  [11.18,.18,.092,-.21,0],
  [11.35,.274,.141,.016,7,0,.4,2.42],
  [11.52,.181,.2344,.337,-18,-.28,1.35,.86,-66],
  [11.63,.152,.328,.411,-24],
  [11.89,.17,.092,.02,0]
];
const right=[
  [9.05,-.155678,.3101,-.502891,0,-.131,0,.586],
  [9.156,-.192,.364,-.593,-6,-.32,-.14,-1.53],
  [9.288,-.222,.205,-.735,7,0,-1.43],
  [9.38,-.208,.109,-.66,5,.24,0,1.35],
  [9.44,-.193,.116,-.55365,4,.26,.48,1.20,-108],
  [9.588,-.15,.236,-.451,-19],
  [9.77,-.18,.092,-.475,0],
  [10.47,-.18,.092,-.475,0],
  [10.7,-.238,.197,-.107,1,.18,.92,2.23],
  [10.88,-.166,.33355,.204,-20,.21,1.14,.48,-72],
  [10.961,-.145,.381,.227,-23],
  [11.14,-.174,.092,-.06,0],
  [11.99,-.174,.092,-.06,0],
  [12.17,-.292,.154,.152,6,0,.54,2.3],
  [12.36,-.216,.331,.455,-10,.32,1.01,.67,-98],
  [12.486,-.274,.396,.447,-21],
  [12.805,-.477,.319,.129,3,0,.35,-.19],
  [13.014,-.348,.462,.18,-8,.97,0,.31],
  [13.16,-.227,.3101,.205,0]
];

function target(t,keys,curve){
  const val=k=>curve(t,keys.map(row=>[row[0],row[k],row[k+4]]));
  const isLeft=keys===left;
  const flare=isLeft?
    pulse(t,9.8,10.0,10.26,10.44)+pulse(t,11.19,11.36,11.72,11.97):
    2*pulse(t,9.05,9.42,9.67,9.9)+pulse(t,10.45,10.7,11.03,11.24)+2*pulse(t,11.99,12.16,12.95,13.23);
  const pole=[(isLeft?.16:-.20)+(isLeft?.71:-.71)*flare,0,1];
  return {ankle:[val(1),val(2),val(3)],q:rotation(val(4)),pole};
}

export function juggle(t,breath,curve){
  if(t<=9.05||t>=13.23)return null;
  const state=flight(t,curve);
  const x=curve(t,[[9.05,.058109684,-.193597],[9.47,.106],[10.11,-.113],
    [10.86,.108],[11.49,-.105],[12.36,.104],[12.81,.081],[13.23,.07540758,.002858]]);
  const z=curve(t,[[9.05,-.66350366,.23301],[9.44,-.605,.18],[10.1,-.405,.33],
    [10.87,-.204,.247],[11.54,-.066,.12],[12.38,.023],[13.23,.02509634,.003662]]);
  const yaw=curve(t,[[9.05,7.980428,-12.01639],[9.48,11],[10.13,-12],
    [10.93,13],[11.56,-12],[12.4,11],[13.23,-1.3708,-14.43554]]);
  const weight=pulse(t,9.05,9.41,13.01,13.23);
  const contact=arcs.slice(0,-1).reduce((v,[u])=>v+Math.exp(-(((t-u+.093)/.125)**2)),0);
  // Cushion the two longer support transfers before the IK reach limit.
  const settle=.046*pulse(t,9.53,9.79,9.82,10.07)+.014*pulse(t,10.92,11.11,11.18,11.42);
  const y=-.018+.003*breath-.047*(1-ease(9.19,9.81,t))-weight*(.012+.037*contact)-settle;
  const hips=rotation(0,yaw,x*32);
  const swing=yaw/12,lag=flight(Math.max(9.05,t-.064),curve).ball;
  const track=30-18*lag[1];
  const look=51*(lag[0]-x);
  const joints={
    spine:rotation(6.1+contact*3-breath,-.68*yaw,-3.5*swing),
    chest:rotation(1-1.4*breath,-.51*yaw,1.5*swing),
    neck:rotation(.35*track,.35*look),head:rotation(.65*track,.65*look,1.7*breath)
  };
  for(const sign of [1,-1]){
    const side=sign>0?'.L':'.R';
    joints['clavicle'+side]=rotation(0,2*swing,sign*2);
    // Clear the raised thigh as the right boot circles back over the ball.
    const clearance=sign<0?18*pulse(t,12.72,12.93,13.04,13.23):0;
    joints['upperArm'+side]=rotation(-sign*21*swing-4,0,sign*(22+sign*10*swing+contact*4+clearance));
    joints['forearm'+side]=rotation(-27-9*sign*swing-5*contact);
    joints['hand'+side]=rotation(-4,0,sign*(3+3*contact));
  }
  return {...state,x,y,z,hips,targets:[target(t,left,curve),target(t,right,curve)],weight,joints};
}
