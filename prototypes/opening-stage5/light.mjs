import { ease } from '../opening-stage2/camera.mjs';
import { halo } from '../opening-stage2/arena.mjs';
import { titleFrame } from './timeline.mjs';

// Stable seeds make a paused frame independent of the path taken to it.
function random(n){
  const a=Math.imul(n^0x31d16b7,0x45d9f3b);
  return ((Math.imul(a^(a>>>16),0x45d9f3b)>>>0)/4294967296);
}

function cone(g,spot,tip,spread,rgb,alpha){
  if(spot[2]<.2||tip[2]<.2)return;
  const [x,y]=spot,dx=tip[0]-x,dy=tip[1]-y;
  const length=Math.hypot(dx,dy);
  g.save();g.translate(x,y);g.rotate(Math.atan2(dy,dx));
  g.globalCompositeOperation='lighter';
  // A stack of nested cones gives a soft penumbra with no blur filter.
  const fall=g.createLinearGradient(0,0,length,0);
  fall.addColorStop(0,rgb);fall.addColorStop(.38,rgb+'6b');fall.addColorStop(1,rgb+'00');
  g.fillStyle=fall;
  for(let i=1;i<=8;i++){
    const r=spread*i/8;
    g.globalAlpha=alpha*(10-i)/44;
    g.beginPath();g.moveTo(0,-spread*.055);g.lineTo(length,-r);
    g.lineTo(length,r);g.lineTo(0,spread*.055);g.closePath();g.fill();
  }
  g.restore();
}

// Each emitter lies behind the player, at a fixed distance from halfway.
// Ballistic sparks use metres and seconds. Project both ends of the exposure.
function fountains(g,C,light){
  const {t,project:p,f}=C,{accent,warm}=light.palette;
  const power=light.jets;
  if(!power)return;
  g.save();g.globalCompositeOperation='lighter';g.lineCap='round';
  for(const side of [-1,1]){
    const x=side*1.28,z=-1.78,origin=p(x,.017,z);
    const s=f/origin[2];
    halo(g,origin[0],origin[1],s*.86,accent,power*.72,.21);
    cone(g,origin,p(x+side*.22,2.67,z),s*.32,warm,.47*power);
    for(let i=0;i<172;i++){
      const k=i+211*(side+1);
      const age=t-2.53-random(k+218)*1.68;
      if(age<0||age>1.45)continue;
      const vx=1.66*(random(k+74)-.42)*side,vy=3.8+3.66*random(k+543);
      const vz=(random(k+163)-.6)*1.3;
      const point=u=>p(x+u*vx,.015+vy*u-4.905*u*u,z+u*vz);
      const a=point(age),b=point(Math.max(0,age-.019));
      if(age>vy/4.905||a[2]<.3)continue;
      g.globalAlpha=power*(.4+.6*random(k+881))*(1-ease(.52,1.23,age));
      g.strokeStyle=i%4===0?'#fffbe9':i%4===1?warm:accent;
      g.lineWidth=Math.max(.65,s*(.004+random(k+52)*.009));
      g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();
      if(i%4===0)halo(g,a[0],a[1],s*.066,warm,.78);
    }
  }
  g.restore();
}

function glitter(g,C,light){
  if(!light.front)return;
  const {t,h,w,project:p}=C;
  g.save();
  for(let i=0;i<108;i++){
    const a=t-2.98,side=i%2===0?1:-1;
    const x=side*(.55+random(i+728)*2)+.13*Math.sin(i+2*a);
    const z=1.6*random(i+55)-.3;
    const y=.67+random(i+272)*3.8-.91*a;
    if(y<.08)continue;
    const [u,v,d]=p(x,y,z);
    if(d<.25||u<0||u>w||v<0||v>h)continue;
    const r=Math.min(.017*h,.022*C.f/d);
    const strength=light.front*ease(.08,.36,y)*(.42+random(i+122)*.43);
    g.save();g.translate(u,v);g.rotate(1.6*a+i*11);
    g.globalAlpha=strength;g.fillStyle=i%3?light.palette.accent:'#f7fbff';
    g.fillRect(-.5*r,-.22*r,r,r*(.25+.18*Math.sin(4*a+i)));
    halo(g,0,0,r*4,light.palette.warm,.32);
    g.restore();
  }
  g.restore();
}

function title(g,C,cue){
  if(!cue.title)return;
  const {x,y,w,h}=titleFrame(C),{accent,name}=cue.palette;
  g.save();g.translate(x+w/2,y+h/2);
  g.globalAlpha=cue.title;g.textAlign='center';
  g.fillStyle='#040814eb';g.shadowColor='#020711';g.shadowBlur=.23*h;
  g.fillRect(-w*.5,-h*.48,w,h*.96);g.shadowBlur=0;
  g.strokeStyle=accent;g.lineWidth=Math.max(1,.011*h);
  for(const k of [-1,1]){
    g.beginPath();g.moveTo(k*.105*w,-.24*h);g.lineTo(k*.45*w,-.24*h);g.stroke();
  }
  g.fillStyle=accent;g.font='italic 900 '+(.212*h)+'px Arial,sans-serif';
  g.fillText('XI',0,-.17*h);
  g.fillStyle='#ffffff';g.font='italic 900 '+(.46*h)+'px Arial,sans-serif';
  g.fillText(name.toUpperCase(),0,.294*h,w*.91);
  g.restore();
}

// Effects are deliberately composited before the skinned silhouette and
// before typography. Even close lens particles cannot paint over a face.
export function illuminate(g,C){
  const {w,h,project:p,t,cue}=C;
  const {accent,warm}=cue.palette;
  const centre=p(0,1.06,0),unit=Math.min(C.unit,C.f*3.45/centre[2]);
  g.save();
  const wash=g.createLinearGradient(0,0,0,h);
  wash.addColorStop(0,'#020516b9');wash.addColorStop(.62,'#03071869');wash.addColorStop(1,'#030719a6');
  g.fillStyle=wash;g.fillRect(0,0,w,h);
  g.fillStyle='rgba(0,5,18,'+(.54*(1-cue.energy))+')';g.fillRect(0,0,w,h);
  if(cue.beams){
    for(const side of [-1,1]){
      for(let k=0;k<3;k++){
        const x=side*(1.27+1.46*k),z=-2.22-1.21*k;
        const base=p(x,.015,z),s=C.f/base[2];
        const sweep=.75*Math.sin(t*.8+k*1.47);
        const end=p(x+side*(sweep+k-1.74),5.7,z+.41);
        cone(g,base,end,s*(.9+.16*k),k===1?'#c2deff':accent,cue.beams*.52);
        halo(g,base[0],base[1],s*.63,accent,.69*cue.beams);
        halo(g,base[0],base[1],s*1.43,'#fff5d2',cue.beams,.024);
        const overhead=p(x*2.2,6.41,z*1.64);
        cone(g,overhead,p(x*.31,.04,-.35),unit*.21,'#b2d9ff',cue.beams*.33);
      }
    }
  }
  const [x,y]=centre;
  halo(g,x,y,unit*.96,warm,.53*cue.back);
  halo(g,x,y,unit*.55,accent,.76*cue.back);
  halo(g,x,y,unit*1.08,accent,.49*cue.back*cue.pulse,.062);
  fountains(g,C,cue);
  glitter(g,C,cue);
  const shade=g.createRadialGradient(w*.5,h*.46,h*.26,w*.5,h*.48,.56*Math.hypot(w,h));
  shade.addColorStop(0,'#03091300');shade.addColorStop(1,'#00030bb8');
  g.fillStyle=shade;g.fillRect(0,0,w,h);
  title(g,C,cue);
  g.restore();
}
