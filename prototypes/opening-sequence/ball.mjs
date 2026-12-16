import * as THREE from 'three';

const R=.11,TAU=2*Math.PI;
const point=(a,r)=>[r*Math.cos(a),r*Math.sin(a)];
const turn=-Math.PI/2;

// Local UVs are planar before the inflated panel is projected onto the sphere.
function print(sides){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const g=canvas.getContext('2d');
  g.translate(384,384);g.scale(3.84,3.84);
  function gradient(x,y,X,Y,colors){
    const line=g.createLinearGradient(x,y,X,Y);
    colors.forEach((color,i)=>line.addColorStop(i/(colors.length-1),color));
    return line;
  }
  function fill(color,...points){
    g.beginPath();g.moveTo(...points[0]);
    for(const p of points.slice(1))g.lineTo(...p);
    g.closePath();g.fillStyle=color;g.fill();
  }
  const pent=sides===5;
  const foil=gradient(0,-58,23,60,['#ddfbff','#859bac','#e0ecf6','#839bac','#eefbff']);
  const green=gradient(-45,-65,19,82,['#38ffd9','#00bc88','#47ffb0','#00966f']);
  const navy=gradient(-68,-63,21,69,['#071027','#163262','#02142d','#133f6c']);
  g.fillStyle=pent?navy:'#f4f7fa';g.fillRect(-100,-100,200,200);
  for(let i=0;i<sides;i++){
    g.save();g.rotate(turn+TAU*(i+.5)/sides);
    if(pent){
      // Each blade overlaps the neighbour in the direction of rotation.
      fill(foil,[83,-59],[83,53],[59,29],[69,-15],[49,-46],[65,-23]);
      fill('#020f2d',[77,-58],[77,44],[58,26],[68,0],[64,-27]);
      fill(green,[76,-48],[76,38],[62,21],[71,3],[65,-26]);
      fill('#0f4473',[66,-13],[54,31],[47,12],[54,-28]);
      for(let j=0;j<6;j++){
        const x=52+j*2;
        fill('#4f719b',[x,-23+j*3],[x+1,-21+j*3],[x-5,6+j*2]);
      }
    }else if(i%2===0){
      fill('#9db8cc',[89,-48],[89,50],[67,40],[52,14],[74,21],[40,-53],[61,-31]);
      fill(navy,[88,-48],[88,49],[69,39],[56,20],[78,25],[46,-46],[61,-30]);
      fill('#020f2b',[87,-45],[87,29],[71,8],[59,-32]);
      fill(green,[84,-44],[84,25],[76,11],[64,-29],[79,-4]);
      fill('#08243f',[57,32],[76,51],[55,43],[37,16]);
      fill('#23caa3',[54,34],[65,45],[55,42],[39,20]);
      for(let j=0;j<9;j++){
        const x=53+2.2*j;
        fill('#91abc7',[x,-8+3*j],[x+.7,-7+3*j],[x-9,-24+2.2*j]);
      }
    }else{
      fill('#dce6eb',[87,-40],[87,-29],[61,-5],[12,31]);
      fill('#b4c4cf',[87,-28],[87,-25],[51,5]);
    }
    g.restore();
  }
  if(pent){
    const poly=r=>Array.from({length:5},(_,i)=>point(turn+i*TAU/5,r));
    fill(foil,...poly(57));fill('#081932',...poly(55));
    fill('#033d43',...poly(50));fill(navy,...poly(48));
    // Draw the studio monogram as geometry, independent of system fonts.
    g.save();g.transform(1,0,-.20,1,0,-2);
    fill(foil,[-29,-15],[-16,-15],[4,15],[-9,15]);
    fill('#f8feff',[-28,15],[-16,15],[5,-15],[-7,-15]);
    fill(green,[10,-15],[22,-15],[22,15],[10,15]);
    g.restore();
    for(let i=-2;i<=2;i++){
      const x=i*6;
      fill('#79ffe0',[x-1.8,21],[x,19],[x+1.8,21],[x,23]);
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Staggered shallow indentations, sampled in the panel's tangent frame.
// Mipmaps remove the fine relief when the ball recedes into a wide shot.
function surface(){
  const size=384,bytes=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const row=Math.floor(y/8);
    const u=((x+4*(row%2))%8-3.5)/4,v=(y%8-3.5)/4;
    const f=.48*Math.max(0,1-u*u-v*v)**2;
    const j=(y*size+x)*4;
    bytes[j]=128-127*u*f;bytes[j+1]=128-127*v*f;
    bytes[j+2]=255;bytes[j+3]=255;
  }
  const normal=new THREE.DataTexture(bytes,size,size);
  normal.generateMipmaps=true;
  normal.minFilter=THREE.LinearMipmapLinearFilter;
  normal.magFilter=THREE.LinearFilter;
  normal.needsUpdate=true;
  return normal;
}

// Truncating each directed edge one third of the way creates 12 pentagons
// and 20 hexagons. Match the hexagon texture to its three pentagon edges.
function panels(){
  const ratio=(1+Math.sqrt(5))/2;
  const v=[];
  for(const a of [-1,1])for(const b of [-ratio,ratio]){
    v.push(new THREE.Vector3(0,a,b),new THREE.Vector3(a,b,0),new THREE.Vector3(b,0,a));
  }
  const q=new THREE.Quaternion().setFromUnitVectors(v[9].clone().normalize(),new THREE.Vector3(0,0,1));
  v.forEach(p=>p.applyQuaternion(q));
  const near=(a,b)=>Math.abs(v[a].distanceToSquared(v[b])-4)<1e-7;
  const edge=(a,b)=>({p:v[a].clone().multiplyScalar(2).add(v[b]).normalize(),a});
  const faces=[];
  for(let a=0;a<v.length;a++){
    const ring=[];
    for(let b=0;b<v.length;b++)if(near(a,b)){
      ring.push(edge(a,b));
      if(a<b)for(let c=b+1;c<v.length;c++)if(near(c,a)&&near(c,b)){
        faces.push([edge(a,b),edge(b,a),edge(b,c),edge(c,b),edge(c,a),edge(a,c)]);
      }
    }
    faces.push(ring);
  }
  for(const face of faces){
    const n=face.reduce((sum,e)=>sum.add(e.p),new THREE.Vector3()).normalize();
    const x=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),n);
    if(x.lengthSq()<1e-6)x.set(1,0,0);
    x.normalize();
    const y=new THREE.Vector3().crossVectors(n,x);
    const angle=e=>Math.atan2(e.p.dot(x),e.p.dot(y));
    face.sort((a,b)=>angle(a)-angle(b));
    if(face.length===6){
      if(face[0].a!==face[1].a)face.push(face.shift());
    }else{
      const start=face.reduce((best,e)=>Math.abs(angle(e))<Math.abs(angle(best))?e:best);
      while(face[0]!==start)face.push(face.shift());
    }
  }
  return faces;
}

function shell(faces,n){
  const positions=[],uv=[],indices=[],colors=[];
  const push=(v,u,w,c=1)=>{
    positions.push(v.x,v.y,v.z);uv.push(.5+.48*u,.5-.48*w);colors.push(c,c,c);
  };
  const div=7,steps=n*div;
  for(const face of faces){
    if(face.length!==n)continue;
    const normal=face.reduce((sum,e)=>sum.add(e.p),new THREE.Vector3()).normalize();
    const center=positions.length/3;
    push(normal.clone().multiplyScalar(R),0,0);
    // Last three rings round the leather down into a dark inset seam.
    let prev=-1;
    for(const [k,depth,shade] of [[.16,0,1],[.32,0,1],[.48,0,1],[.64,0,1],[.8,0,1],[.93,0,1],[.965,.00008,.98],[.984,.00044,.86],[.993,.00112,.56],[.996,.00185,.19]]){
      const base=positions.length/3;
      for(let j=0;j<steps;j++){
        const a=Math.floor(j/div),b=(a+1)%n,t=(j%div)/div;
        const p=face[a].p.clone().lerp(face[b].p,t);
        const u=point(turn+a*TAU/n,k),w=point(turn+b*TAU/n,k);
        push(p.lerp(normal,1-k).setLength(R-depth),u[0]*(1-t)+w[0]*t,u[1]*(1-t)+w[1]*t,shade);
        const next=(j+1)%steps;
        if(prev<0)indices.push(center,base+next,base+j);
        else indices.push(prev+j,prev+next,base+j,base+j,prev+next,base+next);
      }
      prev=base;
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

export function createBall(){
  const group=new THREE.Group(),faces=panels(),normalMap=surface();
  const lining=new THREE.Mesh(new THREE.SphereGeometry(R-.00165,96,64),
    new THREE.MeshStandardMaterial({color:0x0c1823,roughness:.68}));
  group.add(lining);
  for(const n of [5,6]){
    const material=new THREE.MeshStandardMaterial({
      map:print(n),normalMap,vertexColors:true,roughness:n===5?.35:.42,metalness:n===5?.28:.07
    });
    // Present the front crest upright to a camera on +Z at zero spin.
    group.add(new THREE.Mesh(shell(faces,n).rotateZ(-Math.PI/5),material));
  }
  return group;
}
