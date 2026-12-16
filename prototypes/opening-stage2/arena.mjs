import {clamp,ease,mix} from './camera.mjs';

const TAU=2*Math.PI;
function random(n) {
  let x = Math.imul(n ^ 0x6e2a3f4d, 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16),0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
function poly(g,points,fill) {
  g.beginPath();
  for(const p of points) g.lineTo(p[0],p[1]);
  g.closePath();g.fillStyle=fill;g.fill();
}
function line(g,a,b,color,width) {
  g.strokeStyle=color;g.lineWidth=width;
  g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();
}
function ramp(gr,stops){
  for(const [pos,col] of stops) gr.addColorStop(pos,col);
  return gr;
}
export function halo(g,x,y,radius,color,light=1,flatten=1) {
  if(radius<.5||light<=0) return;
  g.save();g.translate(x,y);g.scale(1,flatten);g.globalCompositeOperation='lighter';
  g.globalAlpha*=clamp(light);
  g.fillStyle=ramp(g.createRadialGradient(0,0,0,0,0,radius),[
    [0,color+'ff'],[.07,color+'a2'],[.22,color+'51'],[.5,color+'18'],[1,color+'00']]);
  g.fillRect(-radius,-radius,radius*2,radius*2);g.restore();
}

// Metric, procedural fallback only. The stands use rounded corners around
// the rectangular apron. The offset is measured outwards from the boards.
function rim(angle,offset=0) {
  const x=Math.sin(angle),z=Math.cos(angle);
  const scale=((x/(38+offset))**12+(z/(56.5+offset))**12)**(-1/12);
  return [x*scale,z*scale];
}

const overview=C=>C.view==='top'||C.view==='bowl'||C.view==='circle';
function stands(g,C) {
  const {w,h,t,shot,project:p}=C;
  const a0=Math.PI+shot.angle,step=TAU/80;
  const half=C.view==='top'?40:C.view==='bowl'?24:17;
  const a1=Math.round(a0/step)-half,a2=a1+2*half;
  function at(a,y,r) {
    const [x,z]=rim(a,r);
    return p(x,y,z);
  }
  const panel=(i,y,r)=>at(i*step,y,r);
  const on=C.cue?.band??(overview(C) ? .65 : ease(.03,1.65,t)), energy=ease(1.87,3.5,t);
  const band=(bottom,top,r0,r1,color)=>{
    const pts=[];
    for(let i=a1;i<=a2;i++)pts.push(panel(i,bottom,r0));
    for(let i=a2;i>=a1;i--)pts.push(panel(i,top,r1));
    poly(g,pts,color);
  };
  // From the high sideline view the near side is below the lens. Only
  // include its front rows, leaving the camera outside the roof geometry.
  if(C.view==='bowl'){
    for(let i=a2;i<a1+80;i++){
      const strip=(r,y,q,z,color)=>poly(g,[panel(i,y,r),panel(i+1,y,r),
        panel(i+1,z,q),panel(i,z,q)],color);
      strip(0,0,3,.7,'#122630');
      strip(0,0,0,1.04,'#27a29f');
      for(let j=0;j<14;j++){
        const r=3+.8*j,y=.7+.48*j;
        strip(r,y,r+.8,y+.48,j%2?'#173448':'#102337');
        line(g,panel(i,y,r),panel(i+1,y,r),'#37516c',h*.001);
      }
    }
  }
  // Three levels of seats. Each row is a ring; the lamps sit on the cantilever.
  band(-1,35,1,52,'#091629');
  for(let row=0;row<3;row++){
    const base=.7+row*11,rad=3+row*16;
    band(base,base+9.8,rad,rad+15.8,
      ramp(g.createLinearGradient(0,at(a0,base,rad)[1],0,at(a0,base+9.8,rad+15.8)[1]),
        [[0,'#0a1a29'],[1,'#102c40']]));
    for(let i=a1;i<a2;i++){
      const feet=panel(i,base,rad);
      if(feet[0]<-h*.25||feet[0]>w+h*.25||feet[1]<-h*.05)continue;
      const rail=panel(i,base+9.8,rad+15.8);
      line(g,feet,rail,'#1e3c4d',h*.0028);
      for(let j=0;j<10;j++){
        const fraction=(j+.52)/10;
        const y=base+9.6*fraction,r=rad+15.8*fraction;
        const a=panel(i+.045,y,r),b=panel(i+.945,y,r);
        if((a[1]<-3&&b[1]<-3)||Math.max(a[0],b[0])<0||Math.min(a[0],b[0])>w)continue;
        line(g,a,b,j%2?'#0c1d30':'#102739',Math.max(1,h*.009));
        for(let k=1;k<=14;k++) {
          const seed=398729*row+811*i+53*j+k, value=random(seed);
          if(value<.18) continue;
          const d=k/15, x=mix(a[0],b[0],d), yy=mix(a[1],b[1],d)-h*.003*random(seed+13);
          const size=Math.max(.6,h*(.001+.0022*value));
          g.fillStyle=value>.978&&(!C.cue||C.cue.points>0)?(random(seed+154)>.53?'#e5ffff':'#81f2ec'):value>.82?'#41637b':value>.39?'#22485d':'#0d2437';
          g.fillRect(x,yy,size*1.2,size);
        }
      }
    }
    band(base+9.7,base+11.01,rad+15,rad+15,'#07101f');
    band(base+9.8,base+9.95,rad+14.9,rad+14.9,row===0?'#137782':'#345064');
    if(row!==2){
      g.save();g.globalAlpha=on;
      for(let i=a1;i<a2;i++){
        const light=.5+.5*Math.sin(1.3*i+t*2.7);
        const l=panel(i+.03,base+10.72,rad+14.97),r=panel(i+.97,base+10.72,rad+14.97);
        line(g,l,r,C.cue?.palette.accent??(light>.74?'#8affd6':light>.37?'#1dcaba':'#207583'),h*(row?.003:.005));
      }g.restore();
    }
  }
  band(33.4,42,50,9,'#06111d');
  for(let i=a1;i<a2;i++){
    const a=panel(i,33.4,50),b=panel(i,42,9),d=panel(i+1,42,9);
    line(g,a,b,'#2d475a',h*.002);line(g,a,d,'#172e41',h*.0016);
    line(g,b,d,'#507281',h*.003);
  }
  band(40.56,42,9,9,'#091c29');
  band(41.89,42.02,9,9,'#75abb7');
  band(40.55,40.65,9,9,'#297687');
  band(0,.97,0,0,'#08111e');
  band(.92,1.04,0,0,'#92cec7');
  for(let i=a1;i<a2;i++){
    const a=panel(i+.02,.13,0),b=panel(i+.98,.13,0);
    if(b[0]<-h*.24||a[0]>w+h*.24)continue;
    poly(g,[a,b,panel(i+.98,.83,0),panel(i+.02,.83,0)],i%4?'#104354':'#32bba9');
    for(let k=0;k<3;k++) line(g,panel(i+.15+k*.17,.22,-.05),panel(i+.29+k*.17,.74,-.05),i%4?'#56c5c5':'#103f50',h*.0036);
  }
  if(overview(C)||C.cue)return;
  // Each truss carries an array of white LEDs and a moving cone of light.
  for(let i=a1;i<a2;i++){
    const a=panel(i+.5,41.23,8.7);
    if(a[0]<-h*.5||a[0]>w+h*.5) continue;
    const power=.2+.8*ease(.02+Math.abs(i-40)*.047,1.02+Math.abs(i-40)*.047,t);
    if(i%4===0){
      const angle=(i+.5)*step+.76*Math.sin(t*.8+i*17);
      const target=p(Math.sin(angle)*22,0,Math.cos(angle)*22);
      if(target[2]<=.1)continue;
      const width=h*(.11+.085*energy);
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.42*power;
      const cone=ramp(g.createLinearGradient(a[0],a[1],target[0],target[1]),[[0,'#80eeff8a'],[.28,'#5ddde955'],[1,'#22aaee00']]);
      poly(g,[[a[0]-h*.012,a[1]],[a[0]+h*.012,a[1]],[target[0]+width,target[1]],[target[0]-width,target[1]]],cone);
      g.restore();
    }
    g.save();g.globalAlpha=power;
    for(let k=0;k<5;k++) for(let row=0;row<2;row++){
      const lamp=panel(i+.14+k*.176,40.98+.49*row,8.8);
      g.fillStyle='#eeffff';
      g.fillRect(lamp[0]-h*.005,lamp[1]-h*.0037,h*.0105,h*.0074);
    }
    g.restore();
    halo(g,a[0],a[1],h*.156,'#80d7ff',.47*power);
    if(i%4===0) {
      halo(g,a[0],a[1],h*.34,'#9aeaff',.45*power);
      halo(g,a[0],a[1],h*.35,'#c7ffff',power,.032);
    }
  }
}

// Pitch coordinates are in metres, X across the field and Z along its length.
// Markings are measured at their outside edges, including the paint itself.
const X=34,Z=52.5,stroke=.12,R=9.15,post=3.66,bar=2.44;
function rect(l,b,r,t) {
  // A consistent winding keeps overlapping painted corners filled.
  const points=[[l,b],[r,b],[r,t],[l,t]];
  return (l-r)*(b-t)>0?points:points.reverse();
}
function markings() {
  const shapes=[rect(-X,-stroke/2,X,stroke/2)];
  function arc(x,z,r,inside,a,b,segments,innerSweep=b-a) {
    const point=(radius,angle)=>[x+radius*Math.cos(angle),z+radius*Math.sin(angle)];
    // Short convex strips tolerate the camera crossing the ring.
    const innerStart=(a+b-innerSweep)/2;
    for(let i=0;i<segments;i++){
      const u=i/segments,v=(i+1)/segments;
      shapes.push([point(r,mix(a,b,u)),point(r,mix(a,b,v)),
        point(inside,innerStart+innerSweep*v),point(inside,innerStart+innerSweep*u)]);
    }
  }
  arc(0,0,R,R-stroke,0,TAU,192);
  for(const z of [0,Z-11,11-Z]) {
    shapes.push(Array.from({length:32},(_,i)=>[.11*Math.cos(i*TAU/32),z+.11*Math.sin(i*TAU/32)]));
  }
  for(const s of [-1,1]){
    shapes.push(rect(s*X,-Z,s*(X-stroke),Z),rect(-X,s*Z,X,s*(Z-stroke)));
    for(const d of [5.5,16.5]){
      const side=post+d,front=s*(Z-d);
      shapes.push(rect(-side,front,side,front+s*stroke));
      for(const u of [-1,1])shapes.push(rect(u*side,front,u*(side-stroke),s*Z));
    }
    const dir=-s*Math.PI/2,span=Math.acos(5.5/R);
    arc(0,s*(Z-11),R,R-stroke,dir-span,dir+span,48,2*Math.acos(5.5/(R-stroke)));
    for(const u of [-1,1]){
      const centre=Math.atan2(-s,-u);
      arc(u*X,s*Z,1,1-stroke,centre-TAU/8,centre+TAU/8,16);
    }
  }
  return shapes;
}
const white=markings();
const apron=Array.from({length:80},(_,i)=>rim(i*TAU/80));

function goals(g,{project:p,w,f}) {
  for(const s of [-1,1]){
    const front=s*Z,back=s*(Z+2);
    const mid=p(0,0,front);
    if(mid[2]<8||mid[0]<-6*f/mid[2]||mid[0]>w+6*f/mid[2])continue;
    g.beginPath();
    const net=(a,b)=>{g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);};
    for(let i=0;i<=36;i++){
      const x=mix(-post,post,i/36);
      net(p(x,0,back),p(x,bar,back));
      net(p(x,bar,back),p(x,bar,front));
    }
    for(let i=0;i<=12;i++){
      const y=bar*i/12;
      net(p(-post,y,back),p(post,y,back));
      for(const x of [-post,post])net(p(x,y,back),p(x,y,front));
    }
    g.strokeStyle='#a6bec655';g.lineWidth=Math.max(.5,.015*f/mid[2]);g.stroke();
    const frame=(l,b,r,t)=>poly(g,rect(l,b,r,t).map(([x,y])=>p(x,y,front)),'#d6e7e6');
    for(const u of [-1,1])frame(u*post,0,u*(post+stroke),bar);
    frame(-post-stroke,bar,post+stroke,bar+stroke);
  }
}

function field(g,C) {
  const {h,w,project:p,shot,horizon}=C;
  // Clip in world space at positive lens depth before perspective division.
  const s=Math.sin(shot.angle),c=Math.cos(shot.angle);
  const tilt=Math.atan2(shot.aim-shot.height,shot.distance);
  const near=shot.distance-(.1+shot.height*Math.sin(tilt))/Math.cos(tilt);
  function ground(points) {
    const out=[];
    let [x,z]=points.at(-1),v=x*s+z*c-near;
    for(const [a,b] of points){
      const d=a*s+b*c-near;
      if((v<=0)!==(d<=0)){
        const k=v/(v-d);
        out.push(p(mix(x,a,k),0,mix(z,b,k)));
      }
      if(d<=0)out.push(p(a,0,b));
      x=a;z=b;v=d;
    }
    return out;
  }
  g.save();g.beginPath();
  for(const [x,y] of ground(apron))g.lineTo(x,y);
  g.closePath();g.clip();
  g.fillStyle=ramp(g.createLinearGradient(0,Math.max(0,horizon),0,h+2),[
    [0,'#082e34'],[.24,'#0a4a43'],[.82,'#06382e'],[1,'#022b25']]);
  g.fillRect(0,0,w,h);
  // Twenty 5.25 m mowing stripes match the orientation of the long axis.
  for(let i=0;i<20;i+=2){
    const z=-Z+i*5.25;
    poly(g,ground(rect(-X,z,X,z+5.25)),'#75b99618');
  }
  // Fill once so adjacent arc segments share their antialiased edges.
  g.beginPath();
  for(const shape of white){
    const pts=ground(shape);
    if(pts.length<3||pts.every(([x])=>x<0)||pts.every(([x])=>x>w))continue;
    g.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)g.lineTo(pts[i][0],pts[i][1]);
    g.closePath();
  }
  g.fillStyle='#d6efe2b8';g.fill();
  // Fade out the local grass patch before its rectangular extent is visible.
  const grain=1-ease(2.2,5,shot.height);
  g.save();g.globalAlpha*=grain;
  g.fillStyle='#a3fbca26';
  for(let k=1;grain>0&&k<=3100;k++){
    const point=p((random(2*k)-.5)*11,0,(random(2*k+1)-.5)*11);
    if(point[2]<.5||point[0]<0||point[0]>=w||point[1]>h)continue;
    const size=h*.0028/point[2];
    g.fillRect(point[0],point[1],Math.max(.55,size*.6),Math.max(.6,size));
  }
  g.restore();
  const foot=p(0,0,0),scale=C.f/foot[2];
  if(foot[1]<h+scale*.8) {
    const flat=clamp(shot.height/shot.distance,.045,.7);
    if(!overview(C)&&!C.cue)halo(g,foot[0],foot[1],scale*2.82,'#40dfae',.59,flat*.8);
    const shadow=(x,z,r,opacity)=>{
      const v=p(x,.004,z);
      g.save();g.translate(v[0],v[1]);g.scale(1,flat*.79);
      g.fillStyle=ramp(g.createRadialGradient(0,0,0,0,0,r),[[0,'rgba(0,8,17,'+opacity+')'],[1,'#00101700']]);
      g.fillRect(-r,-r,r*2,r*2);g.restore();
    };
    if(C.contactShadow)C.contactShadow(g,C,flat);
    else {
      shadow(0,0,scale*.95,.89);
      shadow(-.16,.035,scale*.28,.99);shadow(.16,.035,scale*.28,.99);
    }
  }
  g.restore();
  goals(g,C);
}

export function drawArena(g,C) {
  const {w,h,t,project:p}=C;
  g.fillStyle=ramp(g.createLinearGradient(0,0,0,h),[[0,'#030c1c'],[.54,'#174055'],[1,'#052231']]);g.fillRect(0,0,w,h);
  stands(g,C);field(g,C);
  if(overview(C)||C.cue)return;
  // Keep player-local effects in proportion to the figure on the wide shot.
  const unit=Math.min(C.unit,4.4*C.f/p(0,0,0)[2]);
  const power=ease(2.05,3.85,t), pulse=Math.exp(-((t-3.94)**2)/.084);
  for(let k=-1;k<=1;k+=2) {
    const pt=p(1.31*k,.06,-2.2),top=p(k*(1.6+.65*Math.sin(t*1.28)),3.15,-2.4);
    if(pt[2]<.2)continue;
    const spread=unit*.112;
    g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.28+.35*power;
    const beam=ramp(g.createLinearGradient(pt[0],pt[1],top[0],top[1]),[[0,'#60f8ce92'],[.54,'#64ecd22a'],[1,'#64ddff00']]);
    poly(g,[pt,[top[0]-spread,top[1]],[top[0]+spread,top[1]]],beam);g.restore();
    halo(g,pt[0],pt[1],unit*.225,'#4afdda',.63+.35*pulse);
    halo(g,pt[0],pt[1],unit*.18,'#d6ffff',.92,.045);
  }
  const centre=p(0,1.16,0);
  halo(g,centre[0],centre[1],unit*.8,'#1585ad',.42+.28*power);
  halo(g,centre[0],centre[1],unit*.54,'#6affa6',.43*pulse);
  g.fillStyle='rgba(2,7,17,'+(.44*(1-ease(0,1.9,t)))+')';g.fillRect(0,0,w,h);
  for(let i=0;i<102;i++){
    const seed=random(i+161),lift=(random(i+920)+t*.13)%1;
    const pt=p((seed-.5)*5+.13*Math.sin(t+i),lift*2.82,-.45-random(i+568)*2.3);
    if(pt[2]<.1||pt[0]<0||pt[0]>w)continue;
    g.globalAlpha=clamp((.13+.46*power+.18*pulse)*Math.sin(lift*Math.PI));
    g.fillStyle=i%3?'#9effda':'#fff7c6';
    g.fillRect(pt[0],pt[1],unit*.0023,unit*.0039);
  }
  g.globalAlpha=1;
}
