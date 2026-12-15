import { framing, clamp, ease, mix } from './camera.mjs';
import { buildFigure } from './figure.mjs';
import { drawArena, halo } from './arena.mjs';

// The same perspective projection and depth-buffer renderer run in the offline
// viewer and the exported frames. No dependency on video, external textures or API.
function paintFigure(target,makeCanvas,C,portrait=false) {
  const scale=portrait?1.55:clamp(950/C.h,1,1.65);
  const {eye,project:p,t}=C;
  const q=p(0,.93,0);
  const half=C.f*.53/Math.max(1,q[2]-.36);
  const x0=clamp(Math.floor(q[0]-half),0,C.w),x1=clamp(Math.ceil(q[0]+half),0,C.w);
  const top=Math.max(0,Math.floor(p(0,1.88,.22)[1]-C.h*.07));
  const bottom=Math.min(C.h,Math.ceil(p(0,0,.31)[1]+C.h*.08));
  const w=Math.ceil((x1-x0)*scale),h=Math.ceil((bottom-top)*scale);
  if(w<=0||h<=0)return;
  const layer=makeCanvas(w,h,'player'),ctx=layer.getContext('2d');
  const pixels=ctx.createImageData(w,h),dest=pixels.data;
  const zbuf=new Float32Array(w*h);
  const key=portrait?1:mix(.1,1,ease(2.46,4.08,t));
  const flash=portrait?0:Math.exp(-(((t-3.89)*4.5)**2));
  function tri(A,B,D,color) {
    const ax=A[0],ay=A[1],az=A[2];
    const ux=B[0]-ax,uy=B[1]-ay,uz=B[2]-az;
    const vx=D[0]-ax,vy=D[1]-ay,vz=D[2]-az;
    let nx=uy*vz-uz*vy, ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const ex=eye[0]-ax,ey=eye[1]-ay,ez=eye[2]-az;
    const dot=ex*nx+ey*ny+ez*nz;
    const m=(dot<0?-1:1)/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
    nx*=m;ny*=m;nz*=m;
    const a=p(ax,ay,az),b=p(...B),d=p(...D);
    const X=(a[0]-x0)*scale,Y=(a[1]-top)*scale;
    const bx=(b[0]-x0)*scale,by=(b[1]-top)*scale,dx=(d[0]-x0)*scale,dy=(d[1]-top)*scale;
    const left=Math.max(0,Math.floor(Math.min(X,bx,dx))),right=Math.min(w-1,Math.ceil(Math.max(X,bx,dx)));
    const bot=Math.min(h-1,Math.ceil(Math.max(Y,by,dy))),ymin=Math.max(0,Math.floor(Math.min(Y,by,dy)));
    if(left>right||ymin>bot)return;
    const det=(bx-X)*(dy-Y)-(by-Y)*(dx-X);
    if(Math.abs(det)<1e-7)return;
    const front=Math.max(0,-.47*nx+.62*ny+.63*nz);
    const fill=Math.max(0,.77*nx+.39*ny+.27*nz);
    const rim=Math.pow(clamp(1-dot*m/Math.sqrt(ex*ex+ey*ey+ez*ez)),2.8);
    const edge=Math.pow(Math.max(0,.72*nx+.47*ny-.49*nz),3);
    const light=(.32+.81*front+.34*fill)*key+.07;
    const blue=rim*(.53+.36*key)+edge*.52+flash*.15;
    const rgb=parseInt(color.slice(1),16);
    const R=(rgb>>16)*light+blue*97+flash*15;
    const G=((rgb>>8)&255)*light+blue*232+6;
    const F=(rgb&255)*(light+.075)+blue*247+11;
    const bi=(dy-Y)/det,bj=-(dx-X)/det,di=-(by-Y)/det,dj=(bx-X)/det;
    const za=1/a[2],zb=1/b[2]-za,zd=1/d[2]-za;
    for(let y=ymin;y<=bot;y++){
      let r=(left+.5-X)*bi+(y+.5-Y)*bj;
      let k=(left+.5-X)*di+(y+.5-Y)*dj;
      for(let x=left,index=y*w+left;x<=right;x++,index++,r+=bi,k+=di){
        if(r<-.00002||k<-.00002||r+k>1.00002)continue;
        const z=za+zb*r+zd*k;
        if(z<zbuf[index])continue;
        zbuf[index]=z;
        const offset=index*4;dest[offset]=R;dest[offset+1]=G;dest[offset+2]=F;dest[offset+3]=255;
      }
    }
  }
  buildFigure({tri},portrait?1.7:t);
  ctx.putImageData(pixels,0,0);
  target.drawImage(layer,x0,top,x1-x0,bottom-top);
}

function gradient(g,x,y,x2,y2,colors) {
  const grad=g.createLinearGradient(x,y,x2,y2);
  for(let i=0;i<colors.length;i++)grad.addColorStop(i/(colors.length-1),colors[i]);
  return grad;
}
function frameShape(g,inset) {
  const a=inset,b=240-a,c=340-a;
  g.beginPath();g.moveTo(a,20+a);g.lineTo(20+a,a);g.lineTo(b,a);g.lineTo(b,c-20);
  g.lineTo(b-20,c);g.lineTo(a,c);g.closePath();
}
function print(g,text,x,y,size,color,weight=700) {
  g.fillStyle=color;g.font=weight+' '+size+'px Arial, sans-serif';g.fillText(text,x,y);
}

// Original concept card. Its jersey number is decorative, never a card identity.
function drawConcept(makeCanvas){
  const card=makeCanvas(600,850,'card'),g=card.getContext('2d');
  g.save();g.scale(2.5,2.5);
  frameShape(g,0);g.fillStyle=gradient(g,0,0,240,340,['#9ff4cf','#fff','#4598b2','#e1f8ce','#53afc6']);g.fill();
  frameShape(g,3);g.clip();g.fillStyle=gradient(g,0,0,240,270,['#071320','#11506a','#0a836d','#011122']);g.fillRect(0,0,240,340);
  for(let i=0;i<11;i++) {
    g.fillStyle=i%2?'#bff9d814':'#47e4dc20';
    g.beginPath();g.moveTo(250,i*37-96);g.lineTo(15,i*37+115);g.lineTo(240,i*37-42);g.fill();
  }
  g.strokeStyle='#baffdc66';g.lineWidth=.6;
  for(let r=78;r<151;r+=8){g.beginPath();g.arc(157,131,r,0,2*Math.PI);g.stroke();}
  halo(g,147,125,168,'#82ffbe',.91);
  g.fillStyle='#b1ffd4';g.beginPath();g.moveTo(173,3);g.lineTo(237,3);g.lineTo(237,105);g.fill();
  g.save();g.translate(12,0);g.scale(.88,1);
  print(g,'11',0,70,63,'#fff',900);g.restore();
  print(g,'KIT  /  01',19,87,10,'#b9ffe5');
  for(let j=0;j<3;j++) {
    g.fillStyle='#092832';g.beginPath();g.moveTo(198+j*10,14);g.lineTo(205+j*10,14);
    g.lineTo(212+j*10,29);g.lineTo(205+j*10,29);g.fill();
  }
  const base=framing(600,850,5,'A','left');
  // A separate perspective for the printed portrait, with the same geometry.
  const yaw=-.34,s=Math.sin(yaw),c=Math.cos(yaw);
  g.save();g.scale(.4,.4);
  paintFigure(g,makeCanvas,{...base,f:1910,eye:[s*2.43,1.48,c*2.43],
    project(x,y,z){const depth=2.43-x*s-z*c;return [358+(x*c-z*s)*1910/depth,384-(y-1.48)*1910/depth,depth];}},true);
  g.restore();
  g.fillStyle=gradient(g,0,187,0,340,['#03141f00','#041522c9','#041522','#03111b']);g.fillRect(0,187,240,155);
  print(g,'S T U D I O   X I',17,252,10,'#89ffd0');
  print(g,'FIRST XI',15,292,38,'#f1fff9',900);
  g.fillStyle='#6ff1c6';g.fillRect(17,302,206,1);
  print(g,'HOME   /   CONCEPT',17,321,10,'#e9f9ff');print(g,'01',203,321,11,'#92ffcd');
  frameShape(g,6);g.lineWidth=.7;g.strokeStyle='#cdfce3a0';g.stroke();
  g.restore();return card;
}

export function createStage(createCanvas) {
  // A private cache per viewer prevents stale frames across different aspect ratios.
  const cache=new Map();
  function layer(w,h,name) {
    let el=cache.get(name);
    if(!el){el=createCanvas(w,h);cache.set(name,el);}
    if(el.width!==w)el.width=w;if(el.height!==h)el.height=h;
    return el;
  }
  const cardImage=drawConcept(layer);
  return function render(canvas,seconds,path='A',side='left',guides=false) {
    const C=framing(canvas.width,canvas.height,seconds,path,side);
    const g=canvas.getContext('2d'),{w,h,t,card,reveal,unit}=C;
    g.save();drawArena(g,C);paintFigure(g,layer,C);
    const shade=g.createRadialGradient(w*.5,h*.46,.18*unit,w*.5,h*.46,Math.hypot(w,h)*.57);
    shade.addColorStop(0,'#01081400');shade.addColorStop(.68,'#01081421');shade.addColorStop(1,'#000515cc');
    g.fillStyle=shade;g.fillRect(0,0,w,h);
    if(reveal>0){
      g.save();g.globalAlpha=reveal;
      const sx=card.w/240, sy=card.h/340;
      halo(g,card.x+card.w*.5,card.y+card.h*.47,card.h*.88,'#38e1ae',.54);
      g.translate(card.x+card.w/2,card.y+card.h/2);
      g.scale(sx*(.48+.52*reveal),sy*(.85+.15*reveal));g.translate(-120,-170);
      g.shadowColor='#020618b0';g.shadowBlur=.04*unit;g.shadowOffsetY=unit*.016;
      g.drawImage(cardImage,0,0,240,340);g.shadowColor='transparent';
      const pos=mix(-195,400,ease(4.18,5.22,t));
      if(pos<400) {
        g.save();frameShape(g,2);g.clip();
        g.fillStyle=gradient(g,pos,0,pos+82,28,['#f0ffe200','#defffa59','#f0ffe200']);g.fillRect(0,0,240,340);
        g.restore();
      }g.restore();
    }
    if(guides) {
      g.strokeStyle='#b4fbcd9e';g.lineWidth=Math.max(1,unit*.0015);g.setLineDash([unit*.008,unit*.007]);
      g.strokeRect(card.x,card.y,card.w,card.h);
      const guide=C.project(0,1.71,0);
      g.beginPath();g.moveTo(guide[0],0);g.lineTo(guide[0],h);g.moveTo(0,guide[1]);g.lineTo(w,guide[1]);g.stroke();
      g.strokeRect(.04*w,.04*h,.92*w,.92*h);
    }
    g.restore();
    return C;
  };
}
