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
function skull([y,w,front,back,bridge,cheek],a) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = w*s;
  let z = (front+back+(front-back)*c)*.5;
  if(c>0) {
    const ax = Math.abs(x);
    const nostril = bell((y-1651)/6)*bell((ax-12)/6.5);
    z += 6*Math.sin(2*a)**2 + cheek*bell((ax-38)/23)
       + bridge*bell(x/10.5) + nostril*9;
  }
  return [x,y,z];
}
function loop(n,fn) {
  return Array.from({length:n},(_,i)=>fn(i*tau/n,i));
}

export function makeHead(emit, low=false) {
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
    const row = loop(low?12:24,a=>{
      const tendon = bell((Math.abs(a>Math.PI?a-tau:a)-.44-(y-1510)*.006)/.19);
      const r = 1 + tendon*.048;
      return [r*rx*Math.sin(a),y,cz+r*rz*Math.cos(a)];
    });
    if(previous)strip('neck',previous,row,y<=1570?'#b47658':'#af7156');
    else cap('neck',row,[0,y,cz],skin,true);
    previous=row;
  }
  cap('neck',previous,[0,1654,-14],skin);

  // Concentrate vertices on the front quarter of the skull to resolve the nose.
  const n = low?24:48;
  const theta = i=>{
    const u = (i>n/2?i-n:i)*tau/n;
    return u-.51*Math.sin(u);
  };
  const rows = profile.filter((_,i)=>!low||![1,4,6,8,11,13,15,18,21,23].includes(i))
    .map(values=>loop(n,(_,i)=>skull(values,theta(i))));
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
      const row = loop(low?8:16,a=>{
        const u = radius*Math.cos(a)*(15+Math.sin(a)*3)-3*(1-radius);
        const v = radius*Math.sin(a)*29;
        return [side*(81+.62*u+.78*depth+.10*v),1676+v-6*(1-radius),1-.78*u+.62*depth-.16*v];
      });
      if(ear)strip('ear',ear,row,color,true,side);
      else cap('ear',row,[side*71,1676,-4],skin,side>0);
      ear=row;
    }
    cap('ear',ear,[side*80,1670,4],'#864934',side<0);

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

  // A tapered fade follows the temples and clears the outer ear. Above the
  // fade the rings twist toward the crown, forming swept, uneven short locks.
  const count=low?28:72;
  let last;
  const band=(row,color)=>{
    if(last)strip('hair',last,row,color);
    last=row;
  };
  const smooth=t=>clamp(t)**2*(3-2*clamp(t));
  const hairline = a=>{
    const c=Math.cos(a);
    return 1687+64*smooth((c-.30)/.56)-13*bell((c-.34)/.13)
      +22*bell(c/.19)-45*smooth((-c-.04)/.6)+3*Math.sin(5*a)+1.4*Math.cos(11*a);
  };
  const base=(a,y)=>{
    const k=profile.findIndex(v=>v[0]>=y);
    const u=skull(profile[k-1],a), v=skull(profile[k],a);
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
      const r=thickness+(.4+step)*Math.sin(19*a)+(low&&step>0?2*clamp(-Math.cos(a)*2):0);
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
      const r=relief*ridge(t);
      const lifted=r*.92-Math.sin(a+.5)*relief*.92;
      return [cx+(w+r)*Math.sin(a),y+lifted,(front+back)*.5+((front-back)*.5+r)*c];
    }), i=>{
      const tone=ridge(tau*(i+.5)/count);
      return tone>.5?'#342524':tone>-.2?'#2c2021':'#271d1e';
    });
  }
  cap('hair',last,[-20,1839,9],'#302224');
}
