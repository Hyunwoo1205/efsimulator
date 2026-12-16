// The C129 home strip follows the colours and placement in IMG_4188.
// A projected print is cut at every seam in the underlying triangles.
// Its vertices share their bone field and remain attached on both GLB
// export and in the close camera. No bitmap or font loading is required.
const gold='#ffce49', navy='#131637', red='#b61740', blue='#143e98';
const warm=['#c71a46','#b11240','#99113a','#801438','#641733','#4a1a35'];
const cool=['#1e4ab0','#1b43a6','#193995','#1b3082','#1e2769','#201f4b'];
const skin={'#bb8062':'#92563d','#985e47':'#71402e','#d89d81':'#ba7b61'};
const footwear={'#163149':navy,'#0a1b30':'#281732','#269e9c':'#ff6539',
  '#81f3ca':'#ff9562','#b8ccd7':'#ef5839','#dce6ec':'#ff977c'};
const stockings={'#0b615c':'#182555','#042e3b':navy,'#064449':'#142049',
  '#81f3ca':red,'#269e9c':gold};

// The base GLB stores linear RGB. Translate only its dyes, leaving both
// highlights and the existing vertex/weight order on every body part intact.
export function homeDye(name){
  if(name.startsWith('sock.'))return stockings;
  if(name.startsWith('boot.'))return footwear;
  return skin;
}

function stripes(a) {
  const i=Math.floor(36*a/Math.PI)%12;
  if(i<6)return warm[i];
  return cool[11-i];
}

export function makeHomeKit(emit,profile){
  const surfaces={kit:[],shorts:[],'sleeve.L':[]};
  function dress(part,a,b,c,color) {
    if(surfaces[part])surfaces[part].push([a,b,c]);
    if(part==='collar')color=navy;
    else if(part==='shorts')color=color==='#163149'||color==='#81f3ca'?red:
      color==='#b8ccd7'?'#301836':navy;
    emit(part,a,b,c,color);
  }
  function print(){
    // The side projection uses -Z as horizontal and +X as depth.
    const patch=(part,dir)=>project(surfaces[part],dir,
      (a,b,c,color)=>emit(part==='kit'?'print':part,a,b,c,color));
    const front=patch('kit',1), back=patch('kit',-1), shorts=patch('shorts',1);
    crest(front,107,1398,1);
    crest(shorts,-120,767,.82);
    sponsor(front);
    maker(front,-106,1393);
    maker(shorts,120,821);
    const digits=String(profile.number);
    number(back,digits,0,1128,244);
    number(shorts,digits,120,718,80);
    lettering(back,profile.name.toUpperCase());
    const sleeve=patch('sleeve.L',0);
    for(let i=0;i<20;i++){
      const arc=(k,r)=>[19+r*Math.cos(.36+k*.28),1390+r*Math.sin(.36+k*.28)];
      sleeve([arc(i,18),arc(i,20.5),arc(i+1,20.5),arc(i+1,18)],gold);
    }
    letter(sleeve,'M',31,1380,17,19,gold);
  }
  return {dress,print,shirt:y=>y<993?navy:stripes,sleeve:sign=>y=>y<1331?navy:
    a=>sign*Math.cos(a-.13)>0?blue:red};
}

// Clip convex graphic cells in the image plane. Interpolating depth on the
// edge of the *fabric* keeps the printed surface parallel even over folds.
function project(mesh,dir,emit){
  const view=([x,y,z])=>dir?[dir*x,y,dir*z]:[-z,y,x];
  const world=([u,v,w],h)=>dir?[dir*u,v,dir*(w+h)]:[w+h,v,-u];
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const faces=[];
  for(const tri of mesh){
    const pts=tri.map(view);
    if(cross(...pts)<.001)continue;
    const x=pts.map(p=>p[0]),y=pts.map(p=>p[1]);
    faces.push({pts,l:Math.min(...x),r:Math.max(...x),b:Math.min(...y),t:Math.max(...y)});
  }
  return (shape,color=gold,layer=0)=>{
    if(cross(...shape)<0)shape.reverse();
    const x=shape.map(p=>p[0]),y=shape.map(p=>p[1]);
    const l=Math.min(...x),r=Math.max(...x),b=Math.min(...y),t=Math.max(...y);
    for(const face of faces){
      if(face.l>=r||face.r<=l||face.b>=t||face.t<=b)continue;
      let points=face.pts;
      for(let i=0;i<shape.length&&points.length>=3;i++){
        const p=shape[i],q=shape[(i+1)%shape.length],next=[];
        let a=points.at(-1),d=cross(p,q,a);
        for(const v of points){
          const e=cross(p,q,v);
          if((d<0)!==(e<0))next.push(a.map((w,k)=>w+(v[k]-w)*d/(d-e)));
          if(e>=0)next.push(v);
          a=v;d=e;
        }
        points=next;
      }
      const out=points.map(p=>world(p,1.65+layer*.65));
      for(let i=1;i+1<out.length;i++){
        if(cross(points[0],points[i],points[i+1])>.0001)
          emit(out[0],out[i],out[i+1],color);
      }
    }
  };
}

function rect(draw,x,y,w,h,c,layer){
  draw([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],c,layer);
}
function maker(draw,x,y){
  const path=[[-31,7,-4],[-29,10,-8],[-27,5,-10],[-23,1,-11],
    [-18,-1,-11],[-11,-1,-9],[32,12,12]];
  for(let i=1;i<path.length;i++){
    const [a,b,c]=path[i-1],[u,v,w]=path[i];
    draw([[x+a,y+c],[x+u,y+w],[x+u,y+v],[x+a,y+b]]);
  }
}

function sponsor(draw){
  // Carve the three rising bands out of the gold disc so they show the
  // fabric behind, including the red/blue split on the centre line.
  const levels=x=>{
    const r=Math.sqrt(65**2-x*x),pairs=[[-r,-r]];
    for(let i=0;i<3;i++){
      const end=33+i*6, half=3+i*1.4;
      const mid=-21+19*i-10*(x/45)**2-2*x/45;
      const d=Math.sqrt(Math.max(0,half*half-Math.max(0,Math.abs(x)-end)**2));
      pairs.push([mid-d,mid+d]);
    }
    pairs.push([r,r]);
    return pairs;
  };
  const point=(x,y)=>[x,1246+y];
  for(let x=-65;x<65;x+=2){
    const a=levels(x),b=levels(x+2);
    if(x<=-53||x>=51){
      draw([point(x,a[0][0]),point(x+2,b[0][0]),point(x+2,b[4][0]),point(x,a[4][0])]);
    }else for(let k=1;k<=4;k++)
      draw([point(x,a[k-1][1]),point(x+2,b[k-1][1]),point(x+2,b[k][0]),point(x,a[k][0])]);
  }
}

function crest(draw,x,y,s){
  const patch=(shape,c,l)=>draw(shape.map(([a,b])=>[x+s*a,y+s*b]),c,l);
  // Shield rim, St George cross, striped panels and centre band.
  const rows=[[-35,0],[-31,6],[-29,15],[-22,25],[-11,29],[-5,29],[0,33],
    [8,29],[22,29],[32,33]];
  for(let i=1;i<rows.length;i++){
    const [a,b]=rows[i-1],[u,v]=rows[i];
    patch([[-b,a],[b,a],[v,u],[-v,u]]);
  }
  for(const sign of [-1,1])
    patch([[sign*28,31],[0,31],[sign*14,35]]);
  rect(patch,-26,7,25,22,'#fef1e3',1);
  rect(patch,-16,7,5,22,'#c32232',2);
  rect(patch,-26,15,25,5,'#c32232',2);
  for(let i=0;i<4;i++)rect(patch,3+6*i,7,3,22,'#c31b33',1);
  for(let i=-3;i<=3;i++){
    const left=i*7-3.5,right=left+7,edge=u=>-28+12*(u/24.5)**2;
    patch([[left,edge(left)],[right,edge(right)],[right,-6],[left,-6]],
      i%2?blue:red,1);
  }
  patch(Array.from({length:14},(_,i)=>[8*Math.cos(i*Math.PI/7),8*Math.sin(i*Math.PI/7)-17]),gold,2);
  for(let i=0;i<3;i++)letter(patch,'FCB'[i],(i-1)*9,-3,5,7,navy,1);
}

const letters={
  L:['06 00 40'], A:['00 16 36 40','12 32'], M:['00 06 23 46 40'],
  I:['20 26'], N:['00 06 40 46'], E:['46 06 00 40','03 33'],
  Y:['06 23 46','23 20'], F:['00 06 46','03 33'],
  C:['46 06 00 40'], B:['00 06 36 45 44 33 03','33 42 41 30 00']
};
function letter(draw,char,x,y,w,h,color=gold,layer=0){
  const radius=h*.078;
  for(const path of letters[char]){
    const points=path.split(' ').map(([u,v])=>[x+(u-2)*w/4,y+v*h/6]);
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[c,d]=points[i];
      const f=radius/Math.hypot(c-a,d-b),u=(c-a)*f,v=(d-b)*f;
      draw([[a-u+v,b-v-u],[c+u+v,d+v-u],[c+u-v,d+v+u],[a-u-v,b-v+u]],color,layer);
    }
  }
}

function lettering(draw,name){
  const step=316/name.length;
  for(let i=0;i<name.length;i++){
    if(name[i]===' ')continue;
    const x=step*(i-(name.length-1)/2);
    letter(draw,name[i],x,1412-25*(x/160)**2,.61*step,34);
  }
}

// Vector templates in units of 1% of a digit's height.
function number(draw,digits,cx,y,h){
  const width={'1':29,'0':51};
  const span=digits.split('').reduce((n,d)=>n+width[d]+8,-8);
  const s=h/100;
  let start=cx-s*span/2;
  for(const digit of digits){
    const cell=shape=>draw(shape.map(([a,b])=>[start+s*a,y+s*b]));
    if(digit==='1'){
      cell([[11,0],[29,0],[29,100],[11,100]]);
      cell([[0,74],[11,82],[11,100],[0,92]]);
    }else{
      const corners=[0,3,8,14,86,92,97,100];
      const row=a=>{
        const t=Math.min(a,100-a);
        return t===0?11:t===3?5:t===8?1:0;
      };
      for(let i=1;i<corners.length;i++){
        const a=corners[i-1],b=corners[i];
        if(a===14){
          cell([[0,a],[16,a],[16,b],[0,b]]);
          cell([[35,a],[51,a],[51,b],[35,b]]);
        }else cell([[row(a),a],[51-row(a),a],[51-row(b),b],[row(b),b]]);
      }
    }
    start+=(width[digit]+8)*s;
  }
}
