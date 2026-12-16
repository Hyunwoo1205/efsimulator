// All times below use the display clock of the first green passage in E.
// The lens and 3-D path are original solutions to sparse 2-D observations.
export const WIDE_AT=12.72, START=3.0, END=22, W=894, H=398, R=.11;
export const mix=(a,b,u)=>a+(b-a)*u;
export const clamp=x=>Math.max(0,Math.min(1,x));
export function ease(a,b,s){const x=clamp((s-a)/(b-a));return x*x*(3-2*x);}
const rad=Math.PI/180;

// Monotone Hermite segments avoid overshoot at holds and direction changes.
export function sample(rows,s){
  if(s<=rows[0][0])return rows[0].slice(1);
  const i=rows.findIndex(r=>r[0]>=s);
  if(i<0)return rows.at(-1).slice(1);
  const left=rows[i-1],right=rows[i],span=right[0]-left[0],u=(s-left[0])/span;
  return left.slice(1).map((a,k)=>{
    const j=k+1,b=right[j],slope=(b-a)/span;
    const tangent=(p,q)=>{
      if(!p||!q)return 0;
      const m=(q[j]-p[j])/(q[0]-p[0]);
      return m*slope>0?2*m*slope/(m+slope):0;
    };
    return mix(a,b,u*u*(3-2*u))+span*u*(1-u)*((1-u)*tangent(rows[i-2],left)-u*tangent(right,rows[i+1]));
  });
}
const ballKeys=[
 [6.89,621,80,157],[6.903,621.9,84.9,158.1],[7.001,625.2,108.1,167.6],
 [7.095,630.6,129.5,190.7],[7.192,619.8,122,205.9],[7.299,584.5,100.7,235.7],
 [7.401,553.7,92.7,259],[7.504,450.7,143.2,312.9],[7.594,434,177.9,316.5],
 [7.772,435.1,176.2,315.5],[8.083,438.7,174.9,314.1],[8.377,441.8,169.8,312.1],
 [8.572,447.8,166.8,308.9],[8.66,448,167,309]
];
// Let each lift cross the image freely while tracking the player.
const track=[
 // time, aim XYZ, distance, px/m, azimuth, lens height, film X/Y, bank
 [8.66,[0,.26,-.46],1.61,505,-56,.135,432,201,-4],
 [9.15,[0,.34,-.43],1.91,410,-48,.19,434,192,-3],
 [9.44,[0,.43,-.38],2.13,350,-42,.25,440,190,-2],
 [9.82,[0,.57,-.24],2.52,282,-34,.36,445,188,-1],
 [10.12,[0,.64,-.13],2.86,248,-24,.48,449,185,0],
 [10.50,[0,.88,-.02],3.56,197,-12,.59,456,196,1],
 [10.88,[0,.91,.08],3.82,188,1,.65,460,193,2],
 [11.52,[0,.93,.21],4.11,176,16,.72,461,199,2.5],
 [12.00,[0,.93,.30],4.26,172,19,.72,456,199,2],
 [12.36,[0,.91,.36],4.61,159,16,.70,450,195,1.7],
 [12.65,[0,.90,.39],5.68,110,10,.68,447,198,1.3],
 [12.94,[0,1.29,.36],7.80,60,4,.71,445,246,.9],
 [13.18,[0,1.91,.30],9.19,42.6,.8,.74,443,289,.6],
 // Frame the opposite gate at z=-8 from [0, .75, 9.6]. The crest pair
 // spans 334 pixels here, at the peak of a continuous frontal move.
 [13.336,[0,2.074,.28],9.414,40.43,0,.75,443,297,.5],
 [13.53,[0,1.94,.27],9.10,43,-1.2,.78,443,290,.2],
 [13.76,[0,1.52,.26],7.36,62,-6,.81,445,265,-.8],
 [13.94,[0,1.14,.28],5.57,99,-10,.87,446,239,-2.6],
 [14.10,[-.095,1.05,.36],3.89,173,-15,1.14,441,224,-4.8],
 [14.31,[-.416,1.55,.487],2.88,268,-22,2.56,425,156,-6.3]
];
// Aim at the volley with a smooth reversal. Coupling directly to the ball
// here would instantly reverse the camera's velocity on impact.
const aimKeys=track.map(([t,target])=>[t,...target]).concat([
 [14.47,-.549,1.665,.555],[14.64,-.65,1.382,.625],[14.86,-.48,1.79,.43]
]);
// One interpolated set of projection parameters across the entire move.
// time, film X/Y, px/m, azimuth, elevation, bank, distance
const actionKeys=track.map(([t,target,d,scale,az,h,x,y,bank])=>
  [t,x,y,scale,az,Math.asin((h-target[1])/d)/rad,bank,d]).concat([
 [14.47,407,100,303,-16,12,-6,2.65],[14.641,345,98,326,-3,-20,-3,2.57],
 [14.86,392,62,355,-4,-23,-2,2.19],[15.09,452,72,334,-6,-27,8,2.02],
 [15.267,469,190,333,-11,-28,6,1.95],[15.489,455,109,397,-26,-16,3,1.76],
 [15.71,467,82,452,-28,-16,-1,1.74],[15.877,470,83,477,-24,-9,-6,1.69],
 [16.068,496,159,422,-18,32,-9,1.49],[16.31,456,249,512,-10,19,-6,1.45],
 [16.596,419,287,526,2,20,2,1.5],[16.629,400,297,527,4,16,1,1.53],
 [17.09,358,361,489,11,20,2,1.93],[17.28,375,423,470,11,11,0,1.93]
]);

function orbit(target,az,el,dist,scale,x,y,roll=0){
  const a=az*rad,b=el*rad,h=dist*Math.cos(b);
  return {eye:[target[0]+h*Math.sin(a),target[1]+dist*Math.sin(b),target[2]+h*Math.cos(a)],
    target,f:dist*scale,x,y,roll};
}
function blend(a,b,u){
  const result={};
  for(const key of ['target','eye'])result[key]=a[key].map((v,i)=>mix(v,b[key][i],u));
  for(const key of ['f','x','y','roll'])result[key]=mix(a[key],b[key],u);
  return result;
}
// Entrance uses its own pre-roll ahead of E. The optical axis follows only
// the forward movement, leaving the visible weight transfer in the image.
const entryKeys=[
 // time, height of aim, track angle, height of lens, distance, px/m, composition and bank
 [3,.84,188,.40,3.66,169,391,207,-2.2],
 [3.7,.87,190,.51,3.39,178,397,204,-1],
 [4.43,.78,193,.41,3.22,198,395,183,.6],
 [5.08,.52,196,.19,2.21,270,350,192,-2.7],
 [5.65,.34,202,.105,1.45,412,303,218,-4.1],
 [6.36,.31,204,.087,1.28,491,277,226,-2],
 [6.89,.35,204,.073,1.32,524,269,247,-.8]
];
export function entrance(s,z){
  const [aim,az,h,d,scale,x,y,bank]=sample(entryKeys,s);
  return orbit([0,aim,z],az,Math.asin((h-aim)/d)/rad,d,scale,x,y,bank);
}

// Inspection follows translation only. Keep the full limb motion visible
// while the main camera cuts away for the isolated ball and card.
export function inspectionLens(view,frame){
  const [x,y,z]=frame.points[5];
  if(view==='face')return orbit([x,y+.014,z+.05],-14,1.5,1.56,785,W/2,H/2);
  if(view==='board')return orbit([0,3.66,-8],0,0,21,36,W/2,H/2);
  if(view==='chest')return orbit([0,1.293,frame.points[0][2]],0,1,3.6,365,W/2,H/2);
  if(view==='shirt')return orbit([0,1.293,frame.points[0][2]],180,1,3.6,365,W/2,H/2);
  if(view==='portrait'||view==='profile'){
    // Attach close-ups to the orientation of the head, even during a turn.
    const m=frame.skin[5],side=view==='profile';
    const aim=[0,4,8].map(i=>m[i+1]*1.704+m[i+2]*.022+m[i+3]);
    const d=side?0:2;
    const eye=aim.map((v,i)=>v+1.7*m[4*i+d]);
    return {eye,target:aim,f:1.7*1092,x:W/2,y:H/2,roll:0};
  }
  const az={front:0,side:-90,back:180}[view];
  if(az===undefined)return null;
  return orbit([0,.955,frame.points[0][2]+.12],az,1.4,5.8,168,W/2,H/2);
}

export function lens(s,ball,head,rootZ){
  if(s<6.89)return entrance(s,rootZ??(-5.087+(s-3)*.6/.62));
  if(s<8.66){
    const [x,y,diam]=sample(ballKeys,s),f=733;
    const d=R*Math.hypot(1,2*f/diam);
    return {target:[0,0,0],eye:[0,0,d],f,x,y,roll:0,studio:true};
  }
  const [x,y,scale,az,el,bank,d]=sample(actionKeys,s);
  const follow=ease(14.64,14.86,s);
  let target=follow===1?ball:sample(aimKeys,s);
  if(follow>0&&follow<1)target=target.map((v,i)=>mix(v,ball[i],follow));
  const chase=orbit(target,az,el,d,scale,x,y,bank);
  if(s<=17.09)return chase;
  const late=ease(21.46,22,s),shift=ease(17.71,21.46,s);
  const aim=[head[0],head[1]+.085,head[2]+.025];
  const finish=orbit(aim,-10+12*shift+21*late,-3-3*shift,2.62+.09*shift+.36*late,
    337+4*shift-26*late,563+5*shift+86*late,59+7*shift+23*late);
  return blend(chase,finish,ease(17.18,17.83,s));
}

// Card coordinates on the measured 894 × 398 crop. Its movement is independent
// of the orbit and especially of the late rightward shift of the player.
export function cardAt(s){
  const [x,w,roll]=sample([[17.711,-106,214,2.9],[17.728,93,212,2.6],
    [17.764,191,200,1.88],[17.802,256,196,1.04],[17.842254,276.5,195,.71],[17.868,290,194,.53],
    [18.847,301.5,195,.15],[19.47,305,196,.03],[20.289,307,194,0],[22,307,194,0]],s);
  return {x,y:187,w,h:w*340/240,roll,opacity:ease(17.711,17.737,s)};
}
