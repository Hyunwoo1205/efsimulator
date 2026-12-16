// A small set of facial movements in the head's bind space. Evaluate from
// absolute time so that a scrub or a backwards step reproduces the same pose.
import { ease, sample } from './camera.mjs';

export function expression(t){
  const pulse=(a,b,c,d)=>ease(a,b,t)*(1-ease(c,d,t));
  const blink=Math.max(...[4.67,10.33,13.47,15.25,17.35,19.53,21.76].map((at,i)=>
    pulse(at-.051,at,at+.013,at+.101)*(i===3?.76:1)));
  const [horizontal,vertical]=sample([
    [3,0,0],[8.55,-.32,-.72],[9.51,-.71,-.78],[9.97,.78,-.59],[10.70,-.71,-.32],
    [11.39,.73,-.49],[12.25,-.74,-.28],[13.98,-.37,-.81],[14.43,-.54,.48],
    [15.04,-.61,.71],[15.92,-.39,-.57],[16.67,-.4,-.73],[17.42,-.62,.15],
    [17.87,-.46,.17],[18.07,.03,-.09],[19.38,.05,-.11],[19.61,-.21,-.03],
    [20.74,-.17,-.16],[21.09,.18,-.19],[22,.16,-.15]
  ],t);
  const effort=pulse(13.86,14.52,15.43,16.73);
  const exhale=pulse(16.81,17.65,17.92,19.28);
  return {blink,horizontal,vertical,effort,exhale,
    smile:ease(18.12,19.58,t)*(1-.44*ease(20.54,21.71,t)),
    jaw:.0016*effort+.0019*exhale+.00048*Math.sin(2.37*t)};
}

export function animateFace(part,bind,m,state) {
  const {name,positions:p}=part;
  if(!['head','eye','lip','brow'].includes(name))return;
  const {horizontal,vertical,blink,effort,smile,jaw}=state;
  for(let i=0;i<p.length;i+=3){
    const x=bind.positions[i],y=bind.positions[i+1],z=bind.positions[i+2];
    if(z<.024||y>1.733)continue;
    const ax=Math.abs(x);
    let dx=0,dy=0,dz=0;
    if(name==='eye'){
      // A disc of iris, pupil and reflected light sits inside the lid.
      const iris=(bind.rgb[i+1]<43&&Math.round(bind.rgb[i])!==50)||bind.rgb[i]>246;
      const seam=1.689+.002*(ax-.016)/.031;
      if(iris){
        dx=.0025*horizontal*(1-blink);
        dy=.00122*vertical-.00038;
        dz=-dx*x*5.6;
      }
      dy-=(y+dy-seam)*(.956*blink+.085*effort*(1-blink));
      dz-=blink*(iris?.0024:.00087);
    }else if(name==='brow'){
      dy=-.002*effort-.0007*blink+.0011*smile*(x<0?1:.34);
    }else if(y<1.648){
      const jawMask=1-ease(1.608,1.628,y);
      const corner=Math.exp(-(((y-1.623)/.015)**2+((ax-.026)/.014)**2));
      const cheek=ease(.02,.055,z);
      dx=Math.sign(x)*.0015*smile*corner;
      dy=cheek*(.0024*smile*corner-jaw*jawMask);
      dz=-.00055*jawMask*effort;
      if(name==='lip'){
        const rim=1.6236+.55*x/26+.0005*(x/.026)**2;
        dy+=(y>rim?1:-1)*.00042*state.exhale*(1-ease(.011,.026,ax));
      }
    }else if(y>1.68&&y<1.702&&z>.055){
      const w=1-ease(.012,.019,Math.abs(ax-.0315));
      const seam=1.689+.002*(ax-.016)/.031;
      const band=1-ease(.003,.011,Math.abs(y-seam));
      dy-=blink*(y-seam)*.83*w*band;
      dz+=.00064*blink*w*band;
    }
    // Displacements are vectors. Transform them by the rotational block only.
    p[i]+=m[0]*dx+m[1]*dy+m[2]*dz;
    p[i+1]+=m[4]*dx+m[5]*dy+m[6]*dz;
    p[i+2]+=m[8]*dx+m[9]*dy+m[10]*dz;
  }
}
