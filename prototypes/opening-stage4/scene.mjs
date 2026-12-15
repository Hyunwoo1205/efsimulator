import { framing, clamp } from '../opening-stage2/camera.mjs';
import { pose } from '../opening-stage3/player.mjs';
import { createRenderer } from '../opening-stage3/render.mjs';

// A fixed floor (10 cm grid) makes real translation and unwanted slipping
// visible independently of the moving arena camera.
function inspection(w,h,view) {
  const feet=view==='feet',side=feet||view==='side';
  const yaw=side?-Math.PI/2:view==='rear'?Math.PI:0;
  const c=Math.cos(yaw),s=Math.sin(yaw),distance=6;
  const aim=feet?.315:.896, focusZ=-.28;
  const f=distance*Math.min(h*(feet?1.17:.46),w*(side?.65:.78));
  const eye=[s*distance,aim,c*distance+focusZ];
  const project=(x,y,z)=>{
    const d=distance-x*s-(z-focusZ)*c;
    return [w/2+(x*c-(z-focusZ)*s)*f/d,h/2-(y-aim)*f/d,d];
  };
  return {w,h,eye,f,project,flat:aim/distance};
}

export function framing4(w,h,t,path='A',side='left',view='arena'){
  if(view!=='arena')return inspection(w,h,view);
  const C=framing(w,h,t,path,side);
  // Split the extra space between athlete and card on 4:3 rather than
  // scaling the athlete or changing the 240:340 information card.
  if(!C.portrait){
    const dx=w*3===h*4?w*.03*(side==='left'?1:-1):0;
    // Keep the forward boot inside the lower edge through A's final push.
    const dy=-.008*h*C.slide, project=C.project;
    C.card.x-=dx;
    C.cx+=dx*C.slide;
    C.cy+=dy;
    C.horizon+=dy;
    C.project=(x,y,z)=>{
      const point=project(x,y,z);
      point[0]+=dx*C.slide;
      point[1]+=dy;
      return point;
    };
  }
  return C;
}

function contactShadow(g,C,flat){
  function shade([x,y,z],size,strength){
    const [u,v,d]=C.project(x,.001,z), r=C.f*size/d;
    const alpha=strength*clamp(1-y/.19,.15,1);
    if(d<=.08||u+r<0||u-r>C.w)return;
    g.save();g.translate(u,v);g.scale(1,Math.max(.055,flat*.88));
    const gradient=g.createRadialGradient(0,0,0,0,0,r);
    gradient.addColorStop(0,'rgba(0,7,15,'+alpha+')');
    gradient.addColorStop(1,'#00070f00');
    g.fillStyle=gradient;g.fillRect(-r,-r,2*r,2*r);g.restore();
  }
  const [x,,z]=C.root;
  shade([x,0,z],.63,.62);
  for(const p of C.soles)shade(p,.142,.86);
}

function floor(g,C){
  const {w,h,project:p}=C;
  const grad=g.createRadialGradient(w*.5,h*.4,0,w*.5,h*.5,.59*Math.hypot(w,h));
  grad.addColorStop(0,'#2f5269');grad.addColorStop(.57,'#142e47');grad.addColorStop(1,'#051222');
  g.fillStyle=grad;g.fillRect(0,0,w,h);
  const horizon=p(0,0,-.28)[1];
  g.fillStyle='#275d694d';g.fillRect(0,horizon,w,h);
  for(let i=-40;i<=40;i++){
    const n=i*.1;
    g.strokeStyle=i===0?'#79ffdda6':i%5===0?'#80ccc155':'#85d4f11f';
    g.lineWidth=i===0?1.5:.9;
    g.beginPath();
    for(const [a,b] of [[[n,0,-4],[n,0,4]],[[-4,0,n],[4,0,n]]]){
      const start=p(...a),end=p(...b);
      g.moveTo(start[0],start[1]);g.lineTo(end[0],end[1]);
    }
    g.stroke();
  }
  contactShadow(g,C,C.flat);
}

export function createOpening(makeCanvas,venue=null){
  const draw=createRenderer(makeCanvas);
  return (canvas,model,{t=0,path='A',side='left',rig=false,view='arena'}={})=>{
    const frame=pose(model,0,t);
    const onPitch=venue && ['arena','bowl','top','circle'].includes(view);
    const C=(onPitch?venue.camera:framing4)(canvas.width,canvas.height,t,path,side,view);
    if(onPitch){
      C.view=view;
      C.drawArena=venue.draw;
      C.keyLight=view==='arena' ? .66+.34*clamp((t-1.6)/2.12) : 1;
      if(view!=='arena')C.reveal=0;
    }
    C.root=frame.points[0];
    C.soles=[];
    for(const suffix of ['.L','.R']){
      const id=model.bones.findIndex(b=>b.name==='foot'+suffix);
      const m=frame.skin[id],ankle=frame.points[id];
      // Heel, middle and forefoot. Height attenuates each spot independently.
      for(const dz of [-.04,.056,.139]){
        C.soles.push(ankle.map((v,i)=>v-.092*m[4*i+1]+dz*m[4*i+2]));
      }
    }
    C.contactShadow=contactShadow;
    return draw(canvas,model,{camera:C,frame,backdrop:floor,path:onPitch||view==='arena'?path:'',rig});
  };
}
