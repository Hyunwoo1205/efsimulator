import * as THREE from 'three';
import { ease, sample, W, H, WIDE_AT, VOLLEY_AT } from './camera.mjs';
import { grades } from '../opening-stage5/timeline.mjs';

// Stage luminaires. A soft cone fades to haze, with separate narrow fans
// and a lens at the base. The actor depth-tests in front of all three.
export function createBeams(scene){
  // Crossfade real banks on either side of the pitch so a moving beam
  // never travels through the player or the camera on the way to the gate.
  const arc=bank(scene,true),gate=bank(scene,false);
  return (s,stage=grades[5])=>{
    const wide=ease(WIDE_AT-.79,WIDE_AT+.06,s);
    const kick=s>=VOLLEY_AT;
    arc(s,s<8.66?0:kick?.23+.64*ease(16.94,17.72,s):
      (.16+.38*ease(8.9,10.6,s))*(1-wide),kick,stage);
    gate(s,s<6.89?.16+.52*ease(3.16,5.84,s):kick?0:.94*wide,false,stage);
  };
}

function bank(scene,onArc){
  const layout=[];
  for(const sign of [-1,1]){
    for(let bank=0;bank<3;bank++){
      layout.push({sign,bank,i:0,kind:0});
      for(let i=-3;i<=3;i++)layout.push({sign,bank,i,kind:1});
      layout.push({sign,bank,i:0,kind:2});
    }
  }
  const geometry=new THREE.BufferGeometry(),index=[],uv=[],blend=[],kind=[];
  const position=new THREE.BufferAttribute(new Float32Array(layout.length*12),3).setUsage(THREE.DynamicDrawUsage);
  layout.forEach(({bank,i,kind:type},j)=>{
    const k=j*4;
    index.push(k,k+1,k+2,k+2,k+1,k+3);
    uv.push(-1,0,1,0,-1,1,1,1);
    const accent=type===2||type===1&&i===0?1:type===0&&bank===0?.72:.08;
    for(let v=0;v<4;v++){blend.push(accent);kind.push(type);}
  });
  geometry.setAttribute('position',position);
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('blend',new THREE.Float32BufferAttribute(blend,1));
  geometry.setAttribute('kind',new THREE.Float32BufferAttribute(kind,1));
  geometry.setIndex(index);
  const uniforms={energy:{value:1},warm:{value:new THREE.Color()},accent:{value:new THREE.Color()}};
  const mat=new THREE.ShaderMaterial({
    uniforms,side:THREE.DoubleSide,
    blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      attribute float kind,blend;uniform vec3 warm,accent;
      varying float profile;varying vec2 xy;varying vec3 tint;
      void main(){
        profile=kind;tint=mix(warm,accent,blend);xy=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float profile;varying vec2 xy;varying vec3 tint;uniform float energy;
      void main(){
        float x=abs(xy.x),fade=1.-xy.y;
        float I;
        if(profile<.5){
          I=exp(-4.5*x*x)*(.42+.04*cos(26.*x)) * fade*fade;
        }else if(profile<1.5){
          I=(exp(-x*x*8.)*.14+.6*exp(-x*x*112.))*fade;
        }else{
          vec2 p=vec2(x,xy.y*2.-1.);
          float d=dot(p,p);
          I=exp(-d*6.)*.35+exp(-d*105.)+exp(-d*1100.)+.52*exp(-p.y*p.y*4900.-x*4.);
        }
        gl_FragColor=vec4(tint*I*energy,1.);
      }`
  });
  const mesh=new THREE.Mesh(geometry,mat);mesh.frustumCulled=false;scene.add(mesh);
  return (s,energy,kick,stage)=>{
    mesh.visible=energy>0;
    if(!mesh.visible)return;
    uniforms.energy.value=energy*stage.strength;
    uniforms.warm.value.set(stage.warm);
    uniforms.accent.value.set(stage.accent);
    // Fewer, more upright rays for a quieter stage. The two banks remain
    // mirror images and use exactly the same positions on a reverse seek.
    const fan=.38+.67*stage.strength;
    const rays=Math.round(3*stage.strength);
    let o=0;
    for(const {sign,bank,i,kind} of layout){
      if(Math.abs(i)>rays){
        position.array.fill(0,o,o+12);
        o+=12;
        continue;
      }
      const arc=onArc&&!kick?sign*(.29+bank*.59):0;
      const tx=Math.cos(arc),tz=Math.sin(arc);
      const x=kick?sign*(2.9+bank*4.4):onArc?11*tz:sign*(3.8+bank*4.1);
      const y=kick?.16+bank*.04:.18;
      const z=kick?-7.2-bank*3.3:onArc?-11*tx:6.89;
      const sweep=Math.sin((s-3)*1.25+bank*1.2)*.57;
      const angle=sign*fan*(kind===0?sweep-.25:sweep*.62+i*(.11+.029*Math.sin(s*1.86))+.13);
      const dx=Math.sin(angle),dy=Math.cos(angle);
      const bottom=kind===0?.096:.032,top=kind===0?5.9:.70;
      for(const [side,end] of [[-1,0],[1,0],[-1,1],[1,1]]){
        const d=end*(19-2*kick),r=side*(end?top:bottom);
        const offset=kind===2?side*1.6:dx*d+dy*r;
        position.array[o++]=x+tx*offset;
        position.array[o++]=y+(kind===2?(end-.5)*2.35:dy*d-dx*r);
        position.array[o++]=z+tz*offset+(kind===2?0:(onArc?-.08:.057)*d);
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
export function finishLight(g,s,ballX,stage=grades[5]){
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
    g.save();
    g.globalAlpha=(.07+.48*ease(50,330,Math.abs((a+b)/2-ballX)))*stage.strength;
    g.translate((a+b)/2,H/2);g.rotate(-.255);
    const d=(b-a)*.9,grad=g.createLinearGradient(-d,0,d,0);
    for(const [stop,v] of [[0,0],[.2,.23],[.38,.87],[.58,.86],[.73,.25],[1,0]]){
      grad.addColorStop(stop,stage.accent+Math.round(255*v).toString(16).padStart(2,'0'));
    }
    g.fillStyle=grad;g.globalCompositeOperation='lighter';g.fillRect(-d,-H,d*2,2*H);g.restore();
  }
  // Side spill follows the aisle, gate and final bank. Its inner stop
  // leaves the insert, central lettering and settled card unaffected.
  const side=.82*(1-ease(6.55,6.89,s))
    +ease(WIDE_AT-.48,WIDE_AT+.18,s)*(1-ease(13.75,VOLLEY_AT,s))
    +.42*ease(16.93,17.88,s);
  if(side>0){
    g.save();
    g.globalCompositeOperation='lighter';
    g.globalAlpha=side*stage.strength;
    const wash=g.createLinearGradient(0,0,W,0);
    for(const stop of [0,1])wash.addColorStop(stop,stage.warm+'38');
    for(const stop of [.22,.78])wash.addColorStop(stop,stage.accent+'00');
    g.fillStyle=wash;g.fillRect(0,0,W,H);
    g.restore();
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
