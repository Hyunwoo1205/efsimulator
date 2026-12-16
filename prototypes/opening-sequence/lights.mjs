import * as THREE from 'three';
import { ease, sample, W, H } from './camera.mjs';

// Three layers of sweeping fans. Geometry stays behind the performer and
// writes no depth, so the entire fan can pass behind the boots in close-up.
export function createBeams(scene){
  const n=2*3*13,geometry=new THREE.BufferGeometry(),index=[],uv=[],colors=[];
  const position=new THREE.BufferAttribute(new Float32Array(n*12),3).setUsage(THREE.DynamicDrawUsage);
  for(let i=0;i<n;i++){
    const k=i*4,j=i%13;
    index.push(k,k+1,k+2,k+2,k+1,k+3);
    uv.push(-1,0,1,0,-1,1,1,1);
    const rgb=j%3===1?[.45,1,.87]:[.035,.93,.43];
    for(let v=0;v<4;v++)colors.push(...rgb);
  }
  geometry.setAttribute('position',position);
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(index);
  const mat=new THREE.ShaderMaterial({
    uniforms:{energy:{value:1}},vertexColors:true,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 xy;varying vec3 tint;
      void main(){tint=color;xy=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 xy;varying vec3 tint;uniform float energy;
      void main(){
        float x=abs(xy.x),fade=1.-xy.y;
        float I=pow(1.-min(x,1.),2.)*.36+.7*exp(-x*x*300.);
        gl_FragColor=vec4(tint,energy*I*fade*fade);
      }`
  });
  const mesh=new THREE.Mesh(geometry,mat);mesh.frustumCulled=false;scene.add(mesh);
  return s=>{
    mesh.visible=s<6.89||s>=11.44;
    if(!mesh.visible)return;
    const facing=s>14.18;
    mat.uniforms.energy.value=facing?.49+.42*ease(16.98,17.59,s):.86;
    let o=0;
    for(const sign of [-1,1])for(let bundle=0;bundle<3;bundle++){
      const spread=1.33+.47*Math.sin(1.84*s+bundle*.58);
      for(let i=0;i<13;i++){
        const base=facing?1.8+bundle*5:2.8+bundle*4.3;
        const x=sign*base,y=facing?.28+bundle*.45:2.9+bundle*1.3;
        const z=facing?-6-bundle*4:11+bundle*1.4;
        const angle=sign*((i/12-.5)*spread+.71*Math.sin(s*1.71+bundle)+.24);
        const dx=Math.sin(angle),dy=Math.cos(angle);
        const end=i%3===1?.82:3.3;
        for(const [d,r] of [[0,-.026],[0,.026],[23,-end],[23,end]]){
          position.array[o++]=x+dx*d+dy*r;
          position.array[o++]=y+dy*d-dx*r;
          position.array[o++]=z+(facing?-1:1)*.12*d;
        }
      }
    }
    position.needsUpdate=true;
  };
}

// Foreground crossing light intervals observed separately from the ball.
const sweep=[
  [[9.215,902,975],[9.247,807,866],[9.337,731,893],[9.44,680,832],
   [9.492,597,756],[9.523,533,716],[9.615,309,555],[9.711,-52,153],[9.744,-225,-30]],
  [[9.888,905,1022],[9.909,747,893],[9.95,341,490],[10.071,-233,-41]]
];
export function finishLight(g,s){
  if(s>=6.89&&s<8.66){
    // Out-of-focus pin lights in the dark insert, clear of the silhouette.
    for(let i=0;i<36;i++){
      const x=(i*317+45*(s-6.89))%W;
      if(x>250&&x<795)continue;
      const y=18+(i*193)%368+7*Math.cos(i+s);
      const r=2+3*(i%5),dot=g.createRadialGradient(x,y,0,x,y,r);
      dot.addColorStop(0,i%3?'#aeedff40':'#f9f7dc75');
      dot.addColorStop(.54,'#b5faff17');dot.addColorStop(1,'#80ffee00');
      g.fillStyle=dot;g.fillRect(x-r,y-r,2*r,2*r);
    }
  }
  for(const rows of sweep){
    if(s<rows[0][0]||s>rows.at(-1)[0])continue;
    const [a,b]=sample(rows,s);
    g.save();g.translate((a+b)/2,H/2);g.rotate(-.255);
    const d=(b-a)*.9,grad=g.createLinearGradient(-d,0,d,0);
    for(const [stop,v] of [[0,0],[.2,.23],[.38,.87],[.58,.86],[.73,.25],[1,0]]){
      grad.addColorStop(stop,'rgba(230,255,255,'+v+')');
    }
    g.fillStyle=grad;g.globalCompositeOperation='lighter';g.fillRect(-d,-H,d*2,2*H);g.restore();
  }
  // Close the exposure during the upward sweep as the LED wall fills the frame.
  const iris=ease(14.49,14.84,s)*(1-ease(15.49,16.05,s));
  if(iris>0){
    g.fillStyle='rgba(0,0,0,'+(.16*iris)+')';g.fillRect(0,0,W,H);
  }
  const vignette=g.createRadialGradient(W*.5,H*.47,128,W*.5,H*.47,510);
  vignette.addColorStop(0,'rgba(0,0,0,0)');
  vignette.addColorStop(1,'rgba(0,0,8,.49)');
  g.fillStyle=vignette;g.fillRect(0,0,W,H);
}
