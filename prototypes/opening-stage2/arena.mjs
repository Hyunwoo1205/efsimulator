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

function stands(g,C) {
  const {w,h,t,shot,project:p}=C;
  const a0=Math.PI+shot.angle,step=TAU/80;
  const a1=Math.floor(a0/step)-16,a2=a1+33;
  const at=(a,y,r=39)=>p(Math.sin(a)*r,y,Math.cos(a)*r);
  const panel=(i,y,r)=>at(i*step,y,r);
  const on=ease(.03,1.65,t), energy=ease(1.87,3.5,t);
  const band=(bottom,top,r0,r1,color)=>{
    const pts=[];
    for(let i=a1;i<=a2;i++)pts.push(panel(i,bottom,r0));
    for(let i=a2;i>=a1;i--)pts.push(panel(i,top,r1));
    poly(g,pts,color);
  };
  // Three levels of seats. Each row is a ring; the lamps sit on the cantilever.
  band(-1,13.9,33,52,'#091629');
  for(let row=0;row<3;row++){
    const base=.7+row*4.04,rad=34+row*5.5;
    band(base,base+3.55,rad,rad+5.4,
      ramp(g.createLinearGradient(0,p(0,base,-40)[1],0,p(0,base+3.6,-40)[1]),
        [[0,'#0a1a29'],[1,'#102c40']]));
    for(let i=a1;i<a2;i++){
      const feet=panel(i,base,rad);
      if(feet[0]<-h*.25||feet[0]>w+h*.25)continue;
      const rail=panel(i,base+3.6,rad+5.4);
      line(g,feet,rail,'#1e3c4d',h*.0028);
      for(let j=0;j<5;j++){
        const fraction=(j+.52)/5;
        const y=base+3.38*fraction,r=rad+5.4*fraction;
        const a=panel(i+.045,y,r),b=panel(i+.945,y,r);
        line(g,a,b,j%2?'#0c1d30':'#102739',Math.max(1,h*.009));
        for(let k=1;k<=10;k++) {
          const seed=398729*row+811*i+61*j+k, value=random(seed);
          if(value<.18) continue;
          const d=k/11, x=mix(a[0],b[0],d), yy=mix(a[1],b[1],d)-h*.003*random(seed+13);
          const size=Math.max(.6,h*(.001+.0022*value));
          g.fillStyle=value>.978?(random(seed+154)>.53?'#e5ffff':'#81f2ec'):value>.82?'#41637b':value>.39?'#22485d':'#0d2437';
          g.fillRect(x,yy,size*1.2,size);
        }
      }
    }
    band(base+3.43,base+4.05,rad+4,rad+4,'#07101f');
    band(base+3.50,base+3.57,rad+3.9,rad+3.9,row===0?'#137782':'#345064');
    if(row!==2){
      g.save();g.globalAlpha=on;
      for(let i=a1;i<a2;i++){
        const light=.5+.5*Math.sin(1.3*i+t*2.7);
        const l=panel(i+.03,base+3.89,rad+3.97),r=panel(i+.97,base+3.89,rad+3.97);
        line(g,l,r,light>.74?'#8affd6':light>.37?'#1dcaba':'#207583',h*(row?.003:.005));
      }g.restore();
    }
  }
  band(12.8,17.3,50,39,'#06111d');
  for(let i=a1;i<a2;i++){
    const a=panel(i,12.8,50),b=panel(i,17.3,39),d=panel(i+1,17.3,39);
    line(g,a,b,'#2d475a',h*.002);line(g,a,d,'#172e41',h*.0016);
    line(g,b,d,'#507281',h*.003);
  }
  band(15.86,17.26,39,39,'#091c29');
  band(17.19,17.32,39,39,'#75abb7');
  band(15.85,15.95,39,39,'#297687');
  band(.06,.97,32,32,'#08111e');
  band(.92,1.04,32,32,'#92cec7');
  for(let i=a1;i<a2;i++){
    const a=panel(i+.02,.13,32),b=panel(i+.98,.13,32);
    if(b[0]<-h*.24||a[0]>w+h*.24)continue;
    poly(g,[a,b,panel(i+.98,.83,32),panel(i+.02,.83,32)],i%4?'#104354':'#32bba9');
    for(let k=0;k<3;k++) line(g,panel(i+.15+k*.17,.22,31.95),panel(i+.29+k*.17,.74,31.95),i%4?'#56c5c5':'#103f50',h*.0036);
  }
  // Each truss carries an array of white LEDs and a moving cone of light.
  for(let i=a1;i<a2;i++){
    const a=panel(i+.5,16.53,38.7);
    if(a[0]<-h*.5||a[0]>w+h*.5) continue;
    const power=.2+.8*ease(.02+Math.abs(i-40)*.047,1.02+Math.abs(i-40)*.047,t);
    if(i%4===0){
      const target=at((i+.5)*step+.76*Math.sin(t*.8+i*17),0,22);
      const width=h*(.11+.085*energy);
      g.save();g.globalCompositeOperation='lighter';g.globalAlpha=.42*power;
      const cone=ramp(g.createLinearGradient(a[0],a[1],target[0],target[1]),[[0,'#80eeff8a'],[.28,'#5ddde955'],[1,'#22aaee00']]);
      poly(g,[[a[0]-h*.012,a[1]],[a[0]+h*.012,a[1]],[target[0]+width,target[1]],[target[0]-width,target[1]]],cone);
      g.restore();
    }
    g.save();g.globalAlpha=power;
    for(let k=0;k<5;k++) for(let row=0;row<2;row++){
      const lamp=panel(i+.14+k*.176,16.28+.49*row,38.8);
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

function field(g,C) {
  const {t,h,w,project:p,shot,horizon}=C;
  // Horizontal/tangential ground coordinates relative to the view, near-clipped.
  const s=Math.sin(shot.angle),c=Math.cos(shot.angle);
  const ground=(x,z)=>p(c*x+s*z,0,-s*x+c*z);
  const near=shot.distance-.08, extent=56;
  const farY=ground(0,-32)[1];
  g.save();g.beginPath();g.rect(0,farY,w,Math.max(0,h-farY));g.clip();
  g.fillStyle=ramp(g.createLinearGradient(0,farY,0,h+2),[
    [0,'#082e34'],[.24,'#0a4a43'],[.82,'#06382e'],[1,'#022b25']]);
  g.fillRect(0,farY,w,h);
  // Mowing stripes are in world coordinates, independent of the camera.
  const strip=[[-extent,-extent],[extent,-extent],[extent,extent],[-extent,extent]];
  function cut(points,along,limit){
    const out=[];
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length];
      const va=along(a)-limit,vb=along(b)-limit;
      if(va<=0)out.push(a);
      if((va<=0)!==(vb<=0)){
        const k=va/(va-vb);
        out.push([mix(a[0],b[0],k),mix(a[1],b[1],k)]);
      }
    }
    return out;
  }
  const visible=cut(strip,a=>a[0]*s+a[1]*c,near);
  for(let x=-48;x<=48;x+=6) {
    const shape=cut(cut(visible,a=>a[0],x+3),a=>-a[0],-x);
    if(shape.length)poly(g,shape.map(([x,z])=>p(x,0,z)),'#75b99618');
  }
  const paint=(poly3,color)=>{
    const pts=cut(poly3,a=>a[0]*s+a[1]*c,near);
    if(pts.length)poly(g,pts.map(([x,z])=>p(x,0,z)),color);
  };
  paint([[-40,-.024],[40,-.024],[40,.024],[-40,.024]],'#b3e3d591');
  const ring=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
  for(let i=0;i<112;i++){
    const a=i*TAU/112,b=(i+1)*TAU/112;
    paint([ring(a,3.43),ring(a,3.48),ring(b,3.48),ring(b,3.43)],'#b7e5d782');
  }
  // Fine grass grain stays anchored in the pitch.
  g.fillStyle='#a3fbca26';
  for(let k=1;k<=3100;k++){
    const point=p((random(2*k)-.5)*11,0,(random(2*k+1)-.5)*11);
    if(point[2]<.5||point[0]<0||point[0]>=w||point[1]>h)continue;
    const size=h*.0028/point[2];
    g.fillRect(point[0],point[1],Math.max(.55,size*.6),Math.max(.6,size));
  }
  const foot=p(0,0,0),scale=C.f/foot[2];
  if(foot[1]<h+scale*.8) {
    const flat=clamp(shot.height/shot.distance,.045,.7);
    halo(g,foot[0],foot[1],scale*2.82,'#40dfae',.59,flat*.8);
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
    for(let i=0;i<24;i++){
      const a=i*TAU/24,r=1.25, pos=ring(a,r),q=p(pos[0],.005,pos[1]);
      if(q[2]<.18)continue;
      const alpha=ease(.04+.028*i,.27+.028*i,t);
      g.globalAlpha=alpha;
      paint([ring(a,r),ring(a+.177,r),ring(a+.177,r+.018),ring(a,r+.018)],'#b4ffdc');
      halo(g,q[0],q[1],scale*.19,'#4affc8',.4,flat);
    }
  }
  g.restore();
}

export function drawArena(g,C) {
  const {w,h,t,project:p,unit}=C;
  g.fillStyle=ramp(g.createLinearGradient(0,0,0,h),[[0,'#030c1c'],[.54,'#174055'],[1,'#052231']]);g.fillRect(0,0,w,h);
  stands(g,C);field(g,C);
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
