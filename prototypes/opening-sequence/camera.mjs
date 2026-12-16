// All times below use the display clock of the first green passage in E.
// The lens and 3-D path are original solutions to sparse 2-D observations.
export const START=3.0, END=22, W=894, H=398, R=.11;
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
const crestKeys=[
 [12.063,462,139,355,16.17,15.4,5.35],[12.09686,452.60,166.29,352.78,13.633,15.75,4.55],
 [12.141,446,192,351,11.2,16.2,3.6],
 [12.214,440,236,348,7.12,17,2.8],[12.317,440,280,346,2.87,18,1.7],
 [12.421,441,292,345,1.88,18.8,1.34],[12.722,443,296,340,.49,21,.95],
 [13.336,443,297,334,.5,25,.75],[13.965,443,297,333,.56,27,.7]
];
const followKeys=[
 // seconds, ball centre on film, scale (px/m), azimuth, elevation, roll, distance
 [8.66,436,403,763,139,13,2,1.22],[8.876,422,354,648,144,19,4,1.2],
 [9.266,377,271,525,152,9,-9,1.33],[9.61,457,230,578,120,13,-13,1.32],
 [10.13,515,242,676,80,11,-9,1.24],[10.64,432,259,572,116,9,-5,1.04],
 [11.275,415,309,332,162,-3,1,.68],[11.44,402,326,337,165,-2,2,.69]
];
const closeKeys=[
 [13.99,457,315,612,-27,5,-12,1.36],[14.22,415,260,548,-32,4,-9,1.53],
 [14.47,407,100,382,-31,18,-7,2.25],[14.641,345,98,322,1,-27,-3,2.62],
 [14.86,392,38,355,-4,-23,-2,2.19],[15.09,452,72,334,-6,-27,8,2.02],
 [15.267,469,190,333,-11,-28,6,1.95],[15.489,455,109,397,-26,-16,3,1.76],
 [15.71,467,82,452,-28,-16,-1,1.74],[15.877,470,83,477,-24,-9,-6,1.69],
 [16.068,496,159,422,-18,32,-9,1.49],[16.31,456,249,512,-10,19,-6,1.45],
 [16.596,419,287,526,2,20,2,1.5],[16.629,400,297,527,4,16,1,1.53],
 [17.09,358,361,489,11,20,2,1.93],[17.28,375,423,470,11,11,0,1.93]
];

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
function wide(s){
  const [x,y,span,tilt,d,height]=sample(crestKeys,s);
  const target=[0,3.25,8],eye=[0,height,8-d];
  return {eye,target,x,y,f:span*Math.hypot(d,height-3.25)/15.6,roll:tilt};
}

// Entrance uses its own pre-roll ahead of E. The optical axis follows only
// the forward movement, leaving the visible weight transfer in the image.
const entryKeys=[
 // time, height of aim, track angle, height of lens, distance, px/m, composition and bank
 [3,.84,199,.40,3.66,169,304,207,-2.2],
 [3.7,.87,206,.51,3.39,178,319,204,-1],
 [4.43,.78,218,.41,3.22,198,330,183,.6],
 [5.08,.52,219,.19,2.21,270,284,192,-2.7],
 [5.65,.34,213,.105,1.45,412,226,218,-4.1],
 [6.36,.31,208,.087,1.28,491,244,226,-2],
 [6.89,.35,204,.073,1.32,524,269,247,-.8]
];
export function entrance(s,z){
  const [aim,az,h,d,scale,x,y,bank]=sample(entryKeys,s);
  return orbit([0,aim,z],az,Math.asin((h-aim)/d)/rad,d,scale,x,y,bank);
}

export function lens(s,ball,head,front=s>=14.08,rootZ){
  if(s<6.89)return entrance(s,rootZ??(-5.087+(s-3)*.6/.62));
  if(s<8.66){
    const [x,y,diam]=sample(ballKeys,s),f=733;
    const d=R*Math.hypot(1,2*f/diam);
    return {target:[0,0,0],eye:[0,0,d],f,x,y,roll:0,studio:true};
  }
  if(s<11.44){
    const [x,y,scale,az,el,tilt,d]=sample(followKeys,s);
    return orbit(ball,az,el,d,scale,x,y,tilt);
  }
  if(!front){
    if(s>=12.063)return wide(s);
    const u=ease(11.670653,12.063,s),v=ease(11.44,11.670653,s);
    const overhead=orbit(ball,106+17*v+49*u,63+12*v-35*u,1.79+1.25*v+2*u,
      485-184*v-120*u,302-37*v+170*u,324-67*v+35*u,64-12*v-30*u);
    return blend(overhead,wide(12.063),u*u);
  }
  const [x,y,scale,az,el,tilt,d]=sample(closeKeys,s);
  const chase=orbit(ball,az,el,d,scale,x,y,tilt);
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
