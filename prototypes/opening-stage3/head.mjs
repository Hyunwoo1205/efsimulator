// Original player portrait. Dimensions in mm, +Y up, +Z forward.
// The face, neck, ears and cropped hair are lofted surfaces. Eyes and lips
// are small curved patches attached to the actual tessellated facial planes.
const tau = Math.PI * 2;
const lerp = (a,b,t) => a+(b-a)*t;
const clamp = t => Math.max(0, Math.min(1,t));
const bell = t => Math.exp(-t*t);
const skin = '#bb8062';

// y, half width, front, back, bridge relief, cheek relief
const profile = [
  [1581, 17, 83, 47, 0, 0],
  [1585, 32, 93, 16, 0, 0],
  [1592, 45, 98,-10, 0, 0],
  [1602, 57, 99,-23, 0, 0],
  [1611, 64, 96,-38, 0, 0],
  [1622, 69,100,-52, 0, 0],
  [1632, 71,101,-69, 0, 1],
  [1642, 74,100,-82, 2, 2],
  [1648, 76, 99,-89,11, 3],
  [1653, 77, 98,-93,20, 5],
  [1659, 78, 98,-97,23, 6],
  [1668, 79, 97,-101,16, 6],
  [1677, 79, 95,-104,13, 5],
  [1683, 79, 93,-106,12, 2],
  [1692, 78, 92,-107,10,-1],
  [1699, 78, 95,-108, 8,-1],
  [1706, 78,100,-109, 5, 2],
  [1714, 79,102,-109, 2, 3],
  [1724, 80,101,-109, 0, 2],
  [1738, 80, 99,-107, 0, 1],
  [1750, 79, 96,-103, 0, 0],
  [1767, 75, 87, -96, 0, 0],
  [1784, 63, 74, -84, 0, 0],
  [1800, 43, 47, -65, 0, 0],
  [1810, 18, 17, -35, 0, 0]
];
// Extra contour sections at the chin, lips, alar folds and lower eyelids.
// The original section table remains the source of the low-cost variants.
const closeProfile=[
  [1581,14,85,49,0,0],[1584,26,93,23,0,0],[1589,38,98,-5,0,0],
  [1595,48,99,-20,0,0],[1601,56,100,-34,0,0],[1609,62,97,-42,0,0],
  [1614,65,97,-46,0,0],[1619,67,100,-51,0,0],[1623,68,101,-55,0,0],
  [1627,68,102,-59,0,0],[1632,69,102,-66,0,0],[1637,70,101,-73,0,0],
  [1642,71,100,-81,1,2],[1646,72,99,-87,5,3],[1649,73,99,-90,13,4],
  [1652,74,98,-93,20,5],[1656,75,98,-96,22,5],[1660,76,97,-98,22,6],
  [1665,77,97,-101,19,6],[1670,78,96,-102,16,5],[1676,78,95,-104,14,4],
  [1681,78,94,-105,13,2],[1685,78,93,-106,11,0],[1689,78,94,-107,9,-1],
  [1693,78,93,-108,8,-1],[1697,78,95,-109,7,-1],[1701,78,97,-109,6,1],
  [1705,78,99,-109,5,2],[1710,78,101,-109,3,3],[1716,79,101,-109,2,2],
  ...profile.slice(18)
];

// The second portrait uses the same eye and jaw pivots as the performance.
// Give the face its own jaw angles, zygomatic planes, nose and chin contour.
const youthProfile=[
  [1573,13,84,58,0,0],[1576,23,92,40,0,0],[1582,31,97,12,0,0],
  [1589,40,100,-5,0,0],[1596,50,102,-15,0,0],[1602,55,101,-24,0,0],
  [1608,61,99,-37,0,0],[1613,63,98,-46,0,0],[1617,65,101,-51,0,0],
  [1621,66,105,-55,0,0],[1625,67,106,-59,0,0],[1629,68,106,-63,0,0],
  [1633,69,105,-67,0,0],[1637,70,103,-72,0,1],[1641,71,101,-80,0,2],
  [1645,72,100,-86,3,3],[1648,73,99,-89,9,4],[1650,74,99,-91,15,5],
  [1652,75,98,-93,19,6],[1655,76,98,-95,21,7],[1658,77,98,-97,21,8],
  [1661,78,97,-99,19,8],[1665,79,96,-101,15,8],[1669,80,95,-102,12,7],
  [1673,80,94,-103,10,6],[1676,80,93,-104,9,5],[1679,79,92,-105,8,4],
  [1682,79,91,-105,7,3],[1685,78,90,-106,6,1],[1688,78,90,-107,6,-1],
  [1691,77,90,-107,5,-1],[1694,77,91,-108,5,-1],[1697,77,93,-109,5,0],
  [1700,77,96,-109,5,1],[1703,77,99,-109,4,3],[1706,78,101,-109,3,4],
  [1710,78,102,-109,3,4],[1715,79,102,-109,2,2],[1719,79,102,-109,1,2],
  ...profile.slice(18)
];

function skull([y,w,front,back,bridge,cheek],a,portrait=false,youth=false) {
  const c = Math.cos(a), s = Math.sin(a);
  // Narrow temples, subtle fullness at the cheekbones and tapered jaw.
  if(youth)w*=1-.073*bell((y-1690)/77)-.049*bell((y-1614)/39);
  const x = w*s;
  let z = (front+back+(front-back)*c)*.5;
  if(c>0) {
    const ax = Math.abs(x);
    const nostril = bell((y-1651)/6)*bell((ax-12)/6.5);
    z += 6*Math.sin(2*a)**2 + cheek*bell((ax-38)/23)
       + bridge*bell(x/10.5) + nostril*9;
    if(portrait){
      const relief=(u,v,rx,ry)=>bell((ax-u)/rx)*bell((y-v)/ry);
      // Zygomatic arch, hollow of the cheek and mandibular angle.
      z+=clamp(c*2)*(2.25*relief(51,1671,15,13)-2.65*relief(47,1639,13,18)
         -2.75*relief(24,1596,13,15)+2*relief(54,1612,11,14));
      // Socket, brow ridge, lower orbital rim and inner eye corner.
      z+=-3.15*relief(31,1692,20,10)+3.4*relief(24,1705,19,7)
         +1.5*relief(34,1681,16,4)-1.8*relief(14,1688,6,11);
      // Nose wings, philtrum, nasolabial folds and chin.
      z+=3.1*relief(14,1655,5,5)-1.6*relief(18,1656,3,9)
         +1.4*relief(5,1639,3,8)-1.9*relief(0,1638,3,7)
         -.87*relief(21-(y-1641)*.4,1640,3,13)-1.3*relief(25,1623,4,7)
         +1.8*relief(0,1601,17,9)-1.3*relief(0,1614,15,4);
      if(youth){
        // Lay out broad oblique planes independently of the horizontal
        // rings, then fade back to the skull at the crown, jaw and temples.
        const smooth=t=>clamp(t)**2*(3-2*clamp(t));
        const mask=smooth((71-ax)/26)*smooth((y-1583)/16)*smooth((1756-y)/29);
        const cheekLine=1661+.35*(ax-30);
        let face=98-.0067*ax*ax-.00046*(y-1672)**2;
        face+=4.2*relief(14,1724,42,33)+5.3*relief(44,cheekLine,19,17)
          -2.5*relief(51,1632,14,23)+2.1*relief(54,1611,13,18);
        // Heavy, nearly straight supraorbital shelf with deep inner orbits.
        face+=5.58*relief(20,1708,24,8)-6.8*relief(32,1692,22,12)
          -2.9*relief(15,1691,7,10)+1.8*relief(32,1681,18,4);
        // Bridge, soft triangular nasal tip and flared alae.
        face+=8.7*relief(0,1678,10,24)+4.5*relief(6,1669,9,11)
          +18.7*relief(0,1661,14.2,11.2)+7.43*relief(0,1654,7.8,6.1)
          +15.45*relief(15.35,1657,8.8,7.4)-2.5*relief(22.8,1655,3.5,9)
          -1.6*relief(12,1647,5,3);
        // Mouth planes, lip corners, philtrum, chin and mandibular groove.
        face+=13.75*relief(7,1629,27,20)+5.8*relief(4,1640,17,7)+3.9*relief(19,1626,15,12)
          +1.42*relief(5.5,1640,3,7)-.9*relief(0,1640,3,7)
          -2.9*relief(30,1628,3.6,10)-1.35*relief(25-.56*(y-1643),1640,3.5,13)
          +5.4*relief(0,1596,24,14)-1.25*relief(5,1611,16,5)
          +.67*Math.sign(x)*relief(47,1652,15,28);
        z=lerp(z,face,mask);
      }
    }
  }
  if(youth&&y<1630){
    // Jaw line rises toward the ear while preserving the lip attachment.
    const lift=clamp((1630-y)/32);
    y+=lift*lift*(3-2*lift)*(.63*clamp((Math.abs(x)-31)/31)**2*10
      +7*clamp((58-z)/77));
  }
  return [x,y,z];
}
function loop(n,fn) {
  return Array.from({length:n},(_,i)=>fn(i*tau/n,i));
}

export function makeHead(emit, low=false, detailed=false, identity=null) {
  const portrait=detailed&&!low;
  const youth=portrait&&identity?.id==='yamal';
  // Each ring travels from +Z towards +X. Adjacent bands share positions.
  function strip(part, a,b,color,closed=true,side=1) {
    for(let i=0;i<a.length-(closed?0:1);i++){
      const j = (i+1)%a.length;
      const ink = typeof color==='string' ? color : color(i);
      if(side===1){
        emit(part,a[i],a[j],b[j],ink);
        emit(part,a[i],b[j],b[i],ink);
      } else {
        emit(part,a[i],b[j],a[j],ink);
        emit(part,a[i],b[i],b[j],ink);
      }
    }
  }
  function cap(part,row,center,color,reverse=false) {
    row.forEach((p,i)=>{
      const q = row[(i+1)%row.length];
      if(reverse)emit(part,q,p,center,color);
      else emit(part,p,q,center,color);
    });
  }

  let previous;
  for(const [y,rx,rz,cz] of [
    [1485,71,68,-7],[1512,65,63,-8],[1541,59,62,-9],[1570,56,63,-10],
    [1598,58,65,-11],[1626,60,66,-12],[1654,58,62,-14]
  ]){
    const row = loop(portrait?40:low?12:24,a=>{
      const tendon = bell((Math.abs(a>Math.PI?a-tau:a)-.44-(y-1510)*.006)/.19);
      const r = 1 + tendon*(portrait ? .074 : .048)
        +(portrait ? .055*bell((y-1570)/18)*bell((Math.cos(a)-1)/.045):0);
      return [r*rx*Math.sin(a),y,cz+r*rz*Math.cos(a)];
    });
    if(previous)strip('neck',previous,row,y<=1570?'#b47658':'#af7156');
    else cap('neck',row,[0,y,cz],skin,true);
    previous=row;
  }
  cap('neck',previous,[0,1654,-14],skin);

  // Concentrate vertices on the front quarter of the skull to resolve the nose.
  const n = youth?144:portrait?84:low?24:48;
  const sections=youth?youthProfile:portrait?closeProfile:profile;
  const theta = i=>{
    const u = (i>n/2?i-n:i)*tau/n;
    return u-.51*Math.sin(u);
  };
  const rows = sections.filter((_,i)=>!low||![1,4,6,8,11,13,15,18,21,23].includes(i))
    .map(values=>loop(n,(_,i)=>skull(values,theta(i),portrait,youth)));
  if(youth){
    // The short rear fade hugs the occiput. Leave its root in place, but
    // recess the covered scalp beneath the valleys between the curls.
    for(const row of rows)for(const point of row){
      const [,y,z]=point;
      point[2]+=16*clamp((y-1665)/19)*clamp((-z-35)/44);
    }
  }
  const bottom = rows[0], top=rows.at(-1);
  cap('head',bottom,[0,bottom[0][1],63],skin,true);
  for(let i=1;i<rows.length;i++){
    const y=rows[i][0][1];
    strip('head',rows[i-1],rows[i],y<1595?'#b47859':skin);
  }
  cap('head',top,[0,1813,-10],skin);

  function atY(y) {
    const k = rows.findIndex(r=>r[0][1]>=y);
    const a=rows[k-1],b=rows[k];
    return [a,b,(y-a[0][1])/(b[0][1]-a[0][1])];
  }
  function frontAt(x,y) {
    const [a,b,t]=atY(y);
    const depth = row=>{
      const i = row.findIndex(p=>p[0]>=Math.abs(x));
      if(i===0)return row[0][2];
      const p=row[i-1], q=row[i];
      return lerp(p[2],q[2],(Math.abs(x)-p[0])/(q[0]-p[0]));
    };
    return lerp(depth(a),depth(b),t);
  }
  const mark = (x,y,h)=>[x,y,frontAt(x,y)+h];
  const span = (count,fn)=>Array.from({length:count+1},(_,i)=>fn(i/count));
  for(const side of [-1,1]){
    // Rounded lower lobe, recessed concha and raised helical rim.
    let ear;
    for(const [radius,depth,color] of [
      [.77,-11,'#aa674d'],[1,-2,'#b57354'],[.96,3,skin],
      [.80,6,'#c18363'],[.65,2,'#9e5f48'],[.42,3.6,'#b8785b'],[.28,1,'#a55c46']
    ]){
      const row = loop(portrait?24:low?8:16,a=>{
        const u = radius*Math.cos(a)*(15+Math.sin(a)*3)-3*(1-radius)
          +(portrait?2.85*bell((Math.sin(a)+.21)/.38)*(1-radius):0);
        const v = radius*Math.sin(a)*(youth?30.8:29);
        const fold=portrait?depth+bell((radius-.48)/.29)*(2.9*Math.cos(3*a)-2.25*Math.cos(a)):depth;
        if(youth)return [side*(77.7+.52*u+.84*fold+.1*v),1678+v+1.25*clamp(v/30)-6*(1-radius),-13-1.39*u+.64*fold-.26*v];
        return [side*(81+.62*u+.78*fold+.10*v),1676+v-6*(1-radius),1-.78*u+.62*fold-.16*v];
      });
      if(ear)strip('ear',ear,row,color,true,side);
      else cap('ear',row,[side*71,1676,youth?-16:-4],skin,side>0);
      ear=row;
    }
    cap('ear',ear,[side*80,1670,youth?-7:4],'#864934',side<0);

    if(portrait){
      // The corneal patch is convex. Both lids share its boundaries,
      // including the slight upward slope from inner to outer canthus.
      const line=(t,f,d=0)=>{
        const x=youth?16+32.5*t:16+31*t,b=Math.sin(Math.PI*t),w=.035+.965*b**.78;
        const y=youth?1690.35+1.08*t+w*(f*7.67-2.86+1.25*t*(1-t))+d:1689.3+2.4*t+w*(f*8.1-3.6)+d;
        if(youth)return mark(side*x,y,.75+w*(3.52-2*f)+.14*(f-.5)*Math.sin(2*t*Math.PI));
        return mark(side*x,y,.65+w*(3.4-3.8*(f-.5)**2));
      };
      const edge=(f,d=0)=>span(20,t=>line(t,f,d));
      const shadeEye=(a,b)=>i=>i<3||i>16?a:b;
      strip('eye',edge(0),edge(.55),youth?shadeEye('#92584b','#b79687'):'#d5c2b7',false,side);
      strip('eye',edge(.55),edge(1),youth?shadeEye('#7c4942','#946b5e'):'#a6978b',false,side);
      strip('eye',edge(0,-.85),edge(0),'#8d493c',false,side);
      strip('eye',edge(1),edge(1,1.40),'#322021',false,side);
      for(const f of [0,1]){
        const dir=f?1:-1;
        const rim=(distance,rise)=>span(20,t=>{
          const [x,y]=line(t,f),b=Math.sin(t*Math.PI);
          return mark(x,y+dir*distance*(.18+.82*b),.62+rise*b);
        });
        const layers=youth?[[0,f?1.52:3.52],[1.7,f?2.52:3.86],[3.45,2.05],[4.06,1.32],[7,-.32]]:[[0,2.65],[2.2,3.05],[4,1.40],[4.85,.90],[7,-.42]];
        for(let i=0;i<layers.length-1;i++){
          const tint=(f?['#9a6048','#b0785d','#794330','#ac735a']:
            ['#c48a6c','#b27a61','#99634c','#b47d5c'])[i];
          strip('head',rim(...layers[i]),rim(...layers[i+1]),tint,false,dir*side);
        }
      }
      function disk(cx,cy,r,depth,color,clip=false){
        const ring=loop(20,a=>{
          const x=cx+r*Math.cos(a);
          let y=cy+r*Math.sin(a);
          if(clip){
            const k=youth?(x-16)/32.5:(x-16)/31;
            y=Math.max(line(k,0)[1]+.24,Math.min(line(k,1)[1]-.12,y));
          }
          return mark(side*x,y,depth);
        });
        cap('eye',ring,mark(side*cx,cy,depth+.15),color,side<0);
      }
      const irisX=youth?32.5:31.5,irisY=youth?1692.5:1691.25;
      disk(irisX,irisY,youth?6.0:5.65,4.50,'#21191b',true);
      disk(irisX,irisY,youth?5.56:5.17,4.84,youth?'#39241b':'#40281b',true);
      disk(irisX,irisY,youth?3.26:3.25,5.20,'#161216');
      disk(irisX-side*1.78,youth?1694.3:1693.1,youth?1.07:.95,5.55,'#fff8e6');
      if(youth)disk(irisX+side*1.52,1694.14,.47,5.52,'#fde6d4');
      const ridge=(t,f)=>{
        if(youth){
          const y=1705.9+2.36*Math.sin(2.56*t)+.47*side-2.3*t**4;
          const width=(.27+8.34*(1-t**4.4))*(.53+.47*clamp(10*t));
          return mark(side*(11.8+45*t),y+width*f,1.5+.68*Math.sin(Math.PI*f));
        }
        const x=12+45*t;
        const y=1700.5+5.3*Math.sin(2.78*t)+.42*side-2.7*t*t;
        const thick=(.16+6.3*(1-t*t*t))*(.73+.27*clamp(7*t));
        return mark(side*x,y+f*thick,1.35+.49*Math.sin(Math.PI*f));
      };
      for(const [lo,hi,col] of [[0,.29,'#402d26'],[.29,.84,'#30231f'],[.84,1,'#563a2f']]){
        strip('brow',span(20,t=>ridge(t,lo)),span(20,t=>ridge(t,hi)),col,false,side);
      }
      if(youth)for(let i=0;i<89;i++){
        const t=i/96,base=.18+.46*Math.cos(i*14.25)**2;
        const start=ridge(t,base-.36),end=ridge(t+.022,base-.23);
        const tip=ridge(t+.014+.057*t,.91+.22*Math.sin(i*3.7));
        start[2]+=.57;end[2]+=.57;tip[2]+=.74;
        emit('brow',side>0?start:end,side>0?end:start,tip,i%3?'#1e1615':'#463128');
      }
      for(let i=0;i<22;i++){
        const t=i/23;
        const start=ridge(t,.55),end=ridge(t+.027,.5);
        emit('brow',side>0?start:end,side>0?end:start,ridge(t+.04,1+.09*Math.sin(i*2.7)**2),'#4d362e');
      }
      if(youth){
        const nose=loop(24,a=>mark(side*(11.4+5.62*Math.cos(a)),1651.3+1.46*Math.sin(a)+.43*Math.cos(a),1.13));
        cap('head',nose,mark(side*11.4,1651.3,1.39),'#632f22',side<0);
      }else{
        const nose=loop(16,a=>mark(side*(10.3+4.5*Math.cos(a)),1648.5+1.8*Math.sin(a)+Math.cos(a),1.2));
        cap('head',nose,mark(side*10.3,1648.5,1.6),'#673629',side<0);
      }
      continue;
    }
    const cols=low?6:14;
    const eye = (t,f,d=0)=>{
      const x=16+31*t, bend=Math.sin(Math.PI*t);
      const y=1689+2.5*t + (f*8.0-3.5)*(.1+.9*bend)+d;
      return mark(side*x,y,.95+2.5*bend*(1-(f-.5)**2));
    };
    const lower=span(cols,t=>eye(t,0)), upper=span(cols,t=>eye(t,1));
    const middle=span(cols,t=>eye(t,.5));
    strip('eye',lower,middle,'#e5cebc',false,side);
    strip('eye',middle,upper,'#c29f86',false,side);
    strip('eye',span(cols,t=>eye(t,0,-1.4)),lower,'#9a5944',false,side);
    strip('eye',upper,span(cols,t=>eye(t,1,1.7)),'#352024',false,side);
    if(!low){
      strip('head',span(cols,t=>eye(t,1,2.6)),span(cols,t=>eye(t,1,3.5)),'#965941',false,side);
    }
    function iris(cx,cy,rx,ry,depth,color){
      const ring=loop(low?8:16,a=>mark(side*(cx+rx*Math.cos(a)),cy+ry*Math.sin(a),depth));
      cap('eye',ring,mark(side*cx,cy,depth+.2),color,side<0);
    }
    iris(30.9,1691.2,5.8,4.3,4,'#412721');
    iris(30.9,1691.2,3.4,3.4,4.7,'#16121b');
    iris(30-side*1.4,1692.6,.9,.9,5.3,'#f9f1dc');

    const brow = f=>span(low?5:10,t=>{
      const x=13+43*t;
      const y=1700+7*Math.sin(t*2.9)+1.6*t+side*.75;
      const width=1+7.6*(1-t**3)*(.67+.33*clamp(5*t));
      return mark(side*x,y+f*width,1.6);
    });
    strip('brow',brow(0),brow(1),'#352425',false,side);
    const nose = loop(low?6:10,a=>mark(side*(10+4*Math.cos(a)),1649+1.55*Math.sin(a),1.8));
    cap('head',nose,mark(side*10,1649,2),'#804430',side<0);
  }
  if(portrait){
    const lip=(f,z)=>span(youth?38:26,t=>{
      const u=t*2-1,w=1-u*u;
      if(youth){
        const bow=bell((Math.abs(u)-.32)/.28);
        const center=1626.13+1.55*u+2.72*u*u+.48*bow;
        const y=center+f*(.52+w**.73*(f<0?12.3:7.69+1.36*bow-1.55*u));
        return mark(31.4*u,y,.36+w*z*1.32);
      }
      const center=1623.6+.35*u+1.4*u*u+.55*bell((Math.abs(u)-.27)/.19);
      const y=center+f*(.4+w*(f<0?6.2:4.6+1.7*bell((Math.abs(u)-.28)/.21)));
      return mark(26*u,y,.72+w*z);
    });
    const cross=youth?[[-1,.1],[-.86,2.23],[-.71,4.61],[-.56,5.93],[-.32,4.92],[-.076,1.71],[.075,1.87],[.32,3.23],[.53,3.52],[.74,2.74],[.91,1.62],[1,.08]]:[[-1,.2],[-.59,2.95],[-.15,3.05],[.13,3.15],[.51,3.36],[1,.18]];
    const tint=youth?['#8c493d','#995447','#a46051','#ac6456','#99534a','#492522',
      '#723a30','#7d4437','#804437','#854b3b','#8a4b3a']:
      ['#ad715e','#b4745f','#502925','#914b3c','#9d5442'];
    for(let i=0;i<cross.length-1;i++)strip('lip',lip(...cross[i]),lip(...cross[i+1]),tint[i],false);
  }else{
    const mouth = f=>span(low?8:16,t=>{
      const u=2*t-1;
      const w=1-u*u;
      const center=1624-1.0*u*u+.6*u;
      const y=center+f*(.55+w*(f<0?5.2:3.5+1.6*bell((Math.abs(u)-.32)/.17)));
      return mark(25*u,y,1.1+w*(1+2.8*(1-Math.abs(f))));
    });
    strip('lip',mouth(-1),mouth(-.14),'#ac6653',false);
    strip('lip',mouth(-.14),mouth(.14),'#63352e',false);
    strip('lip',mouth(.14),mouth(1),'#914f40',false);
  }

  // A tapered fade follows the temples and clears the outer ear. Above the
  // fade the rings twist toward the crown, forming swept, uneven short locks.
  const count=low?28:72;
  let last;
  const locks=[];
  const band=(row,color)=>{
    if(last)strip('hair',last,row,color);
    last=row;
    if(portrait)locks.push(row);
  };
  const smooth=t=>clamp(t)**2*(3-2*clamp(t));
  const hairline = a=>{
    const c=Math.cos(a);
    return (portrait?1.24*Math.sin(23*a)+.81*Math.cos(33*a)-2.3:0)+1687+64*smooth((c-.30)/.56)-13*bell((c-.34)/.13)
      +22*bell(c/.19)-45*smooth((-c-.04)/.6)+3*Math.sin(5*a)+1.4*Math.cos(11*a);
  };
  const base=(a,y)=>{
    const k=sections.findIndex(v=>v[0]>=y);
    const u=skull(sections[k-1],a,portrait,youth), v=skull(sections[k],a,portrait,youth);
    return u.map((p,j)=>lerp(p,v[j],(y-u[1])/(v[1]-u[1])));
  };
  if(youth)return curls(base,strip,cap);
  for(const [step,thickness,color] of [
    [0,-2,'#6f4637'],[.02,1.8,'#754737'],[.09,2.3,'#543730'],
    [.21,2.9,'#392822'],[.48,4.3,'#2c2020'],[.7,6.5,'#271d1d']
  ]){
    if(low && (step===.09 || step===.48))continue;
    band(loop(count,a=>{
      const y=lerp(hairline(a),1765,step);
      const [x,,z]=base(a,y);
      const r=thickness*(portrait ? .81 : 1)+(.4+step)*Math.sin(19*a)+(low&&step>0?2*clamp(-Math.cos(a)*2):0);
      return [x+r*Math.sin(a),y,z+r*Math.cos(a)];
    }),color);
  }
  const crown=[
    [1765,82,101,-110,0, .01,1],
    [1775,80,105,-109,-1, .04,2.4],
    [1789,79,109,-102,-3,.12,3.7],
    [1800,76,106,-93,-5,.23,4.7],
    [1811,71,95,-82,-9,.36,5.3],
    [1821,61,80,-68,-14,.50,4.3],
    [1829,48,67,-52,-17,.62,3.5],
    [1834,32,53,-33,-19,.71,2],
    [1837,15,28,-10,-20,.78,1]
  ];
  for(const [j,[y,w,front,back,cx,twist,relief]] of crown.entries()){
    if(low&&j%2)continue;
    const ridge = a=>Math.sin(16*a+.9*Math.sin(5*a))*.73+Math.sin(8*a)*.27;
    band(loop(count,t=>{
      const a=t+twist, c=Math.cos(a);
      const r=relief*ridge(t)+(portrait?1.2*Math.sin(28*t+.6*j)+.44*Math.sin(18*t-j):0);
      const lifted=r*.92-Math.sin(a+.5)*relief*.92
        +(portrait?clamp(j/2)*(1-clamp((j-4)/4))*(2.5*Math.cos(5*t)+1.4*Math.sin(30*t)-3.7*Math.sin(a)):0);
      return [cx+(w+r)*Math.sin(a),portrait?Math.min(1838.55,y+lifted):y+lifted,(front+back)*.5+((front-back)*.5+r)*c];
    }), i=>{
      const tone=ridge(tau*(i+.5)/count);
      return tone>.5?'#342524':tone>-.2?'#2c2021':'#271d1e';
    });
  }
  cap('hair',last,[-20,1839,9],'#302224');
  if(portrait){
    // A small group of swept strands follows the lofted scalp. Vary the
    // beginning, parting and length of each tuft without random state.
    const at=(j,index,rise)=>{
      const row=locks[j],i=Math.floor(index),t=index-i;
      const a=(index+count)%count*tau/count;
      const tilt=clamp((j-7)/7)*1.1;
      const direction=[Math.sin(a+tilt*.7)*Math.cos(tilt),Math.sin(tilt),Math.cos(a+tilt*.7)*Math.cos(tilt)];
      return row[(count+i)%count].map((v,k)=>lerp(v,row[(i+1+count)%count][k],t)+direction[k]*rise);
    };
    for(let i=0;i<count;i++){
      let prev;
      const start=1+(i*7)%6,end=10+(i*13)%5;
      const tint=['#402e27','#251919','#412d29','#352421','#281b1d'][i%5];
      for(let j=start;j<=end;j++){
        const u=(j-start)/(end-start),lift=Math.sin(u*Math.PI);
        const index=i+.6*Math.sin(i*17)+.48*Math.cos(i*5+u*3)+u*.76;
        const width=.32*lift+.022;
        const row=[at(j,index-width,-.22),at(j,index,(.88+.56*Math.sin(i))*lift+.16),at(j,index+width,-.20)];
        if(prev)strip('hair',prev,row,tint,false);
        prev=row;
      }
    }
  }
}

// Curly crop and temple fade. The silhouette comes from a tapered,
// rippled cap with individual ringlets crossing the hairline and temples.
function curls(base,strip,cap){
  const smooth=t=>clamp(t)**2*(3-2*clamp(t));
  const line=a=>{
    const c=Math.cos(a);
    return 1718+32*smooth((c-.08)/.56)+16*bell((1-c)/.22)+4*bell(c/.19)-50*smooth(-c/.47);
  };
  const root=(a,d,r)=>{
    const [x,y,z]=base(a,line(a)+d);
    return [x+r*Math.sin(a),y,z+r*Math.cos(a)];
  };
  const surface=(a,t)=>{
    const s=Math.sin(a),c=Math.cos(a),p=Math.asin((line(a)-1728)/99);
    const v=lerp(p,Math.PI/2,t),q=Math.cos(v),m=Math.sin(v);
    const rough=2.6*Math.cos(27*a+4*Math.sin(t*13))+2.5*Math.sin(38*t+4*Math.cos(16*a))
      +1.65*Math.cos(47*a-20*t);
    const size=rough*smooth((1-t)*7);
    const taper=smooth(-c/.51)*smooth((.53-t)/.27);
    const forward=smooth((c-.45)/.43)*smooth((.85-t)/.53);
    const xyz=[(97+size-5*taper)*s*q,1728+(99+size)*m-8*taper,
      3-8*smooth((m-.68)/.29)+(117+size-10*taper)*c*q+12*forward+5*smooth(-c/.75)*smooth((m+.05)/.55)];
    if(t>.28)return xyz;
    const pt=root(a,3.6,2.6);
    return xyz.map((v,i)=>lerp(pt[i],v,smooth(t/.28)));
  };
  let prev;
  function band(row,color){
    if(prev)strip('hair',prev,row,color);
    prev=row;
  }
  for(const [t,r] of [[1,-1.8],[.95,1.1],[.8,1.45],[.68,1.76],[.49,1.93],[.23,2.15],[0,2.6]]){
    band(loop(108,a=>root(a,3.6-t*(3+18*smooth((.88-Math.cos(a))/.42)+18*smooth(-Math.cos(a)/.64))+1.25*Math.sin(39*a)*t,r)),'#2f211b');
  }
  for(let j=1;j<21;j++)band(loop(108,a=>surface(a,j/21)),'#211919');
  cap('hair',prev,[0,1839,-6],'#211919');

  // The curls rotate around a local tangent, have a darker root and
  // taper to a fine tip. Integer hashing keeps builds reproducible.
  let seed=129;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const palette=['#241916','#38251e','#2a1e1a','#1a1414','#362620','#462f23','#62422c'];
  function lock(a,t,fringe){
    const origin=surface(a,t),s=Math.sin(a),c=Math.cos(a);
    const lift=Math.asin(clamp((origin[1]-1728)/99)),h=Math.cos(lift),v=Math.sin(lift);
    const across=[c,0,-s],up=[-s*v,h,-c*v],normal=[s*h,v,c*h];
    const radius=3.2+rand()*3.86,phase=rand()*tau,turn=rand()>.5?1:-1;
    const tilt=rand()*2-1;
    const length=fringe?(c>.64?23+29*rand():14+13*rand()):13+rand()*11;
    const fall=fringe&&c>.64?Math.max(0,origin[1]-1731+6*Math.sin(a*13)):length;
    const drag=Math.min(length,fall);
    const angle=tau*(1.42+rand()*.69)*turn;
    const col=palette[Math.floor(rand()*(fringe?7:6))];
    let row;
    for(let j=0;j<=13;j++){
      const u=j/13,theta=phase+u*angle,bend=Math.sin(u*Math.PI);
      const w=radius*(1-.43*u),d=w*Math.cos(theta)+tilt*length*u*.61;
      const dy=fringe?-drag*u:length*(u-.54);
      const out=w*Math.sin(theta)+(fringe?7*u+7*bend:11*bend)-4;
      const width=fringe?3.48*(1-.82*u):.76+2.32*bend;
      const next=[-1,0,1].map(k=>origin.map((p,i)=>{
        const f=p+(d+k*width)*across[i]+dy*up[i]+(out-Math.abs(k)*width)*normal[i];
        if(i===0&&fringe&&c>.64)return (s>0?1:-1)*Math.hypot(f,10.8);
        if(i===2&&fringe&&c>.63)return f+11*smooth((1762-origin[1]-dy*h)/28);
        return i===1?Math.min(f,1838.99):f;
      }));
      if(row)strip('hair',row,next,col,false,fringe?-1:1);
      row=next;
    }
  }
  for(let j=0;j<8;j++){
    const count=56-j*5;
    for(let i=0;i<count;i++)lock((i+rand())*tau/count,.19+.10*j+.048*rand(),false);
  }
  // A few larger spring-shaped locks fall across the temples. The
  // helix bends toward the brow, then turns up slightly toward its tip.
  for(let i=0;i<16;i++){
    const side=i%2?1:-1,a=side*(.254+.286*rand()),origin=surface(a,.32);
    const phase=rand()*tau,reach=137+5*rand(),end=1719+10*rand(),hue=palette[i%5];
    let prev;
    for(let j=0;j<=22;j++){
      const u=j/22,bend=Math.sin(Math.PI*u),wave=phase+u*(10.6+3*side);
      const width=(.61+rand()*.52)*(1.65-.97*u);
      const next=[-1,0,1].map(k=>[
        origin[0]+side*8*Math.cos(wave)*bend+k*width,
        lerp(origin[1],end,u)+6*Math.sin(wave)*bend+8*u**10,
        lerp(origin[2],reach,Math.sin(u*1.72))+6*Math.cos(wave)*bend-Math.abs(k)*width
      ]);
      if(prev)strip('hair',prev,next,hue,false,-1);
      prev=next;
    }
  }
  for(const side of [-1,1]){
    for(let i=0;i<76;i++)lock(side*(.131+rand()*.82),.139+.18*rand(),true);
    for(let i=0;i<50;i++)lock(side*(.95+rand()*2.20),.172+.13*rand(),true);
  }
}

// Linear colour in the GLB carries the same facial modelling into the
// portrait card and the real-time shader. Distances below are in mm.
export function finishPortrait(name,positions,colors,identity=null) {
  if(!['head','neck','eye','hair','ear','brow','lip'].includes(name))return;
  const youth=identity?.id==='yamal';
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=[positions[i],positions[i+1],positions[i+2]].map(n=>n*1000);
    const ax=Math.abs(x);
    const shade=(r,g=r,b=g)=>{
      colors[i]*=r;colors[i+1]*=g;colors[i+2]*=b;
    };
    const fade=(a,b,v)=>{const f=clamp((v-a)/(b-a));return f*f*(3-2*f);};
    const spot=(u,v,rx,ry)=>bell((ax-u)/rx)*bell((y-v)/ry);
    if(youth){
      // Convert the reference skin dye (#bb8062) into #92563d in linear RGB.
      if(name==='head'||name==='neck'||name==='ear')shade(.57843,.43111,.38207);
      if(name==='brow')shade(.43,.43,.40);
      if(name==='hair'){
        const nape=fade(1682,1627,y)*fade(5,-43,z);
        const temple=fade(1732,1705,y)*fade(16,68,ax)*fade(-48,5,z);
        const fadeCut=nape*3.7+6.31*temple+.16*Math.cos(9*x+14*y);
        shade(1+fadeCut,1+.75*fadeCut,1+.56*fadeCut);
        continue;
      }
    }
    if(youth&&name==='head'&&z<10&&y<1683){
      const nape=fade(-20,-83,z)*fade(1615,1649,y);
      shade(1-.69*nape,1-.63*nape,1-.53*nape);
    }
    if(name==='head'&&z>0){
      const face=fade(0,50,z);
      const lid=.44*spot(32,1694,21,10)+.15*spot(18,1699,11,10);
      const beard=fade(1655,1617,y-ax*.18)*face;
      const jaw=beard*(youth?.16:.84+.039*Math.sin(.91*x+.57*y)*Math.cos(.27*y));
      const nasal=.28*spot(8,1647,11,4)+.14*spot(18,1656,6,11);
      const mouth=.22*spot(25,1623,6,6)+.22*spot(0,1613,18,4);
      const flush=spot(46,1661,18,21)+.8*spot(0,1658,15,9);
      const light=1-face*(lid+nasal+mouth+.09*spot(0,1641,4,7))+.038*spot(37,1671,18,7);
      shade(light*(1-.37*jaw+.02*flush),light*(1-.24*jaw-.065*flush),light*(1-.13*jaw-.052*flush));
      if(youth){
        const glow=.095*spot(40,1669,19,8)+.11*spot(6,1659,11,6)+.06*spot(15,1722,30,12);
        shade(1+glow-.43*spot(31,1699,25,10)-.29*spot(0,1612,21,5)
          -.22*spot(18,1646,13,6)-.21*spot(14,1688,12,12)-.08*spot(40,1680,13,5));
      }
    }else if(name==='neck'){
      const ao=bell((y-1581)/35)*fade(-20,65,z);
      shade(1-.40*ao,1-.45*ao,1-.45*ao);
    }else if(name==='hair'){
      const a=Math.atan2(x,z+9);
      const roots=fade(1740,1800,y);
      const lock=.90+.20*Math.sin(17*a+.059*y)+.16*Math.cos(39*a-.035*y);
      const fadeCut=fade(1762,1682,y)*fade(42,77,ax);
      shade(.64+lock*.39*roots-.08*fadeCut,.63+lock*.42*roots+.06*fadeCut,.69+lock*.46*roots+.18*fadeCut);
    }
  }
}
