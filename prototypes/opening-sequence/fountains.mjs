import * as THREE from 'three';
import {ease,WIDE_AT,VOLLEY_AT} from './camera.mjs';
import {grades} from '../opening-stage5/timeline.mjs';

// Pitch reflections and rim lighting use the same metre positions and clock.
// The two emitters at each depth light up together ahead of the next stride.
export const aisleX=1.40;
export const aisleJets=[
  // z, ignition, extinction
  [-4.55,3.04,4.60],[-3.35,3.51,5.16],[-2.15,4.00,5.80],
  [-.95,4.54,6.60],[.25,5.09,6.89],[1.45,5.63,6.89]
];
const spectrum=[
  [.55,.015,1],[.055,.16,1],[.01,.87,1],[.02,1,.22],
  [1,.9,.025],[1,.32,.01],[1,.018,.055],[1,.011,.54]
];

// Relative apex, horizontal spread, fraction of live sparks and spectral
// fringe. The ballistic clock compensates for changes in launch velocity.
const fans=new Map([
  [grades[7].name,[1.12,1.08,1,.06]],
  [grades[5].name,[1,.96,.91,.32]],
  [grades[8].name,[.89,1.18,.82,.51]],
  [grades[3].name,[.95,.59,.66,.09]],
  [grades[6].name,[.65,.91,.56,.07]],
  [grades.unknown.name,[.44,.47,.31,0]]
]);

// Reconstruct each ember at absolute show time, including ignition. No
// simulation history is needed to seek, reverse or change playback speed.
export function createFountains(scene){
  const clock={value:0},entrance={value:0},wide={value:0},front={value:0};
  const fan={value:new THREE.Vector4()},warm={value:new THREE.Color()},accent={value:new THREE.Color()};
  const material=new THREE.ShaderMaterial({
    uniforms:{clock,entrance,wide,front,fan,warm,accent},transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`
      uniform float clock,entrance,wide,front;
      uniform vec4 fan;
      uniform vec3 warm,accent;
      attribute vec3 origin;
      attribute vec4 tint;
      attribute vec4 path,brush;
      attribute vec2 windowTime;
      varying vec2 local;
      varying vec3 light;
      varying float shape;
      void main(){
        local=position.xy;
        shape=brush.w;
        bool aisle=windowTime.y>0.;
        bool reverse=windowTime.x<0.;
        float start=aisle?windowTime.x:4.94;
        if(clock>10.)start=reverse?(clock<16.?14.26:17.25):10.65;
        float elapsed=clock-start;
        float gain=reverse?front:.72*wide+entrance;
        // Let the lens pass the near row before the aisle relights.
        if(aisle)gain=clock>10.?wide*.35*smoothstep(13.10,13.35,clock):
          (1.-smoothstep(windowTime.y-.38,windowTime.y,clock))*entrance;
        if(elapsed<=0.||gain<=0.||tint.w>fan.z){gl_Position=vec4(2.,2.,2.,1.);return;}
        float rate=path.z*inversesqrt(fan.x);
        float age=fract(path.w+elapsed*rate);
        vec2 drift=path.xy*fan.y;
        vec3 p=origin;
        vec2 axis=vec2(0.,1.);
        vec2 radius=brush.xy;
        float heat=smoothstep(0.,.12,elapsed);
        // Colour by launch direction. Retain a fine rainbow fringe and
        // an incandescent centre rather than tinting the entire render.
        float core=clamp(1.-abs(path.x)*1.8/max(.01,origin.y),0.,1.);
        vec3 dye=mix(warm,accent,.64*core);
        float hot=smoothstep(.65,.94,min(min(tint.r,tint.g),tint.b));
        dye=mix(dye,tint.rgb,fan.w*(1.-.67*core));
        light=mix(dye,vec3(1.),.39*hot)*brush.z*gain;
        if(shape<.5){
          // A ballistic arc. Project the velocity vector to keep the tail
          // aligned even during rolls and the move past a nearby emitter.
          float fade=(1.-smoothstep(.32,.79,age))*step(age,elapsed*rate);
          if(fade<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
          float k=4.*origin.y*fan.x;
          float vy=k*(1.-2.*age);
          float wind=(aisle?.09:.42)*sin(2.2*clock+origin.z+origin.x*.31);
          p.y=.055+k*age*(1.-age);
          p.xz+=drift*age;
          p.x+=wind*age*age;
          vec3 v=mat3(modelViewMatrix)*vec3(drift.x+2.*wind*age,vy,drift.y);
          vec3 c=(modelViewMatrix*vec4(p,1.)).xyz;
          vec2 speed=(v.xy+v.z*c.xy/max(.05,-c.z))*rate;
          axis=normalize(speed+vec2(.00001));
          radius.y+=min(.50,length(speed)*brush.y);
          light*=fade*(.88+.12*sin(age*29.+path.w*6.));
        }else{
          light*=heat*(.94+.06*sin(clock*4.+path.w*6.));
          if(shape>2.5){
            // A tapered, coloured cone rising from the same nozzle as
            // each stream. The veil reaches its full length gradually.
            float h=(local.y+1.)*.5;
            float u=h*smoothstep(0.,.43,elapsed);
            p.y=.055+origin.y*fan.x*u;
            p.xz+=drift*u;
            radius=vec2(radius.x*fan.y*(.16+.84*u),0.);
          }else if(shape>1.5){
            p.xz+=local*radius*vec2(1.,-1.);
            radius=vec2(0.);
          }
        }
        vec4 center=modelViewMatrix*vec4(p,1.);
        center.xy+=axis*(local.y*radius.y)+vec2(axis.y,-axis.x)*(local.x*radius.x);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 local;
      varying vec3 light;
      varying float shape;
      void main(){
        float r=dot(local,local);
        float halo=max(0.,1.-r);
        float alpha=halo*halo;
        if(shape<.5){
          float core=max(0.,1.-2.5*r);
          alpha=(core+.25*alpha)*(.85+.74*local.y);
          alpha+=.42*max(0.,1.-abs(local.x)*4.)*halo;
        }else if(shape>2.5){
          float d=max(0.,1.-local.x*local.x);
          float u=.5-.5*local.y;
          alpha=d*d*u*u;
        }
        gl_FragColor=vec4(light,alpha);
      }`
  });

  let seed=613;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function layer(layout){
    const origins=[],paths=[],brushes=[],tints=[],times=[],mounts=[];
    function plume(x,z,height,count,spread,start=0,end=0){
      const aisle=end>0,sign=Math.sign(x);
      mounts.push([x,z]);
      // Arrange colour by launch angle so each fountain opens into
      // distinct spectral bands. Both sides fan away from the athlete.
      function add(h,dx,dz,rate,w,l,power,shape,rgb){
        const jitter=shape===0?(aisle?.045:.115):0;
        origins.push(x+(random()-.5)*jitter,h,z+(random()-.5)*jitter);
        paths.push(dx,dz,rate,random());
        brushes.push(w,l,power,shape);
        // A fixed per-instance rank thins only sparks. Never sample the
        // animation clock, which would introduce noise between frames.
        tints.push(...rgb,shape===0?(brushes.length/4*.61803398875)%1:0);
        times.push(start,end);
      }
      for(let i=0;i<count;i++){
        const index=i%spectrum.length,u=index/7,theta=2*u-1;
        const band=spectrum[index],white=random()<(aisle?.09:.65);
        const apex=height*(.18+.86*(1-random()**2))*(1-.23*theta*theta);
        const life=Math.sqrt(8*apex/9.81);
        const drift=sign*(.25+theta+(random()-.5)*.30)*spread*apex/height;
        const depth=(random()-.5)*spread*(aisle?.46:1.25);
        const rgb=white?[1,.94,.83]:band;
        const spark=random()<.21;
        const w=(aisle?.012:.072)*(.58+random())*(spark?1.45:1);
        const l=(spark?.003:.011+.022*random())*(aisle?1:1.45);
        add(apex,drift,depth,1/life,w,l,(white&&aisle?.62:1.52)*(.7+random()),0,rgb);
      }
      const size=aisle?1:2.4;
      // Colour spill on the turf, haze at the foot of each jet, and the
      // lit body of the fan. A thin white core leaves room for chroma.
      add(.008,0,0,0,.67*size,.95*size,.69,2,aisle?[.57,.27,1]:[1,.65,.36]);
      add(.096,0,0,0,.16*size,.137*size,1.35,1,[1,.84,.68]);
      add(.34,0,0,0,.38*size,.46*size,.32,1,aisle?[.4,.38,1]:[1,.84,.60]);
      for(const [i,tint] of spectrum.entries()){
        const tilt=i/3.5-1;
        add(height*.84,sign*(.25+tilt)*spread*.32,0,0,spread*.195,0,
          aisle?.63:.37,3,aisle?tint:tint.map(c=>.6+.4*c));
      }
    }
    for(const [x,...params] of layout){
      plume(-x,...params);
      plume(x,...params);
    }
    const g=new THREE.InstancedBufferGeometry();
    g.setIndex([0,1,2,2,3,0]);
    g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    for(const [name,array,n] of [['origin',origins,3],['path',paths,4],['brush',brushes,4],
      ['tint',tints,4],['windowTime',times,2]]){
      g.setAttribute(name,new THREE.InstancedBufferAttribute(new Float32Array(array),n));
    }
    const mesh=new THREE.Mesh(g,material);
    mesh.frustumCulled=false;
    const base=new THREE.InstancedMesh(new THREE.CylinderGeometry(.047,.079,.052,16),
      new THREE.MeshBasicMaterial({color:0x0e171d}),mounts.length);
    mounts.forEach(([x,z],i)=>base.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,.026,z)));
    mesh.add(base);
    scene.add(mesh);
    return mesh;
  }
  const aisle=layer(aisleJets.map(([z,on,off],i)=>[aisleX,z,2.2+.14*i,438,1.42,on,off]));
  const gate=layer([[5.63,6.5,8.6,860,3.75],[10.8,6.5,11.1,980,5.3],[13,4,7.4,620,4.6]]);
  const reverse=layer([[3.6,-5.5,4.8,218,3.8,-1]]);
  function update(s,stage=grades[5]){
    fan.value.fromArray(fans.get(stage.name)??fans.get(grades.unknown.name));
    warm.value.set(stage.warm);
    accent.value.set(stage.accent);
    const energy=.22+.78*stage.strength;
    clock.value=s;
    entrance.value=energy*(1-ease(6.80,6.89,s));
    wide.value=s<VOLLEY_AT?energy*ease(WIDE_AT-.41,WIDE_AT+.24,s):0;
    front.value=energy*(.38*ease(14.26,14.56,s)*(1-ease(15.37,15.8,s))
      +.32*ease(17.25,17.53,s)*(1-ease(21.75,22,s)));
    aisle.visible=entrance.value>0||(s>13.10&&wide.value>0);
    gate.visible=s>=4.94&&entrance.value>0||wide.value>0;
    reverse.visible=front.value>0;
  }
  update(3);
  return update;
}
