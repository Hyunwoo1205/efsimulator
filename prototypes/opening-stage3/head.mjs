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

function skull([y,w,front,back,bridge,cheek],a,portrait=false) {
  const c = Math.cos(a), s = Math.sin(a);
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
    }
  }
  return [x,y,z];
}
function loop(n,fn) {
  return Array.from({length:n},(_,i)=>fn(i*tau/n,i));
}

export function makeHead(emit, low=false, detailed=false) {
  const portrait=detailed&&!low;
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
  const n = portrait?84:low?24:48;
  const sections=portrait?closeProfile:profile;
  const theta = i=>{
    const u = (i>n/2?i-n:i)*tau/n;
    return u-.51*Math.sin(u);
  };
  const rows = sections.filter((_,i)=>!low||![1,4,6,8,11,13,15,18,21,23].includes(i))
    .map(values=>loop(n,(_,i)=>skull(values,theta(i),portrait)));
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
        const v = radius*Math.sin(a)*29;
        const fold=portrait?depth+bell((radius-.48)/.29)*(2.9*Math.cos(3*a)-2.25*Math.cos(a)):depth;
        return [side*(81+.62*u+.78*fold+.10*v),1676+v-6*(1-radius),1-.78*u+.62*fold-.16*v];
      });
      if(ear)strip('ear',ear,row,color,true,side);
      else cap('ear',row,[side*71,1676,-4],skin,side>0);
      ear=row;
    }
    cap('ear',ear,[side*80,1670,4],'#864934',side<0);

    if(portrait){
      // The corneal patch is convex. Both lids share its boundaries,
      // including the slight upward slope from inner to outer canthus.
      const line=(t,f,d=0)=>{
        const x=16+31*t,b=Math.sin(Math.PI*t),w=.035+.965*b**.78;
        const y=1689.3+2.4*t+w*(f*8.1-3.6)+d;
        return mark(side*x,y,.65+w*(3.4-3.8*(f-.5)**2));
      };
      const edge=(f,d=0)=>span(20,t=>line(t,f,d));
      strip('eye',edge(0),edge(.55),'#d5c2b7',false,side);
      strip('eye',edge(.55),edge(1),'#a6978b',false,side);
      strip('eye',edge(0,-.85),edge(0),'#8d493c',false,side);
      strip('eye',edge(1),edge(1,1.40),'#322021',false,side);
      for(const f of [0,1]){
        const dir=f?1:-1;
        const rim=(distance,rise)=>span(20,t=>{
          const [x,y]=line(t,f),b=Math.sin(t*Math.PI);
          return mark(x,y+dir*distance*(.18+.82*b),.62+rise*b);
        });
        const layers=[[0,2.65],[2.2,3.05],[4,1.40],[4.85,.90],[7,-.42]];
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
            const k=(x-16)/31;
            y=Math.max(line(k,0)[1]+.24,Math.min(line(k,1)[1]-.12,y));
          }
          return mark(side*x,y,depth);
        });
        cap('eye',ring,mark(side*cx,cy,depth+.15),color,side<0);
      }
      disk(31.5,1691.25,5.65,4.50,'#21191b',true);
      disk(31.5,1691.25,5.17,4.84,'#40281b',true);
      disk(31.5,1691.25,3.25,5.20,'#161216');
      disk(31.5-side*1.78,1693.1,.95,5.55,'#fff8e6');
      const ridge=(t,f)=>{
        const x=12+45*t;
        const y=1700.5+5.3*Math.sin(2.78*t)+.42*side-2.7*t*t;
        const thick=(.16+6.3*(1-t*t*t))*(.73+.27*clamp(7*t));
        return mark(side*x,y+f*thick,1.35+.49*Math.sin(Math.PI*f));
      };
      for(const [lo,hi,col] of [[0,.29,'#402d26'],[.29,.84,'#30231f'],[.84,1,'#563a2f']]){
        strip('brow',span(20,t=>ridge(t,lo)),span(20,t=>ridge(t,hi)),col,false,side);
      }
      for(let i=0;i<22;i++){
        const t=i/23;
        const start=ridge(t,.55),end=ridge(t+.027,.5);
        emit('brow',side>0?start:end,side>0?end:start,ridge(t+.04,1+.09*Math.sin(i*2.7)**2),'#4d362e');
      }
      const nose=loop(16,a=>mark(side*(10.3+4.5*Math.cos(a)),1648.5+1.8*Math.sin(a)+Math.cos(a),1.2));
      cap('head',nose,mark(side*10.3,1648.5,1.6),'#673629',side<0);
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
    const lip=(f,z)=>span(26,t=>{
      const u=t*2-1,w=1-u*u;
      const center=1623.6+.35*u+1.4*u*u+.55*bell((Math.abs(u)-.27)/.19);
      const y=center+f*(.4+w*(f<0?6.2:4.6+1.7*bell((Math.abs(u)-.28)/.21)));
      return mark(26*u,y,.72+w*z);
    });
    const cross=[[-1,.2],[-.59,2.95],[-.15,3.05],[.13,3.15],[.51,3.36],[1,.18]];
    for(let i=0;i<cross.length-1;i++)strip('lip',lip(...cross[i]),lip(...cross[i+1]),
      ['#ad715e','#b4745f','#502925','#914b3c','#9d5442'][i],false);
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
    const u=skull(sections[k-1],a,portrait), v=skull(sections[k],a,portrait);
    return u.map((p,j)=>lerp(p,v[j],(y-u[1])/(v[1]-u[1])));
  };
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

// Linear colour in the GLB carries the same facial modelling into the
// portrait card and the real-time shader. Distances below are in mm.
export function finishPortrait(name,positions,colors) {
  if(!['head','neck','eye','hair','ear','brow','lip'].includes(name))return;
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=[positions[i],positions[i+1],positions[i+2]].map(n=>n*1000);
    const ax=Math.abs(x);
    const shade=(r,g=r,b=g)=>{
      colors[i]*=r;colors[i+1]*=g;colors[i+2]*=b;
    };
    const fade=(a,b,v)=>{const f=clamp((v-a)/(b-a));return f*f*(3-2*f);};
    const spot=(u,v,rx,ry)=>bell((ax-u)/rx)*bell((y-v)/ry);
    if(name==='head'&&z>0){
      const face=fade(0,50,z);
      const lid=.44*spot(32,1694,21,10)+.15*spot(18,1699,11,10);
      const beard=fade(1655,1617,y-ax*.18)*face;
      const jaw=beard*(.84+.039*Math.sin(.91*x+.57*y)*Math.cos(.27*y));
      const nasal=.28*spot(8,1647,11,4)+.14*spot(18,1656,6,11);
      const mouth=.22*spot(25,1623,6,6)+.22*spot(0,1613,18,4);
      const flush=spot(46,1661,18,21)+.8*spot(0,1658,15,9);
      const light=1-face*(lid+nasal+mouth+.09*spot(0,1641,4,7))+.038*spot(37,1671,18,7);
      shade(light*(1-.37*jaw+.02*flush),light*(1-.24*jaw-.065*flush),light*(1-.13*jaw-.052*flush));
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
