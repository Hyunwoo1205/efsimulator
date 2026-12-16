import { pose, deform } from './player.mjs';
import { framing, clamp, ease } from '../opening-stage2/camera.mjs';
import { drawArena, halo } from '../opening-stage2/arena.mjs';

// Orbit around the model without altering its world-space pose.
export function orbit(w,h,yaw=0,zoom=1,aim=.923,focusZ=0) {
  const s=Math.sin(yaw),c=Math.cos(yaw),distance=4.8,eye=[s*distance,aim,c*distance];
  const f=distance*Math.min(h*.468,w*.74)*zoom;
  function project(x,y,z){
    const d=distance-x*s-z*c;
    return [w/2+(x*c-(z-focusZ)*s)*f/d,h/2-(y-aim)*f/d,d];
  }
  return {project,eye,w,h,f,unit:Math.min(h,w)};
}

function studio(g,C) {
  const {w,h,project:p}=C;
  const gr=g.createRadialGradient(w*.49,h*.39,h*.02,w*.5,h*.45,Math.hypot(h,w)*.52);
  gr.addColorStop(0,'#31576a');gr.addColorStop(.55,'#152f43');gr.addColorStop(1,'#071426');
  g.fillStyle=gr;g.fillRect(0,0,w,h);
  const [cx,cy]=p(0,0,0),r=C.f/4.8;
  if(cy>h+r*.12)return;
  const floor=g.createLinearGradient(0,cy-r*.17,0,cy+r*.2);
  floor.addColorStop(0,'#112b3600');floor.addColorStop(.5,'#24505b');floor.addColorStop(1,'#06111c');
  g.fillStyle=floor;g.fillRect(0,cy-r*.17,w,h);
  g.lineWidth=Math.max(.9,h/920);
  for(const radius of [.59,.67,.96,1.38]){
    g.strokeStyle=radius===.59?'#72ded480':'#a0fdf722';g.beginPath();
    for(let i=0;i<=144;i++){
      const a=i*Math.PI/72,pt=p(radius*Math.sin(a),0,radius*Math.cos(a));
      g.lineTo(pt[0],pt[1]);
    }
    g.stroke();
  }
  for(const [dx,dy,R] of [[0,0,.51],[-.19,.05,.19],[.19,-.056,.19]]){
    const [x,y]=p(dx,0,dy);
    g.save();g.translate(x,y);g.scale(1,.16);
    const shadow=g.createRadialGradient(0,0,0,0,0,R*r);
    shadow.addColorStop(0,'#000615cf');shadow.addColorStop(1,'#02081100');
    g.fillStyle=shadow;g.fillRect(-r,-r,r*2,r*2);g.restore();
  }
}

// Software rasterizer. Interpolate reciprocal depth and lit vertex colours
// on the projected mesh. Reuse buffers while scrubbing the same viewport.
export function raster(g,C,parts,cache) {
  const {w,h,eye,project}=C;
  if(cache.w!==w||cache.h!==h){
    cache.w=w;cache.h=h;cache.z=new Float32Array(w*h);cache.image=g.createImageData(w,h);
    cache.layer.width=w;cache.layer.height=h;
  }
  const depth=cache.z, pixels=cache.image.data;
  depth.fill(0);pixels.fill(0);
  const stage=C.shot!==undefined;
  const rimLight=C.rimLight??[77,205,238];
  const level=C.keyLight??(stage?.22+.78*ease(2.12,3.96,C.t):1);
  const a=Math.atan2(eye[0],eye[2]),sn=Math.sin(a),cs=Math.cos(a);
  for(const {positions:pos,normals,rgb,indices} of parts){
    if(!cache.verts||cache.verts.length<pos.length*2)cache.verts=new Float32Array(pos.length*2);
    const v=cache.verts;
    let left=w,bottom=0,right=0,top=h;
    for(let i=0,k=0;i<pos.length;i+=3,k+=6){
      const [x,y,d]=project(pos[i],pos[i+1],pos[i+2]);
      v[k]=x;v[k+1]=y;v[k+2]=1/d;
      left=Math.min(left,x);right=Math.max(right,x);bottom=Math.max(bottom,y);top=Math.min(top,y);
      const X=normals[i]*cs-normals[i+2]*sn,Y=normals[i+1],Z=normals[i]*sn+normals[i+2]*cs;
      const eyeX=(w*.5-x)/C.f,eyeY=(y-h*.5)/C.f;
      const rim=(1-clamp(Math.abs(X*eyeX+Y*eyeY+Z)))**3;
      const key=Math.max(0,-.54*X+.49*Y+.68*Z);
      const fill=Math.max(0,.82*X+.27*Y+.39*Z);
      const edge=Math.max(0,.74*X+.44*Y-.51*Z)**3;
      const light=level*(.39+.65*key+.20*fill);
      const blue=rim*(stage?.53:.31)+edge*.55;
      v[k+3]=rgb[i]*(light+.04*key)+blue*rimLight[0];
      v[k+4]=rgb[i+1]*light+blue*rimLight[1]+3;
      v[k+5]=rgb[i+2]*(light+.06)+blue*rimLight[2]+5;
    }
    if(left>=w||right<0||bottom<0||top>=h)continue;
    for(let j=0;j<indices.length;j+=3){
      const A=indices[j]*6,B=indices[j+1]*6,D=indices[j+2]*6;
      const x=v[A],y=v[A+1],bx=v[B],by=v[B+1],dx=v[D],dy=v[D+1];
      const x0=Math.max(0,Math.floor(Math.min(x,bx,dx))),x1=Math.min(w-1,Math.ceil(Math.max(x,bx,dx)));
      const y0=Math.max(0,Math.floor(Math.min(y,by,dy))),y1=Math.min(h-1,Math.ceil(Math.max(y,by,dy)));
      if(x0>x1||y0>y1)continue;
      const det=(bx-x)*(dy-y)-(by-y)*(dx-x);
      if(Math.abs(det)<1e-6)continue;
      const b0=(dy-y)/det,b1=-(dx-x)/det,d0=-(by-y)/det,d1=(bx-x)/det;
      const za=v[A+2],zb=v[B+2]-za,zd=v[D+2]-za;
      for(let row=y0;row<=y1;row++){
        let b=(x0+.5-x)*b0+(row+.5-y)*b1;
        let d=(x0+.5-x)*d0+(row+.5-y)*d1;
        for(let col=x0,p=row*w+x0;col<=x1;col++,p++,b+=b0,d+=d0){
          if(b<-.00002||d<-.00002||b+d>1.00002)continue;
          const z=za+b*zb+d*zd;
          if(z<=depth[p])continue;
          depth[p]=z;
          const q=p*4,r=1-b-d;
          pixels[q]=v[A+3]*r+v[B+3]*b+v[D+3]*d;
          pixels[q+1]=v[A+4]*r+v[B+4]*b+v[D+4]*d;
          pixels[q+2]=v[A+5]*r+v[B+5]*b+v[D+5]*d;
          pixels[q+3]=255;
        }
      }
    }
  }
  cache.layer.getContext('2d').putImageData(cache.image,0,0);
  g.drawImage(cache.layer,0,0);
}

function overlay(g,C,model,frame) {
  const points=frame.points.map(v=>C.project(...v));
  g.save();g.lineCap='round';
  for(const pass of [0,1]){
    model.bones.forEach((b,i)=>{
      if(b.parent<=0)return;
      const start=points[b.parent],end=points[i],right=b.name.endsWith('.R');
      const size=Math.max(C.h/400,1.2);
      g.strokeStyle=pass?(right?'#ffc66f':'#60ffe0'):'#021926d9';
      g.lineWidth=size*(pass?1:2.45);
      g.beginPath();g.moveTo(...start.slice(0,2));g.lineTo(...end.slice(0,2));g.stroke();
    });
  }
  for(const [x,y] of points.slice(1)){
    g.fillStyle='#efffff';g.strokeStyle='#102039';g.lineWidth=C.h/690;
    g.beginPath();g.arc(x,y,C.h/231,0,Math.PI*2);g.fill();g.stroke();
  }
  g.restore();
}
export function createRenderer(makeCanvas) {
  const cache={layer:makeCanvas(1,1)};
  const buffers=new WeakMap(),portraits=new WeakMap();
  function card(g,C,model){
    if(!portraits.has(model)){
      const sheet=makeCanvas(480,680),ctx=sheet.getContext('2d');
      const grad=ctx.createLinearGradient(0,0,480,620);
      grad.addColorStop(0,'#17253a');grad.addColorStop(.52,'#149983');grad.addColorStop(1,'#0d1837');
      ctx.fillStyle=grad;ctx.fillRect(0,0,480,680);
      ctx.strokeStyle='#cafff248';ctx.lineWidth=1.5;
      for(let r=150;r<391;r+=19){ctx.beginPath();ctx.arc(273,242,r,0,2*Math.PI);ctx.stroke();}
      halo(ctx,297,214,326,'#98fedf',.9);
      ctx.fillStyle='#fff';ctx.font='900 97px Arial';ctx.fillText('11',30,115);
      const O=orbit(480,680,-.31,3.22,1.535),p=O.project;
      O.project=(...v)=>{const [x,y,d]=p(...v);return [x+49,y+54,d];};
      raster(ctx,O,deform(model,pose(model)),{layer:makeCanvas(1,1)});
      const fade=ctx.createLinearGradient(0,378,0,599);
      fade.addColorStop(0,'#06132b00');fade.addColorStop(1,'#06132b');
      ctx.fillStyle=fade;ctx.fillRect(0,378,480,302);
      ctx.fillStyle='#96ffde';ctx.font='bold 18px Arial';ctx.fillText('S T U D I O    X I',27,517);
      ctx.fillStyle='#f6ffff';ctx.font='900 76px Arial';ctx.fillText('FIRST XI',25,596);
      ctx.fillStyle='#a1ffdf';ctx.fillRect(28,615,418,2);
      ctx.font='bold 17px Arial';ctx.fillText('HOME    /    CONCEPT                                     03',28,650);
      ctx.strokeStyle='#a2ffde';ctx.lineWidth=7;ctx.strokeRect(3.5,3.5,473,673);
      ctx.strokeStyle='#d5ffee99';ctx.lineWidth=2;ctx.strokeRect(14,14,452,652);
      portraits.set(model,sheet);
    }
    const {x,y,w,h}=C.card,r=C.reveal;
    g.save();g.globalAlpha=r;
    halo(g,x+w/2,y+h/2,h*.77,'#66fcbe',.41);
    g.translate(x+w/2,y+h/2);g.scale(.48+.52*r,.85+.15*r);
    g.shadowBlur=h*.05;g.shadowColor='#001420cd';g.drawImage(portraits.get(model),-w/2,-h/2,w,h);
    g.restore();
  }
  return function draw(canvas,model,{clip=-1,t=0,yaw=0,zoom=1,aim=.923,focusZ=0,rig=false,path='',side='left',time=t,
    camera,frame=pose(model,clip,t),backdrop=studio}={}){
    const {width:w,height:h}=canvas;
    const C=camera??(path?framing(w,h,time,path,side):orbit(w,h,yaw,zoom,aim,focusZ));
    const g=canvas.getContext('2d');
    g.save();
    if(path)(C.drawArena??drawArena)(g,C);else backdrop(g,C);
    if(!buffers.has(model))buffers.set(model,[]);
    const mesh=deform(model,frame,buffers.get(model));
    raster(g,C,mesh,cache);
    if(rig)overlay(g,C,model,frame);
    if(path&&C.reveal>0)card(g,C,model);
    g.restore();
    // Report the actual skinned sole, including studs. The ankle pivot is higher.
    let soleY=Infinity;
    if(clip===1){
      const boot=mesh.find(part=>part.name==='boot.L').positions;
      for(let i=1;i<boot.length;i+=3)soleY=Math.min(soleY,boot[i]);
    }
    return {C,frame,soleY:clip===1?soleY:null};
  };
}
